# When the Mountain Calls: The ASCII Roguelike

[![make.fun](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/mift2609/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/mift2609/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

A seeded ASCII roguelike: cross a nine-region mountain pass as `@`, follow a true clue, let the gear you find open dangerous ground, finish the seed's one quest (relic, curse or beast), then backtrack a pass that has changed. Death ends the run and reports its outcome.

Play: serve `game/` with any static server (`node serve.ts`, then http://localhost:8080) — keyboard only, no network. `?seed=<word>` picks a seed; N starts a new seed, R restarts the same one.

Hand-in: `node main.ts` copies `game/` and `screenshots/` to `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` with the vendored make.fun library.

Art: original ASCII drawn in code; no external assets, fonts or libraries.
