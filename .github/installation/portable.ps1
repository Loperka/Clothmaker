# Observe an ordinary Portable launch on its own disposable runner, with no switch or mock.
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or
    $env:RUNNER_OS -ne 'Windows' -or $env:GITHUB_REPOSITORY -ne 'Loperka/Clothmaker' -or
    $env:GITHUB_REF -ne 'refs/heads/qa/windows-install-1fe4eea') { throw 'Not the isolated QA run' }

$appProfile = Join-Path ([Environment]::GetFolderPath('ApplicationData')) 'Clothmaker'
$install = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Programs\Clothmaker'
. "$PSScriptRoot/state.ps1"

Assert-NoInstallation
if (Test-Path -LiteralPath $appProfile) { throw 'Unexpected profile before Portable launch' }
$portable = (Resolve-Path -LiteralPath 'studio/release/Clothmaker-Portable-1.0.0-beta.1.exe').Path
$hash = (Get-FileHash -LiteralPath $portable -Algorithm SHA256).Hash
$size = (Get-Item -LiteralPath $portable).Length
$signature = (Get-AuthenticodeSignature -LiteralPath $portable).Status
Write-Host "Portable $size bytes / SHA-256 $hash / Authenticode $signature"
Write-Host 'PASS separate fresh runner: no installed app, profile, product keys or associations'

$wrapper = Start-Process -FilePath $portable -WorkingDirectory (Split-Path $portable) -PassThru
$until = [DateTime]::UtcNow.AddSeconds(60)
do {
    Start-Sleep -Milliseconds 500
    $wrapper.Refresh()
    if ($wrapper.HasExited) { throw "Portable exited before startup: $($wrapper.ExitCode)" }
    $windows = @(Get-Process Clothmaker -ErrorAction SilentlyContinue | Where-Object {
        $_.MainWindowHandle -ne 0 -and $_.MainWindowTitle -like 'Clothmaker*' -and $_.Responding
    })
    if ($windows.Count -eq 1 -and (Test-Path -LiteralPath (Join-Path $appProfile 'studio-v2'))) { break }
    if ([DateTime]::UtcNow -gt $until) { throw 'No responsive Portable app with a new profile' }
} while ($true)

$window = $windows[0]
[void]$window.Handle
$processId = $window.Id
$owner = Get-CimInstance Win32_Process -Filter "ProcessId=$processId"
if (!$owner -or $owner.ParentProcessId -ne $wrapper.Id) { throw 'Window not owned by Portable child' }
$dir = Split-Path $window.Path
if (!$dir -or $dir -eq $install -or $dir -eq (Resolve-Path 'studio/release/win-unpacked').Path) {
    throw 'Unexpected Portable execution location'
}
foreach ($file in @('Clothmaker.exe', 'resources\app.asar')) {
    $active = (Get-FileHash -LiteralPath (Join-Path $dir $file) -Algorithm SHA256).Hash
    $built = (Get-FileHash -LiteralPath (Join-Path 'studio/release/win-unpacked' $file) -Algorithm SHA256).Hash
    if ($active -ne $built) { throw "Unexpected Portable $file" }
    Write-Host "PASS Portable extracted $file SHA-256 $active matches this build"
}
Start-Sleep -Seconds 3
$window.Refresh()
if ($window.HasExited -or !$window.Responding -or !$window.CloseMainWindow() -or
    !$window.WaitForExit(20000) -or $window.ExitCode -ne 0) { throw 'Portable window failed to close cleanly' }
if (!$wrapper.WaitForExit(20000) -or $wrapper.ExitCode -ne 0) { throw 'Portable launcher failed to exit cleanly' }
if ((Get-FileHash -LiteralPath $portable -Algorithm SHA256).Hash -ne $hash) { throw 'Portable file changed' }
Assert-NoInstallation
Write-Host 'PASS Portable responsive window, new local profile, app and wrapper exit 0, no installation registered'
