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
- src/js/main.js — UI events, run-specific steering selection, settings and local statistics.
- src/js/game.js — game state, traffic and coin-orb spawning, steering, car perks, FPS cap, hitboxes, crash response and scoring.
- src/js/renderer.js — canvas-based perspective road, changing biomes, neutral asphalt markings, traffic, collectible coin orbs, selected vehicle paint, drift and hitbox drawing.
- data/difficulty.json — difficulty, steering, performance and collision tuning values.
- data/stats.json — fresh-install statistics, wallet and garage ownership defaults.
- design/gameplay.csv — design decisions and feedback checklist.

## Steering

Choose the steering style from the difficulty-selection screen before each run:

- **Tap:** each arrow press moves one lane left or right.
- **Hold:** hold left/right or A/D to continuously steer. On touch screens, hold anywhere on the left or right half of the screen; drag across the centre to switch direction.
- **Honk:** press Space or H, or tap the on-screen HONK button, to make a nearby car swerve into another lane. In the outer lanes, honking a car beside you can send it off the road.

## Settings

Open Settings from the gear icon:

- FPS cap: 30, 60, 90, 120 or uncapped.
- Optional live FPS counter.
- Danger Zone: reset local scores, coin wallet, car unlocks, run history and saved preferences. A second confirmation is required.

The selected FPS limit, FPS-counter preference and steering style are saved in browser preferences.

## Other controls

- Escape: pause or resume.
- B: toggle hitbox debug outlines during a run.
- In tap mode, swipe left or right on touch screens.
- In hold mode, press and hold either half of the screen to steer; drag across the centre to switch sides.

## Coins and garage

- Every 65 score earns 1 coin during the run. Near-miss score is included in that total.
- Gold coin orbs appear occasionally in a randomly selected, clearer lane. Aim for an orb to collect 1 extra coin.
- Open the Garage from the main menu to buy and select cars. Unlocks and the coin wallet are saved in local browser stats.
- Comet improves handling, Magnet GT attracts nearby coin orbs, and Hornet reduces the horn cooldown.

## Near misses and horn

- Passing traffic with a genuinely small but safe gap awards a one-time bonus: +90 for the closest shave, +60 for a tight pass, or +30 for a wider near miss. A car staying centred in an adjacent lane does not count; the +30 threshold is capped below the normal gap between lanes.
- Press Space or H, or tap the on-screen HONK button, to honk at the nearest nearby car. It swerves into another lane.
- Easter egg: when driving in the far-left or far-right lane, honking a nearby car in that same outer lane sends it swerving off the road.

## Collisions

The player and traffic cars have hitboxes in road-lane and depth coordinates. A hit starts a short crash sequence: the player and struck traffic car yaw, slide away from one another and shed impact particles before the run-over panel appears.

## Statistics

The repository data/stats.json is the clean-install baseline. A browser cannot safely overwrite a file in the repository, so live results are stored in localStorage. Use the export icon in the menu to download the current statistics as drifter-stats.json.

## Tuning

Edit data/difficulty.json to adjust steering speed, collision hitbox dimensions, crash duration, FPS defaults, start speed, acceleration, spawn interval and score rate.


## Mobile alignment and clear view

- Lane separators and car centres share the same perspective projection helper.
- Traffic and player sprite widths are sized relative to the projected width of their lane.
- The sprite anchor is the centre of its rear axle / contact edge.
- On narrow screens the player is placed higher in the viewport; collision depth uses that exact same value.
- The gameplay vignette overlay has been removed completely.

## Road biomes and vehicle orientation

- The road uses a neutral asphalt palette with conventional high-contrast lane markings.
- Environments cycle through city, forest, desert, alpine and coastal scenery, with gradual colour transitions.
- Traffic cars have forward headlights at the far end and red rear lamps/bumper at the near end, so the rear faces the player as traffic travels up the road.
