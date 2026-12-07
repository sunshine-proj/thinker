# Playtest protocol, version 2 (ROADMAP task 322)

The automated tests show that every level can be won. They cannot show whether a new player can work out how, or
wants to. This protocol is for the adult running the sessions. **It has not been carried out yet.**

It replaces the earlier protocols (tasks 125, 218, 240, 256 and 275).

## What the sessions must answer

1. Can a new player **start and finish a first level without help**? Version 2 needs this (PRD §16).
2. Are the controls found by doing, on a phone held upright or sideways?
3. Do players come back for another level, and can they say anything about the physics afterwards?

A suggested bar for question 1, to be agreed before the first session: in each game tried by at least five players, at
least four of every five finish level 1 within five minutes with no help.

## Who and what

- 10–14 players: about half aged 7–11 and half aged 12–16. Alone, 30 minutes each.
- Consent from parents or guardians, and the player's own agreement, as your school or club requires. Record no names:
  use P1, P2, … and the age.
- Real phones: at least one mid-range Android phone and one iPhone, and a tablet if you can. One laptop for a keyboard
  player.
- Serve the production build over HTTPS (`npm run build`, then any static host), so that it installs and works offline.
- A fresh browser profile for each player, or clear the site's data, so nothing shows as already played.

## Session

1. Two minutes: "We are testing the games, not you. You can stop any game whenever you like."
2. **Free choice (8 minutes).** Open `/games` and say only "Play whatever you like." Note what they open and why.
3. **Set games (15 minutes).** Two games from the table below, so that each is seen by at least five players. Say nothing
   during level 1. Start timing when the game opens. Help only after five minutes, and then record the level as **not**
   finished without help.

   | Kind | Games |
   |---|---|
   | Flagship | Mini Golf, Snooker, Tank Duel, Rocket Builder & Launcher, Magnetic Pull, Space Duel |
   | Flat stage (check upright and sideways) | Sky Crane Stacker, Bottle Band, Kingfisher Dive, Circuit Builder, Pirate Cargo Ship, Egg Crash Buddies |

4. **Two players (optional).** For Snooker, Tank Duel or Space Duel, let a pair share one phone.
5. Three questions: Which game was the most fun? Which was the most confusing? Would you play it again at home?

## What to record

One row for each player and game:

| Field | Note |
|---|---|
| Player, age, device, held upright or sideways | |
| Level 1 finished without help | yes / no, and seconds from opening the game |
| First action | Did they follow the animated hand, press a button, or tap elsewhere? |
| Stuck points | What they tried |
| After losing | Did they read the message? The hint after the second loss? Take "Skip this level"? |
| Reading | Words they could not read or understand; text too small to read |
| Controls | Missed buttons, buttons under a thumb, accidental camera turns |
| Turning the phone | On a flat-stage game: did they notice "Turn your phone sideways", and did it help? |
| Leaving | Sideways, the game fills the screen: could they find the way out (pause, then "All games")? |
| Replay | Played another level or the same one again, and why |
| Science | Anything showing they understood or misunderstood the physics, in their own words |

Also watch for:

- Snooker and Tank Duel: is the easy computer opponent beatable, and is the hard one fun?
- Rocket Builder: can parts be dragged onto the pad? Do they understand why a rocket did not lift off, or tumbled?
- Magnetic Pull: do they discover that holding switches a magnet on and tapping flips its pole?
- Space Duel: do they notice that shells curve and ships keep drifting?
- The daily challenge on Home can ask for a late level: does that put anyone off?

The app saves each level won, lost or skipped with its stars, visible on that profile's **Profile** page. It does not save
times or the order of games, so the observer's sheet is still needed.

## Afterwards (task 323)

Turn every problem seen with **two or more players** into a task under Phase 15 in ROADMAP.md, naming the game, level,
device and age group. Fix it in the shared 3D shell where possible, then repeat the sessions for the games changed.
