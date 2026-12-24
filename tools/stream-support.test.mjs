import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { splitWbfsMissingPart, WBFS_SPLIT_SIZE, parseSfo, cleanStreamTitle, streamCatalog, streamFailure, streamOpenFailure, streamProcessPresent, ownsStreamSession, launchHoldFromJobPoll, attachStreamChecks, streamSummary, searchStreamCatalogs } from '../server/stream-support.mjs';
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
  assert.deepEqual(c.excluded,{packages:1,images:1,duplicates:1,unreadable:1,sidecars:0,missingDisc:0});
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
test('stream redirect failures distinguish stop, replacement and preparation races',()=>{
 assert.match(streamOpenFailure({phase:'stopping'},true),/session has stopped/i);
 assert.match(streamOpenFailure({phase:'stopped'},true),/start it again/i);
 assert.match(streamOpenFailure({phase:'replaced'},true),/replaced this session/i);
 assert.match(streamOpenFailure({phase:'starting'},true),/still preparing/i);
 assert.match(streamOpenFailure({phase:'running'},false),/replaced or is no longer available/i);
});
test('launch failures explain missing mounts, firmware and orphan instances without exposing logs',()=>{
  assert.match(streamFailure('E[BOOT]: Cannot stat /private/game.chd'),/cannot read/);
  assert.match(streamFailure('Boot failed: reason: Firmware is missing'),/firmware/);
  assert.match(streamFailure('Another instance of RPCS3 is running'),/previous PS3/);
  assert.match(streamFailure("cubeb_pulse.c:1177: pulse_stream_get_latency: Assertion '!negative' failed"),/audio backend crashed/);
  assert.equal(streamFailure('Using Vulkan on NVIDIA RTX 5070'),null);
});

test('an open launch dialog keeps its own game from the idle cutoff',()=>{
  const current = { id: 'launch-2', phase: 'starting' };
  assert.equal(launchHoldFromJobPoll(current, current, 1000), 46000);
  assert.equal(launchHoldFromJobPoll({ id: 'launch-1', phase: 'starting' }, current, 1000), 0);
  assert.equal(launchHoldFromJobPoll({ id: 'launch-2', phase: 'running' }, current, 1000), 46000);
  assert.equal(launchHoldFromJobPoll({ id: 'launch-2', phase: 'stopped', stopped: true }, current, 1000), 0);
  assert.equal(launchHoldFromJobPoll({ id: 'launch-2', phase: 'failed' }, current, 1000), 0);
});
test('old browser sessions cannot stop a newer game; legacy Android stops remain compatible',()=>{
  assert.equal(ownsStreamSession('old-launch',{id:'new-launch'}),false);
  assert.equal(ownsStreamSession('new-launch',{id:'new-launch'}),true);
  assert.equal(ownsStreamSession('old-launch',undefined),false);
  assert.equal(ownsStreamSession(undefined,{id:'new-launch'}),true);
});
test('cleaned Xbox release titles reuse unique metadata while keeping disc files distinct',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'retroverse-details-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const roms=path.join(root,'roms'),site=path.join(root,'site');fs.mkdirSync(path.join(site,'data'),{recursive:true});
 for(const n of [1,2]) { const dir=path.join(roms,'Metal Gear Solid HD Collection - COMPLEX - XBOX360','DVD '+n);fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'code.iso'),'game'); }
 fs.writeFileSync(path.join(site,'data/xbox360.json'),JSON.stringify([{id:'mgs',name:'Metal Gear Solid HD Collection',file:'old-name.iso',img:'existing-cover.webp',desc:'Catalog description',players:'1',genre:'Action',year:2011}]));
 const games=streamCatalog('xbox360',{hostRoot:roms,exts:new Set(['.iso'])},site).games;
 assert.equal(games.length,2);assert.deepEqual(games.map(g=>g.disc),[1,2]);
 for(const g of games) { assert.equal(g.img,'existing-cover.webp');assert.equal(g.desc,'Catalog description');assert.equal(g.players,'1');assert.equal(g.metadataId,'mgs'); }
 assert.notEqual(games[0].file,games[1].file);
 const compact=streamSummary(games[0]);assert.equal(compact.desc,undefined);assert.equal(compact.genre,'Action');
});
test('ambiguous title metadata never guesses a cover',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'retroverse-ambiguous-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 fs.mkdirSync(path.join(root,'data'));fs.mkdirSync(path.join(root,'roms','Example - COMPLEX'),{recursive:true});fs.writeFileSync(path.join(root,'roms','Example - COMPLEX','code.iso'),'game');
 fs.writeFileSync(path.join(root,'data/xbox360.json'),JSON.stringify([{name:'Example',file:'a.iso',img:'a.webp'},{name:'Example',file:'b.iso',img:'b.webp'}]));
 assert.equal(streamCatalog('xbox360',{hostRoot:path.join(root,'roms'),exts:new Set(['.iso'])},root).games[0].img,undefined);
});
test('compatibility claims require a dated exact system/release record',()=>{
 const games=[{name:'Prepared',file:'one',serial:'SERIAL1'},{name:'Other',file:'two'}];
 attachStreamChecks(games,'ps3',[{sys:'ps3',serial:'SERIAL1',status:'boot',date:'2026-12-11',evidence:'Reached menu',checks:{boot:'passed'}}]);
 assert.equal(games[0].compatibility.status,'boot');assert.equal(games[0].compatibility.checks.gameplay,undefined);assert.equal(games[1].compatibility.status,'untested');
 attachStreamChecks(games,'dreamcast',[{sys:'ps3',serial:'SERIAL1',status:'gameplay',date:'2026-12-11'}]);assert.ok(games.every(g=>g.compatibility.status==='untested'));
 attachStreamChecks(games,'ps3',[{sys:'ps3',file:'two',status:'gameplay',date:'unknown'}]);assert.ok(games.every(g=>g.compatibility.status==='untested'));
});
test('PS3 gameplay evidence leaves physical controller and saves unverified',()=>{
 const records=JSON.parse(fs.readFileSync(new URL('../stream-checks.json',import.meta.url),'utf8')).records;
 const games=[{name:'LittleBigPlanet',file:'BCES00141',serial:'BCES00141'}];
 attachStreamChecks(games,'ps3',records);
 assert.equal(games[0].compatibility.status,'gameplay');
 assert.equal(games[0].compatibility.checks.gameplay,'passed');
 assert.equal(games[0].compatibility.checks.controller,'not_tested');
 assert.equal(games[0].compatibility.checks.saves,'not_tested');
 assert.match(games[0].compatibility.evidence,/streamed on-screen A\/Cross/);
 assert.match(games[0].compatibility.evidence,/27\.13 FPS/);
 assert.equal(games[0].compatibility.checks.audio,'not_tested');
 assert.match(games[0].compatibility.evidence,/4974 of 32767/);
});
test('prepared stream search uses cleaned titles, bounds results and omits long descriptions',()=>{
 const games=searchStreamCatalogs({ps3:[{name:'LittleBigPlanet',file:'prepared/folder',desc:'long',compatibility:{status:'boot'}}],xbox360:[{name:'Halo 3 — Disc 1',file:'disc1.iso'}]},'little big planet');
 assert.equal(games.length,1);assert.equal(games[0].name,'LittleBigPlanet');assert.equal(games[0].sys,'ps3');assert.equal(games[0].desc,undefined);
 assert.equal(searchStreamCatalogs({xbox360:[{name:'Halo 3',file:'a'},{name:'Halo 3 — Disc 2',file:'b'}]},'halo',1).length,1);
 assert.deepEqual(searchStreamCatalogs({ps3:games},''),[]);
});

