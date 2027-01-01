$ErrorActionPreference='Stop'
$repoRoot=Split-Path -Parent $PSScriptRoot
. (Join-Path $repoRoot 'windows-companion\Runtime.ps1')
. (Join-Path $repoRoot 'windows-companion\BridgeSupervisor.ps1')
. (Join-Path $repoRoot 'windows-companion\Runtime.ps1')
function Assert($condition,$message){if(-not $condition){throw $message}}
$node=Get-CompanionNode
$start={
    $info=[Diagnostics.ProcessStartInfo]::new($node,'-e "setInterval(()=>{},1000)"')
    $info.UseShellExecute=$false; $info.CreateNoWindow=$true; $info.RedirectStandardInput=$true
    [Diagnostics.Process]::Start($info)
}
$state=New-BridgeSupervisor
$now=[datetime]::UtcNow
try{
    Assert (Update-BridgeSupervisor $state $start $now) 'Initial start failed'
    $first=$state.Process.Id
    $state.Process.Kill(); $state.Process.WaitForExit()
    Assert (-not(Update-BridgeSupervisor $state $start $now)) 'Restart was not delayed'
    Assert ($null -eq $state.Process -and $state.Attempts -eq 1) 'Dead process was not disposed'
    Assert (-not(Update-BridgeSupervisor $state $start $now.AddMilliseconds(500))) 'Backoff was bypassed'
    Assert (Update-BridgeSupervisor $state $start $now.AddSeconds(1)) 'Bridge did not restart'
    Assert ($state.Process.Id -ne $first) 'Restart reused old process'
    $state.Process.Kill(); $state.Process.WaitForExit()
    Assert (-not(Update-BridgeSupervisor $state $start $now.AddSeconds(2))) 'Second failure restarted immediately'
    Assert ($state.NextStartUtc -eq $now.AddSeconds(4)) 'Exponential backoff is wrong'
    Assert (Update-BridgeSupervisor $state $start $now.AddSeconds(4)) 'Second restart failed'
    $null=Update-BridgeSupervisor $state $start $now.AddSeconds(20)
    Assert ($state.Attempts -eq 0) 'Stable process did not reset backoff'
    Stop-BridgeSupervisor $state
    Assert (-not(Update-BridgeSupervisor $state $start $now.AddSeconds(100))) 'Closed pet restarted a bridge'
    Assert ($null -eq $state.Process) 'Shutdown retained process'
    $failed=New-BridgeSupervisor
    foreach($i in 0..8){
        $instant=$failed.NextStartUtc
        if($instant -eq [datetime]::MinValue){$instant=$now}
        Assert (-not(Update-BridgeSupervisor $failed {throw 'fixture startup failure'} $instant)) 'Failed start reported success'
        Assert (($failed.NextStartUtc-$instant).TotalSeconds -le 30) 'Backoff exceeded cap'
        Assert (($failed.NextStartUtc-$instant).TotalSeconds -ge 1) 'Failure caused a busy loop'
        Assert ($failed.Error -eq 'fixture startup failure') 'Lost startup error'
    }
    'PASS: real bridge process kill/restart, exponential backoff, stable reset, startup failure and shutdown'
}finally{Stop-BridgeSupervisor $state}
