@echo off
chcp 65001 >nul
cd /d "%~dp0"
where npm >nul 2>nul
if errorlevel 1 (
  echo Il faut d'abord installer Node.js ^(version LTS^) : https://nodejs.org/fr/download
  start "" "https://nodejs.org/fr/download"
  pause
  exit /b 1
)
if not exist node_modules (
  echo Premiere ouverture : installation ^(une minute environ^)...
  call npm install --legacy-peer-deps
  if errorlevel 1 ( echo L'installation a echoue. & pause & exit /b 1 )
)
echo ElasticMotion Studio demarre sur http://localhost:3000
echo Laisse cette fenetre ouverte pendant que tu travailles.
start "" cmd /c "timeout /t 5 >nul & start http://localhost:3000"
call npm run dev
pause
