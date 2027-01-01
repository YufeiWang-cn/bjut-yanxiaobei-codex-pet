#requires -Version 7.4
# Exercise the published legacy parsers and original Windows updaters against a staged
# stable release, without a network request, pet process or real user profile.
param(
    [Parameter(Mandatory)][string]$LegacyDirectory,
    [Parameter(Mandatory)][string]$ReleaseDirectory,
    [string]$NodeExecutable = 'node.exe'
)
$ErrorActionPreference = 'Stop'
if (!$IsWindows) { throw 'The original updater requires Windows PowerShell.' }
$hashes = [ordered]@{
    '0.2.6'  = '71043F2F6BC1E307F078BB7FD923D9438FA3449F1EA5A1079783B1F82A8CE6F9'
    '0.2.7'  = 'E52B6D929CDB8177F28F52138B88E92F7DBC5AC0886DB2337BB715CC76AD2735'
    '0.2.12' = '1BE0E7FEC8457AB448FA69CFD477DCDDEFB49359A18AB1178290ABEE4F629CC8'
    '0.3.0'  = '36EB4A13B0434E3A645496BD5988EEE834E3D0F72F656E1112B35FDFB266272A'
    '0.3.1'  = '2CE66A40D4A2E2E08B6FF601F9F888E16C0DAA5271FE757E5285F43CA0FBB78E'
    '0.3.2'  = '0ED8AE6A815A1FC0718C5E01D11DFB31FB31082D268AEF7F10C0FE58FF5BD6BA'
}
$release = (Resolve-Path -LiteralPath $ReleaseDirectory).Path
$sums = Join-Path $release 'SHA256SUMS.txt'
$name = 'bjut-yanxiaobei-windows'
$zip = Join-Path $release "$name.zip"
$lines = @([IO.File]::ReadAllLines($sums) | Where-Object { $_ -match '\s+bjut-yanxiaobei-windows\.zip$' })
if ($lines.Count -ne 1 -or $lines[0] -ne ((Get-FileHash -LiteralPath $zip).Hash + "  $name.zip")) {
    throw 'Missing, duplicate or incorrect legacy Windows ZIP checksum.'
}
$parent = Join-Path (Split-Path -Parent $PSScriptRoot) '.test-output'
$work = Join-Path $parent ('升级 (1) ' + [guid]::NewGuid().ToString('N'))
$null = New-Item -ItemType Directory -Path $work
try {
    [IO.Compression.ZipFile]::ExtractToDirectory($zip,(Join-Path $work 'expected'))
    $expected = Join-Path $work "expected\$name"
    $version = [IO.File]::ReadAllText((Join-Path $expected 'VERSION.txt')).Trim()
    $target = [IO.File]::ReadAllText((Join-Path (Split-Path -Parent $PSScriptRoot) 'VERSION.txt')).Trim()
    if ($target -cnotmatch '^\d+\.\d+\.\d+$' -or $version -cne $target -or [version]$version -le [version]'0.3.2') {
        throw "Expected a staged stable script package matching VERSION.txt ($target) and newer than 0.3.2."
    }
    $notes = Join-Path $expected 'docs\RELEASE.md'
    $fixture = Join-Path $work 'check.cjs'
    # Feed the exact Markdown and an entity-escaped HTML rendition through
    # each original Windows transport callback, including its wire decoding.
    [IO.File]::WriteAllText($fixture,@'
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const [folder, local, version, notes, release] = process.argv.slice(2);
const checker = require(path.join(folder, 'windows-companion', 'update-check.js'));
const base = 'https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases';
const body = fs.readFileSync(notes, 'utf8');
const assets = fs.readdirSync(release, {withFileTypes: true}).filter(d => d.isFile()).map(d => ({name:d.name}));
const link = v => base + '/tag/v' + v;
const next = version.replace(/\d+$/, patch => String(Number(patch) + 1)) + '-rc.1';
const entries = [next, local, version].map(v => ({
  tag_name: 'v' + v, html_url: link(v), draft:false, prerelease:v.includes('-'),
  assets: assets.map(({name}) => ({
    name, state:'uploaded', browser_download_url:base + '/download/v' + v + '/' + name
  })), body: v === version ? body : 'Earlier or preview release'
}));
const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const html = text => text.split(/\r?\n/).map(line => /^- /.test(line)
  ? '<li>' + escape(line.slice(2)) + '</li>' : '<p>' + escape(line) + '</p>').join('');
const atom = '<feed xmlns="http://www.w3.org/2005/Atom"><id>tag:github.com,2008:' + base + '</id>' +
  entries.map(e => '<entry><link href="' + e.html_url + '"/><content type="html">' +
    escape(html(e.body)) + '</content></entry>').join('') + '</feed>';
(async () => {
  for (const [prefix, text] of [['', JSON.stringify(entries)], ['ATOM|', atom]]) {
    const result = await checker.checkWindows(local, (_, args, options, done) => {
      // 0.3.1 and later verify /latest, the stable redirect and the Atom feed separately.
      if (checker.LATEST && args.includes('-Url')) {
        const url = args[args.indexOf('-Url') + 1];
        if (url === checker.STABLE) return done(null, 'REDIRECT|' + link(version));
        if (url === checker.ATOM) return done(null, 'ATOM|' + Buffer.from(atom).toString('base64'));
        if (prefix) return done(null, 'ERROR|TIMEOUT');
        if (url === checker.LATEST) return done(null, Buffer.from(JSON.stringify(entries.at(-1))).toString('base64'));
        assert.equal(url, checker.API);
      }
      done(null, prefix + Buffer.from(text).toString('base64'));
    });
    assert.equal(result.status, 'update');
    assert.equal(result.latest, version);
    assert.equal(result.link, link(version));
    assert.equal(result.downloads.windows, base + '/download/v' + version + '/bjut-yanxiaobei-windows.zip');
    const first = result.summary.split('\n')[0];
    assert.match(first, /Windows 0\.2\.6、0\.2\.7.*暂时忽略.*不要点“立即更新”.*修复包.*Repair\.cmd/);
    assert.ok(!first.endsWith('…'), 'Legacy warning was truncated');
    process.stdout.write(checker.asciiJSON(result) + '\n');
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
'@)
    foreach ($old in $hashes.Keys) {
        $archive = (Resolve-Path -LiteralPath (Join-Path $LegacyDirectory "windows-$old.zip")).Path
        if ((Get-FileHash -LiteralPath $archive).Hash -cne $hashes[$old]) { throw "Unexpected original ZIP for $old" }
        $dest = Join-Path $work $old
        [IO.Compression.ZipFile]::ExtractToDirectory($archive,$dest)
        $folder = Join-Path $dest $name
        if ([IO.File]::ReadAllText((Join-Path $folder 'VERSION.txt')).Trim() -cne $old) { throw "Wrong baseline $old" }
        $wire = @(& $NodeExecutable $fixture $folder $old $version $notes $release)
        if ($LASTEXITCODE -ne 0 -or $wire.Count -ne 2) { throw "Update check failed for $old" }
        $api = $wire[0] | ConvertFrom-Json
        $atom = $wire[1] | ConvertFrom-Json
        if ($api.summary.Split("`n")[0] -cne $atom.summary.Split("`n")[0]) { throw "Conflicting first lines for $old" }
        Write-Output "PASS $old API and Atom both offer $version with the full Repair.cmd warning first"
        if ($old -notin '0.2.12','0.3.0','0.3.1','0.3.2') { continue }
        $install = $folder
        $download = $atom.downloads.windows
        $prefs = Join-Path $work "prefs-$old"
        $temp = Join-Path $work "temp-$old"
        $null = New-Item -ItemType Directory -Path $prefs,$temp
        $samples = @{
            'badge-position.json' = '{"left":-240.5,"top":112}'
            'ui-settings.json' = '{"quotaVisible":false,"tasksVisible":true,"other":42}'
            'update-preferences.json' = '{"ignoredVersion":"0.2.9"}'
            'bridge-state.json' = '{"sample":true}'
            'autostart-enabled.flag' = ''
            'autostart-configured.flag' = ''
        }
        foreach ($key in $samples.Keys) {
            [IO.File]::WriteAllText((Join-Path $prefs $key),$samples[$key],[Text.UTF8Encoding]::new($key -eq 'badge-position.json'))
        }
        $personal = Join-Path $install 'personal.txt'
        [IO.File]::WriteAllText($personal,'keep')
        $before = Get-FileHash -LiteralPath (Get-ChildItem -LiteralPath $prefs -File).FullName
        # Copy the original updater out of the installation, as the pet does.
        $updater = Join-Path $temp 'YanXiaoBei-Updater-test.ps1'
        Copy-Item -LiteralPath (Join-Path $install 'windows-companion\Updater.ps1') -Destination $updater
        $info = [Diagnostics.ProcessStartInfo]::new((Join-Path ([Environment]::SystemDirectory) 'WindowsPowerShell\v1.0\powershell.exe'))
        $info.UseShellExecute = $false
        $info.CreateNoWindow = $true
        $info.WorkingDirectory = $temp
        $info.Environment['TEMP'] = $info.Environment['TMP'] = $temp
        $info.Environment['YANXIAOBEI_DATA_DIR'] = $prefs
        $info.Environment['CODEX_HOME'] = Join-Path $work 'codex'
        $null = $info.Environment.Remove('PSModulePath')
        foreach ($arg in '-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',$updater,
            '-InstallRoot',$install,'-TargetVersion',$version,'-DownloadUrl',$download,
            '-PackagePath',$zip,'-ChecksumPath',$sums,'-NonInteractive','-NoRestart') {
            $info.ArgumentList.Add($arg)
        }
        $child = [Diagnostics.Process]::Start($info)
        try {
            $child.WaitForExit()
            if ($child.ExitCode -ne 0) { throw "Original $old update failed with exit code $($child.ExitCode)" }
        } finally { $child.Dispose() }

        foreach ($file in $before) {
            if ((Get-FileHash -LiteralPath $file.Path).Hash -cne $file.Hash) { throw "Setting changed at $($file.Path)" }
        }
        if ([IO.File]::ReadAllText($personal) -cne 'keep') { throw 'User file overwritten' }
        $files = @(Get-ChildItem -LiteralPath $expected -Recurse -File -Force)
        foreach ($file in $files) {
            $relative = [IO.Path]::GetRelativePath($expected,$file.FullName)
            if ((Get-FileHash -LiteralPath (Join-Path $install $relative)).Hash -cne (Get-FileHash -LiteralPath $file.FullName).Hash) {
                throw "Wrong file after in-place upgrade of $old at $relative"
            }
        }
        if (@(Get-ChildItem -LiteralPath $install -Recurse -File -Force).Count -ne $files.Count + 1 -or
            @(Get-ChildItem -LiteralPath $prefs -Force).Count -ne $samples.Count) { throw 'Unexpected files after upgrade' }
        Write-Output "PASS original $old in-place update to $version with $($files.Count) matching files and unchanged personal settings"
    }
} finally {
    $actual = Get-Item -LiteralPath $work -Force
    if ($actual.FullName -cne $work -or $actual.Parent.FullName -cne $parent -or $actual.LinkType -or
        (Get-ChildItem -LiteralPath $work -Recurse -Force -Attributes ReparsePoint)) { throw 'Unexpected legacy upgrade fixture path' }
    Remove-Item -LiteralPath $work -Recurse -Force
}
