# FretDesk Standalone 1.2.0 Windows implementation

## Intended behavior

A local Windows desktop application turns one selected input into keyboard actions already present in Stage Tour. No part of the application needs the game directory, reads or patches its files, modifies its process, installs a virtual device, changes Steam configuration or starts the game. There is no overlay. One shared keyboard player is the practical limit. Physical devices remain visible to other applications, including the game. Check for duplicate joins and doubled notes.

## From the receiver to the game

1. Windows/Inputs.cs enumerates shared keyboard, joystick, MIDI and XInput ports. GuitarHid.cs and XboxInstrument.cs add recognized USB and Xbox receivers. The same physical device can expose several interfaces. Some XInput slots expose several alternative decoders. Select one.
2. src/detect.js resolves known receiver IDs, joystick identifiers present in device names and MIDI model aliases. The receiver table includes 47 distinct IDs for 25 profile entries. Another 21 joystick templates have IDs that Windows may omit. XInput guitar, drum and arcade subtypes only narrow the choices. A normal gamepad cannot identify the adapter behind it. Keyboard instruments and generic adapters usually require a manual selection. Custom USB labels are descriptive. A selection never starts game output.
3. src/native.js maps physical codes into Gameplay or Menu. The host validates the selected endpoint, source codes, packet size and allowed targets. It opens a single reader. The UI receives events for testing. During play the native worker reads the instrument and maps directly to scan codes without a browser round trip per note.
4. Windows/Keys.cs sends changed states as a batch with Windows SendInput. Frets go down before strum. A shared target stays down until its last mapped input is released. A profile sets the physical controls, playing mode and keyboard preset. Default bindings.csv lists the actions and target keys for every included profile. Continuous travel and velocity cannot be conveyed by a keyboard action. MIDI note-on events use a short digital pulse and repeated strikes can retrigger.
5. With a changed keyboard profile, the host installs a low-level Windows keyboard hook while the game is active. Unchanged keys pass through. It ignores synthetic events and stores no typed text. Raw keyboard input can still reach the game. In keyboard Soundcheck, key events stay in the focused WebView. The test never sends mapped keys. Physical keyboard input can still reach whatever window the user focuses.

## Focus, shortcuts and reconnects

Foreground eligibility uses the owner process name StageTour. The controller loop checks focus on each frame. The output sink rechecks before sending key-downs. Releases can be sent after focus loss to clear keys held by FretDesk. Returning to the game or changing sets suppresses held controller inputs until released. A Windows focus check and delivery are separate OS calls. Use Practice for initial assessment.

The device loop stays open during Alt+Tab. A previously working GameInput receiver that stops returning valid readings after focus returns gets one reopen attempt after 500 ms if its ID is unique. Healthy reports cancel that retry. A real disconnect stops play. Re-enable output explicitly after reconnecting. Soundcheck can resume on the same uniquely named port or unchanged XInput slot. It waits or asks when several replacements match. A stalled receiver that still returns a cached valid report may require a manual restart.

F9 changes the active set. F10 stops output. Both are polled by the form while the game has focus. The desktop footer and enable dialog show both keys. The window title shows the active set and paused or live state. Very short taps can be missed under load. Closing the app stops the worker and releases held targets. An operating system crash or forced process termination can prevent cleanup.

## Input source compatibility

Test each Windows input path in Soundcheck before enabling output. For joystick and XInput sources, check that controls at rest stay neutral. For USB HID, check that the receiver ID and report mode agree. For MIDI, compare pad strikes with note assignments and check repeated hits. For keyboard devices, check remapped and unchanged keys. For GameInput, compare readings before and after changing windows.

Windows/XboxRuntime.cs requests GameInput through System32. On Windows 11 some receivers may return empty background reports through the redistributable. At startup, before WebView or workers run, the default path temporarily maps this process’s HKLM view to the existing read-only, childless GameInputRedist Version key during GameInputCreate. It uses RegOverridePredefKey and restores the process view in a finally block. No registry values are written. This is a process-local compatibility workaround whose runtime selection behavior is undocumented and can change with Windows updates. Review this path before wider distribution.

Use --system-gameinput to skip that workaround and use ordinary Windows discovery. Check reports both with and without focus. No command-line switch enables game output.

## Local storage and distribution

The host serves the embedded page from a local WebView2 resource handler, blocks external navigation and disables new windows. Layouts are stored under the current user’s LocalAppData FretDesk Standalone WebView profile. A separate Verification profile is used by the hidden host test. The mapper has no account, upload service, analytics endpoint or game integration. Export layout produces a JSON file for the selected controller. Check user-supplied custom names before sharing. Do not redistribute user WebView state.

The release bundles .NET 10 Windows Desktop and uses HidSharp and the Microsoft WebView2 loader. Keep the supplied license and notice files. The Edge WebView2 Runtime is needed on the PC. The executable has no Authenticode certificate. The update process verifies the release checksums using a separate publisher key. The Windows host contacts GitHub for the latest FretDesk/Standalone release on startup by default. Only automatic mode or an explicit download request fetches the signed package. Manual mode skips startup requests. The local WebView itself has no network access.

## Profile sources

The 92 profiles cover 51 guitar, 12 drum, 13 MIDI drum and 16 arcade setups. One instrument can have several entries if it uses different receivers or output modes. Each entry in Hardware.html and Hardware.csv has a mapping reference. References.txt lists supporting documents.

- Guitar and drum mappings use receiver identifiers, Windows button maps, and protocol references. The source note for each profile records which references were available.
- MIDI kit mappings draw on Roland, Yamaha and Alesis manuals and note charts. The TD-02 entry uses a player-configured map. Check any custom module settings in Soundcheck.
- Arcade layouts draw on controller diagrams, manufacturer guides and Windows button assignments. The target keys come from the stored Stage Tour keyboard bindings.

The project reports compatibility tests for 52 profiles. The automated 1.2.0 sweep covered all 92. The reported count is an aggregate and does not identify a tested model or firmware for each entry. Physical play, focus recovery and end-to-end latency still need testing on this version.

The following checksums identify the exact reference data in the source package.

| Included file | SHA-256 |
| --- | --- |
| src/catalog.json | F42104F333EA41083AFA1F32CE8E80BCA30435DD76C992C6F6841F7A876066F1 |
| src/receivers.json | 5407D198FE5B827ABCA30BB12A26F09B9A9E6172B13B49542EA1160B71B040ED |
| docs/catalog-sources.json | DF9D958A564853F86E0F3AC5C65FC064BE76652A1BBD5B3E1AB327AC1B2BC63B |

## Physical acceptance checks

- Connect a compatible controller. Check device selection, individual presses and releases, combinations, and both action sets. Confirm every assigned axis returns to neutral. Try the same sequence after focus changes.
- Test the matching keyboard preset in solo Practice. Confirm Start, Menu, F9, F10, held buttons across Alt+Tab, recovery after release, disconnect during play and reconnect during Soundcheck. Verify other windows never receive new mapped presses.
- Check drums with kick plus pad, simultaneous cymbals, MIDI repeat hits, joystick neutral and hats, arcade chords and unchanged keyboard shortcuts. Check for duplicate input.
- Record OS, version, model, firmware, receiver ID, source, mode, keyboard preset, Soundcheck results and observed gameplay. Compare measured end-to-end response on physical hardware before making latency claims. The timing test excludes the radio, OS delivery, game, display and physical action.
