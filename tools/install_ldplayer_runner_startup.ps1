<#
.SYNOPSIS
    Installs or uninstalls the MangaHub LDPlayer Auto-Download Runner in Windows Task Scheduler.

.DESCRIPTION
    Registers a scheduled task ("MangaHub-LDPlayerAutoRunner") that launches
    `python -u tools/ldplayer_auto_runner.py --interval <Interval> [--hide]`
    automatically at Windows logon.

.EXAMPLE
    .\tools\install_ldplayer_runner_startup.ps1
    .\tools\install_ldplayer_runner_startup.ps1 -Interval 300 -Hide
    .\tools\install_ldplayer_runner_startup.ps1 -Uninstall
#>

param(
    [string]$TaskName = "MangaHub-LDPlayerAutoRunner",
    [int]$Interval = 300,
    [switch]$Hide,
    [string]$PythonExe = "python",
    [switch]$Uninstall
)

$ErrorActionPreference = "Stop"

if ($Uninstall) {
    $existing = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
    if ($existing) {
        Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
        Write-Host "✅ Uninstalled scheduled task '$TaskName'." -ForegroundColor Green
    } else {
        Write-Host "ℹ️ Scheduled task '$TaskName' was not found." -ForegroundColor Yellow
    }
    exit 0
}

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$PythonResolved = (Get-Command $PythonExe -ErrorAction Stop).Source

$RunnerArgs = "-u tools/ldplayer_auto_runner.py --interval $Interval"
if ($Hide) {
    $RunnerArgs += " --hide"
}

$Action = New-ScheduledTaskAction -Execute $PythonResolved -Argument $RunnerArgs -WorkingDirectory $RepoRoot
$Trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$Settings = New-ScheduledTaskSettingsSet `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -StartWhenAvailable `
    -RestartCount 3 `
    -RestartInterval (New-TimeSpan -Minutes 5) `
    -ExecutionTimeLimit (New-TimeSpan -Days 365)

Register-ScheduledTask `
    -TaskName $TaskName `
    -Action $Action `
    -Trigger $Trigger `
    -Settings $Settings `
    -Description "MangaHub LDPlayer Auto-Download Runner (polls GAS WorkQueue and runs Tencent pipeline on demand)" `
    -Force | Out-Null

Write-Host "✅ Registered scheduled task '$TaskName' (AtLogon for $env:USERNAME)." -ForegroundColor Green
Write-Host "   WorkingDir : $RepoRoot"
Write-Host "   Command    : $PythonResolved $RunnerArgs"
Write-Host "   Start now  : Start-ScheduledTask -TaskName '$TaskName'"
Write-Host "   Uninstall  : .\tools\install_ldplayer_runner_startup.ps1 -Uninstall"
