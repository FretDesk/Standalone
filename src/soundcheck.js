'use strict';
// The meter only consumes local test snapshots. It has no access to live output.
function createSoundcheck(colors) {
  const hits = new Map(),
    previous = new Map(),
    chords = new Set();
  let held = new Set(),
    last = [],
    guide = null,
    warning = '',
    ended = '';
  function reset(active = []) {
    hits.clear();
    previous.clear();
    chords.clear();
    held = new Set(active);
    last = [];
    guide = null;
    warning = '';
    ended = '';
  }
  function order(rows) {
    reset(held);
    if (!rows.length) return;
    guide = { rows, index: 0, skipped: 0, wait: held.size > 0 };
  }
  function advance(skip = false) {
    if (!guide) return;
    const g = guide;
    if (skip) g.skipped++;
    warning = '';
    if (++g.index === g.rows.length) {
      ended =
        'Check complete · ' +
        (g.rows.length - g.skipped) +
        ' of ' +
        g.rows.length +
        ' matched' +
        (g.skipped ? ' · ' + g.skipped + ' skipped' : '');
      guide = null;
    } else g.wait = held.size > 0;
  }
  function feed(rows, pressed, repeated = [], time = performance.now()) {
    const actions = rows.filter((r) => r.inputs.some((v) => pressed.has(v)));
    const down = new Set(actions.map((r) => r.key));
    const fired = actions.filter((r) => !held.has(r.key) || r.inputs.some((v) => repeated.includes(v)));
    held = down;
    if (pressed.size) last = [...pressed];
    if (colors.filter((c) => down.has(c)).length >= 2) {
      for (const k of ['StrumUp', 'StrumDown']) if (down.has(k)) chords.add(k);
    }
    for (const r of fired) {
      hits.set(r.key, (hits.get(r.key) || 0) + 1);
      const interval = time - previous.get(r.key);
      if (interval >= 0 && interval < 34)
        warning =
          r.title +
          ' repeated within 34 ms. If you pressed once, check for switch bounce or a second mapper.';
      previous.set(r.key, time);
    }
    if (guide) {
      if (!pressed.size) guide.wait = false;
      else if (!guide.wait) {
        const want = guide.rows[guide.index];
        guide.wait = true;
        if (fired.length === 1 && down.size === 1 && fired[0].key === want.key) advance();
        else if (actions.length > 1)
          warning = 'Several lanes lit together. Release all controls and press ' + want.title + ' alone.';
        else if (!actions.length) warning = 'Unassigned input. Check your bindings for ' + want.title + '.';
        else warning = 'Saw ' + actions[0].title + '. Release and try ' + want.title + '.';
      }
    }
    return fired.map((r) => r.key);
  }
  function status() {
    if (!guide) return ended;
    const g = guide;
    return (
      g.index +
      1 +
      ' / ' +
      g.rows.length +
      ' · ' +
      (g.wait ? 'Release, then press ' : 'Press ') +
      g.rows[g.index].title
    );
  }
  return {
    reset,
    order,
    feed,
    advance,
    status,
    hits,
    chords,
    get warning() {
      return warning;
    },
    get last() {
      return last;
    },
    get pending() {
      return guide?.rows[guide.index]?.key;
    },
    get held() {
      return held;
    },
  };
}
if (typeof module !== 'undefined') module.exports = createSoundcheck;
