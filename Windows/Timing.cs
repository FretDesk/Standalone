using System.Diagnostics;
using System.Globalization;
namespace FretDesk;

static class Timing
{
    // No output API is called. The final step writes scancodes to a local buffer.
    public static int Run()
    {
        CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
        double us = 1000000.0 / Stopwatch.Frequency;
        void Report(string title, double[] data)
        {
            Array.Sort(data);
            double P(double pct) => data[(int)((data.Length - 1) * pct)];
            Console.WriteLine($"{title} ({data.Length}, us) p50={P(.5):F2} p95={P(.95):F2} p99={P(.99):F2} max={data[^1]:F2}");
        }
        int batches = 0, events = 0;
        void Capture(KeyChange[] items, int count)
        {
            Span<KeySink.KeyInput> buffer = stackalloc KeySink.KeyInput[count];
            events += KeySink.Prepare(items, count, buffer, true); batches++;
        }
        var map = new Dictionary<string, string>{{"J4","Digit1"},{"J3","Digit2"},{"J2","Digit3"},{"J1","Digit4"},{"J7","Digit5"},
            {"HatUp","ShiftRight"},{"HatDown","ControlRight"}};
        Router.Validate("joy", map);
        var router = new Router(map, new(), Capture);
        var inputs = new HashSet<string>();
        void Sample(int i)
        {
            inputs.Clear();
            var mask = (i & 4) == 0 ? 10u : 69u;
            uint hat = (i & 1) == 0 ? 65535u : (i & 2) == 0 ? 0u : 18000u;
            Signals.JoystickButtons(mask, hat, inputs);
            router.Frame(inputs, true, false);
        }
        router.Frame(inputs, true, false);
        for (int i = 0; i < 5000; i++) Sample(i);
        var samples = new double[20000];
        var mem = GC.GetAllocatedBytesForCurrentThread();
        for (int i = 0; i < samples.Length; i++)
        {
            long t = Stopwatch.GetTimestamp(); Sample(i);
            samples[i] = (Stopwatch.GetTimestamp() - t) * us;
        }
        mem = GC.GetAllocatedBytesForCurrentThread() - mem;
        Report("Simulated guitar report to encoded batch", samples);
        Console.WriteLine($"Steady loop allocation {mem} bytes. {batches} batches, {events} events including warmup.");
        if (batches != 25000 || events < 25000) return 1;
        router.Release();
        var rb4 = new Router(new Dictionary<string, string>{
            {"Green","Digit1"},{"Yellow","Digit3"},{"Down","ControlRight"},{"Up","ShiftRight"}
        }, new(), Capture);
        var strings = new Strings();
        var axes = new XboxInstrument.GuitarAxes();
        byte[] frame = [0, 0, 0, 0, 0x40, 0, 0, 0, 0, 0];
        inputs.Clear(); rb4.Frame(inputs, true, false);
        void XboxSample(int i)
        {
            bool press = (i & 1) == 0;
            frame[0] = press ? (byte)0x90 : (byte)0;
            frame[1] = press ? (byte)(1 + ((i >> 1) & 1)) : (byte)0;
            frame[5] = press ? (byte)5 : (byte)0;
            XboxInstrument.Decode(XboxInstrument.Family.Guitar, frame, inputs, strings, i);
            axes.Filter(frame, inputs); rb4.Frame(inputs, true, false);
        }
        for (int i = 0; i < 5000; i++) XboxSample(i);
        var before = batches;
        mem = GC.GetAllocatedBytesForCurrentThread();
        for (int i = 0; i < samples.Length; i++)
        {
            long t = Stopwatch.GetTimestamp(); XboxSample(i);
            samples[i] = (Stopwatch.GetTimestamp() - t) * us;
        }
        mem = GC.GetAllocatedBytesForCurrentThread() - mem;
        Report("Simulated Xbox RB4 payload to encoded batch", samples);
        Console.WriteLine($"RB4 steady loop allocation {mem} bytes. {batches - before} batches.");
        if (batches - before != samples.Length) return 1;
        using var pace = new InputClock(true);
        for (int i = 0; i < 25; i++) pace.Next();
        var gaps = new double[2000]; var processing = new double[gaps.Length];
        long last = Stopwatch.GetTimestamp();
        for (int i = 0; i < gaps.Length; i++)
        {
            pace.Next();
            var now = Stopwatch.GetTimestamp(); gaps[i] = (now - last) * us; last = now;
            XboxSample(i);
            processing[i] = (Stopwatch.GetTimestamp() - now) * us;
        }
        rb4.Release();
        Report(pace.Precision ? "High-resolution poll interval" : "Fallback poll interval", gaps);
        Report("Paced simulated RB4 payload to encoded batch", processing);
        Console.WriteLine("No device, real key output, foreground lookup, or game. Poll interval is not end-to-end latency.");
        return 0;
    }
}
