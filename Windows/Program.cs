using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace FretDesk;

record Request(string op, Endpoint? device = null, Dictionary<string, string>? game = null, Dictionary<string, string>? menu = null, bool menuMode = false, string? mode = null);
static class Program
{
    [STAThread]
    static int Main(string[] args)
    {
        bool rb4 = args.SequenceEqual(["--rb4-soundcheck"]);
        bool system = args.SequenceEqual(["--system-gameinput"]);
        if (args.Length > 0 && !rb4 && !system)
        {
            if (args.Length == 2 && args[0] == "--self-test") return Checks.Run(args[1]);
            if (args.SequenceEqual(["--timing-test"])) return Timing.Run();
            if (args.SequenceEqual(["--check-host"]))
            {
                using var testRuntime = new XboxRuntime();
                ApplicationConfiguration.Initialize();
                using var window = new MapperWindow();
                return window.VerifyHidden();
            }
            return 2;
        }
        if (Updater.Local().Forward(args)) return 0;
        using var mutex = new Mutex(true, @"Local\FretDesk.Standalone.v1", out var first);
        if (!first) return 0;
        using var runtime = new XboxRuntime(!system);
        ApplicationConfiguration.Initialize();
        Application.Run(new MapperWindow(rb4));
        return 0;
    }
}
sealed partial class MapperWindow : Form
{
    static readonly string AppTitle = "FretDesk Standalone " + typeof(MapperWindow).Assembly.GetName().Version?.ToString(3);
    const string Home = "https://fret-desk.invalid/";
    readonly WebView2 view = new() { Dock = DockStyle.Fill };
    readonly System.Windows.Forms.Timer timer = new() { Interval = 15 };
    readonly System.Windows.Forms.Timer devicesChanged = new() { Interval = 450 };
    readonly byte[] page;
    Thread? pump;
    volatile bool stopped = true, menuMode, manual;
    bool closed, prevToggle;
    volatile int session;
    Request? current;
    KeyRemap? remap;
    bool checking;
    public int VerifyHidden()
    {
        // Create a handle for WebView2 but never show the form. No device or output session is permitted.
        checking = true;
        int result = 1;
        using var context = new ApplicationContext();
        using var timeout = new System.Windows.Forms.Timer { Interval = 16000 };
        timeout.Tick += (_, _) => context.ExitThread();
        _ = Handle; _ = view.Handle;
        BeginInvoke(async () =>
        {
            try
            {
                await Initialize();
                for (int i = 0; i < 60; i++)
                {
                    await Task.Delay(130);
                    var ok = await view.CoreWebView2.ExecuteScriptAsync("document.querySelectorAll('.profile').length===92 && !!document.getElementById('liveStatus') && document.querySelectorAll('[role=alert]').length===0 && window.fretDeskReceivedList===true");
                    if (ok == "true")
                    {
                        Console.WriteLine("PASS Hidden WebView2 loaded 92 entries. Device list bridge responded. Output disabled.");
                        await VerifySoundcheck();
                        result = 0; break;
                    }
                }
            }
            catch (Exception ex) { Console.Error.WriteLine(ex); }
            finally { context.ExitThread(); }
        });
        timeout.Start(); Application.Run(context); closed = true; timer.Dispose(); devicesChanged.Dispose(); return result;
    }
    readonly bool rb4;
    List<Endpoint> available = [];
    public MapperWindow(bool rb4 = false)
    {
        this.rb4 = rb4;
        Text = AppTitle; StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.FromArgb(16, 18, 21); MinimumSize = new(820, 580);
        var bounds = Screen.PrimaryScreen?.WorkingArea ?? new Rectangle(0, 0, 1280, 800);
        Size = new(Math.Min(bounds.Width, 1450), Math.Min(bounds.Height, 940));
        using var stream = typeof(MapperWindow).Assembly.GetManifestResourceStream("index.html")!;
        using var reader = new MemoryStream(); stream.CopyTo(reader); page = reader.ToArray();
        Controls.Add(view); Shown += async (_, _) => await Initialize();
        timer.Tick += (_, _) => Tick();
        devicesChanged.Tick += (_, _) => { devicesChanged.Stop(); Post(new { type = "devicechange" }); };
        FormClosing += (_, _) => { closed = true; updateRequest?.Cancel(); Stop(); timer.Dispose(); devicesChanged.Dispose(); };
    }
    protected override void WndProc(ref Message m)
    {
        base.WndProc(ref m);
        // WM_DEVICECHANGE / DBT_DEVNODES_CHANGED can arrive in bursts on wake.
        if (m.Msg == 0x219 && m.WParam == 7 && !closed && !checking && view?.CoreWebView2 != null)
        {
            devicesChanged.Stop(); devicesChanged.Start();
        }
    }
    async Task Initialize()
    {
        try
        {
            var local = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "FretDesk Standalone", checking ? "Verification" : "WebView");
            var env = await CoreWebView2Environment.CreateAsync(null, local);
            await view.EnsureCoreWebView2Async(env);
            var web = view.CoreWebView2;
            web.Settings.AreDefaultContextMenusEnabled = false; web.Settings.AreDevToolsEnabled = false;
            web.Settings.AreBrowserAcceleratorKeysEnabled = false; web.Settings.IsStatusBarEnabled = false;
            web.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
            web.WebResourceRequested += (_, a) =>
            {
                bool home = a.Request.Uri == Home;
                a.Response = env.CreateWebResourceResponse(new MemoryStream(home ? page : []), home ? 200 : 404, home ? "OK" : "Not Found",
                    "Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store");
            };
            web.NavigationStarting += (_, a) => { a.Cancel = a.Uri != Home; Stop(); };
            web.NewWindowRequested += (_, a) => a.Handled = true;
            web.ProcessFailed += (_, _) => Stop();
            if (rb4) await web.AddScriptToExecuteOnDocumentCreatedAsync("window.startRb4Soundcheck=true");
            if (checking) await web.AddScriptToExecuteOnDocumentCreatedAsync("window.chrome.webview.addEventListener('message',e=>{if(e.data.type==='devices')window.fretDeskReceivedList=true})");
            web.WebMessageReceived += (_, a) =>
            {
                if (a.Source != Home) return;
                try { var req = JsonSerializer.Deserialize<Request>(a.WebMessageAsJson); if (req != null) Command(req); }
                catch (Exception e) { if (checking) Console.Error.WriteLine(e); Stop(); Post(new { type = "error", message = e.Message }); }
            };
            web.NavigationCompleted += (_, a) => { if (a.IsSuccess) OnUpdateStartup(); };
            web.Navigate(Home);
        }
        catch (Exception e)
        {
            if (checking) throw;
            MessageBox.Show(this, "The Windows interface needs the Microsoft Edge WebView2 Runtime.\n" + e.Message, Text); Close();
        }
    }
    void Post(object data)
    {
        if (closed || IsDisposed) return;
        view.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(data));
    }
    void Later(int token, Action action)
    {
        if (closed || IsDisposed) return;
        try { BeginInvoke(() => { if (token == session && !closed) action(); }); } catch (InvalidOperationException) { }
    }
    async Task Scan(int token)
    {
        try
        {
            var list = await Task.Run(() => Hardware.List());
            if (closed || token != session) return;
            available = list;
            Post(new { type = "devices", devices = list });
        }
        catch (Exception ex)
        {
            if (!closed && token == session) Post(new { type = "error", message = ex.Message });
        }
    }
    void Command(Request req)
    {
        if (checking && verifyingSources) { SimulateController(req); return; }
        if (checking && req.op != "list") return;
        if (!checking && UpdateCommand(req)) return;
        if (req.op == "stop") { Stop(); Post(new { type = "stopped" }); return; }
        if (req.op == "list") { Stop(); available = []; _ = Scan(session); return; }
        if (req.op == "toggle") { menuMode = !menuMode; return; }
        if (req.op != "test" && req.op != "play") return;
        Stop();
        if (updateState=="downloading") updateRequest?.Cancel();
        // XboxInstrument opens and verifies its own receiver. Avoid a second cold
        // list/open race. Other input sources retain their live identity check.
        if (req.device is null || !available.Contains(req.device)) throw new Exception("Choose a connected device or click Refresh.");
        if (req.device.kind != "gip" && !Hardware.List(false).Contains(req.device))
        {
            Post(new { type = "disconnected" }); return;
        }
        if (req.game is null || req.menu is null) throw new Exception("Missing mappings.");
        Router.Validate(req.device.kind, req.game); Router.Validate(req.device.kind, req.menu);
        if (req.op == "play" && req.game.Count < 1) throw new Exception("Map a controller first.");
        current = req; menuMode = req.menuMode; manual = req.op == "play"; stopped = false; prevToggle = false;
        int token = session;
        if (req.device.kind != "key")
        {
            pump = new Thread(() => Run(req, token)) { IsBackground = true, Name = "Controller input" };
            pump.Start();
        }
        timer.Start();
        Post(new { type = "started", mode = req.op, menuMode });
    }
    bool lastMode;
    bool? lastFocus;
    long checkMidiAfter;
    void Disconnected() { Stop(); Post(new { type = "disconnected" }); }
    void Tick()
    {
        if (current == null || stopped) return;
        try
        {
            // WinMM input ports can disappear without a final note or read error.
            // Check the selected port on the UI timer, outside the note processing loop.
            if (current.device is { kind: "midi" } port && Environment.TickCount64 >= checkMidiAfter)
            {
                checkMidiAfter = Environment.TickCount64 + 750;
                if (Hardware.MidiPort((uint)port.index) != port) { Disconnected(); return; }
            }
            bool live = manual && GameFocus.Stage();
            if (live && GameFocus.FunctionKey(0x79)) { Stop(); Post(new { type = "stopped" }); return; } // F10
            bool key = live && GameFocus.FunctionKey(0x78); // F9
            if (key && !prevToggle) menuMode = !menuMode;
            prevToggle = key;
            if (remap?.Failed == true) throw new Exception("Windows could not deliver a mapped key.");
            if (remap != null && (!live || lastMode != menuMode)) { remap.Dispose(); remap = null; }
            if (live && current.device!.kind == "key" && remap == null) remap = new KeyRemap((menuMode ? current.menu : current.game)!);
            if (lastFocus != live || lastMode != menuMode)
            {
                if (manual) Text = $"{AppTitle}   |   {(live ? "Live" : "Paused")} · {(menuMode ? "Menu" : "Gameplay")}   |   F9 Switch set   ·   F10 Stop";
                Post(new { type = "focus", live, menuMode }); lastFocus = live; lastMode = menuMode;
            }
        }
        catch (Exception ex) { Stop(); Post(new { type = "error", message = ex.Message }); }
    }
    void Run(Request req, int token)
    {
        var router = new Router(req.game!, req.menu!, KeySink.SendBatch);
        var old = new HashSet<string>();
        var clock = Stopwatch.StartNew();
        bool opened = false;
        try
        {
            using var input = new Hardware(req.device!);
            opened = true;
            using var pacing = new InputClock(req.device!.kind is "joy" or "xi" or "proxi" or "gip" or "arcxi" or "djxi" or "drumxi");
            bool? waiting = null;
            while (!stopped && session == token)
            {
                input.Read(clock.ElapsedMilliseconds);
                if (req.op == "play")
                {
                    // Focus checks run at input speed even while the window is minimized.
                    bool live = input.ReadyForPlay(GameFocus.Stage(), clock.ElapsedMilliseconds);
                    router.Frame(input.Pressed, live && !stopped && session == token, menuMode, input.Repeated);
                }
                else
                {
                    // This path observes a selected controller only. Keyboard learning
                    // stays in WebView2. Output is gated separately in the play branch.
                    if (req.device.kind != "midi" && waiting != input.WaitingForReport && (!input.WaitingForReport || clock.ElapsedMilliseconds >= 2000))
                    {
                        bool pending = input.WaitingForReport;
                        waiting = pending;
                        Later(token, () => Post(new { type = "signal", waiting = pending }));
                    }
                    if (!old.SetEquals(input.Pressed) || input.Repeated.Count > 0)
                    {
                        var keys = input.Pressed.ToArray();
                        var repeated = keys.Length > 0 ? input.Repeated.ToArray() : Array.Empty<string>();
                        var time = clock.ElapsedMilliseconds;
                        Later(token, () => Post(new { type = "inputs", keys, repeated, time }));
                        old.Clear(); old.UnionWith(input.Pressed);
                    }
                }
                input.WaitNext(pacing);
            }
        }
        catch (IOException) when (opened || req.device!.kind == "gip")
        {
            Later(token, Disconnected);
        }
        catch (Exception e) { Later(token, () => { Stop(); Post(new { type = "error", message = e.Message }); }); }
        finally { router.Release(); }
    }
    void Stop()
    {
        timer.Stop(); stopped = true; session++; current = null; manual = false;
        remap?.Dispose(); remap = null;
        pump?.Join(600); pump = null;
        lastMode = false; lastFocus = null;
        if (!closed) Text = AppTitle;
    }
}
