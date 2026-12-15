# Build FretDesk Standalone 1.2.0

You can build and test the Windows controller mapper without Stage Tour, Steam or a connected instrument. To use the packaged app, see the [player guide](README.md#play-your-first-song).

## Build on Windows x64

Install PowerShell 7, Node.js 22 or newer, the .NET 10 x64 SDK selected by [global.json](global.json), and the Microsoft Edge WebView2 Runtime. The 1.2.0 build used Node.js 24.23.0 and .NET SDK 10.0.405. The first restore needs NuGet access or the locked packages in your local cache.

Open PowerShell 7 in the root of a clean checkout. Use a fresh output folder for each build.

```powershell
$out = Join-Path $env:TEMP ("FretDesk-" + [guid]::NewGuid().ToString("N"))
.\Build-Preview.ps1 -OutputRoot $out -Guide '.\FretDesk guide.pdf'
$kit = Join-Path $out 'FretDesk-Standalone-1.2.0-Windows-x64'
Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $kit 'FretDesk Standalone.exe')
```

The script generates the embedded interface, mapping tables and test fixtures. It restores [locked dependencies](Windows/packages.lock.json), builds the self-contained Windows app, runs the native checks with mapped output disabled and verifies every packaged file. The output folder contains the extracted kit, the ZIP, checksums and test results. Keep the included license notices with the application.

### Compare your build with the release

The official [1.2.0 executable](https://github.com/FretDesk/Standalone/releases/tag/standalone-v1.2.0) has this SHA-256 digest.

```text
5926714D5045FF6119430C15E030815BF6427B4A512A0523112E8A863B10CC5F
```

Compare the extracted executable. ZIP timestamps can differ even when every file inside matches. The official release has a separate signature for the updater. Local builds do not require the publisher’s signing key.

## Run additional checks

The updater tests use a temporary profile. The first command exercises simulated releases and failure cases. The second reads the latest public release and checks its signature, archive and executable in temporary storage.

```powershell
dotnet run --project tests/Updater/Test.csproj
dotnet run --project tests/Updater/Test.csproj -- live
```

To test the exact 1.2.0 release offline, put the original Windows ZIP, `SHA256SUMS.txt` and `SHA256SUMS.sig` from [release assets](https://github.com/FretDesk/Standalone/releases/tag/standalone-v1.2.0) in the same folder. Pass that folder as the argument in place of `live`. This check runs the staged executable in hidden host-test mode with output disabled.

### Simulated controllers and interface

Run these commands after the build. Playwright runs Chromium with a simulated WebView bridge. The tests exercise controller input, layouts and saved settings without sending game keys.

```powershell
npm install --no-save --no-package-lock playwright-core@1.60.0
node .\node_modules\playwright-core\cli.js install chromium
node tests/detect.cjs
node tests/instruments.cjs "$out\instruments.json"
node tests/review.cjs "$out\pictures"
```

For a migration check, pass an archived 1.1.0 `Windows/Standalone.html` file to `node tests/upgrade.cjs`. The [physical test plan](docs/Windows%20implementation.md#physical-acceptance-checks) covers device behavior that simulation cannot establish.

## Source map

| Area | Start here |
| --- | --- |
| Windows host and input routing | [Program.cs](Windows/Program.cs), [Inputs.cs](Windows/Inputs.cs), [Keys.cs](Windows/Keys.cs) |
| Instrument decoders | [USB HID](Windows/GuitarHid.cs), [Xbox](Windows/XboxInstrument.cs), [Drums](Windows/DrumInputs.cs) |
| Interface and mappings | [Windows UI](src/windows-ui.js), [Device detection](src/detect.js), [Mappings](src/native.js), [Soundcheck](src/soundcheck.js) |
| Controller data | [Profile catalog](src/catalog.json), [Receivers](src/receivers.json), [Mapping sources](docs/catalog-sources.json) |
| Updates | [Release verification](Windows/Updater.cs), [Window behavior](Windows/UpdateWindow.cs), [Tests](tests/Updater/) |
| Build and tests | [Package script](Build-Preview.ps1), [UI generator](build.js), [Mapping checks](verify.js), [Tests](tests/) |

[How it works](docs/Engineering.md) · [Windows implementation](docs/Windows%20implementation.md) · [Hardware references](References.txt)

The normal build uses the checked-in controller catalog. [Read-Catalog.ps1](src/Read-Catalog.ps1) is an optional importer for maintainers with the original inventory, binding export and controller guides. The offline Steam layout experiment is excluded from the package by default.

The repository already includes [the illustrated guide](FretDesk%20guide.pdf). To regenerate it after the screenshot tests, use Python with ReportLab 5.1.3 and the Windows Segoe UI fonts.

```powershell
python docs/guide.py "$out\pictures" "$out\FretDesk guide.pdf"
```
