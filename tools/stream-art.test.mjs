import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {streamArtOverrides,streamCatalog} from '../server/stream-support.mjs';
test('curated covers match exact releases and skip missing or invalid local assets',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'stream-art-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const site=path.join(root,'docs'),roms=path.join(root,'roms');
 fs.mkdirSync(path.join(site,'assets/stream-covers/xbox360'),{recursive:true});fs.mkdirSync(roms);
 const img='assets/stream-covers/xbox360/53510823-test.webp';fs.writeFileSync(path.join(site,img),'test');
 fs.writeFileSync(path.join(roms,'ambiguous.iso'),'');fs.writeFileSync(path.join(roms,'another.iso'),'');
 const records=[{sys:'xbox360',file:'ambiguous.iso',img,name:'Rise of the Tomb Raider',titleId:'53510823'},
  {sys:'xbox360',file:'another.iso',img:'../../secrets'},
  {sys:'ps3',file:'other.iso',img},
  {sys:'xbox360',file:'missing.iso',img:'assets/stream-covers/xbox360/missing.webp'}];
 fs.writeFileSync(path.join(root,'stream-art.json'),JSON.stringify({records}));
 assert.equal(streamArtOverrides('xbox360',site).size,1);
 const {games}=streamCatalog('xbox360',{hostRoot:roms,exts:new Set(['.iso'])},site);
 assert.equal(games.find(g=>g.file==='ambiguous.iso').name,'Rise of the Tomb Raider');
 assert.equal(games.find(g=>g.file==='ambiguous.iso').titleId,'53510823');
 assert.equal(games.find(g=>g.file==='another.iso').img,undefined);
});
test('every curated cover is present, hash verified and has source provenance',()=>{
 const root=new URL('../',import.meta.url),manifest=JSON.parse(fs.readFileSync(new URL('stream-art.json',root)));
 assert.equal(manifest.records.filter(r=>r.sys==='xbox360').length,32);
 const seen=new Set();
 for(const record of manifest.records){
  assert.ok(!seen.has(record.sys+'\0'+record.file));seen.add(record.sys+'\0'+record.file);
  if(record.titleId) assert.match(record.titleId,/^[A-Z0-9-]+$/);assert.ok(record.source&&record.match);
  const bytes=fs.readFileSync(new URL('docs/'+record.img,root));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),record.sha256);
  assert.equal(bytes.toString('ascii',0,4),'RIFF');assert.equal(bytes.toString('ascii',8,12),'WEBP');
 }
});
