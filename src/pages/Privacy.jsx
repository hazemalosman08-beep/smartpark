import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

// What SmartPark keeps, where, and for how long. Written from what the code
// does (netlify/functions/*.mjs, src/lib/*.js); keep it in step when that changes.
// DRAFT: not yet reviewed by a lawyer.
const SECTIONS = [
  ["Your account", [
    "Your username, name, country, state and whether you have a parking permit are saved on this device only. There is no password and nothing is sent to us.",
  ]],
  ["Your location", [
    "Used on your phone to show places and lots near you, the lot you are in, and the way to your space. It is not sent to SmartPark's server.",
    "To find places near you, a rounded point (about 1–10 m) is sent to Photon (photon.komoot.io), a map search run on OpenStreetMap data. Map data for the area on screen comes from OpenStreetMap (api.openstreetmap.org and Overpass servers).",
    "You can say no to location: search for a place by name instead.",
  ]],
  ["Mosque parking pilot", [
    "Viewing reports and saving a pin require no sign-in. Pins, notes and GPS readings stay on this device until you remove or replace them. Optional auto-save watches for driving, stopping and walking only while the page is open, for up to 20 minutes.",
    "Only if you choose to share, SmartPark receives the section, time and a random visit code. Anyone viewing the pilot can see counts and recent departures. With few participants these could reveal that someone attended. No coordinates or names are included in reports.",
    "Use My car to retract a check-in or report leaving. Forgetting the private pin alone does not end a check-in. Active check-ins expire after 3 hours and departure signals after 5 minutes. Expired records are cleaned up on later reads. The server uses hashes of visit codes and network addresses for updates and abuse limits. The network limit resets every 10 minutes and old counters are cleaned up on later reads.",
    "Staff reports expire after 15 minutes. The last 29 days of staff reports may inform typical conditions for the same day and time. They do not identify individual drivers.",
  ]],
  ["Where you parked on the campus map", [
    "Saved on this device. When you confirm a space, the lot, the space and the time are shared so other drivers see it taken (a \"check-in\").",
    "A check-in carries no name, account or location. Your phone makes a random code; the server keeps only a short scrambled form of it, so one phone holds one space at a time.",
    "A check-in ends when you tap \"I've left\", or by itself after 12 hours.",
    "Each check-in also adds one to its lot's count for that hour, kept 28 days, so staff can see busy times. Only counts are kept, nothing about who.",
    "To stop people faking check-ins, the server counts check-ins per phone and per network address for one hour. The address is kept only in scrambled form and the count is removed after the next hour.",
  ]],
  ["Lot staff", [
    "Staff sign in with an email and password. The email, name and a one-way hash of the password (never the password itself) are kept on SmartPark's server (Netlify) so staff can sign in; the owner can remove an account at any time.",
    "Lot plans (the spaces, entrances and where the lot is on the map) are shared with every driver.",
    "Aerial pictures and camera pictures stay on the device that added them. Only the spaces found in them, and whether each is free or taken, are used.",
    "When a phone is used as a lot camera, its video goes straight to the staff computer (peer to peer). A public connection service (PeerJS) and address helpers (Google and Cloudflare STUN) see the two devices' network addresses to connect them, never the video.",
  ]],
  ["Entrance cameras and tags", [
    "Where a lot counts cars at its entrance, each car crossing in gets a random tag (like T-4KQ7Z) with its colour, size and shape, so the space it parks in can be told apart when it leaves. Number plates are not read.",
    "Tags stay in the memory of the staff device running the camera. When a car leaving is matched to its tag with confidence, the tag is deleted; tags not matched are deleted after 3 hours.",
  ]],
  ["Spaces held while you drive there", [
    "When SmartPark sends you to a space, it tells other SmartPark drivers that space is taken for a few minutes so they are sent elsewhere. This is not a reservation: drivers without SmartPark can still park there.",
    "The hold carries the lot, the space and your phone's random code in scrambled form, and ends by itself after at most 15 minutes or when you leave the guide.",
  ]],
  ["Searching the map", [
    "Your recent searches are saved on this device only, so you can tap one to go back. Clear them any time from the search box (\"Clear search history\").",
    "Place suggestions come from a list built into the app. When you search worldwide, the text you typed is sent to Photon (komoot's OpenStreetMap search service) to find it.",
  ]],
  ["Directions", [
    "Directions open in the maps app you choose (for example Apple Maps, Google Maps or Waze). That app receives the destination; its own privacy policy applies.",
  ]],
  ["Hosting", [
    "The app and its server run on Netlify, which keeps standard request logs (such as network addresses) under its own policy.",
  ]],
  ["Deleting your data", [
    "Sign out on the Account page and clear this site's data in your browser to remove everything on your device. Check-ins end by themselves within 12 hours; hourly counts are deleted after 28 days.",
  ]],
];

export default function Privacy() {
  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-200">
      <div className="mx-auto max-w-2xl px-4 py-6">
        <Link to="/" className="mb-4 inline-flex items-center gap-1.5 text-sm text-brand-300 hover:underline"><ArrowLeft className="h-4 w-4" /> Back</Link>
        <h1 className="text-2xl font-bold text-white">Privacy</h1>
        <p className="mt-1 text-xs text-amber-200/80">Draft, not yet reviewed by a lawyer.</p>
        <p className="mt-3 text-sm text-neutral-400">What SmartPark keeps, where, and for how long.</p>
        {SECTIONS.map(([title, items]) => (
          <section key={title} className="mt-6">
            <h2 className="text-base font-semibold text-white">{title}</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-neutral-300">
              {items.map((t) => <li key={t}>{t}</li>)}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
