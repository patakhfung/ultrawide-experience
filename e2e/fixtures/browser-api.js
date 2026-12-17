// Stands in for the parts of the extension API that the extension uses.
(() => {
  const listeners = [];
  let store = {};
  window.savedSettings = () => store;
  window.browser = {
    storage: {
      local: {
        get: async (keys) => Object.fromEntries(
          [keys].flat().filter((key) => key in store).map((key) => [key, store[key]]),
        ),
        set: async (items) => {
          const changes = Object.fromEntries(Object.entries(items).map(
            ([key, newValue]) => [key, { oldValue: store[key], newValue }],
          ));
          store = { ...store, ...items };
          listeners.forEach((listener) => listener(changes, 'local'));
        },
      },
      onChanged: { addListener: (listener) => listeners.push(listener) },
    },
    runtime: {
      // Stands in for background.js and the Mac app. Tests provide window.findSubjects.
      sendMessage: async ({ image }) => (window.findSubjects ? window.findSubjects(image) : { subjects: [] }),
    },
    tabs: { query: async () => [{ url: window.mockTabUrl }] },
  };
})();
