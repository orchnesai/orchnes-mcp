import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {createLocalServer} from '../src/node-server.mjs';
test('real loopback HTTP connection with official SDK and safe host handling',async()=>{
 const server=await createLocalServer({port:0});
 const url='http://127.0.0.1:'+server.address().port;
 const c=new Client({name:'native-http-client',version:'1.0.0'});
 try{
  await c.connect(new StreamableHTTPClientTransport(new URL(url+'/mcp')));
  assert.equal((await c.listTools()).tools.length,5);
  const result=await c.callTool({name:'search_skills',arguments:{query:'workflow',limit:3}});
  assert.ok(JSON.parse(result.content[0].text).skills.length>0);
  // Node fetch normalizes Host; exercise the real wire field using HTTP request.
  const bad=await new Promise((resolve,reject)=>{const r=http.get(url+'/healthz',{headers:{Host:'malicious.example'}},res=>{res.resume();resolve(res.statusCode)});r.on('error',reject)});assert.equal(bad,403);
  const missing=await fetch(url+'/not-a-route');assert.equal(missing.status,404);
 }finally{await c.close();await new Promise((res,rej)=>server.close(e=>e?rej(e):res()));}
});
