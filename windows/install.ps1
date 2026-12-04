# B5 Stream one-line Windows installer & updater
# Usage in PowerShell:
#   irm https://raw.githubusercontent.com/braindesmond5-boop/b5-stream/main/windows/install.ps1 | iex

$ErrorActionPreference = "Stop"

$RepoZip = "https://github.com/braindesmond5-boop/b5-stream/archive/refs/heads/main.zip"
$InstallDir = Join-Path $env:LOCALAPPDATA "B5Stream\app"
$TempDir = Join-Path $env:TEMP ("b5stream-install-" + [Guid]::NewGuid().ToString("N").Substring(0, 8))

Write-Host ""
Write-Host "  B5 Stream — Windows Installer" -ForegroundColor Cyan
Write-Host "  =============================" -ForegroundColor DarkGray

# 1. Ensure Node.js 20+ is available
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
    Write-Host "Node.js not found. Attempting install via winget..." -ForegroundColor Yellow
    $winget = Get-Command winget -ErrorAction SilentlyContinue
    if ($winget) {
        winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
        $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
        $nodeCmd = Get-Command node -ErrorAction SilentlyContinue
    }
    if (-not $nodeCmd) {
        Write-Host "Please install Node.js 20+ from https://nodejs.org and re-run this command." -ForegroundColor Red
        return
    }
}

$nodeVer = (& node -v).Trim()
Write-Host "Found Node.js $nodeVer" -ForegroundColor Green

try {
    New-Item -ItemType Directory -Path $TempDir -Force | Out-Null
    $zipPath = Join-Path $TempDir "b5-stream.zip"

    Write-Host "Downloading B5 Stream..." -ForegroundColor Cyan
    Invoke-WebRequest -Uri $RepoZip -OutFile $zipPath -UseBasicParsing

    Write-Host "Extracting..." -ForegroundColor Cyan
    $extractDir = Join-Path $TempDir "extracted"
    New-Item -ItemType Directory -Path $extractDir -Force | Out-Null
    Expand-Archive -Path $zipPath -DestinationPath $extractDir -Force
    if (Test-Path (Join-Path $extractDir "package.json")) {
        $sourceDir = $extractDir
    } else {
        $topDir = Get-ChildItem -Path $extractDir -Directory | Select-Object -First 1
        if (-not $topDir) { throw "Archive extraction failed." }
        $sourceDir = $topDir.FullName
    }

    # Preserve existing user data/ folder on upgrades
    $dataBackup = $null
    $existingData = Join-Path $InstallDir "data"
    if (Test-Path $existingData) {
        $dataBackup = Join-Path $TempDir "data-backup"
        Copy-Item -Path $existingData -Destination $dataBackup -Recurse -Force
    }

    if (Test-Path $InstallDir) {
        Remove-Item -Path $InstallDir -Recurse -Force
    }
    New-Item -ItemType Directory -Path (Split-Path $InstallDir -Parent) -Force | Out-Null
    Move-Item -Path $sourceDir -Destination $InstallDir

    if ($dataBackup -and (Test-Path $dataBackup)) {
        Copy-Item -Path $dataBackup -Destination (Join-Path $InstallDir "data") -Recurse -Force
    }

    Push-Location $InstallDir
    try {
        Write-Host "Installing dependencies..." -ForegroundColor Cyan
        & npm install --omit=dev --no-audit --no-fund
        if ($LASTEXITCODE -ne 0) { throw "npm install failed." }

        Write-Host "Building native B5Stream.exe..." -ForegroundColor Cyan
        & npm run build:win
        if ($LASTEXITCODE -ne 0) { throw "build:win failed." }
    } finally {
        Pop-Location
    }

    $exe = Join-Path $InstallDir "windows\bin\B5Stream.exe"
    Write-Host ""
    Write-Host "B5 Stream installed successfully!" -ForegroundColor Green
    Write-Host "Shortcut added to Desktop & Start Menu." -ForegroundColor DarkGray
    Write-Host "Launching B5 Stream..." -ForegroundColor Cyan
    if (Test-Path $exe) {
        Start-Process -FilePath $exe
    }
} finally {
    if (Test-Path $TempDir) {
        Remove-Item -Path $TempDir -Recurse -Force -ErrorAction SilentlyContinue
    }
}
