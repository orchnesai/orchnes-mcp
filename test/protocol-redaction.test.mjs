import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {handleRequest} from '../src/worker.mjs';
import {createLocalServer} from '../src/node-server.mjs';

const endpoint='http://127.0.0.1/mcp';
const headers={'Content-Type':'application/json','Accept':'application/json, text/event-stream'};
const post=(body,additional={})=>handleRequest(new Request(endpoint,{method:'POST',headers:{...headers,...additional},body:typeof body==='string'?body:JSON.stringify(body)}));
const marker='synthetic-private-redaction-fixture';
const modernMeta={
 'io.modelcontextprotocol/protocolVersion':'2026-07-28',
 'io.modelcontextprotocol/clientInfo':{name:'boundary-fixture',version:'1'},
 'io.modelcontextprotocol/clientCapabilities':{}
};
const tool=(name,args,modern)=>({
 jsonrpc:'2.0',id:17,method:'tools/call',
 params:{name,arguments:args,...(modern?{_meta:modernMeta}:{})}
});
const toolHeaders=(name,modern)=>modern?{
 'MCP-Protocol-Version':'2026-07-28','Mcp-Method':'tools/call','Mcp-Name':name
}:{'MCP-Protocol-Version':'2025-11-25'};

async function payload(response){
 const text=await response.text();
 const data=response.headers.get('content-type')?.includes('text/event-stream')
  ?text.split(String.fromCharCode(10)).find(line=>line.startsWith('data: '))?.slice(6)
  :text;
 return {text,json:JSON.parse(data)};
}

test('unsupported static requests correlate valid string and numeric IDs',async()=>{
 for(const [method,id] of [['subscriptions/listen','subscription-fixture'],['events/stream',0]]){
  const response=await post({jsonrpc:'2.0',id,method});
  assert.equal(response.status,400);
  const json=await response.json();
  assert.equal(json.id,id);
  assert.equal(json.error.code,-32601);
 }
});

test('unsupported static notifications are acknowledged without a JSON-RPC reply',async()=>{
 for(const method of ['subscriptions/listen','events/stream']){
  const response=await post({jsonrpc:'2.0',method});
  assert.equal(response.status,202);
  assert.equal(await response.text(),'');
 }
});

test('malformed static messages are invalid requests rather than unsupported valid methods',async()=>{
 const response=await post({jsonrpc:'2.0',id:3,method:'subscriptions/listen',params:[]});
 assert.equal(response.status,400);
 assert.equal((await response.json()).error.code,-32600);
});

test('unsafe JSON-RPC numbers do not produce rounded or fractional response IDs',async()=>{
 for(const id of ['9007199254740993','9223372036854775807','1e309','1.25']){
  const response=await post('{"jsonrpc":"2.0","id":'+id+',"method":"ping"}');
  assert.equal(response.status,400);
  const json=await response.json();
  assert.equal(json.id,null,id);
  assert.equal(json.error.code,-32600);
 }
 const ok=await post({jsonrpc:'2.0',id:Number.MAX_SAFE_INTEGER,method:'ping'});
 assert.equal(ok.status,200);
 assert.equal((await payload(ok)).json.id,Number.MAX_SAFE_INTEGER);
});

test('unknown tool errors do not echo untrusted names in either protocol era',async()=>{
 for(const modern of [false,true]){
  const response=await post(tool(marker,{},modern),toolHeaders(marker,modern));
  assert.equal(response.status,200);
  const {text,json}=await payload(response);
  assert.equal(json.id,17);
  assert.equal(json.error.code,-32602);
  assert.ok(!text.includes(marker));
 }
});

test('strict schema rejects unknown argument names without echoing them in either era',async()=>{
 for(const modern of [false,true]){
  const response=await post(tool('search_skills',{[marker]:true},modern),toolHeaders('search_skills',modern));
  assert.equal(response.status,200);
  const {text,json}=await payload(response);
  assert.equal(json.id,17);
  assert.equal(json.result.isError,true);
  assert.ok(!text.includes(marker));
 }
});

test('modern header/body disagreement keeps the protocol error but redacts supplied values',async()=>{
 const body=tool('search_skills',{},true);
 for(const extra of [{'Mcp-Method':marker},{'Mcp-Name':marker},{'MCP-Protocol-Version':marker}]){
  const response=await post(body,{...toolHeaders('search_skills',true),...extra});
  assert.equal(response.status,400);
  const {text,json}=await payload(response);
  assert.equal(json.id,17);
  assert.equal(json.error.code,-32020);
  assert.equal(typeof json.error.data.mismatch.header,'string');
  assert.equal(typeof json.error.data.mismatch.body,'string');
  assert.ok(!text.includes(marker));
 }
});

test('malformed modern envelope errors retain missing field information without echoing header values',async()=>{
 const response=await post({jsonrpc:'2.0',id:9,method:'ping'},{'MCP-Protocol-Version':marker});
 assert.equal(response.status,400);
 const {text,json}=await payload(response);
 assert.equal(json.id,9);
 assert.equal(json.error.code,-32602);
 assert.deepEqual(json.error.data.envelope.missing,['_meta']);
 assert.ok(!text.includes(marker));
});

test('safe public protocol-version negotiation remains available',async()=>{
 const version='2040-01-01';
 const body={jsonrpc:'2.0',id:7,method:'server/discover',params:{_meta:{...modernMeta,'io.modelcontextprotocol/protocolVersion':version}}};
 const response=await post(body,{'MCP-Protocol-Version':version,'Mcp-Method':'server/discover'});
 assert.equal(response.status,400);
 const json=await response.json();
 assert.equal(json.id,7);
 assert.equal(json.error.code,-32022);
 assert.equal(json.error.data.requested,version);
 assert.ok(json.error.data.supported.includes('2026-07-28'));
});

test('local TRACE cannot reach MCP and gets method-not-allowed instead of internal error',async()=>{
 const server=await createLocalServer({port:0});
 try{
  const result=await new Promise((resolve,reject)=>{
   const req=http.request({hostname:'127.0.0.1',port:server.address().port,path:'/mcp',method:'TRACE',headers:{'X-Fixture':marker}},res=>{
    let body='';res.on('data',chunk=>body+=chunk);res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body}));res.on('error',reject);
   });
   req.on('error',reject);req.end();
  });
  assert.equal(result.status,405);
  assert.equal(result.headers.allow,'POST');
  assert.ok(!result.body.includes(marker));
 }finally{await new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()))}
});
