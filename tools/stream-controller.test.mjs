import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../docs/assets/app.js',import.meta.url),'utf8');
const code=source.slice(source.indexOf('function streamControllerSetup('),source.indexOf('async function routeStream('));
test('controller tester shows connect, button/axis input, disconnect, and stops polling on close',()=>{
 let pads=[],next,cancelled=false,focus=false;
 function node(tag,props={},...children){return Object.assign({tag,children,events:{},isConnected:true,open:true,append(...x){this.children.push(...x)},replaceChildren(...x){this.children=x},addEventListener(k,f){this.events[k]=f},close(){this.open=false;this.events.close?.()}},props);}
 const dialog=node('dialog');
 const context={navigator:{getGamepads:()=>pads},document:{activeElement:{focus(){focus=true}}},el:node,streamDialog:()=>dialog,requestAnimationFrame:f=>(next=f,1),cancelAnimationFrame:()=>{cancelled=true}};
 vm.runInNewContext(code+'\nstreamControllerSetup("ps3");',context);
 const all=n=>[n,...(n.children||[]).filter(x=>x && typeof x==='object').flatMap(all)];
 next(200);assert.match(all(dialog).find(n=>n.role==='status').textContent,/No controller/);
 pads=[{index:0,id:'Test pad',mapping:'standard',buttons:[{pressed:true,value:1}],axes:[0.75,-0.5]}];
 next(400);assert.match(all(dialog).find(n=>n.className?.split(' ').includes('stream-pad-button')).textContent,/Cross: 100%/);
 assert.ok(all(dialog).some(n=>n.textContent?.includes('1: 0.75')));
 pads=[];next(600);assert.match(all(dialog).find(n=>n.role==='status').textContent,/No controller/);
 dialog.close();assert.equal(cancelled,true);assert.equal(focus,true);
});
