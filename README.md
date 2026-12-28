# The Cars Game

An open-city 3D driving game that runs entirely in the browser, built with
Three.js and vanilla JavaScript — no build step, no assets to download, the
whole city is generated procedurally.

**▶ Play now:** https://bashmohandes-ahmed.github.io/neon-city-drive/

![Three.js](https://img.shields.io/badge/Three.js-3D-black)
![JavaScript](https://img.shields.io/badge/JavaScript-vanilla-yellow)
![License](https://img.shields.io/badge/license-MIT-green)

## The city

- Sunny palm-lined boulevards with green medians, glass downtown towers,
  white commercial blocks with shop and restaurant signs, a beach corniche
  with a living sea, and a residential district of coloured houses.
- A full international airport: terminal, control tower, lit runway and
  taxiways, jet bridges, a plane endlessly taking off and landing — and two
  parked planes you can board, fly and land yourself.
- Day, sunset and night cycle (headlights come on after dark), working
  traffic lights, crosswalks and a live minimap.

## Driving & on foot

- Start in a luxury sedan in the Mercedes style — chrome slatted grille,
  panoramic roof, detailed interior — then get out and take any other car:
  traffic cars, limousines, a motorcycle, a bus, a truck, even parked
  police cars. Each vehicle drives differently.
- Chase camera with three modes, speed-sensitive steering, drift handbrake
  with tyre smoke and skid marks, body roll, engine sound that follows RPM,
  collision damage with smoke, and a workshop that repairs and repaints.
- On foot you walk, run and jump; doors open as you get in and out.
- Swim in the sea, board a boat or yacht and drive it. Drive a car into the
  water and it sinks — you get towed back with a fine.

## People, police & missions

- Pedestrians stroll the sidewalks, cross at crosswalks and dive out of
  your way. Traffic keeps its lane, brakes, and stops at red lights.
- Uniformed police officers patrol the streets, whistle and chase you on
  foot when you are wanted; police cars join in with sirens, wanted stars
  and a bust meter.
- Rotating work: delivery missions, taxi fares and a five-checkpoint race
  against the clock. Money, stars, car colour and progress autosave.

## Controls

| Key | Action |
| --- | --- |
| WASD / arrows | Drive & walk |
| Space | Handbrake / drift (jump on foot) |
| E | Get out / get into a car, boat or plane |
| Shift | Run on foot |
| C | Camera (far / close / driver) |
| T | Day / sunset / night |
| R | Radio (3 procedural stations) |
| G | Workshop repair + paint (keys 1–6) |
| P / M | Pause / mute |

Touch controls appear automatically on mobile.

## Run locally

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

## Project structure

```
index.html      Page shell, HUD and start screen
css/style.css   HUD, menus and touch controls
js/main.js      Game loop, physics, missions, police, airport, sea
js/world.js     Procedural city: roads, buildings, palms, beach, airport
js/vehicles.js  Car models (luxury sedan, traffic, police, boats, planes)
js/people.js    Pedestrians and police officers
js/audio.js     Procedural engine, siren and radio audio (WebAudio)
```

`js/car.js`, `js/city.js` and `js/game.js` are earlier prototypes (a
2D-canvas version and an ES-module car builder). They are **not loaded**
by `index.html`; the live game is the five scripts listed above plus
Three.js r128 from CDN. Progress (money, wanted level, missions, day
mode, car colour/health) autosaves to `localStorage` and is validated
on load, so a corrupt save falls back to safe defaults.

## Author

**Ahmed Farag** — Computer & Telecommunication Engineering student.
Portfolio: https://bashmohandes-ahmed.github.io/ ·
GitHub: https://github.com/bashmohandes-ahmed ·
Freelancer: https://www.freelancer.com/u/AhmedFarag123

MIT License.
