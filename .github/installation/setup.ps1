param([switch]$StartupOnly, [switch]$Reinstall)
# Disposable hosted runner only. Nothing here is an installer for a user's PC.
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or
    $env:RUNNER_OS -ne 'Windows' -or $env:GITHUB_REPOSITORY -ne 'Loperka/Clothmaker' -or
    $env:GITHUB_REF -ne 'refs/heads/qa/windows-install-1fe4eea') { throw 'Not the isolated QA run' }

$version = '1.0.0-beta.1'
$package = Get-Content -Raw studio/package.json | ConvertFrom-Json
if ($package.version -ne $version -or $package.productName -ne 'Clothmaker') { throw 'Wrong product' }
$installer = (Resolve-Path "studio/release/Clothmaker-Setup-$version.exe").Path
$folder = Join-Path $env:LOCALAPPDATA 'Programs\Clothmaker'
$exe = Join-Path $folder 'Clothmaker.exe'
$uninstall = Join-Path $folder 'Uninstall Clothmaker.exe'
$appProfile = Join-Path $env:APPDATA 'Clothmaker'
$guid = 'e0cde14d-5069-5577-9ac6-2e049260284b' # electron-builder UUIDv5(com.clothmaker.studio)
$reg = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\$guid"
$installKey = "HKCU:\Software\$guid"
$classes = 'HKCU:\Software\Classes'
$projectType = 'Clothmaker Outfit Project'
$drive = [IO.DriveInfo]::new([IO.Path]::GetPathRoot($env:RUNNER_TEMP))
if ($drive.DriveType -ne 'Fixed' -or $drive.DriveFormat -ne 'NTFS') { throw 'Expected temporary local NTFS' }
. "$PSScriptRoot/state.ps1"
Assert-NoInstallation -AfterUninstall:$Reinstall
foreach ($path in @($appProfile,$reg,$installKey,"HKLM:\Software\$guid","$classes\$projectType")) {
    if (Test-Path -LiteralPath $path) { throw "Non-empty baseline: $path" }
}
if (Get-Process Clothmaker -ErrorAction SilentlyContinue) { throw 'App already running' }
if ($Reinstall) {
    $folderState = Get-InstallFolderState
    if ($folderState -notin @('absent', 'empty directory')) { throw 'Application directory changed' }
    Write-Host "PASS same Windows VM after normal uninstall (not a fresh OS), clean app state, no active associations or profile; Programs\Clothmaker: $folderState"
} else {
    Write-Host 'PASS clean Windows baseline, no prior app, install key, file association or profile; temp NTFS'
}
function Identity([string]$path) {
    $file = Get-Item -LiteralPath $path
    $sig = Get-AuthenticodeSignature -LiteralPath $path
    $sha = (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash
    Write-Host "$($file.Name) / $($file.Length) bytes / SHA-256 $sha / Authenticode $($sig.Status) / ProductVersion $($file.VersionInfo.ProductVersion)"
}
Identity $installer
if ($Reinstall) { Assert-NoInstallation -AfterUninstall }
$complete = $false
try {
    $setup = Start-Process -FilePath $installer -ArgumentList '/S','/currentuser' -PassThru -Wait
    Write-Host "NSIS /S /currentuser exit $($setup.ExitCode); default folder $folder"
    $location = (Get-ItemProperty -LiteralPath $installKey -ErrorAction SilentlyContinue).InstallLocation
    $registered = (Get-ItemProperty -LiteralPath $reg -ErrorAction SilentlyContinue).DisplayName
    Write-Host "Registered user location: [$location] display: [$registered]"
    Write-Host "Default EXE: $(Test-Path -LiteralPath $exe) / Uninstaller: $(Test-Path -LiteralPath $uninstall) / Machine key: $(Test-Path -LiteralPath ('HKLM:\Software\' + $guid))"
    if (Test-Path -LiteralPath $folder) {
        Get-ChildItem -LiteralPath $folder -Filter '*.exe' | ForEach-Object { Write-Host "Installed executable: $($_.Name)" }
    }
    if ($setup.ExitCode -ne 0) { throw "Setup exit $($setup.ExitCode)" }
    if ($location -and $location -ne $folder) {
        # The Windows user-programs known folder can be redirected. Only the test user's location is valid.
        $path = [IO.Path]::GetFullPath($location)
        $valid = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Programs\Clothmaker'
        if ($path -ne $valid) { throw "Unrecognised per-user location: $path" }
        $folder = $path
        $exe = Join-Path $folder 'Clothmaker.exe'
        $uninstall = Join-Path $folder 'Uninstall Clothmaker.exe'
    }
    $entry = Get-ItemProperty -LiteralPath $reg
    if ($entry.DisplayVersion -ne $version -or $entry.DisplayName -ne "Clothmaker $version" -or
        (Get-ItemProperty -LiteralPath $installKey).InstallLocation -ne $folder -or
        !(Test-Path -LiteralPath $uninstall) -or (Test-Path -LiteralPath $appProfile)) { throw 'Installation identity or empty-profile check failed' }
    Identity $exe
    foreach ($file in @('Clothmaker.exe','resources\app.asar')) {
        $installed = (Get-FileHash -LiteralPath (Join-Path $folder $file)).Hash
        if ($installed -ne (Get-FileHash -LiteralPath (Join-Path 'studio/release/win-unpacked' $file)).Hash) { throw "Wrong installed $file" }
        Write-Host "PASS installed $file SHA-256 $installed matches this build"
    }
    $open = (Get-Item -LiteralPath "$classes\$projectType\shell\open\command").GetValue('')
    if ((Get-Item -LiteralPath "$classes\.CltMProj").GetValue('') -ne $projectType -or
        !$open.Contains($exe,[StringComparison]::OrdinalIgnoreCase) -or !$open.Contains('%1')) { throw 'Project open command missing' }
    Write-Host "PASS per-user NSIS Setup exit 0, $($entry.DisplayName), project association points to installed EXE"
    # First launch has no switches, harness, profile override or driver.
    $first = Start-Process -FilePath $exe -WorkingDirectory $folder -PassThru
    try {
        $until = [DateTime]::UtcNow.AddSeconds(40)
        do {
            Start-Sleep -Milliseconds 500
            $first.Refresh()
            if ($first.HasExited) { throw "First start exited $($first.ExitCode)" }
            if ($first.MainWindowHandle -ne 0 -and $first.MainWindowTitle -like 'Clothmaker*' -and
                $first.Responding -and (Test-Path -LiteralPath (Join-Path $appProfile 'studio-v2'))) { break }
            if ([DateTime]::UtcNow -gt $until) { throw 'No responsive first window with a clean profile' }
        } while ($true)
        Start-Sleep -Seconds 3
        $first.Refresh()
        if ($first.HasExited -or !$first.Responding -or !$first.CloseMainWindow() -or
            !$first.WaitForExit(20000) -or $first.ExitCode -ne 0) { throw 'First close did not exit cleanly' }
        Write-Host 'PASS first uninstrumented launch from installed EXE: responsive window, created default profile, clean close 0'
    } finally {
        if (!$first.HasExited) { $first.Kill($true) }
    }
    if (!$StartupOnly) {
        # Automation files are never part of the build. They run from a separate checkout.
        node ./qa/.github/installation/installed.mjs
        if ($LASTEXITCODE) { throw 'Installed app test failed' }
    }
    $complete = $true
} catch {
    Write-Host "Install test failed at line $($_.InvocationInfo.ScriptLineNumber): $($_.Exception.Message)"
    throw
} finally {
    # Never run a command from a registry string. Only the known test installation is eligible.
    if (Test-Path -LiteralPath $uninstall) {
        $remove = Start-Process -FilePath $uninstall -ArgumentList '/currentuser','/S' -PassThru -Wait
        Write-Host "Uninstall /currentuser exit $($remove.ExitCode)"
        if ($remove.ExitCode -ne 0) { throw "Uninstall exit $($remove.ExitCode)" }
        Watch-UninstallDirectory
        foreach ($path in @($exe,$uninstall,(Join-Path $folder 'resources\app.asar'),$reg,$installKey,"$classes\$projectType")) {
            if (Test-Path -LiteralPath $path) { throw "Uninstall left $path" }
        }
        if (Get-Process Clothmaker -ErrorAction SilentlyContinue) { throw 'App still running' }
        $keptProfile = Test-Path -LiteralPath (Join-Path $appProfile 'studio-v2')
        Write-Host "PASS uninstaller exit 0, EXE, ASAR, product keys and open command gone; profile retained: $keptProfile"
    } else {
        if ($complete) { throw 'Uninstaller disappeared after launch' }
        Write-Host 'No uninstaller found at the expected clean install path; preserve the initial failure'
    }
}
