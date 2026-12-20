# DARKO Windows bootstrapper.
# Run: powershell -ExecutionPolicy Bypass -File .\install.ps1
$ErrorActionPreference = "Stop"
if ($env:OS -ne "Windows_NT") { throw "Windows 10/11 is required." }

# Download the tested companion from the latest audited immutable PR commit.
$repo = "https://raw.githubusercontent.com/jitu2323/darko/a1226d62279074195a055956ddfeb1cef2f24e48/companion/darko_companion.py"
$installDir = Join-Path $env:LOCALAPPDATA "Programs\DARKO"
$script = Join-Path $installDir "darko_companion.py"
New-Item -ItemType Directory -Force -Path $installDir | Out-Null

function Find-Python {
    $candidates = @()
    foreach ($name in @("py.exe", "python.exe")) {
        $cmd = Get-Command $name -ErrorAction SilentlyContinue
        if ($cmd) { $candidates += $cmd.Source }
    }
    $candidates += @(
        (Join-Path $env:LOCALAPPDATA "Programs\Python\Python312\python.exe"),
        (Join-Path $env:LOCALAPPDATA "Programs\Python\Python311\python.exe"),
        (Join-Path $env:LOCALAPPDATA "Programs\Python\Python310\python.exe"),
        (Join-Path $env:ProgramFiles "Python312\python.exe"),
        (Join-Path $env:ProgramFiles "Python311\python.exe")
    )
    foreach ($candidate in ($candidates | Select-Object -Unique)) {
        if ($candidate -and (Test-Path $candidate)) {
            try {
                $version = & $candidate --version 2>&1
                if ($LASTEXITCODE -eq 0 -and "$version" -match "Python 3\.(9|[1-9][0-9])") { return $candidate }
            } catch {}
        }
    }
    return $null
}

$python = Find-Python
if (-not $python) {
    $winget = Get-Command winget.exe -ErrorAction SilentlyContinue
    if (-not $winget) {
        throw "Python 3.10+ is required. Install it from https://www.python.org/downloads/ and rerun this installer."
    }
    Write-Host "Installing Python 3.12..."
    & $winget.Source install --id Python.Python.3.12 --exact --scope user --silent --accept-package-agreements --accept-source-agreements
    if ($LASTEXITCODE -ne 0) { throw "Python installation failed. Install Python 3.10+ manually and rerun." }
    $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
    $python = Find-Python
}
if (-not $python) { throw "Python was installed but could not be located. Restart PowerShell and rerun." }

Write-Host "Downloading DARKO companion..."
Invoke-WebRequest -Uri $repo -OutFile $script
if (-not (Test-Path $script) -or (Get-Item $script).Length -lt 1000) { throw "Companion download failed or returned an invalid file." }

$server = Read-Host "DARKO server URL (for example, https://your-darko-domain)"
if ([string]::IsNullOrWhiteSpace($server)) { throw "A DARKO server URL is required." }
$code = Read-Host "One-time pairing code from DARKO > Devices"
if ([string]::IsNullOrWhiteSpace($code)) { throw "A pairing code is required." }
Write-Host "If this Preview is protected by Vercel, paste the bypass secret from its access link."
$secureBypass = Read-Host "Vercel Preview bypass secret (leave blank if not required)" -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureBypass)
try {
    $env:DARKO_VERCEL_BYPASS = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
    $name = if ($env:COMPUTERNAME) { $env:COMPUTERNAME } else { "Windows PC" }
    Write-Host "Pairing this PC with DARKO..."
    & $python $script register --server $server --code $code --name $name
    if ($LASTEXITCODE -ne 0) { throw "Pairing failed. Check the server URL, bypass secret and pairing code; generate a new code before retrying." }
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
    Remove-Item Env:DARKO_VERCEL_BYPASS -ErrorAction SilentlyContinue
}

$root = Read-Host "Optional: folder DARKO may access (press Enter to skip)"
if (-not [string]::IsNullOrWhiteSpace($root)) {
    if (-not (Test-Path $root -PathType Container)) { throw "That folder does not exist. Rerun and choose a valid folder." }
    & $python $script allow-root (Resolve-Path $root).Path
    if ($LASTEXITCODE -ne 0) { throw "Could not add the allowed folder." }
}

$startup = Read-Host "Start DARKO companion automatically when you sign in? (Y/N)"
if ($startup -match "^(y|yes)$") {
    $startupDir = [Environment]::GetFolderPath("Startup")
    $shortcutPath = Join-Path $startupDir "DARKO Companion.lnk"
    $shell = New-Object -ComObject WScript.Shell
    $shortcut = $shell.CreateShortcut($shortcutPath)
    $shortcut.TargetPath = $python
    $shortcut.Arguments = '"' + $script + '" run --interval 30'
    $shortcut.WorkingDirectory = $installDir
    $shortcut.Description = "DARKO local companion"
    $shortcut.Save()
    Write-Host "Startup shortcut created."
}

Write-Host ""
Write-Host "DARKO companion setup finished."
Write-Host "The companion can access only the folder you allowed."
Write-Host "To start it now, run: $python $script run"
Write-Host "To disconnect, revoke this PC in DARKO > Devices, then remove $installDir."
