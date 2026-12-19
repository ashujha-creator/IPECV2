
@echo off
cd /d "D:\IPEC WEBSITE\IPECV2"

set NODE_ENV=production

if not exist logs mkdir logs

set "LOG_FILE=D:\IPEC WEBSITE\IPECV2\logs\production.log"

:restart
echo Starting IPEC Next.js production server... >> "%LOG_FILE%"

call npm run start -- --hostname 127.0.0.1 >> "%LOG_FILE%" 2>&1

echo Next.js stopped or crashed. >> "%LOG_FILE%"
echo Restarting in 5 seconds... >> "%LOG_FILE%"

timeout /t 5 /nobreak >nul
goto restart
