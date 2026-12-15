# SmartPark parking layout module

This package turns overhead photos into candidate parking spaces. It runs locally, without a model download, a backend or an API key. It is designed to plug into an existing app. There is no standalone UI.

## Handoff for Claude Code

> Integrate this folder into the existing SmartPark image import and lot editor. Keep the current app shell, camera controls, navigation and occupancy pipeline. Call detectLot with the uploaded File in a module worker. Show the proposed polygons on the original photo. Highlight inferred spaces, allow per-space deletion and manual rows, and ask for review before saving. Preserve the transform between image pixels and the existing scene. Map approved geometry to the app's schema and assign persistent IDs. Keep occupancy unknown until SmartPark has independent evidence. Use the optional render adapters only where they fit the current renderer. Run node test.mjs and the app's tests.

## Minimum integration

```js
import { detectLot, toScene } from './smartpark/lot.mjs'
import { drawLot } from './smartpark/render.mjs'

const lot = await detectLot(file) // browser File, Blob, decoded image, canvas or ImageData
const spaces = lot.rows.flatMap(row => row.spaces)
const sceneBays = toScene(lot) // one unit per image pixel
// After drawing the source photo, use the same canvas transform for this pass.
drawLot(ctx, lot)
```

For the browser, prefer a module worker for large images. The direct call performs synchronous CPU work after image decoding. For Node, decode to 8-bit RGBA first and pass `detectPixels({width,height,data})`. A cross-origin image needs CORS permission for canvas pixel access. Keep images to a few megapixels. Crop a larger map into individual lots before importing. Avoid downsampling below roughly 8 pixels per stall width.

```js
const worker = new Worker(new URL('./smartpark/worker.mjs', import.meta.url), { type: 'module' })
worker.onmessage = ({ data }) => {
  if (data.error) console.error(data.error)
  else console.log(data.id, data.lot)
}
worker.postMessage({ id: 'upload-1', image: file, options: {} })
// Terminate when the editor unmounts. Use a request ID to ignore stale results.
```

## Calibration and edits

Automatic mode estimates row angle, stripe spacing and row extents from repeated bright line markings. The detector checks both sides of a stroke, estimates spacing by autocorrelation and groups stripes into single or paired rows. It works best on near-vertical aerial or satellite views with visible markings. Empty results are valid. Faint paint, shadows, cars, roof seams, crosswalks, perspective, angled stalls, curved rows and varying scale can cause misses and extra spaces. Review all candidates. No measured accuracy on the user's specific picture is claimed.

For the 1502 × 886 example in the chat, a visual starting estimate is a row direction of about −22° and a width of roughly 25–27 pixels. These are manual estimates. Use them only if automatic detection struggles, and remeasure if the image is resized.

```js
const lot = await detectLot(file, { angles: [-22], widthPx: 26, contrast: 2.5 })
```

Measure width by dividing the distance across ten adjacent spaces by ten. The angle follows the row from one space center to the next, clockwise from the rightward image axis. To handle different parts of a lot, run separately on disjoint region polygons and combine the accepted rows.

| Option | Default | Use |
|---|---|---|
| angles | automatic | Array of row directions in degrees |
| widthPx | automatic | Fixed spacing between neighboring dividers |
| minWidth, maxWidth | 7, 72 | Automatic spacing search limits in pixels |
| region | whole image | Array of [x,y] vertices enclosing an area to analyze |
| contrast | 3.5 | Reduce for faint paint, increase to reject noise |
| depthRatio | 2.08 | Typical depth divided by width |
| minSpaces | 4 | Shortest run to keep |
| bridge | true | Allow isolated missing dividers, flag affected spaces as inferred |

```js
import { makeRow, buildLot } from './smartpark/lot.mjs'
// The two clicks are the midpoints of the outermost dividers, across the row.
const added = makeRow([100, 300], [360, 300], 10, 54)
const rows = lot.rows.map(row => ({
  ...row, spaces: row.spaces.filter(s => !rejectedIds.has(s.id))
}))
const reviewed = buildLot(lot.width, lot.height, [...rows, added])
```

The lot is serializable JSON. Each space contains a center, four polygon corners in order, width, depth, angle, a provisional ID, status and source. Pixel coordinates start at the top left. Sources are detected, inferred or manual. Support is a local stroke-strength measurement, not a probability. IDs are regenerated in row order by buildLot. Assign stable IDs when saving. Geometry alone does not identify vehicles, occupancy, accessible spaces, routes, buildings or entrances. All initial statuses are unknown.

## Animated scene

`toScene(lot, unitsPerPixel)` centers the lot at the world origin. Image right becomes +X and image down becomes +Z. Y points up. Rotation is in radians around Y. For meters, use a verified meters-per-pixel value. Without calibration, distances are in pixels.

```js
import { createLotMesh } from './smartpark/render.mjs'
// Reuse the existing Three.js instance and scene.
const overlay = createLotMesh(THREE, lot, { unitsPerPixel: 1 })
scene.add(overlay.group)
overlay.setProgress(0)
const started = performance.now()
function frame(now) {
  const t = Math.min(1, (now - started) / 1050)
  overlay.setProgress(t)
  if (t < 1) requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
// After a raycast against overlay.tiles, hit.instanceId indexes overlay.bays.
// overlay.setStatus(hit.instanceId, 'occupied')  // only with independent evidence
// overlay.dispose() on replacement or unmount
```

The adapter uses two instanced layers and draws no background. Keep the photo on a ground plane of the same width and height and fade it out during the reveal. For 2D, redraw the photo and call drawLot(ctx, lot, { progress: t }) each frame. Unknown spaces are gray, and inferred borders are amber. The app owns rendering, animation timing and persistence.

## Verification

Run `node test.mjs` in this folder with a modern Node runtime. No install is needed. The fixture tests check rotated rows, faded paint, simulated parked cars, missing dividers, blank pavement, masking, calibration, scene scale and manual edits. These controlled checks do not establish a real-world detection rate.
