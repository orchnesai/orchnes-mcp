import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {handleRequest} from '../src/worker.mjs';
const url='http://127.0.0.1/mcp';
const data=r=>JSON.parse(r.content[0].text);
async function client(){
 const c=new Client({name:'orchnes-independent-client-fixture',version:'1.0.0'});
 await c.connect(new StreamableHTTPClientTransport(new URL(url),{fetch:async (input,init)=>handleRequest(new Request(input,init))}));
 return c;
}
const goodHeaders={'Content-Type':'application/json','Accept':'application/json, text/event-stream'};
test('SDK initialize and 5 precisely annotated tools',async()=>{
 const c=await client();try{assert.equal(c.getServerCapabilities().tools.listChanged,false);const {tools}=await c.listTools();assert.deepEqual(tools.map(x=>x.name).sort(),['get_compatibility','get_install_guide','get_skill_details','read_skill_reference','search_skills']);for(const t of tools){assert.equal(t.annotations.readOnlyHint,true);assert.equal(t.annotations.destructiveHint,false);assert.equal(t.annotations.idempotentHint,true);assert.equal(t.annotations.openWorldHint,false);assert.equal(t.inputSchema.type,'object')}}finally{await c.close()}
});
test('real SDK calls all tools with representative arguments',async()=>{
 const c=await client();try{
  const r=await c.callTool({name:'search_skills',arguments:{query:'token economy',limit:3}});assert.equal(data(r).skills[0].name,'token-economy');
  const s=await c.callTool({name:'get_skill_details',arguments:{skill_name:'token-economy'}});assert.ok(data(s).references.some(x=>x.path==='references/recipes.md'));
  const f=await c.callTool({name:'read_skill_reference',arguments:{skill_name:'token-economy',reference_path:'references/recipes.md'}});assert.ok(data(f).content.length>0);
  const g=await c.callTool({name:'get_install_guide',arguments:{target:'codex'}});assert.equal(data(g).projectPath,'.agents/skills/');
  const p=await c.callTool({name:'get_compatibility',arguments:{}});assert.ok(data(p).content.includes('not a marketplace listing'));
 }finally{await c.close()}
});
test('unknown tool, injected argument, traversal, shell target and excess limits never succeed',async()=>{
 const c=await client();try{
 for(const call of [
 {name:'execute_shell',arguments:{command:'echo forbidden'}},
 {name:'get_skill_details',arguments:{skill_name:'__proto__'}},
 {name:'search_skills',arguments:{query:'x',limit:100}},
 {name:'search_skills',arguments:{query:'x',command:'echo forbidden'}},
 {name:'read_skill_reference',arguments:{skill_name:'token-economy',reference_path:'../../etc/passwd'}},
 {name:'get_install_guide',arguments:{target:'codex; echo forbidden'}}]){
 let failed=false;try{const r=await c.callTool(call);failed=r.isError===true;}catch{failed=true}assert.equal(failed,true,call.name);
 }
 }finally{await c.close()}
});
test('protocol boundaries: invalid origin, unsupported methods, content type, malformed and oversized body',async()=>{
 const send=(body,headers=goodHeaders,method='POST')=>handleRequest(new Request(url,{method,headers,...(method==='POST'?{body}: {})}));
 const init=JSON.stringify({jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'fixture',version:'1'}}});
 assert.equal((await send(init,{...goodHeaders,Origin:'https://evil.example'})).status,403);
 assert.equal((await send(init,{...goodHeaders,Origin:'null'})).status,403);
 assert.equal((await send(init,{...goodHeaders,Origin:'https://chatgpt.com'})).status,200);
 assert.equal((await send('',{},'GET')).status,405);
 assert.equal((await send('',{},'DELETE')).status,405);
 assert.equal((await send(init,{'Content-Type':'text/plain','Accept':'application/json, text/event-stream'})).status,415);
 assert.equal((await send('{')).status,400);
 assert.equal((await send('x'.repeat(17000))).status,413);
 const bad=await handleRequest(new Request('http://127.0.0.1/whatever'));assert.equal(bad.status,404);
});
test('health and challenge path only exposes configured public token',async()=>{
 const h=await handleRequest(new Request('http://127.0.0.1/healthz'));assert.equal(h.status,200);assert.equal((await h.json()).status,'ok');
 const target=new Request('http://127.0.0.1/.well-known/openai-apps-challenge');
 assert.equal((await handleRequest(target)).status,404);
 const c=await handleRequest(target,{OPENAI_APPS_CHALLENGE:'synthetic-test-challenge'});assert.equal(c.status,200);assert.equal(await c.text(),'synthetic-test-challenge');
});
test('independent concurrent clients cannot change catalog state',async()=>{
 const [a,b]=await Promise.all([client(),client()]);try{const [x,y]=await Promise.all([a.callTool({name:'get_skill_details',arguments:{skill_name:'memory'}}),b.callTool({name:'get_skill_details',arguments:{skill_name:'memory'}})]);assert.deepEqual(data(x),data(y));}finally{await a.close();await b.close()}
});

test('rejects JSON-RPC batches before dispatch',async()=>{
 const batch=await handleRequest(new Request(url,{method:'POST',headers:goodHeaders,body:'[{"jsonrpc":"2.0","id":1,"method":"ping"}]'}));
 assert.equal(batch.status,400);
});
test('times out slow undelimited bodies before unbounded streaming',async()=>{
 let timer;
 const body=new ReadableStream({start(controller){controller.enqueue(new TextEncoder().encode('{'));timer=setTimeout(()=>{try{controller.close()}catch{}},5500)},cancel(){clearTimeout(timer)}});
 try{
 const started=Date.now();
 const r=await handleRequest(new Request(url,{method:'POST',headers:goodHeaders,body,duplex:'half'}));
 assert.equal(r.status,408);assert.ok(Date.now()-started<5200);
 }finally{clearTimeout(timer)}
});
