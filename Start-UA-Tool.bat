@echo off
setlocal
cd /d "%~dp0"
title UA Tool V1.3 - Local Demo
if not exist "dist\index.html" (
    echo Missing dist\index.html. Extract the complete ZIP first.
    pause
    exit /b 1
)
py -3 -c "import sys; assert sys.version_info >= (3, 8)" >nul 2>&1
if not errorlevel 1 (
    py -3 "%~dp0start_ua_tool.py"
    goto done
)
python -c "import sys; assert sys.version_info >= (3, 8)" >nul 2>&1
if not errorlevel 1 (
    python "%~dp0start_ua_tool.py"
    goto done
)
for /d %%D in ("%LocalAppData%\Programs\Python\Python*") do (
    if exist "%%~fD\python.exe" (
        "%%~fD\python.exe" -c "import sys; assert sys.version_info >= (3, 8)" >nul 2>&1
        if not errorlevel 1 (
            "%%~fD\python.exe" "%~dp0start_ua_tool.py"
            goto done
        )
    )
)
echo Python 3 was not found. Install once, then reopen this file:
echo winget install -e --id Python.Python.3.13
echo Or visit https://www.python.org/downloads/windows/
pause
exit /b 1
:done
if errorlevel 1 pause
endlocal
