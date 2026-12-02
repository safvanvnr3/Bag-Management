@echo off
cd /d "%~dp0"
if not exist "runtime\pythonw.exe" (
 echo Please extract the whole ZIP folder first. Do not run from inside the ZIP.
 pause
 exit /b 1
)
start "Mail Manager" "%~dp0runtime\pythonw.exe" "%~dp0server.py"
