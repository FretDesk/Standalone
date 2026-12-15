namespace FretDesk;

sealed partial class MapperWindow
{
    readonly Updater updater=Updater.Local();
    CancellationTokenSource? updateRequest;
    Updater.Release? latest;
    string updateState="idle";
    bool updateInitialized;

    void NotifyUpdate() {
        if (closed || IsDisposed || view.CoreWebView2 == null) return;
        try {
            Post(new {type="updates",mode=updater.Mode,state=updateState,version=latest?.Version.ToString() ?? ""});
        } catch (Exception) { /* WebView may be closing. Keep the input session intact. */ }
    }
    void OnUpdateStartup() {
        if (checking || closed || updateInitialized) return;
        updateInitialized=true;
        NotifyUpdate();
        if (updater.Mode!="manual") _=UpdateAsync(false,true);
    }
    bool UpdateCommand(Request r) {
        if(r.op=="updateMode") {
            try {
                updater.Mode=r.mode ?? "";
                if(updateState=="saveFailed") updateState="idle";
            } catch (Exception) { updateState="saveFailed"; }
            NotifyUpdate();
            return true;
        }
        if(r.op is not ("checkUpdate" or "stageUpdate")) return false;
        _=UpdateAsync(r.op=="stageUpdate",false);
        return true;
    }
    async Task UpdateAsync(bool stage, bool startup) {
        if(updateRequest!=null || updateState=="ready" || closed) return;
        using var timeout=new CancellationTokenSource(TimeSpan.FromSeconds(20));
        updateRequest=timeout;
        try {
            if(!stage) {
                latest=null;
                updateState="checking"; NotifyUpdate();
                latest=await updater.Check(timeout.Token);
            }
            if (latest==null || !updater.Newer(latest)) { updateState="current"; return; }
            if (!stage && !(startup && updater.Mode=="automatic")) { updateState="available"; return; }
            if (!stopped || closed) { updateState="busy"; return; }
            timeout.CancelAfter(TimeSpan.FromMinutes(4));
            updateState="downloading"; NotifyUpdate();
            var release=latest;
            await Task.Run(()=>updater.Stage(release,timeout.Token),timeout.Token);
            updateState="ready";
        } catch (Exception ex) {
            updateState=ex switch {
                InvalidDataException or System.Security.Cryptography.CryptographicException or
                System.Text.Json.JsonException or KeyNotFoundException => "invalid",
                IOException or UnauthorizedAccessException => "storage",
                OperationCanceledException when !stopped => "busy",
                _ => "offline"
            };
        } finally {
            updateRequest=null;
            NotifyUpdate();
        }
    }
}
