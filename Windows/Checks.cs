using System.Text.Json;
namespace FretDesk;

static partial class Checks
{
    record Sample(string id, string mode, string kind, Dictionary<string, string> game, Dictionary<string, string> menu);
    public static int Run(string path)
    {
        // No real output or device opening in this path. All key events end in a list.
        try
        {
            var all = JsonSerializer.Deserialize<Sample[]>(File.ReadAllText(path))!;
            int count = 0, guitars = 0;
            void Verify(bool ok, string label) { if (!ok) throw new Exception(label); count++; }
            Verify(all.Length == 92, "Catalog size");
            Verify(Hardware.ControllerFamily(6) == "guitar" && Hardware.ControllerFamily(7) == "guitar" && Hardware.ControllerFamily(11) == "guitar", "XInput guitar subtypes");
            Verify(Hardware.ControllerFamily(8) == "drums" && Hardware.ControllerFamily(3) == "arcade" && Hardware.ControllerFamily(19) == "arcade", "XInput drum and arcade subtypes");
            Verify(Hardware.ControllerFamily(1) == null && Hardware.ControllerFamily(0) == null, "Generic pads require a choice");
            var resume = new ReportRecovery();
            Verify(!resume.Reopen(true, true, 0) && !resume.Reopen(false, false, 1), "Background input never reopens the receiver");
            Verify(!resume.Reopen(true, false, 100) && !resume.Reopen(true, false, 590), "Short focus transitions wait for data");
            Verify(resume.Reopen(true, false, 600) && !resume.Reopen(true, false, 2000), "A stalled return gets one retry");
            Verify(!resume.Reopen(false, false, 2100) && !resume.Reopen(true, false, 2300) && !resume.Reopen(true, true, 2305) && !resume.Reopen(true, false, 4000), "Healthy reports cancel retry");
            foreach (var s in all)
            {
                Router.Validate(s.kind, s.game); Router.Validate(s.kind, s.menu);
                var events = new List<KeyChange>();
                var router = new Router(s.game, s.menu, events.Add);
                foreach (bool menu in new[] { false, true })
                {
                    foreach (var (source, target) in menu ? s.menu : s.game)
                    {
                        var pressed = new HashSet<string> { source };
                        events.Clear();
                        router.Frame([], true, menu); router.Frame(pressed, true, menu); router.Frame(pressed, true, menu); router.Frame([], true, menu);
                        Verify(events.SequenceEqual([new KeyChange(target, true), new KeyChange(target, false)]), s.id + " " + source);
                        var down = KeySink.Encode(events[0]); var up = KeySink.Encode(events[1]);
                        Verify(down.scan != 0 && down.scan == up.scan && (down.flags | 2u) == up.flags, s.id + " scan");
                    }
                }
                // Simulate Alt+Tab at every default gameplay input. Nothing held
                // may be replayed on focus gain. A fresh press must still work.
                foreach (var (source, target) in s.game)
                {
                    var held = new HashSet<string> { source };
                    events.Clear();
                    router.Frame([], true, false);
                    router.Frame(held, true, false); router.Frame(held, false, false);
                    router.Frame(held, true, false); router.Frame(held, true, false);
                    Verify(events.SequenceEqual([new KeyChange(target, true), new KeyChange(target, false)]), s.id + " focus release " + source);
                    router.Frame([], true, false);
                    router.Frame(held, true, false); router.Frame([], true, false);
                    Verify(events.Count == 4 && events[2] == new KeyChange(target, true) && events[3] == new KeyChange(target, false), s.id + " fresh press " + source);
                }
                if (s.mode == "guitar")
                {
                    guitars++;
                    string Control(string key) => s.game.First(k => k.Value == key).Key;
                    string up = Control("ShiftRight"), down = Control("ControlRight");
                    for (int mask = 1; mask <= 31; mask++)
                    {
                        var fret = new HashSet<string>();
                        for (int n = 1; n <= 5; n++) if ((mask & (1 << (n - 1))) != 0) fret.Add(Control("Digit" + n));
                        events.Clear();
                        router.Frame([], true, false); router.Frame(fret, true, false);
                        foreach (var edge in new[] { up, down, up, down })
                        {
                            var chord = new HashSet<string>(fret) { edge };
                            router.Frame(chord, true, false); router.Frame(fret, true, false);
                        }
                        Verify(events.Count == fret.Count + 8 && events.Take(fret.Count).All(e => e.Down && !Router.Strum(e.Code)), s.id + " chord " + mask);
                        Verify(events.Skip(fret.Count).Select(c => c.Code).SequenceEqual(
                            new[] { "ShiftRight", "ShiftRight", "ControlRight", "ControlRight", "ShiftRight", "ShiftRight", "ControlRight", "ControlRight" }), s.id + " directions");
                        router.Frame(fret, false, false); int atLoss = events.Count;
                        Verify(atLoss == 2 * fret.Count + 8 && events.TakeLast(fret.Count).All(e => !e.Down), s.id + " loss");
                        router.Frame(fret, true, false); router.Frame([], true, false);
                        Verify(events.Count == atLoss, s.id + " focus re-entry");
                    }
                    router.Frame([Control("Digit1"), up], true, false);
                    Verify(events[^2].Code == "Digit1" && events[^1].Code == "ShiftRight", "simultaneous order");
                    router.Release();
                }
                if (s.kind == "midi")
                {
                    events.Clear(); router.Frame([], true, false); router.Frame(["N36", "N38"], true, false);
                    router.Frame(["N36", "N38"], true, false, ["N38"]); router.Frame([], true, false);
                    Verify(events.Count == 6 && events.Count(e => e.Code == "KeyA" && e.Down) == 2, "MIDI retrigger");
                }
                events.Clear();
                router.Frame([], false, false); router.Frame(new(s.game.Keys), false, false);
                Verify(events.Count == 0, s.id + " inactive");
            }
            Verify(guitars == 51, "Guitar scope");
            CheckDecoders(all, Verify);
            var keys = new HashSet<string>();
            Signals.JoystickButtons((1u << 3) | (1u << 6), 0, keys);
            Verify(keys.SetEquals(["J4", "J7", "HatUp"]), "ELECOM chord");
            keys.Clear(); Signals.JoystickButtons(1u << 31, 18000, keys); Verify(keys.SetEquals(["J32", "HatDown"]), "high bit and down");
            keys.Clear(); Signals.XboxButtons(0xf101, 0, 0, keys);
            Verify(keys.SetEquals(["A", "B", "X", "Y", "LB", "Up"]), "Xbox chord");
            Verify(Signals.MidiHit(0x7f2699) == 38 && Signals.MidiHit(0x002699) < 0 && Signals.MidiHit(0x7f2689) < 0, "MIDI note filtering");
            Verify(KeySink.Encode(new("ControlRight", true)).flags == 9 && KeySink.Encode(new("ShiftRight", true)).flags == 8, "right modifiers");
            var alias = new List<KeyChange>(); var bank = new Router(new() { { "A", "Digit1" }, { "B", "Digit1" } }, new() { { "A", "Escape" } }, alias.Add);
            bank.Frame([], true, false); bank.Frame(["A"], true, false); bank.Frame(["A", "B"], true, false);
            bank.Frame(["B"], true, false); bank.Frame(["B"], true, true); bank.Frame([], true, true); bank.Frame(["A"], true, true); bank.Release();
            Verify(alias.SequenceEqual([new KeyChange("Digit1", true), new KeyChange("Digit1", false), new KeyChange("Escape", true), new KeyChange("Escape", false)]), "alternate and bank switch");
            var strings = new Strings();
            var captured = new List<KeyChange[]>();
            var fast = new Router(new() { { "Green", "Digit1" }, { "Red", "Digit2" }, { "Up", "ShiftRight" } }, new(), (items, n) => captured.Add(items[..n]));
            fast.Frame([], true, false); fast.Frame(["Up", "Green", "Red"], true, false); fast.Release();
            Verify(captured.Count == 2 && captured[0].Length == 3 && captured[0][^1].Code == "ShiftRight" &&
                captured[1][0].Code == "ShiftRight", "batched strum order");
            var outBuffer = new KeySink.KeyInput[3];
            Verify(KeySink.Prepare(captured[0], 3, outBuffer, false) == 0 && KeySink.Prepare(captured[1], 3, outBuffer, false) == 3, "blocked downs and permitted releases");
            Verify(KeySink.Prepare(captured[0], 3, outBuffer, true) == 3 && outBuffer[2].scan == 54 && outBuffer[0].scan == 2, "batch scan codes");
            foreach (var family in Enum.GetValues<GuitarHid.Family>())
            {
                if (family is GuitarHid.Family.Drum3 or GuitarHid.Family.Drum4 or GuitarHid.Family.Piano or GuitarHid.Family.DJ) continue;
                for (int mask = 1; mask < 32; mask++)
                {
                    var bytes = new byte[64]; int strum = mask % 2 == 0 ? 0 : 4;
                    switch (family)
                    {
                        case GuitarHid.Family.PS4:
                        case GuitarHid.Family.PS5:
                            int d = family == GuitarHid.Family.PS4 ? 4 : 7;
                            bytes[d] = (byte)strum; bytes[d == 4 ? 45 : 42] = (byte)mask; break;
                        case GuitarHid.Family.Pro: for (int n = 0; n < 5; n++) bytes[9 + n] = (byte)(((mask >> n) & 1) * 128); bytes[2] = (byte)strum; break;
                        case GuitarHid.Family.Praise: bytes[4] = (byte)(mask * 16 + strum); bytes[5] = (byte)(mask >> 4); bytes[3] = 255; break;
                        case GuitarHid.Family.Live3:
                        case GuitarHid.Family.Live4:
                            int bits = ((mask & 7) << 1) | ((mask & 8) >> 3) | (mask & 16);
                            if (family == GuitarHid.Family.Live3) { bytes[0] = (byte)bits; bytes[2] = 8; bytes[4] = (byte)(strum == 0 ? 0 : 255); }
                            else { bytes[4] = (byte)(bits * 16 + 8); bytes[5] = (byte)(bits >> 4); bytes[1] = (byte)(strum == 0 ? 0 : 255); }
                            break;
                        default:
                            var buttons = family == GuitarHid.Family.GH ? new[] { 1, 2, 0, 3, 4 } : new[] { 1, 2, 3, 0, 4 };
                            for (int n = 0; n < 5; n++) bytes[0] |= (byte)(((mask >> n) & 1) << buttons[n]);
                            bytes[2] = (byte)strum; break;
                    }
                    GuitarHid.Decode(family, bytes, keys, strings, 100);
                    var expected = GuitarHid.Frets.Where((_, n) => (mask & (1 << n)) != 0).Append(strum == 0 ? "Up" : "Down");
                    Verify(keys.SetEquals(expected), family + " receiver chord " + mask);
                }
                GuitarHid.Decode(family, new byte[3], keys, strings, 110);
                Verify(keys.Count == 0, "Truncated " + family);
            }
            // Actual idle report from an upright 0738:4161 via Windows GameInput.
            // Inject only the indicated test buttons into a copy, never into an OS device.
            byte[] heldGuitar = [0, 0, 0xfa, 0, 0x40, 0, 0, 0, 0, 0];
            var gate = new XboxInstrument.GuitarAxes();
            var rb4 = all.Single(x => x.id == "rb4-xbox");
            var rb4Events = new List<KeyChange>();
            var rb4Router = new Router(rb4.game, rb4.menu, rb4Events.Add);
            void SampleRb4(int frets, int solo, int direction, byte tilt = 0xfa, byte whammy = 0)
            {
                heldGuitar[1] = (byte)direction; heldGuitar[2] = tilt; heldGuitar[3] = whammy;
                heldGuitar[5] = (byte)frets; heldGuitar[6] = (byte)solo;
                XboxInstrument.Decode(XboxInstrument.Family.Guitar, heldGuitar, keys, strings, 110);
                gate.Filter(heldGuitar, keys);
                rb4Router.Frame(keys, true, false);
            }
            SampleRb4(0, 0, 0);
            Verify(keys.Count == 0, "Resting guitar must not fire tilt at startup");
            for (int n = 0; n < 5; n++)
            {
                rb4Events.Clear(); SampleRb4(1 << n, 0, 0); SampleRb4(0, 1 << n, 0); SampleRb4(0, 0, 0);
                Verify(rb4Events.SequenceEqual([new KeyChange("Digit" + (n + 1), true), new KeyChange("Digit" + (n + 1), false)]), "RB4 two fret banks " + n);
            }
            rb4Events.Clear(); SampleRb4(5, 0, 1); SampleRb4(5, 0, 0); SampleRb4(5, 0, 2); SampleRb4(0, 0, 0);
            Verify(rb4Events.SequenceEqual([new KeyChange("Digit1",true),new KeyChange("Digit3",true),
                new KeyChange("ShiftRight",true),new KeyChange("ShiftRight",false),new KeyChange("ControlRight",true),
                new KeyChange("ControlRight",false),new KeyChange("Digit1",false),new KeyChange("Digit3",false)]), "RB4 green yellow + both strums and releases");
            rb4Events.Clear(); SampleRb4(0, 0, 0, 0); SampleRb4(0, 0, 0, 200, 120); SampleRb4(0, 0, 0, 143, 67); SampleRb4(0, 0, 0, 0, 0);
            Verify(rb4Events.Count == 4 && rb4Events.Count(e => e.Down && e.Code == "PageDown") == 1 && rb4Events.Count(e => e.Down && e.Code == "Slash") == 1, "RB4 axis neutral and hysteresis");
            // Windows GameInput supplies the message ID in report metadata. Byte 0 is a button mask.
            XboxInstrument.Decode(XboxInstrument.Family.Guitar, [0x90, 0x01, 0, 0, 0, 0x05, 0, 0, 0, 0], keys, strings, 110);
            Verify(keys.SetEquals(["Green", "Yellow", "Up"]), "Windows RB4 report without a prepended message ID");
            XboxInstrument.Decode(XboxInstrument.Family.Guitar, [], keys, strings, 110);
            Verify(keys.Count == 0, "empty reading releases held inputs");
            for (int i = 1; i <= 31; i++) foreach (int d in new[] { 1, 2 }) foreach (int soloBank in new[] { 0, 1 })
            {
                var bytes = new byte[] { 0, (byte)d, 0, 0, 0, 0, 0 };
                bytes[5 + soloBank] = (byte)i;
                XboxInstrument.Decode(XboxInstrument.Family.Guitar, bytes, keys, strings, 110);
                Verify(keys.SetEquals((soloBank == 1 ? GuitarHid.Solo : GuitarHid.Frets).Where((_, n) => (i & (1 << n)) != 0)
                    .Append(d == 1 ? "Up" : "Down")), "Xbox guitar chord");
            }
            XboxInstrument.Decode(XboxInstrument.Family.Guitar, [0xF0, 0x52, 146, 71, 0, 0, 0], keys, strings, 110);
            Verify(keys.SetEquals(["SoloGreen", "SoloRed", "SoloBlue", "SoloYellow", "SoloOrange", "Down", "Tilt", "Whammy"]), "Xbox alternate fret flags");
            XboxInstrument.DecodeButtons([1, 1, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0], keys);
            Verify(keys.SetEquals(["Start", "Select", "Green", "Yellow", "Down", "Orange"]), "Xbox button-only fallback");
            XboxInstrument.DecodeButtons(new byte[12], keys);
            Verify(keys.Count == 0, "Xbox button-only release");
            XboxInstrument.Decode(XboxInstrument.Family.Live, [3, 0, 8, 0, 255, 0, 128], keys, strings, 110);
            Verify(keys.SetEquals(["Green", "Blue", "Down"]), "Live black 1 + white 1");
            XboxInstrument.Decode(XboxInstrument.Family.Drums, [0, 16, 240, 3, 15, 0], keys, strings, 110);
            Verify(keys.SetEquals(["Kick", "RedPad", "GreenPad", "BlueCymbal"]), "Xbox drum velocity zones");
            for (int n = 0; n < 25; n++)
            {
                var piano = new byte[14]; piano[2] = 8; piano[5 + n / 8] = (byte)(128 >> (n % 8)); piano[13] = 128;
                GuitarHid.Decode(GuitarHid.Family.Piano, piano, keys, strings, 110);
                Verify(keys.SetEquals(["Piano" + (n + 1), "Power"]), "Pro Keys " + n);
            }
            keys.Clear(); DrumInputs.Xbox360(0xA381, keys);
            Verify(keys.SetEquals(["RedPad", "YellowCymbal", "Kick"]), "Xbox 360 pad + cymbal");
            GuitarHid.Decode(GuitarHid.Family.Drum3, [25, 12, 4], keys, strings, 200);
            Verify(keys.SetEquals(["YellowPad", "BlueCymbal", "Kick"]), "PS3 drum flags");
            var drums = new byte[49]; drums[4] = 8; drums[5] = 1; drums[42] = 111; drums[48] = 61;
            GuitarHid.Decode(GuitarHid.Family.Drum4, drums, keys, strings, 200);
            Verify(keys.SetEquals(["RedPad", "GreenCymbal", "Kick"]), "PS4 drum velocities");
            var dj = new byte[25]; dj[2] = 8; dj[0] = 6; dj[23] = 0x12;
            GuitarHid.Decode(GuitarHid.Family.DJ, dj, keys, strings, 110);
            Verify(keys.SetEquals(["LeftGreen", "RightRed"]), "turntable mirror buttons");
            var solo = new byte[47]; solo[4] = 8; solo[5] = 48; solo[46] = 31; solo[43] = 206; solo[44] = 208;
            GuitarHid.Decode(GuitarHid.Family.PS4, solo, keys, strings, 120);
            Verify(keys.SetEquals(GuitarHid.Solo.Concat(["Whammy", "Tilt", "Start", "Select"])), "solo fret row");
            keys.Clear(); strings.Update([129, 34, 0, 0, 0, 0], 200, keys); strings.AddEdges(200, keys);
            Verify(keys.SetEquals(["Green", "Up", "Down"]), "Pro string edges");
            keys.Clear(); strings.AddEdges(225, keys); Verify(keys.Count == 0, "String release");
            Console.WriteLine($"PASS {count} assertions. {all.Length} presets, {guitars} guitar profiles, {31 * guitars} chord cases, 248 HID and 124 Xbox guitar report cases. No OS key output.");
            return 0;
        }
        catch (Exception ex) { Console.Error.WriteLine(ex); return 1; }
    }
}
