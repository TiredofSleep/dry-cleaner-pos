@echo off
rem Keeps the print helper running. Put a shortcut to this file in the Startup folder (Win+R, shell:startup).
:again
node "%~dp0print-agent.js"
timeout /t 3 /nobreak >nul
goto again
