$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$RepoZip = "https://github.com/braindesmond5-boop/b5-stream/archive/refs/heads/main.zip"
$InstallDir = Join-Path $env:LOCALAPPDATA "B5Stream\app"
$TempDir = Join-Path $env:TEMP ("b5stream-install-" + [Guid]::NewGuid().ToString("N").Substring(0, 8))

Write-Host ""
Write-Host "  B5 Stream - Windows Installer" -ForegroundColor Cyan
Write-Host "  =============================" -ForegroundColor DarkGray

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

    # Stop any running B5Stream instance so files are unlocked during self-update
    $running = Get-Process -Name "B5Stream" -ErrorAction SilentlyContinue
    if ($running) {
        Write-Host "Stopping running B5 Stream..." -ForegroundColor Yellow
        $running | Stop-Process -Force -ErrorAction SilentlyContinue
        Start-Sleep -Milliseconds 900
    }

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

    $dataDir = Join-Path $InstallDir "data"
    if ($dataBackup -and (Test-Path $dataBackup)) {
        Copy-Item -Path $dataBackup -Destination $dataDir -Recurse -Force
    }
    New-Item -ItemType Directory -Path $dataDir -Force | Out-Null
    try {
        $gh = Invoke-RestMethod -Uri "https://api.github.com/repos/braindesmond5-boop/b5-stream/commits/main" -Headers @{ "User-Agent" = "B5-Stream" } -TimeoutSec 5
        if ($gh -and $gh.sha) {
            [System.IO.File]::WriteAllText((Join-Path $dataDir "installed-sha.txt"), $gh.sha.Trim())
        }
    } catch { }

    Push-Location $InstallDir
    try {
        $prevEap = $ErrorActionPreference
        $ErrorActionPreference = "Continue"
        Write-Host "Installing dependencies..." -ForegroundColor Cyan
        & npm.cmd install --omit=dev --no-audit --no-fund
        if ($LASTEXITCODE -ne 0) { throw "npm install failed." }

        Write-Host "Building native B5Stream.exe..." -ForegroundColor Cyan
        & npm.cmd run build:win
        if ($LASTEXITCODE -ne 0) { throw "build:win failed." }
        $ErrorActionPreference = $prevEap
    } finally {
        Pop-Location
    }

    $exe = Join-Path $InstallDir "windows\bin\B5Stream.exe"
    Write-Host ""
    Write-Host "B5 Stream installed successfully!" -ForegroundColor Green
    Write-Host "Shortcut added to Desktop and Start Menu." -ForegroundColor DarkGray
    Write-Host "Launching B5 Stream..." -ForegroundColor Cyan
    if (Test-Path $exe) {
        Start-Process -FilePath $exe
    }
} finally {
    if (Test-Path $TempDir) {
        Remove-Item -Path $TempDir -Recurse -Force -ErrorAction SilentlyContinue
    }
}
