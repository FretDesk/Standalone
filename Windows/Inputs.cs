using System.Collections.Concurrent;
using System.Runtime.InteropServices;

namespace FretDesk;

record Endpoint(string kind, int index, string name, string? family = null);

// A Windows focus change can briefly interrupt raw GameInput readings.
// Only a previously working receiver can be retried. Stay idle until data
// returns, and never restart after a physical disconnect.
sealed class ReportRecovery
{
    bool wasLive, working;
    long retryAt = long.MaxValue;
    public bool Reopen(bool live, bool valid, long now)
    {
        if (live && !wasLive && working) retryAt = now + 500;
        wasLive = live;
        if (valid) working = true;
        if (!live || valid) retryAt = long.MaxValue;
        if (now < retryAt) return false;
        retryAt = long.MaxValue;
        return true;
    }
}

static class Signals
{
    public static readonly string[] Xbox = ["Up", "Down", "Left", "Right", "Start", "View", "L3", "R3", "LB", "RB", "", "", "A", "B", "X", "Y"];
    public static readonly string[] JoyButtons = Enumerable.Range(1, 32).Select(n => "J" + n).ToArray();
    public static readonly string[] Notes = Enumerable.Range(0, 128).Select(n => "N" + n).ToArray();
    public static readonly string[] Axis = ["X", "Y", "Z", "R", "U", "V"];
    public static readonly string[] Sticks = ["LX", "LY", "RX", "RY"];
    static readonly string[] Hats = ["HatUp", "HatRight", "HatDown", "HatLeft"];
    public static readonly HashSet<string> JoyCodes = new(JoyButtons.Concat(Hats).Concat(Axis.SelectMany(a => new[] { a + "+", a + "-" })));
    public static readonly HashSet<string> XiCodes = new(Xbox.Where(x => x != "").Concat(["LT", "RT"]).Concat(Sticks.SelectMany(a => new[] { a + "+", a + "-" })));
    public static bool Known(string kind, string name) => kind switch
    {
        "gip" or "drumusb" or "drumxi" => XboxInstrument.Buttons.Contains(name),
        "arcxi" or "djxi" or "arcusb" => SpecialArcade.Buttons.Contains(name),
        "hid" or "proxi" => GuitarHid.Buttons.Contains(name),
        "joy" => JoyCodes.Contains(name),
        "xi" => XiCodes.Contains(name),
        "key" => KeySink.Scan.ContainsKey(name),
        "midi" => Notes.Contains(name),
        _ => false
    };
    public static void Hat(uint angle, HashSet<string> pressed)
    {
        if (angle >= 36000) return;
        var pos = (int)((angle + 2250) / 4500) % 8;
        pressed.Add(Hats[pos / 2]);
        if ((pos & 1) != 0) pressed.Add(Hats[(pos / 2 + 1) % 4]);
    }
    public static void XboxButtons(ushort mask, byte lt, byte rt, HashSet<string> pressed)
    {
        for (int n = 0; n < Xbox.Length; n++) if ((mask & (1 << n)) != 0 && Xbox[n].Length > 0) pressed.Add(Xbox[n]);
        if (lt >= 100) pressed.Add("LT"); if (rt >= 100) pressed.Add("RT");
    }
    public static void JoystickButtons(uint mask, uint angle, HashSet<string> pressed)
    {
        for (int n = 0; n < 32; n++) if ((mask & (1u << n)) != 0) pressed.Add(JoyButtons[n]);
        Hat(angle, pressed);
    }
    public static int MidiHit(uint m) => (m & 0xf0) == 0x90 && (m & 0x7f0000) != 0 ? (int)(m >> 8) & 127 : -1;
}

