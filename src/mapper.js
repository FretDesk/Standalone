'use strict';

// A layout starts with Steam's logical input names. Raw USB reports never reach this program.
function createMapper({ profiles, bindings }) {
  const devices = {
    generic: 'Generic gamepad',
    xboxone: 'Xbox One / Series',
    xbox360: 'Xbox 360',
    ps5: 'PlayStation 5',
    ps4: 'PlayStation 4',
    ps3: 'PlayStation 3',
    switch_pro: 'Switch Pro',
  };
  const modes = {
    guitar: 'Five-fret guitar',
    ro: 'Guitar · PC gamepad',
    four: 'Arcade 4 · Classic',
    five: 'Arcade 5 · Classic',
    fourFace: 'Arcade 4 · Default',
    fiveFace: 'Arcade 5 · Default',
    drums: 'Four-lane drums',
    pro: 'Drums + cymbals',
  };
  const sources = {
    A: 'A',
    B: 'B',
    X: 'X',
    Y: 'Y',
    LB: 'LB',
    RB: 'RB',
    LT: 'LT',
    RT: 'RT',
    View: 'View',
    Start: 'Start',
    L3: 'Left stick click',
    R3: 'Right stick click',
    Up: 'D-pad up',
    Down: 'D-pad down',
    Left: 'D-pad left',
    Right: 'D-pad right',
  };
  const pads = {
    buttonSouth: 'A',
    buttonEast: 'B',
    buttonWest: 'X',
    buttonNorth: 'Y',
    leftShoulder: 'LB',
    rightShoulder: 'RB',
    leftTrigger: 'LT',
    rightTrigger: 'RT',
    start: 'Start',
    select: 'View',
    leftStickPress: 'L3',
    rightStickPress: 'R3',
    'dpad/up': 'Up',
    'dpad/down': 'Down',
    'dpad/left': 'Left',
    'dpad/right': 'Right',
  };
  const keys = {
    rightShift: 'RIGHT_SHIFT',
    rightCtrl: 'RIGHT_CONTROL',
    pageDown: 'PAGE_DOWN',
    pageUp: 'PAGE_UP',
    escape: 'ESCAPE',
    slash: 'SLASH',
    backslash: 'BACKSLASH',
    backspace: 'BACKSPACE',
    leftArrow: 'LEFT_ARROW',
    rightArrow: 'RIGHT_ARROW',
    downArrow: 'DOWN_ARROW',
    upArrow: 'UP_ARROW',
    enter: 'RETURN',
    space: 'SPACE',
    tab: 'TAB',
    semicolon: 'SEMICOLON',
    home: 'HOME',
    end: 'END',
    alt: 'LEFT_ALT',
  };
  const names = {
    StrumUp: 'Strum up',
    StrumDown: 'Strum down',
    GreenPad: 'Green pad',
    YellowPad: 'Yellow pad',
    BluePad: 'Blue pad',
    RedPad: 'Red pad',
    YellowCymbal: 'Yellow cymbal',
    GreenCymbal: 'Green cymbal',
    BlueCymbal: 'Blue cymbal',
    Power2: 'Power · alt',
    GreenPad2: 'Green · alt',
    Kick2: 'Kick · alt',
    Lane3Alt: 'Lane 3 · alt',
    JumpUp: 'Jump up',
    JumpDown: 'Jump down',
    SpeedUp: 'Speed up',
    SpeedDown: 'Slow down',
    ResetSection: 'Reset section',
    JumpStart: 'First item',
    JumpEnd: 'Last item',
    HoldToJump: 'Hold to jump',
  };
  const colors = ['Green', 'Red', 'Yellow', 'Blue', 'Orange'];
  const frets = ['A', 'B', 'Y', 'X', 'LB'];
  const drumPads = ['RedPad', 'YellowPad', 'BluePad', 'GreenPad'];
  const sticks = ['arcade-hori-alpha', 'arcade-8bitdo-stick'];
  const byID = Object.fromEntries(profiles.map((p) => [p.id, p]));
  const label = (key) => names[key] || key.replace(/^(Lane)(\d)$/, 'Lane $2');
  const keyName = (k) =>
    ({
      rightShift: 'Right Shift',
      rightCtrl: 'Right Ctrl',
      pageDown: 'Page Down',
      pageUp: 'Page Up',
      escape: 'Esc',
      slash: '/',
      backslash: '\\',
      semicolon: ';',
      leftArrow: 'Left arrow',
      rightArrow: 'Right arrow',
      upArrow: 'Up arrow',
      downArrow: 'Down arrow',
      enter: 'Enter',
    })[k] || k[0].toUpperCase() + k.slice(1);
  const psNames = {
    A: 'Cross',
    B: 'Circle',
    X: 'Square',
    Y: 'Triangle',
    LB: 'L1',
    RB: 'R1',
    LT: 'L2',
    RT: 'R2',
    Start: 'Options',
    View: 'Share',
    L3: 'L3',
    R3: 'R3',
  };
  const family = (m) =>
    m === 'guitar' || m === 'ro' ? 'Guitars' : m === 'pro' || m === 'drums' ? 'Drums' : 'Arcade';
  function defaults(p) {
    const device =
      {
        'arcade-dualsense': 'ps5',
        'arcade-dualshock4': 'ps4',
        'arcade-duals3': 'ps3',
        'arcade-switch-pro': 'switch_pro',
        'arcade-xinput-pad': 'xboxone',
        'arcade-hori-alpha': 'xboxone',
        'arcade-8bitdo-stick': 'xbox360',
        'gh-ps2-xinput': 'xbox360',
        'crkd-pc': 'xbox360',
      }[p.id] ||
      (p.id.endsWith('-360')
        ? 'xbox360'
        : p.id.endsWith('-xbox') || p.id.endsWith('-xb1')
          ? 'xboxone'
          : 'generic');
    const mode =
      p.id === 'crkd-pc'
        ? 'ro'
        : p.category === 'Guitars'
          ? 'guitar'
          : p.category === 'Arcade'
            ? 'five'
            : 'drums';
    return { id: p.id, device, mode, out: 'pad', layouts: {} };
  }
  function stock(state) {
    const { mode, out } = state;
    if (out === 'keys')
      return mode === 'guitar' || mode === 'ro' ? 'Keyboard.2-KeyJam' : 'Keyboard.1-Default';
    if (mode === 'guitar') return 'Gamepad.5-OtherGuitar';
    if (mode === 'ro') return 'Gamepad.2-RoGuitar';
    return mode === 'four' || mode === 'five'
      ? 'Gamepad.4-Controller.Shoulders'
      : 'Gamepad.1-Controller.Default';
  }
  function sourceName(s, device) {
    if (!s) return 'Unassigned';
    if (device.startsWith('ps')) {
      if (s === 'View') return { ps3: 'Select', ps4: 'Share', ps5: 'Create' }[device];
      if (s === 'Start' && device === 'ps3') return 'Start';
      return psNames[s] || sources[s];
    }
    if (device === 'switch_pro')
      return (
        {
          A: 'B · south',
          B: 'A · east',
          X: 'Y · west',
          Y: 'X · north',
          LB: 'L',
          RB: 'R',
          LT: 'ZL',
          RT: 'ZR',
          View: 'Minus',
          Start: 'Plus',
        }[s] || sources[s]
      );
    return s === 'View' && device === 'xbox360' ? 'Back' : sources[s];
  }
  function physical(p, state) {
    const id = p.id,
      map = {},
      f = family(state.mode);
    function put(inputs, labels) {
      inputs.forEach((k, i) => {
        if (labels[i]) map[k] = labels[i];
      });
    }
    if (p.category === 'Guitars' && f === 'Guitars' && !p.custom) {
      put(frets, colors);
      put(['Up', 'Down', 'Start', 'View'], ['Strum up', 'Strum down', 'Start', 'Select']);
      const ps = p.info.match(/Frets G to O use ([\d, ]+)\. Strum (.+?)\. Start (\d+) joins\. Select (\d+)/);
      if (ps) {
        put(
          frets,
          ps[1].split(', ').map((n) => 'Button ' + n)
        );
        put(['Start', 'View'], ['Button ' + ps[3], 'Button ' + ps[4]]);
        const hits = ps[2].match(/\d+/g);
        put(['Up', 'Down'], hits ? hits.map((n) => 'Button ' + n) : ['Hat up', 'Hat down']);
      }
      if (id === 'gh-wii-elecom' || id === 'gh5-wii') {
        put(['Start', 'View'], ['Plus', 'Minus']);
        if (id === 'gh-wii-elecom') {
          put(
            frets,
            [4, 3, 2, 1, 7].map((n) => 'Button ' + n)
          );
          put(['Up', 'Down'], ['Hat up', 'Hat down']);
        }
      }
      if (id === 'gh-ps2-twin-usb') {
        put(
          [...frets, 'Start', 'View'],
          [6, 2, 1, 3, 4, 10, 9].map((n) => 'Button ' + n)
        );
        put(['Up', 'Down'], ['Hat up', 'Hat down']);
      }
      if (id === 'gh-ps2-xinput') {
        for (const k of frets) delete map[k];
        put(['RT', 'B', 'Y', 'A', 'X'], colors);
        map.View = 'Back';
      }
      if (id.startsWith('ghl-'))
        put([...frets, 'RB'], ['Black 1', 'Black 2', 'Black 3', 'White 1', 'White 2', 'White 3']);
      if (id.startsWith('rb3-pro-')) put(['Up', 'Down'], ['String 1', 'String 2']);
      if (id === 'crkd-pc') put(['View', 'Start', 'LT', 'Left'], ['View', 'Menu', 'Whammy', 'Tilt']);
      if (/^rb4-|^riff-|^crkd-(ps|xbox)/.test(id))
        put(['View', 'Start'], id.includes('ps') ? ['Share / Create', 'Options'] : ['View', 'Menu']);
    }
    if (p.category === 'Drums' && f === 'Drums' && !p.custom) {
      put(['B', 'Y', 'X', 'A', 'LB'], ['Red pad', 'Yellow pad', 'Blue pad', 'Green pad', 'Kick']);
      if (p.id.includes('five-drums') || p.id.startsWith('gh-drums-')) map.RB = 'Orange cymbal';
      else if (p.id.startsWith('crkd-')) map.RB = 'Kick 2';
      if (state.mode === 'pro') put(['LT', 'RT', 'R3'], ['Yellow cymbal', 'Blue cymbal', 'Green cymbal']);
    }
    if (f === 'Arcade' && id.startsWith('rb3-keys-'))
      put(['A', 'B', 'Y', 'X', 'LB', 'View'], ['Key 1', 'Key 3', 'Key 5', 'Key 6', 'Key 8', 'Overdrive']);
    if (f === 'Arcade' && id.startsWith('dj-'))
      put(['X', 'Y', 'LB', 'A', 'B'], ['Deck green', 'Deck red', 'Deck blue', 'Bottom face', 'Right face']);
    return map;
  }

  function seed(p, state) {
    const { mode, out } = state,
      id = p.id,
      f = family(mode),
      keysOut = out === 'keys',
      guitar = f === 'Guitars',
      drums = f === 'Drums',
      five = mode.startsWith('five'),
      classic = mode === 'four' || mode === 'five';
    const group = stock(state),
      ref = bindings[group];
    const section = guitar
      ? 'FiveFretGuitar'
      : drums
        ? 'FourLaneDrums'
        : five
          ? 'FiveLaneGamepad'
          : 'FourLaneGamepad';
    const game = [],
      menu = [];
    function add(list, key, input, options = {}) {
      const { act = key, pair = '', optional = false, prefer = '', title = label(key) } = options;
      const action = (list === menu || key === 'Start' ? 'Menu' : section) + '/' + act;
      const values = (ref[action] || []).filter((v) => (keysOut ? keys[v] || /^[a-z0-9]$/.test(v) : pads[v]));
      if (!values.length) {
        if (optional) return;
        throw new Error('Unknown target ' + group + ' ' + action);
      }
      const target = values.includes(prefer) ? prefer : values[0];
      const color = colors.find((c) => key.startsWith(c)) || '';
      list.push({ key, title, color, pair, action, input, target, values, optional });
    }
    const fretSources = id === 'gh-ps2-xinput' ? ['RT', 'B', 'Y', 'A', 'X'] : frets;
    let menuColors = guitar ? fretSources : ['A', 'B', 'Y', 'X', 'RB'];
    if (guitar) {
      colors.forEach((k, i) => add(game, k, fretSources[i], { pair: k }));
      add(game, 'StrumUp', 'Up', { pair: 'Up' });
      add(game, 'StrumDown', 'Down', { pair: 'Down' });
    } else if (drums) {
      drumPads.forEach((k, i) => add(game, k, ['B', 'Y', 'X', 'A'][i], { pair: k.replace('Pad', '') }));
      add(game, 'Kick', 'LB');
      if (id.startsWith('gh-drums-') || id.includes('five-drums'))
        add(game, 'GreenPad2', 'RB', { act: 'GreenPad', optional: true });
      if (id.startsWith('crkd-drums-')) add(game, 'Kick2', 'RB', { act: 'Kick', optional: true });
      if (mode === 'pro')
        ['Yellow', 'Blue', 'Green'].forEach((k, i) => add(game, k + 'Cymbal', ['LT', 'RT', 'R3'][i]));
    } else {
      let lanes = classic
        ? five
          ? ['LT', 'LB', 'X', 'RB', 'RT']
          : ['LT', 'LB', 'RB', 'RT']
        : five
          ? ['Left', 'Up', 'Right', 'Y', 'B']
          : ['Left', 'Up', 'Y', 'B'];
      if (sticks.includes(id)) lanes = five ? ['X', 'Y', 'A', 'RB', 'LB'] : ['X', 'Y', 'RB', 'LB'];
      if (id.startsWith('dj-')) lanes = ['X', 'Y', 'LB', 'A', 'B'];
      if (id.startsWith('rb3-keys-')) lanes = ['A', 'B', 'Y', 'X', 'LB'];
      lanes.slice(0, five ? 5 : 4).forEach((s, i) => {
        const alt = classic && i === 2 && five && !keysOut;
        add(game, 'Lane' + (i + 1), s, { pair: colors[i], act: alt ? 'Lane3Alt' : 'Lane' + (i + 1) });
      });
      if (five && !keysOut && !id.startsWith('dj-') && !id.startsWith('rb3-keys-'))
        add(game, 'Lane3Alt', sticks.includes(id) ? 'B' : classic ? 'Right' : 'X', {
          act: classic ? 'Lane3' : 'Lane3Alt',
          optional: true,
        });
    }
    add(game, 'Start', 'Start', { prefer: 'escape' });
    if (!drums) add(game, 'Power', 'View', { prefer: 'select' });
    if (guitar && id.startsWith('ghl-')) add(game, 'Power2', 'RB', { act: 'Power', optional: true });
    if (guitar && (mode === 'ro' || keysOut)) {
      add(game, 'Whammy', mode === 'ro' && !id.startsWith('rb3-pro-') ? 'LT' : '', { optional: true });
      if (!keysOut) add(game, 'Tilt', id === 'crkd-pc' ? 'Left' : '', { optional: true });
    }
    const extras = [];
    if (id.startsWith('rb3-pro-') && guitar)
      extras.push(
        ['StrumUp', 'RB', 'String 3'],
        ['StrumDown', 'LT', 'String 4'],
        ['StrumUp', 'RT', 'String 5'],
        ['StrumDown', 'L3', 'String 6']
      );
    if (id.startsWith('rb3-keys-') && f === 'Arcade')
      [13, 15, 17, 18, 20]
        .slice(0, five ? 5 : 4)
        .forEach((n, i) => extras.push(['Lane' + (i + 1), ['RB', 'LT', 'RT', 'L3', 'R3'][i], 'Key ' + n]));
    if (id.startsWith('dj-') && f === 'Arcade')
      ['green', 'red', 'blue'].forEach((c, i) =>
        extras.push(['Lane' + (i + 1), ['RB', 'LT', 'RT'][i], 'Other deck ' + c])
      );
    if (/^(rb-|rb4-|riff-|santroller-rb)/.test(id) && guitar)
      colors.forEach((c, i) => extras.push([c, '', 'Solo ' + c.toLowerCase()]));
    for (const [n, [key, input, title]] of extras.entries()) {
      const original = game.find((row) => row.key === key);
      game.push({ ...original, key: 'extra' + n, title, pair: '', input, optional: true });
    }
    for (const key of ['SpeedUp', 'SpeedDown', 'ResetSection']) add(game, key, '', { optional: true });
    colors.forEach((k, i) => add(menu, k, menuColors[i], { optional: i > 1 }));
    for (const k of ['Up', 'Down', 'Left', 'Right', 'Start', 'Select']) {
      const prefer =
        k === 'Start'
          ? 'escape'
          : guitar && k === 'Up'
            ? 'rightShift'
            : guitar && k === 'Down'
              ? 'rightCtrl'
              : '';
      const unused =
        guitar &&
        ['Left', 'Right'].includes(k) &&
        (id.startsWith('gh-ps2-') || ['gh5-wii', 'gh-wii-elecom'].includes(id));
      add(menu, k, unused ? '' : k === 'Select' ? 'View' : k, {
        optional: ['Left', 'Right', 'Select'].includes(k),
        prefer,
      });
    }
    for (const k of ['JumpUp', 'JumpDown', 'JumpStart', 'JumpEnd', 'HoldToJump'])
      add(menu, k, '', { optional: true });
    const namesBySource = physical(p, state);
    for (const r of game.filter((r) => r.key.startsWith('extra') && r.input))
      namesBySource[r.input] = r.title;
    return { game, menu, group, namesBySource };
  }
  const slot = (s) => s.mode + '-' + s.out;
  function edits(s) {
    return (s.layouts[slot(s)] ??= { game: {}, menu: {}, labels: {} });
  }
  function get(p, s) {
    if (p.ref) throw new Error('No Steam controller source in this output mode.');
    const rows = seed(p, s),
      e = edits(s);
    Object.assign(rows.namesBySource, e.labels);
    for (const set of ['game', 'menu'])
      for (const r of rows[set]) {
        const override = e[set][r.key];
        if (override) {
          if (Object.hasOwn(override, 'input')) r.input = override.input;
          if (r.values.includes(override.target)) r.target = override.target;
        }
        r.physical = r.input ? rows.namesBySource[r.input] || sourceName(r.input, s.device) : '';
        r.output = s.out === 'pad' ? sources[pads[r.target]] : keyName(r.target);
        r.binding =
          s.out === 'pad'
            ? 'xinput_button ' + xinput[pads[r.target]]
            : 'key_press ' + (keys[r.target] || r.target.toUpperCase());
      }
    const errors = [];
    for (const set of ['game', 'menu']) {
      const seen = new Map();
      const title = set === 'game' ? 'Gameplay' : 'Menu';
      for (const r of rows[set]) {
        if (!r.input) {
          if (!r.optional) errors.push(title + ' needs an input for ' + r.title + '.');
          continue;
        }
        if (!Object.hasOwn(sources, r.input)) throw new Error('Invalid input');
        if (seen.has(r.input)) {
          const prev = seen.get(r.input);
          prev.conflict = r.conflict = true;
          errors.push(
            title + ' uses ' + sources[r.input] + ' for both ' + prev.title + ' and ' + r.title + '.'
          );
        }
        seen.set(r.input, r);
      }
    }
    const gameMap = new Map(rows.game.filter((r) => r.input).map((r) => [r.input, r.binding]));
    const inGame = new Set(rows.game.filter((r) => r.input).map((r) => r.target));
    const menuMap = new Map(rows.menu.filter((r) => r.input).map((r) => [r.input, r.binding]));
    const inMenu = new Set(rows.menu.filter((r) => r.input).map((r) => r.target));
    const split =
      rows.menu.some(
        (r) => r.input && (gameMap.has(r.input) ? gameMap.get(r.input) !== r.binding : inGame.has(r.target))
      ) || rows.game.some((r) => r.input && !menuMap.has(r.input) && inMenu.has(r.target));
    return { ...rows, errors, split };
  }
  function edit(p, s, set, key, patch, link = false) {
    const m = get(p, s),
      e = edits(s),
      r = m[set].find((a) => a.key === key);
    if (
      !r ||
      (patch.input && !Object.hasOwn(sources, patch.input)) ||
      (patch.target && !r.values.includes(patch.target))
    )
      throw new Error('Invalid mapping');
    e[set][key] = { ...e[set][key], ...patch };
    if (!link || !Object.hasOwn(patch, 'input')) return;
    const other = set === 'game' ? 'menu' : 'game';
    const pair = m[other].find((a) => (set === 'game' ? a.key === r.pair : a.pair === key));
    if (pair) e[other][pair.key] = { ...e[other][pair.key], input: patch.input };
  }
  function changes(p, s) {
    const m = get(p, s);
    return m.game
      .filter((r) => r.pair)
      .map((r) => [r, m.menu.find((a) => a.key === r.pair)])
      .filter(([a, b]) => b && a.input !== b.input);
  }
  function sendName(key, s) {
    return s.out === 'keys' ? keyName(key) : sources[pads[key]];
  }
  function simulate(rows, pressed) {
    return rows.filter((r) => r.input && pressed.has(r.input));
  }
  const xinput = {
    A: 'A',
    B: 'B',
    X: 'X',
    Y: 'Y',
    Up: 'DPAD_UP',
    Down: 'DPAD_DOWN',
    Left: 'DPAD_LEFT',
    Right: 'DPAD_RIGHT',
    LB: 'shoulder_left',
    RB: 'shoulder_right',
    Start: 'start',
    View: 'select',
    LT: 'TRIGGER_LEFT',
    RT: 'TRIGGER_RIGHT',
    L3: 'JOYSTICK_LEFT',
    R3: 'JOYSTICK_RIGHT',
  };
  const defs = [
    [0, 'button_diamond', 'four_buttons', { A: 'button_a', B: 'button_b', X: 'button_x', Y: 'button_y' }],
    [
      7,
      'switch',
      'switches',
      { Start: 'button_escape', View: 'button_menu', LB: 'left_bumper', RB: 'right_bumper' },
    ],
    [9, 'dpad', 'dpad', { Up: 'dpad_north', Down: 'dpad_south', Left: 'dpad_west', Right: 'dpad_east' }],
    [4, 'left_trigger', 'trigger', { LT: 'edge' }],
    [5, 'right_trigger', 'trigger', { RT: 'edge' }],
    [3, 'joystick', 'dpad', { L3: 'click' }],
    [8, 'right_joystick', 'dpad', { R3: 'click' }],
  ];
  function safe(s) {
    return String(s)
      .replace(/[\x00-\x1f"\\]/g, ' ')
      .slice(0, 120);
  }
  function kv(key, val, depth = 0) {
    const pad = '\t'.repeat(depth),
      head = pad + '"' + safe(key) + '"';
    if (typeof val !== 'object') return head + '\t\t"' + safe(val) + '"\n';
    const entries = Array.isArray(val) ? val : Object.entries(val);
    return head + '\n' + pad + '{\n' + entries.map(([k, v]) => kv(k, v, depth + 1)).join('') + pad + '}\n';
  }
  function vdf(p, s) {
    const m = get(p, s);
    if (m.errors.length) throw new Error(m.errors.join(' '));
    const active = (rows) => Object.fromEntries(rows.filter((r) => r.input).map((r) => [r.input, r]));
    const sets = m.split ? [active(m.menu), active(m.game)] : [{ ...active(m.menu), ...active(m.game) }];
    const root = [
      ['version', 3],
      ['game', '4452700'],
      ['title', 'FretDesk ' + p.name + ' - ' + modes[s.mode]],
      [
        'description',
        m.split
          ? 'Start in Menu. Hold the assigned Start control to switch between Menu and Gameplay.'
          : 'One layout for menus and gameplay. Verify each input in Steam.',
      ],
      ['controller_type', 'controller_' + s.device],
    ];
    if (m.split)
      root.push([
        'actions',
        { Default: { title: 'Menu', legacy_set: 1 }, Preset_1000001: { title: 'Gameplay', legacy_set: 1 } },
      ]);
    const presets = [];
    sets.forEach((set, i) => {
      const refs = {};
      for (const [n, source, mode, fields] of defs) {
        const id = n + i * 10,
          inputs = {},
          group = { id, mode, inputs };
        for (const [logical, button] of Object.entries(fields)) {
          const r = set[logical];
          if (!r) continue;
          const pass = mode === 'trigger' && r.binding === 'xinput_button ' + xinput[logical];
          if (pass) group.settings = { output_trigger: logical === 'LT' ? 1 : 2 };
          const activators = { Full_Press: { bindings: { binding: r.binding } } };
          if (m.split && r.key === 'Start')
            activators.Long_Press = {
              bindings: { binding: 'controller_action CHANGE_PRESET ' + (2 - i) + ' 1 1' },
            };
          inputs[pass ? 'click' : button] = { activators };
        }
        if (Object.keys(inputs).length) {
          root.push(['group', group]);
          refs[id] = source + ' active';
        }
      }
      presets.push([
        'preset',
        { id: i, name: i ? 'Preset_1000001' : 'Default', group_source_bindings: refs },
      ]);
    });
    return kv('controller_mappings', [...root, ...presets]);
  }
  const describe = (p) =>
    p.ref === 'midi'
      ? 'This output sends MIDI notes. Steam Input needs controller buttons. The notes below are a reference only.'
      : p.ref === 'keyboard'
        ? 'This device already sends keystrokes. Steam Input can send keys from a controller, but it cannot rebind a physical keyboard.'
        : 'Only use this draft if Steam lists the controller and reports separate presses for all required controls.';
  function notes(p, s) {
    const lines = ['FretDesk Steam Input 1.0.0', 'STAGE TOUR (4452700)', p.name, p.usb, describe(p)];
    if (p.ref) return lines.concat(['', p.info, '', 'No Steam layout for this source.']).join('\r\n');
    const m = get(p, s);
    lines.push(
      devices[s.device] + '   /   ' + modes[s.mode] + '   /   ' + (s.out === 'keys' ? 'Keyboard' : 'Gamepad'),
      'Binding reference   ' + m.group,
      '',
      ...m.errors,
      'With the game closed, note the current per-game override and layout. In Steam, open STAGE TOUR > Properties > Controller. Enable Steam Input for this game only.',
      'Use Test Device Inputs to check what Steam calls each physical control. Raw USB numbers are hints. Correct the Steam input column before using these assignments.',
      'In Controller Layout > Edit Layout, bind the listed Steam inputs to the game outputs. Remove any conflicting commands. Use one regular press per control. Do not add repeat or toggle.',
      m.split
        ? 'Use two action sets. Start in Menu. In each set, a tap of its Start control sends Start and a long press switches to the other set. Switch manually before playing and after the song.'
        : 'Use one set. Both tables can share it.',
      s.out === 'keys'
        ? 'Use keyboard join and select the matching part. Keep outputs keyboard-only. All keyboard players share the same keys.'
        : 'Match the stock scheme and part. A gamepad is not guaranteed to receive an instrument role.',
      '',
      'Action | Physical control (check) | Steam input (standard position) | Send'
    );
    for (const set of ['menu', 'game']) {
      lines.push('', set === 'game' ? 'GAMEPLAY' : 'MENU');
      for (const r of m[set])
        if (r.input) lines.push([r.title, r.physical, sources[r.input], r.output].join(' | '));
    }
    lines.push(
      '',
      'Original profile notes for comparison only',
      p.info,
      '',
      'Only controls listed above are assigned. Check join, each lane, held notes, chords and both strums or kick in solo Practice. Check for doubled presses. Restore the previous layout and per-game override to undo.',
      'Offline draft only. No game, Steam configuration or device has been changed.'
    );
    return lines.join('\r\n');
  }
  function validateDraft(value) {
    if (!value || value.format !== 'FretDesk-Steam-1')
      throw new Error('Choose a FretDesk Steam Input JSON draft.');
    const s = value.state;
    if (
      !s ||
      !Object.hasOwn(devices, s.device) ||
      !Object.hasOwn(modes, s.mode) ||
      !['pad', 'keys'].includes(s.out)
    )
      throw new Error('Invalid controller, mode or output.');
    let p = Object.hasOwn(byID, s.id) ? byID[s.id] : null;
    if (!p && typeof s.id === 'string' && /^custom-[a-z0-9-]{1,48}$/.test(s.id) && value.custom) {
      const c = value.custom;
      if (
        typeof c.name !== 'string' ||
        !c.name.trim() ||
        c.name.length > 72 ||
        typeof c.usb !== 'string' ||
        !/^([0-9a-f]{4}:[0-9a-f]{4})?$/i.test(c.usb)
      )
        throw new Error('Invalid custom controller.');
      p = {
        id: s.id,
        name: safe(c.name),
        usb: c.usb,
        category: family(s.mode),
        custom: true,
        ref: '',
        info: 'Verify the logical inputs on this controller in Steam.',
      };
    }
    if (!p || p.ref) throw new Error('This profile cannot use Steam Input.');
    const clean = { id: p.id, device: s.device, mode: s.mode, out: s.out, layouts: {} };
    for (const [slotName, e] of Object.entries(s.layouts || {})) {
      const [mode, out] = slotName.split('-');
      if (
        slotName !== mode + '-' + out ||
        !Object.hasOwn(modes, mode) ||
        !['pad', 'keys'].includes(out) ||
        (mode === 'pro' && out !== 'keys')
      )
        throw new Error('Invalid draft mode.');
      const context = { ...clean, mode, out };
      const rows = seed(p, context),
        target = edits(context);
      for (const [k, v] of Object.entries(e.labels || {})) {
        if (!Object.hasOwn(sources, k) || typeof v !== 'string' || v.length > 48)
          throw new Error('Invalid label.');
        target.labels[k] = safe(v);
      }
      for (const set of ['game', 'menu'])
        for (const [k, v] of Object.entries(e[set] || {})) {
          const r = rows[set].find((a) => a.key === k);
          if (
            !r ||
            typeof v !== 'object' ||
            !v ||
            ('input' in v && v.input !== '' && !Object.hasOwn(sources, v.input)) ||
            ('target' in v && !r.values.includes(v.target))
          )
            throw new Error('Invalid binding in draft.');
          target[set][k] = {};
          if ('input' in v) target[set][k].input = v.input;
          if ('target' in v) target[set][k].target = v.target;
        }
    }
    if (s.mode === 'pro' && s.out !== 'keys') throw new Error('Cymbals require keyboard output.');
    return { p, state: clean };
  }
  return {
    profiles,
    bindings,
    devices,
    modes,
    sources,
    pads,
    keys,
    defaults,
    family,
    sourceName,
    get,
    edit,
    edits,
    slot,
    changes,
    sendName,
    simulate,
    vdf,
    notes,
    describe,
    validateDraft,
    stock,
    colors,
    byID,
    defs,
  };
}
if (typeof module !== 'undefined') module.exports = createMapper;
