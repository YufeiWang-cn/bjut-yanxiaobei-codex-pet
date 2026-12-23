Option Explicit
Dim shell, fso, source, tempScript, installRoot, command, i, value, processEnv
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
source = fso.BuildPath(fso.GetParentFolderName(WScript.ScriptFullName), "Updater.ps1")
installRoot = fso.GetParentFolderName(source)
If Not fso.FileExists(source) Then source = fso.BuildPath(fso.BuildPath(installRoot, "windows-companion"), "Updater.ps1")
If Not fso.FileExists(fso.BuildPath(installRoot, "VERSION.txt")) Then installRoot = fso.GetParentFolderName(installRoot)
tempScript = fso.BuildPath(fso.GetSpecialFolder(2), "YanXiaoBei-Updater-" & Replace(Replace(CStr(Timer), ".", ""), ",", "") & ".ps1")
fso.CopyFile source, tempScript, True
shell.CurrentDirectory = fso.GetSpecialFolder(2)
Rem Windows PowerShell must rebuild its own module path, not inherit PS7 modules.
Set processEnv = shell.Environment("PROCESS")
processEnv.Remove "PSModulePath"
command = """" & shell.ExpandEnvironmentStrings("%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe") & _
  """ -NoProfile -ExecutionPolicy Bypass -STA -File """ & tempScript & """ -InstallRoot """ & installRoot & """"
For i = 0 To WScript.Arguments.Count - 1
  value = Replace(WScript.Arguments(i), """", "")
  command = command & " """ & value & """"
Next
shell.Run command, 0, False
