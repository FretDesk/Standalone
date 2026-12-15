'use strict';
// Render the exact desktop HTML using a fake host. This test never starts FretDesk,
// sends a Windows key or accesses any controller. Optional argument saves review pictures.
const { chromium } = require(process.env.PW || 'playwright-core');
const { pathToFileURL } = require('node:url'),
  fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const folder = process.argv[2];
if (folder) fs.mkdirSync(folder, { recursive: true });
(async () => {
  const b = await chromium.launch({
    headless: true,
    args: ['--disable-gpu', '--disable-background-networking'],
  });
  try {
    const t = await b.newPage({ viewport: { width: 1320, height: 870 } });
    const errors = [];
    t.on('pageerror', (e) => errors.push(e.message));
    t.setDefaultTimeout(3500);
    const $ = (s) => t.locator(s),
      click = (s) =>
        $('[data-do="' + s + '"]')
          .first()
          .click();
    const shot = async (file) => {
      if (!folder) return;
      await t.mouse.move(3, 3);
      await t.waitForTimeout(200);
      await t.screenshot({ path: path.join(folder, file + '.png') });
    };
    await t.addInitScript(() => {
      window.rb = { kind: 'gip', name: '1 · Xbox Guitar 0738:4161', index: 0 };
      window.kit = { kind: 'midi', name: '1 · Roland TD-17', index: 0 };
      window.ports = [rb];
      window.commands = [];
      window.chrome ??= {};
      window.chrome.webview = {
        addEventListener: (_, fn) => (window.emit = (data) => fn({ data })),
        postMessage: (req) => {
          commands.push(req.op);
          if (req.op === 'list') emit({ type: 'devices', devices: structuredClone(ports) });
          if (req.op === 'test' || req.op === 'play')
            emit({ type: 'started', mode: req.op, menuMode: req.menuMode });
          if (req.op === 'stop') emit({ type: 'stopped' });
        },
      };
    });
    await t.goto(pathToFileURL('Windows/Standalone.html').href);
    const selected = async () => $('.profile.selected').getAttribute('data-id');
    assert.equal(await selected(), 'rb4-xbox');
    assert.equal(await $('#device').inputValue(), '0');
    assert.equal(await $('#kind').inputValue(), 'gip');
    assert.equal(await $('#mode').inputValue(), 'guitar');
    assert.deepEqual(await t.evaluate(() => commands), ['list']);
    for (const width of [820, 941, 1024, 1180, 1320]) {
      await t.setViewportSize({ width, height: width === 1320 ? 870 : 650 });
      assert.deepEqual(
        await t.evaluate(() =>
          Array.from(document.querySelectorAll('header,nav,main,#dock,.options,.tabbar,.grid,.shortcuts'))
            .filter((el) => el.scrollWidth > el.clientWidth + 1)
            .map((el) => el.className)
        ),
        [],
        String(width)
      );
      assert(await $('#dock').isVisible());
    }

    assert.equal(await $('[data-do="updates"]').count(), 1);
    await click('updates');
    assert.equal(await $('#updateMode').inputValue(), 'notify');
    await shot('07-Updates');
    await $('#updateMode').selectOption('automatic');
    assert.equal(await t.evaluate(() => commands.at(-1)), 'updateMode');
    await t.evaluate(() => emit({type:'updates', mode:'automatic', state:'idle', version:''}));
    await click('checkUpdate');
    assert.equal(await t.evaluate(() => commands.at(-1)), 'checkUpdate');
    await t.evaluate(() => emit({type:'updates', mode:'notify', state:'available', version:'1.3.0'}));
    await click('stageUpdate');
    assert.equal(await t.evaluate(() => commands.at(-1)), 'stageUpdate');
    await t.evaluate(() => emit({type:'updates', mode:'notify', state:'ready', version:'1.3.0'}));
    assert.match(await $('#popup').innerText(), /next launch/i);
    await t.keyboard.press('Escape');
    await t.evaluate(() => emit({type:'updates', mode:'manual', state:'idle', version:''}));
    await click('test');
    await t.evaluate(() => {
      let time = 100;
      for (const key of ['Green', 'Red', 'Yellow', 'Blue', 'Orange']) {
        emit({ type: 'inputs', keys: [key], time: (time += 120) });
        emit({ type: 'inputs', keys: [], time: (time += 70) });
      }
      for (const group of [
        ['Green', 'Yellow'],
        ['Green', 'Yellow', 'Down'],
        ['Green', 'Yellow'],
        ['Green', 'Yellow', 'Up'],
      ])
        emit({ type: 'inputs', keys: group, time: (time += 150) });
    });
    assert.match(await $('#guitarCheck').innerText(), /5\/5.*2\/2/);
    assert.equal(await $('.lane.active').count(), 3);

    await click('stop');
    await click('arm');
    assert.equal(await $('#popup kbd').count(), 2);

    await click('play');
    assert.equal(await $('[data-tab=game]').getAttribute('aria-pressed'), 'true');
    for (const live of [true, false, true, false]) {
      await t.evaluate((live) => emit({ type: 'focus', live, menuMode: true }), live);
      assert.equal(await $('[data-tab=menu]').getAttribute('aria-pressed'), 'true');
      assert.match(await $('#liveStatus').innerText(), live ? /Live.*Menu/ : /Waiting.*Menu/);
    }
    await t.evaluate(() => emit({ type: 'stopped' }));
    await t.evaluate(() => (window.ports = [rb, kit]));
    await click('detect');
    assert.equal(await $('.match').count(), 2);

    await $('.match').nth(1).click();
    assert.equal(await selected(), 'midi-roland-td17');

    await t.evaluate(() => (window.ports = [{ kind: 'hid', index: 0, name: '1 · Guitar 12BA:0100' }]));
    await click('detect');
    assert.equal(await $('.match').count(), 2);
    await t.evaluate(() => (window.ports = [{ kind: 'joy', index: 1, name: 'Windows joystick' }]));
    await click('detect');
    assert.equal(await $('.match').count(), 0);
    await t.evaluate(() => {
      window.ports = [kit];
      emit({ type: 'devicechange' });
    });
    assert.equal(await selected(), 'midi-roland-td17');
    await t.evaluate(() => (window.ports = [{ kind: 'gip', index: 2, name: '3 · Xbox Drums 0738:4262' }]));
    await click('detect');
    assert.equal(await selected(), 'rb4-drums-xbox');
    assert.equal(await $('#device').inputValue(), '2');
    assert.equal(await t.evaluate(() => commands.filter((v) => v === 'play').length), 1);
    // The player guide uses generic ports. Drive the same controls players use.
    await t.evaluate(() => {
      window.ports = [
        { kind: 'joy', index: 0, name: '1 · USB controller' },
        { kind: 'midi', index: 0, name: '1 · USB MIDI' },
      ];
    });
    await click('detect');
    assert.equal(await $('.match').count(), 0);
    await shot('04-Choose-device');
    await click('custom');
    await $('#newName').fill('My guitar');
    await $('#newSource').selectOption('midi');
    assert.deepEqual(await $('#newMode option').evaluateAll((nodes) => nodes.map((n) => n.value)), [
      'pro',
      'drums',
    ]);
    await $('#newSource').selectOption('joy');
    await $('#newMode').selectOption('guitar');
    await shot('06-Custom-controller');
    await click('create');
    assert.match(await selected(), /^custom-/);
    await $('#device').selectOption('0');
    await click('check');
    assert.doesNotMatch(await $('#popup').innerText(), /Steam/);
    await click('cancel');
    await shot('01-Guitar');
    await click('updates');
    assert.equal(await $('#updateMode').inputValue(), 'manual');
    await t.keyboard.press('Escape');
    await click('test');
    await t.evaluate(() => {
      let time = 100;
      for (const key of ['J1', 'J2', 'J3', 'J4', 'J5']) {
        emit({ type: 'inputs', keys: [key], time: (time += 120) });
        emit({ type: 'inputs', keys: [], time: (time += 90) });
      }
      for (const keys of [
        ['J1', 'J3'],
        ['J1', 'J3', 'HatDown'],
        ['J1', 'J3'],
        ['J1', 'J3', 'HatUp'],
      ])
        emit({ type: 'inputs', keys, time: (time += 140) });
    });
    assert.match(await $('#guitarCheck').innerText(), /5\/5.*2\/2/);
    assert.equal(await $('.lane.active').count(), 3);
    await shot('02-Soundcheck');
    await click('stop');
    await click('arm');
    await shot('03-Enable-output');
    await click('cancel');
    await click('custom');
    await $('#newName').fill('My drum kit');
    await $('#newSource').selectOption('midi');
    await $('#newMode').selectOption('pro');
    await click('create');
    await $('#device').selectOption('0');
    assert.equal(await $('#mode').inputValue(), 'pro');
    assert.equal(await $('#kind').inputValue(), 'midi');
    await shot('05-MIDI');
    assert.equal(await t.evaluate(() => commands.filter((v) => v === 'play').length), 1);
    assert.deepEqual(errors, []);
    console.log(
      'PASS desktop layouts, RB4 auto-select, Soundcheck, simulated foreground, menu and stop, ambiguous IDs, unknown input, MIDI and Xbox drums.'
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
