# SmartPark detector v3.5

Start with CLAUDE_PROMPT.txt and CLAUDE_HANDOFF.md. Only parking.mjs, screen.mjs and worker.mjs are required to run the detector. Keep county rights notices with your project. Scans use embedded JavaScript and local weights, without model calls, usage credits or runtime packages. Imagery and map services can charge separately.

v3.5 improves center alignment on supported rows and checks for driving aisles before hiding some repetitive surfaces. Use the paired worker and filter. Preserve approved geometry, version the draft cache and show every new detection as an editable draft. Keep a human approval step before saving or using an automatically generated layout for guidance.

When available and licensed for analysis, prefer detailed orthophotos with the correct bounds. For a provider that can export the same small area at 14–20 cm per pixel, test those exports against the original. Larger dimensions can improve some rows and worsen others. An interpolated image may contain no more real detail. Keep the source and pixel scale with each draft. Do not silently substitute a bigger raster with mismatched coordinates or modify provider contracts.

See BENCHMARK.md for the updated 46-lot test and the earlier 36-lot results. The 46-lot comparison measured 95.51% precision, 88.97% recall and 92.12% F1 in selected rows. These results include development data. Keep manual editing available for missed spaces and held scans.

In balanced mode, the added local model runs at three scales on registered images with 3.5 to 19 pixels per typical space, or with an explicit widthPx. It requires a normalized working grid under 2.4 megapixels. It checks neighboring centers, direction, approximate spacing, agreement with the base scan, and repeated crossbars on blue panel arrays. Ambiguous results may be withheld. The full-resolution tracer and original model remain available for detailed photos. The new model was fine-tuned from the original local weights using earlier Oakland County examples and synthetic paint, blur, noise and repeated grids. No paid AI calls are made.

Use a worker and one small lot crop at a time. In the detector result, multiscaleEnabled reports whether the new pass ran. Keep mode balanced, useModel true and includeInferred false by default. Provide accurate scale, the lot outline and exclusion holes. Boxes remain review drafts with unknown occupancy. Check results against the original image before saving.

## Review a scan

Use the v3.5 worker for the additional surface check. If `result.screening.hold` is true, show `result.screening.reason` and offer outline correction, another image or manual editing. The worker returns no space polygons for that draft. Keep the existing verified lot intact. Never fill the gap with an automatic estimate. `withheldCount` gives the number removed. A false value for `screening.checked` means the check did not run. The check can miss roofs and reject genuine parking. Always request review.

For synchronous use, import `scanParking` from `./parking.mjs` and `screenDraft` from `./screen.mjs`. Use `const result = screenDraft(image, scanParking(image, options))` with the exact source image. The raw function alone skips this additional check.

## Worker integration

Use ImageData in the original image coordinate system. Check commercial reuse, image processing, storage, display and geometry export rights at the source before asserting permissions. Supply the required credit.

```js
import { showParking, parkingScene } from './parking.mjs'

export function scanOneLot(image, source, lot) {
  const options = {
    commercialUse: source.commercialUse,
    analysisAllowed: source.analysisAllowed,
    attribution: source.credit,
    bounds: source.bounds, // west, south, east, north in WGS84 degrees
    projection: source.projection ?? 'geographic',
    lotId: lot.id, ring: lot.ring, holes: lot.holes ?? [],
    mode: 'balanced', includeInferred: false
  }
  const worker = new Worker(new URL('./worker.mjs', import.meta.url), {type:'module'})
  return new Promise((resolve, reject) => {
    worker.onerror = event => reject(new Error(event.message))
    worker.onmessage = ({data}) => {
      if (data.error) reject(new Error(data.error))
      else resolve(data.result)
    }
    worker.postMessage({image, options})
  }).finally(() => worker.terminate())
}
```

All shape points use [x,y] in source pixels from the upper left. The outer edges are [0,0] and [width,height]. Pixel-only scans may supply widthPx for the perpendicular spacing between painted lines. Without image registration, omit ring and holes. Pixel-only results keep geojson null.

Balanced and faint use the learned pass on calibrated detailed crops. Strict uses geometric evidence with higher thresholds. On calibrated images, balanced and strict can recover single and double rows from persistent divider pairs and screen for hatched buffers. Faint uses the earlier sharpening path. Use real scale and crop edges. Avoid unmasked rooftops and pavement outside the parking footprint. Set useModel false for a geometry-only scan. Aim for 12 to 40 source pixels per space and one lot per crop. The original high-resolution model requires an explicit scale or geographic frame, 12–130 pixels per space, at most 7.2 MP and a normalized working grid under 2.4 MP. Other images can fall back to geometry. The input cap is 16 MP. modelEnabled indicates the model pass ran. It can retain measured paint geometry when the methods agree. Evidence varies by space and support is a line measurement. Neither is an occupancy estimate.

## Place the lot

- Use longitude first. Provide closed rings. For north-up source images in EPSG:4326 use geographic. For EPSG:3857 imagery use mercator and supply bounds in degrees. Never reuse the original extent after cropping. A lot near the edge may have missing spaces. Include several metres of margin around the full lot.
- For rotated orthophotos omit bounds and provide controlPoints, an array of at least three objects like `{pixel:[x,y],lonLat:[lon,lat]}`. Choose landmarks spread across the frame. Use a fourth or more to check residual error. The fit uses an affine transformation in Web Mercator. Check imageCorners and registrationErrorPx against independent landmarks. Three points alone cannot detect consistent errors. Perspective images require orthorectification first. Use imageFrame with the original dimensions and the same registration inputs for toMap and toPixel.
- The result contains a separate lot boundary when supplied. Holes and outer edges constrain detections. No footprint is invented when absent. Draft spaces have status unknown and require review. Offsets or missing imagery metadata need correction upstream.
- For a loaded MapLibre map call `const dispose = showParking(map, result, {id:'draft', padding:{left:360,right:70,top:80,bottom:42}})`. Use a dedicated source ID. Update by calling again with the same ID. Measure padding in CSS pixels, allowing for padding already set on the map. Call dispose on unmount. With custom renderers, draw the supplied geographic polygons, preserving holes.
- For Three.js call `const {origin,spaces} = parkingScene(result, sharedOrigin)`. Reuse the same [longitude,latitude] origin for different lots. Local metres use east as +X, up as +Y and south as +Z. Use the returned corners as the actual footprint. The older toScene function accepts manual row layouts, with an origin at the center of the image.

Use Node 24 for the included tests. See BENCHMARK.md for regional measurements and limitations.
