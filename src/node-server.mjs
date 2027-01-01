import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {pathToFileURL} from 'node:url';
import {handleRequest} from './worker.mjs';
const hostOk=/^(?:127\.0\.0\.1|localhost)(?::[0-9]{1,5})?$/i;
export async function createLocalServer({port=3000,env={}}={}){
 const server=createServer(async(req,res)=>{
  try{
   if(!hostOk.test(req.headers.host??'')){res.writeHead(403,{'Content-Type':'text/plain'});res.end('Host not allowed.');return;}
   const method=req.method??'GET';
   const headers=new Headers();
   for(const [k,v] of Object.entries(req.headers))if(v!==undefined)headers.set(k,Array.isArray(v)?v.join(', '):v);
   if(!req.url?.startsWith('/')||req.url.startsWith('//')){res.writeHead(400);res.end();return;}
   // WHATWG Request forbids TRACE; reject it at the Node boundary instead
   // of allowing its constructor to turn an unsupported verb into HTTP 500.
   if(method==='TRACE'){
    const mcpPath=new URL('http://127.0.0.1'+req.url).pathname==='/mcp';
    res.writeHead(mcpPath?405:404,{'Content-Type':'text/plain','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...(mcpPath?{Allow:'POST'}:{})});
    res.end(mcpPath?'Only POST is supported for this stateless endpoint.':'Not found');return;
   }
   const input=new Request('http://127.0.0.1'+req.url,{method,headers,...(['GET','HEAD'].includes(method)?{}:{body:Readable.toWeb(req),duplex:'half'})});
   const response=await handleRequest(input,env);
   res.writeHead(response.status,Object.fromEntries(response.headers));
   if(response.body){Readable.fromWeb(response.body).pipe(res);}else res.end();
  }catch{if(!res.headersSent)res.writeHead(500,{'Content-Type':'text/plain'});res.end('Request failed.');}
 });
 server.requestTimeout=10000;server.headersTimeout=5000;server.keepAliveTimeout=2000;
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve)});
 return server;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const port=Number(process.env.PORT??'3000');
 if(!Number.isInteger(port)||port<1||port>65535)throw new Error('Invalid port');
 const server=await createLocalServer({port});
 console.log('ORCHNES Skills MCP local-only: http://127.0.0.1:'+server.address().port+'/mcp');
}
