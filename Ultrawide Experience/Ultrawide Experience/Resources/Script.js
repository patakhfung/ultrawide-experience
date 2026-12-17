// Called by ViewController.swift once Safari reports whether the extension is on.
// eslint-disable-next-line no-unused-vars
function show(enabled) {
  document.body.classList.toggle('state-on', enabled);
  document.body.classList.toggle('state-off', !enabled);
}

document.querySelector('button.open-settings').addEventListener('click', () => {
  window.webkit.messageHandlers.controller.postMessage('open-settings');
});
