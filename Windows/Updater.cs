using System.Diagnostics;
using System.IO.Compression;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace FretDesk;

// Only the native host can choose the source, file paths or executable.
// The embedded web UI sends a mode or a button action, never a URL.
sealed class Updater
{
    internal const string PublicKey = "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEfPVzBG0g/y1ylfRIvogLAINznbnbLFq9orLsR4Ec1MhYyi+LutLRk/JTe67OKJfkFh7yu3LnkWWxWpgSPE5P1g==";
    const string Feed = "https://api.github.com/repos/FretDesk/Standalone/releases/latest";
    const string Download = "https://github.com/FretDesk/Standalone/releases/download/";
    const string Sum = "SHA256SUMS.txt", Signature = "SHA256SUMS.sig", Exe = "FretDesk Standalone.exe";
    const int MaxZip = 128 * 1024 * 1024, MaxFiles = 200 * 1024 * 1024;
    internal static readonly string[] Files = [
        Exe, "START HERE.txt", "Default bindings.csv", "References.txt", "Hardware.html",
        "Hardware.csv", "FretDesk guide.pdf", "Licenses/NET-LICENSE.txt",
        "Licenses/NET-THIRD-PARTY-NOTICES.txt", "Licenses/WindowsDesktop-LICENSE.txt",
        "Licenses/HidSharp-LICENSE.txt", "Licenses/WebView2-LICENSE.txt", "Licenses/WebView2-NOTICE.txt"
    ];
    readonly string root;
    readonly Version current;
    readonly HttpMessageHandler? handler;
    readonly byte[] publicKey;
    public static Updater Local() => new(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "FretDesk Standalone", "Updates"), Version.Parse(typeof(Updater).Assembly.GetName().Version!.ToString(3)));
    internal Updater(string root, Version current, HttpMessageHandler? handler = null, byte[]? key = null)
    {
        this.root = root; this.current = current; this.handler = handler;
        publicKey = key ?? Convert.FromBase64String(PublicKey);
    }
    static void Require(bool ok) { if (!ok) throw new InvalidDataException("Invalid Standalone release."); }
    static bool IsMode(string s) => s is "manual" or "notify" or "automatic";
    string Read(string name) {
        var path = Path.Combine(root,name);
        var info = new FileInfo(path);
        return info.Exists && info.Length <= 128 ? File.ReadAllText(path) : "";
    }
    void Write(string name, string value) {
        Directory.CreateDirectory(root);
        var temp = Path.Combine(root, Guid.NewGuid().ToString("N")+".tmp");
        try { File.WriteAllText(temp,value); File.Move(temp,Path.Combine(root,name),true); }
        finally { File.Delete(temp); }
    }
    public string Mode {
        get {
            try { string value=Read("mode"); if (IsMode(value)) return value; } catch (IOException) {} catch (UnauthorizedAccessException) {}
            return "notify";
        }
        set { Require(IsMode(value)); Write("mode",value); }
    }
    static Version ParseVersion(string s) {
        Require(Regex.IsMatch(s,@"\A[0-9]{1,5}\.[0-9]{1,5}\.[0-9]{1,5}\z"));
        Version v=Version.Parse(s);
        Require(v.ToString(3)==s && v.Major<65535 && v.Minor<65535 && v.Build<65535);
        return v;
    }
    static string Label(Version v) => $"FretDesk-Standalone-{v}-Windows-x64";
    static string Tag(Version v) => $"standalone-v{v}";
    internal record Asset(string Name, int Size, string Hash);
    internal record Release(Version Version, Asset Sums, Asset SignatureFile, Asset Zip);
    HttpClient Client() {
        var client = handler == null
            ? new HttpClient(new HttpClientHandler {AllowAutoRedirect=false, UseCookies=false})
            : new HttpClient(handler,false);
        client.DefaultRequestHeaders.UserAgent.ParseAdd("FretDesk-Standalone/" + current);
        return client;
    }
    static async Task CopyLimited(Stream input, Stream output, long limit, CancellationToken ct) {
        var buf = new byte[65536];
        for (int n; (n = await input.ReadAsync(buf, ct)) != 0;) {
            limit -= n; Require(limit>=0);
            await output.WriteAsync(buf.AsMemory(0,n),ct);
        }
    }
    static async Task Fetch(HttpClient client, string url, Stream destination, int cap, CancellationToken ct) {
        var uri = new Uri(url);
        for (int n=0; n<4; n++) {
            using var res = await client.GetAsync(uri,HttpCompletionOption.ResponseHeadersRead,ct);
            if ((int)res.StatusCode is 301 or 302 or 303 or 307 or 308) {
                if (url==Feed || res.Headers.Location is not Uri next || !next.IsAbsoluteUri ||
                    next.Scheme!="https" || !next.IsDefaultPort || next.UserInfo.Length!=0 ||
                    next.Host is not ("release-assets.githubusercontent.com" or "objects.githubusercontent.com"))
                    throw new InvalidDataException("Unexpected asset redirect.");
                uri=next; continue;
            }
            res.EnsureSuccessStatusCode();
            Require(res.Content.Headers.ContentLength is not long len || len<=cap);
            using var input = await res.Content.ReadAsStreamAsync(ct);
            await CopyLimited(input,destination,cap,ct);
            return;
        }
        throw new InvalidDataException("Too many redirects.");
    }
    public async Task<Release> Check(CancellationToken ct) {
        using var client=Client();
        using var data=new MemoryStream();
        await Fetch(client,Feed,data,1024*1024,ct);
        using var doc=JsonDocument.Parse(data.ToArray());
        var json=doc.RootElement;
        string tag=json.GetProperty("tag_name").GetString() ?? "";
        Require(tag.StartsWith("standalone-v",StringComparison.Ordinal) && !json.GetProperty("draft").GetBoolean() &&
            !json.GetProperty("prerelease").GetBoolean());
        var v=ParseVersion(tag["standalone-v".Length..]);
        Asset ReadAsset(string name, int cap) {
            var found=json.GetProperty("assets").EnumerateArray().Where(a=>a.GetProperty("name").GetString()==name).ToArray();
            Require(found.Length==1);
            var entry=found[0];
            long size=entry.GetProperty("size").GetInt64();
            string digest=entry.GetProperty("digest").GetString() ?? "";
            Require(size>0 && size<=cap && entry.GetProperty("state").GetString()=="uploaded" &&
                entry.GetProperty("browser_download_url").GetString()==Download+Tag(v)+"/"+name &&
                Regex.IsMatch(digest,@"\Asha256:[0-9a-fA-F]{64}\z"));
            return new Asset(name,(int)size,digest[7..].ToUpperInvariant());
        }
        return new Release(v,ReadAsset(Sum,1024),ReadAsset(Signature,64),ReadAsset(Label(v)+".zip",MaxZip));
    }
    public bool Newer(Release r) => r.Version>current;
    static string Hash(Stream stream) { stream.Position=0; return Convert.ToHexString(SHA256.HashData(stream)); }
    (string zip, string binary) Verify(Version v, byte[] data, byte[] signature) {
        Require(data.Length<=1024 && signature.Length==64);
        using var key = ECDsa.Create();
        key.ImportSubjectPublicKeyInfo(publicKey, out _);
        Require(key.VerifyData(data,signature,HashAlgorithmName.SHA256));
        var lines=Encoding.ASCII.GetString(data).Replace("\r\n","\n").TrimEnd('\n').Split('\n');
        Require(lines.Length==2);
        string Parse(string line, string name) {
            Require(line.Length>66 && line[64..]=="  "+name && Regex.IsMatch(line[..64],@"\A[A-F0-9]{64}\z"));
            return line[..64];
        }
        return (Parse(lines[0],Label(v)+".zip"),Parse(lines[1],Label(v)+"\\"+Exe));
    }
    static void CheckBinary(string path, Version v, string digest) {
        using var f=File.OpenRead(path);
        Require(f.Length<=MaxFiles && Hash(f)==digest);
        var info=FileVersionInfo.GetVersionInfo(path);
        Require(info.FileMajorPart==v.Major && info.FileMinorPart==v.Minor && info.FileBuildPart==v.Build &&
            info.FilePrivatePart==0 && info.ProductName=="FretDesk Standalone");
    }
    public async Task Stage(Release release, CancellationToken ct) {
        Require(Newer(release));
        var v=release.Version;
        using var client=Client();
        async Task Get(Asset asset, Stream dest) {
            await Fetch(client,Download+Tag(v)+"/"+asset.Name,dest,asset.Size,ct);
            Require(dest.Length==asset.Size && Hash(dest)==asset.Hash);
        }
        using var sums = new MemoryStream();
        using var sig = new MemoryStream();
        await Get(release.Sums,sums); await Get(release.SignatureFile,sig);
        var verified=Verify(v,sums.ToArray(),sig.ToArray());
        Require(verified.zip==release.Zip.Hash);
        string id=v+"-"+Guid.NewGuid().ToString("N");
        string dir=Path.Combine(root,id);
        Directory.CreateDirectory(dir);
        bool committed=false;
        try {
            using (var file = new FileStream(Path.Combine(dir,"download.tmp"), FileMode.CreateNew,
                FileAccess.ReadWrite,FileShare.None,65536,FileOptions.Asynchronous|FileOptions.DeleteOnClose)) {
                await Get(release.Zip,file);
                file.Position=0;
                using var zip=new ZipArchive(file,ZipArchiveMode.Read,true);
                var remaining=new HashSet<string>(Files,StringComparer.Ordinal);
                string prefix=Label(v)+"/";
                Require(zip.Entries.Count<=Files.Length+2);
                long limit=MaxFiles;
                Directory.CreateDirectory(Path.Combine(dir,"Licenses"));
                foreach (var entry in zip.Entries) {
                    if ((entry.FullName==prefix || entry.FullName==prefix+"Licenses/") && entry.Length==0) continue;
                    Require(entry.FullName.StartsWith(prefix,StringComparison.Ordinal) &&
                        ((entry.ExternalAttributes>>16)&0xf000)!=0xa000 && (entry.ExternalAttributes & 0x400)==0);
                    string name=entry.FullName[prefix.Length..];
                    Require(remaining.Remove(name) && entry.Length>0 && entry.Length<=limit);
                    limit-=entry.Length;
                    using var input=entry.Open();
                    using var output=new FileStream(Path.Combine(dir,name),FileMode.CreateNew,FileAccess.Write,FileShare.None);
                    await CopyLimited(input,output,entry.Length,ct);
                    Require(output.Length==entry.Length);
                }
                Require(remaining.Count==0);
            }
            CheckBinary(Path.Combine(dir,Exe),v,verified.binary);
            await File.WriteAllBytesAsync(Path.Combine(dir,Sum),sums.ToArray(),ct);
            await File.WriteAllBytesAsync(Path.Combine(dir,Signature),sig.ToArray(),ct);
            ct.ThrowIfCancellationRequested();
            Write("ready",id);
            committed=true;
        } finally {
            if (!committed) {
                try {
                    foreach (string name in Files.Append(Sum).Append(Signature)) File.Delete(Path.Combine(dir,name));
                    Directory.Delete(Path.Combine(dir,"Licenses"));
                    Directory.Delete(dir);
                } catch(IOException) {} catch(UnauthorizedAccessException) {}
            }
        }
    }
    // Only follow an authenticated newer build. A failed or partial download
    // cannot replace the original executable or the shared WebView profile.
    public string? ReadyPath() {
        try {
            var id=Read("ready");
            if (id.Length==0) return null;
            var bits=id.Split('-');
            Require(bits.Length==2 && Guid.TryParseExact(bits[1],"N",out _));
            var v=ParseVersion(bits[0]);
            if(v<=current) return null;
            var dir=Path.Combine(root,id);
            Require(!File.GetAttributes(dir).HasFlag(FileAttributes.ReparsePoint));
            var allowed=new HashSet<string>(Files.Append(Sum).Append(Signature).Append("Licenses"),StringComparer.Ordinal);
            foreach(var f in Directory.EnumerateFileSystemEntries(dir)) {
                Require(allowed.Contains(Path.GetFileName(f)) && !File.GetAttributes(f).HasFlag(FileAttributes.ReparsePoint));
            }
            byte[] Receipt(string name, int cap) {
                string path=Path.Combine(dir,name);
                Require(new FileInfo(path).Length<=cap);
                return File.ReadAllBytes(path);
            }
            var verified=Verify(v,Receipt(Sum,1024),Receipt(Signature,64));
            var binary=Path.Combine(dir,Exe);
            CheckBinary(binary,v,verified.binary);
            return binary;
        } catch (Exception) { return null; }
    }
    public bool Forward(string[] args) {
        if (ReadyPath() is not string target) return false;
        try {
            var start=new ProcessStartInfo(target) {UseShellExecute=false,WorkingDirectory=Path.GetDirectoryName(target)!};
            foreach(var arg in args) start.ArgumentList.Add(arg);
            using var process=Process.Start(start);
            return process!=null;
        } catch (Exception) { return false; }
    }
}
