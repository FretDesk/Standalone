using HidSharp;
using System.Buffers.Binary;
namespace FretDesk;

// HID report offsets after the ID byte. See the hardware references in the user guide.
// Do not write initialization packets or claim devices outside these receiver families.
sealed class GuitarHid : IDisposable
{
    internal enum Family { GH, RB, PS4, PS5, Live3, Live4, Praise, Pro, Piano, DJ, Drum3, Drum4 }
    static readonly Dictionary<string, Family> devices = new()
    {
        ["0738:8262"] = Family.Drum4,
        ["0E6F:0174"] = Family.Drum4,
        ["12BA:0210"] = Family.Drum3,
        ["12BA:0218"] = Family.Drum3,
        ["1BAD:0005"] = Family.Drum3,
        ["1BAD:3110"] = Family.Drum3,
        ["1BAD:3138"] = Family.Drum3,
        ["12BA:2330"] = Family.Piano,
        ["12BA:2338"] = Family.Piano,
        ["1BAD:3330"] = Family.Piano,
        ["1BAD:3338"] = Family.Piano,
        ["12BA:0140"] = Family.DJ,
        ["12BA:0100"] = Family.GH,
        ["1430:474C"] = Family.GH,
        ["12BA:0200"] = Family.RB,
        ["1BAD:0004"] = Family.RB,
        ["1BAD:3010"] = Family.RB,
        ["0314:0830"] = Family.Praise,
        ["0738:8261"] = Family.PS4,
        ["0E6F:0173"] = Family.PS4,
        ["0E6F:024A"] = Family.PS4,
        ["3651:1500"] = Family.PS4,
        ["3651:5500"] = Family.PS4,
        ["3958:5500"] = Family.PS4,
        ["0E6F:0249"] = Family.PS5,
        ["3651:1600"] = Family.PS5,
        ["3651:5600"] = Family.PS5,
        ["3958:5600"] = Family.PS5,
        ["12BA:074B"] = Family.Live3,
        ["1430:07BB"] = Family.Live4,
        ["12BA:2430"] = Family.Pro,
        ["12BA:2438"] = Family.Pro,
        ["12BA:2530"] = Family.Pro,
        ["12BA:2538"] = Family.Pro,
        ["1BAD:3430"] = Family.Pro,
        ["1BAD:3438"] = Family.Pro,
        ["1BAD:3530"] = Family.Pro,
        ["1BAD:3538"] = Family.Pro
    };
    internal static readonly string[] Frets = ["Green", "Red", "Yellow", "Blue", "Orange"];
    internal static readonly string[] Solo = ["SoloGreen", "SoloRed", "SoloYellow", "SoloBlue", "SoloOrange"];
    internal static readonly HashSet<string> Buttons = new(Frets.Concat(Solo).Concat(["Up", "Down", "Left", "Right", "Start", "Select", "Whammy", "Tilt", "White3"]));
    static readonly int[] gh = [2, 4, 1, 8, 16], rb = [2, 4, 8, 1, 16], straight = [1, 2, 4, 8, 16];
    readonly Family family;
    readonly HidStream stream;
    public bool HasReport { get; private set; }
    readonly byte[] data;
    readonly HashSet<string> state = new();
    readonly Strings strings = new();
    static int PayloadSize(Family f) => f switch { Family.Drum3 => 3, Family.Drum4 => 49, Family.Piano => 14, Family.DJ => 25, Family.PS4 => 47, Family.PS5 => 44, Family.Live3 => 7, Family.Live4 => 6, Family.Pro => 15, _ => 6 };
    static string Identity(HidDevice d) => $"{d.VendorID:X4}:{d.ProductID:X4}";
    static List<HidDevice> Find()
    {
        var matches = new List<HidDevice>();
        foreach (var device in DeviceList.Local.GetHidDevices().OrderBy(d => d.DevicePath, StringComparer.Ordinal))
        {
            try
            {
                if (devices.TryGetValue(Identity(device), out var kind) && device.GetMaxInputReportLength() >= PayloadSize(kind) + 1)
                    matches.Add(device);
            }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }
        return matches;
    }
    public static IEnumerable<Endpoint> List() => Find().Select((d, i) => devices[Identity(d)] is Family.Drum3 or Family.Drum4 ?
        new Endpoint("drumusb", i, $"{i + 1} · Drums {Identity(d)}") : devices[Identity(d)] is Family.Piano or Family.DJ ?
        new Endpoint("arcusb", i, $"{i + 1} · {devices[Identity(d)]} {Identity(d)}") : new Endpoint("hid", i, $"{i + 1} · Guitar {Identity(d)}"));
    public GuitarHid(Endpoint ep)
    {
        var device = Find().ElementAtOrDefault(ep.index);
        if (device == null || !ep.name.EndsWith(Identity(device))) throw new Exception("Guitar changed. Rescan devices.");
        family = devices[Identity(device)];
        data = new byte[device.GetMaxInputReportLength()];
        if (!device.TryOpen(out stream)) throw new Exception("Receiver unavailable. Check the Windows joystick option.");
        stream.ReadTimeout = 10;
    }
    public void Read(HashSet<string> pressed, long now)
    {
        try
        {
            var n = stream.Read(data);
            if (n <= 0) throw new IOException("Guitar disconnected.");
            if (n > PayloadSize(family) && data[0] <= 1)
            {
                Decode(family, data.AsSpan(1, n - 1), state, strings, now);
                HasReport = true;
            }
        }
        catch (TimeoutException) { }
        pressed.UnionWith(state);
        if (family == Family.Pro) strings.AddEdges(now, pressed);
    }
    static void Hat(int angle, HashSet<string> set)
    {
        if (angle is 7 or 0 or 1) set.Add("Up");
        if (angle is 3 or 4 or 5) set.Add("Down");
        if (angle is 1 or 2 or 3) set.Add("Right");
        if (angle is 5 or 6 or 7) set.Add("Left");
    }
    static void Colors(int bits, int[] masks, string[] names, HashSet<string> set)
    {
        for (int n = 0; n < 5; n++) if ((bits & masks[n]) != 0) set.Add(names[n]);
    }
    internal static void Decode(Family f, ReadOnlySpan<byte> data, HashSet<string> set, Strings strings, long now)
    {
        set.Clear(); if (data.Length < PayloadSize(f)) return;
        void Add(bool enabled, string key) { if (enabled) set.Add(key); }
        var ps = f is Family.PS4 or Family.PS5 or Family.Live4 or Family.Drum4;
        var offset = f == Family.PS5 ? 7 : ps || f == Family.Praise ? 4 : 0;
        var mask = BinaryPrimitives.ReadUInt16LittleEndian(data[offset..]);
        if (f is Family.Piano or Family.DJ)
        {
            Hat(data[2] & 15, set); Add((mask & 256) != 0, "View"); Add((mask & 512) != 0, "Start");
            if (f == Family.Piano) SpecialArcade.Keys(data.Slice(5, 4), data[13], set);
            else SpecialArcade.Deck(data[23] >> 4, data[23] & 7, (mask & 2) != 0, (mask & 4) != 0, set);
            return;
        }
        if (f == Family.Praise)
        {
            Hat(mask & 15, set); Colors(mask >> 4, straight, Frets, set);
            Add((mask & 512) != 0, "Tilt"); Add((mask & 1024) != 0, "Start"); Add((mask & 2048) != 0, "Select");
            Add(data[3] < 155, "Whammy"); return;
        }
        Add((mask & (ps ? 0x2000 : 0x200)) != 0, "Start"); Add((mask & (ps ? 0x1000 : 0x100)) != 0, "Select");
        Hat(ps ? mask & 15 : data[2] & 15, set);
        if (f is Family.Drum3 or Family.Drum4) { DrumInputs.Usb(mask, data, f == Family.Drum4, set); return; }
        if (f is Family.PS4 or Family.PS5)
        {
            int pos = f == Family.PS4 ? 45 : 42;
            Colors(data[pos], straight, Frets, set); Colors(data[pos + 1], straight, Solo, set);
            Add(data[pos - 2] > 70, "Whammy"); Add(data[pos - 1] > 145, "Tilt");
        }
        else if (f == Family.Pro)
        {
            strings.Update(data.Slice(9, 6), now, set);
            Add(data.Length > 17 && data[17] > 64, "Tilt");
        }
        else if (f is Family.Live3 or Family.Live4)
        {
            int bits = ps ? mask >> 4 : mask;
            // The first white button is Square, before the three black frets in the report.
            Colors(bits, rb, Frets, set); Add((bits & 32) != 0, "White3");
            if (ps) Add((mask & 0x8000) != 0, "Select");
            byte strum = data[ps ? 1 : 4]; Add(strum < 64, "Up"); Add(strum > 190, "Down");
            Add(data[ps ? 2 : 6] > 166, "Whammy");
            if (ps) Add(data[3] > 192, "Tilt");
            else if (data.Length >= 21) Add((BinaryPrimitives.ReadUInt16LittleEndian(data[19..]) & 1023) > 576, "Tilt");
        }
        else
        {
            Colors(mask, f == Family.GH ? gh : rb, f == Family.RB && (mask & 64) != 0 ? Solo : Frets, set);
            Add(data[5] > (f == Family.GH ? 161 : 70), "Whammy");
            if (f == Family.RB) Add((mask & 32) != 0, "Tilt");
            else if (data.Length >= 21) Add(BinaryPrimitives.ReadUInt16LittleEndian(data[19..]) > 576, "Tilt");
        }
    }
    public void Dispose() => stream.Dispose();
}

// The five color flags occupy the high bits of the first five string velocity bytes.
sealed class Strings
{
    readonly int[] velocity = new int[6];
    long up, down;
    public void Update(ReadOnlySpan<byte> data, long now, HashSet<string> set)
    {
        for (int i = 0; i < 6; i++)
        {
            if (i < 5 && (data[i] & 128) != 0) set.Add(GuitarHid.Frets[i]);
            int hit = data[i] & 127;
            if (hit > 0 && hit != velocity[i])
            {
                if (i % 2 == 0) up = now + 24; else down = now + 24;
            }
            velocity[i] = hit;
        }
    }
    public void AddEdges(long now, HashSet<string> set)
    {
        if (now < up) set.Add("Up"); if (now < down) set.Add("Down");
    }
}
