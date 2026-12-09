param([switch]$KeepOpen, [string]$AdapterName)
$ErrorActionPreference = 'Stop'
$logFolder = Join-Path $env:LOCALAPPDATA 'JetKVM-Connect'
New-Item -ItemType Directory -Path $logFolder -Force | Out-Null
Start-Transcript -Path (Join-Path $logFolder "dhcp-$PID.log") -Force | Out-Null
$rule = 'JetKVM-DHCP-' + [guid]::NewGuid()
$stopFile = Join-Path ([IO.Path]::GetTempPath()) ($rule + '.stop')
$job = $null
$changed = $false
$firewallAdded = $false

function Test-Q {
    if ($KeepOpen -and ![Console]::IsInputRedirected -and [Console]::KeyAvailable) {
        return [Console]::ReadKey($true).Key -eq 'Q'
    }
    return $false
}

try {
    $listener = Get-NetUDPEndpoint -LocalPort 67 -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($listener) {
        throw "DHCP port 67 is already in use (PID $($listener.OwningProcess)). Close the previous JetKVM console with Q if it owns the port."
    }
    $waiting = $false
    do {
        $candidates = @(Get-NetAdapter | Where-Object {
            if ($AdapterName) { $_.Name -eq $AdapterName }
            else { $_.InterfaceDescription -like 'NX USB2.0 Fast Ethernet*' }
        })
        if ($candidates.Count -gt 1) { throw 'More than one JetKVM adapter is present.' }
        if ($candidates.Count -eq 1 -and $candidates[0].Status -eq 'Up') { break }
        if (!$KeepOpen) { throw 'JetKVM Ethernet link is down.' }
        if (!$waiting) {
            Write-Host 'Waiting for the JetKVM Ethernet link. Check USB, Ethernet cable and JetKVM power. Press Q to quit.'
            $waiting = $true
        }
        if (Test-Q) { return }
        Start-Sleep -Seconds 2
    } while ($true)

    $nic = $candidates[0]
    $originalGuid = $nic.InterfaceGuid
    $idx = $nic.ifIndex
    if (Get-NetRoute -InterfaceIndex $idx -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue) {
        throw 'The selected adapter has a default gateway. A dedicated JetKVM link is required.'
    }
    $routes = @(Get-NetRoute -DestinationPrefix '192.168.247.0/24' -ErrorAction SilentlyContinue)
    if ($routes | Where-Object InterfaceIndex -ne $idx) { throw 'JetKVM subnet is used by another adapter.' }
    $addresses = @(Get-NetIPAddress -InterfaceIndex $idx -AddressFamily IPv4 | Where-Object IPAddress -NotLike '169.254.*')
    $hostDhcp = (Get-NetIPInterface -InterfaceIndex $idx -AddressFamily IPv4).Dhcp -eq 'Enabled'
    if ($hostDhcp) {
        if ($routes.Count) { throw 'JetKVM subnet is already configured on the adapter.' }
    } elseif ($addresses.Count -ne 1 -or $addresses[0].IPAddress -ne '192.168.247.1' -or $addresses[0].PrefixLength -ne 24) {
        throw 'The JetKVM adapter already has a different static IP configuration.'
    }

    $job = Start-Job -ArgumentList (Join-Path $PSScriptRoot 'DirectDhcp.cs'),$idx,$stopFile,$PID -ScriptBlock {
        param($source,$index,$stopFile,$parentPid)
        $ErrorActionPreference = 'Stop'
        Add-Type -Path $source
        [DirectDhcp]::Run($index,$stopFile,$parentPid)
    }
    for ($i = 0; $i -lt 60 -and !(Test-Path -LiteralPath ($stopFile + '.ready')); $i++) {
        if ($job.State -in 'Failed','Completed','Stopped') { Receive-Job $job; throw 'DHCP worker exited before binding.' }
        if (Test-Q) { return }
        Start-Sleep -Milliseconds 250
    }
    if (!(Test-Path -LiteralPath ($stopFile + '.ready'))) { throw 'DHCP worker startup timed out.' }

    if ($hostDhcp) {
        New-NetIPAddress -InterfaceIndex $idx -IPAddress '192.168.247.1' -PrefixLength 24 | Out-Null
        $changed = $true
    }
    New-NetFirewallRule -Name $rule -DisplayName 'JetKVM direct DHCP test' -Direction Inbound -InterfaceAlias $nic.Name -Protocol UDP -LocalPort 67 -RemotePort 68 -Action Allow | Out-Null
    $firewallAdded = $true
    New-Item -ItemType File -Path ($stopFile + '.serve') -Force | Out-Null
    Restart-NetAdapter -Name $nic.Name -Confirm:$false

    $verified = $false
    Write-Host 'Waiting for JetKVM to acquire an IP. Press Q to disconnect.'
    for ($i = 0; $KeepOpen -or $i -lt 24; $i++) {
        Receive-Job $job
        if ($job.State -ne 'Running') { throw "DHCP worker $($job.State)." }
        if (Test-Q) { break }
        $current = Get-NetAdapter | Where-Object InterfaceGuid -eq $originalGuid | Select-Object -First 1
        if (!$current -or $current.ifIndex -ne $idx) {
            throw 'The USB network adapter was removed or re-enumerated. Start JetKVM Connect again after reconnecting it.'
        }
        if (!$verified -and (Test-Path -LiteralPath ($stopFile + '.ack'))) {
            $page = & curl.exe --interface '192.168.247.1' --compressed --silent --noproxy '*' --max-time 2 'http://192.168.247.2/'
            if ($LASTEXITCODE -eq 0 -and ($page -join ' ') -match '<title[^>]*>\s*JetKVM\b') {
                Write-Output 'JetKVM acquired 192.168.247.2 (DHCP ACK and web page verified).'
                $verified = $true
                if (!$KeepOpen) { break }
                try { Start-Process 'http://192.168.247.2/' -ErrorAction Stop }
                catch { Write-Warning 'Open http://192.168.247.2/ in your browser.' }
            }
        }
        Start-Sleep -Seconds 1
    }
} catch {
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
} finally {
    if ($job) {
        New-Item -ItemType File -Path $stopFile -Force | Out-Null
        Wait-Job $job -Timeout 5 | Out-Null
        Remove-Job $job -Force
        Remove-Item -LiteralPath $stopFile,($stopFile + '.ready'),($stopFile + '.serve'),($stopFile + '.ack') -ErrorAction SilentlyContinue
    }
    if ($firewallAdded) { Remove-NetFirewallRule -Name $rule -ErrorAction SilentlyContinue }
    if ($changed) {
        try {
            $restore = $null
            for ($attempt = 0; $attempt -lt 5 -and !$restore; $attempt++) {
                $adapter = Get-NetAdapter -IncludeHidden | Where-Object InterfaceGuid -eq $originalGuid | Select-Object -First 1
                if ($adapter) {
                    $restore = Get-NetIPInterface -InterfaceIndex $adapter.ifIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue
                }
                if (!$restore) { Start-Sleep -Milliseconds 500 }
            }
            if (!$restore) { throw 'Adapter is unplugged. Reconnect the original adapter and check that IPv4 is set to automatic (DHCP).' }
            Get-NetIPAddress -InterfaceIndex $restore.InterfaceIndex -IPAddress '192.168.247.1' -ErrorAction SilentlyContinue |
                Remove-NetIPAddress -Confirm:$false
            $restore | Set-NetIPInterface -Dhcp Enabled
        } catch { Write-Warning $_.Exception.Message }
    }
    Stop-Transcript | Out-Null
}