sealed class Hardware : IDisposable
{
    [StructLayout(LayoutKind.Sequential)]
    internal struct XiState { public uint packet; public ushort buttons; public byte left, right; public short lx, ly, rx, ry; }
    [StructLayout(LayoutKind.Sequential)]
    struct Position
    {
        public uint size, flags, x, y, z, r, u, v, buttons, btn, pov, res1, res2;
    }
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct MidiCaps
    {
        public ushort manufacturer, product;
        public uint version;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string name;
        public uint support;
    }
    [StructLayout(LayoutKind.Explicit, Size = 20)]
    struct XiCapabilities { [FieldOffset(1)] public byte subType; }
    [DllImport("xinput1_4.dll")] static extern uint XInputGetCapabilities(uint index, uint flags, out XiCapabilities capabilities);
    internal static string? ControllerFamily(byte subtype) => subtype switch
    {
        6 or 7 or 11 => "guitar",
        8 => "drums",
        3 or 19 => "arcade",
        _ => null
    };
    [DllImport("xinput1_4.dll")] static extern uint XInputGetState(uint index, out XiState state);
    [DllImport("winmm.dll")] static extern uint joyGetNumDevs();
    [DllImport("winmm.dll")] static extern uint joyGetPosEx(uint index, ref Position pos);
    [DllImport("winmm.dll", CharSet = CharSet.Unicode)] static extern uint joyGetDevCapsW(nuint index, byte[] caps, uint size);
    [DllImport("winmm.dll")] static extern uint midiInGetNumDevs();
    [DllImport("winmm.dll", CharSet = CharSet.Unicode)] static extern uint midiInGetDevCapsW(nuint index, out MidiCaps caps, uint size);
    [DllImport("winmm.dll")] static extern uint midiInOpen(out nint input, uint id, MidiCallback fn, nint instance, uint flags);
    [DllImport("winmm.dll")] static extern uint midiInStart(nint h);
    [DllImport("winmm.dll")] static extern uint midiInStop(nint h);
    [DllImport("winmm.dll")] static extern uint midiInReset(nint h);
    [DllImport("winmm.dll")] static extern uint midiInClose(nint h);
    [UnmanagedFunctionPointer(CallingConvention.Winapi)]
    delegate void MidiCallback(nint h, uint message, nint instance, nuint param, nuint stamp);
    static Position PositionRequest() => new() { size = (uint)Marshal.SizeOf<Position>(), flags = 0xff, pov = 65535 };
    public static Endpoint? MidiPort(uint index)
    {
        if (index >= midiInGetNumDevs() || midiInGetDevCapsW(index, out var caps, (uint)Marshal.SizeOf<MidiCaps>()) != 0) return null;
        return new("midi", (int)index, (index + 1) + " · " + caps.name);
    }
    public static List<Endpoint> List(bool includeXbox = true)
    {
        var result = new List<Endpoint> { new("key", 0, "Keyboard · shared") };
        for (uint i = 0; i < 4; ++i) if (XInputGetState(i, out _) == 0)
        {
            string? family = XInputGetCapabilities(i, 0, out var caps) == 0 ? ControllerFamily(caps.subType) : null;
            result.Add(new("xi", (int)i, "XInput " + (i + 1) + (family == null ? "" : " · " + family), family));
            result.Add(new("proxi", (int)i, "Pro Guitar · XInput " + (i + 1)));
            result.Add(new("arcxi", (int)i, "Pro Keys · XInput " + (i + 1)));
            result.Add(new("drumxi", (int)i, "Rock Band drums · XInput " + (i + 1)));
            result.Add(new("djxi", (int)i, "Turntable · XInput " + (i + 1)));
        }
        if (includeXbox) result.AddRange(XboxInstrument.List());
        try { result.AddRange(GuitarHid.List()); } catch (IOException) { } catch (UnauthorizedAccessException) { }
        var count = Math.Min(16u, joyGetNumDevs());
        for (uint i = 0; i < count; ++i)
        {
            var pos = PositionRequest();
            if (joyGetPosEx(i, ref pos) != 0) continue;
            var buffer = new byte[728];
            var name = joyGetDevCapsW(i, buffer, (uint)buffer.Length) == 0 ?
                System.Text.Encoding.Unicode.GetString(buffer, 4, 64).TrimEnd('\0') : "Windows joystick";
            result.Add(new("joy", (int)i, (i + 1) + " · " + name));
        }
        uint countMidi = midiInGetNumDevs();
        for (uint i = 0; i < countMidi; i++) if (MidiPort(i) is { } port) result.Add(port);
        return result;
    }
    readonly Endpoint ep;
    readonly GuitarHid? guitar;
    XboxInstrument? xbox;
    readonly ReportRecovery recovery = new();
    public bool ReadyForPlay(bool live, long now)
    {
        if (xbox == null) return live;
        if (recovery.Reopen(live, xbox.ValidReading, now) && xbox.Unique)
        {
            xbox.Dispose();
            xbox = null;
            xbox = new XboxInstrument(ep, requireUnique: true);
            return false;
        }
        return live && xbox.ValidReading;
    }
    public bool WaitingForReport => xbox is { HasReport: false } || guitar is { HasReport: false };
    readonly Strings strings = new();
    readonly int[] neutral = new int[6];
    readonly bool[] axisDown = new bool[6];
    readonly string[] axisPos, axisNeg;
    bool calibrated;
    nint midi;
    readonly MidiCallback receive;
    readonly ConcurrentQueue<int> hits = new();
    readonly AutoResetEvent? signal;
    readonly Dictionary<int, long> expires = new();
    public readonly HashSet<string> Pressed = new();
    public readonly HashSet<string> Repeated = new();
    public Hardware(Endpoint e)
    {
        ep = e;
        if (e.kind == "midi") signal = new(false);
        var axes = e.kind == "xi" ? Signals.Sticks : Signals.Axis;
        axisPos = axes.Select(a => a + "+").ToArray(); axisNeg = axes.Select(a => a + "-").ToArray();
        receive = (_, msg, _, value, _) =>
        {
            if (msg is 0x3c3 or 0x3cc && Signals.MidiHit((uint)value) is int n && n >= 0)
            {
                hits.Enqueue(n);
                try { signal?.Set(); } catch (ObjectDisposedException) { }
            }
        };
        if (ep.kind is "hid" or "arcusb" or "drumusb") guitar = new GuitarHid(ep);
        if (ep.kind == "gip") xbox = new XboxInstrument(ep);
        if (ep.kind == "midi")
        {
            var error = midiInOpen(out midi, (uint)e.index, receive, 0, 0x30000);
            if (error != 0) { midi = 0; signal?.Dispose(); throw new Exception("MIDI port unavailable. Close other users of this port and rescan."); }
            if (midiInStart(midi) != 0) { Dispose(); throw new Exception("MIDI input could not start."); }
        }
    }
    internal static int AxisDirection(int delta, bool held) => Math.Abs(delta) > (held ? 6500 : 13000) ? Math.Sign(delta) : 0;
    void Axis(int n, int value)
    {
        if (!calibrated) { neutral[n] = value; return; }
        int direction = AxisDirection(value - neutral[n], axisDown[n]);
        axisDown[n] = direction != 0;
        if (direction != 0) Pressed.Add(direction > 0 ? axisPos[n] : axisNeg[n]);
    }
    internal static void DecodeXbox(string kind, XiState x, Strings strings, HashSet<string> pressed, long now)
    {
        if (kind == "xi") Signals.XboxButtons(x.buttons, x.left, x.right, pressed);
        else if (kind == "drumxi") DrumInputs.Xbox360(x.buttons, pressed);
        else if (kind is "arcxi" or "djxi")
        {
            Span<byte> raw = stackalloc byte[4] { x.left, x.right, (byte)x.lx, (byte)(x.lx >> 8) };
            if (kind == "arcxi") SpecialArcade.Keys(raw, (byte)x.ry, pressed);
            else SpecialArcade.Deck(x.left, x.right, (x.buttons & 4096) != 0, (x.buttons & 8192) != 0, pressed);
            for (int i = 0; i < 6; i++) if ((x.buttons & (1 << i)) != 0) pressed.Add(Signals.Xbox[i]);
        }
        else if (kind == "proxi")
        {
            Span<byte> v = stackalloc byte[6] { (byte)x.ly, (byte)(x.ly >> 8), (byte)x.rx, (byte)(x.rx >> 8), (byte)x.ry, (byte)(x.ry >> 8) };
            strings.Update(v, now, pressed); strings.AddEdges(now, pressed);
            if ((x.buttons & 16) != 0) pressed.Add("Start");
            if ((x.buttons & 32) != 0) pressed.Add("Select");
            for (int i = 0; i < 4; i++) if ((x.buttons & (1 << i)) != 0) pressed.Add(Signals.Xbox[i]);
        }
    }
    public void Read(long now)
    {
        Pressed.Clear(); Repeated.Clear();
        if (guitar != null) guitar.Read(Pressed, now);
        else if (xbox != null) xbox.Read(Pressed, now);
        else if (ep.kind is "xi" or "arcxi" or "djxi" or "proxi" or "drumxi")
        {
            if (XInputGetState((uint)ep.index, out var x) != 0) throw new IOException("XInput device disconnected.");
            DecodeXbox(ep.kind, x, strings, Pressed, now);
            if (ep.kind == "xi")
            {
                Axis(0, x.lx); Axis(1, x.ly); Axis(2, x.rx); Axis(3, x.ry);
            }
        }
        else if (ep.kind == "joy")
        {
            var pos = PositionRequest();
            if (joyGetPosEx((uint)ep.index, ref pos) != 0) throw new IOException("Joystick disconnected.");
            Signals.JoystickButtons(pos.buttons, pos.pov, Pressed);
            Axis(0, (int)pos.x); Axis(1, (int)pos.y); Axis(2, (int)pos.z); Axis(3, (int)pos.r); Axis(4, (int)pos.u); Axis(5, (int)pos.v);
        }
        else if (ep.kind == "midi")
        {
            while (hits.TryDequeue(out var n))
            {
                if (expires.ContainsKey(n)) Repeated.Add(Signals.Notes[n]);
                expires[n] = now + 30;
            }
            foreach (var item in expires)
            {
                if (now >= item.Value) expires.Remove(item.Key); else Pressed.Add(Signals.Notes[item.Key]);
            }
        }
        calibrated = true;
    }
    public void Dispose()
    {
        guitar?.Dispose();
        xbox?.Dispose();
        if (midi != 0) { midiInStop(midi); midiInReset(midi); midiInClose(midi); midi = 0; GC.KeepAlive(receive); }
        signal?.Dispose();
    }
    public void WaitNext(InputClock pacing)
    {
        if (guitar != null) return; // Read blocks for the next report. Never add a sleep here.
        if (signal != null) { signal.WaitOne(expires.Count > 0 ? 1 : 8); return; }
        pacing.Next();
    }
}
