@REM ----------------------------------------------------------------------------
@REM Maven Start Up Batch script
@REM ----------------------------------------------------------------------------

@IF "%DEBUG%" == "" @ECHO OFF
@SETLOCAL

set ERROR_CODE=0

@REM Set local scope for the variables with windows NT shell
if "%OS%"=="Windows_NT" @setlocal

@REM ==== START VALIDATION ====
if not "%JAVA_HOME%" == "" goto OkJHome

for %%i in (java.exe) do set "JAVACMD=%%~$PATH:i"
goto checkJCmd

:OkJHome
set "JAVACMD=%JAVA_HOME%\bin\java.exe"

:checkJCmd
if exist "%JAVACMD%" goto run
echo Error: JAVA_HOME is not set and no 'java' command could be found in your PATH. >&2
goto error

:run
set MAVEN_JAVA_EXE="%JAVACMD%"

@REM Execute mvn
mvn %*
if %ERRORLEVEL% NEQ 0 (
    echo Note: If 'mvn' is not installed, install Maven or run with your IDE (IntelliJ IDEA / Eclipse / VS Code).
)
goto end

:error
set ERROR_CODE=1

:end
@endlocal & set ERROR_CODE=%ERROR_CODE%
cmd /C exit /B %ERROR_CODE%
