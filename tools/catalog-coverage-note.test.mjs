import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../docs/assets/app.js', import.meta.url), 'utf8');
const start = source.indexOf('function playableHere(');
const end = source.indexOf('async function routeSystem(', start);
const context = {};
vm.createContext(context);
vm.runInContext(source.slice(start, end), context);

test('a failed browser boot keeps the server reason and leaves the player', () => {
  assert.equal(context.bootFailureText(new Error("HTTP 404")), "HTTP 404");
  assert.equal(context.bootFailureText(new Error("This console has no browser emulator.")), "This console has no browser emulator.");
  assert.equal(context.bootFailureText(0), "Couldn't load that ROM — go back and try another.");
  const at = source.indexOf('console.error("RetroVerse emulator boot failed"');
  const body = source.slice(at, at + 700);
  assert.match(body, /__emuUp = false/);
  assert.match(body, /bootFailureText/);
  assert.doesNotMatch(body, /loadEl\.textContent = "Couldn't load that ROM/);
});

test('continue playing names a save-state, not an in-game save', () => {
  assert.match(context.continuePlayingNote(), /cloud save-state/);
  assert.match(context.continuePlayingNote(), /game's own save is separate/);
  assert.match(context.continuePlayingNote(), /Nintendo 64/);
  assert.match(context.continuePlayingNote(), /every 30 seconds/);
  assert.equal(context.browserSaveInterval("300", null), "30");
  assert.equal(context.browserSaveInterval(null, null), "30");
  assert.equal(context.browserSaveInterval("60", null), "");
  assert.equal(context.browserSaveInterval("0", null), "");
  assert.equal(context.browserSaveInterval("300", "30"), "");
  const exitBody = source.slice(source.indexOf("function exitPlayer("), source.indexOf("window.exitPlayer"));
  assert.doesNotMatch(exitBody, /saveSaveFiles|getState|pause\(/);
  assert.doesNotMatch(exitBody, /started = false/);
  assert.ok(exitBody.indexOf("bye: true") > 0 && exitBody.indexOf("bye: true") < exitBody.indexOf("location.replace"));
  assert.ok(exitBody.indexOf("emuCleanup") < exitBody.indexOf("bye: true"));
  assert.doesNotMatch(source, /cloud saves load automatically/);
  assert.doesNotMatch(source, /emulator menu and it syncs here automatically/);
});

test('browser play pages do not call themselves a stream', () => {
  assert.match(source, /ready to run in your browser/);
  assert.doesNotMatch(source, /Streamed from the home server/);
});

test('thin catalogs explain missing genre and player counts', () => {
  const note = context.catalogCoverageNote(32, 6, 6);
  assert.match(note, /Genre is listed for 6 of 32/);
  assert.match(note, /Player count is listed for 6 of 32/);
  assert.match(note, /stay out of 2\+ players/);
});

test('an internal executable launches its prepared game folder', () => {
  assert.equal(context.streamFolderForExecutable('Super Smash Bros. for Wii U [AXFE01]/code/cross_f.rpx'), 'Super Smash Bros. for Wii U [AXFE01]');
  assert.equal(context.streamFolderForExecutable('Mario Kart 8/code/Turbo.rpx'), 'Mario Kart 8');
  assert.equal(context.streamFolderForExecutable('Celeste.nsp'), '');
  assert.equal(context.streamFolderForExecutable('code/only.rpx'), '');
  const play = source.slice(source.indexOf('async function routePlayGame'), source.indexOf('window.__emuUp = true'));
  assert.ok(play.includes('preparedStreamFile'));
  assert.ok(play.includes('launchFile'));
});

test('other discs stay with the same game', () => {
  assert.equal(context.streamDiscNumber({ file: 'Grandia 3 CD1.ISO', name: 'Grandia III [Disc 1 of 2]' }), 1);
  assert.equal(context.streamDiscNumber({ disc: 2, file: 'x', name: 'y' }), 2);
  assert.equal(context.streamDiscNumber({ file: 'Devil May Cry 2.ISO', name: 'Devil May Cry 2' }), 0);
  assert.equal(context.streamDiscBase('Grandia III [Disc 2 of 2]'), 'grandia iii');
  assert.equal(context.streamDiscBase('Devil May Cry 2 CD 2'), 'devil may cry 2');
  const games = [
    { name: 'Grandia III [Disc 1 of 2]', file: 'Grandia 3 CD1.ISO' },
    { name: 'Grandia III [Disc 2 of 2]', file: 'Grandia 3 CD2.ISO' },
    { name: 'Devil May Cry 2', file: 'Devil May Cry 2.ISO' },
    { name: 'Devil May Cry 2 CD 2', file: 'Devil May Cry 2 CD 2.ISO' },
    { name: 'Another Game', file: 'Another Game.ISO' },
  ];
  assert.deepEqual(context.streamDiscSiblings(games[0], games).map((g) => g.file), ['Grandia 3 CD2.ISO']);
  assert.deepEqual(context.streamDiscSiblings(games[2], games).map((g) => g.file), ['Devil May Cry 2 CD 2.ISO']);
  assert.deepEqual(context.streamDiscSiblings(games[4], games), []);
  const repeated = [
    { name: 'Final Fantasy IX', file: 'FF9 Disc 2.iso', id: 'a' },
    { name: 'Final Fantasy IX', file: 'FF9 Europe Disc 2.iso', id: 'b' },
    { name: 'Final Fantasy IX', file: 'FF9 Disc 1.iso', id: 'c' },
  ];
  assert.equal(context.streamDiscLinks(repeated[0], repeated).length, 0);
  assert.equal(context.streamDiscLinks(games[0], games).length, 1);
});

test('search finds a renamed internal file by the game title', () => {
  const smash = context.displayNameMatches([{
    id: 'c', name: 'cross_f', file: 'Super Smash Bros. for Wii U [AXFE01]/code/cross_f.rpx',
  }], 'wiiu', 'smash');
  assert.equal(smash.length, 1);
  assert.equal(smash[0].name, 'Super Smash Bros. for Wii U');
  assert.equal(smash[0]._sys, 'wiiu');
  const same = context.displayNameMatches([{
    id: 'm', name: 'Mario Kart 8', file: 'Mario Kart 8/code/Turbo.rpx',
  }], 'wiiu', 'mario');
  assert.equal(same.length, 0);
  const body = source.slice(source.indexOf('async function routeSearch'));
  assert.ok(body.indexOf('displayNameHits') < body.indexOf('tileGrid('));
});

test('an internal executable uses its game folder name', () => {
  assert.equal(context.catalogDisplayName({
    name: 'cross_f',
    file: 'Super Smash Bros. for Wii U [AXFE01]/code/cross_f.rpx',
  }), 'Super Smash Bros. for Wii U');
  assert.equal(context.catalogDisplayName({
    name: 'Mario Kart 8',
    file: 'Mario Kart 8/code/Turbo.rpx',
  }), 'Mario Kart 8');
  assert.equal(context.catalogDisplayName({
    name: 'Celeste',
    file: 'Celeste.nsp',
  }), 'Celeste');
});

test('the search box does not suggest a save dump by its id', () => {
  assert.equal(context.looksLikeDumpName('01006F8002326000'), true);
  assert.equal(context.looksLikeDumpName('5A1C099000657278DF93DCAD077EC5F1'), true);
  assert.equal(context.looksLikeDumpName('Atsumare Doubutsu no Mori'), false);
  assert.equal(context.looksLikeDumpName('01006F800232600'), false);
  const box = source.slice(source.indexOf('qi.addEventListener("input"'));
  assert.ok(box.indexOf('dropSupportRows') < box.indexOf('acRender()'));
});

test('search drops a save once its catalog file is known', () => {
  const body = source.slice(source.indexOf('async function routeSearch'));
  const filterAt = body.indexOf('catalogSupportFile(g.file)');
  const gridAt = body.indexOf('tileGrid(');
  assert.ok(filterAt > 0 && gridAt > filterAt);
});

test('a save dumped into the catalog is not a game', () => {
  assert.equal(context.catalogSupportFile('save/000/01006F8002326000.zip'), true);
  assert.equal(context.catalogSupportFile('Game/save/slot.zip'), true);
  assert.equal(context.catalogSupportFile('Animal Crossing New Horizons.xci'), false);
  assert.equal(context.catalogSupportFile('saves/not-a-directory-name.nsp'), false);
  assert.equal(context.catalogSupportFile('Super Mario Bros/p2p-smbros3.r00'), true);
  assert.equal(context.catalogSupportFile('resident-evil_meta.sqlite'), true);
  assert.equal(context.catalogSupportFile('Yu-Gi-Oh/tmd.0'), true);
  assert.equal(context.catalogSupportFile('Xenoblade Chronicles X/Update v32.7z'), false);
  assert.equal(context.catalogSupportFile('Game.7z'), false);
  assert.equal(context.catalogSupportNote('Game/save/slot.zip'), 'This is a save file, not a separate game.');
  assert.equal(context.catalogSupportNote('resident-evil_meta.sqlite'), 'This is not a separate game.');
  assert.equal(context.catalogSupportNote('Animal Crossing.xci'), '');
  assert.equal(context.uniqueStreamSibling('Xenoblade Chronicles X/Update v32.7z', [
    'Xenoblade Chronicles X/Xenoblade Chronicles X (USA)',
  ]), 'Xenoblade Chronicles X/Xenoblade Chronicles X (USA)');
  assert.equal(context.uniqueStreamSibling('Xenoblade Chronicles X/Update v32.7z', [
    'Xenoblade Chronicles X/Disc 1',
    'Xenoblade Chronicles X/Disc 2',
  ]), '');
  assert.equal(context.uniqueStreamSibling('Fable.iso', ['Fable.iso']), '');
  assert.equal(context.catalogDisplayName({
    name: 'Update v32',
    file: 'Xenoblade Chronicles X/Update v32.7z',
  }), 'Xenoblade Chronicles X');
});

test('an unprepared catalog copy does not offer a stream launch', () => {
  assert.equal(context.streamPlayOffer(true, false, false), 'browser');
  assert.equal(context.streamPlayOffer(false, true, true), 'stream');
  assert.equal(context.streamPlayOffer(false, true, false), 'unprepared');
  assert.equal(context.streamPlayOffer(false, false, false), '');
});

test('a streamed game opened as Play goes to its stream page', () => {
  assert.equal(context.launchHref('ps3', 'Diablo/BLUS31437', false, true), '#/stream/ps3/Diablo/BLUS31437');
  assert.equal(context.launchHref('ps3', 'A B/C', false, true), '#/stream/ps3/A%20B/C');
  assert.equal(context.launchHref('snes', 'Zelda.sfc', true, false), '#/play/snes/Zelda.sfc');
  assert.equal(context.launchHref('ps4', 'missing', false, false), '');
  const body = source.slice(source.indexOf('async function routePlayGame'));
  const beforePlayer = body.slice(0, body.indexOf('window.__emuUp = true'));
  const asked = beforePlayer.indexOf('preparedStreamFile');
  const moved = beforePlayer.indexOf('location.replace');
  assert.ok(asked >= 0 && moved > asked);
  assert.match(beforePlayer, /not prepared for streaming/);
  assert.ok(body.indexOf('launchHref') < body.indexOf('__emuUp'));
});

test('a guest press cannot move player 1', () => {
  const start = source.indexOf('function npRemotePlayer(');
  const end = source.indexOf('function npFreshOffer(', start);
  const context = { calls: [] };
  vm.createContext(context);
  vm.runInContext(`function npCore(p, i, v) { calls.push([p, i, v]); }\n${source.slice(start, end)}\nthis.NP = { rxSeq: {}, inputsApplied: 0 };`, context);
  assert.equal(context.npApplyRemoteInput({ t: 'i', p: 0, i: 8, v: 1, s: 1 }, 1), true);
  assert.equal(context.npApplyRemoteInput({ t: 'i', p: 0, i: 8, v: 0, s: 1 }, 1), false);
  assert.equal(context.npApplyRemoteInput({ t: 'i', p: 1, i: 8, v: 0, s: 2 }, 1), true);
  assert.equal(context.npApplyRemoteInput({ t: 'i', p: 0, i: 9, v: 1, s: 1 }, 2), true);
  assert.equal(JSON.stringify(context.calls), JSON.stringify([[1, 8, 1], [1, 8, 0], [2, 9, 1]]));
  assert.equal(context.npRemotePlayer(0, 0), 0);
  const extra = source.slice(source.indexOf('function npOpenExtra('), source.indexOf('async function npHandleSig('));
  assert.equal(extra.split('npApplyRemoteInput(m, rec.slot)').length, 3);
});

test('muting a party announces it without waiting for the slow refresh', () => {
  const body = source.slice(source.indexOf('function voiceSetMuted('), source.indexOf('function npApplyMicMute('));
  assert.match(body, /\/party\/ping/);
  assert.match(body, /muted: PARTY\.muted/);
  assert.ok(body.indexOf('PARTY.micTrack.enabled') < body.indexOf('/party/ping'));
});

test('a stuck party link is replaced and a brief disconnect is not', () => {
  const start = source.indexOf('function partyPeerDead(');
  const end = source.indexOf('function partyPeerFor(', start);
  const context = {};
  vm.createContext(context);
  vm.runInContext(source.slice(start, end), context);
  const dropped = { connectionState: 'disconnected', iceConnectionState: 'connected' };
  assert.equal(context.partyPeerStale(dropped, 1000), false);
  assert.equal(context.partyPeerStale(dropped, 5000), true);
  const stuck = { connectionState: 'connecting', iceConnectionState: 'checking' };
  assert.equal(context.partyPeerStale(stuck, 1000), false);
  assert.equal(context.partyPeerStale(stuck, 21000), true);
  const up = { connectionState: 'connected', iceConnectionState: 'connected', _downSince: 5 };
  assert.equal(context.partyPeerStale(up, 99999), false);
  assert.equal(up._downSince, 0);
  const sig = source.slice(source.indexOf('async function partyHandleSig('), source.indexOf('function partyReconcile('));
  const guard = sig.indexOf('p.gen !== pc._offerGen');
  const apply = sig.indexOf('p.sdp.type === "answer" && pc.signalingState === "have-local-offer"');
  assert.ok(guard > 0 && guard < apply);
  const offer = sig.slice(sig.indexOf('p.sdp.type === "offer"'), sig.indexOf('p.sdp.type === "answer"'));
  assert.match(offer, /target = partyPeerFor\(m\.from\)/);
});

test('a guest does not answer a netplay offer twice', () => {
  const start = source.indexOf('function npFreshOffer(');
  const end = source.indexOf('\nfunction ', start + 10);
  const context = {};
  vm.createContext(context);
  vm.runInContext(`${source.slice(start, end)}\nthis.NP = {};`, context);
  const offer = { type: 'offer', sdp: 'v=0' };
  assert.equal(context.npFreshOffer(offer, 1), true);
  context.NP.answeredGen = 1;
  assert.equal(context.npFreshOffer(offer, 1), false);
  assert.equal(context.npFreshOffer(offer, 2), true);
  context.NP = { answeredSdp: 'v=0' };
  assert.equal(context.npFreshOffer(offer, 0), false);
  const fn = source.slice(source.indexOf('async function npHandleSig('), source.indexOf('function npPoll('));
  assert.ok(fn.indexOf('!npFreshOffer(desc, pl.gen)') < fn.indexOf('npLog("answer sent")'));
  assert.match(fn, /pl\.gen !== NP\.offerGen/);
});

test('an old quit does not offer to stop the newer game', () => {
  const replaced = context.stopFailure('A newer game has replaced this session. It has not been stopped.');
  assert.equal(replaced.retry, false);
  assert.equal(replaced.phase, 'This session was replaced');
  const missed = context.stopFailure('Stop has not been confirmed.');
  assert.equal(missed.retry, true);
});

test('a running launch is not quit when the dialog is still open', () => {
  const body = source.slice(source.indexOf('function launchStream('), source.indexOf('// The stream itself is another site'));
  assert.match(body, /i < 600 && !session\.closed && !session\.cancelled && !running/);
  assert.doesNotMatch(body, /i < 120/);
  const timeout = body.indexOf('Launch timed out');
  assert.match(body.slice(timeout - 120, timeout), /!running/);
});

test('surprise me skips a metadata file', () => {
  const games = [
    { name: 'amiga-500-Collection_meta', file: 'amiga-500-Collection_meta.sqlite' },
    { name: 'Defender of the Crown', file: 'Defender of the Crown.zip' },
  ];
  assert.deepEqual(context.surpriseCandidates(games).map((g) => g.name), ['Defender of the Crown']);
  const body = source.slice(source.indexOf('async function surpriseMe'));
  assert.ok(body.indexOf('surpriseCandidates') < body.indexOf('location.hash'));
});

test('a streamed console counts as playable on this site', () => {
  assert.equal(context.playableHere({id: 'snes', playable: true}, []), true);
  assert.equal(context.playableHere({id: 'ps3', playable: false}, ['ps3', 'gc']), true);
  assert.equal(context.playableHere({id: 'ps4', playable: false}, ['ps3', 'gc']), false);
  assert.equal(context.playableHere({id: 'tic80', playable: false}, []), false);
});

test('two-digit player counts count as local multiplayer', () => {
  assert.equal(context.localMultiplayer('1'), false);
  assert.equal(context.localMultiplayer('0'), false);
  assert.equal(context.localMultiplayer(''), false);
  assert.equal(context.localMultiplayer('1-2'), true);
  assert.equal(context.localMultiplayer('1-10'), true);
  assert.equal(context.localMultiplayer('10'), true);
  assert.equal(context.localMultiplayer('4+'), true);
  assert.equal(context.localMultiplayer('multi'), true);
});

test('complete and empty catalogs stay quiet', () => {
  assert.equal(context.catalogCoverageNote(100, 90, 90), '');
  assert.equal(context.catalogCoverageNote(19, 0, 0), '');
});
