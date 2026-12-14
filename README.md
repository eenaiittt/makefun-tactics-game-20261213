# Ember Banner

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/eenaiittt/makefun-tactics-game-20261213/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/eenaiittt/makefun-tactics-game-20261213/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

A turn-based tactics campaign in three battles. Lead five heroes — a knight,
a thorn archer, an ember mage, a dawn cleric and a banner rogue — across a
river crossing, an ashen ford and a fallen keep. Every hero moves on a grid,
strikes within a weapon range, and carries one signature skill; every foe is
run by a planner that scores destinations and targets before it commits.

## How it plays

- **Phases and turn order.** Each turn your whole company acts in any order,
  then the enemy answers. The sidebar shows the initiative order (fastest
  first), the selected unit's stats, and a combat forecast before you commit.
- **Terrain.** Forest costs 2 movement and gives +2 defence / +20 avoid;
  hills give +1 defence and +1 range to ranged units; rivers and ruins block
  movement; heroes resting beside the old banner heal 4 HP a turn.
- **Forecasts and counters.** Hover a foe to see damage, hit, crit and the
  counterattack you would take. Flanking (an ally beside the target) adds
  +10 hit, and the rogue's Backstab needs a flank.
- **Skills.** Aegis Wall, Piercing Shot, Ember Nova (area blast), Mend and
  Backstab, each on its own cooldown.
- **Campaign.** Heroes keep levels, XP and wounds between battles; the fallen
  are carried home at half HP. Between battles you pick one of three boons
  for the whole company. Rout every foe — including Vaskar the Ashen in the
  keep — to raise the banner.
- **Controls.** Mouse, or arrows/WASD + Enter, Tab to cycle heroes, E to end
  the turn, Esc to cancel, H for help, M to mute. Sound is synthesized live
  with WebAudio; there are no audio or image assets.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

The game is static files under `game/` with no build step and no network
requests; any static HTTP server works. Tests for the rules engine:

```sh
node tests/engine.test.mjs
```

`main.ts` hands the entry in: it copies `game/` and `screenshots/` to
`/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` with the
vendored make.fun library in `vendor/makefun-game.ts`.

## Layout

- `game/src/config.js` — terrain, classes, foes, the three maps, boons
- `game/src/engine.js` — pure rules: movement, forecasts, skills, enemy AI
- `game/src/render.js` — canvas drawing (terrain, units, sidebar, screens)
- `game/src/main.js` — input, animation, campaign flow, screenshot staging
- `game/src/audio.js` — WebAudio synth effects and music
- `tests/engine.test.mjs` — engine tests, including a full simulated battle

---

<sub>Entered on [make.fun](https://make.fun/?ref=2xgw4n16&utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
