'use strict';

// Publish one roster from the same defaults and detector the desktop app uses.
const fs = require('node:fs');
const notes = require('./catalog-sources.json');
const esc = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const quote = (value) => '"' + String(value).replaceAll('"', '""') + '"';
module.exports = function writeHardware({ M, N, receivers, version, out }) {
  const detect = require('../src/detect')(M, N, receivers);
  const families = ['guitar', 'drums', 'arcade'].flatMap((family) =>
    detect(['xi', 'drumxi'].map((kind) => ({ family, kind, name: 'XInput 1', index: 0 }))).map(
      ({ profile }) => profile.id
    )
  );
  const categories = ['Guitars', 'Drums', 'MIDI drums', 'Arcade'];
  const header = [
    'Profile',
    'Category',
    'Profile ID',
    'USB IDs',
    'MIDI aliases',
    'Input source',
    'Mode',
    'Detection',
    'Mapping references',
  ];
  const records = M.profiles
    .map((p) => {
      const { kind, mode } = N.defaults(p);
      const ports = receivers[p.id] || [];
      const hint = ports.length
        ? ports.some((name) => detect([{ kind, name }]).length > 1)
          ? 'Shared ID. Choose a model.'
          : 'Receiver ID'
        : kind === 'midi'
          ? 'MIDI port name'
          : kind === 'key'
            ? 'Manual. Shared keyboard.'
            : kind === 'joy' && p.usb
              ? 'ID if shown by Windows'
              : families.includes(p.id)
                ? 'XInput type. Choose a model.'
                : 'Manual';
      if (!notes[p.id]) throw new Error('Missing source note for ' + p.id);
      return [
        p.name,
        p.category,
        p.id,
        ports.join(', ') || p.usb,
        p.aliases.replaceAll(';', ', '),
        N.kinds[kind],
        N.modes[mode],
        hint,
        notes[p.id].replace(/^Experimental • /, '').replace(/^./, (letter) => letter.toUpperCase()),
      ];
    })
    .sort((a, b) => categories.indexOf(a[1]) - categories.indexOf(b[1]) || a[0].localeCompare(b[0], 'en'));
  fs.writeFileSync(
    out + '/Hardware.csv',
    '\uFEFF' + [header, ...records].map((row) => row.map(quote).join(',')).join('\r\n') + '\r\n'
  );
  const rows = records
    .map((row) => {
      const [name, category, id, ports, aliases, source, mode, hint, evidence] = row.map(esc);
      const details = ports || aliases;
      return (
        '<tr data-cat="' +
        category +
        '" data-mode="' +
        mode +
        '"><td><b>' +
        name +
        '</b><small>' +
        category +
        ' · ' +
        id +
        '</small></td><td>' +
        source +
        '<small>' +
        mode +
        '</small></td><td>' +
        hint +
        (details ? '<small>' + details + '</small>' : '') +
        '</td><td>' +
        evidence +
        '</td></tr>'
      );
    })
    .join('\n');
  fs.writeFileSync(
    out + '/Hardware.html',
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
      "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'\"><title>FretDesk " +
      version +
      ' · Hardware</title>' +
      '<style>body{margin:0;background:#101317;color:#e3eaf1;font:15px/1.45 "Segoe UI",sans-serif}main{max-width:1440px;margin:auto;padding:3%}h1{margin:.3rem 0;font-size:2.25rem;letter-spacing:-.03em}p{max-width:85ch;color:#c3ced7}strong,output{color:#74eac3}form{display:flex;align-items:center;flex-wrap:wrap;gap:12px;margin:1.6rem 0 1rem}input,select{font:inherit;background:#181d22;border:1px solid #3e4a52;color:inherit;padding:10px;border-radius:5px}input{flex:1;min-width:190px}output{font-weight:600}div{overflow:auto;max-height:66vh}table{border-collapse:collapse;min-width:850px;width:100%}th,td{padding:13px 16px;border-bottom:1px solid #323940;text-align:left;vertical-align:top}th{position:sticky;top:0;background:#20282e}td:first-child{width:28%}td:last-child{width:29%}small{display:block;color:#aab7c4;margin-top:5px}tr:hover{background:#182026}@media print{body,th{background:white;color:black}small,p,output,strong{color:#333}form{display:none}tr{break-inside:avoid}div{overflow:visible;max-height:none}table{min-width:0;font-size:10px}td,th{padding:4px}}</style>' +
      '<main><strong>FretDesk Standalone  /  ' +
      version +
      '</strong><h1>Controller profiles</h1><p>Find your controller by model, adapter, or USB ID. Match <strong>Input source</strong> and <strong>Mode</strong> in FretDesk, then open Soundcheck to check your buttons.</p>' +
      '<p>Compatibility testing covered 52 of the 92 profiles. Automated checks covered all 92 in this build. If your controller uses a different layout, choose <strong>Custom controller</strong> and map it with Guided setup.</p>' +
      '<form onsubmit="return false"><input aria-label="Search" type="search" placeholder="Search a model, adapter, USB ID or note" id="search"><select aria-label="Category" id="category"><option value="">All categories</option>' +
      categories.map((c) => '<option>' + c + '</option>').join('') +
      '</select><select aria-label="Mode" id="mode"><option value="">All modes</option>' +
      Object.values(N.modes)
        .map((mode) => '<option>' + esc(mode) + '</option>')
        .join('') +
      '</select><output id="count">92 profiles</output></form>' +
      '<div><table><thead><tr><th>Controller</th><th>Source and mode</th><th>Detection</th><th>Mapping references</th></tr></thead><tbody>' +
      rows +
      '</tbody></table></div></main>' +
      '<script>const byId=id=>document.getElementById(id);document.querySelector("form").oninput=()=>{let count=0;const query=byId("search").value.toLowerCase().replaceAll(":","").trim().split(/\\s+/);for(const row of document.querySelectorAll("tbody tr")){const words=row.textContent.toLowerCase().replaceAll(":","");row.hidden=(!query.every(term=>words.includes(term))||!!byId("category").value&&byId("category").value!==row.dataset.cat||!!byId("mode").value&&byId("mode").value!==row.dataset.mode);if(!row.hidden)count++}byId("count").textContent=count+" profile"+(count===1?"":"s")};</script></html>'
  );
};
