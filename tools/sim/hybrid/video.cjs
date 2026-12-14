// Records the simulation video frame by frame (HybridSim.jsx ?video=1).
// Run the dev server first (npx vite --port 5179), then:
//   node tools/sim/hybrid/video.cjs <outdir> "n=250&config=H&apm=3&ptz=6&seed=2&sub=3" 2700
//   ffmpeg -framerate 30 -i <outdir>/f%05d.jpg -c:v libx264 -pix_fmt yuv420p -crf 21 out.mp4
// node video.cjs <outdir> <query> <frames>
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [out, query, frames] = [process.argv[2], process.argv[3], Number(process.argv[4])];
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`${process.env.BASE || "http://localhost:5179"}/hybrid-sim?video=1&${query}`, { waitUntil: 'networkidle' });
  await p.waitForFunction(() => window.__video, null, { timeout: 120000 });
  for (let i = 0; i < frames; i += 1) {
    const data = await p.evaluate(() => { window.__video.next(); return window.__video.frame(); });
    fs.writeFileSync(`${out}/f${String(i).padStart(5, '0')}.jpg`, Buffer.from(data.split(',')[1], 'base64'));
  }
  console.log('frames', frames, 'errors', JSON.stringify(errs.slice(0, 3)));
  await b.close();
})();
