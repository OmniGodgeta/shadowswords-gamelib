import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseSfo, cleanStreamTitle, streamCatalog, streamFailure, streamProcessPresent, ownsStreamSession } from '../server/stream-support.mjs';
function sfo(values) {
  const entries=Object.entries(values), keys=Buffer.from(entries.map(([k])=>k+'\0').join(''));
  const data=Buffer.from(entries.map(([,v])=>v+'\0').join(''));
  const b=Buffer.alloc(20+16*entries.length+keys.length+data.length);
  b.writeUInt32LE(0x46535000); b.writeUInt32LE(20+16*entries.length,8); b.writeUInt32LE(20+16*entries.length+keys.length,12); b.writeUInt32LE(entries.length,16);
  let k=0,d=0;
  entries.forEach(([name,value],i)=>{ const p=20+16*i,n=Buffer.byteLength(value)+1; b.writeUInt16LE(k,p);b.writeUInt16LE(0x0204,p+2);b.writeUInt32LE(n,p+4);b.writeUInt32LE(n,p+8);b.writeUInt32LE(d,p+12);k+=Buffer.byteLength(name)+1;d+=n; });
  keys.copy(b,20+16*entries.length);data.copy(b,20+16*entries.length+keys.length);return b;
}
test('SFO titles survive Unicode and malformed offsets are ignored',()=>{
  const b=sfo({TITLE:'LittleBigPlanet™',TITLE_ID:'BCES00141',CATEGORY:'DG'});
  assert.equal(parseSfo(b).TITLE,'LittleBigPlanet™');
  assert.deepEqual(parseSfo(Buffer.alloc(3)),{});
  b.writeUInt32LE(0xffffffff,8);assert.deepEqual(parseSfo(b),{});
});
test('PS3 play shelf excludes packages, ISOs, incomplete dumps and duplicate serials',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'retroverse-catalog-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const disc=(name,serial,complete=true)=>{ const p=path.join(root,name,'PS3_GAME');fs.mkdirSync(path.join(p,'USRDIR'),{recursive:true});fs.writeFileSync(path.join(p,'PARAM.SFO'),sfo({TITLE:'Real title',TITLE_ID:serial,CATEGORY:'DG'}));if(complete)fs.writeFileSync(path.join(p,'USRDIR','EBOOT.BIN'),'disc');fs.writeFileSync(path.join(p,'ICON0.PNG'),'art'); };
  disc('Disc1','BCES00001');disc('Duplicate','BCES00001');disc('Incomplete','BCES00002',false);
  fs.writeFileSync(path.join(root,'wrong-console.pkg'),'package');fs.writeFileSync(path.join(root,'raw.iso'),'image');
  const c=streamCatalog('ps3',{hostRoot:root,folderMarker:'PS3_GAME',exts:new Set(['.pkg','.iso'])},root);
  assert.equal(c.games.length,1);assert.equal(c.games[0].name,'Real title');assert.match(c.games[0].img,/^\/stream\/art\?/);
  assert.deepEqual(c.excluded,{packages:1,images:1,duplicates:1,unreadable:1});
});
test('Xbox release folders become readable titles and distinct discs remain selectable',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'retroverse-xbox-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  for(const disc of [1,2]){const p=path.join(root,'Metal Gear Solid HD Collection - COMPLEX - XBOX360','DVD '+disc);fs.mkdirSync(p,{recursive:true});fs.writeFileSync(path.join(p,'complex-mgshdd'+disc+'.iso'),'disc');}
  const c=streamCatalog('xbox360',{hostRoot:root,exts:new Set(['.iso'])},root);
  assert.deepEqual(c.games.map(g=>g.name),['Metal Gear Solid HD Collection — Disc 1','Metal Gear Solid HD Collection — Disc 2']);
  assert.equal(cleanStreamTitle('Tomb Raider [MULTI5] WwW.GamesTorrents.CoM'),'Tomb Raider');
});
test('wrapper helper shells are not mistaken for a running emulator',()=>{
  const pattern='/opt/AppDir/AppRun.wrapped';
  assert.equal(streamProcessPresent('123 bash -c while pgrep -f '+pattern,pattern),false);
  assert.equal(streamProcessPresent('124 /opt/AppDir/AppRun.wrapped game',pattern),true);
  assert.equal(streamProcessPresent('',pattern),false);
});
test('launch failures explain missing mounts, firmware and orphan instances without exposing logs',()=>{
  assert.match(streamFailure('E[BOOT]: Cannot stat /private/game.chd'),/cannot read/);
  assert.match(streamFailure('Boot failed: reason: Firmware is missing'),/firmware/);
  assert.match(streamFailure('Another instance of RPCS3 is running'),/previous PS3/);
  assert.match(streamFailure("cubeb_pulse.c:1177: pulse_stream_get_latency: Assertion '!negative' failed"),/audio backend crashed/);
  assert.equal(streamFailure('Using Vulkan on NVIDIA RTX 5070'),null);
});

test('old browser sessions cannot stop a newer game; legacy Android stops remain compatible',()=>{
  assert.equal(ownsStreamSession('old-launch',{id:'new-launch'}),false);
  assert.equal(ownsStreamSession('new-launch',{id:'new-launch'}),true);
  assert.equal(ownsStreamSession('old-launch',undefined),false);
  assert.equal(ownsStreamSession(undefined,{id:'new-launch'}),true);
});
