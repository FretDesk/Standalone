using System.Runtime.InteropServices;
namespace FretDesk;

// Short, blocking waits keep the input worker independent of UI scheduling without a spin loop.
sealed class InputClock : IDisposable
{
    [DllImport("kernel32.dll")] static extern nint CreateWaitableTimerExW(nint security, nint name, uint flags, uint access);
    [DllImport("kernel32.dll")] static extern bool SetWaitableTimer(nint timer, ref long due, int period, nint callback, nint argument, bool resume);
    [DllImport("kernel32.dll")] static extern uint WaitForSingleObject(nint handle, uint timeout);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(nint handle);
    [DllImport("winmm.dll")] static extern uint timeBeginPeriod(uint period);
    [DllImport("winmm.dll")] static extern uint timeEndPeriod(uint period);
    readonly nint timer;
    readonly bool fallback;
    public bool Precision => timer != 0;
    public InputClock(bool polling)
    {
        if (!polling) return;
        timer = CreateWaitableTimerExW(0, 0, 2, 0x100002); // HIGH_RESOLUTION, SYNCHRONIZE | TIMER_MODIFY_STATE
        if (timer == 0) fallback = timeBeginPeriod(1) == 0;
    }
    public void Next()
    {
        long due = -7000; // 0.7 ms plus the OS wake-up and polling time
        if (timer == 0 || !SetWaitableTimer(timer, ref due, 0, 0, 0, false) || WaitForSingleObject(timer, 30) != 0)
            Thread.Sleep(1);
    }
    public void Dispose()
    {
        if (timer != 0) CloseHandle(timer);
        if (fallback) timeEndPeriod(1);
    }
}
