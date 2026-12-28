(() => {
  const allowed = new Set();      // videos you said are for this block
  let block = null;               // which block those answers belong to
  let live = { running: false };
  let gate = null;

  const videoId = () => {
    const url = new URL(location.href);
    if (url.pathname === '/watch') return url.searchParams.get('v');
    if (url.pathname.startsWith('/shorts/')) return 'shorts';
    return null;                  // home and search pages are fine: you may be looking for a lecture
  };

  const pause = () => document.querySelectorAll('video').forEach((v) => v.pause());

  function closeGate() {
    if (gate && document.body) document.body.inert = false;
    gate?.remove();
    gate = null;
  }

  function openGate(id) {
    if (gate?.dataset.id === id) return;
    closeGate();
    gate = document.createElement('div');
    gate.dataset.id = id;
    const root = gate.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = `
      .veil { position: fixed; inset: 0; z-index: 2147483647; display: grid; place-items: center;
        background: #1b3029f7; color: #f4f1e1; font: 17px/1.5 system-ui, sans-serif; }
      .box { width: min(460px, 88vw); border: solid #c96f57; border-width: 0 0 0 6px; border-left-style: double; padding: 4px 0 4px 28px; }
      h1 { font-size: 27px; line-height: 1.25; font-weight: 650; margin: 0 0 8px; }
      p { margin: 0 0 22px; color: #aebfb0; }
      button { font: inherit; font-weight: 600; padding: 10px 18px; margin: 0 10px 10px 0; border-radius: 8px; cursor: pointer;
        border: 2px solid #3b5a4d; background: none; color: inherit; }
      button.main { background: #ffce3a; border-color: #ffce3a; color: #17332a; }
      button:focus-visible { outline: 3px solid #fff; outline-offset: 2px; }`;
    const box = document.createElement('div');
    box.className = 'box';
    const h = document.createElement('h1');
    const p = document.createElement('p');
    const back = document.createElement('button');
    back.className = 'main';
    back.textContent = 'Go back to studying';
    back.onclick = () => chrome.runtime.sendMessage({ back: true }).catch(() => {});
    if (id === 'shorts') {
      h.textContent = 'Shorts are closed during a block';
      p.textContent = 'They will still be there after your exam.';
      box.append(h, p, back);
    } else {
      const subject = live.subject || 'your subject';
      h.textContent = `Is this video for ${subject}?`;
      p.textContent = 'If it is, watch it and take notes. The clock is stopped until you choose.';
      const yes = document.createElement('button');
      yes.textContent = `Yes, it is for ${subject}`;
      yes.onclick = () => {
        allowed.add(id);
        closeGate();
        document.querySelector('video')?.play().catch(() => {});
        check();
      };
      box.append(h, p, back, yes);
    }
    const veil = document.createElement('div');
    veil.className = 'veil';
    veil.setAttribute('role', 'dialog');
    veil.append(box);
    root.append(style, veil);
    document.documentElement.append(gate);
    gate.hold = () => {
      pause();
      if (document.body) document.body.inert = true;   // no clicks or keys reach the page behind
      if (document.activeElement !== gate) back.focus();
    };
    gate.hold();
  }

  async function check() {
    const id = videoId();
    const visible = document.visibilityState === 'visible';
    let state = null;
    if (visible) state = !id ? 'none' : allowed.has(id) ? 'study' : 'asking';
    let next;
    try {
      next = await chrome.runtime.sendMessage({ state });
    } catch {
      next = null;                // the extension was reloaded or removed
    }
    live = next ?? { running: false };
    if (live.block !== block) { allowed.clear(); block = live.block; }
    document.documentElement.classList.toggle('focusx-on', !!live.running);
    if (live.running && id && !allowed.has(id)) openGate(id);
    else closeGate();
  }

  setInterval(() => gate?.hold(), 400);    // again and again: YouTube is still loading behind it
  setInterval(check, 2000);
  document.addEventListener('visibilitychange', check);
  document.addEventListener('yt-navigate-finish', check);
  check();
})();
