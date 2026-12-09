@echo off
cd /d "D:\IPEC WEBSITE\IPECV2"

set NODE_ENV=production

:restart
echo Starting IPEC Next.js production server...

call npm run start -- --hostname 127.0.0.1

echo Next.js stopped or crashed.
echo Restarting in 5 seconds...

timeout /t 5 /nobreak >nul
goto restart
