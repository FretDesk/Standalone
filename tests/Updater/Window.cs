using System.Text.Json;
namespace FretDesk;

// Compile the actual window update handlers against a recording sink.
// Each case runs in its own directory without touching the player's profile.
record Request(string op, string? mode=null);
sealed partial class MapperWindow
{
    bool checking => false;
    bool closed => false;
    bool IsDisposed => false;
    readonly bool stopped;
    readonly FakeView view = new();
    sealed class FakeView { public object CoreWebView2 {get;} = new(); }
    readonly TaskCompletionSource<string> complete = new(TaskCreationOptions.RunContinuationsAsynchronously);
    MapperWindow(Updater target,bool idle=true) { updater=target; stopped=idle; }
    void Post(object data) {
        var state=JsonSerializer.SerializeToElement(data).GetProperty("state").GetString()!;
        if(state is not ("idle" or "checking" or "downloading")) complete.TrySetResult(state);
    }
    internal static async Task TestStartup(string root,Version prior,Fixtures http,byte[] key) {
        Updater Test(string name)=>new(Path.Combine(root,name),prior,http,key);
        var start=http.Visits;
        var normal=new MapperWindow(Test("normal"));
        normal.OnUpdateStartup(); normal.OnUpdateStartup();
        if (await normal.complete.Task.WaitAsync(TimeSpan.FromSeconds(5))!="available" || http.Visits!=start+1 ||
            normal.updater.Mode!="notify" || normal.updater.ReadyPath()!=null) throw new Exception("default check");
        normal.UpdateCommand(new Request("updateMode","manual"));
        var skip=new MapperWindow(Test("normal"));
        skip.OnUpdateStartup();
        if(skip.updater.Mode!="manual" || http.Visits!=start+1) throw new Exception("manual startup checked");
        skip.UpdateCommand(new Request("checkUpdate"));
        if(await skip.complete.Task.WaitAsync(TimeSpan.FromSeconds(5))!="available" || http.Visits!=start+2) throw new Exception("manual check");
        var busy=new MapperWindow(Test("busy"),false);
        busy.UpdateCommand(new Request("updateMode","automatic"));
        busy.OnUpdateStartup();
        if(await busy.complete.Task.WaitAsync(TimeSpan.FromSeconds(5))!="busy" || http.Visits!=start+3) throw new Exception("output must postpone");
        var auto=new MapperWindow(Test("busy"));
        auto.OnUpdateStartup();
        if(await auto.complete.Task.WaitAsync(TimeSpan.FromSeconds(45))!="ready" || http.Visits!=start+7 ||
            auto.updater.ReadyPath()==null) throw new Exception("automatic download");
        Console.WriteLine("PASS actual startup handlers, one notification check, manual idle, Check now, active output deferral and automatic verified download.");
    }
}
