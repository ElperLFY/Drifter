# Drifter — Swerve it

A browser-first 2.5D traffic-dodging game prototype.

## Run it

Serve the repository root with any static HTTP server, then open the local address in a browser. For example:

```bash
python -m http.server 8000
```

Open http://localhost:8000. The game uses JavaScript modules and fetches JSON configuration, so opening index.html directly as a file URL may be blocked by browser security rules.

## Project layout

- index.html — game shell, menu, difficulty picker, HUD and overlays.
- src/css/style.css — green, white and black visual identity; angled and rounded UI.
- src/js/main.js — UI events, tap/hold input, and statistics persistence/export.
- src/js/game.js — game state, traffic spawning, steering, hitboxes, crash response and scoring.
- src/js/renderer.js — canvas-based perspective road, animated vehicles, drift and hitbox drawing.
- data/difficulty.json — difficulty, steering and collision tuning values.
- data/stats.json — fresh-install statistics schema/defaults.
- design/gameplay.csv — design decisions and feedback checklist.

## Steering

Choose the mode from the main menu:

- **Tap:** each arrow press moves one lane left or right.
- **Hold:** hold left/right or A/D to continuously steer. Touch users can press and hold the on-screen arrows.

The selected mode is saved in browser preferences.

## Other controls

- Escape: pause or resume.
- B: toggle hitbox debug outlines during a run.
- In tap mode, swipe left or right on touch screens.

## Collisions

The player and traffic cars have hitboxes in road-lane and depth coordinates. A hit starts a short crash sequence: the player and struck traffic car yaw, slide away from one another and shed impact particles before the run-over panel appears.

## Statistics

The repository data/stats.json is the clean-install baseline. A browser cannot safely overwrite a file in the repository, so live results are stored in localStorage. Use the export icon in the menu to download the current statistics as drifter-stats.json.

## Tuning

Edit data/difficulty.json to adjust steering speed, collision hitbox dimensions, crash duration, start speed, acceleration, spawn interval and score rate.
