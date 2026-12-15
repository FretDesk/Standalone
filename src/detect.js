'use strict';
// A receiver ID identifies a transport. Shared IDs and XInput subtypes can
// only narrow the list. They never authorize output or overwrite a layout.
function createDetector(M, N, ids) {
  const presets = M.profiles.map((profile) => ({ profile, kind: N.defaults(profile).kind }));
  const byFamily = {
    guitar: ['gh-360', 'gh5-360', 'ghl-360', 'rb-360'],
    drums: ['gh-drums-360', 'rb-drums-360'],
    arcade: ['arcade-hori-alpha', 'arcade-8bitdo-stick', 'arcade-xinput-pad'],
  };
  const normalize = (value) => value.toLowerCase().replace(/[-_]/g, '').replace(/\s+/g, ' ').trim();
  const midi = presets
    .filter((x) => x.kind === 'midi')
    .flatMap(({ profile }) =>
      profile.aliases
        .split(';')
        .filter(Boolean)
        .map((alias) => {
          const model = normalize(alias);
          return {
            profile,
            model,
            re: new RegExp(
              '\\b' + model.replace(/ /g, '\\s*') + (model.startsWith('dtx') ? 'k?' : '') + '\\b'
            ),
          };
        })
    );
  function detect(devices) {
    const matches = [];
    for (const device of devices) {
      const { kind, name, family } = device;
      if (kind === 'key') continue;
      if (kind === 'xi' && Object.hasOwn(byFamily, family)) {
        for (const id of byFamily[family]) {
          const profile = M.byID[id];
          const port = devices.find((d) => d.index === device.index && d.kind === N.defaults(profile).kind);
          if (port) matches.push({ device: port, profile, reason: 'type' });
        }
        continue;
      }
      if (kind === 'midi') {
        const label = normalize(name);
        const hits = midi.filter((a) => a.re.test(label));
        const specific = hits.filter(
          (a) =>
            !hits.some(
              (b) =>
                a !== b &&
                b.profile !== a.profile &&
                ((a.profile.id === 'midi-alesis-nitro-mesh' &&
                  b.profile.id.startsWith('midi-alesis-nitro-')) ||
                  b.model.includes(a.model))
            )
        );
        for (const profile of new Set(specific.map((a) => a.profile)))
          matches.push({ device, profile, reason: 'model' });
        continue;
      }
      const port = name
        .toUpperCase()
        .replace(/VID_([A-F0-9]{4})&PID_([A-F0-9]{4})/g, '$1:$2')
        .match(/\b[A-F0-9]{4}:[A-F0-9]{4}\b/)?.[0];
      for (const { profile, kind: source } of presets) {
        if (source !== kind) continue;
        if (port && (ids[profile.id]?.includes(port) || profile.usb === port)) {
          matches.push({ device, profile, reason: 'ID' });
        } else if (!port && kind === 'joy' && profile.id === 'gh-wii-elecom' && /\bJC-?W01U\b/i.test(name)) {
          matches.push({ device, profile, reason: 'model' });
        }
      }
    }
    return matches;
  }
  return detect;
}
if (typeof module !== 'undefined') module.exports = createDetector;
