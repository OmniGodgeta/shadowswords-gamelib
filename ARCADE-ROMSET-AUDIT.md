# Arcade romset audit (2026-12-16)

Every zip was checked file by file (CRC) against each browser emulator's official
list (DAT): FBNeo (libretro master), MAME 2003-Plus and MAME 2003 (0.78).
A game counts as playable when one emulator finds every file it needs.
Rerun: `python3 -I tools/arcade-audit.py <dat> <rom folder> <out.json>`.

| System | zips | playable | to replace |
|---|---|---|---|
| Arcade (MAME) | 2309 | 1781 | 528 |
| Capcom CP System | 136 | 110 | 26 |
| Capcom CP System II | 240 | 218 | 22 |
| Neo Geo | 113 | 113 | 0 |

## Arcade (MAME) — 528 to replace
Folder: `Emulators/Arcade MAME/ROM`

| zip | game | fewest missing files (emulator) |
|---|---|---|
| 1942.zip | 1942 (set 1) | 4/27 (mame2003_plus): 01d_sb-2.bin, 02d_sb-3.bin, k06_sb-1.bin, 01m_sb-9.bin |
| 1942a.zip | 1942 (set 2) | 4/27 (mame2003_plus): 01d_sb-2.bin, 02d_sb-3.bin, k06_sb-1.bin, 01m_sb-9.bin |
| 1942b.zip | 1942 (set 3) | 4/27 (mame2003_plus): 01d_sb-2.bin, 02d_sb-3.bin, k06_sb-1.bin, 01m_sb-9.bin |
| 3countb.zip | 3 Count Bout / Fire Suplex | 3/20 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| 3dobios.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| 3wonders.zip | Three Wonders (World 910520) | 6/19 (mame2003_plus): rte.30a, rte.35a, rte.31a, rte.36a, rte.29a, rte.34a |
| 4dwarrio.zip | 4-D Warriors | 1/15 (mame2003_plus): pr5317.76 |
| 720.zip | 720 Degrees (rev 4) | 2/36 (mame2003_plus): 2134-2a.047, 2136-2cd.047 |
| 720b.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| aafb.zip | All American Football (rev E) | 10/23 (mame2003_plus): 03-28000.u3, 26001-01.2t, 03-28002.u8, 03-28009.u94, 03-28010.u95, 03-28005.u70 … +4 |
| aeroboto.zip | Aeroboto | 3/12 (mame2003_plus): 10c, 10b, 10a |
| airbustr.zip | Air Buster | 2/7 (mame2003_plus): pr12.h19, pr13.l15 |
| airlbios.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| aleck64.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| alg_bios.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| allied.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| alpham2.zip | Alpha Mission II / ASO II - Last Guardian | 3/47 (fbneo): 007-p1.p1, 007-p2.p2, 007-m1.m1 |
| androdun.zip | Andro Dunos | 2/44 (fbneo): 049-m1.m1, 049-v1.v1 |
| aof.zip | Art of Fighting / Ryuuko no Ken | 1/46 (fbneo): 044-m1.m1 |
| aof3.zip | Art of Fighting 3 - The Path of the Warrior / Art of Fighting - Ryuuko no Ken Gaiden | 3/25 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| apb.zip | APB - All Points Bulletin (rev 7) | 5/36 (mame2003_plus): 7128-6f.051, 7129-6n.051, 5134-2a.051, 5135-2bc.051, 5136-2d.051 |
| apb2.zip | APB - All Points Bulletin (rev 2) | 5/36 (mame2003_plus): 2128-6f.051, 2129-6n.051, 1134-2a.051, 1135-2bc.051, 1136-2d.051 |
| ar_bios.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| aristmk5.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| aristmk6.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| ark2jp.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| ark2us.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| arkanoi2.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| astyanax.zip | The Astyanax | 1/24 (mame2003_plus): rd.bpr |
| atarisy1.zip | Atari System 1 BIOS | 1/15 (fbneo): 136032.105.l13 |
| atluspsx.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| atpsx.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| avenger2.zip | Avengers (US set 2) | 3/27 (mame2003_plus): 03.8k, tbb_2bpr.7j, tbb_1bpr.1e |
| avengers.zip | Avengers (US set 1) | 3/27 (mame2003_plus): 03.8k, tbb_2bpr.7j, tbb_1bpr.1e |
| awbios.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| bagman.zip | Bagman | 1/15 (mame2003_plus): r6.bin |
| bagmans.zip | Bagman (Stern set 1) | 1/15 (mame2003_plus): r6.bin |
| bagmans2.zip | Bagman (Stern set 2) | 1/15 (mame2003_plus): r6.bin |
| bagnard.zip | Le Bagnard | 1/15 (mame2003_plus): r6.bin |
| bakatono.zip | Bakatonosama Mahjong Manyuki | 8/46 (fbneo): 036-p1.p1, 036-c1.c1, 036-c2.c2, 036-c3.c3, 036-c4.c4, 036-m1.m1 … +2 |
| batsugun.zip | Batsugun | 1/8 (mame2003_plus): tp030_1a.bin |
| berabohm.zip | Beraboh Man (Japan version C) | 1/25 (mame2003_plus): bm1_p7c.bin |
| bermudaj.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| bionicc.zip | Bionic Commando (US set 1) | 1/25 (mame2003_plus): 63s141.18f |
| bionicc2.zip | Bionic Commando (US set 2) | 1/25 (mame2003_plus): 63s141.18f |
| bjourney.zip | Blue's Journey / Raguy | 1/46 (fbneo): 022-m1.m1 |
| bjtwin.zip | Bomb Jack Twin | 4/9 (mame2003_plus): 93087-1.bin, 93087-2.bin, 8.bpr, 9.bpr |
| blandia.zip | Blandia | 13/13 (mame2003_plus): ux001001.003, ux001002.004, ux001003.202, ux001005.200, ux001007.201, ux001006.063 … +7 |
| blazstar.zip | Blazing Star | 3/24 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| blckgalb.zip | Block Gal (bootleg) | 1/13 (mame2003_plus): pr5317.76 |
| block.zip | Block Block (World 911106 Joystick) | 2/10 (mame2003_plus): ble_05.bin, ble_06.bin |
| blockgal.zip | Block Gal | 1/14 (mame2003_plus): pr5317.76 |
| blstroi2.zip | Blasteroids (rev 2) | 1/25 (mame2003_plus): 1110-8n.057 |
| blstroid.zip | Blasteroids (rev 4) | 1/25 (mame2003_plus): 1110-8n.057 |
| bouldash.zip | Boulder Dash - Boulder Dash Part 2 (World) | 1/19 (mame2003_plus): ta-16.21k |
| brain.zip | Brain | 4/14 (mame2003_plus): bprom.3, bprom.2, bprom.1, pr5317.76 |
| breakrev.zip | Breakers Revenge | 2/48 (fbneo): 245-c5.c5, 245-c6.c6 |
| bstars.zip | Baseball Stars Professional | 2/51 (fbneo): 002-pg.p1, 002-m1.m1 |
| bstars2.zip | Baseball Stars 2 | 1/47 (fbneo): 041-m1.m1 |
| bubsys.zip | Bubble System BIOS | 1/4 (fbneo): boot.bin |
| bullfgtj.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| burningh.zip | Burning Fight (set 2) | 3/19 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| bwidow.zip | Black Widow | 2/10 (mame2003_plus): 136017.105, 136017.106 |
| cabal.zip | Cabal (World, Joystick version) | 4/13 (mame2003): tad-2.7s, tad-1.5e, prom05.8e, prom10.4j |
| cabal2.zip | Cabal (US set 2) | 4/13 (mame2003): tad-2.7s, tad-1.5e, prom05.8e, prom10.4j |
| cabalbl.zip | Cabal (bootleg of Joystick version) | 2/10 (mame2003_plus): tad-2.7s, tad-1.5e |
| cameltru.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| cameltry.zip | Cameltry (US) | 2/6 (mame2003_plus): c38-11, c38-14 |
| canbprot.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| canyon.zip | Canyon Bomber | 3/7 (mame2003_plus): 9499-01.j1, 9503-01.p1, 9491-01.j6 |
| cbuster.zip | Crude Buster (World FX version) | 1/18 (mame2003_plus): mb7114h.18e |
| cbusterj.zip | Crude Buster (Japan) | 1/18 (mame2003_plus): mb7114h.18e |
| cbusterw.zip | Crude Buster (World FU version) | 1/18 (mame2003_plus): mb7114h.18e |
| ccastles.zip | Crystal Castles (version 4) | 3/7 (mame2003_plus): 022-403.bin, 022-404.bin, 022-405.bin |
| ccboot.zip | Crazy Climber (bootleg set 1) | 1/17 (mame2003_plus): ccboot.prm |
| ccboot2.zip | Crazy Climber (bootleg set 2) | 1/17 (mame2003_plus): ccboot.prm |
| cdibios.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| chelnov.zip | Chelnov - Atomic Runner (World) | 4/18 (mame2003_plus): ee08-e.j16, ee11-e.j19, a-j14.bin, a-j18.bin |
| chihiro.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| chplft.zip | Choplifter | 1/15 (mame2003): pr5317.28 |
| chplftb.zip | Choplifter (alternate) | 1/15 (mame2003): pr5317.28 |
| chplftbl.zip | Choplifter (bootleg) | 1/15 (mame2003): pr5317.28 |
| chukatai.zip | Chuka Taisen (World) | 2/12 (mame2003_plus): b44-12w, b44-8742.mcu |
| cischeat.zip | Cisco Heat | 3/30 (mame2003_plus): ch9072.01, ch9072.02, ch9072.03 |
| cninja.zip | Caveman Ninja (World revision 3) | 1/19 (mame2003_plus): mb7122h.7v |
| cninja0.zip | Caveman Ninja (World revision 0) | 1/19 (mame2003_plus): mb7122h.7v |
| cninjau.zip | Caveman Ninja (US) | 1/19 (mame2003_plus): mb7122h.7v |
| contrab.zip | Contra (US bootleg) | 1/12 (mame2003_plus): conprom.53 |
| copsnrob.zip | Cops'n Robbers | 2/18 (mame2003_plus): 5768.n4, 5769.d5 |
| crater.zip | Crater Raider | 1/23 (mame2003_plus): 82s123.12d |
| crsword.zip | Crossed Swords | 1/45 (fbneo): 037-m1.m1 |
| crush.zip | Crush Roller (Kural Samno) | 1/10 (mame2003_plus): 2s140.4a |
| crush2.zip | Crush Roller (Kural Esco - bootleg[Q]) | 1/16 (mame2003_plus): 2s140.4a |
| crush3.zip | Crush Roller (Kural - bootleg[Q]) | 1/16 (mame2003_plus): 2s140.4a |
| crysbios.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| csprint.zip | Championship Sprint (rev 3) | 4/27 (mame2003_plus): 3126-7l.045, 2127-7n.045, 2125-6f.045, 2122-6n.045 |
| cubo.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| cybattlr.zip | Cybattler | 1/12 (mame2003_plus): pr-91028.12 |
| cyberb2p.zip | Cyberball 2072 (2 player, rev 4) | 4/31 (mame2003_plus): 4019-10c.071, 4020-10d.071, 4021-21c.071, 4022-21d.071 |
| cyberbt.zip | Tournament Cyberball 2072 (rev 2) | 6/31 (mame2003_plus): 2007-1m.073, 2008-1kl.073, 2009-3m.073, 2010-3kl.073, 2011-3cd.073, 2012-1b.073 |
| cyberlip.zip | Cyber-Lip | 1/51 (fbneo): 010-m1.m1 |
| dakkochn.zip | DakkoChan Jansoh | 1/14 (mame2003_plus): pr5317.37 |
| ddonpach.zip | DoDonPachi (International) | 2/11 (mame2003_plus): b1.u27, b2.u26 |
| ddrago3b.zip | Double Dragon 3 - The Rosetta Stone (bootleg) | 1/31 (mame2003_plus): mb7114h.38 |
| ddragon2.zip | Double Dragon II - The Revenge (World) | 2/18 (mame2003_plus): 26ac-0e.63, 26a8-0e.19 |
| ddragon3.zip | Double Dragon 3 - The Rosetta Stone (US) | 1/30 (mame2003_plus): mb7114h.38 |
| demonwld.zip | Demon's World - Horror Story | 3/15 (mame2003_plus): rom10.v2, rom09.v2, rom11.v2 |
| destderb.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| destderm.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| devzone.zip | Devil Zone | 2/12 (mame2003_plus): ic12.sub, ic1.sub |
| diamond.zip | Diamond Run | 2/16 (mame2003_plus): prom1, prom2 |
| digdug2.zip | Dig Dug II (New Ver.) | 3/10 (mame2003_plus): d23_3.1d, d23_1.1b, d21-7.5k |
| digdug2a.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| digdugat.zip | Dig Dug (Atari, rev 2) | 6/18 (mame2003): 201.007, 202.007, 203.007, 204.007, 205.007, 206.007 |
| dkjrbl.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| dkjrjp.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| dkngjrjp.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| dkong.zip | Donkey Kong (US set 1) | 3/15 (mame2003_plus): c-2k.bpr, c-2j.bpr, v-5e.bpr |
| dkongjp.zip | Donkey Kong (Japan set 1) | 3/15 (mame2003_plus): c-2k.bpr, c-2j.bpr, v-5e.bpr |
| dkongjpo.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| dominos.zip | Dominos | 2/6 (mame2003_plus): 6400-01.m2, 6401-01.e2 |
| dondokod.zip | Don Doko Don (World) | 1/9 (mame2003_plus): b95-wrld.7 |
| dorunru2.zip | Do! Run Run (set 2) | 1/12 (mame2003_plus): bprom2.bin |
| dorunruc.zip | Do! Run Run (Do's Castle hardware) | 1/12 (mame2003_plus): bprom2.bin |
| dorunrun.zip | Do! Run Run (set 1) | 1/12 (mame2003_plus): bprom2.bin |
| dotron.zip | Discs of Tron (Upright) | 1/22 (mame2003_plus): 82s123.12d |
| dotrone.zip | Discs of Tron (Environmental) | 1/22 (mame2003_plus): 82s123.12d |
| drtoppel.zip | Dr. Toppel's Adventure (World) | 1/13 (mame2003_plus): b19-11w |
| eightman.zip | Eight Man | 8/46 (fbneo): 025-p1.p1, 025-c1.c1, 025-c2.c2, 025-c3.c3, 025-c4.c4, 025-m1.m1 … +2 |
| elim2.zip | Eliminator (2 Players, set 1) | 1/15 (mame2003_plus): s-c.u39 |
| elim2a.zip | Eliminator (2 Players, set 2) | 1/15 (mame2003_plus): s-c.u39 |
| elim4.zip | Eliminator (4 Players) | 1/16 (mame2003_plus): s-c.u39 |
| esprade.zip | ESP Ra.De. (International Ver 1998 4-22) | 2/12 (mame2003_plus): u42_i.bin, u41_i.bin |
| exedexes.zip | Exed Exes | 4/24 (mame2003_plus): 06l_e-06.bin, k06_e-08.bin, l03_e-09.bin, 03e_e-01.bin |
| exerion.zip | Exerion | 1/16 (mame2003_plus): exerion.h10 |
| exerionb.zip | Exerion (bootleg) | 1/15 (mame2003_plus): exerion.h10 |
| exeriont.zip | Exerion (Taito) | 1/15 (mame2003_plus): exerion.h10 |
| f1gpstar.zip | Grand Prix Star | 13/44 (mame2003_plus): 90015-04.w09, 90015-03.w08, 90015-02.w07, 90015-01.w06, 90015-20.r45, ch9072-4 … +7 |
| f355bios.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| f355dlx.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| fastlane.zip | Fast Lane | 1/6 (mame2003_plus): 752e03.6h |
| fatfury1.zip | Fatal Fury - King of Fighters / Garou Densetsu - shukumei no tatakai | 1/47 (fbneo): 033-m1.m1 |
| fatfury2.zip | Fatal Fury 2 / Garou Densetsu 2 - arata-naru tatakai | 1/46 (fbneo): 047-p1.p1 |
| fatfury3.zip | Fatal Fury 3 - Road to the Final Victory / Garou Densetsu 3 - haruka-naru tatakai | 4/50 (fbneo): 069-c1.c1, 069-c2.c2, 069-c3.c3, 069-c4.c4 |
| fbfrenzy.zip | Football Frenzy | 8/46 (fbneo): 034-p1.p1, 034-c1.c1, 034-c2.c2, 034-c3.c3, 034-c4.c4, 034-m1.m1 … +2 |
| ffantasy.zip | Fighting Fantasy (Japan revision 2) | 2/25 (mame2003_plus): ff-02-2.bin, ff-01-2.bin |
| fhawk.zip | Fighting Hawk (World) | 1/6 (mame2003_plus): b70-11.bin |
| fightfev.zip | Fight Fever (set 1) | 3/20 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| fireshrk.zip | Fire Shark | 2/14 (mame2003): tp017_13.bpr, tp017_14.bpr |
| flicky.zip | Flicky (128k Ver.) | 7/12 (mame2003_plus): epr-5868.62, epr-5867.61, epr-5866.64, epr-5865.63, epr-5864.66, epr-5863.65 … +1 |
| flicky2.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| flipshot.zip | Battle Flip Shot | 1/43 (fbneo): 247-p1.p1 |
| formatz.zip | Formation Z | 3/12 (mame2003_plus): 10c, 10b, 10a |
| fpointbl.zip | Flash Point (World, bootleg) | 1/8 (mame2003_plus): flpoint.001 |
| fround.zip | The Final Round (version M) | 2/10 (mame2003_plus): 870_m21.bin, 870_m20.bin |
| galaga3.zip | Galaga 3 (rev. C) | 5/19 (mame2003_plus): gp3-4c.8d, gp3-3c.8c, gp3-2c.8b, gp3-8b.11d, gp3-6b.11b |
| galaga3a.zip | Galaga 3 (set 2) | 1/19 (mame2003_plus): gal3_9e.bin |
| galap1.zip | Space Invaders Galactica | 1/7 (mame2003_plus): 7f.bin |
| galaxb.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| galgbios.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| galxwars.zip | Galaxy Wars (Universal set 1) | 6/6 (mame2003_plus): univgw3.0, univgw4.1, univgw5.2, univgw6.3, univgw1.4, univgw2.5 |
| gaplus.zip | Gaplus (rev. D) | 5/19 (mame2003_plus): gp3-4c.8d, gp3-3c.8c, gp3-2d.8b, gp3-8b.11d, gp3-6b.11b |
| gardia.zip | Gardia | 1/15 (mame2003_plus): pr5317.4 |
| gardiab.zip | Gardia (bootleg) | 1/15 (mame2003_plus): pr5317.4 |
| gaunt2.zip | Gauntlet II | 1/23 (mame2003_plus): 1104-6p.043 |
| gaunt2p.zip | Gauntlet (2 Players, rev 6) | 1/17 (mame2003_plus): 104-6p.037 |
| gauntir1.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| gauntir2.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| gauntlet.zip | Gauntlet (rev 14) | 1/17 (mame2003_plus): 104-6p.037 |
| ghoulsj.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| gng.zip | Ghosts'n Goblins (World[Q] set 1) | 2/19 (mame2003_plus): tbp24s10.14k, 63s141.2e |
| gnga.zip | Ghosts'n Goblins (World[Q] set 2) | 2/21 (mame2003_plus): tbp24s10.14k, 63s141.2e |
| gngt.zip | Ghosts'n Goblins (US) | 2/19 (mame2003_plus): tbp24s10.14k, 63s141.2e |
| goalx3.zip | Goal! Goal! Goal! | 3/18 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| goindol.zip | Goindol (World) | 1/13 (mame2003_plus): r1w |
| goldmedl.zip | Gold Medalist | 4/14 (mame2003_plus): 38.bin, 39.bin, 40.bin, 1.bin |
| gondo.zip | Gondomania (US) | 1/23 (mame2003_plus): mb7122e.10b |
| gowcaizr.zip | Voltage Fighter - Gowcaizer / Choujin Gakuen Gowcaizer | 1/51 (fbneo): 094-c8.c8 |
| gp_110.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| gq863.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| grindstm.zip | Grind Stormer | 1/3 (mame2003_plus): 01.bin |
| gts1.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| gts1s.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| gunbird.zip | Gunbird (World) | 2/11 (mame2003_plus): 4-u46.bin, 5-u39.bin |
| gunsmoka.zip | Gun.Smoke (US set 2) | 2/32 (mame2003_plus): 02j_g-10.bin, 01f_g-05.bin |
| gunsmoke.zip | Gun.Smoke (World) | 2/32 (mame2003_plus): 02j_g-10.bin, 01f_g-05.bin |
| gunsmokj.zip | Gun.Smoke (Japan) | 2/32 (mame2003_plus): 02j_g-10.bin, 01f_g-05.bin |
| gunsmrom.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| gururin.zip | Gururin | 2/43 (fbneo): 067-s1.s1, 067-m1.m1 |
| hachoo.zip | Hachoo! | 1/19 (mame2003_plus): ht.bin |
| hcastle.zip | Haunted Castle (version M) | 2/13 (mame2003_plus): m03.k12, b06.k8 |
| hcastlea.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| headon2.zip | Head On 2 | 2/11 (mame2003_plus): u65.bin, u66.bin |
| hellfire.zip | Hellfire | 2/13 (mame2003_plus): 3w.bpr, 6b.bpr |
| herbiedk.zip | Herbie at the Olympics (DK conversion) | 1/15 (mame2003_plus): 82s147.hh; also needs parent `huncholy.zip, cvs.zip` |
| higemaru.zip | Pirate Ship Higemaru | 2/12 (mame2003_plus): hgb4, hgb2 |
| hikaru.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| hippodrm.zip | Hippodrome (US) | 4/25 (mame2003_plus): ew15, ew10, ew06, ew17 |
| hng64.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| hod2bios.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| hunchbkd.zip | Hunchback (DK conversion) | 1/15 (mame2003_plus): 82s147.prm; also needs parent `hunchbak.zip, cvs.zip` |
| hvymetal.zip | Heavy Metal | 1/18 (mame2003_plus): pr5317p.4 |
| hydra.zip | Hydra | 3/42 (mame2003_plus): 079-1040.bin, 079-1041.bin, 079-1042.bin |
| hydrap.zip | Hydra (prototype 5-14-90) | 3/42 (mame2003_plus): 079-1040.bin, 079-1041.bin, 079-1042.bin |
| imsorry.zip | I'm Sorry (US) | 1/13 (mame2003_plus): pr-5317.76 |
| imsorryj.zip | Gonbee no I'm Sorry (Japan) | 1/13 (mame2003_plus): pr-5317.76 |
| insector.zip | Insector (prototype) | 1/11 (mame2003_plus): gv106s.bin |
| irrmaze.zip | The Irritating Maze / Ultra Denryu Iraira Bou | 3/11 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| iteagle.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| janshin.zip | Jyanshin Densetsu - Quest of Jongmaster | 2/43 (fbneo): 048-p1.p1, 048-m1.m1 |
| joemac.zip | Tatakae Genshizin Joe and Mac (Japan) | 1/19 (mame2003_plus): mb7122h.7v |
| joyjoy.zip | Puzzled / Joy Joy Kid | 1/44 (fbneo): 021-m1.m1 |
| kabukikl.zip | Far East of Eden - Kabuki Klash / Tengai Makyou - Shin Den | 3/21 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| kicka.zip | Kick (cocktail) | 1/17 (mame2003_plus): 82s123.12d |
| kickoff.zip | Kick Off (Japan) | 1/17 (mame2003_plus): kick.bin |
| kikcubic.zip | Meikyu Jima (Japan) | 3/12 (mame2003_plus): 8d, 6h, 7s |
| kof95.zip | The King of Fighters '95 (set 1) | 6/51 (fbneo): 084-p1.p1, 084-c1.c1, 084-c2.c2, 084-c3.c3, 084-c4.c4, 084-v1.v1 |
| kof98.zip | The King of Fighters '98 - The Slugfest / King of Fighters '98 - dream match never ends | 2/53 (fbneo): 242-p1.p1, 242-m1.m1 |
| konamigv.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| kotm.zip | King of the Monsters (set 1) | 9/47 (fbneo): 016-p1.p1, 016-p2.p2, 016-c1.c1, 016-c2.c2, 016-c3.c3, 016-c4.c4 … +3 |
| kotm2.zip | King of the Monsters 2 - The Next Thing | 2/47 (fbneo): 039-c3.c3, 039-c4.c4 |
| kviper.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| lastblad.zip | Last Blade / Bakumatsu Roman - Gekka no Kenshi, The (set 1) | 3/24 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| lastduel.zip | Last Duel (US set 1) | 1/27 (mame2003_plus): 63s141.3d |
| lastmiss.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| lastmss2.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| lbowling.zip | League Bowling | 4/45 (fbneo): 019-p1.p1, 019-c1.c1, 019-c2.c2, 019-m1.m1 |
| ldrun3.zip | Lode Runner III - The Golden Labyrinth | 9/23 (mame2003_plus): lr3a4eb.bin, lr3a4db.bin, lr3a4bb.bin, lr3b4kb.bin, snxb4fb.bin, lr3b3nb.bin … +3 |
| legendos.zip | Legend of Success Joe / Ashitano Joe Densetsu | 1/45 (fbneo): 029-m1.m1 |
| liberatr.zip | Liberator (set 1) | 4/15 (mame2003_plus): 136012.123, 136012.124, 136012.125, 136012.126 |
| lindbios.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| lordofk.zip | The Lord of King (Japan) | 1/24 (mame2003_plus): rd.bpr |
| lstduela.zip | Last Duel (US set 2) | 1/27 (mame2003_plus): 63s141.3d |
| lstduelb.zip | Last Duel (bootleg) | 1/29 (mame2003_plus): 63s141.3d |
| lwings.zip | Legendary Wings (US set 1) | 1/18 (mame2003_plus): 63s141.15g |
| lwings2.zip | Legendary Wings (US set 2) | 1/18 (mame2003_plus): 63s141.15g |
| lwingsjp.zip | Ares no Tsubasa (Japan) | 1/18 (mame2003_plus): 63s141.15g |
| mach3.zip | M.A.C.H. 3 | 1/14 (mame2003_plus): m3target.bin |
| macsbios.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| magdrop3.zip | Magical Drop III | 3/19 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| magix.zip | Magix - Rock | 1/8 (mame2003_plus): yunsung8.04 |
| maglord.zip | Magician Lord (set 1) | 1/49 (fbneo): 005-m1.m1 |
| maglordh.zip | Magician Lord (set 2) | 1/49 (fbneo): 005-m1.m1 |
| mahretsu.zip | Mahjong Kyoretsuden | 2/49 (fbneo): 004-s1.s1, 004-m1.m1 |
| mainevt2.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| makaimuc.zip | Makai-Mura (Japan Revision C) | 2/19 (mame2003_plus): tbp24s10.14k, 63s141.2e |
| makaimug.zip | Makai-Mura (Japan Revision G) | 2/19 (mame2003_plus): tbp24s10.14k, 63s141.2e |
| makaimur.zip | Makai-Mura (Japan) | 2/19 (mame2003_plus): tbp24s10.14k, 63s141.2e |
| maketrax.zip | Make Trax (set 1) | 1/10 (mame2003_plus): 2s140.4a |
| makyosen.zip | Makyou Senshi (Japan) | 1/23 (mame2003_plus): mb7122e.10b |
| mappyjp.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| marble.zip | Marble Madness (set 1) | 8/30 (mame2003_plus): 136033.623, 136033.624, 136033.625, 136033.626, 136033.627, 136033.628 … +2 |
| marblea.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| marukodq.zip | Chibi Marukochan Deluxe Quiz | 3/19 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| maxaflex.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| mbrush.zip | Magic Brush | 1/12 (mame2003_plus): 2s140.4a |
| megazone.zip | Mega Zone | 1/18 (mame2003_plus): 319e11.bin |
| mermaid.zip | Mermaid | 1/18 (mame2003_plus): g960_42.39 |
| midres.zip | Midnight Resistance (World) | 1/19 (mame2003_plus): 7114.prm |
| midresj.zip | Midnight Resistance (Japan) | 1/19 (mame2003_plus): 7114.prm |
| midresu.zip | Midnight Resistance (US) | 1/19 (mame2003_plus): 7114.prm |
| miexchng.zip | Money Puzzle Exchanger / Money Idol Exchanger | 2/45 (fbneo): 231-c3.c3, 231-c4.c4 |
| minasan.zip | Minnasanno Okagesamadesu | 8/46 (fbneo): 027-p1.p1, 027-c1.c1, 027-c2.c2, 027-c3.c3, 027-c4.c4, 027-m1.m1 … +2 |
| minigolf.zip | Mini Golf (set 1) | 1/9 (mame2003_plus): 1a-ver2 |
| monkeyd.zip | Monkey Donkey | 3/16 (mame2003_plus): ck6v.bin, ck6u.bin, ck6t.bin |
| monwar2a.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| moonwar2.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| mosyougi.zip | Syougi No Tatsujin - Master of Syougi | 3/16 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| mranger.zip | Moon Ranger (bootleg of Moon Patrol) | 1/16 (fbneo): mpc-4.2a |
| mrdo.zip | Mr. Do! | 1/14 (mame2003_plus): j10--4.bin |
| mrdofix.zip | Mr. Do! (bugfixed) | 1/14 (mame2003_plus): j10--4.bin |
| mrdot.zip | Mr. Do! (Taito) | 1/14 (mame2003_plus): j10--4.bin |
| mrdoy.zip | Mr. Do! (prototype) | 1/14 (mame2003_plus): j10--4.bin |
| mrdu.zip | Mr. Du! | 1/14 (mame2003_plus): j10--4.bin |
| mrlo.zip | Mr. Lo! | 1/14 (mame2003_plus): j10--4.bin |
| mrviking.zip | Mister Viking | 1/16 (mame2003_plus): pr-5317.106 |
| mrvikinj.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| mslug.zip | Metal Slug - Super Vehicle-001 | 3/19 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| mspacatk.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| mspacman.zip | Ms. Pac-Man | 7/13 (mame2003_plus): pacman.6e, pacman.6f, pacman.6h, pacman.6j, u5, u6 … +1 |
| myhero.zip | My Hero (US) | 1/15 (mame2003_plus): pr-5317.76 |
| myheroj.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| myherok.zip | My Hero (Korea) | 1/12 (mame2003_plus): pr-5317.76 |
| mystston.zip | Mysterious Stones - Dr. John's Adventure | 6/19 (mame2003_plus): rom6.bin, rom5.bin, rom4.bin, rom3.bin, rom2.bin, rom1.bin |
| nam1975.zip | NAM-1975 | 2/50 (fbneo): 001-s1.s1, 001-m1.m1 |
| naomi.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| naomi2.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| naomigd.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| ncommand.zip | Ninja Commando | 7/46 (fbneo): 050-p1.p1, 050-c1.c1, 050-c2.c2, 050-c3.c3, 050-c4.c4, 050-m1.m1 … +1 |
| neobombe.zip | Neo Bomberman | 3/19 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| neocup98.zip | Neo-Geo Cup '98 - The Road to the Victory | 1/44 (fbneo): 244-c1.c1 |
| neodrift.zip | Neo Drift Out - New Technology | 2/44 (fbneo): 213-c1.c1, 213-c2.c2 |
| neogeo.zip | Neo-Geo | 3/10 (mame2003): sm1.sm1, 000-lo.lo, sfix.sfx |
| neomrdo.zip | Neo Mr. Do! | 3/16 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| ninjamas.zip | Ninja Master's - haoh-ninpo-cho | 3/24 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| nitedrvr.zip | Night Driver | 1/4 (mame2003_plus): 6559-01.h7 |
| npacmod.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| nprinces.zip | Ninja Princess (64k Ver. bootleg[Q]) | 7/18 (mame2003_plus): epr-6612.129, epr-6613.130, epr-6614.131, epr-6615.132, epr-6577.133, epr-6617.134 … +1 |
| nprincsb.zip | Ninja Princess (128k Ver. bootleg[Q]) | 3/17 (mame2003_plus): pr-5317.76, nprinces.129, nprinces.123 |
| nprincsu.zip | Ninja Princess (64k Ver. not encrypted) | 1/18 (mame2003_plus): pr-5317.76 |
| nss.zip | Nintendo Super System: BIOS | 1/3 (mame2003): spc700.rom |
| outzone.zip | Out Zone (set 1) | 2/11 (mame2003): tp018_10.bpr, tp018_11.bpr |
| outzonep.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| pacman.zip | Pac-Man (Midway) | 3/10 (mame2003_plus): pacman.6e, pacman.6h, pacman.6j |
| pacmanjp.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| pacmanm.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| paintrlr.zip | Paint Roller | 1/16 (mame2003_plus): 2s140.4a |
| panic.zip | Space Panic (version E) | 5/13 (mame2003_plus): spe1, spe2, spe3, spe4, spe7 |
| panica.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| panicbom.zip | Panic Bomber | 1/44 (fbneo): 073-p1.p1 |
| paperboy.zip | Paperboy (rev 3) | 1/26 (mame2003_plus): cpu_a02.rv3 |
| parodius.zip | Parodius DA! (World) | 2/8 (mame2003_plus): 955l01.bin, 955l02.bin |
| pbobble.zip | Puzzle Bobble (Japan, B-System) | 5/6 (mame2003_plus): pb-1c18.bin, pb-ic2.bin, pb-ic27.bin, pb-ic14.bin, pb-ic9.bin |
| pgoal.zip | Pleasure Goal / Futsal - 5 on 5 Mini Soccer | 3/21 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| pipedrm.zip | Pipe Dream (US) | 2/11 (mame2003_plus): 01.u12, 02.u11 |
| piranha.zip | Piranha | 13/16 (mame2003_plus): pir1.bin, pir5.bin, pir2.bin, pir6.bin, pir3.bin, pir7.bin … +7 |
| pisces.zip | Pisces | 7/11 (mame2003_plus): p1.bin, p3.bin, g09.bin, g11.bin, g10.bin, g12.bin … +1 |
| pistoldm.zip | Pistol Daimyo no Bouken (Japan) | 1/20 (mame2003_plus): pd_voi-2.bin |
| pitfall2.zip | Pitfall II | 1/13 (mame2003_plus): pr-5317.76 |
| pitfallu.zip | Pitfall II (not encrypted) | 1/13 (mame2003_plus): pr-5317.76 |
| pitfigh3.zip | Pit Fighter (rev 3) | 3/34 (mame2003_plus): 081-1040.bin, 081-1041.bin, 081-1042.bin |
| pitfight.zip | Pit Fighter (rev 4) | 3/34 (mame2003_plus): 081-1040.bin, 081-1041.bin, 081-1042.bin |
| popeye2.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| popflame.zip | Pop Flamer (protected) | 2/10 (mame2003_plus): ic86.bin, ic94.bin |
| psarc95.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| pspikes.zip | Power Spikes (World) | 1/7 (mame2003_plus): pspikes2.bin |
| psurge.zip | Power Surge | 4/12 (mame2003_plus): timeplt.b4, timeplt.b5, timeplt.e9, timeplt.e12 |
| puckman.zip | PuckMan (Japan set 1) | 4/10 (mame2003_plus): namcopac.6e, namcopac.6f, namcopac.6h, namcopac.6j |
| pulstar.zip | Pulstar | 3/24 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| punkshot.zip | Punk Shot (US 4 Players) | 2/8 (mame2003_plus): 907d07.k2, 907d08.k7 |
| punksht2.zip | Punk Shot (US 2 Players) | 2/8 (mame2003_plus): 907d07.k2, 907d08.k7 |
| puzbobb.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| puzzldpr.zip | Puzzle De Pon! R! | 1/43 (fbneo): 235-s1.s1 |
| puzzledp.zip | Puzzle De Pon! | 1/43 (fbneo): 202-s1.s1 |
| pyson.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| quizkof.zip | Quiz King of Fighters | 1/47 (fbneo): 080-c2.c2 |
| qwakprot.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| ragnagrd.zip | Ragnagard / Shin-Oh-Ken | 3/23 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| raimais.zip | Raimais (Japan) | 1/7 (mame2003_plus): b36-09.bin |
| rainbow.zip | Rainbow Islands (new version) | 4/11 (mame2003): b22-10-1.19, b22-11-1.20, b22-08-1.21, b22-09-1.22 |
| rbff1.zip | Real Bout Fatal Fury / Real Bout Garou Densetsu | 7/52 (fbneo): 069-c1.c1, 069-c2.c2, 069-c3.c3, 069-c4.c4, 095-c5.c5, 095-c6.c6 … +1 |
| rbff2.zip | Real Bout Fatal Fury 2 - The Newcomers / Real Bout Garou Densetsu 2 - the newcomers (set 1) | 3/24 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| rbffspec.zip | Real Bout Fatal Fury Special / Real Bout Garou Densetsu Special | 3/25 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| redalert.zip | Red Alert | 1/13 (mame2003_plus): m-257sc.1a |
| regulus.zip | Regulus (New Ver.) | 1/16 (mame2003_plus): pr-5317.106 |
| regulusu.zip | Regulus (not encrypted) | 1/16 (mame2003_plus): pr-5317.106 |
| retofinv.zip | Return of the Invaders | 1/17 (mame2003_plus): a37__09.ic37 |
| ridhero.zip | Riding Hero (set 1) | 8/51 (fbneo): 006-p1.p1, 006-s1.s1, 006-c1.c1, 006-c2.c2, 006-c3.c3, 006-c4.c4 … +2 |
| roadblst.zip | Road Blasters (upright, rev 4) | 8/38 (mame2003_plus): 1157-11c.048, 1158-11a.048, 1159-13c.048, 1160-13a.048, 2141-7l.048, 2142-8l.048 … +2 |
| roboarmy.zip | Robo Army | 3/23 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| robocop.zip | Robocop (World revision 4) | 3/25 (mame2003_plus): ep05-4.11c, ep01-4.11b, en_24.a2 |
| robocopu.zip | Robocop (US revision 1) | 1/25 (mame2003_plus): en_24.a2 |
| robocpu0.zip | Robocop (US revision 0) | 1/25 (mame2003_plus): en_24.a2 |
| rodland.zip | Rod-Land (World) | 1/13 (mame2003_plus): rl_19.bin |
| rodlandj.zip | Rod-Land (Japan) | 5/13 (mame2003_plus): rl_2.bin, rl_1.bin, rl_14.bin, rl_19.bin, rl_23.bin |
| rtypeleo.zip | R-Type Leo (World rev. C) | 2/15 (mame2003_plus): rtl-h0-c, rtl-l0-c |
| samesame.zip | Same! Same! Same! | 2/14 (mame2003): tp017_13.bpr, tp017_14.bpr |
| sammymdl.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| samsho.zip | Samurai Shodown / Samurai Spirits | 3/23 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| samsho3.zip | Samurai Shodown III / Samurai Spirits - Zankurou Musouken | 3/24 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| samsho4.zip | Samurai Shodown IV - Amakusa's Revenge / Samurai Spirits - Amakusa Kourin | 3/25 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| savagere.zip | Savage Reign / Fu'un Mokushiroku - kakutou sousei | 1/51 (fbneo): 059-v2.v2 |
| savgbees.zip | Savage Bees | 4/24 (mame2003_plus): 06l_e-06.bin, k06_e-08.bin, l03_e-09.bin, 03e_e-01.bin |
| sbagman.zip | Super Bagman | 1/19 (mame2003_plus): r6.bin |
| sbagmans.zip | Super Bagman (Stern) | 1/19 (mame2003_plus): r6.bin |
| sbasketb.zip | Super Basketball (version G) | 3/14 (fbneo): 405g05.14j, 405i03.11j, 405i01.9j |
| sbrkout.zip | Super Breakout | 2/8 (mame2003_plus): 006400.m2, 006401.e2 |
| schaser.zip | Space Chaser | 1/11 (mame2003_plus): rt06.ic2 |
| sctionza.zip | Section Z (set 2) | 1/18 (mame2003_plus): mb7114e.15g |
| sdodgeb.zip | Super Dodge Ball / Kunio no Nekketsu Toukyuu Densetsu | 1/45 (fbneo): 208-v1.v1 |
| secretag.zip | Secret Agent (World) | 1/17 (mame2003_plus): mb7114h.21k |
| sectionz.zip | Section Z (set 1) | 1/18 (mame2003_plus): mb7114e.15g |
| seganinj.zip | Sega Ninja | 1/15 (mame2003_plus): pr-5317.76 |
| seganinu.zip | Sega Ninja (not encrypted) | 1/15 (mame2003_plus): pr-5317.76 |
| segasp.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| sengokh.zip | Sengoku / Sengoku Denshou (set 2) | 3/20 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| sengoku2.zip | Sengoku 2 / Sengoku Denshou 2 | 3/21 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| sf1.zip | Street Fighter (World) | 4/44 (mame2003_plus): mb7114h.12k, mb7114h.11h, mb7114h.12j, mmi-7603.13h |
| sf1jp.zip | Street Fighter (Japan) | 4/44 (mame2003_plus): sfb05.bin, sfb00.bin, mb7114h.12j, mmi-7603.13h |
| sf1us.zip | Street Fighter (US) | 4/44 (mame2003_plus): mb7114h.12k, mb7114h.11h, mb7114h.12j, mmi-7603.13h |
| sf2.zip | Street Fighter II - The World Warrior (World 910522) | 6/23 (mame2003_plus): sf2e.30g, sf2e.37g, sf2e.31g, sf2e.38g, sf2e.28g, sf2e.35g |
| sf2a.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| sf2b.zip | Street Fighter II: The World Warrior (bootleg, set 1) | 8/8 (fbneo): pf1-2-sg076.bin, pf4-sg072.bin, pf7-sg103.bin, pf5-sg095.bin, pf8-sg101.bin, pf6-sg068.bin … +2 |
| sf2cea.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| sf2ceb.zip | Street Fighter II': Champion Edition (Playmark bootleg, set 1) | 11/11 (fbneo): 3.ic171, 5.ic171, 2.ic171, 4.ic171, pf4-sg072.ic90, pf7-sg103.ic88 … +5 |
| sf2cej.zip | Street Fighter II' - Champion Edition (Japan 920513) | 2/18 (mame2003_plus): s92j_23b.bin, s92j_22b.bin |
| sf2e.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| sf2jb.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| sfcbox.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| sfeverbw.zip | Space Fever (black and white) | 1/9 (mame2003): ss3.ic2 |
| shadowld.zip | Shadow Land | 3/28 (mame2003_plus): yd_voi-0.bin, yd_voi-1.bin, yd_voi-2.bin |
| shadoww.zip | Shadow Warriors (World set 1) | 2/23 (mame2003_plus): shadowa.1, shadowa.2 |
| shocktro.zip | Shock Troopers (set 1) | 3/24 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| shootoub.zip | Shoot Out (Korean Bootleg) | 1/11 (mame2003_plus): shootclr.003 |
| shtngmst.zip | Shooting Master (8751 315-5159a) | 1/18 (mame2003): epr5317 |
| shtzone.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| sidearjp.zip | Side Arms - Hyper Dyne (Japan) | 4/27 (mame2003_plus): 63s141.16h, 63s141.11h, 63s141.15h, 63s081.3j |
| sidearmr.zip | Side Arms - Hyper Dyne (US) | 4/27 (mame2003_plus): 63s141.16h, 63s141.11h, 63s141.15h, 63s081.3j |
| sidearms.zip | Side Arms - Hyper Dyne (World) | 4/27 (mame2003_plus): 63s141.16h, 63s141.11h, 63s141.15h, 63s081.3j |
| skullxb2.zip | Skull and Crossbones (rev 2) | 4/47 (mame2003_plus): 2150228a.072, 2151228c.072, 2152213a.072, 2153213c.072 |
| skyadvnt.zip | Sky Adventure (World) | 2/11 (mame2003_plus): sa1.bin, sa2.bin |
| slyspy.zip | Sly Spy (US revision 3) | 1/17 (mame2003_plus): mb7114h.21k |
| slyspy2.zip | Sly Spy (US revision 2) | 1/17 (mame2003_plus): mb7114h.21k |
| snowbroa.zip | Snow Bros. - Nick & Tom (set 2) | 1/4 (mame2003_plus): sbros-1.41 |
| snowbrob.zip | Snow Bros. - Nick & Tom (set 3) | 1/4 (mame2003_plus): sbros-1.41 |
| snowbroj.zip | Snow Bros. - Nick & Tom (Japan) | 1/4 (mame2003_plus): sbros-1.41 |
| snowbros.zip | Snow Bros. - Nick & Tom (set 1) | 1/4 (mame2003_plus): sbros-1.41 |
| socbrawl.zip | Soccer Brawl | 3/19 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| soldamj.zip | Soldam (Japan) | 1/13 (mame2003_plus): soldam.m14 |
| sonicwi2.zip | Aero Fighters 2 / Sonic Wings 2 | 2/46 (fbneo): 075-s1.s1, 075-v2.v2 |
| sonicwi3.zip | Aero Fighters 3 / Sonic Wings 3 | 3/19 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| sonson.zip | Son Son | 9/17 (mame2003_plus): ss_9.m5, ss_10.m6, ss_11.m3, ss_12.m4, ss_13.m1, ss_14.m2 … +3 |
| spaceatt.zip | Space Attack | 6/6 (mame2003_plus): h, sv02.bin, f, c, b, a |
| spacedem.zip | Space Demon | 2/13 (mame2003_plus): sdm-e-20, sdm-v-3n |
| spacedx.zip | Space Invaders DX (US) v2.1 | 1/6 (mame2003_plus): si-dxusa.ic2 |
| spacefev.zip | Space Fever (New Ver) | 4/9 (mame2003_plus): h2-ro-.bin, i1-ro-p.bin, ss3.ic2, f5-i-.bin |
| spaceinv.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| spacfura.zip | Space Fury (revision A) | 4/14 (mame2003_plus): 808a.u7, 970.u6, 971.u5, 972.u4 |
| spacfury.zip | Space Fury (revision C) | 4/14 (mame2003_plus): 808c.u7, 970c.u6, 971c.u5, 972c.u4 |
| spinmast.zip | Spin Master / Miracle Adventure | 1/50 (fbneo): 062-p2.sp2 |
| sprint1.zip | Sprint 1 | 2/10 (mame2003_plus): 6400-01.m2, 6401-01.e2 |
| sprint2.zip | Sprint 2 (set 1) | 2/10 (mame2003_plus): 6400-01.m2, 6401-01.e2 |
| spy.zip | S.P.Y. - Special Project Y (World ver. N) | 2/10 (mame2003_plus): 857n03.bin, 857n02.bin |
| srdarwin.zip | Super Real Darwin (World) | 2/13 (mame2003_plus): dy01-e.b14, dy12.f4 |
| ssideki4.zip | Ultimate 11 - The SNK Football Championship / Tokuten Ou - Honoo no Libero, The | 3/21 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| ssprint.zip | Super Sprint (rev 4) | 1/27 (mame2003_plus): 118-6t.042 |
| starjack.zip | Star Jacker (Sega) | 1/16 (mame2003_plus): pr-5317.106 |
| starjacs.zip | Star Jacker (Stern) | 1/16 (mame2003_plus): pr-5317.106 |
| startrek.zip | Star Trek | 1/28 (mame2003_plus): s-c.u39 |
| stinger.zip | Stinger | 8/15 (mame2003_plus): 1-5j.bin, 2-6j.bin, 3-8j.bin, 4-9j.bin, 5-10j.bin, 10-9h.bin … +2 |
| stratgys.zip | Strategy X (Stern) | 1/12 (mame2003_plus): strategy.10k |
| stratgyx.zip | Strategy X | 1/12 (mame2003_plus): strategy.10k |
| stratvxb.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| strhoop.zip | Street Hoop / Street Slam / Dunk Dream | 3/46 (fbneo): 079-s1.s1, 079-m1.m1, 079-v2.v2 |
| su2000.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| superg.zip | Super Galaxians | 1/7 (mame2003_plus): 7f.bin |
| superspy.zip | The Super Spy | 3/21 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| suprmou2.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| swat.zip | SWAT | 1/16 (mame2003_plus): pr-5317.106 |
| swimmer.zip | Swimmer (set 1) | 2/18 (mame2003_plus): 24s10.13b, 24s10.13a |
| swimmera.zip | Swimmer (set 2) | 2/18 (mame2003_plus): 24s10.13b, 24s10.13a |
| sys246.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| sys256.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| sys573.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| taitogn.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| taitotz.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| tapper.zip | Tapper (Budweiser) | 1/19 (mame2003_plus): 5784 |
| teddybb.zip | TeddyBoy Blues (New Ver.) | 1/15 (mame2003_plus): pr-5317.76 |
| theglob.zip | The Glob | 9/9 (mame2003_plus): globu10.bin, globu9.bin, globu8.bin, globu7.bin, globu6.bin, globu5.bin … +3; also needs parent `suprglob.zip` |
| thndrx2.zip | Thunder Cross II (Japan) | 1/8 (mame2003_plus): 073-b04.2d |
| thundfox.zip | Thunder Fox (World) | 1/11 (mame2003_plus): c28-16-1.40 |
| tigerh.zip | Tiger Heli (US) | 1/18 (mame2003_plus): a47_14.6a |
| tigerh2.zip | Tiger Heli (Japan set 1) | 1/18 (mame2003_plus): a47_14.6a |
| tigerhj.zip | Tiger Heli (Japan set 2) | 1/18 (mame2003_plus): a47_14.6a |
| tmnt.zip | Teenage Mutant Ninja Turtles (World 4 Players) | 4/16 (mame2003_plus): 963-x23, 963-x24, 963-x21, 963-x22 |
| tmntj.zip | Teenage Mutant Ninja Turtles (Japan 4 Players) | 4/16 (mame2003_plus): 963_223.j17, 963_224.k17, 963_221.j15, 963_222.k15 |
| tnzs.zip | The NewZealand Story (Japan, new version) (P0-043A PCB) | 1/11 (mame2003_plus): tnzs8742.u46 |
| tnzs2.zip | The NewZealand Story (World, old version) (P0-041A PCB) | 1/11 (mame2003_plus): tnzs8742.u46 |
| todruaga.zip | Tower of Druaga (New Ver.) | 3/10 (mame2003_plus): td2_3.1d, td2_1.1b, td1-7.5k |
| todruagb.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| toki.zip | Toki (World set 1) | 2/13 (mame2003_plus): l10_6.bin, k10_4e.bin |
| toki2.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| toki3.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| tokisens.zip | Toki no Senshi - Chrono Soldier | 1/15 (mame2003_plus): bprom.28 |
| toobinp.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| topgunbl.zip | Top Gunner (bootleg) | 1/22 (fbneo): t-5.m1 |
| tophuntr.zip | Top Hunter - Roddy & Cathy | 2/53 (fbneo): 046-p2.sp2, 046-s1.s1 |
| topsecrt.zip | Top Secret (Japan) | 1/25 (mame2003_plus): 63s141.18f |
| tourvis.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| tpgolf.zip | Top Player's Golf | 3/27 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| triforce.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| trojan.zip | Trojan (US) | 2/27 (mame2003_plus): tbp24s10.7j, mb7114e.1e |
| trojanj.zip | Tatakai no Banka (Japan) | 2/27 (mame2003_plus): tbp24s10.7j, mb7114e.1e |
| trojanr.zip | Trojan (Romstar) | 2/27 (mame2003_plus): tbp24s10.7j, mb7114e.1e |
| tron.zip | Tron (set 1) | 1/16 (mame2003_plus): 82s123.d12 |
| truxton.zip | Truxton - Tatsujin | 2/13 (mame2003_plus): b65_12.bpr, b65_13.bpr |
| tshingen.zip | Takeda Shingen (Japan, Japanese) | 3/19 (mame2003_plus): shing_07.rom, shing_08.rom, ts.bpr |
| tumblep.zip | Tumble Pop (World) | 3/7 (mame2003_plus): map-02.rom, map-01.rom, map-00.rom |
| tumblep2.zip | Tumble Pop (bootleg set 2) | 2/7 (mame2003_plus): map-01.rom, map-00.rom |
| tumblepb.zip | Tumble Pop (bootleg set 1) | 2/7 (mame2003_plus): map-01.rom, map-00.rom |
| tumblepj.zip | Tumble Pop (Japan) | 3/7 (mame2003_plus): map-02.rom, map-01.rom, map-00.rom |
| turfmast.zip | Neo Turf Masters / Big Tournament Golf | 2/46 (fbneo): 200-c1.c1, 200-c2.c2 |
| twinspri.zip | Twinkle Star Sprites | 2/46 (fbneo): 224-c1.c1, 224-c2.c2 |
| twocrude.zip | Two Crude (US) | 1/18 (mame2003_plus): mb7114h.18e |
| twotiger.zip | Two Tigers | 1/14 (mame2003_plus): 82s123.12d |
| tws96.zip | Tecmo World Soccer '96 | 3/19 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| ufosensi.zip | Ufo Senshi Yohko Chan | 1/15 (mame2003_plus): pr5317.28 |
| upndown.zip | Up'n Down | 7/16 (mame2003_plus): epr5516a.129, epr5517a.130, epr-5518.131, epr-5519.132, epr-5521.134, epr-5535.3 … +1 |
| v4bios.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| vanvan.zip | Van-Van Car | 3/9 (mame2003_plus): van-1.50, van-4.53, van-5.39 |
| vanvans.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| vendett2.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| vendetta.zip | Vendetta (World 4 Players ver. T) | 1/9 (mame2003_plus): 081t01 |
| vfive.zip | V-Five (Japan) | 1/3 (mame2003_plus): tp027_01.bin |
| viewpoin.zip | Viewpoint | 2/44 (fbneo): 051-s1.s1, 051-m1.m1 |
| vimana.zip | Vimana | 2/10 (mame2003): tp019-7a.bin, tp019-8a.bin |
| vimana2.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| vindictr.zip | Vindicators (rev 5) | 4/16 (mame2003_plus): 5119-f1.059, 5120-f3.059, 5121-k1.059, 5122-k3.059 |
| vspsx.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| vulgus.zip | Vulgus (set 1) | 2/25 (mame2003_plus): 82s126.9k, 82s129.8n |
| vulgus2.zip | Vulgus (set 2) | 2/25 (mame2003_plus): 82s126.9k, 82s129.8n |
| vulgusj.zip | Vulgus (Japan[Q]) | 2/25 (mame2003_plus): 82s126.9k, 82s129.8n |
| wakuwak7.zip | Waku Waku 7 | 3/22 (mame2003): sfix.sfx, sm1.sm1, 000-lo.lo |
| warlord.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| waterski.zip | Water Ski | 2/15 (mame2003_plus): a03-08, a03-10 |
| wbdeluxe.zip | Wonder Boy Deluxe | 1/18 (mame2003_plus): pr-5317.76 |
| wbml.zip | Wonder Boy in Monster Land (Japan New Ver.) | 7/15 (mame2003_plus): ep11031a.90, epr11032.91, epr11033.92, epr11034.4, epr11035.5, epr11036.6 … +1 |
| wbmlj.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| wbmlj2.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| wbmlju.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| wboy.zip | Wonder Boy (set 1, new encryption) | 3/15 (mame2003_plus): epr-7489.116, epr-7490.109, pr-5317.76 |
| wboy2.zip | Wonder Boy (set 2) | 7/18 (mame2003_plus): epr-7587.129, epr-7588.130, epr-7589.131, epr-7590.132, epr-7591.133, epr-7592.134 … +1 |
| wboy3.zip | Wonder Boy (set 3) | 4/15 (mame2003_plus): wb_1, wb_2, wb_3, pr-5317.76 |
| wboy4.zip | Wonder Boy (315-5162, 4-D Warriors Conversion) | 9/9 (fbneo): epr-7622.ic1, epr-7621.ic2, epr-7583.126, epr-7610.ic62, epr-7609.ic64, epr-7608.ic66 … +3 |
| wboy4u.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| wboyu.zip | Wonder Boy (not encrypted) | 1/15 (mame2003_plus): pr-5317.76 |
| wh1.zip | World Heroes (set 1) | 2/47 (fbneo): 053-epr.p1, 053-epr.p2 |
| whp.zip | World Heroes Perfect | 2/51 (fbneo): 090-c1.c1, 090-c2.c2 |
| willow.zip | Willow (US) | 1/20 (mame2003_plus): willow-u.35 |
| wjammers.zip | Windjammers / Flying Power Disc | 3/48 (fbneo): 065-p1.p1, 065-s1.s1, 065-v4.v4 |
| wrofaero.zip | War of Aero - Project MEIOU | 1/8 (mame2003_plus): u68.bin |
| xevios.zip | Xevios | 1/28 (mame2003_plus): w7.4h |
| yankeedo.zip | Yankee DO! | 1/14 (mame2003_plus): j10--4.bin |
| yokaidko.zip | Yokai Douchuuki (Japan old version) | 3/27 (mame2003_plus): yd_voi-0.bin, yd_voi-1.bin, yd_voi-2.bin |
| youkaidk.zip | Yokai Douchuuki (Japan new version) | 3/27 (mame2003_plus): yd_voi-0.bin, yd_voi-1.bin, yd_voi-2.bin |
| zektor.zip | Zektor (revision B) | 4/26 (mame2003_plus): 1607.spc, 1608.spc, 1609.spc, 1610.spc |
| zerowing.zip | Zero Wing | 2/15 (mame2003_plus): tp015_14.bpr, tp015_15.bpr |
| zingzip.zip | Zing Zing Zip | 3/8 (mame2003_plus): uy001008.66, uy001010.68, uy001011.70 |

## Capcom CP System — 26 to replace
Folder: `Emulators/Capcom System CP/Capcom - CP System`

| zip | game | fewest missing files (emulator) |
|---|---|---|
| 3wonderh.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| captcomb.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| daimakr2.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| dinopic2.zip | Cadillacs and Dinosaurs (bootleg with PIC16C57, set 2) | 2/25 (fbneo): 27c4000-m12481-3.bin, palce16v8h-3.bin |
| dynwar.zip | Dynasty Wars (USA, B-Board 89624B-?) | 2/23 (fbneo): tk24b1.1a, lwio.11e |
| dynwarj.zip | Tenchi wo Kurau (Japan) | 2/50 (fbneo): tk22b.1a, lwio.12c |
| dynwaru.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| ffightj2.zip | Final Fight (Japan 900305) | 5/34 (fbneo): ffj_36a.12f, ffj_42a.12h, ffj_37a.13f, ffj_43a.13h, s222b.1a |
| ffightu.zip | Final Fight (US 900112) | 1/19 (fbneo): s224b.1a |
| ffightua.zip | Final Fight (USA 900112) | 1/19 (fbneo): s224b.1a |
| ffightub.zip | Final Fight (USA 900424) | 5/19 (fbneo): ffu_30_3.11f, ffu_35_3.11h, ffu_31_3.12f, ffu_36_3.12h, s224b.1a |
| forgott1.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| mbombrdj.zip | Muscle Bomber Duo - Heat Up Warriors (Japan 931206) | 9/43 (fbneo): mb_qa.5k, mb63b.1a, iob1.12d, bprg1.11d, ioc1.ic1, d7l1.7l … +3 |
| punipic.zip | The Punisher (bootleg with PIC16C57, set 1) | 1/19 (fbneo): pic16c57.bin |
| punipic2.zip | The Punisher (bootleg with PIC16C57, set 2) | 1/14 (fbneo): pic16c57.bin |
| sf2hf.zip | Street Fighter II': Hyper Fighting (World 921209) | 25/28 (fbneo): s92-1m.3a, s92-3m.5a, s92-2m.4a, s92-4m.6a, s92-5m.7a, s92-7m.9a … +19 |
| sf2toryu.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| sf2turyu.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| sf2turyu1.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| sfach.zip | Street Fighter Alpha: Warriors' Dreams (CPS Changer, Publicity USA 950727) | 1/24 (fbneo): sfz63b.1a |
| sfzch.zip | Street Fighter Zero (CPS Changer, Japan 951020) | 1/24 (fbneo): sfz63b.1a |
| varth.zip | Varth - Operation Thunderstorm (World 920612) | 2/22 (fbneo): va24b.1a, iob1.11e |
| varthr1.zip | Varth: Operation Thunderstorm (World 920612) | 2/22 (fbneo): va24b.1a, iob1.11e |
| varthu.zip | Varth - Operation Thunderstorm (US 920612) | 3/17 (fbneo): va63b.1a, iob1.12d, bprg1.11d |
| wofh.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| wonder3.zip | Wonder 3 (Japan 910520) | 1/19 (mame2003_plus): rt23.bin |

## Capcom CP System II — 22 to replace
Folder: `Emulators/Capcom - CP System 2/Capcom - CP System II`

| zip | game | fewest missing files (emulator) |
|---|---|---|
| avspd.zip | Alien vs. Predator (Europe 940520 Phoenix Edition) (bootleg) | 4/15 (fbalpha2012_cps2): avp.14m, avp.16m, avp.18m, avp.20m |
| avsph.zip | Alien vs. Predator (Hispanic 940520) | 4/15 (fbalpha2012_cps2): avp.14m, avp.16m, avp.18m, avp.20m |
| csclubjr.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| ecofghtu.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| ecofgtu1.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| gigamn2.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| gwinga.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| gwingb.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| gwingjd.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| hsf2.zip | Hyper Street Fighter II: The Anniversary Edition (USA 040202) | 2/15 (fbalpha2012_cps2): hs2u.03, hs2u.04 |
| hsf2j.zip | Hyper Street Fighter II: The Anniversary Edition (Japan 040202) | 2/15 (fbalpha2012_cps2): hs2j.03c, hs2j.04b |
| mvsc.zip | Marvel Vs. Capcom: Clash of Super Heroes (Europe 980123) | 1/20 (fbalpha2012_cps2): mvce.04a |
| progear.zip | Progear (Europe 010117) | 1/16 (mame2003_plus): progear.key |
| progerjd.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| pzloop2j.zip | Puzz Loop 2 (Japan 010226) | 4/15 (fbalpha2012_cps2): pl2j.03c, pl2j.04c, pl2j.05c, pl2j.06c |
| sfa2u.zip | Street Fighter Alpha 2 (USA 960430) | 3/18 (fbalpha2012_cps2): sz2u.03a, sz2u.04a, sz2u.05a |
| ssf2xjd.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| xmcotad.zip |  | not a set any browser emulator knows (renamed or newer-MAME set) |
| xmcotaj.zip | X-Men: Children of the Atom (Japan 950105) | 2/20 (fbalpha2012_cps2): xmnj.03e, xmnj.04e |
| xmcotaj1.zip | X-Men: Children of the Atom (Japan 941222) | 2/20 (fbalpha2012_cps2): xmnj.03d, xmnj.04d |
| xmcotaj2.zip | X-Men: Children of the Atom (Japan 941219) | 2/20 (fbalpha2012_cps2): xmnj.03b, xmnj.04b |
| xmvsfar1.zip | X-Men Vs. Street Fighter (Asia 961004) | 2/19 (fbalpha2012_cps2): xvsa.03, xvsa.04 |
