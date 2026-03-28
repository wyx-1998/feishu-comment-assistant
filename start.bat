@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

REM AI 写作助手 - 一键启动脚本（Windows 版本）
REM 包含环境依赖检测和自动安装

echo.
echo ==============================================
echo    AI 写作助手 - 一键启动脚本
echo ==============================================
echo.

REM 1. 检测 Node.js
echo [信息] 检测 Node.js...
where node >nul 2>&1
if %errorlevel% neq 0 (
    echo [错误] Node.js 未安装
    echo [信息] 请访问 https://nodejs.org/ 下载安装 Node.js
    pause
    exit /b 1
)

for /f "tokens=*" %%i in ('node -v') do set NODE_VERSION=%%i
echo [成功] Node.js 已安装: %NODE_VERSION%

REM 2. 检测 npm
echo [信息] 检测 npm...
where npm >nul 2>&1
if %errorlevel% neq 0 (
    echo [错误] npm 未安装
    pause
    exit /b 1
)

for /f "tokens=*" %%i in ('npm -v') do set NPM_VERSION=%%i
echo [成功] npm 已安装: %NPM_VERSION%

REM 3. 检测 lark-cli
echo [信息] 检测 lark-cli...
where lark-cli >nul 2>&1
if %errorlevel% neq 0 (
    echo [警告] lark-cli 未安装
    echo [信息] 正在安装 lark-cli...

    call npm install -g @larksuiteoapi/cli
    if %errorlevel% neq 0 (
        echo [错误] lark-cli 安装失败
        echo [信息] 请手动安装: npm install -g @larksuiteoapi/cli
        pause
        exit /b 1
    )

    echo [成功] lark-cli 安装成功
) else (
    for /f "tokens=*" %%i in ('lark-cli --version 2^>^&1') do set LARK_VERSION=%%i
    echo [成功] lark-cli 已安装: !LARK_VERSION!
)

REM 4. 检测 lark-cli 登录状态
echo [信息] 检测 lark-cli 登录状态...
lark-cli auth status 2>&1 | findstr /C:"No user logged in" >nul
if %errorlevel% equ 0 (
    echo [警告] lark-cli 未登录
    echo [信息] 请在浏览器中完成登录授权
    echo [信息] 正在打开登录页面...

    REM 启动登录流程（后台运行）
    start /B lark-cli auth login --recommend

    echo [信息] 登录进程已启动
    echo [信息] 完成授权后，按任意键继续...
    pause >nul

    REM 再次检查登录状态
    lark-cli auth status 2>&1 | findstr /C:"No user logged in" >nul
    if %errorlevel% equ 0 (
        echo [警告] 仍未登录，但服务器将继续启动
        echo [信息] 你可以稍后在设置页面完成登录
    ) else (
        echo [成功] lark-cli 登录成功
    )
) else (
    echo [成功] lark-cli 已登录
)

REM 5. 进入服务器目录
cd /d "%~dp0server"
echo [信息] 当前目录: %CD%

REM 6. 检测并安装 npm 依赖
echo [信息] 检测 npm 依赖...
if not exist "node_modules" (
    echo [警告] node_modules 不存在
    echo [信息] 正在安装依赖...

    call npm install
    if %errorlevel% neq 0 (
        echo [错误] 依赖安装失败
        pause
        exit /b 1
    )

    echo [成功] 依赖安装成功
) else (
    echo [成功] 依赖已安装
)

REM 7. 启动服务器
echo.
echo [信息] 正在启动服务器...
echo.

node server.js

REM 如果服务器退出，暂停以便查看错误信息
if %errorlevel% neq 0 (
    echo.
    echo [错误] 服务器启动失败
    pause
)
