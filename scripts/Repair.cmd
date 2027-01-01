@echo off
setlocal
set "PSModulePath="
set "language="
if /i "%~1"=="en" set "language=-Language en"
if /i "%~1"=="zh-CN" set "language=-Language zh-CN"
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -STA -File "%~dp0Repair-Legacy.ps1" %language%
if errorlevel 1 pause
