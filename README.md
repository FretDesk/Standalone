# FretDesk Standalone

**Play Stage Tour with the controller you already own.** FretDesk maps one connected instrument to the game's keyboard controls. It runs alongside Stage Tour on Windows and leaves your game folder and Steam settings alone.

**[Download for Windows x64](https://github.com/FretDesk/Standalone/releases/latest)** · [Illustrated setup guide](FretDesk%20guide.pdf) · [Controller list](Hardware.csv) · [Source and build instructions](BUILDING.md) · [Get help](https://github.com/FretDesk/Standalone/issues)

![FretDesk Standalone showing a custom guitar, its inputs and Stage Tour keys](images/01-Guitar.png)

## Play your first song

1. **Download the Windows ZIP** from [Releases](https://github.com/FretDesk/Standalone/releases/latest). Choose the file ending in `Windows-x64.zip`. Extract it to a new folder outside Stage Tour. You can skip GitHub’s source archives.
2. **Connect your controller** and open **FretDesk Standalone.exe**. Click **Auto-detect**. If several profiles match, choose the one for your adapter or connection mode. Check the selected **Connected device**.
3. **Click Test device** to open Soundcheck. Press and release each control. Check that the correct lane lights up and the counter rises by one. Try a chord and strum. Soundcheck sends no mapped game keys.
4. **Choose End test → Enable output** and confirm the starting set. Leave FretDesk open, launch Stage Tour normally and **join as the keyboard player**. For guitar, match the **KeyJam** or **Default** keyboard preset and choose Lead or Groove. Try Practice first.

| While Stage Tour is in front | Action |
| --- | --- |
| **F9** | Switch between Menu and Gameplay. Switch back to Gameplay before a song. |
| **F10** | Stop output. Use **Enable output** in FretDesk to start again. |
| **Alt+Tab** | Output pauses when the game loses focus. Release the controls and press again after returning. |

![Soundcheck showing held controls and hit counters](images/02-Soundcheck.png)

## Find your controller

The 92 built-in profiles cover several ways to connect the same hardware. Search by model or USB ID. If the name Windows gives your receiver is generic, use **Refresh** and select your device and input source manually.

| Profiles | Examples |
| --- | --- |
| 51 guitar | Rock Band 4 Stratocaster and Jaguar, CRKD Gibson, Guitar Hero, Wii guitars with raphnet or ELECOM JC-W01U |
| 12 drum | Rock Band and Guitar Hero drum controllers |
| 13 MIDI drum | Alesis Nitro and Roland TD-17 |
| 16 arcade | 8BitDo Arcade Stick and DJ Hero turntables |

[Browse all 92 profiles and connection modes](Hardware.csv) · [See the default bindings](Default%20bindings.csv)

Open **Hardware.html** in the download for a searchable offline reference. Some adapters are experimental. Simulated checks cover all 92 profiles. We haven’t tested every hardware and firmware combination on a physical device.

<details>
<summary><strong>Set up an unlisted controller or change a binding</strong></summary>

1. If your controller is missing, choose **Custom controller** below the list. Give it a name, choose the input source and mode, then select **Create**. The optional USB ID is just a label.
2. Choose your connected device. Use **Guided setup** to map a whole set or **Learn** beside a single action. Release each control before moving on. **Skip** preserves an existing binding.
3. Check **Gameplay** and **Menu** separately. **Link sets** applies future edits to matching actions across both sets.
4. Choose **Save bindings**, then check Soundcheck again. **Export layout** saves a JSON backup you can restore with **Import**.

![Creating a layout for a USB guitar](images/06-Custom-controller.png)

</details>

<details>
<summary><strong>Connect a MIDI kit</strong></summary>

Connect and power the kit first. Close any software holding its MIDI input. Choose the matching profile, select the port and check the mode. Use Soundcheck to test pads, cymbals and pedals separately. Use Learn if your module sends a different note.

![MIDI drum mapping example](images/05-MIDI.png)

</details>

## Updates

**Notify me on startup** is the default in 1.2.0. A check runs when you open FretDesk. If a new version is available, click **Update available → Download update**. Save your edits, close the app and open your usual shortcut to run the verified version.

| Preference under Updates | What happens |
| --- | --- |
| **Notify me on startup** | FretDesk checks for a release. You decide when to download it. |
| **Download automatically** | FretDesk checks at startup and prepares the new version while idle. It starts the next time you open the app. |
| **Manual checks only** | FretDesk skips the startup check. Use **Check now** at any time. |

Updates come only from this repository. The app verifies the signed checksums, ZIP and executable before using an update. A failed check leaves the current version available. Saved bindings stay on your PC. You can keep using the mapper offline.

**Coming from the 1.1.0 preview?** Download and extract 1.2.0 once. Open the new executable and update any shortcut you made. Your existing layouts carry over on the same Windows account. The built-in updater handles future versions.

![The Updates panel with Notify me on startup selected](images/07-Updates.png)

## Source code

The [Windows application](Windows/), [controller mappings and interface](src/) and [automated tests](tests/) for **1.2.0** are available here. [Download the source ZIP](https://github.com/FretDesk/Standalone/archive/refs/heads/main.zip) or clone this repository. The [build guide](BUILDING.md) explains how to compile the app and compare its executable with the published version.

## Help

| What you see | What to check |
| --- | --- |
| No device or no hits | Wake the controller, check the connection or receiver mode, then choose **Refresh**. Try another Windows input source if available. |
| Right inputs in Soundcheck, no response in Stage Tour | End the test, enable output, join as the keyboard player and check **F9** and the keyboard preset. Run both apps normally under the same account. |
| Two hits for one press | Check for another mapper, a second player or a second input path through Steam. Use one path at a time. |
| Lost connection | Reconnect the controller, refresh the device list and re-enable output. |
| No window | Close any running copy. The app needs Microsoft Edge WebView2 Runtime. The ZIP includes the .NET runtime. |
| Update failed | Keep using your current version. Try **Check now** later or extract a fresh ZIP from this repository into another folder. |

One device drives one keyboard player. Keyboard output is digital. The adapter must expose distinct inputs to Windows. FretDesk reads the selected inputs and sends mapped keyboard events while Stage Tour is in front. A changed keyboard layout uses a Windows keyboard hook during play. No driver, game loader or Steam configuration change is required.

The executable has no Windows publisher certificate. Keep Windows protections enabled. The release includes a SHA-256 checksum and a separate signature for the updater. Screenshots above use simulated devices.

[Open a support issue](https://github.com/FretDesk/Standalone/issues/new) with the app version, model, receiver or adapter, input source, mode and what you saw in Soundcheck and Practice. Omit personal information.

FretDesk is an independent community tool. It is unaffiliated with Stage Tour and the hardware manufacturers.
