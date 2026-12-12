# 🌊 Tidechart — The Drowned Cartographer

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Hellboys87/tidechart-maze/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Hellboys87/tidechart-maze/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

A maze game against the rising sea. You are a mapmaker crossing a tidal
reef-maze at dusk: ink the parchment chart as you walk, gather **3
tide-pearls** to unseal the golden **EXIT** gate — its beacon of light burns
over the reef walls so the way out is always worth finding — and be through
it before the tide floods the corridors and slows your boots.

Every chart is procedurally generated (recursive backtracker with braided
loops, so a wrong turn costs time against the tide instead of ending the
run), and each of the four charts is a bigger reef with a faster tide.

## How to play

- **WASD / Arrow keys** — walk (smooth, continuous movement)
- **Click** — set a waypoint; the cartographer pathfinds there with A*
- **Right-click / C** — drop a chalk ✕ mark (limited supply)
- **Space** — compass pulse: arrows point to the pearls and the gate
- **M** — mute · **R** — restart the chart

The parchment chart on the right fills in only where you have actually
walked; pearls and the gate are marked once seen, and flooded corridors
stain the ink blue. Your boots leave a fading trail of footprints in the
dry sand (foam rings in the floodwater, which washes them away fastest),
so the way back out of a dead end stays readable for a few precious
seconds. Your run is timed and counted — HUD shows time, steps,
pearls, chart % and score, plus the tide gauge that is the real clock.
Score = pearls + chart inked + tide beaten by + unspent tools − flooded
steps. All sound (sand steps, splashes, pearl chimes, the gate hum, the
tide drone) is synthesised with WebAudio — there are no audio files, no
libraries and no network requests.

## Run it

Static files only, no build step. Serve `game/` with any static server:

```sh
python3 -m http.server 8080 --directory game
# then open http://localhost:8080
```

Screenshot scenes used for the entry: `?shot=title`, `?shot=play`,
`?shot=map`, `?shot=win` (each plays the real game forward along real
routes to an honest mid-run state).

## Source layout

`game/src/` is split by job: `config` (numbers/colours), `random` (seeded
PRNG), `maze` (generation + flood heights), `pathfind` (A*), `world` (run
rules), `input`, `render`, `minimap` (the parchment chart), `audio`,
`shots`, `main`. `main.ts` at the root copies `game/` + `screenshots/` to
`/output` and writes `dossier.json` via the vendored make.fun library.

<sub>Entered on [make.fun](https://make.fun/?ref=9xcq3bkm&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
