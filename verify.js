'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const M = require('./src/mapper')(require('./src/catalog.json')),
  N = require('./src/native')(M);
const createSoundcheck = require('./src/soundcheck');
const root = process.argv[2];
const steamFiles = new Map();
const read = (file) => fs.readFileSync(file, 'utf8');
// A separate KeyValues reader. Keep repeated "group" and "preset" entries in order.
function parse(text) {
  const tokens = text.match(/"[^"]*"|[{}]/g);
  let i = 0;
  function pairs() {
    const dst = [];
    while (i < tokens.length && tokens[i] !== '}') {
      const key = tokens[i++];
      assert(key.startsWith('"'));
      const val = tokens[i++];
      if (val === '{') {
        dst.push([key.slice(1, -1), pairs()]);
        assert.equal(tokens[i++], '}');
      } else {
        assert(val?.startsWith('"'));
        dst.push([key.slice(1, -1), val.slice(1, -1)]);
      }
    }
    return dst;
  }
  const top = pairs();
  assert.equal(i, tokens.length);
  assert.equal(top[0][0], 'controller_mappings');
  return top[0][1];
}
const all = (t, k) => t.filter((a) => a[0] === k).map((a) => a[1]);
const val = (t, k) => all(t, k)[0];
const lookup = (arr, ...ks) => ks.reduce(val, arr);
const profiles = M.profiles;
assert.equal(profiles.length, 92);
assert.equal(new Set(profiles.map((x) => x.id)).size, 92);
const counts = {
  native: 0,
  steam: 0,
  reference: 0,
  combinations: 0,
  nativeOutputs: 0,
  templateFamilies: 0,
  sourceModes: 0,
  soundcheck: 0,
};
const keys = {
  Digit1: '1',
  Digit2: '2',
  Digit3: '3',
  Digit4: '4',
  Digit5: '5',
  ControlRight: 'rightCtrl',
  ShiftRight: 'rightShift',
  Slash: 'slash',
  PageDown: 'pageDown',
  PageUp: 'pageUp',
  ArrowUp: 'upArrow',
  ArrowDown: 'downArrow',
  ArrowRight: 'rightArrow',
  ArrowLeft: 'leftArrow',
  Escape: 'escape',
  Backspace: 'backspace',
  Backslash: 'backslash',
  Space: 'space',
};
keys.AltLeft = 'alt';
function nativeOutputs(mode, scheme) {
  const b =
    M.bindings[mode === 'guitar' && scheme !== 'default' ? 'Keyboard.2-KeyJam' : 'Keyboard.1-Default'];
  const group = {
    guitar: 'FiveFretGuitar',
    four: 'FourLaneGamepad',
    five: 'FiveLaneGamepad',
    drums: 'FourLaneDrums',
    pro: 'FourLaneDrums',
  }[mode];
  for (const [set, rows] of Object.entries(N.targets(mode, scheme)))
    for (const [key, code] of Object.entries(rows)) {
      const path =
        (set === 'menu' || key === 'Start' ? 'Menu' : group) + '/' + (key === 'Tilt' ? 'Power' : key);
      const name = keys[code] || code.replace(/^Key/, '').toLowerCase();
      assert(b[path]?.includes(name), mode + ' ' + path + ' = ' + code);
      counts.nativeOutputs++;
    }
}
for (const mode in N.modes) nativeOutputs(mode);
nativeOutputs('guitar', 'default');
if (root) {
  for (const device in M.devices) {
    const d = parse(read(path.join(root, 'templates', 'controller_' + device + '_gamepad_joystick.vdf')));
    assert.equal(val(d, 'controller_type'), 'controller_' + device);
    const groups = all(d, 'group'),
      refs = val(val(d, 'preset'), 'group_source_bindings');
    for (const [number, control, type, fields] of M.defs) {
      const g = groups.find((x) => val(x, 'id') === String(number));
      assert(g);
      assert.equal(val(refs, String(number)), control + ' active');
      if (!control.includes('joystick')) assert.equal(val(g, 'mode'), type);
      for (const input of Object.values(fields))
        assert(val(val(g, 'inputs'), input === 'edge' ? 'click' : input));
    }
    counts.templateFamilies++;
    steamFiles.set(device, d);
  }
  const desktop = read(path.join(root, 'desktop_neptune.vdf'));
  assert(desktop.includes('CHANGE_PRESET 1 1 1') && desktop.includes('CHANGE_PRESET 2 1 1'));
}
for (const p of profiles) {
  const n = N.defaults(p);
  N.packet(p, n);
  counts.native++;
  for (const kind in N.kinds)
    for (const mode in N.modesFor(kind)) {
      const other = { id: p.id, mode, kind, layouts: {} };
      assert.equal(N.compatible(kind, mode), mode);
      const m = N.packet(p, other);
      assert(Object.keys(m.game).length > 0, p.id + ' ' + kind + ' ' + mode);
      assert.deepEqual(N.restore({ format: 'FretDesk-Windows-1', state: other }).state, other);
      counts.sourceModes++;
    }
  for (const set of ['game', 'menu']) {
    const watch = createSoundcheck(M.colors);
    const rows = N.get(p, n)[set].filter((r) => r.inputs.length);
    if (!rows.length) continue;
    watch.order(rows);
    let time = 0;
    for (const row of rows) {
      const inputs = new Set([row.inputs[0]]);
      assert.equal(watch.pending, row.key);
      assert.deepEqual(watch.feed(rows, inputs, [], (time += 100)), [row.key]);
      assert.deepEqual(watch.feed(rows, inputs, [], (time += 1)), []);
      assert.equal(watch.hits.get(row.key), 1);
      watch.feed(rows, new Set(), [], (time += 1));
      counts.soundcheck++;
    }
    assert.match(watch.status(), /Check complete/);
    assert.equal(watch.held.size, 0);
    if (n.kind === 'midi') {
      const midi = new Set([rows[0].inputs[0]]);
      watch.reset();
      watch.feed(rows, midi, [], 10);
      watch.feed(rows, midi, [...midi], 30);
      assert.equal(watch.hits.get(rows[0].key), 2);
      assert.match(watch.warning, /repeated/);
    }
    watch.reset();
    assert.equal(watch.hits.size, 0);
  }
  assert.deepEqual(N.restore({ format: 'FretDesk-Windows-1', state: n }).state, n);
  if (n.mode === 'guitar') {
    const alt = { ...n, scheme: 'default' },
      output = N.packet(p, alt);
    assert.deepEqual(
      Object.values(output.game).filter((k) => k.startsWith('Digit')),
      Object.values(N.packet(p, n).game).filter((k) => k.startsWith('Digit'))
    );
    assert.equal(N.restore({ format: 'FretDesk-Windows-1', state: alt }).state.scheme, 'default');
    assert(Object.values(output.menu).includes('Backspace'));
    const m = N.packet(p, n);
    for (const k of [
      'Digit1',
      'Digit2',
      'Digit3',
      'Digit4',
      'Digit5',
      'ShiftRight',
      'ControlRight',
      'Escape',
      'PageDown',
    ])
      assert(Object.values(m.game).includes(k), p.id + ' ' + k);
    if (p.id === 'gh-wii-elecom')
      assert.deepEqual(m.game, {
        J4: 'Digit1',
        J3: 'Digit2',
        J2: 'Digit3',
        J1: 'Digit4',
        J7: 'Digit5',
        HatUp: 'ShiftRight',
        HatDown: 'ControlRight',
        J10: 'Escape',
        J9: 'PageDown',
      });
    if (p.id === 'gh-ps2-twin-usb')
      assert.deepEqual(m.game, {
        J6: 'Digit1',
        J2: 'Digit2',
        J1: 'Digit3',
        J3: 'Digit4',
        J4: 'Digit5',
        HatUp: 'ShiftRight',
        HatDown: 'ControlRight',
        J10: 'Escape',
        J9: 'PageDown',
        'Y+': 'Slash',
        'Y-': 'Slash',
      });
    if (p.id === 'riff-ps') {
      assert.equal(m.game.SoloOrange, 'Digit5');
      assert.equal(m.game.Whammy, 'Slash');
    }
  }
  if (p.ref) {
    assert.throws(() => M.vdf(p, M.defaults(p)));
    counts.reference++;
    continue;
  }
  counts.steam++;
  for (const mode in M.modes)
    for (const out of ['keys', 'pad']) {
      if (mode === 'pro' && out === 'pad') continue;
      const s = { ...M.defaults(p), mode, out },
        map = M.get(p, s);
      const file = M.vdf(p, s);
      assert(!/undefined|NaN|mouse_button|SCREENSHOT|TURBO/.test(file));
      const t = parse(file);
      assert.equal(val(t, 'version'), '3');
      assert.equal(val(t, 'game'), '4452700');
      const groups = all(t, 'group'),
        sets = all(t, 'preset');
      assert.equal(sets.length, map.split ? 2 : 1);
      for (const [i, set] of sets.entries()) {
        const got = [];
        for (const [id, desc] of val(set, 'group_source_bindings')) {
          const g = groups.find((group) => val(group, 'id') === id);
          assert(g);
          assert(desc.endsWith(' active'));
          for (const [, rec] of val(g, 'inputs')) {
            got.push(lookup(rec, 'activators', 'Full_Press', 'bindings', 'binding'));
            const held = lookup(rec, 'activators', 'Long_Press');
            if (held)
              assert.equal(
                lookup(held, 'bindings', 'binding'),
                'controller_action CHANGE_PRESET ' + (2 - i) + ' 1 1'
              );
          }
        }
        const rows = map.split ? (i ? map.game : map.menu) : [...map.menu, ...map.game];
        const expected = new Map(rows.filter((x) => x.input).map((x) => [x.input, x.binding]));
        assert.deepEqual(got.sort(), [...expected.values()].sort());
        for (const r of rows) assert(M.bindings[map.group][r.action].includes(r.target));
      }
      counts.combinations++;
    }
}
assert.equal(counts.steam, 75);
assert.equal(counts.reference, 17);
const p = M.byID['gh-wii-elecom'],
  s = M.defaults(p);
M.edit(p, s, 'game', 'Green', { input: 'B' }, true);
assert.throws(() => M.vdf(p, s));
assert.equal(M.get(p, s).menu[0].input, 'B');
assert.throws(() =>
  M.validateDraft({
    format: 'FretDesk-Steam-1',
    state: { ...s, layouts: { 'guitar-pad': { game: { Green: { input: 'BAD' } } } } },
  })
);
assert.throws(() =>
  N.restore({
    format: 'FretDesk-Windows-1',
    state: { ...N.defaults(p), layouts: { 'joy-guitar': { game: { Green: ['BAD'] } } } },
  })
);
console.log('PASS', counts);
