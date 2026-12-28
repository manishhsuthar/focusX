// Camera and worker plumbing for the main page.
export class Camera {
  constructor({ onTick, onStatus, hands }) {
    this.hands = hands;            // () => whether to look for hand signs
    this.onTick = onTick;
    this.onStatus = onStatus;
    this.restarts = 0;
    this.state = 'off';            // off | starting | on | failed
    this.video = document.createElement('video');
    Object.assign(this.video, { muted: true, playsInline: true });
    this.worker = new Worker(new URL('./vision-worker.js', import.meta.url), { type: 'module' });
    this.worker.onmessage = (e) => this.#message(e.data);
    this.worker.onerror = (e) => this.#fail(e.message || 'The tracker could not start.');
  }

  /** How often to look at the things in your hands, in ms. 0 is never. */
  watchThings(every) {
    if (every === this.every) return;
    this.every = every;
    this.worker.postMessage({ type: 'things', every });
  }

  #set(state, message = '') {
    this.state = state;
    this.onStatus(state, message);
  }

  #fail(message) {
    this.#release();
    this.#set('failed', message);
    this.waiting?.reject(new Error(message));
    this.waiting = null;
  }

  async #message(m) {
    if (m.type === 'tick') this.onTick(m.now, this.state === 'on' ? m.sample : null);
    else if (m.type === 'ready') {
      if (this.state !== 'starting') return;
      this.#set('on');
      this.waiting?.resolve();
      this.waiting = null;
    } else if (m.type === 'failed') this.#fail(m.message);
    else if (m.type === 'error') console.warn('tracker:', m.message);
    else if (m.type === 'frozen') this.#restart();
    else if (m.type === 'want-frame' && !this.streaming && this.video.readyState >= 2) {
      const bitmap = await createImageBitmap(this.video);
      this.worker.postMessage({ type: 'frame', bitmap }, [bitmap]);
    }
  }

  async start() {
    if (this.state === 'on') return;
    if (this.waiting) return this.waiting.promise;
    this.waiting = Promise.withResolvers();
    const { promise } = this.waiting;
    this.#set('starting');
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 15 } },
      });
    } catch (err) {
      this.#fail({
        NotAllowedError: 'The browser blocked the camera. Click the camera icon in the address bar and allow it.',
        NotFoundError: 'No camera was found.',
        NotReadableError: 'Another app or a focusX browser tab is using the camera. Close it and try again.',
      }[err.name] ?? `The camera did not start (${err.name}).`);
      return promise;
    }
    const checkFrozen = this.restarts < 3;   // if restarting does not help, the scene really is that still
    const [track] = this.stream.getVideoTracks();
    track.onended = () => this.#fail('The camera was disconnected.');
    this.video.srcObject = this.stream;
    this.video.play().catch(() => {});
    this.streaming = 'MediaStreamTrackProcessor' in window && !this.streamFroze;
    if (this.streaming) {
      // A clone, so the preview and the tracker do not depend on each other.
      this.feed = track.clone();
      const { readable } = new MediaStreamTrackProcessor({ track: this.feed, maxBufferSize: 1 });
      this.worker.postMessage({ type: 'start', readable, checkFrozen, hands: this.hands() }, [readable]);
    } else this.worker.postMessage({ type: 'start', checkFrozen, hands: this.hands() });
    return promise;
  }

  /** The picture got stuck. Open the camera again and read it the other way this time. */
  #restart() {
    if (this.state !== 'on') return;
    console.warn('camera picture froze, restarting');
    this.restarts += 1;
    this.streamFroze = !this.streamFroze;
    this.#release();
    this.state = 'off';
    this.start().catch(() => {});
  }

  #release() {
    this.worker.postMessage({ type: 'stop' });
    this.feed?.stop();
    this.stream?.getTracks().forEach((t) => { t.onended = null; t.stop(); });
    this.stream = this.feed = null;
    this.video.srcObject = null;
  }

  stop() {
    this.restarts = 0;
    this.#release();
    this.#set('off');
  }
}
