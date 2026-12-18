import test from "node:test";
import assert from "node:assert/strict";
import { nextPrompt, spokenSpace, voiceSample } from "../../src/lib/vision/prompts.js";
import { englishVoices, selectVoice, speak, voiceID, voiceName } from "../../src/lib/vision/turnAudio.js";

const target = { id:"west-261", label:"Z1" };
const parking = { kind:"park", at:15, side:"left", inMeters:4 };
const state = { target, next:parking, unit:1 };

test("spoken bay labels keep row letters, suffixes and leading zeroes", () => {
  assert.equal(spokenSpace("Z1"), "Z, one");
  assert.equal(spokenSpace("Z01"), "Z, zero one");
  assert.equal(spokenSpace("A12"), "A, twelve");
  assert.equal(spokenSpace("AA-21"), "A, A, twenty one");
  assert.equal(spokenSpace("B04C"), "B, zero four, C");
  assert.equal(spokenSpace("A110"), "A, one one zero");
  assert.equal(spokenSpace("North deck"), "North deck");
  assert.equal(voiceSample(target), "Voice directions are on. Your space is Z, one.");
  assert.equal(voiceSample(null), "Voice directions are on.");
});

test("one complete parking instruction, then arrival, with no duplicate label", () => {
  const cue = nextPrompt(state);
  assert.equal(cue.text, "Park on your left. Space Z, one.");
  assert.equal(nextPrompt({...state, next:{...parking, side:"right", inMeters:18}}).text,
    "In 18 meters, park on your right. Space Z, one.");
  assert.equal(nextPrompt({...state, next:{...parking, side:"ahead"}}).text, "Park in space Z, one.");
  assert.equal(nextPrompt({...state, arrived:true},cue).text, "You've arrived at space Z, one.");
  assert.equal(nextPrompt({...state, preview:true}).text, "Route preview for space Z, one. Live location is unavailable.");
  assert.equal(nextPrompt({...state, target:null},cue).key,"empty");
  assert.equal(nextPrompt({...state, paused:true},cue).key,"paused");
});

test("short approaches avoid back-to-back speech, new maneuvers and reroutes take priority", () => {
  for (const [kind, text] of [["left","Turn left"], ["right","Turn right"], ["slight-right","Keep right"],
    ["slight-left","Keep left"], ["uturn","Make a U-turn to the left"]]) {
    const step = d => ({ ...state, simulated:true, next:{kind, text, inMeters:d, at:40} });
    const cue = nextPrompt(step(25));
    assert.equal(nextPrompt(step(24),cue),null);
    const near = nextPrompt(step(5),cue);
    assert.equal(near.text, text+".");
    const short = nextPrompt(step(8));
    assert.equal(nextPrompt(step(5), short), null);
    assert.equal(nextPrompt(step(0), short), null);
    assert.equal(nextPrompt({...step(5), target:{id:"a",label:"A12"}},short).text, text+". New route to space A, twelve.");
    assert.equal(nextPrompt(state,short).text, "Park on your left. Space Z, one.");
  }
});

const make = (name, lang="en-US", localService=true) => ({name, lang, localService, voiceURI:"phone/"+name});
const sam = make("Samantha (Enhanced)"), ava = make("Ava (Premium)");
test("automatic choice favors high quality English on the phone, and respects a manual voice", () => {
  const voices = englishVoices({getVoices:()=>[make("Samantha"), make("Bells"), make("Other","es-MX"),
    make("US Natural","en-US",false), ava, sam, sam]});
  assert.equal(voices.length,4);
  assert.equal(voiceName({...sam, name:"Samantha", voiceURI:"com.apple.voice.enhanced.en-US.Samantha"}), "Samantha (Enhanced)");
  assert.equal(selectVoice(voices, ""),ava);
  assert.equal(selectVoice(voices, "missing"),ava);
  assert.equal(selectVoice(voices, voiceID(sam)),sam);
  assert.equal(selectVoice([], "missing"),null);
});

function fake(rate) {
  const sent = [];
  const speechSynthesis = {speak:u=>sent.push(u), cancel(){}, paused:false};
  const browser = {speechSynthesis, SpeechSynthesisUtterance:class {constructor(text) { this.text=text; }}};
  let failures=0, ends=0;
  const stop = speak({text:nextPrompt(state).text, voice:sam, level:0.75, rate,
    onFailure:()=>failures++, onEnd:()=>ends++}, browser);
  return {sent,stop, counts:()=>[failures,ends]};
}

test("phone receives one sentence, the selected voice and volume, with no late callbacks on mute", () => {
  const {sent,stop,counts} = fake();
  assert.equal(sent.length,1);
  assert.equal(sent[0].text,"Park on your left. Space Z, one.");
  assert.equal(sent[0].voice,sam);
  assert.equal(sent[0].volume,0.75);
  assert.equal(sent[0].rate,0.9);
  assert.equal(sent[0].pitch,1);
  sent[0].onstart();
  const late = sent[0].onerror;
  stop();
  late({error:"interrupted"});
  assert.deepEqual(counts(),[0,0]);
});

test("an unavailable voice retries once with system English, without replay after speech starts", () => {
  const a = fake(0.8);
  a.sent[0].onerror({error:"voice-unavailable"});
  assert.equal(a.sent.length,2);
  assert.equal(a.sent[1].voice,undefined);
  assert.equal(a.sent[0].rate,0.8);
  assert.equal(a.sent[1].rate,0.8);
  assert.equal(a.sent[1].lang,"en-US");
  assert.equal(a.sent[1].text,a.sent[0].text);
  a.sent[1].onend();
  assert.deepEqual(a.counts(),[0,1]);
  const b = fake();
  b.sent[0].onstart();
  b.sent[0].onerror({error:"interrupted"});
  assert.equal(b.sent.length,1);
  assert.deepEqual(b.counts(),[1,0]);
  const c = fake();
  c.sent[0].onerror({error:"not-allowed"});
  assert.equal(c.sent.length,1);
  assert.deepEqual(c.counts(),[1,0]);
});
