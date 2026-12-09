param(
    [string]$OutputPath = (Join-Path (Split-Path -Parent $PSScriptRoot) 'JetKVM-Connect.exe')
)

$ErrorActionPreference = 'Stop'
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe'
if (!(Test-Path -LiteralPath $csc -PathType Leaf)) {
    throw 'The Windows .NET Framework 4.x C# compiler was not found.'
}

$helper = Join-Path $PSScriptRoot 'Test-DirectDhcp.ps1'
$worker = Join-Path $PSScriptRoot 'DirectDhcp.cs'
$launcher = Join-Path $PSScriptRoot 'Launcher.cs'
$manifest = Join-Path $PSScriptRoot 'launcher.manifest'
$target = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputPath)

$parseErrors = $null
[void][Management.Automation.Language.Parser]::ParseFile($helper, [ref]$null, [ref]$parseErrors)
if ($parseErrors) { throw ($parseErrors -join [Environment]::NewLine) }

& $csc /nologo /warnaserror /target:exe ("/out:$target") ("/win32manifest:$manifest") ("/resource:$helper,Test-DirectDhcp.ps1") ("/resource:$worker,DirectDhcp.cs") $launcher
if ($LASTEXITCODE) { throw "Launcher build failed (exit $LASTEXITCODE)." }

Get-Item -LiteralPath $target
