@echo off
rem Starts Blink Safari. The key is read from the SMARTSPECTRA_API_KEY environment variable.
cd /d "%~dp0"
if not exist node_modules call npm install --ignore-scripts
call npm start
if errorlevel 1 pause
