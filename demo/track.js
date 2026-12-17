// Runs the extension's own tracking code over a video file, with a simulated clock, and saves where
// it pointed on every frame.  node demo/track.js <video> <start> <seconds> <work folder>
const { execFileSync, spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const vm = require('node:vm');

const FPS = 25;
const FRAME_MS = 1000 / FPS;
const GLANCE = { width: 32, height: 18 };
const LOOK = { width: 480, height: 270 };
const VISIBLE = { x: 1, y: (16 / 9) / 2.4 }; // a 16:9 video filling a 2.4:1 screen
const ROOT = path.join(__dirname, '..');

const [source, start, seconds, work] = process.argv.slice(2);
if (!work) throw new Error('Usage: node demo/track.js <video> <start> <seconds> <work folder>');

function extract() {
  const input = ['-v', 'error', '-y', '-ss', start, '-t', seconds, '-i', source, '-an'];
  const gray = ({ width, height }, file) => execFileSync('ffmpeg', [...input,
    '-vf', `fps=${FPS},scale=${width}:${height}:flags=area,format=gray`, '-f', 'rawvideo', path.join(work, file)]);
  gray(GLANCE, 'glance.raw');
  gray(LOOK, 'look.raw');
  fs.mkdirSync(path.join(work, 'look'), { recursive: true });
  execFileSync('ffmpeg', [...input, '-vf', `fps=${FPS},scale=${LOOK.width}:${LOOK.height}`, '-q:v', '3',
    path.join(work, 'look/%05d.jpg')]);
}

function startDetector() {
  const binary = path.join(work, 'detector');
  execFileSync('swiftc', ['-O',
    path.join(ROOT, 'Ultrawide Experience/Ultrawide Experience Extension/SubjectDetector.swift'),
    path.join(ROOT, 'e2e/live/detector/main.swift'), '-o', binary], { stdio: 'inherit' });
  const detector = spawn(binary, { stdio: ['pipe', 'pipe', 'inherit'] });
  const waiting = [];
  readline.createInterface({ input: detector.stdout }).on('line', (line) => waiting.shift()(JSON.parse(line)));
  return {
    find: (image) => new Promise((resolve) => { waiting.push(resolve); detector.stdin.write(`${image}\n`); }),
    stop: () => detector.kill(),
  };
}

const settle = () => new Promise((resolve) => { setImmediate(resolve); });

async function main() {
  extract();
  const detector = startDetector();
  const glances = fs.readFileSync(path.join(work, 'glance.raw'));
  const looks = fs.readFileSync(path.join(work, 'look.raw'));
  const slice = (data, { width, height }, i) => new Uint8Array(data.subarray(i * width * height, (i + 1) * width * height));
  const frameCount = glances.length / (GLANCE.width * GLANCE.height);

  let frame = 0;
  let looked = null;
  let tick = null;
  let move = { path: [{ x: 0.5, y: 0.5 }], stepMs: 1, startTime: 0 };
  const context = vm.createContext({
    console,
    document: { hidden: false, timeline: { get currentTime() { return frame * FRAME_MS; } } },
    performance: { now: () => frame * FRAME_MS },
    setInterval: (callback) => { tick = callback; return 1; },
    clearInterval: () => { tick = null; },
  });
  context.UltrawideExperienceFrames = { create: () => ({
    glance: async () => slice(glances, GLANCE, frame),
    look: async () => ({
      frame: { luma: slice(looks, LOOK, frame), ...LOOK },
      image: fs.readFileSync(path.join(work, `look/${String(frame + 1).padStart(5, '0')}.jpg`)).toString('base64'),
    }),
  }) };
  for (const file of ['viewpoint.js', 'follower.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'extension', file), 'utf8'), context);
  }
  const follower = context.UltrawideExperienceFollower.create({
    findSubjects: async (image) => {
      const subjects = await detector.find(image);
      looked = { frame, subjects };
      return { subjects };
    },
    onMove: (next) => { move = next; },
  });
  follower.follow({ paused: false, readyState: 4 }, VISIBLE);

  const track = [];
  let nextTick = 0;
  for (; frame < frameCount; frame += 1) {
    const before = looked;
    if (frame * FRAME_MS >= nextTick) {
      nextTick += 120;
      tick?.();
      // Give the detector time to answer before the simulated clock moves on.
      for (let i = 0; i < 400 && looked === before; i += 1) {
        await settle();
        if (i > 3) await new Promise((resolve) => { setTimeout(resolve, 1); });
        if (i > 8 && looked === before && frame - (looked?.frame ?? -99) < 9) break;
      }
      await settle();
    }
    const step = Math.min(move.path.length - 1, Math.round((frame * FRAME_MS - move.startTime) / move.stepMs));
    track.push({ y: move.path[step].y, look: looked?.frame === frame, subjects: looked?.subjects ?? [] });
  }
  detector.stop();
  fs.writeFileSync(path.join(work, 'track.json'), JSON.stringify({ fps: FPS, visible: VISIBLE.y, start: Number(start), track }));
  const steps = track.slice(1).map(({ y }, i) => Math.abs(y - track[i].y));
  console.log({ frames: frameCount, looks: track.filter(({ look }) => look).length,
    jumps: steps.filter((step) => step > 0.02).length,
    moving: `${Math.round((steps.filter((step) => step > 0.0002).length / steps.length) * 100)}%` });
}

main().then(() => process.exit(0), (error) => { console.error(error); process.exit(1); });
