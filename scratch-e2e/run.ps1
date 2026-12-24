$ErrorActionPreference='Stop'
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;using System.Text;using System.Threading;using System.Diagnostics;using System.Drawing;using System.Runtime.InteropServices;using System.Collections.Generic;
public static class D{
 delegate bool EP(IntPtr h,IntPtr l);[StructLayout(LayoutKind.Sequential)]struct RC{public int l,t,r,b;}
 [DllImport("user32")]static extern bool EnumWindows(EP p,IntPtr l);[DllImport("user32")]static extern bool EnumChildWindows(IntPtr h,EP p,IntPtr l);
 [DllImport("user32")]static extern int GetWindowThreadProcessId(IntPtr h,out int pid);[DllImport("user32")]static extern int GetDlgCtrlID(IntPtr h);
 [DllImport("user32")]static extern bool IsWindowVisible(IntPtr h);[DllImport("user32")]static extern bool GetWindowRect(IntPtr h,out RC r);[DllImport("user32")]static extern bool PrintWindow(IntPtr h,IntPtr dc,int f);
 [DllImport("user32",CharSet=CharSet.Unicode)]static extern int GetClassName(IntPtr h,StringBuilder s,int n);
 [DllImport("user32",CharSet=CharSet.Unicode)]static extern IntPtr SendMessageTimeout(IntPtr h,int m,IntPtr w,string l,int f,int t,out IntPtr r);
 [DllImport("user32",CharSet=CharSet.Unicode)]static extern IntPtr SendMessageTimeout(IntPtr h,int m,IntPtr w,StringBuilder l,int f,int t,out IntPtr r);
 [DllImport("user32")]static extern bool PostMessage(IntPtr h,int m,IntPtr w,IntPtr l);
 static string Cls(IntPtr h){var s=new StringBuilder(99);GetClassName(h,s,99);return s.ToString();}
 static string Txt(IntPtr h){var s=new StringBuilder(999);IntPtr r;SendMessageTimeout(h,13,(IntPtr)999,s,2,2000,out r);return s.ToString();}
 static List<IntPtr> Kids(IntPtr h){var l=new List<IntPtr>();EnumChildWindows(h,(c,x)=>{if(IsWindowVisible(c))l.Add(c);return true;},IntPtr.Zero);return l;}
 public static string Shots;
 static void Shot(IntPtr h,string n){if(n=="")return;RC r;GetWindowRect(h,out r);if(r.r-r.l<20)return;using(var b=new Bitmap(r.r-r.l,r.b-r.t)){using(var g=Graphics.FromImage(b)){var dc=g.GetHdc();PrintWindow(h,dc,2);g.ReleaseHdc(dc);}b.Save(Shots+"\\"+n+".png");}}
 public static string Run(string exe,string args,string[] dirs,string shot,int timeout){
  var log=new StringBuilder();var p=Process.Start(new ProcessStartInfo(exe,args){UseShellExecute=false});var t0=DateTime.UtcNow;int di=0,boxes=0;bool prog=false,fin=false;
  while(!p.WaitForExit(250)){
   if((DateTime.UtcNow-t0).TotalMilliseconds>timeout){p.Kill();log.Append("[TIMEOUT]");break;}
   var tops=new List<IntPtr>();EnumWindows((h,l)=>{int q;GetWindowThreadProcessId(h,out q);if(q==p.Id&&IsWindowVisible(h)&&Cls(h)=="#32770")tops.Add(h);return true;},IntPtr.Zero);
   foreach(var t in tops){var k=Kids(t);var ed=k.Find(c=>GetDlgCtrlID(c)==1019);var run=k.Find(c=>GetDlgCtrlID(c)==1203);var next=k.Find(c=>GetDlgCtrlID(c)==1&&Cls(c)=="Button");
    bool nested=k.Exists(c=>Cls(c)=="#32770");
    if(!nested&&k.Exists(c=>Cls(c)=="Button")&&!k.Exists(c=>Cls(c)=="msctls_progress32")){
     log.Append("[box:"+string.Join(" ",k.FindAll(c=>Cls(c)=="Static").ConvertAll(Txt)).Replace("\r\n"," ").Trim()+"]");Shot(t,shot==""?"":shot+"-box");if(++boxes>3){p.Kill();break;}
     PostMessage(k.Find(c=>Cls(c)=="Button"),0xF5,IntPtr.Zero,IntPtr.Zero);Thread.Sleep(500);break;}
    if(tops.Count>1)continue;
    if(ed!=IntPtr.Zero){if(dirs==null||di>=dirs.Length){log.Append("[dir->cancel]");PostMessage(t,0x111,(IntPtr)2,IntPtr.Zero);Thread.Sleep(500);continue;}
     IntPtr r;log.Append("[dir shown="+Txt(ed)+"]");if(dirs[di]!="")SendMessageTimeout(ed,12,IntPtr.Zero,dirs[di],2,2000,out r);di++;Thread.Sleep(700);Shot(t,shot==""?"":shot+"-folder");PostMessage(next,0xF5,IntPtr.Zero,IntPtr.Zero);Thread.Sleep(700);
    }else if(run!=IntPtr.Zero){if(!fin){log.Append("[finish]");fin=true;Shot(t,shot==""?"":shot+"-finish");PostMessage(next,0xF5,IntPtr.Zero,IntPtr.Zero);}}
    else{if(!prog)log.Append("[progress]");prog=true;Shot(t,shot==""?"":shot+"-progress");}}}
  p.WaitForExit();return "exit="+p.ExitCode+" "+(int)(DateTime.UtcNow-t0).TotalSeconds+"s "+log;}
}
'@
$here=$PSScriptRoot;$repo=Split-Path $here;$shots="$here\shots";mkdir $shots -Force|Out-Null;[D]::Shots=$shots;$script:bad=0
$inst='HKCU:\Software\'+(Get-ChildItem HKCU:\Software|?{$false})
function Key{Get-ChildItem HKCU:\Software -EA 0|?{$_.GetValue('ShortcutName') -eq 'Orca'}|select -First 1}
function Reg{$k=Key;if($k){$k.GetValue('InstallLocation')}}
function Dv{$k=Key;if($k){(Get-ItemProperty "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\$($k.PSChildName)" -EA 0).DisplayVersion}}
function Running($d){for($i=0;$i -lt 60;$i++){$p=Get-Process Orca -EA 0|?{$_.Path -eq "$d\Orca.exe"};if($p){return $true};Start-Sleep -Milliseconds 500};$false}
function StopOrca{Start-Sleep 2;Get-Process Orca,orca-terminal-daemon -EA 0|Stop-Process -Force -EA 0;Start-Sleep 1}
function Link{(New-Object -ComObject WScript.Shell).CreateShortcut("$([Environment]::GetFolderPath('Desktop'))\Orca.lnk").TargetPath}
function Check($n,$ok,$info){if(!$ok){$script:bad++};'{0} {1} :: {2}' -f $(if($ok){'PASS'}else{'FAIL'}),$n,$info}
function UPath{(Get-Item HKCU:\Environment).GetValue('Path','','DoNotExpandEnvironmentNames')}
$old="$here\orca-windows-setup.exe"
$o=[D]::Run($old,'',$null,'before',180000);$def=Reg;Check 'published v1.4.321 one-click install' ((Dv) -eq '1.4.321') "$o $def";StopOrca
# Package the real app payload with this branch's installer config.
$app="$env:RUNNER_TEMP\app";robocopy $def $app /E /NFL /NDL /NJH /NJS /XF 'Uninstall Orca.exe' uninstallerIcon.ico|Out-Null
Set-Location $repo;cmd /c "node node_modules\electron-builder\cli.js --win nsis --x64 --prepackaged `"$app`" --config config\electron-builder.config.cjs -c.extraMetadata.version=1.4.322 -c.compression=store -c.directories.output=`"$here\out`" --publish never > build.log 2>&1";if($LASTEXITCODE){Get-Content build.log -Tail 40}
$new=(Get-ChildItem "$here\out\*setup*.exe"|select -First 1).FullName;"built $new"
if(!$new){exit 1}
$o=[D]::Run($new,"--updated --force-run /D=$def",$null,'update',180000);Check 'visible update from published one-click: no questions, relaunches' ((Dv) -eq '1.4.322' -and (Reg) -eq $def -and $o -like 'exit=0*' -and $o -notmatch 'dir|finish|box' -and (Running $def)) $o
Set-ItemProperty HKCU:\Environment Path "%USERPROFILE%\zz;$def\resources\bin;C:\tail" -Type ExpandString
# Orca is still running from the old folder here.
$p1='D:\Apps';mkdir $p1 -Force|Out-Null;Set-Content "$p1\keep.txt" mine;$n="$p1\Orca"
$o=[D]::Run($new,'',@($p1),'move',180000);Check 'move to D:\Apps (has files) while Orca runs' ((Reg) -eq $n -and (Test-Path "$n\Orca.exe") -and -not (Test-Path "$def\Orca.exe") -and (Test-Path "$p1\keep.txt") -and (Running $n)) "$o reg=$(Reg)"
Check 'desktop shortcut follows' ((Link) -eq "$n\Orca.exe") (Link)
Check 'orca PATH entry follows' ((UPath) -ceq "%USERPROFILE%\zz;$n\resources\bin;C:\tail") (UPath)
$v=(cmd /c "`"$n\resources\bin\orca.exe`" --version 2>&1");Check 'orca CLI runs from the new folder' ("$v" -match '1\.4\.') "$v"
StopOrca
$o=[D]::Run($new,'--updated /S --force-run',$null,'',180000);Check 'silent update stays in D:\Apps\Orca, relaunches' ((Reg) -eq $n -and $o -like 'exit=0*' -and (Running $n) -and (Test-Path "$p1\keep.txt")) $o;StopOrca
mkdir C:\Locked -Force|Out-Null;icacls C:\Locked /deny '*S-1-1-0:(OI)(CI)(W)'|Out-Null
$o=[D]::Run($new,'',@('C:\Locked'),'locked',180000);Check 'read-only folder refused, install untouched' ($o -like '*cannot write*' -and (Reg) -eq $n -and (Test-Path "$n\Orca.exe")) $o
$o=[D]::Run($new,'/allusers',@(''),'allusers',180000);Check '/allusers ignored: still per-user, same folder' ((Reg) -eq $n -and $o -like '*dir shown=D:\Apps\Orca*' -and -not (Get-ChildItem HKLM:\Software -EA 0|?{$_.GetValue('ShortcutName') -eq 'Orca'})) $o;StopOrca
Start-Process "$n\Uninstall Orca.exe" '/currentuser /S' -Wait;for($i=0;$i -lt 120 -and ((Reg) -or (Test-Path $n));$i++){Start-Sleep -Milliseconds 500}
Check 'uninstall removes Orca, keeps user files' (-not (Reg) -and -not (Test-Path $n) -and (Test-Path "$p1\keep.txt") -and (UPath) -ceq '%USERPROFILE%\zz;C:\tail') (UPath)
$o=[D]::Run($new,'/S /D=D:\My Tools\Orca',$null,'',180000);Check 'silent /D= with spaces, fresh machine' ((Reg) -eq 'D:\My Tools\Orca' -and (Test-Path 'D:\My Tools\Orca\Orca.exe')) $o
"failures: $script:bad";exit $script:bad
