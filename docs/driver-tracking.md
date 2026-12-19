# Driver tracking pilot

In **World → Park here**, use a current camera lot with mapped lanes, approved bays and a geographic calibration or automatic placement. Keep the page open over HTTPS. Before driving, turn on **Follow my GPS** in **View settings**, mount the phone, then choose **Enable motion**. iOS may ask for motion permission. The turn sensor contributes only when provided by the browser. No motion events means no gyro-assisted turns. Phone coordinates and raw motion stay on the device.

## Testing with a staff camera

1. On the signed-in device that owns the feed, open **Cameras**. Use a live webcam or phone with the correct calibration. Check the camera and phone clocks. A still image or the demo cannot provide live tracks.
2. In a controlled pilot with authorized testers, select **Share car positions · 15 min pilot**. Copy the private code to the test phone through a trusted channel. Anyone with this code can read the moving and recently stopped cars in that feed. Keep it private.
3. On the phone, open **View settings**, paste the code in **Camera pilot code** and choose **Pair**. Check for **Connected**. This confirms access to the feed. A driver match still requires multiple consistent observations. Use **Disconnect** or **Stop sharing** to end pairing. After a reload, pair again.
4. After parking, check the suggested bay. Tap **Yes** only if it is correct. This stops tracking and marks arrival for this guide session. **No** dismisses it. An estimate never changes occupancy, creates a hold or saves a vehicle identifier. Staff should log misses and wrong answers independently.

The site relays a bounded encrypted frame through its existing lot reading. The owner token still controls publication. AES-GCM binds the packet to feed ID and timestamp. The pairing key stays in memory. Packets carry short-lived random track aliases and points, without plates, images or original IDs. Latest ciphertext can remain in the lot record until replaced. The server omits it after five seconds. Code holders could retain decrypted observations. This pilot needs a site privacy review before wider use.

There is one staff camera publisher per lot in the app. PTZ control, dynamic calibration for changing presets, cross-camera re-identification and merging feeds from several physical heads are outside this change. Each physical camera needs correct ground calibration. Simulation combines synthetic inputs into the same per-lot format. No new detector model, hosted AI, cloud positioning or paid API is required. Existing hosting and network usage still apply.

## Position and arrival rules

- Use the existing aisle matcher and its one-way and access checks. Correct slow GPS drift from synchronized camera sightings of a moving vehicle. Reject conflicting matches. A phone that cannot supply speed can still show its position but will not get an automatic parked-space suggestion.
- Bridge brief gaps with speed along the latest measured route, at most three seconds and nine metres. A turn requires evidence from rotation about gravity. Absolute turn rate alone cannot distinguish left from right. Predictions never enter the bay or confirm parking.
- Look for a credible stop plus repeated occupied readings and a matched parked track in exactly one polygon. Alternatively, estimate a new nearby occupancy change after repeated free and occupied observations, checking for ambiguous neighbours. Disable that fallback above 8 m reported uncertainty. Ordinary unpaired feeds can still use this fallback. The assigned target is never used to decide the actual parked bay.
- A driver can decline a guess. The app pauses for a stale or offline lot. Requests for an exact bay when confidence is insufficient should go to manual verification.

## Synthetic results

Three new random seeds per condition. Each run attempts all 1,755 approximate mapped centres across ten Orchard Ridge areas. These are repeated simulated trips on the same geography. No campus equipment, video, traffic counts or phone data was measured.

| Condition | In aisle and within 5 m | Correct bay | Wrong | No estimate | Precision when issued | Complete trip |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Nine PTZs | 95.78% | 3,914 (74.34%) | 92 | 1,259 | 97.70% | 66.57% |
| Longer dwell | 95.80% | 4,013 (76.22%) | 82 | 1,170 | 98.00% | 68.11% |
| Busy and noisy | 84.84% | 2,808 (53.33%) | 391 | 2,066 | 87.78% | 31.66% |
| Poor GPS and camera loss | 53.45% | 0 | 0 | 5,265 | Undefined | 0% |
| Continuous view assumption | 96.31% | 4,637 (88.07%) | 58 | 570 | 98.76% | 79.34% |

A moving sample is successful when the position is within 1.5 m of the correct synthetic lane and within 5 m of the car. Missing fixes count as failures. Samples are every half second on approach, excluding pauses and the final pull-in. GPS alone previously supported aisle guidance only and scored about 93.5% on the standard moving measure. The exact-bay measure counts the first estimate through 30 seconds after parking, before any driver input. Premature guesses count as wrong. The combined complete-trip criterion here requires 90% or more successful moving samples, the correct first bay and no wrong vehicle association. It is a proposed test criterion.

In standard conditions, 80 trips had a wrong camera association, including 66 where a position used the wrong track directly or to predict motion. The correct first estimates had a 6.36 s median delay. Four estimates had direct repeated parked-track evidence. All other estimates relied on occupancy changes, sometimes with a camera-corrected phone position. With GPS, prediction and occupancy only, 3,899 bays were correct. Adding paired camera observations raised that to 3,914. Motion improved moving samples from about 95.5% to 95.8% with no additional bay matches. When drivers deviated from their recommendation, 976 of 1,315 correct estimates remained (74.22%).

Changing the dwell in the simulator from six to twelve extra seconds gave 369 track-supported estimates, of which 363 were correct. Wrong associations also rose to 95 trips. This is a hypothesis for a field pilot. The model does not represent concurrent camera demand across campus. No physical patrol settings were changed.

