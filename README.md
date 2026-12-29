# Voicebreakers

An original anime-style 3D arena fighter that runs in your browser. You fire your ultimate by making a hand sign on camera and shouting one Japanese word.

## Start

You need Node 22 (22.12 or a newer 22) and the program `tar`. In the project folder:

```sh
npm install
npm run setup
npm run build
npm start
```

Then open `http://localhost:5173` in Chromium or Chrome.

`npm run setup` downloads the hand, voice and motion files. It needs the internet. After the first time, you only need `npm start`.

The camera and microphone only work on `localhost` or https. Do not open the game through the laptop's network address.

## How to play

You fight the computer, or a friend on the same laptop. After "Fight", choose whom you play against and "Single fight" or "Team fight", then one of six fighters and an opponent or "Surprise me". Time, rounds, the arena (clock tower, drowned harbour, dead orchard, empty theatre, last train station, or any of them) and, against the computer, Easy, Normal or Hard are in the battle settings: press B (Start on a controller) on the fighter screen. Everyone in the game is its own invention.

| Fighter | One health bar | How they play | What only they can do |
|---|---|---|---|
| Tamsin Voss, clockmaker | 1000 | Long reach and quick feet | A perfect guard wins back lost health |
| Juno Kettle, steam boxer | 1100 | Gets close and hits hard | Builds heat until she boils over |
| Ibo Marrow, orchard keeper | 1200 | Slow, huge and close | His heavy hits plant seeds that sprout and hold your feet |
| Quill Adaro, kite dancer | 880 | Fast and never down | Jumps and dashes again in the air, and two kites strike from behind |
| Marlo Beck, lighthouse keeper | 1000 | Slow feet, bright lamp | Rides his lamp's light through the air and sends it across the court |
| Nell Thimble, shadow puppeteer | 900 | Now here, now there | Leaves a cardboard double and changes places with it |

- **Easy:** the computer reacts slowly, throws one or two hits at a time and rarely slips. Its hits hurt 20% less than yours.
- **Normal:** it plays its simpler combos and slips out of some of yours. Its hits hurt 15% more.
- **Hard:** it knows all its combos, reacts faster, slips often and punishes misses. Its hits hurt 20% more.

| Action | Keyboard | Gamepad |
|---|---|---|
| Move | W A S D | Left stick |
| Light attack | J | X |
| Heavy attack | O | Y |
| Special | K | Left bumper |
| Dash | L | B |
| Jump | Space | A |
| Guard | I or Left Shift | Right bumper |
| Slip out of a combo, while being hit | E | Left trigger |
| Short hop | Tap Space and let go | Tap A |
| Sidestep | Hold guard, then A or D | Hold guard, then stick left or right |
| Roll | Hold guard, then W or S | Hold guard, then stick up or down |
| Throw, and break a throw | Guard and J together | Guard and X together |
| Ultimate | U | Both triggers |
| Switch, in a team fight | Q | Right stick press |
| Pause | Esc | Start |
| Battle settings, on the fighter screen | B | Start |

### Play a friend

Choose "a friend" after "Fight". The screen "Who plays with what?" gives each player the whole keyboard, the left or the right half of it, or a controller. Left and right on a player change it, and a button pressed on a controller lights up the player who has it. With two controllers each gets one, with one the other player gets the keyboard, and with none each gets a half. The whole keyboard has the keys of the table above. Then Player 1 and Player 2 choose their fighters in turn, and both controllers steer the menus. The browser shows a controller only once a button on it has been pressed: on this screen that first press just makes it known.

| Action | Left half | Right half |
|---|---|---|
| Move | W A S D | Arrows |
| Light attack | F | J |
| Heavy attack | G | K |
| Special | R | U |
| Dash | T | I |
| Jump | Space | N |
| Guard | Left Shift | L |
| Slip | E | O |
| Ultimate | C | M |
| Switch, in a team fight | Q | P |

Esc pauses for both, and so does Start on either controller. Sidestep, roll, throw and short hop work with your own guard, move, light and jump buttons. You both see the court from the side here, so the directions are as you see them: guard with left or right rolls, guard with up or down sidesteps. "Moves" in the pause menu shows the buttons of both. Some keyboards cannot tell that many keys held down at once apart; a controller helps then.

