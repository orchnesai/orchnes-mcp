import {test} from 'node:test';
import assert from 'node:assert/strict';
import {handleRequest} from '../src/worker.mjs';

const endpoint='http://127.0.0.1/mcp';
const headers={'Content-Type':'application/json','Accept':'application/json, text/event-stream'};
const initialize=JSON.stringify({jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'boundary-fixture',version:'1'}}});
const post=(body,additional={})=>handleRequest(new Request(endpoint,{method:'POST',headers:{...headers,...additional},body,duplex:'half'}));

test('body byte cap accepts exactly 16 KiB and rejects over-limit chunked input',async()=>{
 const cap=16*1024;
 const atCap=initialize.padEnd(cap,' ');
 assert.equal(new TextEncoder().encode(atCap).byteLength,cap);
 assert.equal((await post(atCap)).status,200);
 const chunked=new ReadableStream({start(controller){
   controller.enqueue(new TextEncoder().encode(atCap));
   controller.enqueue(new Uint8Array([32]));
   controller.close();
 }});
 const over=await post(chunked);
 assert.equal(over.status,413);
 assert.equal((await over.json()).error.code,-32600);
});

test('malformed UTF-8 and invalid declared length are rejected without echoing request content',async()=>{
 const marker='synthetic-private-marker';
 const prefix=new TextEncoder().encode('{"marker":"'+marker+'","invalid":"');
 const suffix=new TextEncoder().encode('"}');
 const malformed=new Uint8Array(prefix.length+2+suffix.length);
 malformed.set(prefix);malformed.set([0xc0,0x80],prefix.length);malformed.set(suffix,prefix.length+2);
 const rejected=await post(malformed);
 assert.equal(rejected.status,400);
 const body=await rejected.text();
 assert.equal(JSON.parse(body).error.code,-32700);
 assert.ok(!body.includes(marker));
 for(const length of ['-1','1,2','16385']){
   const response=await post(initialize,{'Content-Length':length});
   assert.equal(response.status,413,length);
 }
});

test('static endpoint rejects subscriptions and event streams; errors and health are never cacheable',async()=>{
 for(const method of ['subscriptions/listen','events/stream']){
   const response=await post(JSON.stringify({jsonrpc:'2.0',id:1,method}));
   assert.equal(response.status,400,method);
   assert.equal((await response.json()).error.code,-32601);
   assert.equal(response.headers.get('cache-control'),'no-store');
   assert.equal(response.headers.get('x-content-type-options'),'nosniff');
 }
 const health=await handleRequest(new Request('http://127.0.0.1/healthz'));
 assert.equal(health.status,200);
 assert.equal(health.headers.get('cache-control'),'no-store');
 assert.equal(health.headers.get('x-content-type-options'),'nosniff');
 const ok=await post(initialize);
 assert.equal(ok.status,200);
 assert.equal(ok.headers.get('cache-control'),'no-store');
 assert.equal(ok.headers.get('x-content-type-options'),'nosniff');
});

test('malformed or unexpected challenge configuration remains unavailable',async()=>{
 const target='http://127.0.0.1/.well-known/openai-apps-challenge';
 for(const token of [undefined,'','x'.repeat(1025),'synthetic\nmarker','<html>',42]){
   const r=await handleRequest(new Request(target),{OPENAI_APPS_CHALLENGE:token});
   assert.equal(r.status,404);
   assert.equal(await r.text(),'Not found');
   assert.equal(r.headers.get('cache-control'),'no-store');
 }
 const valid='synthetic-test-challenge';
 const r=await handleRequest(new Request(target),{OPENAI_APPS_CHALLENGE:valid});
 assert.equal(r.status,200);
 assert.equal(await r.text(),valid);
 assert.equal(r.headers.get('cache-control'),'no-store');
});
