'use strict';
const fs = require('node:fs'),
  path = require('node:path');
process.chdir(__dirname);
const read = (f) => fs.readFileSync(path.join('src', f), 'utf8');
const cat = JSON.parse(read('catalog.json'));
const version = fs
  .readFileSync('Windows/FretDesk.Standalone.csproj', 'utf8')
  .match(/<Version>([^<]+)<\/Version>/)[1];
const receivers = JSON.parse(read('receivers.json'));
const M = require('./src/mapper.js')(cat),
  N = require('./src/native.js')(M);
function web(native) {
  const ui = 'const desktopEdition=' + native + ';\n' + read('ui.js');
  const data = native ? { ...cat, receivers, version } : cat;
  const js = read(native ? 'windows-ui.js' : 'app.js').replace('/*SHARED*/', () => ui);
  let file = read('template.html')
    .replace(
      '/*MAPPER*/',
      () =>
        read('mapper.js') +
        (native ? '\n' + read('native.js') + '\n' + read('soundcheck.js') + '\n' + read('detect.js') : '')
    )
    .replace('/*CSS*/', () => read('style.css') + (native ? '\n' + read('windows.css') : ''))
    .replace('/*DATA*/', () => JSON.stringify(data).replaceAll('<', '\\u003c'))
    .replace('/*APP*/', () => js);
  if (native)
    file = file
      .replace('FretDesk Steam Input ·', 'FretDesk Standalone ·')
      .replace('class="edition">Steam Input', 'class="edition">Standalone')
      .replace('class="primary"', 'class="export"')
      .replace('<nav>', '<nav><button id="updatesButton" data-do="updates" aria-label="Updates"><i data-icon="update"></i><span>Updates</span></button>')
      .replace(
        '<div class="filters">',
        '<div class="filters"><button class="detect" data-do="detect"><i data-icon="detect"></i>Auto-detect</button>'
      )
      .replace('<dialog id="popup"', '<footer id="dock"></footer><dialog id="popup"')
      .replace('<option value="reference">Reference only</option>', '')
      .replace('<span>Export layout</span><i data-icon="down"></i>', '<span>Export layout</span>');
  return file;
}
const out = 'build';
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync('Windows/Standalone.html', web(true));
fs.writeFileSync(out + '/Steam Input Editor.html', web(false));
let examples = [];
const csv = [
  [
    'Profile',
    'Category',
    'USB ID if listed',
    'Input source',
    'Mode',
    'Set',
    'Action',
    'Assigned input(s)',
    'Stage Tour keyboard target',
    'Profile ID',
  ],
];
for (const p of M.profiles) {
  const state = N.defaults(p);
  const d = N.packet(p, state);
  examples.push({ id: p.id, mode: state.mode, kind: state.kind, ...d });
  const rows = N.get(p, state);
  for (const set of ['game', 'menu'])
    for (const row of rows[set]) {
      csv.push([
        p.name,
        p.category,
        p.usb,
        N.kinds[state.kind],
        N.modes[state.mode],
        set === 'game' ? 'Gameplay' : 'Menu',
        row.title,
        row.inputs.map((name) => N.sources[state.kind][name]).join(' / ') || 'Unassigned',
        N.keyName(row.target),
        p.id,
      ]);
    }
}
fs.writeFileSync(
  out + '/Default bindings.csv',
  '\ufeff' +
    csv.map((row) => row.map((col) => '"' + col.replaceAll('"', '""') + '"').join(',')).join('\r\n') +
    '\r\n'
);
require('./docs/hardware.cjs')({ M, N, receivers, version, out });
fs.writeFileSync('Windows/fixtures.json', JSON.stringify(examples, null, 2));
console.log(
  examples.length + ' standalone presets, ' + examples.filter((e) => e.mode === 'guitar').length + ' guitars.'
);
