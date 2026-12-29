// Plays a song on this computer and checks that the friend dances to it. Usage: node tests/music.mjs <path to the app> [folder for pictures]
// Needs a sound card, or a pretended one as on GitHub.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { sleep, start, until } from './drive.mjs';

const [exe, pictures] = process.argv.slice(2);
const home = mkdtempSync(path.join(os.tmpdir(), 'focusx-music-'));
const PORT = 4796;
const RATE = 44100;

/** A drum on every beat and a held chord, 120 beats a minute. */
function song(file, seconds) {
  const samples = new Int16Array(seconds * RATE);
  for (let i = 0; i < samples.length; i++) {
    const t = i / RATE;
    const at = t % 0.5;
    const chord = [220, 277, 330].reduce((sum, f) => sum + Math.sin(2 * Math.PI * f * t), 0);
    samples[i] = 32767 * (0.55 * Math.sin(2 * Math.PI * 65 * at) * Math.exp(-at * 18) + 0.05 * chord);
  }
  const head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + samples.byteLength, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(RATE, 24); head.writeUInt32LE(RATE * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(samples.byteLength, 40);
  writeFileSync(file, Buffer.concat([head, Buffer.from(samples.buffer)]));
}

const play = (file) => (process.platform === 'win32'
  ? spawn('powershell', ['-NoProfile', '-Command', `(New-Object Media.SoundPlayer '${file}').PlaySync()`], { stdio: 'inherit' })
  : spawn('paplay', [file], { stdio: 'inherit' }));

let app;
let music;
try {
  mkdirSync(path.join(home, 'data'));
  writeFileSync(path.join(home, 'data', 'focusx.json'), JSON.stringify({ rev: 1, subjects: [], blocks: [], settings: { met: true, askedStartup: true } }));
  song(path.join(home, 'song.wav'), 60);
  app = await start(exe, { port: PORT, pictures, camera: false, args: [`--user-data-dir=${path.join(home, 'profile')}`], env: { FOCUSX_PORT: PORT, FOCUSX_DATA: path.join(home, 'data') } });
  const { full, friend } = app;
  const mood = () => friend.run(`document.getElementById('owl').dataset.mood`);
  await until('the page is ready', () => full.run(`typeof focusXListen === 'function' && !!document.querySelector('.hoot')`));
  assert.equal(await full.run('desktop.hear(true)'), true, 'this computer can listen');
  // The computers of GitHub have moving pictures turned off, and then he only puts his headphones on.
  await friend.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await sleep(8000);
  assert.equal(await mood(), 'sleep', 'he does not dance to nothing');
  music = play(path.join(home, 'song.wav'));
  await until('the friend dances', async () => await mood() === 'dance', 30_000);
  // Where in the beat he is, by the clock on the wall. The song has exactly two beats a second, so this must stay the same.
  const step = () => friend.run(`(() => {
    const move = document.getElementById('owl').getAnimations({ subtree: true }).find((a) => a.animationName?.startsWith('dance'));
    return move && { speed: move.playbackRate, at: (((Date.now() - move.currentTime) / 500) % 1 + 1) % 1 };
  })()`);
  const steady = async () => { const now = await step(); return now && Math.abs(now.speed - 1) < 0.05 && now; };
  await until('in time with the song', steady, 10_000);
  await sleep(4000);
  const before = await until('and he stays in time', steady, 5000);
  await full.run('{ const from = Date.now(); while (Date.now() - from < 900); } 0');
  await sleep(9000);
  const after = await until('also after the app was busy', steady, 5000);
  const slip = Math.abs(after.at - before.at);
  assert.ok(Math.min(slip, 1 - slip) < 0.15, `he slipped off the beat: ${before.at.toFixed(2)}, then ${after.at.toFixed(2)}`);
  await friend.picture('4-music');
  music.kill();
  await until('and sleeps when the music is over', async () => await mood() === 'sleep', 15_000);
  await app.quit();
  console.log('All good.');
} catch (err) {
  console.error(err);
  process.exitCode = 1;
  await app?.stop();
} finally {
  music?.kill();
  await sleep(500);
  rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  process.exit();
}
