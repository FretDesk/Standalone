'use strict';
(() => {
  const M = createMapper(catalog),
    N = createNative(M);
  /*SHARED*/
  const bridge = window.chrome?.webview;
  const store = 'FretDesk.Standalone.v1',
    drafts = new Map(),
    custom = new Map(),
    selection = {},
    check = createSoundcheck(M.colors);
  const menuName = (key) => ({ game: 'Gameplay', menu: 'Menu', test: 'Soundcheck' })[key];
  let p = M.byID['gh-wii-elecom'],
    s = N.defaults(p),
    tab = 'game',
    link = false,
    devices = [],
    run = '',
    menuMode = false,
    active = false,
    learn = null,
    pressed = new Set(),
    timer,
    learnTimer,
    releaseWait = false,
    warning = '',
    storageOk = true,
    advanced = false;
  const editKeys = new Set();
  let trial = null,
    soundBank = 'game',
    scan = null,
    signal = '',
    startPending = '',
    waitingTest = false;
  let reconnect = null,
    watchTimer;
  const receiverIds = catalog.receivers,
    detect = createDetector(M, N, receiverIds);
  let landing = true,
    returnToProfile = false,
    matches = [],
    suggestions = new Set();
  const hasReceiverIds = () => receiverIds[p.id] && N.defaults(p).kind === s.kind;
  function matchesProfile(d) {
    return d.kind === s.kind && hasReceiverIds() && receiverIds[p.id].some((id) => d.name.endsWith(id));
  }
  // A saved test can follow a unique named port when Windows renumbers it.
  // XInput gives us a slot only. Never hop to another slot or pick between duplicates.
  const deviceLabel = (d) => d.name.replace(/^\d+ · /, '');
  function candidates(previous) {
    const ofKind = devices.filter((d) => d.kind === s.kind);
    if (previous)
      return ofKind.filter((d) => d.kind === previous.kind && deviceLabel(d) === deviceLabel(previous));
    return hasReceiverIds() ? ofKind.filter(matchesProfile) : ofKind;
  }
  function stopWaiting() {
    waitingTest = false;
    reconnect = null;
    clearTimeout(watchTimer);
  }
  function watch() {
    clearTimeout(watchTimer);
    if (!waitingTest) return;
    watchTimer = setTimeout(() => {
      if (!waitingTest || run) return;
      if (scan || startPending || $('popup').open || document.activeElement === $('device')) watch();
      else refresh(false, true);
    }, 2200);
  }
  function autoSelect() {
    if (s.kind === 'key') selection.key = devices.find((d) => d.kind === 'key')?.index;
    const hits = matches.filter((m) => m.profile.id === p.id && m.device.kind === s.kind);
    if (hits.length === 1 && !endpoint()) selection[s.kind] = hits[0].device.index;
    if (!hasReceiverIds()) return;
    const matching = devices.filter(matchesProfile);
    if (!endpoint() || !matchesProfile(endpoint()))
      selection[s.kind] = matching.length === 1 ? matching[0].index : null;
  }
  function refresh(initial = false, background = false, discover = false) {
    if (!bridge || run === 'play' || scan || startPending) return;
    scan = {
      initial,
      background,
      discover,
      profile: p.id,
      kind: s.kind,
      device: endpoint(),
      resume: run === 'test',
    };
    // The host closes the previous reader before enumerating. A scan never starts output.
    run = '';
    signal = '';
    pressed.clear();
    editKeys.clear();
    check.reset();
    warning = '';
    if (!background) render();
    post('list');
  }
  function resetCheck() {
    check.reset();
    trial = null;
    soundBank = 'game';
  }
  function post(op, payload = {}) {
    if (bridge) bridge.postMessage({ op, ...payload });
    else toast('Open FretDesk Standalone.exe for device access.');
  }
  function toast(text) {
    $('toast').textContent = text;
    $('toast').hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => ($('toast').hidden = true), 4000);
  }
  function draft(item, state) {
    return {
      format: 'FretDesk-Windows-1',
      state,
      ...(item.custom ? { custom: { name: item.name, usb: item.usb } } : {}),
    };
  }
  function save() {
    drafts.set(p.id, s);
    try {
      localStorage.setItem(
        store,
        JSON.stringify({
          last: p.id,
          rows: [...drafts.values()].map((v) => draft(custom.get(v.id) || M.byID[v.id], v)),
        })
      );
    } catch {
      storageOk = false;
      toast('Save a JSON copy. Local storage is unavailable.');
    }
  }
  try {
    const v = JSON.parse(localStorage.getItem(store) || '{}');
    for (const r of v.rows || []) {
      const obj = N.restore(r);
      drafts.set(obj.p.id, obj.state);
      if (obj.p.custom) custom.set(obj.p.id, obj.p);
    }
    p = custom.get(v.last) || M.profiles.find((x) => x.id === v.last) || p;
    s = drafts.get(p.id) || N.defaults(p);
  } catch {
    storageOk = false;
  }
  landing = !drafts.size;
  function choose(id) {
    if (run === 'play') {
      toast('Stop output before changing profiles.');
      return;
    }
    const target = custom.get(id) || M.byID[id];
    if (!target) return;
    landing = false;
    returnToProfile = false;
    stop();
    p = target;
    s = drafts.get(p.id) || N.defaults(p);
    tab = 'game';
    link = false;
    advanced = false;
    resetCheck();
    menuMode = false;
    warning = '';
    if (scan) {
      scan.resume = false;
      scan.discover = false;
      scan.initial = false;
    }
    autoSelect();
    drawer(false);
    list(true);
    render();
    $('editor').scrollTop = 0;
  }
  function endpoint() {
    return devices.find((d) => d.kind === s.kind && d.index === selection[s.kind]);
  }
  function deviceOptions() {
    const ds = devices.filter((d) => d.kind === s.kind);
    const idle = scan ? 'Looking for devices…' : ds.length ? 'Choose your device' : 'No device found';
    const fixed = scan || startPending || run === 'play';
    const display = (d) =>
      d.kind === 'gip' && ds.length === 1 ? d.name.replace(/^\d+ · Xbox /, '') : d.name;
    return (
      '<div class="deviceField"><label for="device">Connected device</label><div class="picker">' +
      '<select id="device" ' +
      (fixed || run === 'test' ? 'disabled' : '') +
      ' title="' +
      html(endpoint()?.name || idle) +
      '"><option value="">' +
      idle +
      '</option>' +
      options(
        Object.fromEntries(ds.map((d) => [d.index, display(d)])),
        endpoint() ? String(endpoint().index) : ''
      ) +
      '</select>' +
      button(
        'scan',
        icon('reset') + (scan ? 'Scanning…' : 'Refresh'),
        'outline',
        'title="Refresh connected devices" ' + (fixed ? 'disabled' : '')
      ) +
      '</div></div>'
    );
  }
  function name(x) {
    return N.sources[s.kind][x] || x;
  }
  function status() {
    if (!$('liveStatus')) return;
    $('liveStatus').classList.toggle(
      'good',
      run === 'play' ? active : run === 'test' && ['ready', 'received'].includes(signal)
    );
    $('liveStatus').textContent =
      run === 'play'
        ? (active ? 'Live' : 'Waiting for Stage Tour') + ' · ' + (menuMode ? 'Menu' : 'Gameplay')
        : scan
          ? 'Scanning…'
          : run === 'test'
            ? (signal === 'received'
                ? 'Input detected'
                : signal === 'waiting'
                  ? 'Waiting for data'
                  : 'Soundcheck') + ' · Output off'
            : !storageOk
              ? 'Export a backup. Local storage unavailable.'
              : waitingTest
                ? 'Waiting for instrument'
                : landing
                  ? 'Output off'
                  : !endpoint()
                    ? 'Choose a device'
                    : 'Ready · Output off';
  }
  function setupText() {
    if (s.kind === 'hid')
      return 'Use a listed receiver in its supported USB mode. If absent, try Windows joystick. Confirm the frets and strum together before playing.';
    if (s.kind === 'proxi')
      return 'Only for the Xbox 360 Pro Guitar report. Check odd and even strings separately.';
    if (s.kind === 'gip')
      return 'Wake the instrument and click Refresh. Use Soundcheck to confirm each button before enabling output.';
    if (['arcxi', 'djxi', 'arcusb'].includes(s.kind))
      return 'Choose the matching keyboard or turntable receiver. Test each note or deck button separately.';
    if (s.kind === 'midi')
      return 'Note numbers are editable. Use one keyboard player. Check each pad and cymbal against the module.';
    if (s.kind === 'key')
      return 'Shared Windows keyboard. Unchanged keys pass through. Learn or choose the keys to remap. Only changed bindings run in front of Stage Tour.';
    if (
      s.kind === 'joy' &&
      !(p.id === 'gh-wii-elecom' || (p.id.startsWith('gh-ps2-') && p.id !== 'gh-ps2-xinput'))
    )
      return 'Starting order only. Run guided setup for this receiver. Button numbers depend on its Windows output.';
    if (s.kind === 'xi' && p.id !== 'crkd-pc' && p.id !== 'gh-ps2-xinput' && !p.id.startsWith('arcade-'))
      return 'Check each signal. A specialized instrument can report different buttons from a standard Xbox pad.';
    return '';
  }
  function pickMatch(match) {
    const { device, profile } = match;
    selection[device.kind] = device.index;
    filterReset();
    choose(profile.id);
    if (s.kind !== device.kind) {
      warning =
        'Your saved layout uses ' +
        N.kinds[s.kind] +
        '. To try the detected device, select ' +
        N.kinds[device.kind] +
        ' under Input source.';
      render();
    }
  }
  function discovery() {
    const busy = !!scan,
      options = matches
        .map(({ profile, device }, i) =>
          button(
            'pick',
            icon(profile.category) +
              '<span><strong>' +
              html(profile.name) +
              '</strong><small>' +
              html(device.name) +
              '</small></span>',
            'match',
            'data-match="' + i + '"'
          )
        )
        .join('');
    const category = matches[0]?.profile.category;
    const family =
      (matches.every((m) => m.profile.category === category) &&
        { Guitars: 'guitar', Drums: 'drum kit', 'MIDI drums': 'MIDI kit' }[category]) ||
      'controller';
    $('editor').innerHTML =
      '<div class="discovery">' +
      '<h1>' +
      (busy ? 'Looking for controllers…' : options ? 'Choose your ' + family : 'Connect your controller') +
      '</h1>' +
      (busy
        ? ''
        : options
          ? '<p>Pick the profile and port that match your instrument.</p>' + options
          : '<p>Plug in your receiver or connect your instrument, then try Auto-detect. If Windows only shows a generic device, choose a profile from the controller list.</p>' +
            '<div class="discoverActions">' +
            button('detect', 'Auto-detect', 'primary') +
            button('browse', 'Browse controllers', 'outline') +
            '</div>') +
      (returnToProfile && !busy ? button('back', 'Back to ' + html(nickname(p)[0]), 'textlink') : '') +
      '</div>';
  }
  function shortcutKeys() {
    return '<div class="shortcuts"><span>In game</span><span><kbd>F9</kbd> Gameplay / Menu</span><span><kbd>F10</kbd> Stop output</span></div>';
  }
  function dock() {
    const busy = !!(scan || startPending);
    const actions = landing
      ? ''
      : run === 'play'
        ? button('toggle', 'Switch set', 'outline') + button('stop', 'Stop output', 'primary stop')
        : run === 'test'
          ? button('stop', 'End test', 'primary')
          : waitingTest
            ? button('cancelWait', 'Stop waiting', 'outline')
            : button(
                'test',
                tab === 'test' ? 'Start test' : 'Test device',
                'outline',
                busy ? 'disabled' : ''
              ) + button('arm', 'Enable output', 'primary', busy || !endpoint() ? 'disabled' : '');
    $('dock').innerHTML =
      '<span id="liveStatus" role="status"></span>' +
      shortcutKeys() +
      '<div class="actions">' +
      actions +
      '</div>';
    status();
  }
  function render() {
    const disabled = run === 'play';
    document.querySelector('.filters .detect').disabled = !!(scan || startPending || run || waitingTest);
    document.querySelector('[data-do=export]').disabled = landing;
    dock();
    if (landing) {
      discovery();
      return;
    }
    const profileName =
      p.id === 'rb4-xbox'
        ? 'Rock Band 4 Stratocaster & Jaguar'
        : p.id === 'rb4-ps4'
          ? 'Rock Band 4 Stratocaster & Jaguar'
          : p.id === 'gh-wii-elecom' || p.id === 'gh5-wii' || (p.usb && p.name.endsWith(p.usb))
            ? nickname(p)[0]
            : p.name.replace(' • ', ' · ');
    const match = matches.find((m) => m.profile.id === p.id && m.device === endpoint());
    const platform = p.id === 'rb4-xbox' ? 'Xbox One' : p.id === 'rb4-ps4' ? 'PS4' : p.usb;
    const subtitle = [
      match
        ? match.reason === 'type'
          ? 'Type detected'
          : 'Detected'
        : endpoint()
          ? 'Selected'
          : 'Manual setup',
      platform,
    ].filter(Boolean);
    const controls =
      tab === 'test'
        ? ''
        : button('reset', icon('reset') + 'Reset', '', 'aria-label="Reset" ' + (run ? 'disabled' : ''));
    $('editor').innerHTML =
      '<div class="title"><div><h1>' +
      html(profileName) +
      '</h1>' +
      '<div class="sub">' +
      subtitle
        .map((t, i) => '<span class="' + (!i && match ? 'identified' : '') + '">' + html(t) + '</span>')
        .join('') +
      button('check', 'Profile notes') +
      '</div></div>' +
      controls +
      '</div>' +
      '<div class="options ' +
      (s.mode === 'guitar' ? 'withScheme' : '') +
      '">' +
      deviceOptions() +
      field('Input source', 'kind', N.kinds, s.kind, !!run) +
      field(
        'Mode',
        'mode',
        N.modesFor(s.kind),
        s.mode,
        !!run || Object.keys(N.modesFor(s.kind)).length === 1
      ) +
      (s.mode === 'guitar'
        ? field('Game keys', 'scheme', { keyjam: 'KeyJam', default: 'Default' }, s.scheme || 'keyjam', !!run)
        : '') +
      '</div>' +
      '<div class="tabbar">' +
      ['game', 'menu', 'test']
        .map((k) =>
          button(
            'tab',
            (k === 'test' ? icon('wave') : '') + menuName(k),
            '',
            'data-tab="' +
              k +
              '" aria-pressed="' +
              (tab === k) +
              '" ' +
              (k === 'test' && disabled ? 'disabled' : '')
          )
        )
        .join('') +
      '<div class="tabtools">' +
      (tab === 'test' || disabled
        ? ''
        : '<label class="link" title="Apply future changes to matching menu and gameplay controls">Link sets<input type="checkbox" id="link" role="switch" ' +
          (link ? 'checked ' : '') +
          '></label>') +
      (disabled || waitingTest ? '' : button('wizard', 'Guided setup', 'outline', scan ? 'disabled' : '')) +
      '</div></div>' +
      '<div id="panel"></div>';
    panel();
  }
  function panel() {
    const m = N.get(p, s),
      bank = tab === 'menu' ? 'menu' : 'game',
      rows = m[bank],
      disabled = run === 'play';
    let msg = [...m.errors, warning].filter(Boolean);

    let body = msg.length ? '<div role="alert" class="warning">' + msg.map(html).join('<br>') + '</div>' : '';
    if (tab === 'test') {
      body += soundPanel();
    } else {
      body +=
        '<div role="table" aria-label="' +
        menuName(tab) +
        ' bindings"><div class="grid head" role="row">' +
        ['Action', 'Controller input', 'Learn input', 'Game key']
          .map((v) => '<div role="columnheader">' + v + '</div>')
          .join('') +
        '</div>' +
        rows
          .filter(
            (r) =>
              advanced ||
              r.inputs.length ||
              ![
                'SpeedDown',
                'SpeedUp',
                'ResetSection',
                'JumpUp',
                'JumpDown',
                'JumpStart',
                'JumpEnd',
                'HoldToJump',
              ].includes(r.key)
          )
          .map((r) => {
            const attr = 'data-key="' + r.key + '" ' + (disabled ? 'disabled' : '');
            return (
              '<div role="row" data-watch="' +
              r.key +
              '" class="grid ' +
              (r.conflict ? 'conflict' : '') +
              '">' +
              '<div role="cell" class="act">' +
              dot(r) +
              html(r.title) +
              '</div>' +
              '<div class="physical" role="cell">' +
              button(
                'bind',
                html(r.inputs.map(name).join(' / ') || 'Unassigned'),
                '',
                attr + ' title="Edit inputs" aria-label="Edit ' + r.title + '"'
              ) +
              '</div>' +
              '<div class="rowactions" role="cell">' +
              button('learn', 'Learn', 'outline', attr + ' aria-label="Learn ' + r.title + '"') +
              '</div><div role="cell"><kbd>' +
              html(N.keyName(r.target)) +
              '</kbd></div></div>'
            );
          })
          .join('') +
        '</div><div class="more">' +
        button('advanced', advanced ? 'Hide unused controls' : 'All controls') +
        (tab === 'menu' && !disabled ? button('copy', 'Copy menu to gameplay') : '') +
        (p.custom && !run ? button('remove', 'Remove controller') : '') +
        '</div>';
    }
    $('panel').innerHTML = body;
    highlight();
  }
  function dot(r) {
    return r.color ? '<span class="dot ' + r.color + '"></span>' : '';
  }
  function soundRows() {
    return N.get(p, trial || s)[soundBank].filter((row) => row.inputs.length);
  }
  function soundPanel() {
    const rows = soundRows(),
      isGuitar = s.mode === 'guitar' && soundBank === 'game';
    if (run === 'play') return '<p>Stop output before using Soundcheck.</p>';
    const test = run === 'test';
    const core = (r) =>
      isGuitar
        ? M.colors.includes(r.key) || ['StrumUp', 'StrumDown'].includes(r.key)
        : soundBank === 'game'
          ? /Pad|Cymbal|^Lane|^Kick/.test(r.key)
          : true;
    function lanes(items, primary) {
      if (!items.length) return '';
      return (
        '<div class="lanes ' +
        (primary ? 'core' : 'extras') +
        '" style="--columns:' +
        Math.min(7, items.length) +
        '">' +
        items
          .map((r) => {
            const physical = r.inputs.map(name).join(' / ');
            return (
              '<div class="lane" data-watch="' +
              r.key +
              '" data-color="' +
              (r.color || r.key) +
              '">' +
              '<strong>' +
              html(r.title) +
              '</strong><small title="' +
              html(physical) +
              '">' +
              html(physical) +
              '</small>' +
              '<div class="hits"><b>0</b> <span>hits</span></div><span class="sent">→ ' +
              html(N.keyName(r.target)) +
              '</span></div>'
            );
          })
          .join('') +
        '</div>'
      );
    }
    return (
      '<div class="checkTools"><div class="segment">' +
      ['game', 'menu']
        .map((k) =>
          button(
            'testBank',
            menuName(k),
            '',
            'data-bank="' + k + '" aria-pressed="' + (soundBank === k) + '"'
          )
        )
        .join('') +
      '</div>' +
      '<div ' +
      (waitingTest ? 'hidden' : '') +
      '>' +
      button('clearTest', 'Reset counts', 'outline') +
      button('inOrder', 'Check in order', 'outline', 'id="inOrder" ' + (!rows.length ? 'disabled' : '')) +
      button('skipCheck', 'Skip', 'outline', 'id="skipCheck" hidden') +
      '</div></div>' +
      (trial
        ? '<div class="note">Temporary labels · ' +
          button('trialSave', 'Save bindings') +
          ' ' +
          button('trialCancel', 'Discard') +
          '</div>'
        : '') +
      '<div class="checkPrompt" role="status" id="checkPrompt"></div>' +
      lanes(rows.filter(core), true) +
      lanes(
        rows.filter((r) => !core(r)),
        false
      ) +
      (!rows.length
        ? '<p class="muted">No inputs assigned in this set. Use Guided setup to label your device.</p>'
        : '') +
      '<div class="readings" ' +
      (waitingTest ? 'hidden' : '') +
      '><div id="last"></div><div id="chord"></div></div>' +
      (isGuitar ? '<div id="guitarCheck"></div>' : '') +
      '<div id="repeatWarning" hidden class="warning"></div>' +
      (waitingTest
        ? '<p class="testFoot">Already connected? Click Refresh next to Connected device.</p>'
        : test && s.kind === 'gip' && s.mode === 'guitar'
          ? '<p class="testFoot">Lower the neck before testing tilt. Main and solo frets share a lane.</p>'
          : '')
    );
  }
  function updateSoundcheck(fired = []) {
    if (!$('checkPrompt')) return;
    const rows = soundRows();
    for (const row of rows) {
      const el = $('panel').querySelector('[data-watch="' + row.key + '"]');
      if (!el) continue;
      const n = check.hits.get(row.key) || 0;
      el.classList.toggle('active', check.held.has(row.key));
      el.classList.toggle('wanted', check.pending === row.key);
      el.classList.toggle('seen', n > 0);
      el.querySelector('b').textContent = n;
      el.querySelector('.hits span').textContent = n === 1 ? 'hit' : 'hits';
      if (fired.includes(row.key)) {
        el.classList.add('pulse');
        clearTimeout(el.pulseTimeout);
        el.pulseTimeout = setTimeout(() => el.classList.remove('pulse'), 110);
      }
    }
    const idle = scan
      ? 'Looking for devices…'
      : waitingTest
        ? 'Reconnect your instrument. Soundcheck will start when it connects.'
        : !endpoint()
          ? 'Connect your instrument and click Refresh.'
          : 'Click Start test to see your inputs.';
    const waiting = signal === 'waiting' && run === 'test';
    $('checkPrompt').classList.toggle('noSignal', waiting);
    $('checkPrompt').textContent = waiting
      ? 'Receiver detected, but no button data yet. Wake the instrument and click Refresh.'
      : check.status() ||
        (run !== 'test'
          ? idle
          : check.last.length
            ? 'Play freely or check each input in order.'
            : s.mode === 'guitar' && soundBank === 'game'
              ? 'Press the five frets one at a time, then strum.'
              : 'Press a button to light up its lane.');
    $('inOrder').textContent = check.pending ? 'End check' : 'Check in order';
    $('skipCheck').hidden = !check.pending;
    $('repeatWarning').hidden = !check.warning;
    $('repeatWarning').textContent = check.warning;
    $('last').textContent = check.last.length
      ? 'Last input · ' + check.last.map(name).join(' + ')
      : run === 'test'
        ? 'Waiting for input'
        : waitingTest
          ? 'Waiting for device'
          : 'Test stopped';
    const held = rows.filter((r) => pressed.size && r.inputs.some((v) => pressed.has(v))).map((r) => r.title);
    $('chord').textContent = held.length ? 'Held · ' + held.join(' + ') : 'No buttons held';
    if ($('guitarCheck')) {
      const count = M.colors.filter((c) => check.hits.has(c)).length;
      $('guitarCheck').hidden = waitingTest;
      $('guitarCheck').textContent =
        'Frets ' +
        count +
        '/5 · Chord + strum ' +
        check.chords.size +
        '/2 · ' +
        (count === 5 && check.chords.size === 2
          ? 'All five frets and both strums detected.'
          : 'Hold two frets and strum both ways.');
    }
  }
  function highlight(fired = []) {
    if (!$('panel')) return;
    if (tab === 'test') {
      updateSoundcheck(fired);
      return;
    }
    for (const row of N.get(p, s)[tab]) {
      const el = $('panel').querySelector('[data-watch="' + row.key + '"]');
      if (el)
        el.classList.toggle(
          'active',
          row.inputs.some((x) => pressed.has(x))
        );
    }
  }
  function bind(row) {
    let chosen = [...row.inputs];
    modal(
      'Edit ' + row.title,
      '<p>Choose alternate inputs for the same action. A single occupied input swaps with the previous binding. A multi-input change removes the chosen control from other actions.</p>' +
        '<div id="chosen" class="test-actions"></div><div class="picker">' +
        field('Input', 'newBinding', N.sources[s.kind], chosen[0] || '') +
        '<button id="addBind" class="outline">Add</button></div><div class="actions"><button id="replaceBind" class="outline">Use selected only</button>' +
        button('cancel', 'Cancel', 'outline') +
        '<button class="primary" id="saveBind">Save</button></div>'
    );
    const update = () => {
      $('chosen').innerHTML = chosen.length
        ? chosen
            .map(
              (v, i) =>
                '<button class="outline" data-del="' + i + '">' + html(name(v)) + icon('close') + '</button>'
            )
            .join('')
        : 'Unassigned';
      for (const b of $('chosen').querySelectorAll('button'))
        b.onclick = () => {
          chosen.splice(+b.dataset.del, 1);
          update();
        };
    };
    update();
    $('addBind').onclick = () => {
      if (!chosen.includes($('newBinding').value)) chosen.push($('newBinding').value);
      update();
    };
    $('replaceBind').onclick = () => {
      chosen = [$('newBinding').value];
      update();
    };
    $('saveBind').onclick = () => {
      N.update(p, s, tab, row.key, chosen, link);
      save();
      close();
      panel();
    };
  }
  function start(op) {
    if (scan || startPending) return false;
    if (!endpoint()) {
      toast('Choose a device or click Refresh.');
      $('device').focus();
      return false;
    }
    warning = '';
    try {
      const maps = op === 'play' ? N.packet(p, s) : { game: {}, menu: {} };
      if (op === 'test') {
        check.reset();
        pressed.clear();
        editKeys.clear();
      }
      startPending = bridge ? op : '';
      stopWaiting();
      signal = '';
      post(op, { device: endpoint(), ...maps, menuMode });
      return !!bridge;
    } catch (e) {
      toast(e.message);
      return false;
    }
  }
  function stop(notify = true) {
    if (notify && (run || startPending)) post('stop');
    run = '';
    active = false;
    startPending = '';
    stopWaiting();
    signal = '';
    pressed.clear();
    editKeys.clear();
    trial = null;
    if (check.pending) check.reset();
    else check.held.clear();
    if (learn) {
      learn = null;
      clearTimeout(learnTimer);
      close();
    }
  }
  function wizard(key) {
    if (run === 'play') return;
    if (trial) {
      toast('Save or discard your temporary labels first.');
      return;
    }
    if (!run && !start('test')) return;
    const set = tab === 'test' ? soundBank : tab;
    const all = N.get(p, s)[set].filter((r) =>
      key
        ? r.key === key
        : ![
            'SpeedDown',
            'SpeedUp',
            'ResetSection',
            'JumpDown',
            'JumpUp',
            'JumpStart',
            'JumpEnd',
            'HoldToJump',
          ].includes(r.key)
    );
    learn = {
      set,
      all,
      index: 0,
      temp: structuredClone(s),
      one: !!key,
      paired: !key || link,
      neutral: new Set(pressed),
    };
    releaseWait = false;
    learning();
  }
  function learning() {
    const row = learn.all[learn.index];
    if (!row) {
      const review = learn.all
        .map((r) =>
          html(
            r.title +
              ' · ' +
              (N.layout(p, learn.temp)[learn.set][r.key].map(name).join(' / ') || 'Unassigned')
          )
        )
        .join('<br>');
      modal(
        'Review learned controls',
        '<p>' +
          review +
          '</p><p>' +
          html(N.get(p, learn.temp).errors.join(' ')) +
          '</p><div class="actions">' +
          button('endLearn', 'Discard', 'outline') +
          button('tryLearn', 'Try in Soundcheck', 'outline') +
          button('acceptLearn', 'Save bindings', 'primary') +
          '</div>'
      );
      return;
    }
    modal(
      'Learn input · ' + (learn.index + 1) + ' / ' + learn.all.length,
      '<h3>' +
        dot(row) +
        ' ' +
        html(row.title) +
        '</h3><p id="prompt">' +
        (releaseWait
          ? 'Release the last control.'
          : 'Press one button, move an axis or strike a pad. Return to neutral between controls.') +
        '</p>' +
        '<p class="muted">' +
        (learn.paired ? 'Matching menu and gameplay controls will follow this setup. ' : '') +
        'Skip preserves the current input. Changes apply after review.</p><div class="actions">' +
        button('endLearn', 'Cancel', 'outline') +
        button('skip', 'Skip') +
        button('unassign', 'Leave unassigned', 'outline') +
        '</div>'
    );
  }
  function received(values, repeated = [], time) {
    const prev = pressed;
    pressed = new Set(values.filter((v) => Object.hasOwn(N.sources[s.kind], v)));
    const fired = learn ? [] : check.feed(soundRows(), pressed, repeated, time);
    highlight(fired);
    if (!learn) return;
    for (const v of learn.neutral) if (!pressed.has(v)) learn.neutral.delete(v);
    if (![...pressed].some((v) => !learn.neutral.has(v))) {
      releaseWait = false;
      if ($('prompt')) $('prompt').textContent = 'Ready. Press the next control.';
      return;
    }
    if (!$('prompt')) return;
    if (releaseWait) return;
    const next = [...pressed].filter((v) => !prev.has(v) && !learn.neutral.has(v));
    if (next.length !== 1) {
      $('prompt').textContent = 'Several inputs arrived together. Release them and try one at a time.';
      releaseWait = true;
      return;
    }
    releaseWait = true;
    const r = learn.all[learn.index];
    N.update(p, learn.temp, learn.set, r.key, next, learn.paired);
    $('prompt').textContent = 'Detected ' + name(next[0]) + '. Release the control.';
    clearTimeout(learnTimer);
    learn.index++;
    $('prompt').id = 'detected';
    learnTimer = setTimeout(() => {
      if (learn) learning();
    }, 150);
  }
  function arm() {
    if (!endpoint()) {
      toast('Select a connected device first.');
      return;
    }
    const m = N.get(p, s);
    if (m.errors.length) {
      toast(m.errors[0]);
      return;
    }
    modal(
      'Play in Stage Tour',
      '<p><strong>' +
        html(endpoint().name) +
        '</strong></p>' +
        '<p>Release your controls. In Stage Tour, join as the keyboard player' +
        (s.mode === 'guitar'
          ? ' and choose Lead or Groove with <b>' +
            (s.scheme === 'default' ? 'Default' : 'KeyJam') +
            '</b> keys.'
          : '.') +
        '</p>' +
        shortcutKeys() +
        '<p>Output pauses when you leave the game. Return to Stage Tour, release any held buttons, then play. Use only one mapper for this device.</p>' +
        (s.kind === 'key'
          ? '<p>Changed key bindings use a Windows keyboard filter only while Stage Tour is in front. No text is stored. Raw input may also reach the game.</p>'
          : '') +
        field('Start with', 'firstSet', { game: 'Gameplay', menu: 'Menu' }, menuMode ? 'menu' : 'game') +
        '<div class="actions">' +
        button('cancel', 'Cancel', 'outline') +
        button('play', 'Enable output', 'primary') +
        '</div>'
    );
  }
  let updates = { mode: 'notify', state: 'idle', version: '' };
  function updateDialog() {
    const { mode, state, version } = updates;
    const text = {
      manual: 'Connect to GitHub only when you choose Check now.',
      notify: 'Check GitHub when you open FretDesk. Choose whether to download each update.',
      automatic: 'Check GitHub at startup and download a verified update when idle. It runs on your next launch.',
    };
    const label = {
      idle: 'Ready to check for updates.',
      checking: 'Checking GitHub…',
      available: 'Version ' + version + ' is available.',
      downloading: 'Downloading and verifying ' + version + '…',
      current: 'You’re up to date.',
      ready: 'Version ' + version + ' is ready for your next launch. Open your usual shortcut.',
      busy: 'End Soundcheck or stop output, then try the download again.',
      invalid: 'Verification failed. Your existing version is unchanged. Try again later.',
      storage: 'Could not save the update. Check available space and folder access.',
      saveFailed: 'Could not save your preference. Check folder access.',
      offline: 'Could not reach the release. You can keep using FretDesk offline.',
    };
    const busy = ['checking', 'downloading'].includes(state);
    const download = ['available', 'busy'].includes(state);
    modal(
      'Standalone updates',
      '<div class="releaseInfo"><strong>FretDesk Standalone ' + html(catalog.version) +
      '</strong><span>Windows x64</span></div>' +
      field('Update preference', 'updateMode', {
        manual: 'Manual checks only',
        notify: 'Notify me on startup',
        automatic: 'Download automatically',
      }, mode, busy) +
      '<p id="updateHint">' + html(text[mode]) + '</p>' +
      '<div class="updateStatus" role="status">' + html(label[state]) + '</div>' +
      '<p class="updateSource">Updates come from FretDesk/Standalone on GitHub. FretDesk checks the release signature and file hashes. Your layouts stay on this PC.</p>' +
      '<div class="actions">' + button('cancel', 'Close', 'outline') +
      (state === 'ready' ? '' : button(download ? 'stageUpdate' : 'checkUpdate',
        download ? 'Download update' : 'Check now', 'primary', busy ? 'disabled' : '')) + '</div>'
    );
  }
  function updateNotice(data) {
    updates = data;
    const action = $('updatesButton');
    const ready = ['available', 'ready', 'busy'].includes(data.state);
    action.classList.toggle('hasUpdate', ready);
    action.querySelector('span').textContent = data.state === 'ready' ? 'Update ready' : ready ? 'Update available' : 'Updates';
    action.title = ready ? 'Standalone ' + data.version : 'Updates';
    if ($('popup').open && $('updateMode')) {
      const focusMode = document.activeElement?.id === 'updateMode';
      updateDialog();
      if (focusMode) $('updateMode').focus();
    } else if (ready && !run) {
      toast(data.state === 'ready' ? 'Update ready for your next launch.' : 'Standalone ' + data.version + ' is available in Updates.');
    }
  }
  function guide() {
    modal(
      'Using FretDesk ' + catalog.version,
      '<ol><li><b>Connect.</b> Connect a compatible controller and choose Auto-detect. If Windows gives a generic name, choose a profile and connected device yourself. Refresh rescans the current source.</li>' +
        '<li><b>Need a new profile?</b> Choose Custom controller, give it a name, choose the Windows source and mode, then click Create. Pick the connected device and use Guided setup. Save bindings when done.</li>' +
        '<li><b>Test.</b> Open Soundcheck. Press each control once, release it and check the counter. Try two together. Select End test when ready.</li>' +
        '<li><b>Adjust.</b> Select a controller input to edit it, or click Learn and press a control. Guided setup walks through the whole set. Link sets applies future edits to matching actions. Export layout saves a backup.</li>' +
        '<li><b>Play.</b> Choose Enable output and confirm. Open Stage Tour normally and join as one keyboard player. For guitar use Lead or Groove with the same KeyJam or Default keys. Try Practice first.</li></ol>' +
        shortcutKeys() +
        '<p><b>Updates</b> checks for a new version at startup. Choose Updates to enable automatic downloads or switch to manual checks.</p>' +
        '<p><b>After Alt+Tab</b> release the controls, return to Stage Tour and press again. If buttons feel wrong, stop output, quit FretDesk, reopen it and run Soundcheck before enabling output again.</p>' +
        '<p>Double inputs? Stop output and check for another mapper or a second player. The game can still see the original device. Keyboard output is digital.</p>'
    );
  }
  function exportDraft() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(draft(p, s), null, 2)], { type: 'application/json' })
    );
    a.download = 'FretDesk-Windows-' + p.id + '.json';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 15000);
  }
  $('file').onchange = async () => {
    const f = $('file').files[0];
    $('file').value = '';
    if (!f) return;
    try {
      if (f.size > 350000) throw Error('File too large.');
      const obj = N.restore(JSON.parse(await f.text()));
      const apply = () => {
        if (obj.p.custom) custom.set(obj.p.id, obj.p);
        drafts.set(obj.p.id, obj.state);
        filterReset();
        choose(obj.p.id);
        save();
      };
      if (drafts.has(obj.p.id))
        confirmBox('Replace existing draft?', html(obj.p.name) + ' has a saved layout.', 'Replace', apply);
      else apply();
    } catch {
      modal(
        'Invalid draft',
        '<p>Choose an exported FretDesk Standalone JSON file. The Steam editor has a separate format.</p>'
      );
    }
  };
  function newController() {
    modal(
      'Custom controller',
      '<p>Choose how Windows sees your controller and the part you want to play. You can leave the USB ID blank.</p><label>Name<input id="newName" maxlength="72"></label><label>Optional USB ID<input id="newUSB" maxlength="9" placeholder="1234:ABCD"></label>' +
        field('Source', 'newSource', N.kinds, 'joy') +
        field('Mode', 'newMode', N.modesFor('joy'), 'guitar') +
        '<p id="msg"></p><div class="actions">' +
        button('cancel', 'Cancel', 'outline') +
        button('create', 'Create', 'primary') +
        '</div>'
    );
  }
  function create() {
    try {
      const obj = N.restore({
        format: 'FretDesk-Windows-1',
        custom: { name: $('newName').value.trim(), usb: $('newUSB').value.trim() },
        state: {
          id: 'custom-' + Date.now().toString(36),
          mode: N.compatible($('newSource').value, $('newMode').value),
          kind: $('newSource').value,
          layouts: {},
        },
      });
      close();
      custom.set(obj.p.id, obj.p);
      drafts.set(obj.p.id, obj.state);
      filterReset();
      choose(obj.p.id);
      save();
    } catch {
      $('msg').textContent = 'Enter a name and use 1234:ABCD format for the optional ID.';
    }
  }
  function copy() {
    const bank = N.layout(p, s);
    const changes = Object.entries(N.paired).filter(
      ([g, m]) => bank.game[g] && bank.menu[m] && String(bank.game[g]) !== String(bank.menu[m])
    );
    if (!changes.length) {
      toast('The matching controls already agree.');
      return;
    }
    confirmBox(
      'Copy menu to gameplay',
      changes
        .map(([g, m]) => html(g + ' · ' + (bank.menu[m].map(name).join(' / ') || 'Unassigned')))
        .join('<br>'),
      'Copy bindings',
      () => {
        for (const [g, m] of changes) N.update(p, s, 'game', g, bank.menu[m], false);
        save();
        tab = 'game';
        render();
      }
    );
  }
  function handle(r) {
    if (r.type === 'updates') return updateNotice(r);
    if (r.type === 'devices') {
      const prev = scan;
      scan = null;
      if (prev?.background && JSON.stringify(devices) === JSON.stringify(r.devices)) {
        if ($('device')?.disabled) render();
        watch();
        return;
      }
      for (const k of Object.keys(selection)) {
        const old = devices.find((d) => d.kind === k && d.index === selection[k]);
        if (!old || !r.devices.some((d) => d.kind === k && d.index === old.index && d.name === old.name))
          delete selection[k];
      }
      devices = r.devices;
      matches = detect(devices);
      suggestions = new Set(matches.map((m) => m.profile.id));
      const launch = prev?.initial && window.startRb4Soundcheck && p.id === prev.profile;
      if (launch) {
        landing = false;
        p = M.byID['rb4-xbox'];
        s = structuredClone(drafts.get(p.id) || N.defaults(p));
        s.kind = 'gip';
        s.mode = 'guitar';
        tab = 'test';
        list(true);
      } else if (landing || prev?.discover || prev?.initial) {
        if (matches.length === 1) {
          const hit = matches[0];
          if (prev?.discover || landing || (!p.custom && s.kind !== 'key') || p.id === hit.profile.id) {
            pickMatch(hit);
            return;
          }
        }
        if (landing || prev?.discover) {
          returnToProfile = returnToProfile || !landing;
          landing = true;
          list();
          render();
          return;
        }
      }
      list();
      const resume = prev?.resume && prev.profile === p.id && prev.kind === s.kind;
      const wanted = launch || waitingTest || resume;
      const prior = resume ? prev.device : reconnect;
      autoSelect();
      let restart = false;
      if (wanted) {
        const choices = candidates(prior);
        // Manual refresh can keep the explicitly selected slot while still connected.
        const unchanged =
          resume && prior && endpoint()?.name === prior.name && endpoint().index === prior.index;
        const match = unchanged ? endpoint() : choices.length === 1 ? choices[0] : null;
        selection[s.kind] = match?.index ?? null;
        if (!match) {
          trial = null;
          if (choices.length > 1) {
            stopWaiting();
            warning = 'More than one matching device. Choose yours, then start the test.';
          } else {
            waitingTest = true;
            reconnect = prior;
            watch();
          }
        } else {
          stopWaiting();
          restart = true;
        }
      }
      render();
      if (restart) start('test');
      if (prev && !prev.initial && !prev.background && !wanted)
        toast(!endpoint() ? 'No matching device selected.' : 'Devices refreshed');
    } else if (r.type === 'devicechange') {
      if (!scan && !run && !startPending && !$('popup').open && (landing || s.kind !== 'key'))
        refresh(false, true);
    } else if (r.type === 'disconnected') {
      const retry = (run === 'test' || startPending === 'test') && tab === 'test' && s.kind !== 'key';
      const old = endpoint();
      stop(false);
      check.reset();
      devices = devices.filter((d) => d !== old);
      delete selection[s.kind];
      if (retry) {
        waitingTest = true;
        reconnect = old;
        watch();
      } else warning = 'Instrument disconnected. Reconnect it and click Refresh.';
      render();
    } else if (r.type === 'inputs' && run === 'test') {
      if (r.keys.length && signal !== 'received') {
        signal = 'received';
        status();
      }
      received(r.keys, r.repeated, r.time);
    } else if (r.type === 'signal' && run === 'test') {
      if (signal !== 'received') signal = r.waiting ? 'waiting' : 'ready';
      status();
      updateSoundcheck();
    } else if (r.type === 'started') {
      if (!startPending || r.mode !== startPending) return;
      startPending = '';
      run = r.mode;
      menuMode = r.menuMode;
      if (run === 'play') tab = menuMode ? 'menu' : 'game';
      render();
    } else if (r.type === 'stopped') {
      stop(false);
      render();
    } else if (r.type === 'focus' && run === 'play') {
      const changed = menuMode !== r.menuMode;
      menuMode = r.menuMode;
      active = r.live;
      if (changed) {
        tab = menuMode ? 'menu' : 'game';
        render();
      } else status();
    } else if (r.type === 'error') {
      scan = null;
      stop(false);
      warning = r.message;
      render();
    }
  }
  if (bridge) bridge.addEventListener('message', (e) => handle(e.data));
  $('popup').addEventListener('cancel', () => {
    learn = null;
    clearTimeout(learnTimer);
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
    if (
      run === 'test' &&
      s.kind === 'key' &&
      (learn || tab === 'test') &&
      (!e.target.matches('input,select') || learn) &&
      Object.hasOwn(N.sources.key, e.code)
    ) {
      if (!e.repeat) {
        editKeys.add(e.code);
        received([...editKeys]);
      }
      e.preventDefault();
      return;
    }
    if (e.ctrlKey && e.key.toLowerCase() === 'f' && !$('popup').open) {
      e.preventDefault();
      if (matchMedia('(max-width:940px)').matches) drawer(true);
      $('search').focus();
      $('search').select();
    }
  });
  document.addEventListener('keyup', (e) => {
    if (editKeys.delete(e.code)) received([...editKeys]);
  });
  window.addEventListener('blur', () => {
    if (run === 'test' && s.kind === 'key') {
      editKeys.clear();
      received([]);
    }
  });
  document.addEventListener('change', (e) => {
    const el = e.target;
    if (el.id === 'updateMode') {
      post('updateMode', { mode: el.value });
      return;
    }
    if (el.id === 'newSource') {
      const modes = N.modesFor(el.value);
      $('newMode').innerHTML = options(modes, N.compatible(el.value, $('newMode').value));
      return;
    }
    if (el.id === 'kind' || el.id === 'mode') {
      stopWaiting();
      s[el.id] = el.value;
      s.mode = N.compatible(s.kind, s.mode);
      autoSelect();
      resetCheck();
      warning = '';
      save();
      render();
    }
    if (el.id === 'device') {
      const resume = waitingTest;
      selection[s.kind] = el.value === '' ? null : +el.value;
      stopWaiting();
      warning = '';
      resetCheck();
      render();
      if (resume && endpoint()) start('test');
    }
    if (el.id === 'scheme') {
      const prev = N.seed(p, { mode: 'guitar', kind: 'key', scheme: s.scheme });
      if (el.value === 'default') s.scheme = 'default';
      else delete s.scheme;
      const next = N.seed(p, { mode: 'guitar', kind: 'key', scheme: s.scheme });
      const saved = s.layouts['key-guitar'];
      if (saved)
        for (const k of Object.keys(prev.menu)) {
          if (String(saved.menu[k]) === String(prev.menu[k])) saved.menu[k] = next.menu[k];
        }
      resetCheck();
      save();
      render();
    }
    if (el.id === 'link') link = el.checked;
  });
  document.addEventListener('click', (e) => {
    const el = e.target.closest('button');
    if (!el) return;
    if (el.dataset.id) {
      choose(el.dataset.id);
      return;
    }
    const a = el.dataset.do;
    if (
      run === 'play' &&
      ['import', 'custom', 'create', 'learn', 'bind', 'reset', 'remove', 'copy', 'wizard'].includes(a)
    ) {
      toast('Stop output before editing.');
      return;
    }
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
      case 'updates':
        updateDialog();
        break;
      case 'checkUpdate':
      case 'stageUpdate':
        post(a);
        break;
      case 'guide':
        guide();
        break;
      case 'scan':
        refresh();
        break;
      case 'detect':
        if (!run && !waitingTest) {
          drawer(false);
          refresh(false, false, true);
        }
        break;
      case 'pick':
        if (matches[+el.dataset.match]) pickMatch(matches[+el.dataset.match]);
        break;
      case 'back':
        landing = false;
        returnToProfile = false;
        autoSelect();
        list(true);
        render();
        break;
      case 'browse':
        if (matchMedia('(max-width:940px)').matches) drawer(true);
        $('search').focus();
        break;
      case 'cancel':
      case 'endLearn':
        learn = null;
        clearTimeout(learnTimer);
        close();
        break;
      case 'tab':
        if (run === 'play') {
          if (el.dataset.tab !== 'test' && (el.dataset.tab === 'menu') !== menuMode) post('toggle');
          break;
        }
        if (trial && el.dataset.tab !== 'test') {
          toast('Save or discard temporary labels first.');
          return;
        }
        if (el.dataset.tab === 'test' && tab !== 'test' && tab !== soundBank) {
          soundBank = tab;
          check.reset();
        }
        tab = el.dataset.tab;
        if (tab !== 'test') stopWaiting();
        else if (!run && s.kind !== 'key' && !endpoint() && !candidates(null).length) {
          waitingTest = true;
          watch();
        }
        render();
        if (tab === 'test' && !run && endpoint()) start('test');
        break;
      case 'advanced':
        advanced = !advanced;
        panel();
        break;
      case 'check':
        modal(
          'Profile notes',
          '<p>' +
            html(p.name) +
            '</p><p>' +
            html(
              p.custom
                ? 'Choose the connected device, then use Guided setup to map its controls. Save bindings and check them in Soundcheck.'
                : p.info
            ) +
            '</p><p>The table shows your current Windows bindings. ' +
            html(setupText()) +
            '</p>'
        );
        break;
      case 'learn':
        wizard(el.dataset.key);
        break;
      case 'wizard':
        wizard();
        break;
      case 'bind':
        bind(N.get(p, s)[tab].find((r) => r.key === el.dataset.key));
        break;
      case 'test':
        if (tab !== 'test' && endpoint()) {
          soundBank = tab;
          tab = 'test';
        }
        start('test');
        break;
      case 'cancelWait':
        stopWaiting();
        render();
        break;
      case 'stop':
        stop();
        render();
        break;
      case 'toggle':
        post('toggle');
        break;
      case 'testBank':
        if (soundBank !== el.dataset.bank) {
          soundBank = el.dataset.bank;
          check.reset();
          panel();
        }
        break;
      case 'clearTest':
        check.reset(check.held);
        panel();
        break;
      case 'inOrder':
        if (check.pending) {
          check.reset(check.held);
          panel();
          break;
        }
        if (!run && !start('test')) break;
        check.order(soundRows());
        panel();
        break;
      case 'skipCheck':
        check.advance(true);
        updateSoundcheck();
        break;
      case 'trialSave':
        if (trial) {
          s = trial;
          trial = null;
          save();
          panel();
        }
        break;
      case 'trialCancel':
        trial = null;
        check.reset();
        panel();
        break;
      case 'arm':
        arm();
        break;
      case 'play':
        menuMode = $('firstSet').value === 'menu';
        close();
        start('play');
        break;
      case 'skip':
      case 'unassign': {
        if (!learn || !$('prompt')) break;
        if (a === 'unassign')
          N.update(p, learn.temp, learn.set, learn.all[learn.index].key, [], learn.paired);
        learn.index++;
        learning();
        break;
      }
      case 'tryLearn':
      case 'acceptLearn':
        soundBank = learn.set;
        check.reset();
        if (a === 'tryLearn') trial = learn.temp;
        else {
          s = learn.temp;
          save();
        }
        learn = null;
        close();
        tab = 'test';
        render();
        break;
      case 'reset':
        confirmBox(
          'Restore preset?',
          'Reset Menu and Gameplay for this source and mode. Other layouts stay unchanged.',
          'Reset',
          () => {
            delete s.layouts[N.slot(s)];
            resetCheck();
            save();
            render();
          }
        );
        break;
      case 'copy':
        copy();
        break;
      case 'import':
        $('file').click();
        break;
      case 'export':
        exportDraft();
        break;
      case 'custom':
        newController();
        break;
      case 'create':
        create();
        break;
      case 'remove':
        confirmBox(
          'Remove controller?',
          html(p.name) + ' and its saved bindings will be removed from this app.',
          'Remove',
          () => {
            drafts.delete(p.id);
            custom.delete(p.id);
            choose('gh-wii-elecom');
            save();
            filterReset();
          }
        );
        break;
    }
  });
  list(true);
  if (bridge) refresh(true);
  else render();
})();
