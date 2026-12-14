# Windows PowerShell (standard Win32 dialog controls). Only the installed test process may own this dialog.
param([int]$AppPid,[string]$Destination)
$ErrorActionPreference = 'Stop'
if ($env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:GITHUB_REF -ne 'refs/heads/qa/windows-install-1fe4eea' -or
    $env:GITHUB_REPOSITORY -ne 'Loperka/Clothmaker' -or $env:RUNNER_OS -ne 'Windows' -or
    (Get-Process -Id $AppPid).Path -ne (Join-Path $env:LOCALAPPDATA 'Programs\Clothmaker\Clothmaker.exe') -or
    [IO.Path]::GetDirectoryName([IO.Path]::GetFullPath($Destination)) -ne (Join-Path $env:RUNNER_TEMP 'Clothmaker-test-files') -or
    [IO.Path]::GetExtension($Destination) -ne '.CltMProj' -or (Test-Path -LiteralPath $Destination)) { throw 'Not an isolated new fixture' }

Write-Host 'Native dialog helper started (installed app PID verified)'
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
    [DllImport("user32.dll")] private static extern int GetWindowThreadProcessId(IntPtr w,out int pid);
    [DllImport("user32.dll")] private static extern bool IsWindowEnabled(IntPtr w);
    [DllImport("user32.dll",CharSet=CharSet.Unicode,EntryPoint="SendMessageTimeoutW",ExactSpelling=true)]
    private static extern IntPtr SetName(IntPtr edit,uint msg,IntPtr size,string text,uint flags,uint timeout,out IntPtr result);
    [DllImport("user32.dll",CharSet=CharSet.Unicode,EntryPoint="SendMessageTimeoutW",ExactSpelling=true)]
    private static extern IntPtr ReadName(IntPtr edit,uint msg,IntPtr size,StringBuilder text,uint flags,uint timeout,out IntPtr result);
    [DllImport("user32.dll",EntryPoint="PostMessageW",ExactSpelling=true)]
    private static extern bool Click(IntPtr button,uint msg,IntPtr wp,IntPtr lp);
    public static void Choose(int pid,IntPtr[] controls,string file) {
        int owner;
        foreach(var c in controls) {
            if(GetWindowThreadProcessId(c,out owner)==0 || owner!=pid || !IsWindowVisible(c) || !IsWindowEnabled(c))
                throw new InvalidOperationException("The test Save As dialog changed");
        }
        // ValuePattern is unavailable for this native file-name edit on the hosted VM.
        IntPtr result;
        if(SetName(controls[1],0x000C,IntPtr.Zero,file,2,3000,out result)==IntPtr.Zero || result==IntPtr.Zero)
            throw new InvalidOperationException("Windows did not accept the test file name");
        var value=new StringBuilder(1024);
        if(ReadName(controls[1],0x000D,(IntPtr)value.Capacity,value,2,3000,out result)==IntPtr.Zero || value.ToString()!=file)
            throw new InvalidOperationException("The test file name did not match");
        if(!Click(controls[2],0x00F5,IntPtr.Zero,IntPtr.Zero)) // BM_CLICK on the dialog's Save button
            throw new InvalidOperationException("Windows did not accept the Save click");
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
    Start-Sleep -Milliseconds 500
    [SaveAsControls]::Choose($AppPid,$controls,$Destination)
    Write-Host 'Native Save As: confirmed the exact new fixture path and clicked Save via Win32 (no dialog replacement)'
    exit 0
}
throw "Native dialog controls unavailable: dialog=$($controls[0]) edit=$($controls[1]) button=$($controls[2])"
