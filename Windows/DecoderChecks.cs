namespace FretDesk;

static partial class Checks
{
    // Exercise the decoders, independently of the UI's list of assignable controls.
    // A simulated report can test a decoder but cannot establish a real adapter's wiring.
    static HashSet<string> DecodeSignals(Sample s)
    {
        var seen = new HashSet<string>();
        var keys = new HashSet<string>();
        var strings = new Strings();
        void Record() { seen.UnionWith(keys); keys.Clear(); }
        void Axis(string[] names)
        {
            foreach (string axis in names) foreach (int delta in new[] { 20000, -20000 })
            {
                int direction = Hardware.AxisDirection(delta, false);
                if (direction != 0) seen.Add(axis + (direction > 0 ? "+" : "-"));
            }
        }
        if (s.kind == "key") return new HashSet<string>(KeySink.Scan.Keys);
        if (s.kind == "midi")
        {
            for (uint note = 0; note < 128; note++)
            {
                var id = Signals.MidiHit(0x7f0090 | (note << 8));
                if (id >= 0) seen.Add(Signals.Notes[id]);
            }
        }
        else if (s.kind == "joy")
        {
            for (int i = 0; i < 32; i++) { Signals.JoystickButtons(1u << i, 65535, keys); Record(); }
            for (uint i = 0; i < 36000; i += 4500) { Signals.JoystickButtons(0, i, keys); Record(); }
            Axis(Signals.Axis);
        }
        else if (s.kind is "xi" or "drumxi" or "proxi" or "arcxi" or "djxi")
        {
            void Read(Hardware.XiState x) { Hardware.DecodeXbox(s.kind, x, strings, keys, 100); Record(); }
            for (int i = 0; i < 16; i++) Read(new() { buttons = (ushort)(1 << i) });
            Read(new() { left = 255, right = 255, lx = -1, ly = -1, rx = -1, ry = -1 });
            if (s.kind == "drumxi") Read(new() { buttons = 0xd200 });
            if (s.kind == "xi") Axis(Signals.Sticks);
        }
        else
        {
            var family = s.id switch
            {
                "rb-ps3" or "rb-wii" => GuitarHid.Family.RB,
                "rb4-ps4" or "riff-ps" or "crkd-ps" => GuitarHid.Family.PS4,
                "ghl-ps3" => GuitarHid.Family.Live3,
                "ghl-ps4" => GuitarHid.Family.Live4,
                "guitar-praise" => GuitarHid.Family.Praise,
                "rb3-pro-ps3" or "rb3-pro-wii" => GuitarHid.Family.Pro,
                "rb3-keys-ps3" or "rb3-keys-wii" => GuitarHid.Family.Piano,
                "dj-ps3" => GuitarHid.Family.DJ,
                "rb4-drums-ps4" => GuitarHid.Family.Drum4,
                "rb-drums-ps3" or "rb-drums-wii" => GuitarHid.Family.Drum3,
                _ => GuitarHid.Family.GH
            };
            var xbox = s.id == "ghl-xb1" ? XboxInstrument.Family.Live : s.mode == "guitar" ? XboxInstrument.Family.Guitar : XboxInstrument.Family.Drums;
            var bytes = new byte[64];
            void Feed()
            {
                if (s.kind == "gip") XboxInstrument.Decode(xbox, bytes, keys, strings, 100);
                else GuitarHid.Decode(family, bytes, keys, strings, 100);
                Record();
            }
            Feed();
            // Sweep hat directions, velocity fields, axes and single button bits.
            for (int pos = 0; pos < bytes.Length; pos++)
            {
                foreach (byte v in new byte[] { 1, 2, 4, 6, 8, 16, 32, 64, 128, 255 }) { bytes[pos] = v; Feed(); }
                bytes[pos] = 0;
            }
            if (family == GuitarHid.Family.RB) { bytes[0] = 0x5f; Feed(); }
            if (family == GuitarHid.Family.Drum3) { bytes[0] = 11; bytes[1] = 8; Feed(); }
        }
        return seen;
    }
    static void CheckDecoders(Sample[] profiles, Action<bool, string> verify)
    {
        int total = 0;
        foreach (var s in profiles)
        {
            var seen = DecodeSignals(s);
            foreach (string input in s.game.Keys)
                verify(seen.Contains(input), s.id + " cannot decode gameplay input " + input);
            foreach (var bank in new[] { s.game, s.menu })
            {
                foreach (var target in bank.Values.Distinct())
                {
                    verify(bank.Any(kv => kv.Value == target && seen.Contains(kv.Key)), s.id + " cannot produce " + target);
                    total++;
                }
            }
        }
        foreach (var (mask, label) in new[] { (1, "Up"), (2, "Down"), (4, "Left"), (8, "Right") })
        {
            var keys = new HashSet<string>();
            Hardware.DecodeXbox("proxi", new() { buttons = (ushort)mask }, new Strings(), keys, 50);
            verify(keys.SetEquals([label]), "Xbox 360 Pro Guitar direction " + label);
        }
        verify(Hardware.AxisDirection(8000, true) == 1 && Hardware.AxisDirection(8000, false) == 0 && Hardware.AxisDirection(-6000, true) == 0, "analog hysteresis");
        Console.WriteLine($"PASS {total} default keyboard targets across {profiles.Length} profiles reachable from simulated decoder signals and keyboard mappings.");
    }
}
