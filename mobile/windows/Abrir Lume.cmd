@echo off
cd /d "%~dp0"
if exist "runtime\bin\node.exe" (
 "runtime\bin\node.exe" servidor.cjs
) else (
 node servidor.cjs
)
if errorlevel 1 pause
