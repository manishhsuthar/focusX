// Lets your friend hear the music this computer plays. Never the microphone, nothing is kept, and it listens only while something plays.
// Linux: pactl says if something plays, parec passes the sound on. Windows can do it inside the page, see web/ears.js.
import { execFile, spawn } from 'node:child_process';

const ENGLISH = { env: { ...process.env, LC_ALL: 'C' } };      // the answers of pactl are translated otherwise
const RATE = 11025;              // the same as in web/beat.js

/** Does another program play something? Reads the answer of "pactl list sink-inputs". */
export const playing = (text) => text.split(/^Sink Input #/m).slice(1).some((one) =>
  /^\s*Corked: no$/m.test(one) && /^\s*Mute: no$/m.test(one) && !/^\s*application\.name = "focusX"$/m.test(one));

const ask = (...args) => new Promise((done) => { execFile('pactl', args, ENGLISH, (err, text) => done(err ? null : text)); });

export function linuxEars(send) {
  let wanted = false;
  let news = null;               // tells when a program starts or stops playing
  let sound = null;
  let speaker = '';
  let soon = null;

  function hush() {
    if (!sound) return;
    sound.kill();
    sound = null;
    send(null);
  }

  function listen() {
    // "monitor" keeps older sound systems from switching Bluetooth headphones to the poor quality of a phone call.
    const mine = spawn('parec', ['--device=@DEFAULT_MONITOR@', '--format=s16le', `--rate=${RATE}`, '--channels=1', '--latency-msec=40',
      '--client-name=focusX', '--stream-name=Dances to your music', '--property=stream.monitor=true'], { stdio: ['ignore', 'pipe', 'ignore'] });
    sound = mine;
    let odd = Buffer.alloc(0);
    mine.stdout.on('data', (bytes) => {
      if (sound !== mine) return;
      const all = Buffer.concat([odd, bytes]);
      const whole = all.length & ~1;
      odd = all.subarray(whole);
      send(new Uint8Array(all.subarray(0, whole)));
    });
    mine.on('error', () => {});
    mine.on('close', () => { if (sound === mine) { hush(); later(3000); } });
  }

  async function check() {
    if (!wanted) return hush();
    const [list, info] = await Promise.all([ask('list', 'sink-inputs'), ask('info')]);
    if (!wanted) return hush();
    const now = info?.match(/^Default Sink: (.*)$/m)?.[1] ?? '';
    if (now !== speaker) hush();                 // you plugged in headphones
    speaker = now;
    if (!list || !playing(list)) hush(); else if (!sound) listen();
  }

  function later(ms = 250) {
    clearTimeout(soon);
    soon = setTimeout(check, ms);
  }

  function watch() {
    if (!wanted || news) return;
    const mine = spawn('pactl', ['subscribe'], { ...ENGLISH, stdio: ['ignore', 'pipe', 'ignore'] });
    news = mine;
    mine.stdout.on('data', (text) => { if (/ on (sink-input|server) /.test(text)) later(); });
    mine.on('error', () => {});
    mine.on('close', () => { if (news === mine) { news = null; hush(); setTimeout(watch, 10_000); } });      // the sound system restarted
    later(0);
  }

  return {
    /** Starts or stops listening. Says if this computer can do it at all. */
    async hear(on) {
      if (await ask('info') === null && !news) return false;
      wanted = on;
      if (on) watch(); else this.stop();
      return true;
    },
    stop() {
      wanted = false;
      clearTimeout(soon);
      const old = news;
      news = null;
      old?.kill();
      hush();
    },
  };
}

/** send(bytes) gets 16 bit samples, null means silence. inPage() lets the page listen by itself. */
export function ears({ send, inPage }) {
  if (process.platform === 'linux') return linuxEars(send);
  return { hear: async (on) => { if (process.platform !== 'win32') return false; if (on) await inPage(); return true; }, stop() {} };
}
