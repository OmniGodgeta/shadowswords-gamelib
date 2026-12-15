import test from 'node:test';
import assert from 'node:assert/strict';
import {presetSettings, reconnectTarget, streamContext} from '../server/stream-client/stream-controls.mjs';
const limits = {framerate:{min:8,max:120},video_bitrate:{min:100,max:20000},rate_control_mode:{value:'crf',allowed:['cbr','crf']},enable_rate_control:{value:true}};
test('presets select CBR so bitrate targets affect encoding, and never change display size',()=>{
  assert.deepEqual(presetSettings('lighter',limits),{rate_control_mode:'cbr',framerate:30,video_bitrate:4000});
  assert.deepEqual(presetSettings('balanced',limits),{rate_control_mode:'cbr',framerate:60,video_bitrate:8000});
  assert.deepEqual(presetSettings('sharper',limits),{rate_control_mode:'cbr',framerate:60,video_bitrate:16000});
});
test('missing capabilities, locked modes and unsupported rates are rejected',()=>{
  assert.throws(()=>presetSettings('unknown',limits));
  assert.throws(()=>presetSettings('balanced',null),/Waiting/);
  assert.throws(()=>presetSettings('sharper',{...limits,video_bitrate:{min:100,max:8000}}),/outside/);
  assert.throws(()=>presetSettings('balanced',{...limits,rate_control_mode:{locked:true,value:'crf'}}),/locked/);
  assert.throws(()=>presetSettings('balanced',{...limits,enable_rate_control:{value:false}}),/locked/);
});
test('reconnect checks exactly the requested session and does not start a new emulator',async()=>{
  const calls=[];
  const fetcher=async(url,options)=>{calls.push([url,options]);return {ok:true,json:async()=>({id:'job-id',phase:'running'})};};
  assert.equal(await reconnectTarget(fetcher,'https://example.test','job-id'),'https://example.test/stream/open?job=job-id');
  assert.equal(calls.length,1); assert.equal(calls[0][0],'https://example.test/stream/job?id=job-id');
  assert.equal(calls[0][1].cache,'no-store'); assert.equal(calls[0][1].method,undefined);
});
test('stopped, replaced, failed or mismatched sessions cannot reconnect',async()=>{
  for(const state of [{id:'j',phase:'stopped'},{id:'j',phase:'replaced'},{id:'j',phase:'failed'},{id:'newer',phase:'running'},{id:'j',phase:'running',stopped:true}]) {
    await assert.rejects(()=>reconnectTarget(async()=>({ok:true,json:async()=>state}),'https://example.test','j'),/ended or was replaced/);
  }
});
test('network and invalid responses get readable retry guidance',async()=>{
  await assert.rejects(()=>reconnectTarget(async()=>{throw new TypeError('Failed to fetch');},'https://example.test','j'),/Check your connection/);
  await assert.rejects(()=>reconnectTarget(async()=>({status:503}),'https://example.test','j'),/unavailable/);
  await assert.rejects(()=>reconnectTarget(async()=>({ok:true,json:async()=>{throw new SyntaxError('bad JSON');}}),'https://example.test','j'),/could not be read/);
});
test('console return routes and roles are scoped and validated',()=>{
  const owner=streamContext('https://example.test:8726/?rvjob=j&rvsys=dreamcast');
  assert.equal(owner.sys,'dreamcast');assert.equal(owner.returnPath,'/#/stream/dreamcast');assert.equal(owner.owner,true);
  for(const hash of ['#shared','#player2','#player3','#player4']) {
    const context=streamContext('https://example.test/?rvjob=j&rvsys=wii'+hash);
    assert.equal(context.owner,false);assert.equal(context.fragment,hash);
    assert.equal(context.player,hash!=='#shared');
  }
  assert.equal(streamContext('https://example.test/?rvjob=j&rvsys=unknown'),null);
  assert.equal(streamContext('https://example.test/?rvsys=ps3'),null);
  assert.equal(streamContext('https://example.test/?rvjob=j').sys,'bigscreen');
});
test('reconnect preserves spectator/player role and rejects unsupported views',async()=>{
  const fetcher=async()=>({ok:true,json:async()=>({id:'j',phase:'running'})});
  for(const hash of ['#shared','#player2','#player3','#player4']) assert.equal(await reconnectTarget(fetcher,'https://example.test','j',hash),'https://example.test/stream/open?job=j'+hash);
  await assert.rejects(()=>reconnectTarget(fetcher,'https://example.test','j','#display2'),/reopen this stream view/);
});

test('secure role claims come from the server-issued token, not the fragment hint',()=>{
  const owner=streamContext('https://example.test/?rvjob=j&rvsys=ps3#token=secret&rvrole=owner');
  assert.equal(owner.token,'secret');assert.equal(owner.owner,true);assert.equal(owner.player,false);
  const viewer=streamContext('https://example.test/?rvjob=j&rvsys=ps3#token=secret&rvrole=viewer');
  assert.equal(viewer.owner,false);assert.equal(viewer.player,false);
  const player=streamContext('https://example.test/?rvjob=j&rvsys=ps3#token=secret&rvrole=controller');
  assert.equal(player.owner,false);assert.equal(player.player,true);
});

test('secure reconnect exchanges the session token for a one-time ticket without putting it in the URL',async()=>{
  const calls=[];
  const fetcher=async(url,options={})=>{
    calls.push([url,options]);
    if(url.includes('/stream/job?'))return {ok:true,status:200,json:async()=>({id:'j',phase:'running'})};
    return {ok:true,status:200,json:async()=>({url:'https://example.test/stream/open?t=one-time'})};
  };
  const target=await reconnectTarget(fetcher,'https://example.test','j','#token=secret&rvrole=viewer','secret');
  assert.equal(target,'https://example.test/stream/open?t=one-time');
  assert.equal(calls.length,2);
  assert.equal(calls[1][1].headers.authorization,'Bearer secret');
  assert.ok(!target.includes('secret'));
});