- Both fight with the same strength. The camera looks at the two of you from the side, so neither has the better view.
- Each has their own ultimate: the screen says whose sign and shout it waits for, and it stands on that player's half. There is one camera and one microphone, so take turns in front of them. The weaker version is on your own ultimate button.
- If a controller is pulled out, the fight pauses until it is back. "Change controls" in the pause menu gives the players something else.

### Attacks and combos

- Light attacks are fast. Heavy attacks are slower and hurt more. Mix them: each mix leads to other hits.
- Press light again and again and you get a whole combo: three hits, a fourth that throws your opponent up, a jump after them, three hits in the air and a slam back down.
- **Go up after them:** when one of your hits throws them high, press light, heavy or jump to follow.
- **Floor and wall:** some heavy hits bounce them off the floor, and some throw them against the wall, where they stick for half a second. Both times you can go on hitting.
- Each fighter has six combos with names. "Combos" on the fighter screen and "Moves" in the pause menu show the buttons for each one.
- The longer a combo gets, the less each hit does. The 15th hit in a row always ends it: it throws the fighter clear, and nothing can touch them until they are back on their feet. Only a full ultimate still reaches them, so a combo can end in one.
- Attack during a dash for a different hit. A dash also takes you through attacks for a moment.
- The special has no meter cost. You can use it again after 4 seconds.
- Tamsin's special, Pendulum Cast, throws her blade. It can hit on the way out and on the way back.
- Juno's special, Kettle Charge, is a long rocket punch.
- A throw takes someone who guards, sidesteps or rolls. Attacks, a jump or a dash beat a throw. To break one, press guard and light as soon as you are taken.
- A roll goes through single attacks and costs some guard. It loses to someone who waits.

### Slip out of a combo

Press E (left trigger) while you are being hit. You vanish and stand behind your attacker, free to hit back. You have four slips, and Nell has five. One comes back every 8 seconds, or 15 when you have used them all. Small marks under your health bars show how many you have. The one that fills turns orange when you have used them all.

### Rounds

- Everyone has two health bars. The one next to the clock empties first.
- Whoever loses both bars loses the round, and the fight goes on without a stop. The fallen fighter lies there for about a second, gets up with two full bars and cannot be hit until then. The other fighter goes on with what is left.
- The first to win 2 rounds wins the match. In the battle settings you can also choose best of 1.
- A round lasts 90 seconds, and the clock starts again after each lost round. In the battle settings you can also choose no limit.
- If time runs out, the fighter with the larger share of health left wins the round. If both have the same share, the clock simply starts again.
- If both fall at once, nobody wins the round and both get up with full bars.
- An ultimate cannot start while the fallen fighter is down or still protected. Pressing it then costs nothing.

### Teams

Choose "Team fight" after "Fight" on the title screen and pick a partner for each side: two against two, one of each team on the court. Press Q (right stick press) to change places. It works when you are free on the floor, or out of a blow of your own that landed, and then not again for 4 seconds. The two of a team share their health (each keeps the same share of their own), slips, meter, guard and won rounds; a gauge of their own stays with whoever has it. What you have out, such as kites or a double, goes when you leave. The ultimate is that of whoever is on the court, with their sign and shout.

### Meter

- The ultimate needs a full meter (100).
- It fills when you hit and when you get hit. It also fills slowly by itself, and a little when you block.
- It carries over when a round is lost.

### Guard

- A guarded hit does 8% of its damage.
- Blocking wears out your guard. If it runs out, your guard breaks and you are stunned for about a second. After that it is whole again.
- Perfect guard: press guard just before the hit lands (8/60 of a second or less). You take no damage, the attacker staggers and you gain 10 meter.
- On a perfect guard, Tamsin also wins back up to 90 health that she lost in the last 2 seconds.
- On a perfect guard, Juno gains 20 heat and pushes the attacker away.

### Juno's heat

Juno builds heat when she hits or gets hit. Heat raises her damage by up to 25%. It drops after 3 seconds without contact. At full heat she goes into Overheat for 10 seconds: she is 15% faster, and heavy after her third or fourth light hit lets out a blast of steam all around her.

## Practice

