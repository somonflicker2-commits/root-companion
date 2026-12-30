$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$targetCmd = Join-Path $repoRoot "start-root.cmd"
$desktopDir = [Environment]::GetFolderPath("Desktop")
$shortcutPath = Join-Path $desktopDir "Root — Лесная война.lnk"

$wsh = New-Object -ComObject WScript.Shell
$lnk = $wsh.CreateShortcut($shortcutPath)
$lnk.TargetPath = $targetCmd
$lnk.WorkingDirectory = $repoRoot
$lnk.Description = "Запуск локального Wi-Fi сервера и игры Root — Лесная война"
$lnk.IconLocation = "$env:SystemRoot\System32\shell32.dll,13"
$lnk.Save()

Write-Host "Ярлык создан на Рабочем столе: $shortcutPath"
