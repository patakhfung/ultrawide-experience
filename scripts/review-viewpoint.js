// Plays a real YouTube video through the extension and the Mac app's subject detector, then scores
// the adaptive viewpoint against a plain middle crop. Use it to judge changes to viewpoint.js.
//   npm run review -- <video id> [start seconds] [duration seconds]
const { execFileSync, spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const { chromium } = require('@playwright/test');
const { injectExtension } = require('../e2e/helpers.js');

const ROOT = path.join(__dirname, '..');
const OUTPUT = path.join(ROOT, 'viewpoint-reviews');
const SAMPLE_MS = 250;
const SHEET_FRAMES = 24;
const MOVING = 0.002; // of the picture, between samples
const JUMP = 0.06;

function startDetector() {
  const binary = path.join(OUTPUT, 'detector');
  execFileSync('swiftc', ['-O',
    path.join(ROOT, 'Ultrawide Experience/Ultrawide Experience Extension/SubjectDetector.swift'),
    path.join(ROOT, 'e2e/live/detector/main.swift'), '-o', binary], { stdio: 'inherit' });
  const detector = spawn(binary, { stdio: ['pipe', 'pipe', 'inherit'] });
  const waiting = [];
  readline.createInterface({ input: detector.stdout })
    .on('line', (line) => waiting.shift()({ subjects: JSON.parse(line) }));
  return {
    find: (image) => new Promise((resolve) => {
      waiting.push(resolve);
      detector.stdin.write(`${image}\n`);
    }),
    stop: () => detector.kill(),
  };
}

async function openVideo(page, id, start) {
  await page.goto(`https://www.youtube.com/watch?v=${id}`);
  await page.getByRole('button', { name: /reject (all|the use)/i }).first().click({ timeout: 6000 }).catch(() => {});
  await page.waitForFunction(() => document.querySelector('#movie_player video')?.videoWidth > 0);
  await page.waitForFunction(() => !document.querySelector('#movie_player').classList.contains('ad-showing'), null, { timeout: 60_000 });
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('f');
  await injectExtension(page);
  await page.evaluate((time) => document.querySelector('#movie_player').seekTo(time, true), start);
  await page.waitForTimeout(3000);
  await page.waitForFunction((time) => {
    const video = document.querySelector('#movie_player video');
    return video.videoWidth > 0 && video.currentTime > time;
  }, start, { timeout: 15_000 }).catch(async () => {
    const reason = await page.locator('.ytp-error').innerText({ timeout: 1000 }).catch(() => '');
    throw new Error(`The video did not play. ${reason}`.trim());
  });
}

const takeSample = (page) => page.evaluate(() => {
  const video = document.querySelector('#movie_player video');
  const box = video.getBoundingClientRect();
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width: 480, height: Math.round((480 * video.videoHeight) / video.videoWidth) });
  canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
  return {
    time: video.currentTime,
    top: -box.top / box.height,
    visible: innerHeight / box.height,
    image: canvas.toDataURL('image/jpeg', 0.7).split(',')[1],
  };
});

function score(samples) {
  const withFace = samples.filter(({ subjects }) => subjects[0]?.kind === 'face');
  const share = (list, check) => (list.length ? `${Math.round((list.filter(check).length / list.length) * 100)}%` : 'n/a');
  const mainFace = ({ subjects }) => subjects.reduce((a, b) => (b.width * b.height > a.width * a.height ? b : a));
  const inView = (sample, top) => {
    const face = mainFace(sample);
    return face.y >= top && face.y + face.height <= top + sample.visible;
  };
  const steps = samples.slice(1).map((sample, i) => Math.abs(sample.top - samples[i].top));
  return {
    samples: samples.length,
    'samples with a face': withFace.length,
    'main face in view, adaptive': share(withFace, (sample) => inView(sample, sample.top)),
    'main face in view, middle crop': share(withFace, (sample) => inView(sample, (1 - sample.visible) / 2)),
    'time spent moving': share(steps, (step) => step > MOVING),
    'sudden jumps (should be 0)': steps.filter((step) => step > JUMP).length,
  };
}

// Draws frames with the adaptive crop in white, the middle crop dashed, and the subjects in green.
async function saveSheet(page, samples, file) {
  const every = Math.max(1, Math.floor(samples.length / SHEET_FRAMES));
  await page.setViewportSize({ width: 1640, height: 1500 });
  await page.goto('about:blank');
  await page.evaluate((shots) => {
    document.body.style.cssText = 'margin:0;display:flex;flex-wrap:wrap;background:#111;color:#fff;font:13px sans-serif';
    const frame = (parent, css) => {
      const box = document.createElement('div');
      box.style.cssText = `position:absolute;box-sizing:border-box;${css}`;
      parent.append(box);
    };
    const percent = (value) => `${value * 100}%`;
    shots.forEach(({ time, image, top, visible, subjects }) => {
      const shot = document.createElement('div');
      shot.style.cssText = 'position:relative;width:400px;margin:5px';
      const picture = new Image(400);
      picture.src = `data:image/jpeg;base64,${image}`;
      picture.style.display = 'block';
      shot.append(picture);
      frame(shot, `left:0;width:100%;top:${percent((1 - visible) / 2)};height:${percent(visible)};border:1px dashed #aaa`);
      frame(shot, `left:0;width:100%;top:${percent(top)};height:${percent(visible)};border:3px solid #fff`);
      subjects.forEach(({ x, y, width, height }) =>
        frame(shot, `left:${percent(x)};top:${percent(y)};width:${percent(width)};height:${percent(height)};border:2px solid #0f0`));
      const label = document.createElement('div');
      label.style.cssText = 'position:absolute;left:6px;bottom:6px;background:#000a;padding:2px 5px';
      label.textContent = `${time.toFixed(1)} s`;
      shot.append(label);
      document.body.append(shot);
    });
  }, samples.filter((_, i) => i % every === 0).slice(0, SHEET_FRAMES));
  await page.screenshot({ path: file });
}

async function main() {
  const [id, start = '0', duration = '30'] = process.argv.slice(2);
  if (!/^[\w-]{11}$/.test(id ?? '')) throw new Error('Usage: npm run review -- <video id> [start seconds] [duration seconds]');
  fs.mkdirSync(OUTPUT, { recursive: true });
  const detector = startDetector();
  const browser = await chromium.launch({
    channel: 'chrome', args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 800 }, bypassCSP: true });
    page.on('console', (message) => {
      if (message.text().includes('Ultrawide Experience')) console.log(message.text());
    });
    await page.exposeFunction('findSubjects', detector.find);
    await openVideo(page, id, Number(start));
    const samples = [];
    const end = Date.now() + Number(duration) * 1000;
    while (Date.now() < end) {
      const sample = await takeSample(page);
      samples.push({ ...sample, ...(await detector.find(sample.image)) });
      await page.waitForTimeout(SAMPLE_MS);
    }
    console.table(score(samples));
    const sheet = path.join(OUTPUT, `${id}-${start}.png`);
    await saveSheet(page, samples, sheet);
    console.log(`Frames: ${path.relative(ROOT, sheet)}`);
  } finally {
    detector.stop();
    await browser.close();
  }
}

main().then(() => process.exit(0), (error) => {
  console.error(error.message);
  process.exit(1);
});