"Practice" on the title screen is a room for trying moves. Choose your fighter and an opponent. The fight there has no clock and no end, and health comes back 1.5 seconds after the last blow.

- **Settings:** B on the keyboard or Start on the controller. There you choose what the opponent does (stands still, guards, guards after the first hit, jumps, or fights back), your meter and health, what is shown, and the arena. They are kept while the page is open.
- **Start again:** Backspace, or the Back button on the controller, also with the settings open. Both fighters go back to the middle, or near the wall when the chosen combo needs it.
- **Combos:** your fighter's six are listed at the left. The chosen one lights up step by step as you play it. Tab (left stick press) goes to the next, H (right stick press) has the game play it once. With the list put away in the settings, these do nothing.
- **Numbers:** hits and damage of the running combo and your best damage stand under your health. A combo is over as soon as your opponent could act again; its numbers stay until your next hit. What the game shows you does not count for your best. Your last presses are shown at the bottom.
- **Pause:** Esc, or "Pause menu" in the settings.

## The ultimates

Fill the meter. Stand on the ground and press U (both triggers). The fight freezes and you have 7 seconds to make the sign with one hand and shout the word. The other hand can stay on the keys.

| Fighter | Sign | Shout | Say it like | What it does |
|---|---|---|---|---|
| Tamsin | One finger up: close your hand except the index finger and point it up. | Mayonaka (真夜中), "Midnight" | mah-yo-nah-kah | The sky turns into a clock that stops just before twelve. Tamsin walks through her opponent with many cuts, and they all land on the next tick of the clock. |
| Juno | Fist: close your hand. Keep the thumb down. | Maguma (マグマ), "Magma" | MAH-goo-mah | A giant boiler closes around the arena. Juno pounds her opponent with punches and finishes with a steam uppercut. |
| Ibo | Open hand, fingers up. | Minori (実り), "Harvest" | mee-no-ree | Apple trees grow over the court. Roots carry the opponent from tree to tree, and the orchard closes on them. |
| Quill | Two fingers up. | Hanabi (花火), "Fireworks" | hah-nah-bee | The night sky fills with kites. Quill runs up their lines and comes down with all of them, and every kite bursts. |
| Marlo | Thumb up. | Akari (明かり), "Lamplight" | ah-kah-ree | Night, fog and one turning beam. Each time it passes, Marlo strikes from somewhere else. |
| Nell | Index and little finger up. | Maboroshi (幻), "Phantom" | mah-bo-ro-shee | A paper theatre opens. Nell's shadows play with the opponent, and giant paper scissors end the show. |

- **Sign and shout both read:** the full ultimate fires at once. It cannot be blocked or dodged. It does 340 damage, and up to 80 more for a louder shout.
- **Weaker version:** hold U (both triggers) for under a second. You also get it if time runs out and only the sign or only the shout was read. It does 220 damage. It starts with a lunge: a dash avoids it, and a guard cuts its damage to 30%.
- **Nothing read in time:** you lose 40 meter.
- **Cancel:** press guard. It costs 25 meter.

The computer uses its ultimate without the camera or microphone. Dash away from its lunge or guard it.

## Tips for good reading

- Use "Practice your ultimate" on the title screen first. It shows what the game sees and hears.
- Have light on your hands, not only behind you.
- Keep the whole hand in the picture.
- Hold the sign still for a moment.
- Shout clearly.

## Settings

Open Settings on the title screen or in the pause menu. The picture beside the list changes with every step. On the title screen it also moves to the place where the chosen effect shows best.

- **Preset:** Auto, Low, Medium, High, Ultra or Custom. Auto measures the laptop's graphics chip in the menus and after a match, and picks for you. It changes nothing during a fight and never goes above High.
- **Custom** is your own set. Change any effect by hand and the preset becomes Custom. The game remembers that set, so you can try another preset and come back to it.
- **If a fight stutters:** close other heavy apps and plug in the charger. Then choose a lower preset, or lower the resolution first and the reflections next. Those two cost the most.
- The game lowers its resolution by itself for a while when it has to. You can switch that off.
- The frame rate counter in the corner can be switched off, and the effects have their own volume.

