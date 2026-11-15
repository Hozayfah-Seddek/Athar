@echo off
setlocal enabledelayedexpansion

where mvn >nul 2>nul
if %errorlevel%==0 (
  mvn %*
  exit /b %errorlevel%
)

set "BASE_DIR=%~dp0"
set "PROPS_FILE=%BASE_DIR%.mvn\wrapper\maven-wrapper.properties"
for /f "tokens=1,* delims==" %%A in ('findstr /b "distributionUrl=" "%PROPS_FILE%"') do set "DIST_URL=%%B"
set "MAVEN_VER=apache-maven-3.9.9"
set "WRAPPER_ROOT=%USERPROFILE%\.m2\wrapper\dists\%MAVEN_VER%"
set "MVN_CMD=%WRAPPER_ROOT%\%MAVEN_VER%\bin\mvn.cmd"

if not exist "%MVN_CMD%" (
  if not exist "%WRAPPER_ROOT%" mkdir "%WRAPPER_ROOT%"
  set "TMP_ZIP=%WRAPPER_ROOT%\%MAVEN_VER%-bin.zip"
  echo [mvnw] Downloading %DIST_URL%...
  powershell -NoProfile -Command "Invoke-WebRequest -Uri '%DIST_URL%' -OutFile '%TMP_ZIP%'; Expand-Archive -Path '%TMP_ZIP%' -DestinationPath '%WRAPPER_ROOT%' -Force; Remove-Item '%TMP_ZIP%'"
  if errorlevel 1 exit /b 1
)

call "%MVN_CMD%" %*
exit /b %errorlevel%
