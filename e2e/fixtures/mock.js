// Shared by the mock players: fakes video sizes and full screen, which headless browsers limit.
window.mock = {
  size: { width: 1920, height: 1080 },
  playerClicks: 0,
  paused: false,
  frameColour: '#777',
  start({ player, fullscreenTarget, layout }) {
    let fullscreen = null;
    Object.defineProperty(document, 'fullscreenElement', { get: () => fullscreen });
    document.querySelectorAll('video').forEach((video) => {
      Object.defineProperty(video, 'videoWidth', { get: () => mock.size.width });
      Object.defineProperty(video, 'videoHeight', { get: () => mock.size.height });
      Object.defineProperty(video, 'readyState', { get: () => 4 });
      Object.defineProperty(video, 'paused', { get: () => mock.paused });
    });
    // The videos have no real frames, so drawing one gives a flat colour.
    CanvasRenderingContext2D.prototype.drawImage = function drawFrame(video, x, y, width, height) {
      this.fillStyle = mock.frameColour;
      this.fillRect(x, y, width, height);
    };
    mock.setSize = (width, height) => {
      mock.size = { width, height };
      layout();
      player.querySelector('video').dispatchEvent(new Event('resize'));
    };
    mock.setFullscreen = (on) => {
      fullscreen = on ? fullscreenTarget : null;
      layout();
      document.dispatchEvent(new Event('fullscreenchange'));
    };
    player.addEventListener('click', () => { mock.playerClicks += 1; });
    addEventListener('keydown', (event) => {
      if (event.key === 'f') mock.setFullscreen(!fullscreen);
    });
    layout();
  },
};
