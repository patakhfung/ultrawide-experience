// Renders the explainer video.  node demo/render.js <video> <work folder> <output.mp4> [preview times]
// Run demo/track.js first. With preview times (such as 2,8,15) it saves still frames instead.
const { execFileSync, spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('@playwright/test');

const [source, work, output, preview] = process.argv.slice(2);
if (!output) throw new Error('Usage: node demo/render.js <video> <work folder> <output.mp4> [preview times]');
const { fps, start, track } = JSON.parse(fs.readFileSync(path.join(work, 'track.json'), 'utf8'));

function extractFrames() {
  const folder = path.join(work, 'frames');
  if (fs.existsSync(folder)) return;
  fs.mkdirSync(folder);
  execFileSync('ffmpeg', ['-v', 'error', '-ss', String(start), '-t', String(track.length / fps), '-i', source,
    '-an', '-vf', `fps=${fps}`, '-q:v', '2', path.join(folder, '%05d.jpg')]);
}

async function main() {
  extractFrames();
  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (error) => console.error(error.message));
  const files = { '/track.json': path.join(work, 'track.json'), '/scenes.js': path.join(__dirname, 'scenes.js') };
  await page.route('https://demo.test/**', (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/') {
      return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><canvas width="1920" height="1080"></canvas><script src="/scenes.js"></script>' });
    }
    return route.fulfill({ path: files[pathname] ?? path.join(work, 'frames', path.basename(pathname)) });
  });
  await page.goto('https://demo.test/');
  const { seconds } = await page.evaluate(() => window.demo.start());
  const draw = async (time) => Buffer.from(await page.evaluate((value) => window.demo.frame(value), time), 'base64');

  if (preview) {
    for (const time of preview.split(',')) fs.writeFileSync(`${output}-${time}.jpg`, await draw(Number(time)));
  } else {
    const encoder = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(fps), '-i', '-',
      '-c:v', 'libx264', '-crf', '17', '-preset', 'slow', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-movflags', '+faststart', output],
    { stdio: ['pipe', 'inherit', 'inherit'] });
    for (let i = 0; i < Math.round(seconds * fps); i += 1) {
      if (!encoder.stdin.write(await draw(i / fps))) await new Promise((resolve) => { encoder.stdin.once('drain', resolve); });
    }
    encoder.stdin.end();
    const code = await new Promise((resolve) => { encoder.on('close', resolve); });
    if (code !== 0) throw new Error(`ffmpeg stopped with code ${code}`);
    console.log(`${output}: ${seconds} s`);
  }
  await browser.close();
}

main().then(() => process.exit(0), (error) => { console.error(error); process.exit(1); });
