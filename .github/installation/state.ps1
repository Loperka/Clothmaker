# Strict before the first launch. On this same VM, the stock NSIS
# APP_UNASSOCIATE macro restores empty strings under the extension keys.
# Accept only that exact inert shape; never change any registry values.
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or
    $env:RUNNER_OS -ne 'Windows' -or $env:GITHUB_REPOSITORY -ne 'Loperka/Clothmaker' -or
    $env:GITHUB_REF -ne 'refs/heads/qa/windows-install-1fe4eea') { throw 'Not the isolated QA run' }

function Assert-NoInstallation([switch]$AfterUninstall) {
    $location = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Programs\Clothmaker'
    $id = 'e0cde14d-5069-5577-9ac6-2e049260284b'
    $classesRoot = 'HKCU:\Software\Classes'
    foreach ($target in @(
        $location, "HKCU:\Software\$id", "HKLM:\Software\$id",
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
