// What your friend hears: the music this computer plays, never the microphone. Every piece of sound is measured by beat.js and forgotten.
// On Linux the desktop app sends the sound here (desktop/ears.js), on Windows the page may ask for it.
import { Beat, RATE } from './beat.js';

const AGAIN = 10_000;            // Windows: after silence, how long until it listens again. Listening all the time would keep the laptop from sleeping
const SILENCE = 2500;
const FORGET = 2;                // seconds of lost sound, after that it is better to start again

export class Ears {
  constructor(desktop, changed) {
    Object.assign(this, { desktop, changed });
    this.source = null;
    this.music = null;           // null, or { every, at, clear }: milliseconds from beat to beat, the clock time of one beat
    this.deaf = false;           // while the alarm rings
    this.on = false;
    this.beat = new Beat();
    this.#forget();
    desktop.onSound((bytes) => {
      if (bytes) this.#take(Float32Array.from(new Int16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength >> 1), (v) => v / 32768)); else this.#forget();
    });
    window.focusXListen = () => this.#windows();
  }

  /** Starts or stops listening. Says if this computer can do it. */
  async hear(on) {
    this.on = on;
    clearTimeout(this.again);
    if (!on) { this.track?.stop(); this.#forget(); }
    return this.desktop.hear(on);
  }

  #forget() {
    this.beat.reset();
    this.heard = 0;
    this.start = Infinity;
    this.#tell(null);
  }

  #tell(music) {
    if (music === this.source) return;
    this.source = music;
    this.music = music && { every: music.every * 1000, at: this.start + music.at * 1000, clear: music.clear };
    this.changed();
  }

  #take(samples) {
    if (this.deaf) { if (this.heard) this.#forget(); return; }
    this.heard += samples.length;
    // Sound never comes early, only late. So the earliest piece says when it all began; the little extra follows a slow clock.
    this.start = Math.min(this.start + samples.length / RATE, Date.now() - (this.heard / RATE) * 1000);
    this.beat.push(samples);
    this.#tell(this.beat.music);
  }

  /** Windows: listens until it is quiet, then tries again later. Asked twice at once, as at the start of the app, it still listens only once. */
  async #windows() {
    if (!this.on || this.listening) return;
    this.listening = true;
    let pause = AGAIN;
    try { pause = await this.#listen(); } finally {
      this.listening = false;
      this.track = null;
      this.#forget();
      clearTimeout(this.again);
      if (this.on) this.again = setTimeout(() => this.desktop.hear(true), pause);
    }
  }

  /** Windows hands out the sound of the computer only together with a picture. It gets the picture of this hidden page, for one moment.
   *  Says how long to wait before it listens again: a while after silence, not long when you changed the speaker or the setting. */
  async #listen() {
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    stream.getVideoTracks().forEach((t) => t.stop());
    const [track] = stream.getAudioTracks();
    this.track = track;
    if (!this.on) track.stop();                  // turned off while Windows was still thinking
    const reader = new MediaStreamTrackProcessor({ track }).readable.getReader();
    const thin = thinner();
    const missing = gaps();
    let loud = Date.now();
    let quiet = false;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return quiet ? AGAIN : 500;
      const samples = new Float32Array(value.numberOfFrames);
      value.copyTo(samples, { planeIndex: 0, format: 'f32-planar' });
      const lost = missing(value.timestamp / 1e6, value.numberOfFrames / value.sampleRate);
      if (lost > FORGET) this.#forget(); else if (lost) this.#take(thin(new Float32Array(Math.round(lost * value.sampleRate)), value.sampleRate));
      const few = thin(samples, value.sampleRate);
      value.close();
      if (few.some((v) => Math.abs(v) > 1e-3)) loud = Date.now();
      if (Date.now() - loud > SILENCE) { quiet = true; track.stop(); }
      if (few.length) this.#take(few);
    }
  }
}

/** When the page is busy, the browser throws pieces of sound away. Says how many seconds are missing before this piece, so that silence can
 *  take their place. Without it every beat after that would come too early. A few milliseconds more or less are normal. */
export function gaps() {
  let due = null;
  return (at, seconds) => {
    const lost = due === null ? 0 : at - due;
    due = (lost > 0 && lost < 0.02 ? due : at) + seconds;
    return lost < 0.02 ? 0 : lost;
  };
}

/** Fewer samples a second: each new one is the average of the old ones it stands for. */
export function thinner() {
  let [sum, count, due] = [0, 0, 0];
  return (samples, rate) => {
    const out = [];
    for (const v of samples) {
      sum += v; count += 1; due += RATE;
      if (due >= rate) { out.push(sum / count); due -= rate; sum = 0; count = 0; }
    }
    return Float32Array.from(out);
  };
}
