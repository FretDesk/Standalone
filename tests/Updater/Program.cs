using FretDesk;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

var root = Directory.CreateTempSubdirectory("FretDesk-standalone-test-");
var storage = Path.Combine(root.FullName, "Updates");
var layout = Path.Combine(root.FullName, "WebView", "layout.json");
Directory.CreateDirectory(Path.GetDirectoryName(layout)!);
File.WriteAllText(layout, """{"FretDesk.Standalone.v1":{"id":"my-guitar","Green":"B4"}}""");
string saved = File.ReadAllText(layout);
static void Expect(bool ok, string test) { if(!ok) throw new Exception("Failed: "+test); }
static async Task Reject(Func<Task> test, string name) {
    try { await test(); } catch(Exception e) when(e is InvalidDataException or HttpRequestException or CryptographicException) { return; }
    throw new Exception("Accepted: "+name);
}
try {
    Version prior = new(1,1,0), actual = new(1,2,0);
    string file = "FretDesk-Standalone-1.2.0-Windows-x64.zip";
    string label = file[..^4];
    const string exe = "FretDesk Standalone.exe";
    string sum = "SHA256SUMS.txt", sig = "SHA256SUMS.sig";
    string tag = "standalone-v1.2.0";
    static string Hash(byte[] data) => Convert.ToHexString(SHA256.HashData(data));
    if (args.Length == 1 && args[0] == "live") {
        var live = new Updater(storage, prior);
        var release = await live.Check(default);
        Expect(release.Version == actual,"public version");
        await live.Stage(release,default);
        Expect(live.ReadyPath()!=null && saved==File.ReadAllText(layout),"live verification");
        Console.WriteLine("PASS public release, signature, ZIP, executable version, next launch and retained layout.");
        return;
    }
    bool real = args.Length==1;
    using var key = ECDsa.Create(ECCurve.NamedCurves.nistP256);
    byte[] pub = real ? Convert.FromBase64String(Updater.PublicKey) : key.ExportSubjectPublicKeyInfo();
    var http = new Fixtures();
    var app = new Updater(storage,prior,http,pub);
    Expect(app.Mode=="notify" && app.ReadyPath()==null && !Directory.Exists(storage) && http.Visits==0,"notify by default");
    app.Mode="manual";
    Expect(new Updater(storage,prior,http,pub).Mode=="manual" && http.Visits==0,"persist manual checks");
    app.Mode="automatic";
    Expect(new Updater(storage,prior,http,pub).Mode=="automatic","persist option");
    app.Mode="notify";
    Expect(app.Mode=="notify","notify");
    string feed = "https://api.github.com/repos/FretDesk/Standalone/releases/latest";
    string url = "https://github.com/FretDesk/Standalone/releases/download/"+tag+"/";
    var assets = new Dictionary<string,byte[]>();
    void Publish(string t = "standalone-v1.2.0", bool preview=false, string? other=null, bool badSize=false) {
        foreach (var kv in assets) http.Data[url+kv.Key]=kv.Value;
        http.Data[feed]=JsonSerializer.SerializeToUtf8Bytes(new {
            tag_name=t,draft=false,prerelease=preview,
            assets=assets.Select(kv=>new {name=kv.Key,state="uploaded",size=badSize?999999999:kv.Value.Length,
                digest="sha256:"+Hash(kv.Value).ToLowerInvariant(),browser_download_url=(other??url)+kv.Key})
        });
    }
    if (real) {
        foreach(var f in new[]{file,sum,sig}) assets[f]=File.ReadAllBytes(Path.Combine(args[0],f));
        Publish();
    } else {
        var sample = File.ReadAllBytes(Environment.ProcessPath!);
        void Package(string? extra=null) {
            using var buffer=new MemoryStream();
            using(var zip=new ZipArchive(buffer,ZipArchiveMode.Create,true)) {
                foreach(string f in Updater.Files.Append(extra).Where(a=>a!=null).Cast<string>()) {
                    using var data=zip.CreateEntry(label+"/"+f).Open();
                    data.Write(f==exe ? sample : "fixture"u8.ToArray());
                }
            }
            assets[file]=buffer.ToArray();
            assets[sum]=Encoding.ASCII.GetBytes(Hash(assets[file])+"  "+file+"\r\n"+Hash(sample)+"  "+label+"\\"+exe+"\r\n");
            assets[sig]=key.SignData(assets[sum],HashAlgorithmName.SHA256);
            Publish();
        }
        async Task Attempt() => await app.Stage(await app.Check(default),default);
        Package(); Publish("qol-v2.1.0"); await Reject(()=>app.Check(default),"QoL");
        Publish("standalone-v1.2.0-beta"); await Reject(()=>app.Check(default),"beta");
        Publish(preview:true); await Reject(()=>app.Check(default),"prerelease");
        Publish(other:"https://github.com/FretDesk/FretDesk/"); await Reject(()=>app.Check(default),"other repo");
        Publish(badSize:true); await Reject(()=>app.Check(default),"size");
        Package(); assets[sig][2]^=1; Publish(); await Reject(Attempt,"bad signature");
        Package(); assets[file][0]^=1; Publish(); await Reject(Attempt,"wrong signed hash");
        Package(); http.Data[url+file][1]^=1; await Reject(Attempt,"download hash");
        Package("../bad.exe"); await Reject(Attempt,"traversal");
        Package("FretDesk Standalone.exe"); await Reject(Attempt,"duplicate");
        Package("addon.dll"); await Reject(Attempt,"foreign content");
        Package(); await Reject(Attempt,"executable version mismatch");
        Expect(app.ReadyPath()==null && saved==File.ReadAllText(layout),"no failed install");
        Console.WriteLine("PASS notification default, options, wrong channel, preview, host, size, signature, hashes, traversal, duplicates, extra files and wrong executable.");
        return;
    }
    await MapperWindow.TestStartup(storage, prior, http, pub);
    var release2 = await app.Check(default);
    Expect(release2.Version==actual,"version");
    var current = new Updater(storage,actual,http,pub);
    await Reject(()=>current.Stage(release2,default),"same version");
    await Reject(()=>new Updater(storage,new Version(1,3,0),http,pub).Stage(release2,default),"downgrade");
    await app.Stage(release2,default);
    var target = app.ReadyPath();
    Expect(target!=null && current.ReadyPath()==null && File.Exists(target),"verified new version only");
    Expect(app.Mode=="notify" && saved==File.ReadAllText(layout),"saved profile");
    var boot = new System.Diagnostics.ProcessStartInfo(target!, "--check-host") {
        UseShellExecute=false,CreateNoWindow=true,WorkingDirectory=Path.GetDirectoryName(target!)!,
        RedirectStandardOutput=true,RedirectStandardError=true
    };
    using (var child=System.Diagnostics.Process.Start(boot)!) {
        using var deadline=new CancellationTokenSource(30000);
        await child.WaitForExitAsync(deadline.Token);
        var log=await child.StandardOutput.ReadToEndAsync();
        Expect(child.ExitCode==0 && log.Contains("PASS Hidden WebView2"),"staged EXE host test");
        Console.WriteLine("PASS staged EXE hidden WebView2 launch with output disabled.");
    }
    var path=Path.GetDirectoryName(target!)!;
    File.WriteAllText(Path.Combine(path,"rogue.dll"),"test");
    Expect(app.ReadyPath()==null,"sideloads");
    File.Delete(Path.Combine(path,"rogue.dll"));
    Expect(app.ReadyPath()==target,"ready");
    File.AppendAllText(target!,"invalid");
    Expect(app.ReadyPath()==null,"modified cache");
    Console.WriteLine("PASS signed real ZIP upgrade 1.1.0 -> 1.2.0, launch selection, profile preservation, downgrade and tampered cache.");
} finally { root.Delete(true); }

sealed class Fixtures : HttpMessageHandler {
    public Dictionary<string,byte[]> Data = new();
    public int Visits;
    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage req, CancellationToken ct) {
        Visits++;
        ct.ThrowIfCancellationRequested();
        return Task.FromResult(new HttpResponseMessage(System.Net.HttpStatusCode.OK){Content=new ByteArrayContent(Data[req.RequestUri!.AbsoluteUri])});
    }
}
