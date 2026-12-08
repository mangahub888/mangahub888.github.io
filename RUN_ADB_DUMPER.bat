@echo off
chcp 65001 >nul
set PYTHONUTF8=1
set PYTHONIOENCODING=utf-8
cd /d "%~dp0"
echo ========================================================
echo Tencent Comic ADB Offline Dumper
echo ========================================================
echo.
echo Checking ADB connection...
if "%ADB_PATH%"=="" (
    if exist "C:\LDPlayer\LDPlayer9\adb.exe" (
        set "ADB_PATH=C:\LDPlayer\LDPlayer9\adb.exe"
    ) else (
        set "ADB_PATH=adb"
    )
)
"%ADB_PATH%" devices
echo.
set "COMIC_ID="
set "CHAPTER_ID="
set /p COMIC_ID="Enter Comic ID (e.g. 656779): "
if "%COMIC_ID%"=="" (
    echo [ERROR] Comic ID is required.
    pause
    exit /b 1
)
set /p CHAPTER_ID="Enter Chapter ID (or leave blank for all): "
echo.
if "%CHAPTER_ID%"=="" (
    python tools/adb_offline_dumper.py --comic-id "%COMIC_ID%" --all-downloaded
) else (
    python tools/adb_offline_dumper.py --comic-id "%COMIC_ID%" --chapter-id "%CHAPTER_ID%"
)
echo.
pause
