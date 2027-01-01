$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$testRoot = Join-Path $repoRoot ('.test-output\package-' + [Guid]::NewGuid().ToString('N'))
$null = New-Item -ItemType Directory -Path $testRoot -Force
$data = Join-Path $testRoot 'data'
$startup = Join-Path $testRoot 'startup'
function Assert($condition, $message) { if (-not $condition) { throw $message } }
$freshData = Join-Path $testRoot 'fresh-data'
& (Join-Path $repoRoot 'windows-companion\Configure-Autostart.ps1') -InitializeDefault -DataDirectory $freshData -StartupDirectory $startup -NoStart
Assert (Test-Path -LiteralPath (Join-Path $freshData 'autostart-enabled.flag')) 'Fresh install did not enable follow by default'
Assert (Test-Path -LiteralPath (Join-Path $freshData 'autostart-configured.flag')) 'Default choice was not persisted'
& (Join-Path $repoRoot 'windows-companion\Configure-Autostart.ps1') -Disable -DataDirectory $freshData -StartupDirectory $startup -NoStart
& (Join-Path $repoRoot 'windows-companion\Configure-Autostart.ps1') -InitializeDefault -DataDirectory $freshData -StartupDirectory $startup -NoStart
Assert (-not (Test-Path -LiteralPath (Join-Path $freshData 'autostart-enabled.flag'))) 'Default setup reversed an explicit disable'
Assert (-not (Test-Path -LiteralPath (Join-Path $startup 'BJUT-YanXiaoBei-Codex.lnk'))) 'Disable left a startup shortcut'
& (Join-Path $repoRoot 'windows-companion\Configure-Autostart.ps1') -Enable -DataDirectory $freshData -StartupDirectory $startup -NoStart
Assert (Test-Path -LiteralPath (Join-Path $freshData 'autostart-enabled.flag')) 'Follow could not be re-enabled'
& (Join-Path $repoRoot 'windows-companion\Configure-Autostart.ps1') -Disable -DataDirectory $freshData -StartupDirectory $startup -NoStart
$legacyData = Join-Path $testRoot 'legacy-data'
$null = New-Item -ItemType Directory -Path $legacyData -Force
$null = New-Item -ItemType File -Path (Join-Path $legacyData 'ui-settings.json') -Force
& (Join-Path $repoRoot 'windows-companion\Configure-Autostart.ps1') -InitializeDefault -DataDirectory $legacyData -StartupDirectory $startup -NoStart
Assert (-not (Test-Path -LiteralPath (Join-Path $legacyData 'autostart-enabled.flag'))) 'Existing installation preference was overwritten'
& (Join-Path $repoRoot 'windows-companion\Configure-Autostart.ps1') -Enable -DataDirectory $data -StartupDirectory $startup -NoStart
Assert (Test-Path -LiteralPath (Join-Path $data 'autostart-enabled.flag')) 'Enable flag missing'
Assert (Test-Path -LiteralPath (Join-Path $data 'autostart-configured.flag')) 'Enable choice missing'
$shortcutPath = Join-Path $startup 'BJUT-YanXiaoBei-Codex.lnk'
Assert (Test-Path -LiteralPath $shortcutPath) 'Startup shortcut missing'
. (Join-Path $repoRoot 'windows-companion\Runtime.ps1')
Initialize-CompanionShellLink
$shortcut = [YanXiaoBei.Script.ShellLink]::Read($shortcutPath)
Assert ($shortcut.Arguments.EndsWith('Start.vbs" watch')) 'Shortcut does not start watcher'
& (Join-Path $repoRoot 'windows-companion\Configure-Autostart.ps1') -Disable -DataDirectory $data -StartupDirectory $startup -NoStart
Assert (-not (Test-Path -LiteralPath $shortcutPath)) 'Disable left shortcut'
Assert (-not (Test-Path -LiteralPath (Join-Path $data 'autostart-enabled.flag'))) 'Disable left flag'
foreach ($directory in 'English (1)','启动 目录 (2)','日本語 Ω 🌱 (3)') {
    $app = Join-Path $testRoot "$directory\windows-companion"
    $startup = Join-Path $testRoot "$directory\Startup"
    $profile = Join-Path $testRoot "$directory\profile\BJUT-YanXiaoBei"
    $entry = Join-Path $app 'Start.vbs'
    $configure = Join-Path $app 'Configure-Autostart.ps1'
    $unlink = Join-Path $app 'Uninstall.ps1'
    $file = Join-Path $startup 'BJUT-YanXiaoBei-Codex.lnk'
    $flag = Join-Path $profile 'autostart-enabled.flag'
    $description = 'Start BJUT YanXiaoBei when Codex Desktop opens'
    $wscript = Join-Path ([Environment]::SystemDirectory) 'wscript.exe'
    $null = [IO.Directory]::CreateDirectory($app)
    foreach ($name in 'Runtime.ps1','Configure-Autostart.ps1','Uninstall.ps1','Start.vbs') {
        Copy-Item -LiteralPath (Join-Path $repoRoot "windows-companion\$name") -Destination $app
    }
    $params = @{DataDirectory=$profile;StartupDirectory=$startup}
    & $configure -Enable -NoStart @params
    & $configure -Enable -NoStart @params
    $link = [YanXiaoBei.Script.ShellLink]::Read($file)
    Assert ($link.Target -ieq $wscript -and $link.Arguments -ceq ('"'+$entry+'" watch') -and
        $link.WorkingDirectory -ieq $app -and $link.Description -ceq $description -and $link.WindowStyle -eq 7) 'Unicode startup link mismatch'
    $other = Join-Path $testRoot 'other\windows-companion\Start.vbs'
    Set-CompanionFollowLink $file $other -AllowSwitch
    Assert ((Get-CompanionLinkOwner $file $entry) -eq 'OtherPet') 'Other copy not recognized'
    $otherHash = (Get-FileHash -LiteralPath $file).Hash
    $emptyProfile = Join-Path $testRoot "$directory\initial"
    & $configure -InitializeDefault -NoStart -DataDirectory $emptyProfile -StartupDirectory $startup
    Assert ((Get-FileHash -LiteralPath $file).Hash -eq $otherHash) 'Default stole another pet shortcut'
    & $configure -Disable -NoStart @params
    Assert (!(Test-Path -LiteralPath $file) -and !(Test-Path -LiteralPath $flag)) 'Manual disable did not clear another pet owner'
    [YanXiaoBei.Script.ShellLink]::Write($file,(Join-Path $app 'YanXiaoBei.exe'),'--watch',$app,$description)
    & $configure -Enable -NoStart @params
    Assert ((Get-CompanionLinkOwner $file $entry) -eq 'Current') 'Explicit EXE to script switch failed'
    # A same-name foreign link must survive default, enable, disable and uninstall.
    [YanXiaoBei.Script.ShellLink]::Write($file,$wscript,('"'+$entry+'" watch --extra'),$app,$description)
    $foreignHash = (Get-FileHash -LiteralPath $file).Hash
    & $configure -InitializeDefault -NoStart -DataDirectory $emptyProfile -StartupDirectory $startup
    foreach ($action in 'enable','disable','uninstall') {
        $rejected = $false
        try {
            if ($action -eq 'uninstall') { & $unlink @params -Confirm:$false }
            else { & $configure -Enable:($action -eq 'enable') -Disable:($action -eq 'disable') -NoStart @params }
        } catch { $rejected = $true }
        Assert ($rejected -and (Get-FileHash -LiteralPath $file).Hash -eq $foreignHash -and (Test-Path -LiteralPath $flag)) 'Foreign shortcut or settings changed'
    }
    Remove-Item -LiteralPath $file
    & $configure -Enable -NoStart @params
    & $unlink @params -Confirm:$false | Out-Null
    Assert (!(Test-Path -LiteralPath $file) -and !(Test-Path -LiteralPath $profile)) 'Unicode uninstall left a link or profile'
    Assert (!(Get-ChildItem -LiteralPath $startup -Force)) 'Shortcut replacement left temporary files'
}
'PASS: Unicode startup paths, explicit script and EXE switching, foreign link protection and uninstall'
$startup = Join-Path $testRoot 'startup'
$fakeCodex = Join-Path $testRoot 'codex-home'
$nativeAdded=& (Join-Path $repoRoot 'scripts\Install-CodexPet.ps1') -CodexHome $fakeCodex
Assert (($nativeAdded -join ' ') -match '已安装 / Installed') 'Native install guidance should be bilingual'
$pet = Join-Path $fakeCodex 'pets\bjut-yanxiaobei'
$metadata = Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $pet 'pet.json') | ConvertFrom-Json
Assert ($metadata.spriteVersionNumber -eq 2 -and $metadata.id -eq 'bjut-yanxiaobei') 'Native manifest invalid'
$rejected = $false
try { & (Join-Path $repoRoot 'scripts\Install-CodexPet.ps1') -CodexHome $fakeCodex } catch { $rejected = $true }
Assert $rejected 'Installer overwrote existing pet without permission'
& (Join-Path $repoRoot 'scripts\Install-CodexPet.ps1') -CodexHome $fakeCodex -Force
Assert (@(Get-ChildItem -LiteralPath (Join-Path $fakeCodex 'pets') -Directory -Filter 'bjut-yanxiaobei.backup-*').Count -eq 1) 'Update backup missing'
$sourceHash = (Get-FileHash -LiteralPath (Join-Path $repoRoot 'codex-native\bjut-yanxiaobei\spritesheet.webp')).Hash
Assert ((Get-FileHash -LiteralPath (Join-Path $pet 'spritesheet.webp')).Hash -eq $sourceHash) 'Installed sprite changed'
$nativeRemoved=& (Join-Path $repoRoot 'scripts\Uninstall-CodexPet.ps1') -CodexHome $fakeCodex -RemoveBackups -Confirm:$false
Assert (($nativeRemoved -join ' ') -match '原生素材已移除.*Native pet removed') 'Native uninstall guidance should be bilingual'
Assert (-not (Test-Path -LiteralPath $pet)) 'Native uninstaller left pet'
Assert (@(Get-ChildItem -LiteralPath (Join-Path $fakeCodex 'pets') -Directory -Filter 'bjut-yanxiaobei.backup-*').Count -eq 0) 'Native uninstaller left backups'
$uninstallData = Join-Path $testRoot 'BJUT-YanXiaoBei'
$null = New-Item -ItemType Directory -Path $uninstallData -Force
$null = New-Item -ItemType File -Path (Join-Path $uninstallData 'ui-settings.json') -Force
& (Join-Path $repoRoot 'windows-companion\Uninstall.ps1') -DataDirectory $uninstallData -StartupDirectory $startup -Confirm:$false
Assert (-not (Test-Path -LiteralPath $uninstallData)) 'Windows uninstaller left settings'
'PASS: isolated default-on, disable persistence, re-enable, native install and uninstall; no real Startup or Codex home modified'
