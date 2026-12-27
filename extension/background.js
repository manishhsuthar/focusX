// Talks only to the focusX server on this computer. Sends "asking", "study" or "none",
// never the video or its title.
const API = 'http://127.0.0.1:4747/api/';

async function showFocusX() {
  const [tab] = await chrome.tabs.query({ url: 'http://127.0.0.1:4747/*' });
  if (!tab) return;
  await chrome.tabs.update(tab.id, { active: true });
  await chrome.windows.update(tab.windowId, { focused: true });
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message.back) { showFocusX(); return; }
  const send = message.state
    ? fetch(`${API}youtube`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-FocusX': '1' },
      body: JSON.stringify({ state: message.state }),
    })
    : fetch(`${API}live`);
  send.then((r) => r.json()).then(reply, () => reply({ running: false }));
  return true;   // the reply comes later
});
