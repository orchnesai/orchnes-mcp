import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Client,StreamableHTTPClientTransport} from '@modelcontextprotocol/client';
import {handleRequest} from '../src/worker.mjs';
test('current 2026-07-28 protocol pinned, no legacy fallback, all five calls',async()=>{
 const c=new Client({name:'modern-mcp-fixture',version:'1.0.0'},{versionNegotiation:{mode:{pin:'2026-07-28'}}});
 const transport=new StreamableHTTPClientTransport(new URL('http://127.0.0.1/mcp'),{fetch:(input,init)=>handleRequest(new Request(input,init))});
 try{
 await c.connect(transport);
 assert.equal(c.getProtocolEra(),'modern');
 assert.equal(c.getServerCapabilities().tools.listChanged,false);
 assert.equal((await c.listTools()).tools.length,5);
 for(const [name,args] of [['search_skills',{query:'token economy',limit:3}],['get_skill_details',{skill_name:'token-economy'}],['read_skill_reference',{skill_name:'token-economy',reference_path:'references/recipes.md'}],['get_install_guide',{target:'codex'}],['get_compatibility',{}]]){
  const r=await c.callTool({name,arguments:args});assert.notEqual(r.isError,true);assert.ok(JSON.parse(r.content[0].text));
 }
 const bad=await c.callTool({name:'read_skill_reference',arguments:{skill_name:'token-economy',reference_path:'../../etc/passwd'}});assert.equal(bad.isError,true);
 }finally{await c.close().catch(()=>{});}
});
