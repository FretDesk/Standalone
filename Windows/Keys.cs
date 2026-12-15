using System.Diagnostics;
using System.Runtime.InteropServices;

namespace FretDesk;

// No process handle, memory access, file lookup, or focus change is needed for the target.
static class GameFocus
{
    [DllImport("user32")] static extern nint GetForegroundWindow();
    [DllImport("user32")] static extern uint GetWindowThreadProcessId(nint h, out uint pid);
    [DllImport("user32")] static extern short GetAsyncKeyState(int vk);
    public static bool FunctionKey(int vk) => (GetAsyncKeyState(vk) & 0x8000) != 0;
    // The form, keyboard callback and controller loop each see foreground changes independently.
    [ThreadStatic] static uint lastPid;
    [ThreadStatic] static bool isGame;
    [ThreadStatic] static long nextCheck;
    public static uint Owner() { GetWindowThreadProcessId(GetForegroundWindow(), out var id); return id; }
    public static bool Stage()
    {
        var pid = Owner();
        if (pid == 0) { lastPid = 0; isGame = false; return false; }
        var now = Environment.TickCount64;
        if (pid != lastPid || now >= nextCheck)
        {
            lastPid = pid; isGame = false; nextCheck = now + 1000;
            try { using var app = Process.GetProcessById((int)pid); isGame = app.ProcessName.Equals("StageTour", StringComparison.OrdinalIgnoreCase); }
            catch (ArgumentException) { }
            catch (InvalidOperationException) { }
            catch (System.ComponentModel.Win32Exception) { }
        }
        return isGame;
    }
}

record struct KeyChange(string Code, bool Down);
sealed class Router
{
    readonly Action<KeyChange[], int> output;
    readonly KeyChange[] changes = new KeyChange[128];
    readonly HashSet<string> current = new(), desired = new(), ignore = new();
    readonly Dictionary<string, string> game, menu;
    bool live, menuMode;
    public Router(Dictionary<string, string> game, Dictionary<string, string> menu, Action<KeyChange> emit)
        : this(game, menu, (items, n) => { for (int i = 0; i < n; i++) emit(items[i]); }) { }
    public Router(Dictionary<string, string> game, Dictionary<string, string> menu, Action<KeyChange[], int> emit)
    {
        this.game = game; this.menu = menu; output = emit;
    }
    public static bool Strum(string k) => k is "ShiftRight" or "ControlRight";
    public static void Validate(string kind, Dictionary<string, string> bank)
    {
        if (bank.Count > 128) throw new Exception("Too many mappings.");
        foreach (var (input, target) in bank) if (!Signals.Known(kind, input) || !KeySink.Outputs.Contains(target))
            throw new Exception("Unknown control or game key.");
    }
    public void Frame(HashSet<string> sources, bool active, bool useMenu, HashSet<string>? repeats = null)
    {
        if (!active) { if (live) Release(); return; }
        if (!live || menuMode != useMenu)
        {
            Release(); live = true; menuMode = useMenu;
            ignore.UnionWith(sources); // Never play a held input on focus gain or a bank change.
        }
        ignore.IntersectWith(sources);
        var bank = useMenu ? menu : game;
        desired.Clear();
        foreach (var k in sources) if (!ignore.Contains(k) && bank.TryGetValue(k, out var v)) desired.Add(v);
        int n = 0;
        if (repeats != null) foreach (var k in repeats)
            if (bank.TryGetValue(k, out var v) && current.Remove(v)) changes[n++] = new(v, false);
        if (n == 0 && current.SetEquals(desired)) return;
        // Preserve fret-before-strum order in a single Windows input batch. No per-tick LINQ or lists.
        for (int phase = 0; phase < 2; phase++)
            foreach (var k in current)
                if (Strum(k) == (phase == 0) && !desired.Contains(k)) changes[n++] = new(k, false);
        for (int phase = 0; phase < 2; phase++)
            foreach (var k in desired)
                if (Strum(k) == (phase == 1) && !current.Contains(k)) changes[n++] = new(k, true);
        current.Clear();
        foreach (var k in desired) current.Add(k);
        if (n > 0) output(changes, n);
    }
    public void Release()
    {
        int n = 0;
        for (int phase = 0; phase < 2; phase++)
            foreach (var k in current) if (Strum(k) == (phase == 0)) changes[n++] = new(k, false);
        current.Clear(); ignore.Clear(); live = false;
        if (n > 0) output(changes, n);
    }
}

