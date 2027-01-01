import assert from 'node:assert/strict';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {Client as ModernClient,StreamableHTTPClientTransport as ModernTransport} from '@modelcontextprotocol/client';
const config=convertV4MiniflareOptions({modules:true,scriptPath:'dist/worker.mjs',compatibilityDate:'2026-12-29',compatibilityFlags:['nodejs_compat'],host:'127.0.0.1',port:0,cf:false,bindings:{OPENAI_APPS_CHALLENGE:'synthetic-test-challenge'}});
const mf=new Miniflare({...config,telemetry:{enabled:false},enableDevRegistry:false});
const c=new Client({name:'worker-smoke',version:'1.0.0'});
try{
 const endpoint=new URL('/mcp',await mf.ready);
 const h=await mf.dispatchFetch(new URL('/healthz',endpoint));
 assert.equal((await h.json()).status,'ok');
 await c.connect(new StreamableHTTPClientTransport(endpoint));
 const {tools}=await c.listTools();assert.equal(tools.length,5);
 for(const [name,args] of [['search_skills',{query:'memory',limit:3}],['get_skill_details',{skill_name:'token-economy'}],['read_skill_reference',{skill_name:'token-economy',reference_path:'references/recipes.md'}],['get_install_guide',{target:'codex'}],['get_compatibility',{}]]){
   const r=await c.callTool({name,arguments:args});assert.notEqual(r.isError,true);assert.ok(JSON.parse(r.content[0].text));console.log(name+' PASS');
 }
 const invalid=await c.callTool({name:'read_skill_reference',arguments:{skill_name:'token-economy',reference_path:'../../etc/passwd'}});assert.equal(invalid.isError,true);
 const evil=await mf.dispatchFetch(endpoint,{method:'POST',headers:{Origin:'https://evil.example','Content-Type':'application/json'},body:'{}'});assert.equal(evil.status,403);
 const headers={'Content-Type':'application/json','Accept':'application/json, text/event-stream'};
 assert.equal((await mf.dispatchFetch(endpoint,{method:'POST',headers,body:'[{"jsonrpc":"2.0","id":1,"method":"ping"}]'})).status,400);
 assert.equal((await mf.dispatchFetch(endpoint,{method:'POST',headers,body:'x'.repeat(17000)})).status,413);
 const fixture='synthetic-worker-redaction-fixture';
 const rawPost=(body,extra={})=>mf.dispatchFetch(endpoint,{method:'POST',headers:{...headers,...extra},body:typeof body==='string'?body:JSON.stringify(body)});
 const wire=async(response)=>{
  const text=await response.text();
  const data=response.headers.get('content-type')?.includes('text/event-stream')?text.split('\n').find(line=>line.startsWith('data: '))?.slice(6):text;
  assert.ok(!text.includes(fixture));
  return JSON.parse(data);
 };
 const blocked=await rawPost({jsonrpc:'2.0',id:'worker-fixture',method:'subscriptions/listen'});
 assert.equal(blocked.status,400);assert.equal((await blocked.json()).id,'worker-fixture');
 const notification=await rawPost({jsonrpc:'2.0',method:'events/stream'});
 assert.equal(notification.status,202);assert.equal(await notification.text(),'');
 const unsafe=await rawPost('{"jsonrpc":"2.0","id":9007199254740993,"method":"ping"}');
 assert.equal(unsafe.status,400);assert.equal((await unsafe.json()).id,null);
 const rawTool=(name,args,modern=false)=>({jsonrpc:'2.0',id:18,method:'tools/call',params:{name,arguments:args,...(modern?{_meta:{
  'io.modelcontextprotocol/protocolVersion':'2026-07-28',
  'io.modelcontextprotocol/clientInfo':{name:'worker-fixture',version:'1'},
  'io.modelcontextprotocol/clientCapabilities':{}
 }}:{})}});
 const modernHeaders=name=>({'MCP-Protocol-Version':'2026-07-28','Mcp-Method':'tools/call','Mcp-Name':name});
 for(const modern of [false,true]){
  const extra=modern?modernHeaders(fixture):{};
  const unknown=await rawPost(rawTool(fixture,{},modern),extra);
  assert.equal(unknown.status,200);assert.equal((await wire(unknown)).error.code,-32602);
  const unknownKey=await rawPost(rawTool('search_skills',{[fixture]:true},modern),modern?modernHeaders('search_skills'):{});
  assert.equal(unknownKey.status,200);assert.equal((await wire(unknownKey)).result.isError,true);
 }
 const mismatch=await rawPost(rawTool('search_skills',{},true),{...modernHeaders('search_skills'),'Mcp-Name':fixture});
 assert.equal(mismatch.status,400);assert.equal((await wire(mismatch)).error.code,-32020);
 console.log('workerd protocol boundary: ID correlation, unsafe ID, notification, both-era tool error redaction and modern header mismatch PASS');
 const token=await mf.dispatchFetch(new URL('/.well-known/openai-apps-challenge',endpoint));assert.equal(await token.text(),'synthetic-test-challenge');
 console.log('workerd legacy: initialize, 5 tool calls, negative path, origin, batch, size and challenge PASS');
 const modern=new ModernClient({name:'worker-modern-smoke',version:'1.0.0'},{versionNegotiation:{mode:{pin:'2026-07-28'}}});
 try{await modern.connect(new ModernTransport(endpoint));assert.equal(modern.getProtocolEra(),'modern');assert.equal((await modern.listTools()).tools.length,5);
 for(const [name,args] of [['search_skills',{query:'memory',limit:3}],['get_skill_details',{skill_name:'token-economy'}],['read_skill_reference',{skill_name:'token-economy',reference_path:'references/recipes.md'}],['get_install_guide',{target:'codex'}],['get_compatibility',{}]]){const r=await modern.callTool({name,arguments:args});assert.notEqual(r.isError,true);assert.ok(JSON.parse(r.content[0].text));console.log('modern '+name+' PASS')}
 }finally{await modern.close().catch(()=>{})}
}finally{await c.close().catch(()=>{});await mf.dispose();}
