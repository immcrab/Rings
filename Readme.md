# Ring Escape

A ball bounces between concentric rings until it slips through every gap. Pick a
palette, tune the arena, listen to it ring.

Everything lives in **`index.html`**: markup, styles and the simulation, renderer
and sound engine, all inline. No build step, no dependencies.

**Play:** <https://immcrab.github.io/Rings/>

## Run it locally

Open `index.html` in a browser, or serve the folder:

```sh
python3 -m http.server 3000
```

## Controls

| Key | Action |
| --- | --- |
| `Space` | Pause / resume |
| `R` | Restart the run |
| `M` | Mute |
| `P` | Open settings |
| `1`–`8` | Pick a palette |
| `Esc` | Close settings or the victory card |

Click or tap the arena to nudge the ball away from the pointer.

## Settings

- **Rings to escape** — 10 to 1000 rings per run.
- **Gap width** — how much of each ring is open, in degrees.
- **Ring spin** — how fast the gaps rotate.
- **Ball speed** — constant pace; bounces change direction, not speed.
- **Glow** — bloom around rings, ball and trail.
- **Volume** — sound effects; `M` mutes.

`Surprise me` rolls a palette with a random gap width and spin, and `Reset`
returns everything to the defaults. Runs, best times and settings are saved in
`localStorage`.

## Publishing

GitHub Pages serves the root of `main`. Pushing to `main` publishes the site.
