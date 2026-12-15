using Microsoft.Win32;
using System.Runtime.InteropServices;

namespace FretDesk;

// Hold the Windows SDK runtime across scans so a radio does not have to reappear
// between List and Open. FretDesk never loads a DLL from the game or working folder.
sealed class XboxRuntime : IDisposable
{
    const string VersionKey = @"SOFTWARE\Microsoft\GameInputRedist\Version";
    static readonly nint Machine = unchecked((int)0x80000002);
    static nint shared;

    [DllImport("advapi32.dll", ExactSpelling = true)]
    [DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    static extern int RegOverridePredefKey(nint key, nint view);

    [DllImport("GameInput.dll", ExactSpelling = true)]
    [DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    static extern int GameInputCreate(out nint api);

    // Only called on the main thread before starting WinForms, WebView2 or input workers.
    // On Win11 the redistributable can return empty background reports for Xbox guitars.
    // During SDK initialization only, give THIS process a read-only, childless view
    // so the System32 loader uses the inbox implementation. Never write any key.
    // This loader choice is not an API guarantee. Fall back to normal discovery when
    // the view isn't available. Never run the rest of the app with a redirected view.
    static nint OpenInbox()
    {
        if (!OperatingSystem.IsWindowsVersionAtLeast(10, 0, 22000)) return 0;
        using var leaf = Registry.LocalMachine.OpenSubKey(VersionKey, writable: false);
        if (leaf == null || leaf.SubKeyCount != 0) return 0;
        if (RegOverridePredefKey(Machine, leaf.Handle.DangerousGetHandle()) != 0) return 0;
        try
        {
            return GameInputCreate(out var instance) >= 0 ? instance : 0;
        }
        finally
        {
            if (RegOverridePredefKey(Machine, 0) != 0)
                throw new InvalidOperationException("Could not restore the FretDesk registry view.");
            GC.KeepAlive(leaf);
        }
    }
    public XboxRuntime(bool useInbox = true)
    {
        try
        {
            if (useInbox) shared = OpenInbox();
            if (shared == 0 && GameInputCreate(out var instance) >= 0) shared = instance;
        }
        catch (Exception e) when (e is DllNotFoundException or EntryPointNotFoundException or BadImageFormatException
            or UnauthorizedAccessException or System.Security.SecurityException or IOException)
        {
            // An unavailable SDK must not prevent keyboard, USB or MIDI use.
        }
    }
    public static nint Acquire()
    {
        var instance = shared;
        if (instance != 0) { Marshal.AddRef(instance); return instance; }
        if (GameInputCreate(out instance) < 0 || instance == 0) throw new IOException("Windows GameInput is unavailable.");
        return instance;
    }
    public void Dispose()
    {
        var instance = Interlocked.Exchange(ref shared, 0);
        if (instance != 0) Marshal.Release(instance);
    }
}
