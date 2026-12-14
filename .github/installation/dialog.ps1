# Windows PowerShell (UI Automation). Only the installed test process may own this dialog.
param([int]$AppPid,[string]$Destination)
$ErrorActionPreference = 'Stop'
if ($env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:GITHUB_REF -ne 'refs/heads/qa/windows-install-1fe4eea' -or
    $env:GITHUB_REPOSITORY -ne 'Loperka/Clothmaker' -or $env:RUNNER_OS -ne 'Windows' -or
    (Get-Process -Id $AppPid).Path -ne (Join-Path $env:LOCALAPPDATA 'Programs\Clothmaker\Clothmaker.exe') -or
    [IO.Path]::GetDirectoryName([IO.Path]::GetFullPath($Destination)) -ne (Join-Path $env:RUNNER_TEMP 'Clothmaker-test-files') -or
    [IO.Path]::GetExtension($Destination) -ne '.CltMProj' -or (Test-Path -LiteralPath $Destination)) { throw 'Not an isolated new fixture' }

Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
$element = [System.Windows.Automation.AutomationElement]
$children = [System.Windows.Automation.TreeScope]::Children
$nested = [System.Windows.Automation.TreeScope]::Descendants
$owner = [System.Windows.Automation.PropertyCondition]::new($element::ProcessIdProperty,$AppPid)
function ById([string]$id) {
    return [System.Windows.Automation.PropertyCondition]::new($element::AutomationIdProperty,$id)
}
$timer = [Diagnostics.Stopwatch]::StartNew()
while ($timer.Elapsed.TotalSeconds -lt 30) {
    $dialogs = $element::RootElement.FindAll($children,$owner)
    foreach ($window in $dialogs) {
        if ($window.Current.ClassName -ne '#32770') { continue }
        $input = $window.FindFirst($nested,(ById '1001'))
        $confirm = $window.FindFirst($nested,(ById '1'))
        if (!$input -or !$confirm -or !$input.Current.IsEnabled -or !$confirm.Current.IsEnabled) { continue }
        if ($input.Current.ControlType -ne [System.Windows.Automation.ControlType]::Edit -or
            $confirm.Current.ControlType -ne [System.Windows.Automation.ControlType]::Button) { throw 'Unexpected dialog controls' }
        $text = $input.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern)
        $text.SetValue($Destination)
        if ($text.Current.Value -ne $Destination) { throw 'Unexpected Save As file name' }
        $confirm.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
        Write-Host 'PASS native Save As confirmed by Windows UI Automation (no dialog replacement)'
        exit 0
    }
    Start-Sleep -Milliseconds 250
}
throw 'Native Save As controls unavailable on this Windows desktop'
