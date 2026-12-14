# Windows PowerShell (UI Automation). Only the installed test process may own this dialog.
param([int]$AppPid,[string]$Destination)
$ErrorActionPreference = 'Stop'
if ($env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:GITHUB_REF -ne 'refs/heads/qa/windows-install-1fe4eea' -or
    $env:GITHUB_REPOSITORY -ne 'Loperka/Clothmaker' -or $env:RUNNER_OS -ne 'Windows' -or
    (Get-Process -Id $AppPid).Path -ne (Join-Path $env:LOCALAPPDATA 'Programs\Clothmaker\Clothmaker.exe') -or
    [IO.Path]::GetDirectoryName([IO.Path]::GetFullPath($Destination)) -ne (Join-Path $env:RUNNER_TEMP 'Clothmaker-test-files') -or
    [IO.Path]::GetExtension($Destination) -ne '.CltMProj' -or (Test-Path -LiteralPath $Destination)) { throw 'Not an isolated new fixture' }

Write-Host 'Native dialog helper started (installed app PID verified)'
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
# Query only windows of the installed process, never the whole desktop tree.
# The shell file list may block accessibility traversal on a hosted runner.
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Diagnostics;
using System.Text;
public static class SaveAsControls {
    private delegate bool Visitor(IntPtr w,IntPtr data);
    [DllImport("user32.dll")] private static extern bool EnumThreadWindows(int tid,Visitor cb,IntPtr arg);
    [DllImport("user32.dll")] private static extern bool EnumChildWindows(IntPtr parent,Visitor cb,IntPtr arg);
    [DllImport("user32.dll")] private static extern int GetDlgCtrlID(IntPtr w);
    [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr w);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] private static extern int GetClassName(IntPtr w,StringBuilder name,int limit);
    private static string ClassName(IntPtr w) {
        var name=new StringBuilder(160);
        GetClassName(w,name,name.Capacity);
        return name.ToString();
    }
    public static IntPtr[] Find(int pid) {
        var result=new IntPtr[3];
        using (var app=Process.GetProcessById(pid)) {
            foreach(ProcessThread t in app.Threads) {
                EnumThreadWindows(t.Id,delegate(IntPtr dlg,IntPtr unused) {
                    if(ClassName(dlg)!="#32770" || !IsWindowVisible(dlg)) return true;
                    result[0]=dlg;
                    EnumChildWindows(dlg,delegate(IntPtr child,IntPtr empty) {
                        if(!IsWindowVisible(child)) return true;
                        var id=GetDlgCtrlID(child);
                        if(id==1001 && ClassName(child)=="Edit") result[1]=child;
                        if(id==1 && ClassName(child)=="Button") result[2]=child;
                        return true;
                    },IntPtr.Zero);
                    return result[1]==IntPtr.Zero || result[2]==IntPtr.Zero;
                },IntPtr.Zero);
                if(result[1]!=IntPtr.Zero && result[2]!=IntPtr.Zero) break;
            }
        }
        return result;
    }
}
'@
Write-Host 'Waiting for installed app Save As via scoped Win32 control IDs'
$timer = [Diagnostics.Stopwatch]::StartNew()
while ($timer.Elapsed.TotalSeconds -lt 30) {
    $controls = [SaveAsControls]::Find($AppPid)
    if ($controls[1] -eq [IntPtr]::Zero -or $controls[2] -eq [IntPtr]::Zero) {
        Start-Sleep -Milliseconds 250
        continue
    }
    Write-Host 'Matched file name and save controls'
    $inputField = [System.Windows.Automation.AutomationElement]::FromHandle($controls[1])
    $confirm = [System.Windows.Automation.AutomationElement]::FromHandle($controls[2])
    if ($inputField.Current.ProcessId -ne $AppPid -or $confirm.Current.ProcessId -ne $AppPid) { throw 'Wrong control owner' }
    $text = $inputField.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern)
    Write-Host 'Setting the new test file name'
    $text.SetValue($Destination)
    if ($text.Current.Value -ne $Destination) { throw 'Unexpected Save As file name' }
    Write-Host 'Invoking native Save'
    $confirm.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
    Write-Host 'PASS native Save As confirmed by Windows UI Automation (no dialog replacement)'
    exit 0
}
throw "Native dialog controls unavailable: dialog=$($controls[0]) edit=$($controls[1]) button=$($controls[2])"
