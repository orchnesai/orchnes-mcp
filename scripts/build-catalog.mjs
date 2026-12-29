// Deterministic offline generator. It reads Git blobs, never untracked filesystem files.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const skillsSha='4df37d1ee108d9b9e1ba8616a41b341116273690';
const cliSha='48c637eb4718f70df28a77a606bb5f07a4df5e4f';
const skills=resolve(process.argv[2]??'../skills'),cli=resolve(process.argv[3]??'../cli');
const git=(repo,...args)=>execFileSync('git',['-C',repo,...args],{encoding:'utf8',maxBuffer:8*1024*1024});
const digest=text=>createHash('sha256').update(text,'utf8').digest('hex');
const source=(repo,sha,path)=>({path,content:git(repo,'show',sha+':'+path),sourceUrl:'https://github.com/orchnesai/'+(repo===skills?'orchnes-360':'orchnes-cli')+'/blob/'+sha+'/'+path});
for(const [repo,sha] of [[skills,skillsSha],[cli,cliSha]])if(git(repo,'rev-parse','HEAD').trim()!==sha)throw new Error('source checkout does not match exact pinned commit');
const tree=git(skills,'ls-tree','-r','-z',skillsSha,'skills').split('\0').filter(Boolean);
const rows=new Map();
for(const record of tree){
 const [meta,path]=record.split('\t');
 if(!/^100644 blob [a-f0-9]{40}$/.test(meta)||!/^skills\/[a-z0-9]+(?:-[a-z0-9]+)*\/(?:SKILL\.md|references\/[A-Za-z0-9_.\/-]+\.md)$/.test(path)||path.split('/').some(p=>p==='.'||p==='..'))throw new Error('unexpected source entry '+path);
 const [,name,...parts]=path.split('/');
 const rel=parts.join('/');
 const item=source(skills,skillsSha,path);
 if(Buffer.byteLength(item.content)>16384)throw new Error('document exceeds maximum '+path);
 item.sha256=digest(item.content);
 const row=rows.get(name)??{name,refs:[]};rows.set(name,row);
 if(rel==='SKILL.md'){
   const header=item.content.match(/^---\n([\s\S]*?)\n---\n/);
   if(!header)throw new Error('missing frontmatter '+name);
   const desc=header[1].match(/^description: (.+)$/m)?.[1],declared=header[1].match(/^name: (.+)$/m)?.[1];
   if(!desc||desc.length>1024||declared!==name)throw new Error('invalid frontmatter '+name);
   row.description=desc;row.doc=item;
 }else{row.refs.push({...item,path:rel});}
}
const items=[...rows.values()].sort((a,b)=>a.name.localeCompare(b.name,'en'));
if(items.length!==26||items.some(i=>!i.doc)||items.reduce((n,x)=>n+x.refs.length,0)!==105)throw new Error('unexpected catalog shape');
const compatibility=source(skills,skillsSha,'docs/COMPATIBILITY.md');compatibility.sha256=digest(compatibility.content);
const cliReadme=source(cli,cliSha,'README.md');cliReadme.sha256=digest(cliReadme.content);
const cliVersion=git(cli,'show',cliSha+':Cargo.toml').match(/^version = "([^"]+)"/m)?.[1];if(cliVersion!=='0.3.0')throw new Error('unexpected CLI version');
for(const row of items)row.refs.sort((a,b)=>a.path.localeCompare(b.path,'en'));
const catalog={sourceCommit:skillsSha,skillVersion:'0.3.1',cliSourceCommit:cliSha,cliVersion,items,compatibility,cliReadme};
writeFileSync(new URL('../data/catalog.mjs',import.meta.url),'// Generated from pinned MIT ORCHNES 360 source; see scripts/build-catalog.mjs.\nexport default '+JSON.stringify(catalog,null,2)+';\n');
writeFileSync(new URL('../LICENSE',import.meta.url),git(skills,'show',skillsSha+':LICENSE'));
console.log('26 skills, 105 exact references; source '+skillsSha);
