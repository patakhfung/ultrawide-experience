// The menu that opens from the player button: Original, Fill or Custom, a zoom slider,
// and on YouTube the adaptive viewpoint switch.
(() => {
  const zoom = globalThis.UltrawideExperience;
  const MENU_ID = 'ultrawide-experience-menu';
  const IDLE_MS = 4000;
  const GAP = 12;
  const ROOM_NEEDED = 185; // the menu's full height, plus gaps
  const CHOICES = [['off', 'Original'], ['fill', 'Fill'], ['custom', 'Custom']];
  const POINTER_EVENTS = ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'wheel'];
  // Other keys, such as F for full screen, still reach the player.
  const MENU_KEYS = ['Tab', 'Enter', ' ', 'Home', 'End', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];

  const html = (tag, props = {}, children = []) => {
    const element = Object.assign(document.createElement(tag), props);
    element.append(...children);
    return element;
  };

  // Keeps menu clicks and menu keys from also playing, pausing or seeking the video.
  function shieldPlayer(menu) {
    POINTER_EVENTS.forEach((name) => menu.addEventListener(name, (event) => event.stopPropagation()));
    ['keydown', 'keyup'].forEach((name) => menu.addEventListener(name, (event) => {
      if (MENU_KEYS.includes(event.key)) event.stopPropagation();
    }));
  }

  // Builds the menu's controls. `render` shows a set of settings in them.
  function createPanel({ getSettings, onChange, onAdaptiveChange }) {
    const caption = html('div', { className: 'ultrawide-experience-caption' });
    const modeButtons = CHOICES.map(([choice, label]) => {
      const button = html('button', { type: 'button', textContent: label });
      button.dataset.choice = choice;
      button.addEventListener('click', () => onChange(zoom.chooseMode(getSettings(), choice)));
      return button;
    });
    const slider = html('input', {
      type: 'range', min: String(zoom.MIN_ZOOM), max: String(zoom.MAX_ZOOM), step: '0.01',
    });
    slider.setAttribute('aria-label', 'Custom zoom');
    slider.addEventListener('input', () => onChange({
      ...zoom.chooseMode(getSettings(), 'custom'), customZoom: Number(slider.value),
    }));
    const percentage = html('output');
    const sliderRow = html('div', { className: 'ultrawide-experience-slider' }, [slider, percentage]);

    const adaptive = html('input', { type: 'checkbox' });
    adaptive.addEventListener('change', () => onAdaptiveChange(adaptive.checked));
    const adaptiveRow = html('label', { className: 'ultrawide-experience-adaptive' }, [
      adaptive, html('span', {}, ['Adaptive viewpoint', html('small', { textContent: 'On-device machine learning' })]),
    ]);

    const element = html('div', { id: MENU_ID }, [
      caption, html('div', { className: 'ultrawide-experience-modes' }, modeButtons), sliderRow, adaptiveRow,
    ]);
    element.setAttribute('role', 'dialog');
    element.setAttribute('aria-label', 'Ultrawide Experience');
    shieldPlayer(element);

    function render({ settings, caption: text, canAdapt, isAdaptive }) {
      const current = zoom.choiceOf(settings);
      caption.textContent = text;
      modeButtons.forEach((button) =>
        button.setAttribute('aria-pressed', String(button.dataset.choice === current)));
      slider.value = String(settings.customZoom);
      percentage.textContent = zoom.formatZoom(settings.customZoom);
      sliderRow.hidden = current !== 'custom';
      adaptive.checked = isAdaptive;
      adaptiveRow.hidden = !canAdapt || current === 'off';
    }

    return { element, render };
  }

  function create({ button, overlayHost, ...panelOptions }) {
    const { element, render } = createPanel(panelOptions);
    let idleTimer = 0;
    const isOpen = () => element.isConnected;

    function close() {
      clearTimeout(idleTimer);
      element.remove();
      button.setAttribute('aria-expanded', 'false');
    }

    function keepOpen() {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(close, IDLE_MS);
    }

    function open() {
      const anchor = button.getBoundingClientRect();
      overlayHost().append(element);
      const centred = anchor.left + (anchor.width - element.offsetWidth) / 2;
      const left = Math.min(centred, innerWidth - element.offsetWidth - GAP);
      element.style.left = `${Math.max(GAP, left)}px`;
      // Open upwards if there is room, otherwise downwards.
      const opensUp = anchor.top > ROOM_NEEDED;
      element.style.bottom = opensUp ? `${innerHeight - anchor.top + GAP}px` : 'auto';
      element.style.top = opensUp ? 'auto' : `${anchor.bottom + GAP}px`;
      button.setAttribute('aria-expanded', 'true');
      keepOpen();
    }

    // The first click outside only closes the menu. It should not also pause the video.
    function onClickAnywhere(event) {
      if (!isOpen() || element.contains(event.target) || button.contains(event.target)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      close();
    }

    ['pointermove', 'input', 'click', 'keydown'].forEach((name) => element.addEventListener(name, keepOpen));
    document.addEventListener('click', onClickAnywhere, true);
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && isOpen()) close();
    }, true);
    ['fullscreenchange', 'webkitfullscreenchange'].forEach((name) => document.addEventListener(name, close));

    return Object.freeze({ render, toggle: () => (isOpen() ? close() : open()) });
  }

  globalThis.UltrawideExperienceMenu = Object.freeze({ create });
})();
