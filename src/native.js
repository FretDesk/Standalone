'use strict';
function createNative(M) {
  const modes = {
    guitar: 'Five-fret guitar',
    four: 'Arcade 4',
    five: 'Arcade 5',
    drums: 'Drums',
    pro: 'Drums + cymbals',
  };
  function modesFor(kind) {
    const allowed = {
      drumusb: ['drums', 'pro'],
      drumxi: ['drums', 'pro'],
      hid: ['guitar'],
      proxi: ['guitar'],
      gip: ['guitar', 'drums', 'pro'],
      arcusb: ['five', 'four'],
      arcxi: ['five', 'four'],
      djxi: ['five', 'four'],
      midi: ['pro', 'drums'],
    }[kind];
    return allowed ? Object.fromEntries(allowed.map((k) => [k, modes[k]])) : modes;
  }
  function compatible(kind, mode) {
    const legal = modesFor(kind);
    return Object.hasOwn(legal, mode) ? mode : Object.keys(legal)[0];
  }
  const kinds = {
    joy: 'Windows joystick',
    xi: 'XInput controller',
    hid: 'USB guitar · HID',
    gip: 'Xbox · GameInput',
    proxi: 'Pro Guitar · XInput',
    drumusb: 'Rock Band drums · USB',
    drumxi: 'Rock Band drums · XInput',
    arcusb: 'Pro Keys / DJ · USB',
    arcxi: 'Pro Keys · XInput',
    djxi: 'Turntable · XInput',
    midi: 'MIDI kit',
    key: 'Keyboard',
  };
  const guitarButtons = {
    Green: 'Green',
    Red: 'Red',
    Yellow: 'Yellow',
    Blue: 'Blue',
    Orange: 'Orange',
    White3: 'White 3',
    Start: 'Start',
    Select: 'Select',
    Up: 'Strum up',
    Down: 'Strum down',
    Left: 'Left',
    Right: 'Right',
    Whammy: 'Whammy',
    Tilt: 'Tilt',
    ...Object.fromEntries(M.colors.map((c) => ['Solo' + c, 'Solo ' + c])),
  };
  const direct = [
    'gh-ps3',
    'gh5-ps',
    'ghwt-pc',
    'rb-ps3',
    'rb-wii',
    'rb4-ps4',
    'riff-ps',
    'crkd-ps',
    'guitar-praise',
    'ghl-ps3',
    'ghl-ps4',
    'rb3-pro-ps3',
    'rb3-pro-wii',
  ];
  const gameKeys = {
    Green: 'Digit1',
    Red: 'Digit2',
    Yellow: 'Digit3',
    Blue: 'Digit4',
    Orange: 'Digit5',
    StrumUp: 'ShiftRight',
    StrumDown: 'ControlRight',
    Start: 'Escape',
    Power: 'PageDown',
    Whammy: 'Slash',
    Tilt: 'PageDown',
  };
  const label = {
    StrumUp: 'Strum up',
    StrumDown: 'Strum down',
    RedPad: 'Red pad',
    YellowPad: 'Yellow pad',
    BluePad: 'Blue pad',
    GreenPad: 'Green pad',
    YellowCymbal: 'Yellow cymbal',
    BlueCymbal: 'Blue cymbal',
    GreenCymbal: 'Green cymbal',
    SpeedDown: 'Slow down',
    SpeedUp: 'Speed up',
    ResetSection: 'Reset section',
    Power: 'Power',
    Tilt: 'Tilt → Power',
    JumpUp: 'Jump up',
    JumpDown: 'Jump down',
  };
  const keys = Object.fromEntries([
    ...Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ', (v) => ['Key' + v, v]),
    ...Array.from('1234567890', (v) => ['Digit' + v, v]),
    ...Array.from({ length: 8 }, (_, i) => ['F' + (i + 1), 'F' + (i + 1)]),
    ...Object.entries({
      Slash: '/',
      Semicolon: ';',
      Minus: '-',
      Equal: '=',
      Period: '.',
      Comma: ',',
      Backslash: '\\',
      BracketLeft: '[',
      BracketRight: ']',
      AltLeft: 'Left Alt',
      ShiftRight: 'Right Shift',
      ControlRight: 'Right Ctrl',
      ShiftLeft: 'Left Shift',
      Space: 'Space',
      Tab: 'Tab',
      Escape: 'Esc',
      Backspace: 'Backspace',
      Enter: 'Enter',
      ArrowLeft: 'Left arrow',
      ArrowUp: 'Up arrow',
      ArrowRight: 'Right arrow',
      ArrowDown: 'Down arrow',
      PageUp: 'Page Up',
      PageDown: 'Page Down',
      Home: 'Home',
      End: 'End',
    }),
  ]);
  const arcade = {
    ...Object.fromEntries(Array.from({ length: 25 }, (_, n) => ['Piano' + (n + 1), 'Key ' + (n + 1)])),
    LeftGreen: 'Left green',
    LeftRed: 'Left red',
    LeftBlue: 'Left blue',
    RightGreen: 'Right green',
    RightRed: 'Right red',
    RightBlue: 'Right blue',
    Start: 'Start',
    View: 'Back',
    Power: 'Overdrive',
    Up: 'Up',
    Down: 'Down',
    Left: 'Left',
    Right: 'Right',
    A: 'South',
    B: 'East',
  };
  const sources = {
    arcusb: arcade,
    arcxi: arcade,
    djxi: arcade,
    gip: {
      ...guitarButtons,
      Up: 'D-pad up',
      Down: 'D-pad down',
      RedPad: 'Red pad',
      YellowPad: 'Yellow pad',
      BluePad: 'Blue pad',
      GreenPad: 'Green pad',
      Kick: 'Kick',
      Kick2: 'Kick 2',
      YellowCymbal: 'Yellow cymbal',
      BlueCymbal: 'Blue cymbal',
      GreenCymbal: 'Green cymbal',
    },
    hid: guitarButtons,
    proxi: guitarButtons,
    key: keys,
    joy: Object.fromEntries([
      ...Array.from({ length: 32 }, (_, i) => ['J' + (i + 1), 'Button ' + (i + 1)]),
      ...['Up', 'Down', 'Left', 'Right'].map((s) => ['Hat' + s, 'Hat ' + s]),
      ...Array.from('XYZRUV').flatMap((a) => ['+', '-'].map((d) => [a + d, a + ' axis ' + d])),
    ]),
    xi: {
      ...M.sources,
      ...Object.fromEntries(
        ['LX', 'LY', 'RX', 'RY'].flatMap((a) => ['+', '-'].map((d) => [a + d, a + ' axis ' + d]))
      ),
    },
    midi: Object.fromEntries(Array.from({ length: 128 }, (_, i) => ['N' + i, 'Note ' + i])),
  };
  for (const k of ['drumusb', 'drumxi'])
    sources[k] = Object.fromEntries(
      [
        'Up',
        'Down',
        'Left',
        'Right',
        'Start',
        'Select',
        'Red',
        'Green',
        'Blue',
        'Yellow',
        'RedPad',
        'YellowPad',
        'BluePad',
        'GreenPad',
        'Kick',
        'Kick2',
        'YellowCymbal',
        'BlueCymbal',
        'GreenCymbal',
      ].map((k) => [k, sources.gip[k]])
    );
  const keyName = (v) => keys[v] || v;
  const idIsDrum = (id) => ['rb-drums-ps3', 'rb-drums-wii', 'rb4-drums-ps4'].includes(id);
  function defaults(p) {
    const kind =
      p.ref === 'midi'
        ? 'midi'
        : p.ref === 'keyboard'
          ? 'key'
          : direct.includes(p.id)
            ? 'hid'
            : p.id === 'rb3-pro-360'
              ? 'proxi'
              : idIsDrum(p.id)
                ? 'drumusb'
                : p.id === 'rb-drums-360'
                  ? 'drumxi'
                  : [
                        'rb4-xbox',
                        'riff-xbox',
                        'crkd-xbox',
                        'ghl-xb1',
                        'rb4-drums-xbox',
                        'crkd-drums-xbox',
                      ].includes(p.id)
                    ? 'gip'
                    : p.id === 'rb3-keys-360'
                      ? 'arcxi'
                      : p.id === 'dj-360'
                        ? 'djxi'
                        : /^rb3-keys-|^dj-ps3/.test(p.id)
                          ? 'arcusb'
                          : /-(360|xb1|xbox|xinput)$|^crkd-pc$|^arcade-(hori|8bitdo|xinput)/.test(p.id)
                            ? 'xi'
                            : 'joy';
    const mode =
      p.category === 'Guitars'
        ? 'guitar'
        : p.category === 'Arcade'
          ? p.id === 'arcade-taikoller'
            ? 'four'
            : 'five'
          : p.ref === 'midi'
            ? 'pro'
            : 'drums';
    return { id: p.id, kind, mode, layouts: {} };
  }
  function targets(mode, scheme) {
    const guitar = mode === 'guitar';
    const jam = guitar && scheme !== 'default';
    const menu = {
      Green: 'Digit1',
      Red: 'Digit2',
      Yellow: 'Digit3',
      Blue: 'Digit4',
      Orange: 'Digit5',
      Up: guitar ? 'ShiftRight' : 'ArrowUp',
      Down: guitar ? 'ControlRight' : 'ArrowDown',
      Left: 'ArrowLeft',
      Right: 'ArrowRight',
      Start: 'Escape',
      Select: jam ? 'PageDown' : 'Backspace',
      JumpUp: jam ? 'KeyL' : 'PageUp',
      JumpDown: jam ? 'KeyM' : 'PageDown',
    };
    if (!jam) Object.assign(menu, { JumpStart: 'Home', JumpEnd: 'End', HoldToJump: 'AltLeft' });
    let game;
    if (guitar) game = { ...gameKeys };
    else if (mode === 'drums' || mode === 'pro') {
      game = { RedPad: 'KeyA', YellowPad: 'KeyS', BluePad: 'KeyD', GreenPad: 'KeyF', Kick: 'Space' };
      if (mode === 'pro')
        Object.assign(game, { YellowCymbal: 'KeyW', BlueCymbal: 'KeyE', GreenCymbal: 'KeyR' });
      game.Start = 'Escape';
    } else {
      game =
        mode === 'five'
          ? { Lane1: 'Digit1', Lane2: 'Digit2', Lane3: 'Digit3', Lane4: 'Digit4', Lane5: 'Digit5' }
          : { Lane1: 'KeyD', Lane2: 'KeyF', Lane3: 'KeyJ', Lane4: 'KeyK' };
      Object.assign(game, { Start: 'Escape', Power: 'Space' });
    }
    Object.assign(game, {
      SpeedDown: 'ArrowLeft',
      SpeedUp: 'ArrowRight',
      ResetSection: guitar ? (jam ? 'PageDown' : 'Backspace') : 'Backslash',
    });
    return { game, menu };
  }
  function midiPads(id) {
    const ro = id.includes('roland'),
      yam = id.includes('yamaha'),
      dt = id.endsWith('502'),
      basic = /td0?1$|td02$/.test(id);
    const rims = /td17$|td25$|td27$|alesis/.test(id);
    const note = (...notes) => notes.map((n) => 'N' + n);
    return {
      Kick: dt ? note(36, 35) : note(36),
      RedPad: dt
        ? note(38, 40, 37, 31, 34, 27)
        : basic || id.includes('alesis')
          ? note(38, 40)
          : id.endsWith('25')
            ? note(38, 40, 37, 23)
            : note(38, 40, 37),
      YellowPad: rims ? note(48, 50) : note(48),
      BluePad: rims ? note(45, 47) : note(yam ? 47 : 45),
      GreenPad: rims ? note(43, 58) : note(43),
      YellowCymbal: ro ? note(42, 46, 22, 26, 44) : yam ? note(42, 46, 44, 83) : note(42, 46, 23, 44, 21),
      BlueCymbal: dt ? note(51, 52, 53) : ro ? (basic ? note(51, 59) : note(51, 53, 59)) : note(51),
      GreenCymbal: dt ? note(49, 55, 59) : ro ? note(49, 55, 57, 52) : yam ? note(49) : note(49, 57),
    };
  }
  const paired = {
    Green: 'Green',
    Red: 'Red',
    Yellow: 'Yellow',
    Blue: 'Blue',
    Orange: 'Orange',
    StrumUp: 'Up',
    StrumDown: 'Down',
    Start: 'Start',
    Power: 'Select',
    RedPad: 'Red',
    YellowPad: 'Yellow',
    BluePad: 'Blue',
    GreenPad: 'Green',
    Lane1: 'Green',
    Lane2: 'Red',
    Lane3: 'Yellow',
    Lane4: 'Blue',
    Lane5: 'Orange',
  };
  const slot = (s) => s.kind + '-' + s.mode;
  function seed(p, s) {
    const { mode, kind } = s,
      id = p.id,
      t = targets(mode, s.scheme),
      g = {},
      m = {},
      raw = kind === 'joy',
      guitar = mode === 'guitar';
    const add = (k, v) => (g[k] = v ? (Array.isArray(v) ? v : [v]) : []);
    function frets(a, up, down, start, sel) {
      M.colors.forEach((c, i) => add(c, a[i]));
      add('StrumUp', up);
      add('StrumDown', down);
      add('Start', start);
      add('Power', sel);
    }
    if (kind === 'key') {
      for (const [k, v] of Object.entries(t.game))
        if (!['Tilt', 'ResetSection'].includes(k) || (k === 'ResetSection' && !guitar)) add(k, v);
      for (const [k, v] of Object.entries(t.menu)) m[k] = [v];
      if (id === 'arcade-popoller' || id === 'arcade-taikoller') {
        const layout = id.endsWith('popoller') ? (mode === 'four' ? 'SDFG' : 'ZXCVB') : 'DFJK';
        [...layout].forEach((v, i) => add('Lane' + (i + 1), 'Key' + v));
        add('Power', id.endsWith('popoller') ? (mode === 'four' ? 'KeyZ' : 'KeyG') : 'KeyE');
      }
    } else if (['gip', 'drumusb', 'drumxi'].includes(kind) && (mode === 'drums' || mode === 'pro')) {
      for (const k of [
        'RedPad',
        'YellowPad',
        'BluePad',
        'GreenPad',
        'Start',
        'YellowCymbal',
        'BlueCymbal',
        'GreenCymbal',
      ])
        add(k, k);
      add('Kick', ['Kick', 'Kick2']);
      if (mode === 'drums')
        for (const c of ['Yellow', 'Blue', 'Green']) add(c + 'Pad', [c + 'Pad', c + 'Cymbal']);
    } else if (kind === 'hid' || kind === 'proxi' || kind === 'gip') {
      const primary = M.colors.map((c) =>
        ['rb-ps3', 'rb-wii', 'rb4-ps4', 'riff-ps', 'crkd-ps', 'riff-xbox', 'rb4-xbox', 'crkd-xbox'].includes(
          id
        )
          ? [c, 'Solo' + c]
          : c
      );
      frets(primary, 'Up', 'Down', 'Start', id.startsWith('ghl-') ? ['Select', 'White3'] : 'Select');
      if (!id.startsWith('rb3-pro-')) add('Whammy', 'Whammy');
      if (kind !== 'proxi') add('Tilt', 'Tilt');
    } else if (['arcxi', 'arcusb', 'djxi'].includes(kind)) {
      const dj = kind === 'djxi' || (kind === 'arcusb' && id.startsWith('dj-'));
      const lanes = dj
        ? [['LeftGreen', 'RightGreen'], ['LeftRed', 'RightRed'], ['LeftBlue', 'RightBlue'], 'A', 'B']
        : [1, 3, 5, 6, 8].map((n) => ['Piano' + n, 'Piano' + (n + 12)]);
      lanes.forEach((v, i) => add('Lane' + (i + 1), v));
      add('Power', dj ? 'View' : 'Power');
      add('Start', 'Start');
    } else if (kind === 'midi') {
      const pads = midiPads(id);
      for (const key of Object.keys(t.game)) if (pads[key]) add(key, pads[key]);
    } else if (guitar) {
      if (!raw) {
        frets(
          id === 'gh-ps2-xinput' ? ['RT', 'B', 'Y', 'A', 'X'] : ['A', 'B', 'Y', 'X', 'LB'],
          'Up',
          'Down',
          'Start',
          'View'
        );
        if (id === 'crkd-pc') {
          add('Whammy', 'LT');
          add('Tilt', 'Left');
        }
        if (id === 'gh-ps2-xinput') add('Whammy', 'LY+');
        if (id.startsWith('ghl-')) {
          add('Power', ['View', 'RB']);
          add('StrumUp', ['Up', 'LY+']);
          add('StrumDown', ['Down', 'LY-']);
          add('Whammy', 'RY+');
          add('Tilt', 'RX+');
        }
        if (['gh-360', 'gh5-360', 'rb-360', 'santroller-gh', 'santroller-rb', 'rcm-usb'].includes(id)) {
          add('Whammy', 'RX+');
          add('Tilt', 'RY+');
        }
      } else if (id === 'gh-wii-elecom')
        frets(['J4', 'J3', 'J2', 'J1', 'J7'], 'HatUp', 'HatDown', 'J10', 'J9');
      else if (id.startsWith('gh-ps2-') && id !== 'gh-ps2-xinput') {
        const names = M.get(p, M.defaults(p)).namesBySource;
        const code = (k) =>
          names[k].replace('Button ', 'J').replace('Hat up', 'HatUp').replace('Hat down', 'HatDown');
        frets(['A', 'B', 'Y', 'X', 'LB'].map(code), code('Up'), code('Down'), code('Start'), code('View'));
        if (id === 'gh-ps2-twin-usb') add('Whammy', ['Y+', 'Y-']);
      } else if (id === 'gh5-wii') {
        frets(['J1', 'J2', 'J3', 'J4', 'J5'], ['J13', 'HatUp'], ['J14', 'HatDown'], 'J8', 'J7');
        add('Whammy', ['Z+', 'Z-']);
      } else if (['gh-ps3', 'gh5-ps', 'ghwt-pc'].includes(id)) {
        frets(['J2', 'J3', 'J1', 'J4', 'J5'], 'HatUp', 'HatDown', 'J10', 'J9');
      } else if (id === 'rb-ps3' || id === 'rb-wii') {
        frets(['J2', 'J3', 'J4', 'J1', 'J5'], 'HatUp', 'HatDown', 'J10', 'J9');
      } else if (id === 'santroller-rb') {
        frets(
          [1, 2, 3, 4, 5].map((n) => ['J' + n, 'J' + (n + 5)]),
          'HatUp',
          'HatDown',
          'J12',
          'J11'
        );
      } else {
        // A starting order only. The learn wizard replaces this with the device's actual signals.
        frets(['J1', 'J2', 'J3', 'J4', 'J5'], 'HatUp', 'HatDown', 'J8', 'J7');
        if (id.startsWith('ghl-')) add('Power', ['J6', 'J7']);
      }
    } else if (mode === 'drums' || mode === 'pro') {
      [
        'RedPad',
        'YellowPad',
        'BluePad',
        'GreenPad',
        'Kick',
        'Start',
        'YellowCymbal',
        'BlueCymbal',
        'GreenCymbal',
      ].forEach((k, i) =>
        add(
          k,
          (raw
            ? ['J2', 'J4', 'J3', 'J1', 'J5', 'J8', 'J9', 'J10', 'J11']
            : ['B', 'Y', 'X', 'A', 'LB', 'Start', 'LT', 'RT', 'R3'])[i]
        )
      );
      if (
        raw &&
        [
          'rb-drums-ps3',
          'rb-drums-wii',
          'rb4-drums-ps4',
          'crkd-drums-ps',
          'ps5-four-lane',
          'gh-drums-ps',
        ].includes(id)
      ) {
        add('RedPad', 'J3');
        add('YellowPad', 'J4');
        add('BluePad', 'J1');
        add('GreenPad', 'J2');
        add('Start', 'J10');
      }
      if (raw && id === 'santroller-drums') {
        add('Kick', ['J7', 'J8']);
        add('Start', 'J10');
      }
      if (raw && id === 'santroller-five-drums') {
        add('RedPad', 'J2');
        add('YellowPad', 'J3');
        add('BluePad', 'J4');
        add('GreenPad', ['J1', 'J5']);
        add('Kick', 'J6');
      } else if (id.includes('five-drums') || id.startsWith('gh-drums-')) g.GreenPad.push(raw ? 'J6' : 'RB');
      if (id.startsWith('crkd-drums')) g.Kick.push(raw ? 'J6' : 'RB');
      if (raw && g.Start.includes('J10')) add('BlueCymbal', 'J12');
    } else {
      let lane = raw
        ? ['J1', 'J2', 'J3', 'J4', 'J5']
        : mode === 'four'
          ? ['LT', 'LB', 'RB', 'RT']
          : ['LT', 'LB', ['X', 'Right'], 'RB', 'RT'];
      if (id.startsWith('rb3-keys-') && raw) lane = [1, 3, 5, 6, 8].map((i) => ['J' + i, 'J' + (i + 12)]);
      if (id.startsWith('dj-') && !raw) lane = ['X', 'Y', 'LB', 'A', 'B'];
      if ((id === 'arcade-8bitdo-stick' || id === 'arcade-hori-alpha') && !raw)
        lane = mode === 'five' ? ['X', 'Y', ['A', 'B'], 'RB', 'LB'] : ['X', 'Y', 'RB', 'LB'];
      const ps = raw && ['arcade-dualshock4', 'arcade-dualsense'].includes(id);
      if (ps)
        lane = mode === 'five' ? ['J7', 'J5', ['J1', 'HatRight'], 'J6', 'J8'] : ['J7', 'J5', 'J6', 'J8'];
      lane.forEach((v, i) => add('Lane' + (i + 1), v));
      add('Start', raw ? (id.startsWith('rb3-keys-') ? 'J26' : 'J8') : 'Start');
      add('Power', raw ? (id.startsWith('rb3-keys-') ? 'J27' : 'J7') : 'View');
      if (ps) {
        add('Power', 'J9');
        add('Start', 'J10');
      }
    }
    const build = (set, origin) =>
      Object.fromEntries(Object.keys(t[set]).map((k) => [k, [...(origin[k] || [])]]));
    if (kind !== 'key') {
      for (const [key, menuKey] of Object.entries(paired)) if (t.game[key] && g[key]) m[menuKey] = g[key];
      m.Start = g.Start;
      m.Select = g.Power;
      if (['gip', 'drumusb', 'drumxi'].includes(kind) && !guitar) {
        m.Select = ['Select'];
        for (const c of M.colors.slice(0, 4)) m[c] = [...(m[c] || []), c];
      }
      if (!guitar && kind !== 'midi') {
        m.Up = [raw ? 'HatUp' : 'Up'];
        m.Down = [raw ? 'HatDown' : 'Down'];
      }
      if (kind !== 'midi' && !id.startsWith('gh-ps2-')) {
        if (!guitar || id !== 'crkd-pc') m.Left = [raw ? 'HatLeft' : 'Left'];
        m.Right = [raw ? 'HatRight' : 'Right'];
      }
      // Prefer already assigned primary actions over spare navigation shortcuts.
      const used = new Set();
      for (const k of Object.keys(t.menu)) if (m[k]) m[k] = m[k].filter((v) => !used.has(v) && used.add(v));
    }
    return {
      game: build('game', g),
      menu: { JumpStart: [], JumpEnd: [], HoldToJump: [], ...build('menu', m) },
    };
  }
  function layout(p, s) {
    return (s.layouts[slot(s)] ??= seed(p, s));
  }
  function get(p, s) {
    const bank = layout(p, s),
      t = targets(s.mode, s.scheme),
      errors = [],
      required = [];
    const result = {};
    for (const set of ['game', 'menu']) {
      const used = new Map();
      result[set] = [];
      for (const [key, target] of Object.entries(t[set])) {
        const inputs = bank[set][key];
        const row = {
          key,
          target,
          inputs,
          title: label[key] || key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^Lane/, 'Lane '),
          color: M.colors.find((c) => key.startsWith(c)) || '',
        };
        if (
          set === 'game' &&
          /^(Green|Red|Yellow|Blue|Orange|StrumUp|StrumDown|.*Pad|Kick|Lane\d|.*Cymbal)$/.test(key) &&
          !inputs.length
        )
          required.push(row.title);
        for (const source of inputs) {
          if (!Object.hasOwn(sources[s.kind], source)) throw Error('Unexpected input');
          if (used.has(source)) {
            row.conflict = true;
            used.get(source).conflict = true;
            errors.push(
              (set === 'game' ? 'Gameplay' : 'Menu') + ' · ' + sources[s.kind][source] + ' is assigned twice.'
            );
          }
          used.set(source, row);
        }
        result[set].push(row);
      }
    }
    if (required.length) errors.push('Missing controls · ' + required.join(', '));
    return { ...result, errors };
  }
  function update(p, s, set, key, inputs, linked) {
    const cfg = layout(p, s);
    const assign = (section, k) => {
      const bank = cfg[section],
        old = bank[k];
      if (!old) return;
      const taken = Object.keys(bank).filter(
        (other) => other !== k && bank[other].some((v) => inputs.includes(v))
      );
      for (const other of taken) {
        const prev = bank[other];
        bank[other] =
          prev.length === 1 && inputs.length === 1 && old.length === 1
            ? old.slice()
            : prev.filter((v) => !inputs.includes(v));
      }
      bank[k] = [...new Set(inputs)];
    };
    assign(set, key);
    if (linked) {
      const pair = set === 'game' ? paired[key] : Object.keys(cfg.game).find((a) => paired[a] === key);
      if (pair) assign(set === 'game' ? 'menu' : 'game', pair);
    }
  }
  function packet(p, s) {
    const rows = get(p, s);
    if (rows.errors.length) throw Error(rows.errors[0]);
    const map = (set) => Object.fromEntries(rows[set].flatMap((r) => r.inputs.map((v) => [v, r.target])));
    return { game: map('game'), menu: map('menu') };
  }
  function restore(obj) {
    if (obj?.format !== 'FretDesk-Windows-1') throw Error('Wrong draft type.');
    const raw = obj.state;
    if (
      !raw ||
      typeof raw.id !== 'string' ||
      !Object.hasOwn(modes, raw.mode) ||
      !Object.hasOwn(kinds, raw.kind)
    )
      throw Error('Bad controller.');
    const p =
      M.profiles.find((v) => v.id === raw.id) ||
      M.validateDraft({
        format: 'FretDesk-Steam-1',
        custom: obj.custom,
        state: {
          id: raw.id,
          device: 'generic',
          mode: raw.mode,
          out: raw.mode === 'pro' ? 'keys' : 'pad',
          layouts: {},
        },
      }).p;
    const s = { id: p.id, mode: compatible(raw.kind, raw.mode), kind: raw.kind, layouts: {} };
    if (raw.scheme === 'default') s.scheme = 'default';
    for (const [name, bank] of Object.entries(raw.layouts)) {
      const [kind, mode] = name.split('-');
      if (name !== kind + '-' + mode || !Object.hasOwn(kinds, kind) || !Object.hasOwn(modes, mode))
        throw Error('Bad layout.');
      const clean = seed(p, { kind, mode, scheme: s.scheme });
      for (const set of ['game', 'menu'])
        for (const k of Object.keys(clean[set])) {
          const value = bank[set][k] ?? (['JumpStart', 'JumpEnd', 'HoldToJump'].includes(k) ? [] : undefined);
          if (
            !Array.isArray(value) ||
            value.length > 128 ||
            value.some((a) => typeof a !== 'string' || !Object.hasOwn(sources[kind], a))
          )
            throw Error('Bad input.');
          clean[set][k] = [...new Set(value)];
        }
      s.layouts[name] = clean;
    }
    return { p, state: s };
  }
  return {
    modes,
    modesFor,
    compatible,
    kinds,
    sources,
    defaults,
    slot,
    get,
    seed,
    layout,
    update,
    packet,
    targets,
    paired,
    keyName,
    restore,
  };
}
if (typeof module !== 'undefined') module.exports = createNative;
