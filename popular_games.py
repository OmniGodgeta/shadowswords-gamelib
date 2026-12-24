"""The most popular games of all time, per console, in rough order of fame.

build.py puts the preview clips of these games first in data/gamevideos.json
(about 200), so the Home preview shows famous games before the rest. Titles
are matched whole (alone or before a subtitle / region), never as a prefix of
another title. Hand-written 2026-12-24; add to it freely.
"""

# (system, title as it starts) in rough order of all-time popularity.
POPULAR = [
 ("snes","Super Mario World"),("nes","Super Mario Bros. 3"),("n64","Super Mario 64"),("snes","The Legend of Zelda: A Link to the Past"),
 ("n64","The Legend of Zelda: Ocarina of Time"),("nes","Super Mario Bros."),("n64","Mario Kart 64"),("snes","Super Mario Kart"),
 ("snes","Street Fighter II"),("n64","GoldenEye 007"),("snes","Donkey Kong Country"),("nes","The Legend of Zelda"),
 ("snes","Super Metroid"),("switch","The Legend of Zelda: Breath of the Wild"),("switch","Mario Kart 8 Deluxe"),("gc","Super Smash Bros. Melee"),
 ("n64","Super Smash Bros."),("wii","Wii Sports"),("wii","Mario Kart Wii"),("wii","Super Mario Galaxy"),
 ("ps2","Grand Theft Auto: San Andreas"),("snes","Chrono Trigger"),("snes","Final Fantasy III"),("nes","Metroid"),
 ("nes","Mega Man 2"),("nes","Tetris"),("nes","Punch-Out!!"),("nes","Mike Tyson's Punch-Out!!"),("nes","Contra"),
 ("nes","Castlevania"),("nes","Duck Hunt"),("nes","Kirby's Adventure"),("nes","Zelda II"),("nes","Super Mario Bros. 2"),
 ("nes","Excitebike"),("nes","Donkey Kong"),("nes","Final Fantasy"),("nes","Dragon Warrior"),("nes","Ninja Gaiden"),
 ("nes","Teenage Mutant Ninja Turtles II"),("nes","Double Dragon"),("nes","Pac-Man"),("nes","Ice Climber"),
 ("snes","Super Mario World 2: Yoshi's Island"),("snes","Donkey Kong Country 2"),("snes","Super Mario RPG"),("snes","EarthBound"),
 ("snes","Final Fantasy II"),("snes","Mortal Kombat II"),("snes","Super Street Fighter II"),("snes","Street Fighter II Turbo"),
 ("snes","Star Fox"),("snes","F-Zero"),("snes","Super Castlevania IV"),("snes","Mega Man X"),("snes","Secret of Mana"),
 ("snes","Kirby Super Star"),("snes","Super Punch-Out!!"),("snes","Contra III"),("snes","Teenage Mutant Ninja Turtles IV"),
 ("snes","Killer Instinct"),("snes","Super Bomberman"),("snes","Tetris Attack"),("snes","NBA Jam"),("snes","Donkey Kong Country 3"),
 ("snes","Pilotwings"),("snes","ActRaiser"),("snes","Super Ghouls'n Ghosts"),("snes","Aladdin"),("snes","The Lion King"),
 ("n64","Banjo-Kazooie"),("n64","The Legend of Zelda: Majora's Mask"),("n64","Mario Party"),("n64","Star Fox 64"),
 ("n64","Diddy Kong Racing"),("n64","Donkey Kong 64"),("n64","Paper Mario"),("n64","Perfect Dark"),("n64","Pokemon Stadium"),
 ("n64","Pokémon Stadium"),("n64","Wave Race 64"),("n64","F-Zero X"),("n64","Mario Tennis"),("n64","Conker's Bad Fur Day"),
 ("n64","Kirby 64"),("n64","Yoshi's Story"),("n64","Mario Golf"),("n64","1080"),("n64","Turok"),("n64","Pokemon Snap"),("n64","Pokémon Snap"),
 ("n64","Mario Party 2"),("n64","Tony Hawk's Pro Skater"),("n64","Star Wars: Rogue Squadron"),("n64","Banjo-Tooie"),
 ("gc","Mario Kart: Double Dash"),("gc","The Legend of Zelda: The Wind Waker"),("gc","Super Mario Sunshine"),("gc","Metroid Prime"),
 ("gc","Luigi's Mansion"),("gc","Animal Crossing"),("gc","Pikmin"),("gc","Paper Mario: The Thousand-Year Door"),("gc","Resident Evil 4"),
 ("gc","The Legend of Zelda: Twilight Princess"),("gc","F-Zero GX"),("gc","Mario Party 4"),("gc","Sonic Adventure 2"),
 ("gc","Star Wars Rogue Squadron II"),("gc","Pokemon Colosseum"),("gc","Pokémon Colosseum"),("gc","Kirby Air Ride"),
 ("gc","Super Mario Strikers"),("gc","Soulcalibur II"),("gc","Tony Hawk's Pro Skater 3"),("gc","Mario Power Tennis"),
 ("gc","Donkey Konga"),("gc","Fire Emblem: Path of Radiance"),("gc","Metroid Prime 2"),("gc","Eternal Darkness"),
 ("wii","Super Smash Bros. Brawl"),("wii","New Super Mario Bros. Wii"),("wii","Super Mario Galaxy 2"),("wii","Wii Sports Resort"),
 ("wii","Wii Play"),("wii","Mario Party 8"),("wii","Donkey Kong Country Returns"),("wii","The Legend of Zelda: Skyward Sword"),
 ("wii","Just Dance"),("wii","Wii Fit"),("wii","Mario & Sonic at the Olympic Games"),("wii","Kirby's Epic Yarn"),("wii","Metroid Prime 3"),
 ("wii","Xenoblade Chronicles"),("wii","Guitar Hero III"),("wii","Punch-Out!!"),
 ("switch","Super Mario Odyssey"),("switch","Super Smash Bros. Ultimate"),("switch","Animal Crossing: New Horizons"),
 ("switch","Pokemon Sword"),("switch","Pokémon Sword"),("switch","Splatoon 2"),("switch","Super Mario Party"),("switch","Minecraft"),
 ("switch","The Legend of Zelda: Tears of the Kingdom"),("switch","Pokemon Scarlet"),("switch","Pokémon Scarlet"),
 ("switch","Super Mario Bros. Wonder"),("switch","Luigi's Mansion 3"),("switch","Mario Party Superstars"),("switch","Splatoon 3"),
 ("wiiu","Mario Kart 8"),("wiiu","Super Mario 3D World"),("wiiu","Splatoon"),("wiiu","Super Smash Bros. for Wii U"),("wiiu","New Super Mario Bros. U"),
 ("wiiu","Super Mario Maker"),("wiiu","Bayonetta 2"),
 ("ps2","Grand Theft Auto: Vice City"),("ps2","Grand Theft Auto III"),("ps2","Gran Turismo 3"),("ps2","Gran Turismo 4"),
 ("ps2","Final Fantasy X"),("ps2","Metal Gear Solid 2"),("ps2","Kingdom Hearts"),("ps2","God of War"),("ps2","Shadow of the Colossus"),
 ("ps2","Tekken 5"),("ps2","Tekken Tag Tournament"),("ps2","Need for Speed: Underground"),("ps2","Burnout 3"),("ps2","Jak and Daxter: The Precursor Legacy"),
 ("ps2","Ratchet & Clank"),("ps2","Sly Cooper"),("ps2","Devil May Cry"),("ps2","Guitar Hero"),("ps2","Okami"),("ps2","Silent Hill 2"),
 ("ps2","Dragon Ball Z: Budokai Tenkaichi 3"),("ps2","Persona 4"),("ps2","Crash Bandicoot"),("ps2","Spider-Man 2"),
 ("xbox","Halo: Combat Evolved"),("xbox","Halo 2"),("xbox","Fable"),("xbox","Star Wars: Knights of the Old Republic"),
 ("xbox","Ninja Gaiden"),("xbox","Project Gotham Racing"),("xbox","Forza Motorsport"),("xbox","Jade Empire"),("xbox","Splinter Cell"),
 ("xbox360","Halo 3"),("xbox360","Gears of War"),("xbox360","Forza Horizon"),("xbox360","Red Dead Redemption"),("xbox360","Grand Theft Auto V"),
 ("ps3","The Last of Us"),("ps3","Uncharted 2"),("ps3","Grand Theft Auto V"),("ps3","Red Dead Redemption"),("ps3","God of War III"),
 ("ps3","Gran Turismo 5"),("ps3","LittleBigPlanet"),
 ("psx","Final Fantasy VII"),("psx","Crash Bandicoot"),("psx","Metal Gear Solid"),("psx","Gran Turismo"),("psx","Spyro"),
 ("n3ds","Mario Kart 7"),("n3ds","Pokemon X"),("n3ds","Pokémon X"),("n3ds","Pokemon Sun"),("n3ds","Pokémon Sun"),("n3ds","Animal Crossing: New Leaf"),
 ("n3ds","Super Mario 3D Land"),("n3ds","New Super Mario Bros. 2"),("n3ds","The Legend of Zelda: A Link Between Worlds"),
 ("n3ds","The Legend of Zelda: Ocarina of Time 3D"),("n3ds","Super Smash Bros. for Nintendo 3DS"),("n3ds","Pokemon Omega Ruby"),
 ("n3ds","Pokémon Omega Ruby"),("n3ds","Luigi's Mansion"),("n3ds","Fire Emblem Awakening"),("n3ds","Monster Hunter 4"),
 ("nds","New Super Mario Bros."),("nds","Mario Kart DS"),("nds","Nintendogs"),("nds","Pokemon Diamond"),("nds","Pokémon Diamond"),
 ("nds","Pokemon HeartGold"),("nds","Pokémon HeartGold"),("nds","Brain Age"),("nds","Super Mario 64 DS"),("nds","Animal Crossing: Wild World"),
 ("nds","Pokemon Black"),("nds","Pokémon Black"),("nds","The Legend of Zelda: Phantom Hourglass"),("nds","Kirby Super Star Ultra"),
 ("gb","Tetris"),("gb","Pokemon Red"),("gb","Pokémon Red"),("gb","Super Mario Land"),
 ("psp","Grand Theft Auto: Liberty City Stories"),("psp","Monster Hunter Freedom Unite"),("psp","God of War: Chains of Olympus"),
 ("psp","Crisis Core"),("psp","Tekken: Dark Resurrection"),("psp","Daxter"),("psp","Patapon"),("psp","LocoRoco"),("psp","Grand Theft Auto: Vice City Stories"),
 ("atari2600","Pac-Man"),("atari2600","Pitfall!"),("atari2600","Space Invaders"),("atari2600","Asteroids"),("atari2600","Missile Command"),
 ("atari2600","Adventure"),("atari2600","Frogger"),("atari2600","Donkey Kong"),("atari2600","Combat"),("atari2600","River Raid"),
 ("atari2600","Breakout"),("atari2600","Ms. Pac-Man"),("atari2600","Kaboom!"),("atari2600","Centipede"),("atari2600","Defender"),
 ("c64","Impossible Mission"),("c64","Maniac Mansion"),("c64","Boulder Dash"),("c64","Commando"),("c64","Bubble Bobble"),("c64","The Last Ninja"),
 ("amiga","The Secret of Monkey Island"),("amiga","Lemmings"),("amiga","Sensible Soccer"),("amiga","Shadow of the Beast"),("amiga","Turrican II"),
 ("amiga","Speedball 2"),("amiga","Cannon Fodder"),("amiga","Worms"),("amiga","Another World"),("amiga","Populous"),
 ("msx","Metal Gear"),("msx","Vampire Killer"),("msx","Nemesis"),("msx","The Maze of Galious"),("msx","Knightmare"),("msx","Penguin Adventure"),
 ("colecovision","Donkey Kong"),("colecovision","Zaxxon"),("intellivision","Burgertime"),("intellivision","Astrosmash"),
 ("atari7800","Ms. Pac-Man"),("atari7800","Joust"),("virtualboy","Mario's Tennis"),("vectrex","Mine Storm"),
 ("cps1","Street Fighter II"),("cps2","Marvel vs. Capcom"),("model3","Daytona USA 2"),("model3","Virtua Fighter 3"),("model2","Daytona USA"),
 ("snes","Super Mario All-Stars"),("snes","Mortal Kombat"),("snes","Earthworm Jim"),("snes","Zombies Ate My Neighbors"),("snes","SimCity"),
 ("snes","Kirby's Dream Land 3"),("snes","Harvest Moon"),("snes","Breath of Fire"),("snes","Illusion of Gaia"),("snes","Uniracers"),("snes","Super Tennis"),
 ("nes","Mega Man 3"),("nes","Bubble Bobble"),("nes","Battletoads"),("nes","Kid Icarus"),("nes","Balloon Fight"),("nes","Dr. Mario"),("nes","Galaga"),
 ("n64","Mario Party 3"),("n64","Pokémon Stadium 2"),("n64","Excitebike 64"),("n64","Blast Corps"),("n64","Bomberman 64"),
 ("gc","Mario Golf: Toadstool Tour"),("gc","Viewtiful Joe"),("gc","Burnout 2"),("gc","Need for Speed: Underground 2"),("gc","Star Fox Adventures"),
 ("gc","Wario World"),("gc","Sonic Mega Collection"),("gc","Ikaruga"),
 ("wii","Mario Strikers Charged"),("wii","Sonic Colors"),("wii","Rayman Raving Rabbids"),("wii","Monster Hunter Tri"),("wii","Super Paper Mario"),
 ("amiga","Lotus Turbo Challenge"),("amiga","Flashback"),("amiga","Zool"),("amiga","Pinball Dreams"),("amiga","Prince of Persia"),("amiga","Dune II"),
 ("amiga","Civilization"),("amiga","Elite"),("c64","Elite"),("c64","Paradroid"),("msx","Gradius 2"),("msx","Parodius"),
]


import re
def fold(s): return s.lower().replace('é','e')
def title_re(t):
    words = re.sub(r'[^a-z0-9]+', ' ', fold(t)).split()
    # the whole title, then the end or a subtitle / region separator
    return re.compile(r'^\W*' + r'[^a-z0-9]+'.join(map(re.escape, words)) + r'(\s*[:\-–(\[]|\s*$)')
BAD = re.compile(r'\b(hack|proto|prototype|beta|demo|sample|kiosk|pirate|unl|trainer)\b', re.I)
