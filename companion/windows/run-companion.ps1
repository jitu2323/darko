$ErrorActionPreference = "Stop"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$PythonLauncher = Get-Command py -ErrorAction SilentlyContinue

if ($PythonLauncher) {
    & py -3 "$ScriptDir\darko_companion.py"
} else {
    $PythonCommand = Get-Command python -ErrorAction SilentlyContinue
    if (-not $PythonCommand) {
        Write-Error "Python 3 is required. Install Python 3 from python.org, then reopen PowerShell."
        exit 1
    }
    & python "$ScriptDir\darko_companion.py"
}
