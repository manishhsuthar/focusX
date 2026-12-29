import assert from 'node:assert/strict';
import test from 'node:test';
import { playing } from '../desktop/ears.js';

const input = (name, { corked = 'no', mute = 'no' } = {}) => `Sink Input #98
\tDriver: PipeWire
\tCorked: ${corked}
\tMute: ${mute}
\tVolume: front-left: 65536 / 100% / 0.00 dB
\tProperties:
\t\tapplication.name = "${name}"
\t\tapplication.process.id = "6229"
`;

test('knows if another program plays something', () => {
  assert.equal(playing(''), false);
  assert.equal(playing(input('Firefox')), true);
  assert.equal(playing(input('Firefox', { corked: 'yes' })), false);
  assert.equal(playing(input('Firefox', { mute: 'yes' })), false);
  assert.equal(playing(input('focusX')), false, 'not its own alarm');
  assert.equal(playing(`${input('focusX')}\n${input('Spotify')}`), true);
  assert.equal(playing(`${input('Firefox', { corked: 'yes' })}\n${input('focusX')}`), false);
});
