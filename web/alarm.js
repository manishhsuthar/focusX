// Sounds. The alarm repeats until you look back, and gets louder if you do not.
const QUIET_AFTER = 60_000;    // then only one reminder every 15 seconds, for the sake of everyone else at home

export class Alarm {
  constructor(mode) {
    this.mode = mode;            // () => 'loud' | 'soft' | 'off'
    this.on = false;
    this.playing = [];
  }

  unlock() {
    this.audio ??= new AudioContext();
    this.audio.resume();
  }

  #note(freq, at, length, volume, type) {
    const { audio } = this;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.015);
    gain.gain.setValueAtTime(volume, at + length * 0.6);
    gain.gain.exponentialRampToValueAtTime(0.001, at + length);
    osc.connect(gain).connect(audio.destination);
    osc.start(at);
    osc.stop(at + length + 0.02);
    this.playing.push(osc);
    osc.onended = () => { this.playing = this.playing.filter((o) => o !== osc); };
  }

  chime(notes, volume = 0.2) {
    if (this.mode() === 'off') return;
    this.unlock();
    notes.forEach((freq, i) => this.#note(freq, this.audio.currentTime + 0.02 + i * 0.17, 0.45, volume, 'sine'));
  }

  #beep(ageMs) {
    this.unlock();
    const at = this.audio.currentTime + 0.01;
    if (this.mode() === 'soft') {
      this.#note(520, at, 0.35, ageMs < 5000 ? 0.15 : 0.3, 'sine');
      this.#note(660, at + 0.2, 0.35, ageMs < 5000 ? 0.15 : 0.3, 'sine');
      return;
    }
    const volume = ageMs < 3000 ? 0.25 : ageMs < 8000 ? 0.45 : 0.75;
    for (const [i, freq] of [880, 660, 880, 660].entries()) this.#note(freq, at + i * 0.17, 0.16, volume, 'square');
  }

  /** Call often. Beeps while active, falls silent the moment it is not. */
  update(now, active) {
    if (!active) {
      if (this.on) this.playing.forEach((o) => { try { o.stop(); } catch { /* already over */ } });
      this.on = false;
      return;
    }
    if (!this.on) { this.on = true; this.since = now; this.next = now; }
    if (this.mode() === 'off' || now < this.next) return;
    const age = now - this.since;
    this.next = now + (age < QUIET_AFTER ? (this.mode() === 'soft' ? 2000 : 1000) : 15_000);
    this.#beep(age);
  }

  test() {
    this.unlock();
    this.#beep(9000);
  }
}
