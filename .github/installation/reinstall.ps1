# Disposable runner only. Never remove registry entries or modify a prior installation.
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or
    $env:RUNNER_OS -ne 'Windows' -or $env:GITHUB_REPOSITORY -ne 'Loperka/Clothmaker' -or
    $env:GITHUB_REF -ne 'refs/heads/qa/windows-install-1fe4eea') { throw 'Not the isolated QA run' }

$appProfile = Join-Path ([Environment]::GetFolderPath('ApplicationData')) 'Clothmaker'
. "$PSScriptRoot/state.ps1"
$setupFile = (Resolve-Path -LiteralPath 'studio/release/Clothmaker-Setup-1.0.0-beta.1.exe').Path
$sha = (Get-FileHash -LiteralPath $setupFile -Algorithm SHA256).Hash
$length = (Get-Item -LiteralPath $setupFile).Length
$signature = (Get-AuthenticodeSignature -LiteralPath $setupFile).Status
function Check-SameSetup([string]$stage) {
    $observed = (Get-FileHash -LiteralPath $setupFile -Algorithm SHA256).Hash
    $size = (Get-Item -LiteralPath $setupFile).Length
    $status = (Get-AuthenticodeSignature -LiteralPath $setupFile).Status
    Write-Host "$stage / Setup $size bytes / SHA-256 $observed / Authenticode $status"
    if ($observed -ne $sha -or $size -ne $length -or $status -ne $signature) { throw 'Setup changed' }
}

$kept = $appProfile + '-QA-first-launch'
Assert-NoInstallation
if ((Test-Path -LiteralPath $appProfile) -or (Test-Path -LiteralPath $kept) -or
    $appProfile -ne (Join-Path $env:APPDATA 'Clothmaker')) { throw 'Profile baseline not empty' }
Check-SameSetup 'Before 1/2 (fresh VM)'
& "$PSScriptRoot/setup.ps1" -StartupOnly

# The existing uninstaller retains data by design. Only park the synthetic first
# launch profile if the first test succeeded and the installer registered nothing else.
Start-Sleep -Seconds 3
Assert-NoInstallation -AfterUninstall
Check-SameSetup 'After 1/2'
if (!(Test-Path -LiteralPath (Join-Path $appProfile 'studio-v2') -PathType Container) -or
    ((Get-Item -LiteralPath $appProfile).Attributes -band [IO.FileAttributes]::ReparsePoint) -or
    (Test-Path -LiteralPath $kept)) { throw 'Unexpected first-launch profile state; stop before run two' }
[IO.Directory]::Move($appProfile, $kept)
if ((Test-Path -LiteralPath $appProfile) -or !(Test-Path -LiteralPath $kept -PathType Container)) {
    throw 'Profile isolation not confirmed'
}

Assert-NoInstallation -AfterUninstall
Check-SameSetup 'Before 2/2 (same VM, installation absent, profile absent)'
& "$PSScriptRoot/setup.ps1" -Reinstall
Start-Sleep -Seconds 3
Assert-NoInstallation -AfterUninstall
Check-SameSetup 'After 2/2'
Write-Host 'PASS both installs used the same file on one VM; clean application and profile checks before each'
