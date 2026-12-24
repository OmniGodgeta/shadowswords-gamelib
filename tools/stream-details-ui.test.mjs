import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../docs/assets/app.js',import.meta.url),'utf8');
const start=source.indexOf('function streamGameHref('),end=source.indexOf('// Popup blockers',start);
const discStart=source.indexOf('function streamDiscNumber('),discEnd=source.indexOf('function continuePlayingNote(',discStart);
const code=source.slice(start,end)+'\n'+source.slice(discStart,discEnd);
function fixture(response) {
 const nodes=[],launches=[];
 const node=(tag,props={},...children)=>{const n=Object.assign({tag,children,append(...c){this.children.push(...c)}},props);nodes.push(n);return n;};
 const view={replaceChildren(...c){this.children=c;}};
 const context={state:{render:0},STREAM_SYSTEMS:[{id:'ps3',name:'PlayStation 3'}],document:{title:''},view,spinner(){},route404(){},el:node,hero:props=>{const n=node('hero',props);return n;},coverArt:props=>node('art',props),API:'https://retroverse.test',streamControllerSetup(){},reportGame(){},launchStream:(...args)=>launches.push(args),authSettled:async()=>{},authHdr:()=>({}),fetch:async()=>({ok:false}),streamRequest:async()=>{if(response instanceof Error)throw response;return response;}};
 vm.createContext(context);vm.runInContext(code,context);return {context,nodes,launches,view};
}
test('detail links preserve nested paths and special characters',()=>{
 const {context}=fixture({});
 const file='Game [PAL]/Disc 1/Name #1? + %.iso';
 const href=context.streamGameHref('ps3',file);
 assert.equal(href.split('/').slice(3).map(decodeURIComponent).join('/'),file);
 assert.ok(href.includes('%23'));assert.ok(href.includes('%3F'));
});
test('untested details remain honest and Play launches only the selected prepared file',async()=>{
 const file='folder/PS3_GAME release';
 const {context,nodes,launches}=fixture({game:{name:'Prepared title',file,compatibility:{status:'untested'}},nowPlaying:null});
 await context.routeStreamGame('ps3',file);
 assert.ok(nodes.some(n=>n.textContent==='Untested'));
 assert.ok(nodes.some(n=>n.textContent==='Physical controller: Not checked'));
 assert.ok(nodes.some(n=>String(n.textContent||'').includes('do not change the emulator')));
 assert.ok(nodes.some(n=>n.textContent==='Unknown'));
 assert.deepEqual(launches,[]);
 nodes.find(n=>n.tag==='hero').actions.find(a=>a.label==='Play on this PC').onClick();
 assert.equal(launches[0][0],'ps3');assert.equal(launches[0][1],file);
});
test('unavailable detail errors provide a console return and never launch',async()=>{
 const {context,nodes,launches}=fixture(new Error('Game has moved'));
 await context.routeStreamGame('ps3','missing');
 assert.ok(nodes.some(n=>n.role==='alert'&&n.textContent==='Game has moved'));
 assert.ok(nodes.some(n=>n.href==='#/stream/ps3'));assert.deepEqual(launches,[]);
});
