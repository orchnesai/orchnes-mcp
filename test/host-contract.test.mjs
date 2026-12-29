import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Client,StreamableHTTPClientTransport} from '@modelcontextprotocol/client';
import {handleRequest} from '../src/worker.mjs';

const cases=[
 ['search_skills',{query:'token economy',limit:3}, x=>assert.deepEqual(x.skills.map(s=>s.name),['token-economy','codebase-analysis','memory'])],
 ['get_skill_details',{skill_name:'token-economy'}, x=>{assert.equal(x.sha256,'26d21a5f3beb9e4fdb45769c19b5d6a59cc05831ba0ac968937471d2dc7b6a86');assert.equal(x.references[0].path,'references/recipes.md');assert.ok(x.content.includes('# Token Economy'));}],
 ['read_skill_reference',{skill_name:'token-economy',reference_path:'references/recipes.md'},x=>{assert.equal(x.sha256,'90951537975b8d0f14c1ec3af036aaae83bfdf35594bcddc20fe3deeb8be5c5a');assert.ok(x.content.includes('# Token-saving recipes'));}],
 ['get_install_guide',{target:'codex'},x=>{assert.equal(x.projectPath,'.agents/skills/');assert.equal(x.cliVersion,'0.3.0');}],
 ['get_compatibility',{},x=>{assert.equal(x.sha256,'078ad716b44cc581595b9bce32fb113ee163c7f38ec178fde8f92656324f93e1');assert.ok(x.content.includes('Native plugin installation evidence'));}],
];
for (const [name,args,expected] of cases) {
 test(name+' advertises a typed output and provides equivalent structured and legacy text data',async()=>{
 const c=new Client({name:'host-contract-fixture',version:'1.0.0'},{versionNegotiation:{mode:{pin:'2026-07-28'}}});
 try {
 await c.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1/mcp'),{fetch:(input,init)=>handleRequest(new Request(input,init))}));
 const t=(await c.listTools()).tools.find(x=>x.name===name);
 assert.ok(t?.outputSchema,'missing declared output schema');
 assert.equal(t.outputSchema.type,'object');
 const r=await c.callTool({name,arguments:args});
 assert.notEqual(r.isError,true);
 assert.ok(r.structuredContent,'missing structuredContent');
 assert.deepEqual(r.structuredContent,JSON.parse(r.content[0].text));
 expected(r.structuredContent);
 } finally{await c.close().catch(()=>{});}
 });
}

test('all 26 skill and 105 reference responses preserve exact text/structured parity',async()=>{
 const c=new Client({name:'host-contract-all-fixture',version:'1.0.0'},{versionNegotiation:{mode:{pin:'2026-07-28'}}});
 let refCount=0,max=0;
 try {
 await c.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1/mcp'),{fetch:(input,init)=>handleRequest(new Request(input,init))}));
 const call=async(name,args)=>{
  const r=await c.callTool({name,arguments:args});
  assert.notEqual(r.isError,true);
  assert.ok(r.structuredContent);
  assert.deepEqual(r.structuredContent,JSON.parse(r.content[0].text));
  max=Math.max(max,new TextEncoder().encode(JSON.stringify(r)).byteLength);
  assert.ok(new TextEncoder().encode(r.content[0].text).byteLength<=64*1024);
  return r.structuredContent;
 };
 const {skills}=await call('search_skills',{query:'',limit:26});
 assert.equal(skills.length,26);
 for(const item of skills){
   const details=await call('get_skill_details',{skill_name:item.name});
   assert.equal(details.name,item.name);
   for(const ref of details.references){
     const content=await call('read_skill_reference',{skill_name:item.name,reference_path:ref.path});
     assert.equal(content.sha256,ref.sha256);assert.equal(content.path,ref.path);
     refCount++;
   }
 }
 assert.equal(refCount,105);
 console.log('Catalog coverage: 26 skills, 105 refs, maximum full tool result '+max+' bytes.');
 }finally{await c.close().catch(()=>{});}
});
