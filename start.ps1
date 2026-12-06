param(
    [switch]$SetupOnly
)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$backend = Join-Path $root 'backend'
$venv = Join-Path $backend '.venv'
$venvPython = Join-Path $venv 'Scripts\python.exe'
$requirements = Join-Path $backend 'requirements.txt'
$requirementsStamp = Join-Path $venv '.requirements-hash'
$nodeModules = Join-Path $root 'node_modules'
$npmStamp = Join-Path $nodeModules '.package-lock-hash'
$packageLock = Join-Path $root 'package-lock.json'
$apiProcess = $null

$pythonCommand = Get-Command python.exe -ErrorAction Stop
$npmCommand = Get-Command npm.cmd -ErrorAction Stop
$npmPath = $npmCommand.Source

if (-not (Test-Path -LiteralPath $venvPython)) {
    & $pythonCommand.Source -m venv $venv
    if ($LASTEXITCODE -ne 0) {
        throw 'Could not create the backend virtual environment.'
    }
}

$requirementsHash = (Get-FileHash -LiteralPath $requirements -Algorithm SHA256).Hash
$installedRequirementsHash = ''
if (Test-Path -LiteralPath $requirementsStamp) {
    $installedRequirementsHash = (Get-Content -LiteralPath $requirementsStamp -Raw).Trim()
}
$missingModules = & $venvPython -c "import importlib.util; modules = ('fastapi', 'uvicorn', 'matplotlib', 'numpy', 'pydantic', 'dotenv', 'httpx'); print(','.join(name for name in modules if importlib.util.find_spec(name) is None))"
$dependenciesMissing = $LASTEXITCODE -ne 0 -or -not [string]::IsNullOrWhiteSpace(($missingModules -join ''))
if ($installedRequirementsHash -ne $requirementsHash -or $dependenciesMissing) {
    & $venvPython -m pip install -r $requirements
    if ($LASTEXITCODE -ne 0) {
        throw 'Could not install backend requirements.'
    }
    Set-Content -LiteralPath $requirementsStamp -Value $requirementsHash -NoNewline
}

$packageLockHash = (Get-FileHash -LiteralPath $packageLock -Algorithm SHA256).Hash
$installedPackageHash = ''
if (Test-Path -LiteralPath $npmStamp) {
    $installedPackageHash = (Get-Content -LiteralPath $npmStamp -Raw).Trim()
}
if (
    $installedPackageHash -ne $packageLockHash -or
    -not (Test-Path -LiteralPath (Join-Path $nodeModules '.bin\vite.cmd'))
) {
    & $npmPath ci
    if ($LASTEXITCODE -ne 0) {
        throw 'Could not install frontend dependencies with npm ci.'
    }
    Set-Content -LiteralPath $npmStamp -Value $packageLockHash -NoNewline
}

$backendEnv = Join-Path $backend '.env'
if (-not (Test-Path -LiteralPath $backendEnv)) {
    Copy-Item -LiteralPath (Join-Path $backend '.env.example') -Destination $backendEnv
}

if ($SetupOnly) {
    Write-Host 'Backend and frontend dependencies are ready.'
    return
}

$env:VTF_CORS_ORIGINS = 'http://localhost:5173'
$env:VTF_DEBUG = 'false'
$env:VITE_API_URL = 'http://127.0.0.1:8000'
$env:VITE_USE_MOCK = 'false'

$apiStdout = Join-Path $env:TEMP "visual-task-factory-api-$PID.out.log"
$apiStderr = Join-Path $env:TEMP "visual-task-factory-api-$PID.err.log"

try {
    $apiProcess = Start-Process `
        -FilePath $venvPython `
        -ArgumentList @('-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8000') `
        -WorkingDirectory $backend `
        -WindowStyle Hidden `
        -RedirectStandardOutput $apiStdout `
        -RedirectStandardError $apiStderr `
        -PassThru

    $ready = $false
    $webClient = New-Object System.Net.WebClient
    for ($attempt = 0; $attempt -lt 45; $attempt++) {
        if ($apiProcess.HasExited) {
            break
        }
        try {
            $health = $webClient.DownloadString('http://127.0.0.1:8000/health')
            if ($health -match '"status"\s*:\s*"healthy"') {
                $ready = $true
                break
            }
        }
        catch [System.Net.WebException] {
            Start-Sleep -Seconds 1
        }
    }
    $webClient.Dispose()

    if (-not $ready) {
        if (Test-Path -LiteralPath $apiStderr) {
            Get-Content -LiteralPath $apiStderr -Tail 30
        }
        throw "Backend did not become healthy. Logs: $apiStdout and $apiStderr"
    }

    Write-Host 'Backend is healthy at http://127.0.0.1:8000.'
    Write-Host 'Starting frontend at http://localhost:5173. Press Ctrl+C to stop both.'
    Write-Host "Backend logs: $apiStdout and $apiStderr"
    & $npmPath run dev -- --host 127.0.0.1 --port 5173 --strictPort
    if ($LASTEXITCODE -ne 0) {
        throw 'Frontend server stopped with an error.'
    }
}
finally {
    if ($apiProcess -and -not $apiProcess.HasExited) {
        Stop-Process -Id $apiProcess.Id -Force
    }
}
