# SmartPark · Friday parking pilot

**Muslim Community Mosque, Farmington Hills, Michigan**

Start with one volunteer who can confirm lot conditions. Anyone with a phone browser can check both entrances, open directions, and save a private pin. No installation, account, shared check-in or parking cameras are required for drivers.

## Before putting up the sign

1. Deploy this branch with the site's normal Netlify build and Functions. The pilot uses the existing staff sign-in and a separate `mosque-pilot` Blobs store. Static file hosting alone cannot share reports. Confirm the site's authorized staff list with the owner. All active staff and owner accounts on this deployment can post here.
2. Open `/mosque/staff` on an authorized phone. On another phone open `/mosque` in a private tab. On the main map, the same driver page is available under **Mosque parking**.
3. Before inviting guests, mark Front full and East available. On the driver phone check that the east gate is selected within 30 seconds. Mark both full and confirm the directions button disappears. Clear both test reports. Run tests away from the prayer period or on a separate Netlify site to keep practice data out of history.
4. Have staff physically verify both West 12 Mile Road entrances, any Friday traffic restrictions, and the front and east section boundaries. Check where Apple Maps and Google Maps actually end each drive. Use a passenger or check while stationary. Resolve discrepancies before inviting drivers.
5. Print the QR sign from the **deployed** staff page. Scan it on a second phone to confirm it opens the intended public driver URL. It uses the current origin, so never print it from localhost or a temporary deployment.
6. Test saving a pin by hand with GPS off. Repeat with GPS on and check **My car** after reopening the link in the same browser. Check data use, notice and consent with the mosque before soliciting reports.

## During arrivals

- Have a volunteer check both lots before the first arrivals. Tap **Available**, **Filling up** or **Full** for each section. Renew at least every 10 minutes during the rush or immediately after a change. Use **Clear** if uncertain.
- Reports last 15 minutes. If updates stop, current occupancy returns to unknown. If both sections are full, direct drivers to an approved overflow area in person. No overflow location has been assumed.
- The diagram uses existing map anchors, an approximate building and schematic rows. Directions go to a driveway. Individual bays, accessibility, driving restrictions and walking paths have not been verified. Follow posted signs and staff instructions.
- Record how often an independent staff check agrees with the displayed section status, how many times drivers arrive at a reported available section and find it full, and how often the status is unknown. Record total observations as well as failures. Avoid identifying information, plates and device traces. A handful of check-ins cannot establish a site-wide accuracy rate.

## Car pins and optional reports

**My car** stores one private pin and optional note in this browser. Saving replaces the previous pin only after an explicit save action. If the driver already saved a car, auto-save is unavailable. Clearing site data removes the local pin.

Auto-save is experimental. Start it before driving and keep SmartPark in the foreground. It watches for at most 20 minutes. The phone must supply accurate GPS and speed, a drive, a sustained stop in a section, and walking away. Confirm the pin manually. External maps, locking the phone or backgrounding the browser may interrupt location updates. The optional camera guide estimates direction to a pin using the phone's GPS and compass. External maps receive the selected destination when opened.

A separate **Share that I parked here** button sends the lot and a random per-visit receipt without the pin or note. Reports expire after three hours. **I’ve left** reports a departure for five minutes. **Retract check-in** ends a mistaken report without announcing a departure. Forgetting a pin is separate. With few participants, even aggregate activity can reveal attendance. Participation should be voluntary.

History needs staff observations on at least three previous local dates on the same weekday within 15 minutes of the current time. A majority is shown as typical conditions only. Check-in activity is self-reported and can be inaccurate or manipulated. It cannot override a staff full report. Active counts exclude guests who have already checked out.

## Engineering checks

Run `npm ci`, `npm test`, `npm run lint` and `npm run build`. For the optional browser test, make Playwright available to Node, start `npx vite preview --host 127.0.0.1 --port 4178` and run `node test/e2e/mosque.e2e.cjs`. Set `CHROME_BIN` for a system Chromium. The browser test calls the real pilot handler with memory stores and a test staff session. The GPS trace is simulated. It does not verify deployed storage, device hardware or real-world accuracy.

## Camera version

The camera-enabled baseline is preserved on GitHub at `backup/camera-before-pilot`, commit `68ac5d90846fce5f282c5cb1d2efbdff42dac31f`. The pilot is additive. Existing camera workflows, 3D guidance, the detector, practice lots and live readings remain available in the main app. Pilot reports never write to those systems.

The building and gate data come from the repository’s OpenStreetMap-derived site files. © OpenStreetMap contributors, ODbL 1.0, OpenFreeMap and OpenMapTiles. See [OSM attribution](https://www.openstreetmap.org/copyright), `src/lib/world/lotLinks.js` and `src/lib/world/siteBuildings.js`.
