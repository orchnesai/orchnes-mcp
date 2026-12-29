import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import catalog from '../data/catalog.mjs';
const skills=resolve(process.argv[2]??'../skills'),cli=resolve(process.argv[3]??'../cli');
const git=(r,...args)=>execFileSync('git',['-C',r,...args],{encoding:'utf8',maxBuffer:8*1024*1024});
const hash=s=>createHash('sha256').update(s,'utf8').digest('hex');
let count=0; const seen=new Set();
for(const skill of catalog.items){
 for(const d of [skill.doc,...skill.refs]){
  const path=d===skill.doc?'skills/'+skill.name+'/SKILL.md':'skills/'+skill.name+'/'+d.path;
  assert.ok(!seen.has(path));seen.add(path);
  const text=git(skills,'show',catalog.sourceCommit+':'+path);
  assert.equal(d.content,text,path);assert.equal(d.sha256,hash(text),path);
  assert.equal(d.sourceUrl,'https://github.com/orchnesai/orchnes-360/blob/'+catalog.sourceCommit+'/'+path);
  count++;
 }
}
const expected=git(skills,'ls-tree','-r','--name-only',catalog.sourceCommit,'skills').trim().split('\n').sort();
assert.deepEqual([...seen].sort(),expected);assert.equal(count,131);
for(const [r,s,d] of [[skills,catalog.sourceCommit,catalog.compatibility],[cli,catalog.cliSourceCommit,catalog.cliReadme]]){
 assert.equal(git(r,'show',s+':'+d.path),d.content);assert.equal(hash(d.content),d.sha256);
}
console.log('131/131 skill and reference blobs matched exact Git; 2/2 documentation blobs matched.');
for(const r of [skills,cli])assert.equal(git(r,'status','--porcelain'),'','source repository must remain untouched');
console.log('Both existing repository checkouts remain unchanged.');
