'use strict';
// Development-only UI regression harness. The WebView bridge is simulated. Never sends OS keys.
const { chromium } = require(process.env.PW || 'playwright-core');
const { pathToFileURL } = require('node:url'),
  fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const M = require('../src/mapper')(require('../src/catalog.json')),
  N = require('../src/native')(M);
const ids = {
  'gh-ps3': '12BA:0100',
  'gh5-ps': '12BA:0100',
  'ghwt-pc': '1430:474C',
  'rb-ps3': '12BA:0200',
  'rb-wii': '1BAD:0004',
  'rb4-ps4': '0738:8261',
  'riff-ps': '0E6F:024A',
  'crkd-ps': '3651:5500',
  'guitar-praise': '0314:0830',
  'ghl-ps3': '12BA:074B',
  'ghl-ps4': '1430:07BB',
  'rb3-pro-ps3': '12BA:2430',
  'rb3-pro-wii': '1BAD:3430',
  'rb-drums-ps3': '12BA:0210',
  'rb-drums-wii': '1BAD:0005',
  'rb4-drums-ps4': '0738:8262',
  'rb3-keys-ps3': '12BA:2330',
  'rb3-keys-wii': '1BAD:3330',
  'dj-ps3': '12BA:0140',
  'rb4-xbox': '0738:4161',
  'riff-xbox': '0E6F:0248',
  'crkd-xbox': '3958:4161',
  'ghl-xb1': '1430:079B',
  'rb4-drums-xbox': '0738:4262',
  'crkd-drums-xbox': '3958:D300',
};
const tests = M.profiles.map((p) => {
  const s = N.defaults(p),
    r = N.get(p, s),
    kind = s.kind;
  const name = {
    key: 'Keyboard · shared',
    joy: '1 · Windows joystick',
    xi: 'XInput 1',
    arcxi: 'Pro Keys · XInput 1',
    drumxi: 'Rock Band drums · XInput 1',
    proxi: 'Pro Guitar · XInput 1',
    djxi: 'Turntable · XInput 1',
    midi: '1 · MIDI kit',
    hid: '1 · Guitar ' + ids[p.id],
    drumusb: '1 · Drums ' + ids[p.id],
    arcusb: '1 · ' + (p.id === 'dj-ps3' ? 'DJ' : 'Piano') + ' ' + ids[p.id],
    gip:
      '1 · Xbox ' +
      (p.id === 'ghl-xb1' ? 'Live' : s.mode === 'guitar' ? 'Guitar' : 'Drums') +
      ' ' +
      ids[p.id],
  }[kind];
  assert(name && !name.includes('undefined'), p.id);
  return {
    id: p.id,
    name: p.name,
    category: p.category,
    ep: { kind, index: 0, name },
    game: r.game.filter((k) => k.inputs.length),
    menu: r.menu.filter((k) => k.inputs.length),
  };
});
(async () => {
  const b = await chromium.launch({
    headless: true,
    args: ['--disable-gpu', '--disable-background-networking'],
  });
  try {
    const t = await b.newPage({ viewport: { width: 1400, height: 900 } }),
      errors = [];
    t.on('pageerror', (e) => errors.push(e.toString()));
    await t.addInitScript(() => {
      window.endpoints = [];
      window.requests = [];
      window.chrome ??= {};
      window.chrome.webview = {
        addEventListener: (_, fn) => (window.fake = (event) => fn({ data: event })),
        postMessage: (req) => {
          requests.push(req);
          queueMicrotask(() => {
            if (req.op === 'list') fake({ type: 'devices', devices: structuredClone(endpoints) });
            if (req.op === 'test') fake({ type: 'started', mode: 'test', menuMode: req.menuMode });
            if (req.op === 'stop') fake({ type: 'stopped' });
          });
        },
      };
    });
    await t.goto(pathToFileURL(path.join(__dirname, '../Windows/Standalone.html')).href);
    // Receiver aliases must work even when the original profile title omitted a USB ID.
    await t.fill('#search', '0738:4161');
    assert.equal(await t.locator('[data-id=rb4-xbox]').count(), 1, 'Find the Xbox RB4 receiver by ID');
    await t.fill('#search', '0e6f024a');
    assert.equal(
      await t.locator('[data-id=riff-ps]').count(),
      1,
      'Find the PlayStation Riffmaster without punctuation'
    );
    await t.fill('#search', '');
    await t.locator('[data-id=ghl-xb1]').click();
    assert.equal(await t.locator('.experimental').count(), 0, 'Profile headers have no status badges');
    assert.doesNotMatch(await t.locator('.sub').innerText(), /experimental/i);
    const result = await t.evaluate(async (tests) => {
      const find = (q) => document.querySelector(q),
        btn = (k) => find('[data-do="' + k + '"]');
      const settle = async () => {
        await Promise.resolve();
        await Promise.resolve();
      };
      const press = async (q) => {
        const el = find(q);
        if (!el || el.disabled) throw Error('unavailable ' + q);
        el.click();
        await settle();
      };
      const output = [];
      for (const { id, ep, name, category, game, menu } of tests) {
        const report = { id, name, category, kind: ep.kind, signals: 0, rows: 0, issues: [] };
        const ok = (v, msg) => {
          if (!v) report.issues.push(msg);
        };
        try {
          requests.length = 0;
          window.endpoints = [ep];
          await press('[data-id="' + id + '"]');
          await press('[data-do=scan]');
          const dev = find('#device');
          if (dev.value === '') {
            dev.value = '0';
            dev.dispatchEvent(new Event('change', { bubbles: true }));
          }
          await press('[data-do=test]');
          ok(!!btn('stop') && requests.at(-1).device?.name === ep.name, 'start');
          let time = 0;
          const hits = (k) => +find('[data-watch="' + k + '"] b')?.innerText;
          const send = (keys) => fake({ type: 'inputs', keys, time: (time += 60) });
          const key = (code, down) =>
            document.body.dispatchEvent(
              new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true, cancelable: true })
            );
          const fire = (keys, down) =>
            ep.kind === 'key' ? keys.forEach((k) => key(k, down)) : send(down ? keys : []);
          for (const bank of ['game', 'menu']) {
            await press('[data-bank=' + bank + ']');
            for (const r of bank === 'game' ? game : menu) {
              let n = 0;
              report.rows++;
              for (const k of r.inputs) {
                n++;
                report.signals++;
                fire([k], true);
                if (ep.kind !== 'key') send([k]);
                ok(hits(r.key) === n, bank + ' ' + r.key + ' ' + k + ' count');
                fire([k], false);
                ok(!find('.lane.active'), bank + ' ' + r.key + ' release');
              }
            }
          }
          await press('[data-bank=game]');
          const codes = (keys) => keys.map((k) => game.find((r) => r.key === k).inputs[0]);
          const chord =
            category === 'Guitars'
              ? ['Green', 'Yellow', 'StrumUp']
              : category === 'Arcade'
                ? ['Lane1', 'Lane2']
                : ['RedPad', 'Kick'];
          for (const keys of category === 'Guitars' ? [chord, ['Green', 'Yellow', 'StrumDown']] : [chord]) {
            fire(codes(keys), true);
            ok(
              keys.every((k) => find('[data-watch="' + k + '"]').classList.contains('active')),
              'simultaneous hits'
            );
            if (ep.kind !== 'key') {
              window.dispatchEvent(new Event('blur'));
              ok(!!find('.lane.active'), 'lost test on blur');
            }
            fire(codes(keys), false);
          }
          if (category === 'Guitars') ok(find('#guitarCheck').innerText.includes('2/2'), 'strum both ways');
          await press('[data-do=scan]');
          ok(
            !!btn('stop') &&
              find('#device').value === '0' &&
              hits(game[0].key) === 0 &&
              find('[data-tab=test]').getAttribute('aria-pressed') === 'true',
            'refresh'
          );
          fire([game[0].inputs[0]], true);
          ok(hits(game[0].key) === 1, 'input after refresh');
          fire([game[0].inputs[0]], false);
          if (ep.kind !== 'key') {
            window.endpoints = [];
            fake({ type: 'disconnected' });
            await settle();
            ok(!btn('stop') && find('#device').value === '' && hits(game[0].key) === 0, 'disconnect');
            window.endpoints = [ep];
            fake({ type: 'devicechange' });
            await settle();
            ok(!!btn('stop') && find('#device').value === '0', 'reconnect');
            if (btn('stop')) {
              fire([game[0].inputs[0]], true);
              ok(hits(game[0].key) === 1, 'input after reconnect');
              fire([game[0].inputs[0]], false);
            }
          }
          if (btn('stop')) await press('[data-do=stop]');
          fake({ type: 'devicechange' });
          await settle();
          ok(!btn('stop'), 'manual stop');
          ok(!requests.some((q) => q.op === 'play'), 'unrequested output');
        } catch (e) {
          report.issues.push(e.message);
        }
        output.push(report);
      }
      return output;
    }, tests);
    // Generic names and XInput slots don't uniquely describe physical hardware.
    // A changed name or ambiguous replacement must leave output and testing off.
    const extras = await t.evaluate(async () => {
      const $ = (q) => document.querySelector(q),
        btn = (k) => $('[data-do="' + k + '"]');
      const settle = async () => {
        await Promise.resolve();
        await Promise.resolve();
      };
      const tap = async (el) => {
        el.click();
        await settle();
      };
      const expect = (ok, why) => {
        if (!ok) throw Error(why);
      };
      const attach = async (list) => {
        window.endpoints = list;
        fake({ type: 'devicechange' });
        await settle();
      };
      const setup = async (profile, ep) => {
        window.endpoints = [ep];
        await tap($('[data-id="' + profile + '"]'));
        await tap(btn('scan'));
        let d = $('#device');
        d.value = String(ep.index);
        d.dispatchEvent(new Event('change', { bubbles: true }));
        await tap(btn('test'));
        expect(btn('stop'), 'test did not start');
      };
      const drop = async () => {
        window.endpoints = [];
        fake({ type: 'disconnected' });
        await settle();
      };
      const kit = { kind: 'midi', index: 0, name: '1 · TD-17' };
      requests.length = 0;
      await setup('midi-roland-td17', kit);
      await drop();
      await attach([{ kind: 'midi', index: 0, name: '1 · Different port' }]);
      expect(!btn('stop') && !!btn('cancelWait'), 'wrong MIDI port automatically selected');
      await attach([{ ...kit, index: 1, name: '2 · TD-17' }]);
      expect(btn('stop') && $('#device').value === '1', 'renumbered MIDI port lost');
      await drop();
      await attach([kit, { ...kit, index: 1, name: '2 · TD-17' }]);
      expect(!btn('stop') && $('#device').value === '' && $('[role=alert]'), 'ambiguous match');
      const slot = { kind: 'xi', index: 0, name: 'XInput 1' };
      await setup('gh-360', slot);
      await drop();
      await attach([{ ...slot, index: 1, name: 'XInput 2' }]);
      expect(!btn('stop') && btn('cancelWait'), 'switched XInput slots');
      await tap(btn('cancelWait'));
      await attach([slot]);
      expect(!btn('stop'), 'resumed cancelled test');
      await setup('gh-360', slot);
      window.endpoints = [];
      await tap(btn('scan'));
      expect(!btn('stop') && btn('cancelWait'), 'manual refresh with absent device');
      window.endpoints = [slot];
      await new Promise((resolve) => setTimeout(resolve, 2520));
      expect(!!btn('stop'), 'missed device notification recovery');
      await tap(btn('stop'));
      await setup('rb4-ps4', { kind: 'hid', index: 0, name: '1 · Guitar 0738:8261' });
      await drop();
      await attach([{ kind: 'hid', index: 0, name: '1 · Guitar 12BA:0100' }]);
      expect(!btn('stop') && btn('cancelWait'), 'switched USB instruments');
      await attach([{ kind: 'hid', index: 2, name: '3 · Guitar 0738:8261' }]);
      expect(!!btn('stop') && $('#device').value === '2', 'USB renumbering');
      expect(!requests.some((r) => r.op === 'play'), 'unrequested play');
      await tap(btn('stop'));
      return 'PASS USB and MIDI port changes, ambiguous devices, XInput slots, cancellation, missed wake notification';
    });
    console.log(extras);
    assert.deepEqual(errors, []);
    const failed = result.filter((r) => r.issues.length);
    const summary = {
      profiles: result.length,
      actions: result.reduce((n, r) => n + r.rows, 0),
      inputs: result.reduce((n, r) => n + r.signals, 0),
      passed: result.length - failed.length,
      failures: Object.entries(Object.groupBy(failed, (r) => [...new Set(r.issues)].join(', '))).map(
        ([issue, items]) => [issue, items.length, items[0].id]
      ),
    };
    console.log(summary);
    if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ summary, result }, null, 2));
    if (failed.length) process.exitCode = 1;
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
