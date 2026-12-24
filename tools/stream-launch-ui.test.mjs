import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../docs/assets/app.js',import.meta.url),'utf8');
const code=source.slice(source.indexOf('async function launchStream('),source.indexOf('// The stream itself is another site'));
test('preparation opens no blank window; entering the stream opens a job-bound URL during the click',async()=>{
 const nodes=[],opens=[];
 const node=(tag,props={},...children)=>{const n=Object.assign({children,classList:{toggle(){},add(){},remove(){},contains(){return false}},style:{},append(...c){this.children.push(...c)},addEventListener(){},setAttribute(){},close(){}},props);nodes.push(n);return n;};
 const recorded=[];
 const context={IN_APP:false,STREAM_LAUNCH_EXTRA:null,setInterval:()=>0,clearInterval(){},noteStreamPlay(){},LS:{set(){},get(){return null},del(){}},partyRenderUI(){},el:node,streamDialog:()=>node('dialog'),confirm:()=>true,API:'https://retroverse.test',AUTH:{},PARTY:{id:null},CID:'test-client',prefs:()=>({}),authHdr:()=>({}),location:{href:''},window:{open(href){opens.push(href);return {closed:false}}},watchStreamWindow(){},streamControllerSetup(){},pushStreamRecent:(...args)=>recorded.push(args),setTimeout(){return 1},streamRequest:async p=>p==='/stream/launch'?{job:'owned-session',open:'https://retroverse.test/stream/open?t=owner-ticket',streamToken:'stream-secret'}:{phase:'running',message:'Emulator running'}};
 vm.runInNewContext(code+'\nlaunchStream("ps3","game","","Test game","PS3",null);',context);
 for(let i=0;i<20;i++) await new Promise(r=>setImmediate(r));
 assert.deepEqual(opens,[]);
 const open=nodes.find(n=>n.textContent==='Open game stream');assert.ok(open);assert.equal(open.hidden,false);assert.equal(open.disabled,false);
 assert.deepEqual(recorded,[['ps3','game','Test game']]);
 open.onclick();assert.deepEqual(opens,['https://retroverse.test/stream/open?t=owner-ticket']);
 assert.ok(!opens.includes(''));
});
test('watch/player ticket windows never arm the host-game quit watcher',async()=>{
 const ticketCode=source.slice(source.indexOf('function openStreamTicket('),source.indexOf('async function launchStream('));
 for(const hash of ['#shared','#player2','#player3','#player4','']) {
  const watched=[],win={location:{href:''},close(){}};
  const context={API:'https://retroverse.test',AUTH:{},PARTY:{id:'party'},CID:'watcher',authHdr:()=>({}),location:{},window:{open:()=>win},watchStreamWindow:(...args)=>watched.push(args),toast(){},fetch:async()=>({json:async()=>({url:'/stream/open?t=example',job:'j'})})};
  vm.runInNewContext(ticketCode+'\nopenStreamTicket("gc",'+JSON.stringify(hash)+');',context);
  await new Promise(r=>setImmediate(r));
  assert.equal(win.location.href,'/stream/open?t=example'+hash);
  assert.equal(watched.length,hash?0:1);
 }
});
