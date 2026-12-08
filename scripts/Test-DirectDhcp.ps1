param([switch]$KeepOpen, [string]$AdapterName)
$ErrorActionPreference = 'Stop'
Start-Transcript -Path (Join-Path $PSScriptRoot 'dhcp-test.log') -Force
$rule = 'JetKVM-DHCP-' + [guid]::NewGuid()
$stopFile = Join-Path ([IO.Path]::GetTempPath()) ($rule + '.stop')
$changed = $false
$job = $null
try {
    $nic = @(Get-NetAdapter | Where-Object {
        if ($AdapterName) { $_.Name -eq $AdapterName }
        else { $_.InterfaceDescription -like 'NX USB2.0 Fast Ethernet*' }
    })
    if ($nic.Count -ne 1 -or $nic[0].Status -ne 'Up') { throw 'JetKVM adapter unavailable' }
    $idx = $nic[0].ifIndex
    if ((Get-NetIPInterface -InterfaceIndex $idx -AddressFamily IPv4).Dhcp -ne 'Enabled') { throw 'Expected DHCP on the adapter' }
    if (Get-NetRoute -DestinationPrefix '192.168.247.0/24' -ErrorAction SilentlyContinue) { throw 'Subnet already used' }
    New-NetIPAddress -InterfaceIndex $idx -IPAddress '192.168.247.1' -PrefixLength 24 | Out-Null
    $changed = $true
    New-NetFirewallRule -Name $rule -DisplayName 'JetKVM direct DHCP test' -Direction Inbound -InterfaceAlias $nic[0].Name -Protocol UDP -LocalPort 67 -RemotePort 68 -Action Allow | Out-Null
    $job = Start-Job -ArgumentList (Join-Path $PSScriptRoot 'DirectDhcp.cs'),$idx,$stopFile -ScriptBlock {
        param($source,$index,$stopFile)
        $ErrorActionPreference = 'Stop'
        Add-Type -Path $source
        [DirectDhcp]::Run($index,$stopFile)
    }
    Start-Sleep -Seconds 3
    Restart-NetAdapter -Name $nic[0].Name -Confirm:$false
    $verified = $false
    Write-Host 'JetKVM: http://192.168.247.2/   Press Q to disconnect.'
    for ($i = 0; $KeepOpen -or $i -lt 24; $i++) {
        Receive-Job $job
        if ($job.State -ne 'Running') { throw "DHCP worker $($job.State)" }
        if ($KeepOpen -and [Console]::KeyAvailable -and [Console]::ReadKey($true).Key -eq 'Q') { break }
        if (!$verified) {
            $page = & curl.exe --compressed --silent --noproxy '*' --max-time 1 'http://192.168.247.2/'
            if (($page -join ' ') -match 'JetKVM') {
                Write-Output 'JetKVM HTTP verified'
                $verified = $true
                if (!$KeepOpen) { break }
            }
        }
        Start-Sleep -Seconds 1
    }
} catch {
    Write-Output $_.Exception.ToString()
} finally {
    if ($job) {
        New-Item -ItemType File -Path $stopFile -Force | Out-Null
        Wait-Job $job -Timeout 5 | Out-Null
        Remove-Job $job -Force
        Remove-Item -LiteralPath $stopFile -ErrorAction SilentlyContinue
    }
    Remove-NetFirewallRule -Name $rule -ErrorAction SilentlyContinue
    if ($changed) {
        Remove-NetIPAddress -InterfaceIndex $idx -IPAddress '192.168.247.1' -Confirm:$false -ErrorAction SilentlyContinue
        Set-NetIPInterface -InterfaceIndex $idx -AddressFamily IPv4 -Dhcp Enabled
    }
    Stop-Transcript
}
