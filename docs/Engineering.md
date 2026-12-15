# How FretDesk works

FretDesk lets you play Stage Tour with a compatible controller using the game’s existing keyboard bindings. It runs alongside the game on Windows, with one selected device driving one keyboard player. It leaves game files and Steam settings alone.

## How a button becomes a game action

1. **Connect.** Windows reads the controller through its cable, receiver or adapter. Auto-detect looks for a known device ID, model name or controller type. If several profiles match, choose the one for your connection mode.
2. **Map.** Each profile connects a physical input to an action in Gameplay or Menu. Use the input name to edit a binding, or choose Learn and press the control you want.
3. **Test.** Soundcheck shows each action as you play it. A new press adds one hit. A held button stays lit. The test sends no mapped game keys.
4. **Play.** After you confirm Enable output, FretDesk sends the assigned key presses and releases while Stage Tour is in front. The game receives the same keys it expects from its keyboard player.

## When the built-in layout doesn’t fit

Choose **Custom controller** below the controller list. Name the layout and choose the Windows source and playing mode. Select Create, choose the connected device and run Guided setup. Use Save bindings to keep the layout. Export layout makes a JSON backup you can restore with Import.

A custom profile can map controls that Windows can distinguish. If two buttons always produce the same input, check the device or adapter mode. Entering a USB ID labels a profile. It cannot add a Windows driver or create a missing input.

## Compatibility and testing

FretDesk includes **92 profiles** covering 51 guitar, 12 drum, 13 MIDI drum and 16 arcade setups. Several profiles cover different ways to connect the same hardware.

Compatibility testing covered **52 profiles** across the project. Automated checks exercised all 92 profiles in 1.2.0. Some adapters are experimental. Firmware, receiver and output mode can affect which controls reach Windows.

Use Hardware.html to search the profiles and see their mapping sources. Default bindings.csv lists the inputs and game keys. References.txt contains the underlying documentation.

## Updates

The Windows host checks the stable FretDesk/Standalone release on GitHub at startup. Notifications are the default. Players choose automatic downloads or manual checks in Updates. The app accepts only the expected package for a newer three-part version, checks GitHub asset digests and verifies the SHA256SUMS.txt signature against the embedded Standalone public key. Verified files go into a separate folder under LocalAppData. On the next launch, the existing shortcut verifies the saved signature and executable before starting the new build. The controller profile remains in the same WebView storage.

## A quick compatibility check

- Connect a compatible controller. Check the selected source, device and mode.
- In Soundcheck, try a single press, a long hold and two controls together. Release everything. Check that the expected lanes light up and return to idle.
- End the test and confirm output. Join as the keyboard player in solo Practice. Check that each press triggers one action.
- Press **F9** to switch between Gameplay and Menu. Return to Gameplay before starting a song. Press **F10** to stop output.
- Pause before switching windows. After Alt+Tab, return to the game, release held controls and press again. If input remains wrong, stop output, reopen FretDesk, refresh and test again.

## Limits to keep in mind

The controller stays visible to Windows and the game. A second mapper or player can cause duplicate inputs. Keyboard output sends digital actions, so continuous movement and strike strength do not carry through as analog values. FretDesk saves layouts locally. Export a backup before resetting a profile.
