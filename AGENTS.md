# AGENTS.md

Rules for AI coding agents (Codex, Claude and others) working on SmartPark.
Read this before changing anything.

## What SmartPark is

A parking app built with React, Vite and Tailwind. Drivers see lots on a map and get guided to a free space. Staff map lots and their spaces, and connect cameras.

- The main screen is **SmartPark World**. It is a separate pre-built app in `public/smartpark-world-v3/`, mounted in an iframe by `src/components/SmartPark/WorldExplore.jsx`.
- `public/smartpark-world-v3/app.js` is minified, so edit it only with small exact string replacements.
- The lot scanner is `public/smartpark-world-v3/scan.worker.js`. It uses the detector in `public/smartpark-world-v3/detector/`, which is used as delivered: do not edit `parking.mjs` or `screen.mjs`.
- The in-lot guide is `src/components/SmartPark/LiveLotView.jsx` together with `DriverView.jsx`, built on `src/lib/vision/lot.js` and `src/lib/vision/navigation.js`.
- Test mode makes every space show free when there is no camera. It uses `src/lib/world/testPlan.js`, and is turned on with `?test=allfree` or the More menu.
- Server functions live in `netlify/functions/`: staff accounts, check-ins, holds and lots.

## Commands

```bash
npm ci
```

```bash
npm test          # unit tests (node --test test/unit/*.test.mjs): must all pass
```

```bash
npm run lint      # 0 errors required (warnings are tolerated)
```

```bash
npm run build     # must succeed
```

```bash
npm run dev       # local server (Vite)
```

## Deploy

- Netlify builds and publishes the `main` branch automatically.
- Work on a branch and open a pull request. Do not push to `main` unless the owner asks you to.
- Another agent may be working on `main`, `licence-free-detectors` or `redesign` at the same time. Keep changes small and focused so they merge cleanly.

## Hard rules

1. **Never invent accuracy numbers.** Report only what was actually measured, and say how it was measured. Counts of detected spaces are not accuracy.
2. **No paid APIs and no commercially restricted data** without the owner's written approval. Prefer free services that allow commercial use.
3. **No Google or Esri imagery or map data**, including screenshots. Do not copy data from them.
4. **Label simulated, test or estimated data as such** in the UI, for example "TEST · pretend data" or "Estimated".
5. **No licence-plate reading.**
6. **Automatically detected spaces are drafts.** Their occupancy is unknown, and a person must approve them before they replace a saved lot or are used for navigation. Never overwrite an approved lot automatically.
7. **Keep attribution visible**: OpenStreetMap (ODbL), OpenFreeMap, USDA NAIP / USGS, Oakland County and the others in `public/smartpark-world-v3/COMMERCIAL.md`. Keep the files in `public/smartpark-world-v3/licenses/`.
8. **No secrets in the repo.** Keys and codes, such as `STAFF_SETUP_CODE`, belong in Netlify environment variables.
9. **Treat downloaded or uploaded files as untrusted.** Read code before running it.
10. **Don't commit screenshots or personal data.**

## Working style

- Keep the UI simple for drivers and staff. Make one obvious main action, and keep secondary actions quiet (for example the grey "Directions to this lot" link under the green "Park here" button).
- Test on a phone-sized viewport. Most drivers use iPhones.
- Before saying something is finished, run `npm test`, `npm run lint` and `npm run build`. Say plainly what you did not verify, such as a real phone or a blocked network host.
- Write commit messages that say what changed and why.
