# Drifter

A browser-first 2.5D traffic-dodging game prototype.

## Run it

Serve the repository root with any static HTTP server, then open the local address in a browser. For example:

```bash
python -m http.server 8000
```

Open http://localhost:8000. The game uses JavaScript modules and fetches JSON configuration, so opening index.html directly as a file URL may be blocked by browser security rules.

## Project layout

- index.html — game shell, menu, difficulty picker, HUD and overlays.
- src/css/style.css — presentation and responsive layout.
- src/js/main.js — UI events, input, and statistics persistence/export.
- src/js/game.js — game state, traffic spawning, steering, scoring and collisions.
- src/js/renderer.js — canvas-based perspective road and vehicle drawing.
- data/difficulty.json — difficulty and gameplay tuning values.
- data/stats.json — fresh-install statistics schema/defaults.
- design/gameplay.csv — design decisions and feedback checklist.

## Current controls

- Left / Right arrows or A / D: change lane.
- Escape: pause or resume.
- Touch: swipe left or right.

## Statistics

The repository data/stats.json is the clean-install baseline. A browser cannot safely overwrite a file in the repository, so live results are stored in localStorage. Use the export icon in the menu to download the current statistics as drifter-stats.json.

## Tuning

Edit data/difficulty.json to adjust start speed, acceleration, spawn interval, score rate and steering responsiveness. The prototype is organized so control feel and traffic balance can be iterated separately from the renderer.
