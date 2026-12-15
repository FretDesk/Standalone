let previousFocus;
const $ = (id) => document.getElementById(id);
const html = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (a) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[a]
  );
const icons = {
  update: 'M12 16V3m-5 5 5-5 5 5M4 13v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5',
  detect:
    'M8 3H4a1 1 0 0 0-1 1v4M16 3h4a1 1 0 0 1 1 1v4M3 16v4a1 1 0 0 0 1 1h4M21 16v4a1 1 0 0 1-1 1h-4M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
  wave: 'M2 12h3l2-6 4 13 3-15 3 12 2-4h3',
  list: 'M3 5h18M3 12h18M3 19h18',
  close: 'm6 6 12 12M6 18 18 6',
  plus: 'M12 4v16M4 12h16',
  reset: 'M3 4v6h6M3.4 10a8.5 8.5 0 1 1 .9 6',
  down: 'm5 9 7 7 7-7',
  upload: 'M12 16V3m-5 5 5-5 5 5M3 15v6h18v-6',
  download: 'M12 3v13m-5-5 5 5 5-5M3 15v6h18v-6',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
  book: 'M12 6C9 3 5 3 1 5v15c4-2 8-2 11 1 3-3 7-3 11-1V5c-4-2-8-2-11 1v15',
  link: 'M9.5 14.5a4.8 4.8 0 0 0 6.8 0l4-4a4.8 4.8 0 0 0-6.8-6.8l-2.1 2.1M14.5 9.5a4.8 4.8 0 0 0-6.8 0l-4 4a4.8 4.8 0 0 0 6.8 6.8l2.1-2.1',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v6m0-10v.35',
  Guitars:
    'M8.2 13.2c-.9-2.4 1.9-4.1 3.9-2.5l6.7-6.8.2-1 2.5-1.3 1.1 1.1-1.4 2.4-1 .3-6.7 6.8c1.5 2-.3 4.8-2.5 3.9.9 4.7-4.2 7.7-7.6 4.4-3.8-3.7-.4-8.3 4.8-7.3Z',
  Drums: 'M3 9v8a9 3 0 0 0 18 0V9a9 3 0 0 1-18 0Zm0 0a9 3 0 0 1 18 0M4 2l7 7m9-7-5 6m-9 4 3 7 3-7 3 7 3-7',
  Arcade:
    'M7 6h10c3 0 4 4 5 10 .5 3-1.8 5-4 3l-3-3H9l-3 3c-2.2 2-4.5 0-4-3C3 10 4 6 7 6Zm0 3v5m-2.5-2.5h5m6.5 1h.2m2.4-2h.2',
  keys: 'M2 5h20v14H2zM6 9h.4m3.6 0h.4m3.6 0h.4m3.6 0h.4M6 12h.4m3.6 0h.4m3.6 0h.4m3.6 0h.4M8 15h8',
  file: 'M6 2h8l4 4v16H6zm8 0v5h4M9 11h6m-6 4h6',
};
function icon(name) {
  return (
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' +
    (name === 'Guitars' ? 1.45 : 1.8) +
    '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
    (icons[name] || icons.Drums) +
    '"/></svg>'
  );
}
for (const el of document.querySelectorAll('[data-icon]')) el.innerHTML = icon(el.dataset.icon);
function options(values, value) {
  return Object.entries(values)
    .map(
      ([v, l]) =>
        '<option value="' + html(v) + '"' + (v === value ? ' selected' : '') + '>' + html(l) + '</option>'
    )
    .join('');
}
function button(id, text, cls = '', args = '') {
  return '<button class="' + cls + '" data-do="' + id + '" ' + args + '>' + text + '</button>';
}
function field(text, id, vals, value, disabled = false) {
  return (
    '<label>' +
    text +
    '<select id="' +
    id +
    '" ' +
    (disabled ? 'disabled' : '') +
    '>' +
    options(vals, value) +
    '</select></label>'
  );
}
function modal(title, body) {
  const dlg = $('popup');
  if (!dlg.open) previousFocus = document.activeElement;
  dlg.innerHTML =
    '<h2 id="dialogTitle">' +
    html(title) +
    button('cancel', icon('close'), '', 'aria-label="Close"') +
    '</h2>' +
    body;
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
}
function close() {
  if ($('popup').open) $('popup').close();
}
$('popup').addEventListener('close', () => {
  if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
});
function confirmBox(title, text, yes, fn) {
  modal(
    title,
    '<p>' +
      text +
      '</p><div class="actions">' +
      button('cancel', 'Cancel', 'outline') +
      '<button id="proceed" class="primary">' +
      yes +
      '</button></div>'
  );
  $('proceed').onclick = () => {
    close();
    fn();
  };
}
const pinned = [
  'gh-wii-elecom',
  'gh5-wii',
  'gh-ps2-056e2005',
  'gh-ps2-09251802',
  'gh-ps2-08100003',
  'gh-ps2-289b0044',
  'ghl-360',
  'rb-360',
  'riff-xbox',
  'crkd-pc',
  'arcade-xinput-pad',
  'arcade-dualsense',
  'rb-drums-360',
];
const original = [...pinned.map((id) => M.byID[id]), ...M.profiles.filter((pr) => !pinned.includes(pr.id))];
function nickname(x) {
  if (desktopEdition && ['rb4-xbox', 'rb4-ps4'].includes(x.id))
    return ['Rock Band 4 guitar', x.id === 'rb4-xbox' ? 'Xbox One · Strat / Jaguar' : 'PS4 · Strat / Jaguar'];
  if (x.custom) return [x.name, x.usb || x.category];
  const [model, sub] = x.name.split(' • ');
  if (x.id.startsWith('gh-ps2-') && x.usb && x.id !== 'gh-ps2-twin-usb')
    return [model, 'PS2 adapter · ' + x.usb];
  if (['gh-wii-elecom', 'gh5-wii'].includes(x.id)) return [sub, 'Guitar Hero · ' + x.usb];
  if (x.id === 'rb-360') return ['Rock Band Stratocaster', 'Fender & Beatles · Xbox 360'];
  if (x.ref === 'midi')
    return [model.split(' (')[0], desktopEdition ? 'MIDI · Drum kit' : 'MIDI · Reference only'];
  return [
    model,
    (sub || x.category) +
      (x.usb ? ' · ' + x.usb : '') +
      (x.ref && !desktopEdition ? ' · Reference only' : ''),
  ];
}
function list(scroll = false) {
  const term = $('search').value.trim().toLowerCase().split(/\s+/);
  const category = $('category').value;
  const items = [...custom.values(), ...original].filter((x) => {
    if (
      (category === 'custom' && !x.custom) ||
      (category === 'drafts' && !drafts.has(x.id)) ||
      (category === 'reference' && !x.ref)
    )
      return false;
    if (category && !['custom', 'drafts', 'reference'].includes(category) && x.category !== category)
      return false;
    const ids = desktopEdition ? catalog.receivers[x.id] || [] : [];
    const t = [
      x.name,
      x.usb,
      x.usb.replace(':', ''),
      ...ids.flatMap((id) => [id, id.replace(':', '')]),
      x.aliases,
      x.id,
      x.category,
      ...nickname(x),
    ]
      .join(' ')
      .toLowerCase();
    return term.every((q) => t.includes(q));
  });
  if (desktopEdition) items.sort((a, b) => Number(suggestions.has(b.id)) - Number(suggestions.has(a.id)));
  $('count').textContent = items.length;
  $('controllers').innerHTML =
    items
      .map((x) => {
        const [title, subtitle] = nickname(x);
        const selected = x.id === p.id && (!desktopEdition || !landing);
        return (
          '<button class="profile ' +
          (selected ? 'selected ' : '') +
          (desktopEdition && suggestions.has(x.id) ? 'suggested' : '') +
          '" data-id="' +
          html(x.id) +
          '" aria-pressed="' +
          selected +
          '" title="' +
          html(x.name) +
          '">' +
          icon(x.ref === 'keyboard' ? 'keys' : x.category) +
          '<span><strong>' +
          html(title) +
          '</strong><small>' +
          html(subtitle) +
          '</small></span></button>'
        );
      })
      .join('') ||
    '<div class="empty">No matches. ' + button('clear', 'Clear filters', 'textlink') + '</div>';
  if (scroll) $('controllers').querySelector('.selected')?.scrollIntoView({ block: 'nearest' });
}
function drawer(open) {
  document.querySelector('aside').classList.toggle('open', open);
  $('shade').hidden = !open;
  if (open) {
    $('search').focus();
    list(true);
  }
}
function filterReset() {
  $('search').value = '';
  $('category').value = '';
  list(true);
}