test('macOS resource sidecars never become launchable disc images',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'stream-sidecars-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 fs.writeFileSync(path.join(root,'._gdl-0002.chd'),'resource fork');
 fs.writeFileSync(path.join(root,'gdl-0002.chd'),'disc');
 const catalog=streamCatalog('naomigd',{hostRoot:root,exts:new Set(['.chd'])},root);
 assert.deepEqual(catalog.games.map(g=>g.file),['gdl-0002.chd']);
 assert.equal(catalog.excluded.sidecars,1);
});

test('a lone first half of a split WBFS is hidden as an incomplete dump',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'retroverse-wbfs-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const make=(name,size)=>{const fd=fs.openSync(path.join(root,name),'w');fs.ftruncateSync(fd,size);fs.closeSync(fd);};
  make('Lone.wbfs',WBFS_SPLIT_SIZE);make('Split.wbfs',WBFS_SPLIT_SIZE);make('Split.wbf1',1024);make('Small.wbfs',1024);
  assert.equal(splitWbfsMissingPart(path.join(root,'Lone.wbfs')),true);
  assert.equal(splitWbfsMissingPart(path.join(root,'Split.wbfs')),false);
  const c=streamCatalog('wii',{hostRoot:root,exts:new Set(['.wbfs'])},root);
  assert.deepEqual(c.games.map(g=>g.file).sort(),['Small.wbfs','Split.wbfs']);
  assert.equal(c.excluded.unreadable,1);
});

test('GD-ROM arcade zips without their .chd are hidden; cartridges and present discs stay', async () => {
  const { arcadeDiscMissing } = await import('../server/stream-support.mjs');
  const { execFileSync } = await import('node:child_process');
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gd-'));
  const zip = (name, bytes) => { const f = path.join(dir, 'x.bin'); fs.writeFileSync(f, Buffer.alloc(bytes)); execFileSync('python3', ['-I', '-c', 'import zipfile,sys; zipfile.ZipFile(sys.argv[1],"w").write(sys.argv[2],"chip.bin")', path.join(dir, name), f]); fs.unlinkSync(f); return path.join(dir, name); };
  const gd = zip('vf4.zip', 1024), cart = zip('clubk.zip', 3 * 1024 * 1024);
  assert.equal(arcadeDiscMissing(gd), true);
  assert.equal(arcadeDiscMissing(cart), false);
  fs.mkdirSync(path.join(dir, 'vf4')); fs.writeFileSync(path.join(dir, 'vf4', 'gds-0012.chd'), '');
  assert.equal(arcadeDiscMissing(gd), false);
  fs.rmSync(dir, { recursive: true });
});
