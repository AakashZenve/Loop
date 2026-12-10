@echo off
echo ========================================================
echo  Starting Loopiaz Spring Boot Backend (Java 21)
echo ========================================================
cd backend
mvn spring-boot:run
if %ERRORLEVEL% NEQ 0 (
    echo.
    echo If Maven is not installed in your PATH, you can run LoopiazApplication.java 
    echo directly from IntelliJ IDEA, Eclipse, or VS Code.
)
pause
