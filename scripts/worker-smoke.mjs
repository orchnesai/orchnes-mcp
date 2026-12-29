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
 const token=await mf.dispatchFetch(new URL('/.well-known/openai-apps-challenge',endpoint));assert.equal(await token.text(),'synthetic-test-challenge');
 console.log('workerd legacy: initialize, 5 tool calls, negative path, origin, batch, size and challenge PASS');
 const modern=new ModernClient({name:'worker-modern-smoke',version:'1.0.0'},{versionNegotiation:{mode:{pin:'2026-07-28'}}});
 try{await modern.connect(new ModernTransport(endpoint));assert.equal(modern.getProtocolEra(),'modern');assert.equal((await modern.listTools()).tools.length,5);
 for(const [name,args] of [['search_skills',{query:'memory',limit:3}],['get_skill_details',{skill_name:'token-economy'}],['read_skill_reference',{skill_name:'token-economy',reference_path:'references/recipes.md'}],['get_install_guide',{target:'codex'}],['get_compatibility',{}]]){const r=await modern.callTool({name,arguments:args});assert.notEqual(r.isError,true);assert.ok(JSON.parse(r.content[0].text));console.log('modern '+name+' PASS')}
 }finally{await modern.close().catch(()=>{})}
}finally{await c.close().catch(()=>{});await mf.dispose();}
