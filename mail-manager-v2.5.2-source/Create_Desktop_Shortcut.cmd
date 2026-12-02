@echo off
cd /d "%~dp0"
powershell -NoProfile -Command "$w=New-Object -ComObject WScript.Shell; $s=$w.CreateShortcut([IO.Path]::Combine([Environment]::GetFolderPath('Desktop'),'Tirur Mail Manager.lnk')); $s.TargetPath=[IO.Path]::Combine((Get-Location).Path,'Start_Mail_Manager.cmd'); $s.WorkingDirectory=(Get-Location).Path; $s.Save()"
echo Shortcut created. Keep this extracted folder in its current location.
pause
