# Higher or Lower

The comparison game mounts the exported stage on its own canvas after the
shared fonts load. It calls `scale.weigh(left.card, right.card, onComplete)`
with cards from `co2-cards.js`. The two slots use the existing projects from
`virtual:morph`. The game owns scoring, replay and navigation.

The adapter in `index.js` schedules simultaneous jumps, maps a normalized goal
of 1 to the largest pair total and pauses before the automatic exit animation.
A goal above 1 specifies an absolute target in kg. Only the active scene draws.
Call `clear()` between rounds and `dispose()` on leaving the game.

Replace `scale.json` with a settings export from the same player version and
rebuild with `npm run build`. Character data stays in the three MORPH HTML files.
