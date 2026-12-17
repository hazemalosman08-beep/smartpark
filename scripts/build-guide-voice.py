"""Optional asset rebuild using FFmpeg with the unmodified CMU Flite SLT voice.
Run python3 scripts/build-guide-voice.py from the repository root.
The browser only receives the rendered audio and its timing index.

Copyright (c) 1999-2001 by:
			Language Technologies Institute
			Carnegie Mellon University
			All Rights Reserved.

License:
	Permission is hereby granted, free of charge, to use and distribute
 this software and its documentation without restriction, including
 without limitation the rights to use, copy, modify, merge, publish,
 distribute, sublicense, and/or sell copies of this work, and to
 permit persons to whom this work is furnished to do so, subject to
 the following conditions:
  1. The code must retain the above copyright notice, this list of
     conditions and the following disclaimer.
  2. Any modifications must be clearly marked as such.
  3. Original authors' names are not deleted.
  4. The authors' names are not used to endorse or promote products
     derived from this software without specific prior written
     permission.

 CARNEGIE MELLON UNIVERSITY AND THE CONTRIBUTORS TO THIS WORK
 DISCLAIM ALL WARRANTIES WITH REGARD TO THIS SOFTWARE, INCLUDING
 ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS, IN NO EVENT
 SHALL CARNEGIE MELLON UNIVERSITY NOR THE CONTRIBUTORS BE LIABLE
 FOR ANY SPECIAL, INDIRECT OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
 WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN
 AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION,
 ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
 THIS SOFTWARE.
"""
import array
import json
import math
import string
import subprocess
import sys
from pathlib import Path

OUT = Path("src/lib/vision")
RATE = 16000
clips = {
    "test": "Voice directions are on.",
    "paused": "Directions paused. Check your location.",
    "empty": "No open space. Directions paused.",
    "preview": "Route preview. Live position unavailable.",
    "arrived": "You have arrived at space",
    "reroute": "New route to space",
    "simulation": "Simulation",
    "space": "Space",
    "ahead": "Park in space",
    "short-left": "Park on the left", "short-right": "Park on the right",
    "park-left": "is on your left",
    "park-right": "is on your right",
    "left": "Turn left", "right": "Turn right",
    "slight-left": "Keep left", "slight-right": "Keep right",
    "uturn-left": "Make a U turn to the left",
    "uturn-right": "Make a U turn to the right",
    "in": "In", "meters": "meters", "hundred": "hundred", "thousand": "thousand",
}
clips.update(zip(string.ascii_uppercase, (
    "ay bee see dee ee eff gee aitch eye jay kay ell em en oh pee cue are ess tee you vee double-you ex why zee"
).split()))
for i in [*range(21), *range(30, 100, 10)]:
    clips[str(i)] = str(i)

pcm, index = bytearray(), {}
for key, text in clips.items():
    samples = array.array("h", subprocess.check_output([
        "ffmpeg", "-loglevel", "error", "-f", "lavfi", "-i",
        f"flite=text='{text}':voice=slt", "-af", "atempo=1.12",
        "-ar", str(RATE), "-ac", "1", "-f", "s16le", "-"
    ]))
    if sys.byteorder != "little":
        samples.byteswap()
    sound = [i for i, x in enumerate(samples) if abs(x) > 100]
    samples = samples[max(0, sound[0]-800):sound[-1]+1000]
    rms = math.sqrt(sum(x*x for x in samples) / len(samples))
    gain = min(28500/max(map(abs, samples)), 4200/rms)
    data = array.array("h", (round(x * gain) for x in samples))
    if sys.byteorder != "little":
        data.byteswap()
    index[key] = [len(pcm)/(2*RATE), (len(data)+1280)/RATE]
    pcm.extend(data.tobytes())
    pcm.extend(bytes(2560))

subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "s16le", "-ar", str(RATE),
                "-ac", "1", "-i", "-", "-c:a", "libmp3lame", "-b:a", "56k",
                str(OUT/"guide-voice.mp3")], input=pcm, check=True)
(OUT/"guide-voice.json").write_text(json.dumps(index, indent=2)+"\n")
