using System.Runtime.InteropServices;

namespace FretDesk;

// Windows SDK GameInput v0 for reports, with v4 background input if available.
// Use the documented COM interfaces only. No haptics, device writes or exclusive requests.
sealed class XboxInstrument : IDisposable
{
    internal enum Family { Guitar, Live, Drums }
    internal sealed class GuitarAxes
    {
        bool tiltReady, tilt, whammy;
        public void Filter(ReadOnlySpan<byte> body, HashSet<string> keys)
        {
            // A guitar left on a stand can report a fully raised neck on connection.
            // Arm tilt after neutral. Separate release thresholds ignore sensor noise.
            if (body[2] <= 110) tiltReady = true;
            tilt = tiltReady && body[2] > (tilt ? 110 : 145);
            whammy = body[3] > (whammy ? 48 : 70);
            if (tilt) keys.Add("Tilt"); else keys.Remove("Tilt");
            if (whammy) keys.Add("Whammy"); else keys.Remove("Whammy");
        }
    }
    static readonly Dictionary<string, Family> known = new()
    {
        ["0738:4161"] = Family.Guitar,
        ["0E6F:0170"] = Family.Guitar,
        ["0E6F:0248"] = Family.Guitar,
        ["3651:4161"] = Family.Guitar,
        ["3958:4161"] = Family.Guitar,
        ["1430:079B"] = Family.Live,
        ["0738:4262"] = Family.Drums,
        ["0E6F:0171"] = Family.Drums,
        ["3958:D300"] = Family.Drums
    };
    internal static readonly HashSet<string> Buttons = new(GuitarHid.Buttons.Concat(["RedPad", "YellowPad", "BluePad", "GreenPad", "Kick", "Kick2", "YellowCymbal", "BlueCymbal", "GreenCymbal"]));
    delegate void OnDevice(ulong token, nint context, nint device, ulong time, uint status, uint before);
    delegate int RegisterDevices(nint api, nint device, uint kinds, uint statusFilter, int enumeration, nint context, OnDevice handler, out ulong token);
    delegate byte Unregister(nint api, ulong token, ulong us);
    delegate nint DeviceInfo(nint device);
    delegate uint DeviceStatus(nint device);
    delegate int Current(nint api, uint kind, nint device, out nint reading);
    delegate byte Raw(nint reading, out nint report);
    delegate nuint Copy(nint report, nuint length, [Out] byte[] destination);
    delegate void BackgroundInput(nint instance, byte enabled);
    delegate nuint ReportSize(nint report);
    delegate uint GetButtons(nint reading, uint count, [Out] byte[] buttons);
    static T Method<T>(nint obj, int index) where T : Delegate =>
        Marshal.GetDelegateForFunctionPointer<T>(Marshal.ReadIntPtr(Marshal.ReadIntPtr(obj), IntPtr.Size * index));
    nint api, backgroundApi;
    readonly ManualResetEventSlim ready = new(false);
    readonly List<(nint pointer, string name, Family kind)> found = new();
    int selected = -1;
    Current? current;
    DeviceStatus? status;
    Raw? getRaw;
    Copy? copy;
    DeviceInfo? reportInfo;
    ReportSize? reportSize;
    GetButtons? getButtons;
    readonly byte[] buttons = new byte[12];
    internal bool HasReport { get; private set; }
    readonly byte[] buffer = new byte[128];
    readonly HashSet<string> state = new();
    readonly Strings strings = new();
    static Endpoint Descriptor(int index, string id, Family kind) => new("gip", index, $"{index + 1} · Xbox {kind} {id}");
    void Add(ulong token, nint context, nint device, ulong time, uint connected, uint before)
    {
        if ((connected & 1) == 0 || device == 0) return;
        try
        {
            var info = Method<DeviceInfo>(device, 3)(device);
            if (info == 0 || Marshal.ReadInt32(info) < 8) return;
            var id = $"{(ushort)Marshal.ReadInt16(info, 4):X4}:{(ushort)Marshal.ReadInt16(info, 6):X4}";
            if (!known.TryGetValue(id, out var kind)) return;
            lock (found)
            {
                if (found.Any(f => f.pointer == device)) return;
                Marshal.AddRef(device);
                found.Add((device, id, kind));
                ready.Set();
            }
        }
        catch (Exception) { /* Do not let managed exceptions escape a system callback. */ }
    }
    internal bool Unique => found.Count(f => f.name == found[selected].name) == 1;
    internal bool ValidReading { get; private set; }
    public XboxInstrument(Endpoint? ep = null, bool requireUnique = false)
    {
        api = XboxRuntime.Acquire();
        try
        {
            if (ep != null)
            {
                // IGameInput v4. EnableBackgroundInput is slot 13 on this interface only.
                var iid = new Guid("F2DAAE4C-4D21-4250-8953-4F791E6279AB");
                if (Marshal.QueryInterface(api, in iid, out backgroundApi) >= 0 && backgroundApi != 0)
                    Method<BackgroundInput>(backgroundApi, 13)(backgroundApi, 1);
            }
            var remove = Method<Unregister>(api, 13);
            OnDevice callback = Add;
            // GameInputKindRawDeviceReport, GameInputDeviceConnected, GameInputBlockingEnumeration.
            if (Method<RegisterDevices>(api, 9)(api, 0, 1, 1, 2, 0, callback, out ulong token) < 0)
                throw new IOException("Could not enumerate Xbox receivers.");
            // The initial enumeration can finish before a wireless receiver arrives.
            // Keep the callback alive briefly on a cold scan, never in the polling loop.
            try { ready.Wait(550); }
            finally { remove(api, token, ulong.MaxValue); GC.KeepAlive(callback); }
            found.Sort((a, b) => string.CompareOrdinal(a.name, b.name));
            if (ep == null) return;
            selected = ep.index;
            if (selected < 0 || selected >= found.Count || Descriptor(selected, found[selected].name, found[selected].kind) != ep || (requireUnique && !Unique))
                throw new IOException("Xbox instrument changed. Reconnect it and click Refresh.");
            current = Method<Current>(api, 4);
            status = Method<DeviceStatus>(found[selected].pointer, 4);
        }
        catch { Dispose(); throw; }
    }
    public static List<Endpoint> List()
    {
        try
        {
            using var devices = new XboxInstrument();
            return devices.found.Select((v, i) => Descriptor(i, v.name, v.kind)).ToList();
        }
        catch (Exception ex) when (ex is IOException or DllNotFoundException or EntryPointNotFoundException or BadImageFormatException or COMException) { return []; }
    }
    public void Read(HashSet<string> keys, long now)
    {
        var dev = found[selected];
        if ((status!(dev.pointer) & 1) == 0) throw new IOException("Xbox instrument disconnected. Reconnect it and click Refresh.");
        state.Clear();
        ValidReading = false;
        if (current!(api, 1, dev.pointer, out nint reading) < 0 || reading == 0) return;
        try
        {
            // Axis changes can share a timestamp with the previous report.
            getRaw ??= Method<Raw>(reading, 7);
            if (getRaw(reading, out nint report) != 0 && report != 0)
            {
                try
                {
                    reportInfo ??= Method<DeviceInfo>(report, 4);
                    reportSize ??= Method<ReportSize>(report, 5);
                    copy ??= Method<Copy>(report, 6);
                    nint info = reportInfo(report);
                    int id = info == 0 ? -1 : Marshal.ReadInt32(info, 4);
                    nuint n = reportSize(report);
                    int minimum = dev.kind == Family.Drums ? 6 : 7;
                    if (id == (dev.kind == Family.Live ? 0x21 : 0x20) && n >= (nuint)minimum && n <= (nuint)buffer.Length && copy(report, n, buffer) == n)
                    {
                        Decode(dev.kind, buffer.AsSpan(0, (int)n), state, strings, now);
                        if (dev.kind == Family.Guitar) axes.Filter(buffer, state);
                        HasReport = ValidReading = true;
                        keys.UnionWith(state);
                        return;
                    }
                }
                finally { Marshal.Release(report); }
            }
            // RB4 can also expose its 12 digital buttons without a raw payload.
            if (dev.kind == Family.Guitar && dev.name is "0738:4161" or "0E6F:0170")
            {
                getButtons ??= Method<GetButtons>(reading, 11);
                if (getButtons(reading, (uint)buttons.Length, buttons) == buttons.Length)
                {
                    ValidReading = true;
                    DecodeButtons(buttons, state);
                    if (state.Count > 0) HasReport = true;
                }
            }
            keys.UnionWith(state);
        }
        finally { Marshal.Release(reading); }
    }
    static readonly string[] rbButtons = ["Start", "Select", "Green", "Red", "Blue", "Yellow", "Up", "Down", "Left", "Right", "Orange", ""];
    readonly GuitarAxes axes = new();
    internal static void DecodeButtons(ReadOnlySpan<byte> b, HashSet<string> keys)
    {
        keys.Clear();
        if (b.Length != rbButtons.Length) return;
        for (int i = 0; i < rbButtons.Length; i++) if (b[i] != 0 && rbButtons[i].Length != 0) keys.Add(rbButtons[i]);
    }
    internal static void Decode(Family kind, ReadOnlySpan<byte> b, HashSet<string> keys, Strings strings, long time)
    {
        keys.Clear();
        // GetReportInfo supplies the command ID. The payload starts at the button mask.
        if (kind == Family.Live)
        {
            if (b.Length >= 7) GuitarHid.Decode(GuitarHid.Family.Live3, b, keys, strings, time);
            return;
        }
        if (b.Length < (kind == Family.Drums ? 6 : 7)) return;
        void Add(bool on, string k) { if (on) keys.Add(k); }
        Add((b[0] & 4) != 0, "Start"); Add((b[0] & 8) != 0, "Select");
        Add((b[1] & 1) != 0, "Up"); Add((b[1] & 2) != 0, "Down"); Add((b[1] & 4) != 0, "Left"); Add((b[1] & 8) != 0, "Right");
        if (kind == Family.Drums)
        {
            Add((b[1] & 16) != 0, "Kick"); Add((b[1] & 32) != 0, "Kick2");
            Add((b[2] & 240) != 0, "RedPad"); Add((b[2] & 15) != 0, "YellowPad");
            Add((b[3] & 240) != 0, "BluePad"); Add((b[3] & 15) != 0, "GreenPad");
            Add((b[4] & 240) != 0, "YellowCymbal"); Add((b[4] & 15) != 0, "BlueCymbal"); Add((b[5] & 240) != 0, "GreenCymbal");
            Add((b[0] & 16) != 0, "Green"); Add((b[0] & 32) != 0, "Red"); Add((b[0] & 64) != 0, "Blue"); Add((b[0] & 128) != 0, "Yellow");
        }
        else
        {
            for (int i = 0; i < 5; i++)
            {
                Add((b[5] & (1 << i)) != 0, GuitarHid.Frets[i]);
                Add((b[6] & (1 << i)) != 0, GuitarHid.Solo[i]);
            }
            if (((b[5] | b[6]) & 31) == 0)
            {
                var bank = (b[1] & 64) != 0 ? GuitarHid.Solo : GuitarHid.Frets;
                Add((b[0] & 16) != 0, bank[0]); Add((b[0] & 32) != 0, bank[1]); Add((b[0] & 128) != 0, bank[2]);
                Add((b[0] & 64) != 0, bank[3]); Add((b[1] & 16) != 0, bank[4]);
            }
            Add(b[2] > 145, "Tilt"); Add(b[3] > 70, "Whammy");
        }
    }
    public void Dispose()
    {
        ready.Dispose();
        if (backgroundApi != 0)
        {
            Method<BackgroundInput>(backgroundApi, 13)(backgroundApi, 0);
            Marshal.Release(backgroundApi); backgroundApi = 0;
        }
        foreach (var item in found) Marshal.Release(item.pointer);
        found.Clear();
        if (api != 0) { Marshal.Release(api); api = 0; }
    }
}
