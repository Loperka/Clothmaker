# Strict before the first launch. On this same VM, the stock NSIS
# APP_UNASSOCIATE macro restores empty strings under the extension keys.
# Accept only that exact inert shape; never change any registry values.
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or
    $env:RUNNER_OS -ne 'Windows' -or $env:GITHUB_REPOSITORY -ne 'Loperka/Clothmaker' -or
    $env:GITHUB_REF -ne 'refs/heads/qa/windows-install-1fe4eea') { throw 'Not the isolated QA run' }

function Assert-NoInstallation([switch]$AfterUninstall) {
    if ($AfterUninstall) {
        $observed = Get-InstallFolderState
        if ($observed -eq 'empty directory') {
            # Validate independently, including hidden entries; do not remove the folder.
            $expected = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Programs\Clothmaker'
            $info = Get-Item -LiteralPath $expected -Force -ErrorAction Stop
            if ($info -isnot [IO.DirectoryInfo] -or $info.FullName -ne $expected -or
                ($info.Attributes -band [IO.FileAttributes]::ReparsePoint) -or
                [IO.Directory]::GetFileSystemEntries($expected).Length -ne 0) {
                throw 'Independent empty directory check failed'
            }
            Write-Host 'Residue retained: Programs\Clothmaker is an ordinary empty directory, independently confirmed (zero entries)'
        } elseif ($observed -ne 'absent') {
            throw 'Unexpected installation folder state; stop'
        }
    } elseif ((Get-InstallFolderState -PresenceOnly) -ne 'absent') {
        throw 'Installation directory present on fresh VM'
    }
    $id = 'e0cde14d-5069-5577-9ac6-2e049260284b'
    $classesRoot = 'HKCU:\Software\Classes'
    foreach ($target in @(
        "HKCU:\Software\$id", "HKLM:\Software\$id",
        "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\$id",
        "HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\$id"
    )) {
        if (Test-Path -LiteralPath $target) { throw "Unexpected installation residue: $target" }
    }
    if (Get-Process Clothmaker -ErrorAction SilentlyContinue) { throw 'App already running' }

    $types = @{
        '.CltMProj' = 'Clothmaker Outfit Project'
        '.CltMLib' = 'Clothmaker Asset Library'
        '.CltMBase' = 'Clothmaker Base'
    }
    foreach ($ext in $types.Keys) {
        $type = $types[$ext]
        if ((Test-Path -LiteralPath "HKLM:\Software\Classes\$type") -or
            (Test-Path -LiteralPath "HKLM:\Software\Classes\$ext") -or
            (Test-Path -LiteralPath "HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\$ext\UserChoice")) {
            throw "Unexpected machine class or user association for $ext"
        }
        if (Test-Path -LiteralPath "$classesRoot\$type") { throw "Unexpected active class $type" }
        $keyPath = "$classesRoot\$ext"
        if (!(Test-Path -LiteralPath $keyPath)) { continue }
        if (!$AfterUninstall) { throw "Not a fresh baseline: $ext present" }
        $key = Get-Item -LiteralPath $keyPath
        try {
            $names = $key.GetValueNames()
            $backup = $type + '_backup'
            if ($key.SubKeyCount -ne 0 -or $names.Count -ne 2 -or
                $names -cnotcontains '' -or $names -cnotcontains $backup) {
                throw "Unexpected residual values or subkeys for $ext"
            }
            foreach ($valueName in $names) {
                if ($key.GetValueKind($valueName) -ne [Microsoft.Win32.RegistryValueKind]::String -or
                    ![string]::Equals($key.GetValue($valueName), '', [StringComparison]::Ordinal)) { throw "Non-empty or non-string value under $ext" }
            }
            Write-Host "Residue retained: $ext only empty REG_SZ (default), $backup; no subkeys, class or association"
        } finally { $key.Close() }
    }
}

# Disposable runner only. Never enumerate a pre-existing directory or a profile.
function Get-InstallFolderState([switch]$PresenceOnly) {
    $localRoot = [Environment]::GetFolderPath('LocalApplicationData')
    if (!$localRoot -or $localRoot -ne $env:LOCALAPPDATA) { throw 'Unexpected local app data root' }
    $programs = Join-Path $localRoot 'Programs'
    $expected = Join-Path $programs 'Clothmaker'
    foreach ($path in @($localRoot, $programs, $expected)) {
        try {
            $dir = Get-Item -LiteralPath $path -Force -ErrorAction Stop
        } catch [System.Management.Automation.ItemNotFoundException] {
            if ($path -eq $localRoot) { throw 'Local app data root is missing' }
            return 'absent'
        }
        if ($dir -isnot [IO.DirectoryInfo] -or $dir.FullName -ne $path -or
            ($dir.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            throw 'Unexpected path or link; directory inspection stopped'
        }
    }
    if ($PresenceOnly) { return 'present' }
    $allowed = @(
        'Clothmaker.exe', 'Uninstall Clothmaker.exe', 'THIRD-PARTY-NOTICES.txt',
        'resources', 'locales', 'chrome_100_percent.pak', 'chrome_200_percent.pak',
        'd3dcompiler_47.dll', 'dxcompiler.dll', 'dxil.dll', 'ffmpeg.dll', 'icudtl.dat',
        'libEGL.dll', 'libGLESv2.dll', 'LICENSE.electron.txt', 'LICENSES.chromium.html',
        'resources.pak', 'snapshot_blob.bin', 'v8_context_snapshot.bin',
        'vk_swiftshader.dll', 'vk_swiftshader_icd.json', 'vulkan-1.dll'
    )
    $rows = @()
    $suffix = ''
    try {
        foreach ($entry in $dir.EnumerateFileSystemInfos()) {
            if ($rows.Count -ge 12) { $suffix = '; more omitted'; break }
            if ($entry.Attributes -band [IO.FileAttributes]::ReparsePoint) {
                throw 'Link in application directory'
            }
            if ($allowed -notcontains $entry.Name) { $rows += '[other]' }
            elseif ($entry -is [IO.FileInfo]) { $rows += "$($entry.Name) $($entry.Length) bytes" }
            else { $rows += "$($entry.Name)/" }
        }
    } catch [IO.DirectoryNotFoundException], [IO.FileNotFoundException] {
        return 'changed while sampling'
    } catch { throw 'Cannot inspect application directory safely; stop' }
    if ($rows.Count -eq 0) { return 'empty directory' }
    return 'present: ' + ($rows -join '; ') + $suffix
}

function Watch-UninstallDirectory {
    $timer = [Diagnostics.Stopwatch]::StartNew()
    foreach ($seconds in @(0, 3, 10, 30, 60)) {
        $delay = 1000 * $seconds - $timer.ElapsedMilliseconds
        if ($delay -gt 0) { Start-Sleep -Milliseconds ([int]$delay) }
        $state = Get-InstallFolderState
        if ($state.Contains('[other]') -or $state.Contains('more omitted')) { throw 'Unrecognized application residue; stop' }
        Write-Host "Cleanup +$($timer.ElapsedMilliseconds)ms Programs\Clothmaker: $state"
    }
    if ($state -notin @('absent', 'empty directory')) { throw 'Application files remain at 60 seconds; stop' }
    Assert-NoInstallation -AfterUninstall
}
