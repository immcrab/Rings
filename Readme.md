# Ring Escape

A ball ricochets between concentric rings, slipping through one gap at a time. A browser bounce arena with deep settings for physics, palettes, camera and synthesised sound.

**Live:** https://immcrab.github.io/Rings/

GitHub Pages publishes the root of `main`, so pushing to `main` updates the live site.

## Controls

- `Space` pause · `R` restart · `M` mute · `S` save a PNG · `F` fullscreen
- `P` settings · `H` hide the UI · `Esc` close settings or the victory card
- `1`–`9` presets · `[` / `]` step through presets
- Click the arena to nudge the ball

## Run locally

```sh
node server.mjs        # http://localhost:3000
```

No build step and no dependencies — the folder is the site, so any static file server works.
