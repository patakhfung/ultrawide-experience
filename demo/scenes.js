// Draws the explainer, one frame at a time, on a 1920 x 1080 canvas. Loaded by render.js.
(() => {
  const W = 1920;
  const H = 1080;
  const ASPECT = 2.4;
  const COLOURS = { back: '#0b0d11', panel: '#161a21', text: '#ffffff', quiet: '#9aa4b2', crop: '#3ea6ff', subject: '#ffd34d', bad: '#ff7a6b' };
  const FONT = '-apple-system, "SF Pro Display", "Helvetica Neue", sans-serif';
  const canvas = document.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const clamp = (value) => Math.min(1, Math.max(0, value));
  const smooth = (value) => { const t = clamp(value); return t * t * (3 - 2 * t); };
  const fade = (t, start, length = 0.5) => smooth((t - start) / length);
  const mix = (a, b, t) => a + (b - a) * t;

  let data;
  const images = new Map();
  const indexAt = (source) => Math.round((source - data.start) * data.fps);

  async function load(index) {
    if (!images.has(index)) {
      const image = new Image();
      image.src = `/frames/${String(index + 1).padStart(5, '0')}.jpg`;
      await image.decode();
      images.set(index, image);
      if (images.size > 8) images.delete(images.keys().next().value);
    }
    return images.get(index);
  }

  function write(string, x, y, { size = 40, weight = 500, colour = COLOURS.text, align = 'left', alpha = 1 } = {}) {
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.fillStyle = colour;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(string, x, y);
    ctx.restore();
  }

  function rounded(x, y, w, h, radius) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
  }

  // Draws the part of the frame between `top` and `top + share` of its height into a box.
  function picture(image, box, top = 0, share = 1, radius = 10) {
    ctx.save();
    rounded(box.x, box.y, box.w, box.h, radius);
    ctx.clip();
    ctx.drawImage(image, 0, image.height * top, image.width, image.height * share, box.x, box.y, box.w, box.h);
    ctx.restore();
  }

  const biggest = (subjects) => subjects.reduce((best, s) =>
    (!best || s.width * s.height > best.width * best.height ? s : best), null);

  // The tracker looks about 2.5 times a second. For display only, slide the box from one real
  // detection to the next, so it does not trail behind a moving subject.
  function subjectAt(index) {
    let last = index;
    while (last > 0 && !data.track[last].look) last -= 1;
    let next = index + 1;
    while (next < data.track.length - 1 && !data.track[next].look) next += 1;
    const [from, to] = [last, next].map((i) => biggest(data.track[i].subjects));
    const isSame = from && to && from.kind === to.kind && Math.hypot(from.x - to.x, from.y - to.y) < 0.25;
    if (!isSame) return from;
    const t = (index - last) / (next - last);
    return { kind: from.kind, ...Object.fromEntries(['x', 'y', 'width', 'height']
      .map((key) => [key, mix(from[key], to[key], t)])) };
  }

  function subjectBox(box, index, alpha) {
    const subject = subjectAt(index);
    if (!subject || subject.kind === 'salient') return;
    const [x, y] = [box.x + subject.x * box.w, box.y + subject.y * box.h];
    ctx.save();
    ctx.globalAlpha *= alpha;
    rounded(box.x, box.y, box.w, box.h, 10);
    ctx.clip();
    ctx.strokeStyle = COLOURS.subject;
    ctx.lineWidth = 4;
    rounded(x, y, subject.width * box.w, subject.height * box.h, 6);
    ctx.stroke();
    const label = subject.kind === 'face' ? 'Face' : 'Person';
    ctx.font = `600 24px ${FONT}`;
    const width = ctx.measureText(label).width + 20;
    const labelY = y > box.y + 38 ? y - 38 : y + 4;
    ctx.fillStyle = COLOURS.subject;
    rounded(x, labelY, width, 34, 6);
    ctx.fill();
    write(label, x + 10, labelY + 25, { size: 24, weight: 600, colour: '#1a1500' });
    ctx.restore();
  }

  function cropWindow(box, index, alpha) {
    const top = data.track[index].y - data.visible / 2;
    ctx.save();
    ctx.globalAlpha *= alpha;
    rounded(box.x, box.y, box.w, box.h, 10);
    ctx.clip();
    ctx.fillStyle = 'rgba(5, 8, 12, 0.62)';
    ctx.fillRect(box.x, box.y, box.w, top * box.h);
    ctx.fillRect(box.x, box.y + (top + data.visible) * box.h, box.w, box.h);
    ctx.strokeStyle = COLOURS.crop;
    ctx.lineWidth = 6;
    ctx.strokeRect(box.x + 3, box.y + top * box.h + 3, box.w - 6, data.visible * box.h - 6);
    ctx.restore();
  }

  const scenes = [
    {
      length: 3.6,
      async draw(t) {
        const image = await load(indexAt(187 + t));
        ctx.save();
        ctx.globalAlpha = 0.38;
        const index = indexAt(187 + t);
        picture(image, { x: 0, y: 140, w: W, h: 800 }, data.track[index].y - data.visible / 2, data.visible, 0);
        ctx.restore();
        write('Ultrawide Experience', W / 2, 530, { size: 108, weight: 700, align: 'center', alpha: fade(t, 0.2) });
        write('How adaptive viewpoint works', W / 2, 612, { size: 46, colour: '#d5dbe4', align: 'center', alpha: fade(t, 0.7) });
      },
    },
    {
      length: 9,
      async draw(t) {
        const image = await load(indexAt(80 + t));
        const screen = { x: 110, y: 230, w: 1700, h: 1700 / ASPECT };
        const zoom = mix(1, 1 / data.visible, smooth((t - 4) / 1.4));
        const w = screen.h * (16 / 9) * zoom;
        ctx.save();
        rounded(screen.x - 12, screen.y - 12, screen.w + 24, screen.h + 24, 18);
        ctx.fillStyle = '#2a303a';
        ctx.fill();
        rounded(screen.x, screen.y, screen.w, screen.h, 8);
        ctx.clip();
        ctx.fillStyle = '#000';
        ctx.fillRect(screen.x, screen.y, screen.w, screen.h);
        const h = screen.h * zoom;
        ctx.drawImage(image, screen.x + (screen.w - w) / 2, screen.y + (screen.h - h) / 2, w, h);
        ctx.restore();
        const second = fade(t, 4.2);
        write('A normal video leaves black bars on an ultrawide screen.', W / 2, 140, { size: 52, weight: 600, align: 'center', alpha: fade(t, 0.2) * (1 - fade(t, 3.8, 0.4)) });
        write('Zoom in to fill it, and you lose a quarter of the picture.', W / 2, 140, { size: 52, weight: 600, align: 'center', alpha: second });
      },
    },
    {
      length: 17.5,
      async draw(t) {
        // A steady passage for the first three steps, then one where the view has to move.
        const source = t < 12 ? 152.5 + t : 116.8 + t;
        const index = indexAt(source);
        const image = await load(index);
        const box = { x: 80, y: 200, w: 1200, h: 675 };
        const step = Math.min(3, Math.floor(t / 4));
        write('The full video, and what the extension sees', 80, 140, { size: 44, weight: 600, alpha: fade(t, 0.1) });
        picture(image, box);
        if (step >= 2) cropWindow(box, index, fade(t, 8.2));
        if (step >= 1) subjectBox(box, index, fade(t, 4.2));
        if (step === 0) {
          // The real copy is 480 pixels wide. Flash each time one is taken.
          const sinceLook = Array.from({ length: 12 }, (_, i) => i).find((i) => data.track[index - i]?.look) ?? 12;
          ctx.save();
          ctx.globalAlpha = fade(t, 0.6) * Math.max(0, 1 - sinceLook / 9);
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 8;
          rounded(box.x + 4, box.y + 4, box.w - 8, box.h - 8, 8);
          ctx.stroke();
          ctx.restore();
        }
        const steps = [
          ['Look', ['Take a small copy of the picture,', 'about twice a second.']],
          ['Find', ['Apple’s Vision framework finds', 'faces and people, on your Mac.']],
          ['Decide', ['Are they in view, with headroom?', 'If so, hold still.']],
          ['Move', ['If not, glide just far enough', 'to bring them back.']],
        ];
        steps.forEach(([name, lines], i) => {
          const y = 200 + i * 173;
          const active = i === step;
          const shown = fade(t, i * 4, 0.4);
          ctx.save();
          ctx.globalAlpha = active ? 1 : mix(0.28, 0.5, shown);
          rounded(1330, y, 510, 156, 16);
          ctx.fillStyle = active ? '#1d2530' : COLOURS.panel;
          ctx.fill();
          write(name, 1362, y + 56, { size: 40, weight: 700, colour: active ? COLOURS.crop : COLOURS.text });
          lines.forEach((line, n) => write(line, 1362, y + 94 + n * 36, { size: 28, colour: '#d5dbe4' }));
          ctx.restore();
        });
        const legend = (x, colour, label, alpha) => {
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = colour;
          ctx.lineWidth = 5;
          rounded(x, 914, 40, 26, 5);
          ctx.stroke();
          write(label, x + 56, 937, { size: 28, colour: COLOURS.quiet });
          ctx.restore();
        };
        legend(84, COLOURS.subject, 'What it found', fade(t, 4.2));
        legend(360, COLOURS.crop, 'What you see on screen', fade(t, 8.2));
      },
    },
    ...[[83.5, 8, 'Same video, two ways to fill the screen'], [185.4, 6.4, 'Same video, two ways to fill the screen']].map(([from, length, title], part) => ({
      length,
      async draw(t) {
        const index = indexAt(from + t);
        const image = await load(index);
        const shown = part === 0 ? fade(t, 0.1) : 1;
        const full = { x: 80, y: 254, w: 1000, h: 562.5 };
        write(title, 80, 130, { size: 48, weight: 600, alpha: shown });
        write('Original', full.x, full.y - 22, { size: 32, weight: 600 });
        picture(image, full);
        cropWindow(full, index, 1);
        subjectBox(full, index, 1);
        const view = { x: 1130, w: 710, h: 710 / ASPECT };
        const middle = { ...view, y: 254 };
        const adaptive = { ...view, y: 254 + view.h + 92 };
        write('Cropped to the middle', view.x, middle.y - 22, { size: 32, weight: 600, colour: COLOURS.bad });
        picture(image, middle, (1 - data.visible) / 2, data.visible);
        write('Adaptive viewpoint', view.x, adaptive.y - 22, { size: 32, weight: 600, colour: COLOURS.crop });
        picture(image, adaptive, data.track[index].y - data.visible / 2, data.visible);
        write('Positions recorded from the extension’s own tracking code.', 80, 960, { size: 28, colour: COLOURS.quiet, alpha: shown });
      },
    })),
    {
      length: 6,
      async draw(t) {
        write('Ultrawide Experience', W / 2, 400, { size: 96, weight: 700, align: 'center', alpha: fade(t, 0.1) });
        write('On-device machine learning. Your video never leaves your Mac.', W / 2, 500, { size: 44, align: 'center', colour: '#d5dbe4', alpha: fade(t, 0.5) });
        write('Adaptive viewpoint works on YouTube, in Safari on the Mac.', W / 2, 566, { size: 36, align: 'center', colour: COLOURS.quiet, alpha: fade(t, 0.9) });
        const credit = fade(t, 1.3);
        write('Footage: “Le châtelet sur le toit – Marion Barbeau” by Jean-Luc Perreard, licensed under CC BY 3.0.', W / 2, 900, { size: 26, align: 'center', colour: COLOURS.quiet, alpha: credit });
        write('Excerpts, cropped, with graphics added and sound removed. No endorsement implied.  creativecommons.org/licenses/by/3.0', W / 2, 940, { size: 26, align: 'center', colour: COLOURS.quiet, alpha: credit });
      },
    },
  ];

  window.demo = {
    async start() {
      data = await (await fetch('/track.json')).json();
      return { fps: data.fps, seconds: scenes.reduce((total, { length }) => total + length, 0) };
    },
    async frame(time) {
      let start = 0;
      const scene = scenes.find(({ length }) => {
        if (time < start + length) return true;
        start += length;
        return false;
      }) ?? scenes.at(-1);
      const t = time - start;
      ctx.globalAlpha = 1;
      ctx.fillStyle = COLOURS.back;
      ctx.fillRect(0, 0, W, H);
      await scene.draw(t);
      // Dip to black between scenes.
      const edge = Math.min(t, scene.length - t) / 0.3;
      if (edge < 1) {
        ctx.fillStyle = `rgba(11, 13, 17, ${1 - smooth(edge)})`;
        ctx.fillRect(0, 0, W, H);
      }
      return canvas.toDataURL('image/jpeg', 0.96).split(',')[1];
    },
  };
})();