## Reproduce

Use Node 24 from the repository root after installation.

```sh
npm test
npm run lint
npm run build
for s in 518723 928461 684312
do
  node tools/sim/driver/run.mjs "$s" "run-$s"
  node tools/sim/driver/run.mjs "$s" "hold-$s" --hold
done
```

The per-trip CSV covers all four methods together. JSON contains comparisons against GPS, unpaired occupancy plus prediction, paired tracking without motion, and all four, plus ten area breakdowns and trips with a different recommendation. The development seed 47199 is excluded. The hold sensitivity check reuses the same seeds. The driver and camera conditions are matched across algorithms within each trip. Comparisons across camera schedules can also change random noise draws.

The model uses Orchard Ridge space centres, nine Mixed9 planning-study camera sites, heights and preset angles. It generates simplified row approaches, synthetic gate observations near entry, and up to one competing car. Exit gates play no role. There is no surveyed lane graph or guaranteed ID handoff. GPS is sampled at 1 Hz and mounted-phone yaw at 20 Hz. GPS bias and jitter per axis have standard deviations of 1.45 and 1.15 m in the standard run, 2.35 and 1.85 m when busy, 3.6 and 2.65 m when degraded. Reported accuracy is 5.5, 7.9 and 11.5 m respectively, with occasional 21 m outliers. The degraded scenario also loses one head in the active zone and has more missing observations. The 8 m fallback cutoff and scarce persistent tracks explain the complete lack of degraded estimates.

The camera model uses approximate fields of view, a size cutoff, two-second snapshots, simulated sensor errors and 1–1.5 s delivery delay. Each head can dwell after in-view motion or a changed status. This trigger is idealized and can fire even if the reading is lost. IDs break on view changes and can break on missed frames. No real detection, occlusion rendering, competition for PTZ time, network load or large-scale stress was validated. Continuous mode removes the viewing-angle constraint but retains missed detections. A live trial should verify all timings, geometry, correct vehicle, actual final bay and driver opt-outs before relying on automation.

Approximate geometry derived from the prior planning study using Oakland County, Michigan 2025 imagery. See [Oakland County open data terms](../tools/sim/driver/Oakland.txt). Map credit © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL.

## Occupied-space memory

The live staff camera remembers a confirmed parked car in its mapped space. Hidden locks appear as unknown in the driver feed, so the phone will neither offer the space nor count memory as a new observation. Separate driver holds, losing a track, a gate count, a weak exit match and elapsed time cannot release it. Fresh occupied evidence cancels a vacancy check. A matched exit requests verification. The lock requires at least two clear inspections after that exit or three without it, allowing for a missed exit or movement inside the lot. Counted inspections are 1 to 45 seconds apart. Extra camera smoothing and downstream checks can delay actual availability.

Start at the mapped preset. The staff camera watches for changes in browser-reported pan, tilt or zoom and waits one second at the original pose when returning. If the device does not report movement, select **View away** before panning and **Resume mapped view** at the original preset. A moving camera that does not report its pose cannot be recognized reliably. Empty-ground checks need a calibrated angled view with usable pavement or an overhead view with at least four stalls for comparison. Without that evidence, the lock can outlast the car. A stopped or replaced source, tab reload or remapped space loses session memory.

The staff gate line links an uninterrupted entering track to a unique labelled space. The hybrid engine can take gate and parking events from different sensors. The live pilot has no independent hardware exit feed or persistent cross-device vehicle registry yet. No real cars or cameras were measured.

Run `node tools/sim/driver/locks.mjs` for separate synthetic visibility checks. Across 1,000 replays each of unseen cars, similar exits, replacements, one false empty, verified exits and internal moves or missed exits, no premature offers occurred. Both groups with sufficient clear inspections reopened all 2,000 vacant spaces. An additional stress test used three observations three seconds apart while the car stayed parked. The first false-empty probability was 2%. Independent errors yielded 12 unsafe offers with two checks versus 0 with three in 10,000 trials. At a 50% repeat-error probability, 203 versus 52 trials in 10,000 produced an unsafe offer. These are sensitivity tests under chosen assumptions. They do not estimate the share of issued recommendations already occupied. Driver tracking results above use separate simulated camera inputs and do not measure the effects of this lock.

## Nearby buildings in directions

World carries nearby building outlines and place names into the live guide and the directions test. Shuffling simulated occupancy or selecting a different space preserves that scenery. For a georeferenced lot, the guide draws up to 12 nearby footprints using a 60 m reach from mapped stall centres or entrances to the building wall. The selected destination takes priority, followed by named and nearby buildings. For a nearby search pin without geometry it can label the location without drawing a building. It reuses the map data already available on the phone. Loaded tiles and the lot's geographic alignment determine coverage. A standard 9 m display height stands in for a missing height.

The driver camera allows two building names when space permits. The parking marker and maneuver banner take priority. Bird's-eye mode includes adjacent buildings in its framing. Scenery does not change the assigned space, restrictions or pedestrian routing. The screenshots in the study download use a synthetic phone-sized test layout, including example names and simulated occupancy.

Checked the ten existing Orchard Ridge layout fixtures against named campus buildings. Lots 6 and 7 included H Building. Lots 4 and 5 included E, F and G. West annex included A and H. The other five fixtures had no qualifying outline in that set. This checks display selection on the supplied map geometry, not surveyed distances.
