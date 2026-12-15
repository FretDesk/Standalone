'use strict';
const assert = require('node:assert/strict');
const M = require('../src/mapper')(require('../src/catalog.json')),
  N = require('../src/native')(M);
const ids = require('../src/receivers.json');
const detect = require('../src/detect')(M, N, ids);
const device = (kind, name, index = 0, family = null) => ({ kind, name, index, family });
const midi = (name) => device('midi', name);
const rb = device('gip', '1 · Xbox Guitar 0738:4161');
const rows = (ds) =>
  detect(ds)
    .map((m) => m.profile.id)
    .sort();
for (const [id, ports] of Object.entries(ids)) {
  const { kind } = N.defaults(M.byID[id]);
  for (const port of ports) {
    const expected = Object.keys(ids)
      .filter((key) => ids[key].includes(port))
      .sort();
    assert.deepEqual(rows([device(kind, '1 · Receiver ' + port)]), expected);
  }
}
for (const profile of M.profiles.filter((p) => p.usb && N.defaults(p).kind === 'joy')) {
  assert.deepEqual(rows([device('joy', 'USB VID_' + profile.usb.replace(':', '&PID_'))]), [profile.id]);
}
for (const profile of M.profiles.filter((p) => N.defaults(p).kind === 'midi')) {
  for (const alias of profile.aliases.split(';'))
    assert.deepEqual(rows([midi('1 · ' + alias)]), [profile.id], alias);
}
assert.deepEqual(rows([midi('1 · TD-17 MIDI')]), ['midi-roland-td17']);
assert.deepEqual(rows([midi('1 · DTX432K')]), ['midi-yamaha-dtx402']);
assert.deepEqual(rows([midi('Alesis Nitro Max MIDI')]), ['midi-alesis-nitro-max']);
assert.deepEqual(
  rows([
    midi('TD-172'),
    midi('USB MIDI'),
    device('key', '0738:4161'),
    device('joy', 'USB pad'),
    device('gip', 'AAAA:BBBB'),
  ]),
  []
);
assert.equal(detect([rb, { ...rb, index: 2 }]).length, 2);
assert.equal(detect([rb, midi('TD-17')]).length, 2);
const xi = (family) => device('xi', 'XInput 1', 0, family);
assert.deepEqual(rows([xi('guitar')]), ['gh-360', 'gh5-360', 'ghl-360', 'rb-360']);
assert.deepEqual(rows([xi('drums'), device('drumxi', 'Rock Band drums · XInput 1')]), [
  'gh-drums-360',
  'rb-drums-360',
]);
assert.deepEqual(rows([xi('pad'), device('proxi', 'Pro Guitar · XInput 1')]), []);
console.log('Receiver IDs, joystick IDs, MIDI names, XInput families, duplicates and unknown inputs pass.');
