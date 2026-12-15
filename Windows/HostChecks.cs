namespace FretDesk;

sealed partial class MapperWindow
{
    // Only --check-host enters this path, after the real startup scan.
    // No Hardware instance, key sink or live mapper can run here.
    static readonly Endpoint testRb4 = new("gip", 0, "1 · Xbox Guitar 0738:4161");
    Endpoint testDevice = testRb4;
    bool verifyingSources, attached;
    int testRuns;
    void SimulateController(Request req)
    {
        if (req.op == "list") Post(new { type = "devices", devices = attached ? new[] { testDevice } : Array.Empty<Endpoint>() });
        else if (req.op == "stop") Post(new { type = "stopped" });
        else if (req.op == "test" && req.device == testDevice)
        {
            testRuns++;
            Post(new { type = "started", mode = "test", menuMode = false });
        }
        else throw new Exception("Unexpected command during Soundcheck verification: " + req.op);
    }
    async Task VerifySoundcheck()
    {
        verifyingSources = true;
        var web = view.CoreWebView2;
        async Task Expect(string condition)
        {
            for (int i = 0; i < 60; i++)
            {
                if (await web.ExecuteScriptAsync(condition) == "true") return;
                await Task.Delay(25);
            }
            throw new Exception("Soundcheck check failed: " + condition);
        }
        const string refresh = "document.querySelector('[data-do=scan]').click()";
        const string running = "!!document.querySelector('[data-do=stop]') && !document.querySelector('[data-do=scan]').disabled";
        await web.ExecuteScriptAsync("document.querySelector('[data-id=rb4-xbox]').click()");
        attached = true;
        await web.ExecuteScriptAsync(refresh);
        await Expect("document.getElementById('device').value==='0'");
        await web.ExecuteScriptAsync("document.querySelector('[data-tab=test]').click()");
        await Expect(running);
        await web.ExecuteScriptAsync(refresh);
        await Expect(running);
        if (testRuns != 2) throw new Exception("Refresh did not reopen the same Soundcheck device.");
        Post(new { type = "signal", waiting = true });
        await Expect("document.getElementById('checkPrompt').textContent.includes('no button data')");
        Post(new { type = "signal", waiting = false });
        var keys = new HashSet<string>();
        var axes = new XboxInstrument.GuitarAxes();
        var strings = new Strings();
        long time = 0;
        void Feed(byte fret, byte direction)
        {
            byte[] body = [0, direction, 0xfa, 0, 0x40, fret, 0, 0, 0, 0];
            XboxInstrument.Decode(XboxInstrument.Family.Guitar, body, keys, strings, time);
            axes.Filter(body, keys);
            Post(new { type = "inputs", keys = keys.ToArray(), time });
            time += 55;
        }
        Feed(0, 0);
        for (int i = 0; i < 5; i++) { Feed((byte)(1 << i), 0); Feed(0, 0); }
        Feed(5, 1); Feed(5, 0); Feed(5, 2); Feed(0, 0);
        await Expect("document.getElementById('guitarCheck').textContent.includes('5/5 · Chord + strum 2/2') && document.querySelector('[data-watch=Tilt] b').textContent==='0'");
        attached = false;
        await web.ExecuteScriptAsync(refresh);
        await Expect("document.getElementById('device').value==='' && !!document.querySelector('[data-do=cancelWait]') && document.querySelector('[data-watch=Green] b').textContent==='0'");
        attached = true;
        Post(new { type = "devicechange" });
        await Expect(running);
        if (testRuns != 3) throw new Exception("The receiver did not reconnect.");
        Console.WriteLine("PASS Simulated RB4 in WebView2. Refresh, silent device, frets 5/5, chord + strum 2/2, disconnect, automatic test restart.");
        // Exercise all other Windows input source types across the actual WebView2 bridge.
        (string profile, string kind, string name, string input, string action)[] cases = [
            ("gh-wii-elecom","joy","1 · USB adapter","J4","Green"),
            ("gh-360","xi","XInput 1","A","Green"),
            ("rb4-ps4","hid","1 · Guitar 0738:8261","SoloGreen","Green"),
            ("rb3-pro-360","proxi","Pro Guitar · XInput 1","Green","Green"),
            ("rb-drums-360","drumxi","Rock Band drums · XInput 1","Kick","Kick"),
            ("rb-drums-wii","drumusb","1 · Drums 1BAD:0005","RedPad","RedPad"),
            ("rb3-keys-360","arcxi","Pro Keys · XInput 1","Piano1","Lane1"),
            ("dj-360","djxi","Turntable · XInput 1","LeftGreen","Lane1"),
            ("dj-ps3","arcusb","1 · DJ 12BA:0140","RightRed","Lane2"),
            ("midi-roland-td17","midi","1 · TD-17","N36","Kick"),
            ("rcm-keyjam","key","Keyboard · shared","Digit1","Green")
        ];
        foreach (var item in cases)
        {
            await web.ExecuteScriptAsync("document.querySelector('[data-do=stop]').click()");
            await Expect("!!document.querySelector('[data-do=test]')");
            testDevice = new(item.kind, 0, item.name);
            await web.ExecuteScriptAsync($"document.querySelector('[data-id={item.profile}]').click();{refresh}");
            await Expect("document.getElementById('device').options.length===2 && !document.querySelector('[data-do=scan]').disabled");
            await web.ExecuteScriptAsync("(()=>{const d=document.getElementById('device');d.value='0';d.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('[data-do=test]').click()})()");
            await Expect(running);
            int before = testRuns;
            await web.ExecuteScriptAsync(refresh);
            await Expect(running);
            if (testRuns != before + 1) throw new Exception("Failed to resume " + item.kind);
            if (item.kind == "key")
            {
                await web.ExecuteScriptAsync("for(const event of ['keydown','keyup'])document.body.dispatchEvent(new KeyboardEvent(event,{code:'Digit1',bubbles:true}))");
            }
            else
            {
                Post(new { type = "inputs", keys = new[] { item.input }, time = 0 });
                Post(new { type = "inputs", keys = Array.Empty<string>(), time = 75 });
            }
            await Expect($"document.querySelector('[data-watch={item.action}] b').textContent==='1' && !document.querySelector('.lane.active')");
            if (item.kind == "key") continue;
            Post(new { type = "disconnected" });
            await Expect("!!document.querySelector('[data-do=cancelWait]')");
            Post(new { type = "devicechange" });
            await Expect(running);
            if (testRuns != before + 2) throw new Exception("Failed to reconnect " + item.kind);
        }
        Console.WriteLine("PASS WebView2 test and Refresh on all 12 input sources. Simulated reconnect on 11 device sources. Keyboard tested separately.");
    }
}
