'use strict';
(() => {
  const M = createMapper(catalog);
  /*SHARED*/
  const store = 'fretDesk.steamInput.v1';
  const drafts = new Map(),
    custom = new Map(),
    held = new Set();
  let p = M.byID['gh-wii-elecom'],
    s = M.defaults(p),
    tab = 'game',
    link = false,
    more = false,
    testSet = 'game',
    warnStorage = false;
  let toastTimer,
    frame = 0,
    listening = false,
    padIndex = null,
    lastPads = '',
    reading = new Set();
  function toast(text) {
    $('toast').textContent = text;
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ($('toast').hidden = true), 3700);
  }
  function asDraft(item, state) {
    return {
      format: 'FretDesk-Steam-1',
      state,
      ...(item.custom ? { custom: { name: item.name, usb: item.usb } } : {}),
    };
  }
  function persist() {
    try {
      const rows = Array.from(drafts.values(), (d) => asDraft(custom.get(d.id) || M.byID[d.id], d));
      localStorage.setItem(store, JSON.stringify({ last: p.id, rows }));
    } catch {
      warnStorage = true;
      toast('Local saving is unavailable. Export your JSON draft before closing.');
    }
  }
  try {
    const saved = JSON.parse(localStorage.getItem(store) || '{}');
    for (const row of saved.rows || []) {
      const o = M.validateDraft(row);
      drafts.set(o.p.id, o.state);
      if (o.p.custom) custom.set(o.p.id, o.p);
    }
    p = custom.get(saved.last) || M.profiles.find((x) => x.id === saved.last) || p;
    s = drafts.get(p.id) || M.defaults(p);
  } catch {
    warnStorage = true;
  }
  function save() {
    drafts.set(p.id, s);
    persist();
  }
  function choose(id) {
    const next = custom.get(id) || M.byID[id];
    if (!next) return;
    stop();
    p = next;
    s = drafts.get(id) || M.defaults(p);
    tab = 'game';
    link = false;
    more = false;
    testSet = 'game';
    held.clear();
    drawer(false);
    list(true);
    render();
    $('editor').scrollTop = 0;
  }
  function reference() {
    const midi = p.ref === 'midi';
    const group = midi
      ? 'MidiDevice.2-Drumkit.SwappedCymbals'
      : p.category === 'Guitars'
        ? 'Keyboard.2-KeyJam'
        : 'Keyboard.1-Default';
    const re = midi
      ? /^FourLaneDrums\//
      : p.category === 'Guitars'
        ? /^(FiveFretGuitar\/|Menu\/Start)/
        : /^(FourLaneGamepad|FiveLaneGamepad|Menu)\/(Lane\d|Power|Start)$/;
    const table = Object.entries(M.bindings[group])
      .filter(([k]) => re.test(k))
      .map(([k, values]) => {
        const code = k
          .replace('FourLaneGamepad/', 'Arcade 4 · ')
          .replace('FiveLaneGamepad/', 'Arcade 5 · ')
          .replace(/^.*\//, '')
          .replace(/([a-z])([A-Z])/g, '$1 $2');
        return (
          '<tr><td>' +
          html(code) +
          '</td><td>' +
          values.map((v) => html(midi ? Number(v.slice(4)) : M.sendName(v, { out: 'keys' }))).join(' / ') +
          '</td></tr>'
        );
      })
      .join('');
    return (
      '<div class="ref"><div class="warning">' +
      M.describe(p) +
      '</div><h3>Original profile</h3><p>' +
      html(p.info) +
      '</p>' +
      '<h3>Stock targets · ' +
      html(group) +
      '</h3><p>Compare your device output with these existing assignments. ' +
      (midi
        ? 'Different factory notes may trigger another action. Steam cannot change the note.'
        : 'If your device also has a gamepad mode, select its separate profile or create a custom controller.') +
      '</p>' +
      '<table><thead><tr><th>Action</th><th>' +
      (midi ? 'MIDI notes' : 'Keys') +
      '</th></tr></thead><tbody>' +
      table +
      '</tbody></table></div>'
    );
  }
  function render() {
    const display = nickname(p);
    const title =
      p.id === 'gh-wii-elecom' || p.id === 'gh5-wii' || (p.usb && p.name.endsWith(p.usb))
        ? display[0]
        : p.name;
    const desc = [
      p.ref ? 'Reference only' : M.family(s.mode) === 'Guitars' ? 'Five-fret guitar' : p.category,
      p.usb,
    ].filter(Boolean);
    $('editor').innerHTML =
      '<div class="title"><div><h1>' +
      html(title) +
      '</h1><div class="sub">' +
      desc.map((v) => '<span>' + html(v) + '</span>').join('') +
      button('check', '<u>' + (p.ref ? 'Why reference only?' : 'Check in Steam') + '</u>') +
      '</div></div>' +
      (p.ref ? '' : button('reset', icon('reset') + 'Reset', '', 'aria-label="Reset"')) +
      '</div>' +
      (p.ref
        ? reference()
        : '<div class="options">' +
          field('Steam device', 'device', M.devices, s.device) +
          field('Output', 'out', { pad: 'Gamepad', keys: 'Keyboard' }, s.out, s.mode === 'pro') +
          field('Mode', 'mode', M.modes, s.mode) +
          '</div><div class="tabbar">' +
          Object.entries({ game: 'Gameplay', menu: 'Menu', test: 'Test layout' })
            .map(([k, v]) => button('tab', v, '', 'data-tab="' + k + '" aria-pressed="' + (tab === k) + '"'))
            .join('') +
          '<label class="link">' +
          icon('link') +
          'Link menu &amp; gameplay<input id="link" type="checkbox" role="switch" ' +
          (link ? 'checked' : '') +
          '></label></div><div id="panel"></div>') +
      '<footer>' +
      icon('info') +
      '<span>' +
      (warnStorage ? 'Use JSON export to save this draft. ' : '') +
      'Offline draft. Steam and game files stay untouched.</span></footer>';
    if (!p.ref) panel();
  }
  function intro(m) {
    let content = '';
    if (m.errors.length)
      content += '<div role="alert" class="warning">' + m.errors.map(html).join('<br>') + '</div>';
    if (m.split)
      content +=
        '<div class="note">Separate action sets. Hold the assigned Start control to switch between Menu and Gameplay. ' +
        button('check', 'Details') +
        '</div>';
    if (s.out === 'keys')
      content +=
        '<div class="note">Controller to keyboard · ' +
        (M.family(s.mode) === 'Guitars' ? 'KeyJam · ' : '') +
        'Use one keyboard player. Verify the output keys on your keyboard layout.</div>';
    if (s.device === 'switch_pro')
      content +=
        '<div class="note">Check the face button positions in Steam. Nintendo button order can change labels.</div>';
    return content;
  }
  function panel() {
    const m = M.get(p, s);
    if (tab === 'test') {
      testView(m);
      return;
    }
    const src = {
      '': 'Unassigned',
      ...Object.fromEntries(Object.keys(M.sources).map((k) => [k, M.sourceName(k, s.device)])),
    };
    let rows = m[tab].filter((r) => more || r.input || !r.optional);
    const hidden = m[tab].some((r) => r.optional && !r.input);
    $('panel').innerHTML =
      intro(m) +
      '<div role="table" aria-label="' +
      (tab === 'game' ? 'Gameplay' : 'Menu') +
      ' bindings"><div class="grid head" role="row">' +
      ['Action', 'Physical control', 'Steam input', 'Sends to game']
        .map((l) => '<div role="columnheader">' + l + '</div>')
        .join('') +
      '</div>' +
      rows
        .map((r) => {
          const id = 'data-key="' + r.key + '"';
          const alternate = r.values.length > 1;
          return (
            '<div role="row" class="grid' +
            (r.conflict ? ' conflict' : '') +
            '">' +
            '<div role="cell" class="act">' +
            (r.color ? '<span class="dot ' + r.color + '"></span>' : '') +
            html(r.title) +
            '</div>' +
            '<div role="cell" class="physical">' +
            (r.input ? button('rename', html(r.physical), '', id + ' title="Label this Steam input"') : '—') +
            '</div>' +
            '<div role="cell"><select aria-label="' +
            html(r.title) +
            ' input" ' +
            id +
            '>' +
            options(src, r.input) +
            '</select></div>' +
            '<div role="cell">' +
            (alternate
              ? button(
                  'target',
                  html(r.output) + icon('down'),
                  'target',
                  id + ' title="Choose an alternate game binding"'
                )
              : '<kbd>' + html(r.output) + '</kbd>') +
            '</div></div>'
          );
        })
        .join('') +
      '</div><div class="more">' +
      (tab === 'menu' ? button('copy', 'Copy menu to gameplay') : '') +
      (p.custom ? button('remove', 'Remove custom controller') : '') +
      (hidden ? button('more', more ? 'Hide unassigned controls' : 'Optional controls') : '') +
      '</div>';
  }
  function guide() {
    modal(
      'Steam Input setup',
      '<p>FretDesk Steam Input 1.0.0 prepares layouts for <b>STAGE TOUR</b> in Steam. It cannot install or activate them. Finish playing before changing any Steam settings.</p>' +
        '<ol><li>Connect one controller. In <b>Steam → Settings → Controller → Test Device Inputs</b>, check that each button, strum or pad produces a distinct input. Record the logical names. If Steam cannot see them, a layout cannot recover them.</li>' +
        '<li>Choose that device type here. Set the output and song mode. Pick the <b>Steam input</b> that each action should use. Click a physical label to rename it. On devices with alternate game bindings, click an output to choose one. Drafts save in this browser when storage is available.</li>' +
        '<li>Use <b>Test layout</b> for chords. Choose <b>Export layout → Setup sheet</b> for the exact assignments. Record the old per-game override and layout. In Steam Library → STAGE TOUR → Properties → Controller, enable Steam Input for this title. Leave desktop and global layouts alone.</li>' +
        '<li>Under <b>Controller Layout → Edit Layout</b>, enter the sheet’s assignments. Use regular presses. Clear leftover commands that would produce extra inputs. Save a personal layout. If the sheet calls for separate sets, add Menu and Gameplay and use a long press of each set’s Start control to switch. No automatic menu detection.</li>' +
        '<li>Launch normally through Steam. Match the selected scheme, join, confirm the instrument and test each lane in solo Practice. Restore your saved layout and previous per-game override to undo.</li></ol>' +
        '<details><summary>Limitations and shortcuts</summary><p>Steam must expose the actual controls. A gamepad output does not force guitar or drum recognition. Try Keyboard output for one player if the right part is unavailable. KeyJam uses the top-row numbers and right-side modifiers. Native keyboard and MIDI inputs cannot be rebound with Steam Input. No instrument drivers, automatic profile switching or background polling are included.</p>' +
        '<p>Use Ctrl+F to search controllers. Link menu &amp; gameplay copies future primary input edits in either direction. It starts off. Menu offers a separate copy preview. Output and mode combinations keep independent edits. Download JSON as a portable backup. Exported VDF files are experimental Steam layout drafts. Steam loading and in-game response are unverified.</p></details>'
    );
  }
  function check() {
    if (p.ref) {
      modal('Source limitation', '<p>' + M.describe(p) + '</p><p>' + html(p.info) + '</p>');
      return;
    }
    const m = M.get(p, s);
    modal(
      'Check in Steam',
      '<h3>' +
        html(p.name) +
        '</h3><p>' +
        M.describe(p) +
        '</p><p>Use Steam → Settings → Controller → Test Device Inputs after your session. Entries such as Button 4 describe the adapter. The Steam input column is the logical position that you must verify. Changing a label here does not configure the adapter.</p>' +
        '<h3>' +
        html(m.group) +
        '</h3><p>' +
        (m.split
          ? 'This draft uses two action sets. Tap Start to join. Hold the assigned Start control to change sets manually. Check switching before playing.'
          : 'Menu and gameplay can share a single Steam layout.') +
        '</p>' +
        '<p>' +
        (s.out === 'keys'
          ? 'Use the keyboard player with the matching scheme. Steam sends keyboard positions, so check right-side modifiers and your keyboard layout.'
          : 'Gamepad output does not guarantee an instrument assignment. If you only get Arcade or Vocals, try Keyboard output and join as one keyboard player.') +
        '</p>' +
        '<h3>Original profile notes</h3><p>' +
        html(p.info) +
        '</p><p>These describe the earlier profile. Only assigned rows are exported. ' +
        'Extra fret rows, tilt, whammy, individual cymbals and velocity depend on the device. Keyboard whammy is digital. A PC gamepad layout can pass LT through for whammy if Steam exposes it.</p>'
    );
  }
  function rowOf(el) {
    return M.get(p, s)[tab].find((r) => r.key === el.dataset.key);
  }
  function rename(r) {
    modal(
      'Physical control',
      '<p>Label the physical control that Steam reports as ' +
        html(M.sourceName(r.input, s.device)) +
        '. This label is shared by both tabs in this mode.</p>' +
        '<label>Label<input id="rename" maxlength="48" value="' +
        html(r.physical) +
        '"></label><div class="actions">' +
        button('cancel', 'Cancel', 'outline') +
        button('saveName', 'Save label', 'primary', 'data-input="' + r.input + '"') +
        '</div>'
    );
    $('rename').select();
  }
  function setTarget(r) {
    modal(
      'Game binding · ' + r.title,
      field(
        'Existing output',
        'newTarget',
        Object.fromEntries(r.values.map((k) => [k, M.sendName(k, s)])),
        r.target
      ) +
        '<p>Choose one of the game’s existing bindings. The Steam input on the left controls which button sends it.</p><div class="actions">' +
        button('cancel', 'Cancel', 'outline') +
        button('applyTarget', 'Use binding', 'primary', 'data-key="' + r.key + '"') +
        '</div>'
    );
  }
  function copyMenu() {
    const pairs = M.changes(p, s);
    if (!pairs.length) {
      toast('Matched primary inputs already agree.');
      return;
    }
    confirmBox(
      'Copy menu to gameplay',
      pairs
        .map(([a, b]) =>
          html(a.title + ' · ' + M.sourceName(a.input, s.device) + ' → ' + M.sourceName(b.input, s.device))
        )
        .join('<br>') + '<br><br>Other actions keep their current inputs.',
      'Copy bindings',
      () => {
        pairs.forEach(([a, b]) => M.edit(p, s, 'game', a.key, { input: b.input }));
        save();
        tab = 'game';
        render();
      }
    );
  }
  function addController() {
    modal(
      'Custom controller',
      '<p>Use a controller Steam recognizes. Map its logical buttons in this editor. The optional USB ID only identifies your draft.</p>' +
        '<label>Controller name<input id="newName" maxlength="72" placeholder="My controller"></label><label>USB ID (optional)<input id="usb" placeholder="1234:ABCD" maxlength="9"></label>' +
        field('Steam device', 'newDevice', M.devices, 'generic') +
        field('Mode', 'newMode', M.modes, 'guitar') +
        '<p id="inputError" role="alert"></p><div class="actions">' +
        button('cancel', 'Cancel', 'outline') +
        button('create', 'Create draft', 'primary') +
        '</div>'
    );
    $('newName').focus();
  }
  function create() {
    const id = 'custom-' + Date.now().toString(36),
      mode = $('newMode').value;
    try {
      const o = M.validateDraft({
        format: 'FretDesk-Steam-1',
        state: { id, mode, device: $('newDevice').value, out: mode === 'pro' ? 'keys' : 'pad', layouts: {} },
        custom: { name: $('newName').value.trim(), usb: $('usb').value.trim().toUpperCase() },
      });
      close();
      custom.set(id, o.p);
      drafts.set(id, o.state);
      filterReset();
      choose(id);
      persist();
    } catch {
      $('inputError').textContent =
        'Enter a name and leave USB ID blank or use four hexadecimal digits on each side of the colon.';
    }
  }
  function exportMenu() {
    const m = p.ref ? null : M.get(p, s);
    const item = (action, t, b, disabled = false) =>
      button(
        action,
        icon(action === 'sheet' ? 'file' : 'download') +
          '<span><strong>' +
          t +
          '</strong><small>' +
          b +
          '</small></span>',
        'download',
        disabled ? 'disabled' : ''
      );
    modal(
      'Export layout',
      '<p>' +
        html(p.name) +
        '</p>' +
        (m ? intro(m) : '<p>' + M.describe(p) + '</p>') +
        item(
          'sheet',
          m ? 'Setup sheet · TXT' : 'Reference notes · TXT',
          m ? 'Button-by-button instructions for Steam.' : 'Original device notes only.'
        ) +
        (m
          ? item('json', 'Editable draft · JSON', 'Save your settings for Import in this editor.') +
            item(
              'vdf',
              'Steam layout draft · VDF',
              'Experimental. Loading in Steam has not been tested.',
              !!m.errors.length
            )
          : '') +
        '<p class="muted">Downloads a local file. Nothing is installed or applied.</p>'
    );
  }
  function download(kind) {
    const data =
      kind === 'sheet'
        ? M.notes(p, s)
        : kind === 'vdf'
          ? M.vdf(p, s)
          : JSON.stringify(asDraft(p, s), null, 2);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(
      new Blob([data], { type: kind === 'json' ? 'application/json' : 'text/plain;charset=utf-8' })
    );
    a.download =
      'FretDesk-' +
      p.id +
      (p.ref ? '' : '-' + s.device + '-' + s.mode + '-' + s.out) +
      '.' +
      (kind === 'sheet' ? 'txt' : kind);
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 20000);
    close();
  }
  $('file').onchange = async () => {
    const file = $('file').files[0];
    $('file').value = '';
    if (!file) return;
    try {
      if (file.size > 300000) throw new Error('The draft is too large.');
      const o = M.validateDraft(JSON.parse(await file.text()));
      const apply = () => {
        if (o.p.custom) custom.set(o.p.id, o.p);
        drafts.set(o.p.id, o.state);
        filterReset();
        choose(o.p.id);
        persist();
        toast('Imported ' + o.p.name);
      };
      if (drafts.has(o.p.id))
        confirmBox(
          'Replace saved draft?',
          html(o.p.name) + ' has a local draft. Importing replaces it in this browser.',
          'Replace draft',
          apply
        );
      else apply();
    } catch {
      modal(
        'Import failed',
        '<p>Choose a valid JSON draft from this Steam Input build. No changes were applied.</p>'
      );
    }
  };
  function stop() {
    listening = false;
    cancelAnimationFrame(frame);
    reading.clear();
    held.clear();
    padIndex = null;
    lastPads = '';
  }
  function showHeld() {
    if (tab !== 'test' || !$('result')) return;
    const m = M.get(p, s),
      active = new Set([...held, ...reading]),
      sending = M.simulate(m[testSet], active);
    for (const b of document.querySelectorAll('[data-source]')) {
      const yes = active.has(b.dataset.source);
      b.classList.toggle('active', yes);
      b.setAttribute('aria-pressed', String(yes));
    }
    $('result').textContent = sending.length
      ? 'Preview · ' + sending.map((r) => r.title + ' → ' + r.output).join('  +  ')
      : 'No buttons held';
  }
  function poll() {
    if (!listening || tab !== 'test' || !document.hasFocus() || document.hidden) {
      endPoll();
      return;
    }
    try {
      const pads = [...(navigator.getGamepads?.() || [])].filter(Boolean),
        sig = pads.map((q) => q.index + ' ' + q.id).join('/');
      if (sig !== lastPads) {
        lastPads = sig;
        if (!pads.some((q) => q.index === padIndex)) padIndex = pads[0]?.index;
        $('pad').innerHTML = options(Object.fromEntries(pads.map((q) => [q.index, q.id])), String(padIndex));
        $('pad').hidden = !pads.length;
      }
      const pad = pads.find((q) => q.index === padIndex);
      reading.clear();
      if (!pad) $('padMsg').textContent = 'Press a button on a connected gamepad to identify it.';
      else {
        const pressed = Array.from(pad.buttons, (b, i) => (b.pressed ? i : -1)).filter((i) => i >= 0);
        if (pad.mapping === 'standard') {
          pressed.forEach((i) => {
            const name = Object.keys(M.sources)[i];
            if (name) reading.add(name);
          });
          $('padMsg').textContent = 'Browser gamepad order. Verify these inputs separately in Steam.';
        } else
          $('padMsg').textContent =
            'Raw buttons (one-based) · ' +
            (pressed.map((i) => i + 1).join(', ') || 'None') +
            '. Check Steam’s logical input names.';
      }
      showHeld();
      frame = requestAnimationFrame(poll);
    } catch {
      endPoll();
      toast('Browser gamepad access is unavailable. Use the manual preview.');
    }
  }
  function endPoll() {
    stop();
    if (!$('listen')) return;
    $('listen').textContent = 'Test a gamepad';
    $('padMsg').textContent = 'Controller preview stopped.';
    $('pad').hidden = true;
    showHeld();
  }
  function testView(m) {
    $('panel').innerHTML =
      intro(m) +
      '<p>Click to hold several inputs together. Click again to release. The preview sends no keys.</p>' +
      '<div class="test-actions"><select aria-label="Test action set" id="testSet">' +
      options({ game: 'Gameplay', menu: 'Menu' }, testSet) +
      '</select>' +
      button('release', 'Release all', 'outline') +
      '<button id="listen" class="outline" data-do="listen">Test a gamepad</button><select id="pad" aria-label="Test device" hidden></select></div>' +
      '<p id="padMsg" class="muted">Hardware preview is optional and stops when this window loses focus.</p><div class="test-grid">' +
      m[testSet]
        .filter((r) => r.input)
        .map((r) =>
          button(
            'hold',
            '<strong>' +
              (r.color ? '<span class="dot ' + r.color + '"></span>' : '') +
              html(r.title) +
              '</strong><small>' +
              html(M.sourceName(r.input, s.device)) +
              ' → ' +
              html(r.output) +
              '</small>',
            '',
            'data-source="' + r.input + '"'
          )
        )
        .join('') +
      '</div><div class="note" role="status" id="result"></div>';
    showHeld();
  }
  window.addEventListener('blur', () => {
    if (listening) endPoll();
  });
  $('search').oninput = () => {
    list();
    $('controllers').scrollTop = 0;
  };
  $('category').onchange = () => {
    list();
    $('controllers').scrollTop = 0;
  };
  $('shade').onclick = () => drawer(false);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') drawer(false);
    if (e.ctrlKey && e.key.toLowerCase() === 'f' && !$('popup').open) {
      e.preventDefault();
      if (matchMedia('(max-width:940px)').matches) drawer(true);
      $('search').focus();
      $('search').select();
    }
  });
  document.addEventListener('change', (ev) => {
    const el = ev.target;
    if (el.id === 'link') {
      link = el.checked;
      return;
    }
    if (el.id === 'pad') {
      padIndex = Number(el.value);
      return;
    }
    if (el.id === 'testSet') {
      stop();
      testSet = el.value;
      panel();
      return;
    }
    if (el.dataset.key && el.tagName === 'SELECT') {
      const key = el.dataset.key;
      M.edit(p, s, tab, key, { input: el.value }, link);
      save();
      panel();
      document.querySelector('select[data-key="' + key + '"]')?.focus({ preventScroll: true });
      return;
    }
    if (['mode', 'out', 'device'].includes(el.id)) {
      stop();
      s[el.id] = el.value;
      if (s.mode === 'pro') s.out = 'keys';
      save();
      render();
    }
  });
  document.addEventListener('click', (ev) => {
    const el = ev.target.closest('button');
    if (!el) return;
    if (el.dataset.id) {
      choose(el.dataset.id);
      return;
    }
    const a = el.dataset.do;
    switch (a) {
      case 'list':
        drawer(true);
        break;
      case 'closeList':
        drawer(false);
        break;
      case 'clear':
        filterReset();
        break;
      case 'tab':
        stop();
        tab = el.dataset.tab;
        more = false;
        render();
        break;
      case 'more':
        more = !more;
        panel();
        break;
      case 'rename':
        rename(rowOf(el));
        break;
      case 'saveName': {
        const v = $('rename').value.trim(),
          labels = M.edits(s).labels;
        if (v) labels[el.dataset.input] = v;
        else delete labels[el.dataset.input];
        save();
        close();
        panel();
        break;
      }
      case 'target':
        setTarget(rowOf(el));
        break;
      case 'applyTarget':
        M.edit(p, s, tab, el.dataset.key, { target: $('newTarget').value });
        save();
        close();
        panel();
        break;
      case 'copy':
        copyMenu();
        break;
      case 'custom':
        addController();
        break;
      case 'create':
        create();
        break;
      case 'check':
        check();
        break;
      case 'guide':
        guide();
        break;
      case 'cancel':
        close();
        break;
      case 'export':
        exportMenu();
        break;
      case 'import':
        $('file').click();
        break;
      case 'sheet':
      case 'json':
      case 'vdf':
        download(a);
        break;
      case 'reset':
        confirmBox(
          'Reset this layout?',
          'This restores both tabs for the selected mode and output. Other layouts are kept.',
          'Reset',
          () => {
            stop();
            delete s.layouts[M.slot(s)];
            save();
            render();
            toast('Default inputs restored.');
          }
        );
        break;
      case 'remove':
        confirmBox(
          'Remove custom controller?',
          'This deletes the custom controller and its drafts from this browser.',
          'Remove',
          () => {
            custom.delete(p.id);
            drafts.delete(p.id);
            choose('gh-wii-elecom');
            filterReset();
            persist();
          }
        );
        break;
      case 'hold': {
        const k = el.dataset.source;
        held.has(k) ? held.delete(k) : held.add(k);
        showHeld();
        break;
      }
      case 'release':
        held.clear();
        showHeld();
        break;
      case 'listen':
        if (listening) endPoll();
        else {
          listening = true;
          el.textContent = 'Stop preview';
          poll();
        }
        break;
    }
  });
  list(true);
  render();
})();