| Effect | Name in the settings | On from |
|---|---|---|
| Grain and wear made by noise, normal maps, roughness maps | Surfaces | Medium |
| Ambient occlusion: folds and corners get darker | Ambient occlusion | Medium |
| Soft shadows from the sun | Shadows | Medium. From High on they get softer with distance |
| Subsurface scattering: light shines through skin, hair and thin cloth | Subsurface scattering | Medium |
| Planar reflections: a true mirror image in the wet floor | Reflections | Medium |
| Water caustics: moving light from the water | Water caustics | Medium |
| Bloom around bright things | Bloom | Medium |
| ACES filmic tone mapping | ACES film colours | Low |
| Fresnel rim light along the fighters' edges | Always on | Low |

The browser keeps your choices for next time.

## Privacy

Your pictures and your voice are read inside the page, on this laptop. The game never saves them and never sends them anywhere. While it runs, the game connects only to the address you opened it from.

- **When the camera and microphone come on:** they are off when the page opens, and also after a reload. They come on when you start the first fight, or when you press the button for it on the Practice screen. The browser asks you first, and it may remember your answer.
- **How they go off:** close or reload the page. Until then both stay switched on, so the camera light stays on. They also go off if the game stops with an error screen. If the camera sends no pictures at all for about 4 seconds, the game switches it off until you press Retry. The same goes for a microphone that sends nothing, not even silence, while the game is listening.
- **When they are read:** only during an ultimate and on the Practice screen, and not while the page is hidden. The rest of the time the game drops the pictures and keeps only the last half second of sound in memory, so a shout that starts early is not cut off.
- **What the browser keeps:** a copy of the voice model, about 99 MB. This is the file that the game needs to understand your shout. Nothing of you is in it. The browser keeps it so that it does not have to be unpacked again next time. To remove it, click the icon left of the address in Chromium, open the site settings and delete the data stored for this site. The game makes a new copy the next time it loads the voice reading.
- **Google:** the hand reading uses MediaPipe, a library made by Google. Normally it sends Google figures about how well it runs and how much it is used. The game blocks that.

## If something goes wrong

- **Files are missing, or the fighters or the camera reading do not load:** run `npm run setup`, then `npm run build` and `npm start`. `npm run setup -- --force` gets everything again.
- **Camera or microphone refused:** in Chromium, click the icon left of the address. Open the site settings, set Camera and Microphone to Allow, and reload the page. The game still plays without them, and U still gives the weaker ultimate.
- **The camera or mic is "Not working":** press Retry on the Practice screen. That starts it again. If it does not help, close other programs that use the camera or mic, such as a video call, and press Retry once more.
- **Port 5173 is in use:** `npm start` stops instead of picking another port. Close the other program using the port (often an older copy of the game) and try again.

## Host it on Cloudflare Pages

Connect the repository and set:

- **Production branch:** `main`
- **Build command:** `npm run setup && npm run build`
- **Build output directory:** `dist`

Cloudflare Pages refuses a file over 25 MiB, and the voice model is larger. So `npm run setup` cuts it into parts, and the game joins them again while it loads. On a first visit the browser downloads about 52 MB for the voice; after that it keeps its own copy. `.node-version` chooses Node 22, and `public/_headers` sets the same connection rules as `npm start`.

## For development

```sh
npm run dev        # development server on port 5173
npm test           # unit tests
npm run typecheck  # TypeScript check
```

The browser checks are in `tests/e2e/`, small measuring scripts in `tests/probes/`. They use a fake camera and microphone, never yours. The first lines of each file say how to run it.

- `src/audio/`: plays the sounds. The sound files in `public/sounds/` are made by `scripts/make-sounds.py`.
- `src/characters/`: fighter models and animation.
- `src/core/`: shared types, maths and the game loop.
- `src/dev/`: preview and test pages.
- `src/game/`: ties everything into a running match.
- `src/input/`: keyboard and controllers, and who has which.
- `src/render/`: the picture: stage, arena, reflections, camera and effects.
- `src/sim/`: the fight rules and the computer opponent.
- `src/ui/`: menus and on-screen displays.
- `src/ultimate/`: camera, microphone, hand signs and shouts.

Third-party parts and their licences are listed in [THIRD_PARTY.md](THIRD_PARTY.md).
