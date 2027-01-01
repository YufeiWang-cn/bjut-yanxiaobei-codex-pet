# Process-level recovery; the bridge itself handles app-server reconnection.
# Called by the existing UI timer: no additional polling thread or timer.
function New-BridgeSupervisor {
    [pscustomobject]@{Process=$null; Attempts=0; NextStartUtc=[datetime]::MinValue; StartedUtc=[datetime]::MinValue; Stopping=$false; Error=$null}
}
function Update-BridgeSupervisor($state, [scriptblock]$start, [datetime]$nowUtc=[datetime]::UtcNow) {
    if($state.Stopping){return $false}
    if($null -ne $state.Process){
        if(-not $state.Process.HasExited){
            if(($nowUtc-$state.StartedUtc).TotalSeconds -ge 15){$state.Attempts=0}
            return $false
        }
        $state.Process.Dispose(); $state.Process=$null
        $delay=[Math]::Min(30,[Math]::Pow(2,[Math]::Min($state.Attempts,5)))
        $state.Attempts++; $state.NextStartUtc=$nowUtc.AddSeconds($delay)
        $state.Error=$script:petText.Exited
    }
    if($nowUtc -lt $state.NextStartUtc){return $false}
    try {
        $state.Process=& $start
        if($null -eq $state.Process){throw $script:petText.BridgeLaunch}
        $state.StartedUtc=$nowUtc; $state.Error=$null
        return $true
    }catch{
        $state.Process=$null; $state.Error=$_.Exception.Message
        $delay=[Math]::Min(30,[Math]::Pow(2,[Math]::Min($state.Attempts,5)))
        $state.Attempts++; $state.NextStartUtc=$nowUtc.AddSeconds($delay)
        return $false
    }
}
function Stop-BridgeSupervisor($state) {
    $state.Stopping=$true
    if($null -ne $state.Process){
        try {
            if(-not $state.Process.HasExited){
                try{$state.Process.StandardInput.Close()}catch{}
                if(-not $state.Process.WaitForExit(1500)){$state.Process.Kill();$state.Process.WaitForExit(1500)|Out-Null}
            }
        }finally{$state.Process.Dispose();$state.Process=$null}
    }
}
