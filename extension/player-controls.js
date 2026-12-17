// The zoom button inside the YouTube and Netflix control bars.
(() => {
  const BUTTON_ID = 'ultrawide-experience-button';
  const NETFLIX_FULLSCREEN = '[data-uia="control-fullscreen-enter"], [data-uia="control-fullscreen-exit"]';
  const SVG_NS = 'http://www.w3.org/2000/svg';

  // YouTube blocks innerHTML, so the icon is built node by node.
  function createIcon() {
    const svg = document.createElementNS(SVG_NS, 'svg');
    const attributes = { viewBox: '0 0 24 24', width: '24', height: '24', fill: 'none', 'aria-hidden': 'true' };
    Object.entries(attributes).forEach(([name, value]) => svg.setAttribute(name, value));
    const shapes = [
      ['M4 6h16a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 20 18H4a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 4 6Z', 'stroke'],
      ['M5 12l4-3v6ZM19 12l-4-3v6Z', 'fill'],
    ];
    svg.append(...shapes.map(([d, paint]) => {
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', d);
      path.setAttribute(paint, 'currentColor');
      if (paint === 'stroke') path.setAttribute('stroke-width', '1.8');
      return path;
    }));
    return svg;
  }

  // Styles can depend on attributes we do not copy, so also match the measured sizes.
  // These measurements ignore hover zoom effects, unlike getBoundingClientRect.
  function matchSize(button, reference) {
    const referenceIcon = reference.querySelector('svg');
    const { padding } = getComputedStyle(reference);
    Object.assign(button.style, {
      boxSizing: 'border-box',
      width: `${reference.offsetWidth}px`,
      height: `${reference.offsetHeight}px`,
      padding,
    });
    if (!referenceIcon) return;
    const { width, height } = getComputedStyle(referenceIcon);
    Object.assign(button.querySelector('svg').style, { width, height });
  }

  const placers = {
    youtube(button) {
      const settingsButton = document.querySelector('#movie_player .ytp-settings-button');
      if (!settingsButton) return;
      button.className = 'ytp-button';
      settingsButton.before(button);
    },
    // Netflix class names change often, so copy the full-screen button and swap in our icon.
    netflix(button) {
      const fullscreenButton = document.querySelector(NETFLIX_FULLSCREEN);
      const wrapper = fullscreenButton?.parentElement;
      if (!wrapper) return;
      button.className = fullscreenButton.className;
      button.replaceChildren(...[...fullscreenButton.childNodes].map((node) => node.cloneNode(true)));
      const theirIcon = button.querySelector('svg');
      const icon = createIcon();
      if (theirIcon) {
        icon.setAttribute('class', theirIcon.getAttribute('class') ?? '');
        theirIcon.replaceWith(icon);
      } else {
        button.replaceChildren(icon);
      }
      button.querySelectorAll('[data-uia]').forEach((node) => node.removeAttribute('data-uia'));
      const ownWrapper = wrapper.cloneNode(false);
      ownWrapper.append(button);
      const spacer = wrapper.previousElementSibling;
      const hasSpacer = spacer && !spacer.hasChildNodes();
      wrapper.before(ownWrapper, ...(hasSpacer ? [spacer.cloneNode(false)] : []));
      matchSize(button, fullscreenButton);
    },
  };

  function createButton() {
    const button = Object.assign(document.createElement('button'), {
      id: BUTTON_ID, type: 'button', title: 'Ultrawide Experience',
    });
    button.setAttribute('aria-label', 'Ultrawide Experience');
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-expanded', 'false');
    button.append(createIcon());
    return button;
  }

  // Both sites rebuild their controls, so put the button back whenever it goes missing.
  function keepPlaced(button, place) {
    let request = 0;
    const schedule = () => {
      if (button.isConnected || request) return;
      request = requestAnimationFrame(() => {
        request = 0;
        if (!button.isConnected) place(button);
      });
    };
    new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
    schedule();
  }

  function create({ site, ...menuOptions }) {
    const button = createButton();
    const menu = globalThis.UltrawideExperienceMenu.create({ button, ...menuOptions });

    button.addEventListener('click', (event) => {
      event.stopPropagation();
      menu.toggle();
    });
    button.addEventListener('dblclick', (event) => event.stopPropagation());
    keepPlaced(button, placers[site]);

    return Object.freeze({
      render(state) {
        button.toggleAttribute('data-on', state.settings.enabled);
        menu.render(state);
      },
    });
  }

  globalThis.UltrawideExperienceControls = Object.freeze({ create });
})();
