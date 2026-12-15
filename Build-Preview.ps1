#requires -Version 7.0
param([string]$OutputRoot=(Join-Path $env:USERPROFILE 'FretDesk Preview'),[string]$ControllerBase,[switch]$IncludeSteamEditor,[string]$Guide)
$ErrorActionPreference='Stop'
$root=[IO.Path]::GetFullPath($OutputRoot)
$project=[xml](Get-Content -LiteralPath (Join-Path $PSScriptRoot 'Windows\FretDesk.Standalone.csproj') -Raw)
$version=$project.Project.PropertyGroup.Version
$label="FretDesk-Standalone-$version-Windows-x64"
if($Guide){$Guide=(Resolve-Path -LiteralPath $Guide).Path}
$folder=Join-Path $root $label
$zip=Join-Path $root "$label.zip"
foreach($file in @($folder,$zip,(Join-Path $root 'SHA256SUMS.txt'))){
    if(Test-Path -LiteralPath $file){throw "Preview already exists at $file. Use a new output root."}
}
Push-Location -LiteralPath $PSScriptRoot
try{
    node build.js
    if($LASTEXITCODE){throw 'Asset build failed'}
    if($ControllerBase){node verify.js $ControllerBase}else{node verify.js}
    if($LASTEXITCODE){throw 'Mapping tests failed'}
    node tests/detect.cjs
    if($LASTEXITCODE){throw 'Device detection tests failed'}
    dotnet restore .\Windows\FretDesk.Standalone.csproj --locked-mode --verbosity quiet
    if($LASTEXITCODE){throw 'Restore failed'}
    dotnet publish .\Windows\FretDesk.Standalone.csproj -c Release --no-restore -o .\build --verbosity quiet
    if($LASTEXITCODE){throw 'Compilation failed'}
    $assets=Get-Content -LiteralPath Windows/obj/project.assets.json -Raw|ConvertFrom-Json -AsHashtable
    $packages=$assets.packageFolders.Keys|Select-Object -First 1
    $pack=$assets.project.frameworks.Values.downloadDependencies | Where-Object {$_.name -eq 'Microsoft.NETCore.App.Runtime.win-x64'} | Select-Object -First 1
    if($pack.version -notmatch '^\[([0-9.]+),'){throw 'Could not identify runtime notices'}
    $runtime=$Matches[1]
    $files=[ordered]@{
        'FretDesk Standalone.exe'='build\FretDesk Standalone.exe'
        'START HERE.txt'='START HERE.txt'
        'Default bindings.csv'='build\Default bindings.csv'
        'References.txt'='References.txt'
        'Hardware.html'='build\Hardware.html'
        'Hardware.csv'='build\Hardware.csv'
        'Licenses\NET-LICENSE.txt'=(Join-Path $packages "microsoft.netcore.app.runtime.win-x64\$runtime\LICENSE.TXT")
        'Licenses\NET-THIRD-PARTY-NOTICES.txt'=(Join-Path $packages "microsoft.netcore.app.runtime.win-x64\$runtime\THIRD-PARTY-NOTICES.TXT")
        'Licenses\WindowsDesktop-LICENSE.txt'=(Join-Path $packages "microsoft.windowsdesktop.app.runtime.win-x64\$runtime\LICENSE")
        'Licenses\HidSharp-LICENSE.txt'=(Join-Path $packages 'hidsharp\2.6.4\LICENSE.txt')
        'Licenses\WebView2-LICENSE.txt'=(Join-Path $packages 'microsoft.web.webview2\1.0.4370.26\LICENSE.txt')
        'Licenses\WebView2-NOTICE.txt'=(Join-Path $packages 'microsoft.web.webview2\1.0.4370.26\NOTICE.txt')
    }
    if($IncludeSteamEditor){$files['Optional\Steam Input Editor.html']='build\Steam Input Editor.html'}
    if($Guide){$files['FretDesk guide.pdf']=$Guide}
    foreach($entry in $files.GetEnumerator()){
        [IO.Directory]::CreateDirectory((Split-Path -Parent (Join-Path $folder $entry.Key)))|Out-Null
        Copy-Item -LiteralPath $entry.Value -Destination (Join-Path $folder $entry.Key)
    }
    $bin=Join-Path $folder 'FretDesk Standalone.exe'
    foreach($argList in @('--self-test Windows\fixtures.json','--check-host','--timing-test')){
        $kind=($argList.Split(' ')[0]).TrimStart('-')
        $out=Join-Path $root "$kind.txt"
        $proc=Start-Process -FilePath $bin -WorkingDirectory $PSScriptRoot -ArgumentList $argList -Wait -WindowStyle Hidden -PassThru -RedirectStandardOutput $out -RedirectStandardError "$out.err"
        Get-Content -LiteralPath $out
        if($proc.ExitCode -ne 0){Get-Content -LiteralPath "$out.err";throw "$kind failed"}
        if((Get-Item -LiteralPath "$out.err").Length -eq 0){Remove-Item -LiteralPath "$out.err"}
    }
    [IO.Compression.ZipFile]::CreateFromDirectory($folder,$zip,[IO.Compression.CompressionLevel]::Optimal,$true)
    $archive=[IO.Compression.ZipFile]::OpenRead($zip)
    try{
        $received=@{}
        foreach($item in $archive.Entries){
            if(!$item.Name){continue}
            if(!$item.FullName.StartsWith("$label/")){throw 'Unexpected archive prefix'}
            $rel=$item.FullName.Substring($label.Length+1).Replace('/','\')
            if(!$files.Contains($rel) -or $received.ContainsKey($rel)){throw "Unexpected archive entry $rel"}
            $stream=$item.Open()
            try{$hash=(Get-FileHash -InputStream $stream -Algorithm SHA256).Hash}finally{$stream.Dispose()}
            if($hash -ne (Get-FileHash -LiteralPath $files[$rel]).Hash){throw "Archive mismatch at $rel"}
            $received[$rel]=$true
        }
        if($received.Count -ne $files.Count){throw 'Incomplete package'}
    }finally{$archive.Dispose()}
    $sums=foreach($p in @($zip,$bin)){
        $digest=(Get-FileHash -LiteralPath $p).Hash
        "$digest  $([IO.Path]::GetRelativePath($root,$p))"
    }
    $sums | Set-Content -LiteralPath (Join-Path $root 'SHA256SUMS.txt') -Encoding ascii
    $sums
    "Verified all $($received.Count) files in $zip"
}finally{Pop-Location}
