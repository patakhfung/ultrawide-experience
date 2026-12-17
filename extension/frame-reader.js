// Reads small copies of the current video frame. Protected video, such as Netflix, reads as black.
(() => {
  const GLANCE = { width: 32, height: 18 };
  const DETAIL_WIDTH = 480;
  const JPEG_QUALITY = 0.7;
  // Reading a frame straight after drawing it makes the page wait for the graphics chip: 35 ms for a
  // 4K video. Collecting it a little later takes about 2 ms. `willReadFrequently` is slower still.
  const DRAWING_MS = 30;

  const finishDrawing = () => new Promise((resolve) => { setTimeout(resolve, DRAWING_MS); });

  function createCanvas() {
    const canvas = document.createElement('canvas');
    return { canvas, context: canvas.getContext('2d') };
  }

  async function read({ canvas, context }, video, { width, height }) {
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    context.drawImage(video, 0, 0, width, height);
    await finishDrawing();
    const { data } = context.getImageData(0, 0, width, height);
    const luma = new Uint8Array(width * height);
    for (let i = 0; i < luma.length; i += 1) {
      luma[i] = data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114;
    }
    return { luma, width, height };
  }

  function create() {
    const small = createCanvas();
    const large = createCanvas();
    return Object.freeze({
      // A tiny copy, cheap enough to check for scene cuts several times a second.
      glance: async (video) => (await read(small, video, GLANCE)).luma,
      // A copy big enough to find faces in.
      async look(video) {
        const height = Math.round((DETAIL_WIDTH * video.videoHeight) / video.videoWidth);
        const frame = await read(large, video, { width: DETAIL_WIDTH, height });
        const [, image] = large.canvas.toDataURL('image/jpeg', JPEG_QUALITY).split(',');
        return { frame, image };
      },
    });
  }

  globalThis.UltrawideExperienceFrames = Object.freeze({ create });
})();
