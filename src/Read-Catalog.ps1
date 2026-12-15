# Project references only. This does not look for an installation of Steam or Stage Tour.
param(
    [Parameter(Mandatory)][string]$InventoryPath,
    [Parameter(Mandatory)][string]$BindingsPath,
    [Parameter(Mandatory)][ValidateCount(2,2)][string[]]$GuidePaths,
    [Parameter(Mandatory)][string]$OutputPath,
    [string]$SourceNotesPath
)
$ErrorActionPreference = 'Stop'
$index = Import-Csv -LiteralPath $InventoryPath -Encoding utf8
$stock = Get-Content -LiteralPath $BindingsPath -Raw -Encoding utf8 | ConvertFrom-Json -AsHashtable
foreach ($guide in $GuidePaths) {
    $devices = @(Select-String -LiteralPath $guide -Pattern '^### ' | ForEach-Object { $_.Line.Substring(4) })
    if ($devices.Count -ne 92 -or $index.Count -ne 92 -or (Compare-Object -ReferenceObject $devices -DifferenceObject $index.profile)) { throw "Catalog differs from $guide" }
}
if ($SourceNotesPath) {
    $columns = @($index[0].PSObject.Properties.Name | Where-Object { $_ -like 'evidence*' })
    if ($columns.Count -ne 1) { throw 'Expected a single evidence column in the inventory.' }
    $sources=[ordered]@{}
    foreach($entry in $index) {
        $note=$entry.($columns[0])
        # Keep the evidence about the hardware independent of internal release names.
        if ($entry.catalog_id -eq 'gh-wii-elecom') { $note='Wii guitar and ELECOM JC-W01U player report, SDL Windows button map and simulated input checks.' }
        if ($entry.catalog_id -eq 'gh5-wii') { $note='Player report for a Wii Guitar Hero 5 guitar with a raphnet adapter and simulated input checks.' }
        if ([string]::IsNullOrWhiteSpace($note)) {throw "Missing evidence for $($entry.catalog_id)"}
        $sources[$entry.catalog_id]=$note
    }
    $sources | ConvertTo-Json | Set-Content -Encoding utf8NoBOM -LiteralPath $SourceNotesPath
}
$profiles = foreach ($entry in $index) {
    $usb = [regex]::Match(($entry.profile + ' ' + $entry.setup), '(?i)\b[\da-f]{4}:[\da-f]{4}\b').Value
    $ref = switch ($entry.mapped_layouts) {
        'Keyboard' { 'keyboard' }
        'MidiDevice' { 'midi' }
        default { '' }
    }
    [ordered]@{
        id=$entry.catalog_id; category=$entry.category; name=$entry.profile; usb=$usb; ref=$ref
        info=($entry.actions -replace ' Calibrate whammy and tilt in RCM Programming Tool if needed\.', '')
        aliases=$entry.endpoint_aliases; experimental=($entry.explicit_experimental_label -eq '1')
    }
}
$bindings = [ordered]@{}
foreach ($profile in $stock.Keys) {
    if ($profile -notmatch '^(Gamepad|Keyboard|MidiDevice\.2-)') { continue }
    $group=[ordered]@{}
    foreach ($action in $stock[$profile].Keys) {
        if ($action -notmatch '^(Menu|FiveFretGuitar|FourLaneDrums|FiveLaneGamepad|FourLaneGamepad)/') { continue }
        $group[$action]=@(foreach ($v in $stock[$profile][$action]) {
            if ($v -is [string]) { $v -replace '^<[^>]+>/', '' }
            elseif ($v.Path) { $v.Path -replace '^<[^>]+>/', '' }
        })
    }
    $bindings[$profile]=$group
}
[ordered]@{profiles=$profiles; bindings=$bindings} | ConvertTo-Json -Depth 8 -Compress | Set-Content -Encoding utf8NoBOM -LiteralPath $OutputPath
