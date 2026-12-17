// Passes video frames from the page to the Mac app's subject detector, and the answer back.
// Safari only lets background scripts talk to the app.
const APP_ID = 'com.kahangfung.ultrawide-fill'; // Safari ignores this and always uses its own app

browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== 'find-subjects' || typeof message.image !== 'string') return false;
  browser.runtime.sendNativeMessage(APP_ID, { image: message.image })
    .then(sendResponse)
    .catch((error) => sendResponse({ error: String(error) }));
  return true; // the answer comes later
});
