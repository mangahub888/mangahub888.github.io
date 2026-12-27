<#
.SYNOPSIS
    Installs or uninstalls the MangaHub Local Translation Worker in Windows Task Scheduler.

.DESCRIPTION
    Registers a scheduled task ("MangaHub-LocalTranslationWorker") that launches
    `python -u -m tools.translator.local_worker` automatically at Windows logon.
    Supports optional multi-machine lock status and custom delay between chapters.

.EXAMPLE
    .\tools\translator\install_worker_startup.ps1
    .\tools\translator\install_worker_startup.ps1 -DelaySeconds 30 -LockStatus "กำลังทำ"
    .\tools\translator\install_worker_startup.ps1 -Uninstall
#>

param(
    [string]$TaskName = "MangaHub-LocalTranslationWorker",
    [int]$DelaySeconds = 30,
    [int]$PollInterval = 30,
    [switch]$AdaptiveDelay,
    [string]$LockStatus = "",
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

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$PythonResolved = (Get-Command $PythonExe -ErrorAction Stop).Source

$WorkerArgs = "-u -m tools.translator.local_worker --delay-seconds $DelaySeconds --poll-interval $PollInterval"
if (-not $AdaptiveDelay) {
    $WorkerArgs += " --no-adaptive-delay"
}
if ($LockStatus) {
    $WorkerArgs += " --lock-status `"$LockStatus`""
}

$Action = New-ScheduledTaskAction -Execute $PythonResolved -Argument $WorkerArgs -WorkingDirectory $RepoRoot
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
    -Description "MangaHub Local Antigravity Translation Worker (polls GAS for รอแปล chapters)" `
    -Force | Out-Null

Write-Host "✅ Registered scheduled task '$TaskName' (AtLogon for $env:USERNAME)." -ForegroundColor Green
Write-Host "   WorkingDir : $RepoRoot"
Write-Host "   Command    : $PythonResolved $WorkerArgs"
Write-Host "   Start now  : Start-ScheduledTask -TaskName '$TaskName'"
Write-Host "   Uninstall  : .\tools\translator\install_worker_startup.ps1 -Uninstall"
