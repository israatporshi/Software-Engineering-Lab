@echo off
cd /d "%~dp0"
if not exist "node_modules\.bin\vite.cmd" (
  call npm.cmd ci
  if errorlevel 1 goto failed
)
if not exist "backend\src\generated\prisma\client.ts" (
  call npm.cmd --prefix backend ci
  if errorlevel 1 goto failed
)
set "OPEN_DEMO=1"
call npm.cmd run demo
if not errorlevel 1 exit /b 0
:failed
echo Demo stopped. Check the error above.
pause
exit /b 1