static class KeySink
{
    // Windows x64 INPUT. Extended scancodes below are encoded with bit 8.
    [StructLayout(LayoutKind.Explicit, Size = 40)]
    internal struct KeyInput
    {
        [FieldOffset(0)] public uint type;
        [FieldOffset(10)] public ushort scan;
        [FieldOffset(12)] public uint flags;
    }
    [DllImport("user32", SetLastError = true)] static extern uint SendInput(uint count, ref KeyInput input, int size);
    public static readonly Dictionary<string, int> Scan = Build();
    static Dictionary<string, int> Build()
    {
        var s = new Dictionary<string, int>
        {
            ["Escape"] = 1,
            ["Minus"] = 12,
            ["Equal"] = 13,
            ["Backspace"] = 14,
            ["Tab"] = 15,
            ["BracketLeft"] = 26,
            ["BracketRight"] = 27,
            ["Enter"] = 28,
            ["Semicolon"] = 39,
            ["ShiftLeft"] = 42,
            ["Backslash"] = 43,
            ["Comma"] = 51,
            ["Period"] = 52,
            ["Slash"] = 53,
            ["ShiftRight"] = 54,
            ["AltLeft"] = 56,
            ["Space"] = 57,
            ["ControlRight"] = 0x11d,
            ["ArrowUp"] = 0x148,
            ["ArrowDown"] = 0x150,
            ["ArrowLeft"] = 0x14b,
            ["ArrowRight"] = 0x14d,
            ["PageUp"] = 0x149,
            ["PageDown"] = 0x151,
            ["Home"] = 0x147,
            ["End"] = 0x14f
        };
        for (int n = 0; n < 10; n++) s["Digit" + ((n + 1) % 10)] = n + 2;
        foreach (var (row, start) in new[] { ("QWERTYUIOP", 16), ("ASDFGHJKL", 30), ("ZXCVBNM", 44) })
            for (int i = 0; i < row.Length; i++) s["Key" + row[i]] = i + start;
        for (int i = 1; i <= 8; i++) s["F" + i] = i + 58;
        return s;
    }
    // Only stock instrument/menu outputs. The controller cannot send arbitrary key sequences.
    public static readonly HashSet<string> Outputs = new(("Digit1 Digit2 Digit3 Digit4 Digit5 ShiftRight ControlRight " +
        "Escape PageDown Slash Space Backspace PageUp Home End AltLeft ArrowLeft ArrowRight ArrowUp ArrowDown Backslash " +
        "KeyA KeyS KeyD KeyF KeyJ KeyK KeyW KeyE KeyR KeyL KeyM").Split(' '));
    internal static KeyInput Encode(KeyChange e)
    {
        int id = Scan[e.Code];
        return new() { type = 1, scan = (ushort)(id & 255), flags = 8u | (id >= 256 ? 1u : 0u) | (e.Down ? 0u : 2u) };
    }
    public static void Send(KeyChange e)
    {
        if (!Outputs.Contains(e.Code)) throw new InvalidOperationException("Unknown output.");
        if (e.Down && !GameFocus.Stage()) return;
        var input = Encode(e);
        if (SendInput(1, ref input, 40) != 1 && e.Down)
            throw new Exception("Windows did not accept key output. Run the game and mapper at the same normal privilege level.");
    }
    internal static int Prepare(KeyChange[] events, int count, Span<KeyInput> target, bool allowDown)
    {
        int n = 0;
        for (int i = 0; i < count; i++)
        {
            var e = events[i];
            if (e.Down && !allowDown) continue;
            if (!Outputs.Contains(e.Code)) throw new InvalidOperationException("Unknown output.");
            target[n++] = Encode(e);
        }
        return n;
    }
    public static void SendBatch(KeyChange[] events, int count)
    {
        bool down = false;
        for (int i = 0; i < count; i++) down |= events[i].Down;
        bool allowed = down && GameFocus.Stage();
        Span<KeyInput> data = stackalloc KeyInput[count];
        int n = Prepare(events, count, data, allowed);
        if (n != 0 && SendInput((uint)n, ref data[0], 40) != n && allowed)
            throw new Exception("Windows did not accept key output. Run the game and mapper at the same normal privilege level.");
    }
}

// Only used for the optional keyboard source while the selected game is in front.
// Ignore synthetic events. No text, key history, or unassigned key data is collected.
sealed class KeyRemap : IDisposable
{
    delegate nint KeyboardCallback(int code, nint message, nint data);
    [DllImport("user32", SetLastError = true)] static extern nint SetWindowsHookExW(int id, KeyboardCallback callback, nint module, uint thread);
    [DllImport("user32")] static extern bool UnhookWindowsHookEx(nint handle);
    [DllImport("user32")] static extern nint CallNextHookEx(nint hook, int code, nint message, nint data);
    [DllImport("kernel32", CharSet = CharSet.Unicode)] static extern nint GetModuleHandleW(string? name);
    readonly nint handle;
    readonly KeyboardCallback callback;
    readonly Dictionary<int, string> binding = new();
    readonly Dictionary<int, string> held = new();
    public bool Failed { get; private set; }
    public KeyRemap(Dictionary<string, string> map)
    {
        foreach (var (from, to) in map) if (from != to) binding[KeySink.Scan[from]] = to;
        callback = Filter;
        if (binding.Count == 0) return;
        handle = SetWindowsHookExW(13, callback, GetModuleHandleW(null), 0);
        if (handle == 0) throw new Exception("Windows could not start foreground keyboard remapping.");
    }
    nint Filter(int code, nint message, nint data)
    {
        if (code >= 0 && GameFocus.Stage())
        {
            int flags = Marshal.ReadInt32(data, 8);
            int scan = Marshal.ReadInt32(data, 4) | ((flags & 1) << 8);
            if ((flags & 16) == 0 && binding.TryGetValue(scan, out var target))
            {
                try
                {
                    if ((flags & 128) != 0)
                    {
                        if (held.Remove(scan) && !held.ContainsValue(target)) KeySink.Send(new(target, false));
                        else if (!held.ContainsValue(target)) return CallNextHookEx(handle, code, message, data);
                    }
                    else if (!held.ContainsKey(scan))
                    {
                        if ((flags & 32) != 0 || GameFocus.FunctionKey(0x5b) || GameFocus.FunctionKey(0x5c) || GameFocus.FunctionKey(0xa2))
                            return CallNextHookEx(handle, code, message, data);
                        if (!held.ContainsValue(target)) KeySink.Send(new(target, true));
                        held[scan] = target;
                    }
                    return 1;
                }
                catch { Failed = true; }
            }
        }
        return CallNextHookEx(handle, code, message, data);
    }
    public void Dispose()
    {
        if (handle != 0) UnhookWindowsHookEx(handle);
        foreach (var target in held.Values.Distinct()) KeySink.Send(new(target, false));
        held.Clear(); GC.KeepAlive(callback);
    }
}
