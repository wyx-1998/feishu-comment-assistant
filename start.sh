#!/bin/bash

# AI 写作助手 - 一键启动脚本
# 包含环境依赖检测和自动安装

set -e  # 遇到错误立即退出

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# 打印带颜色的消息
print_info() {
    echo -e "${BLUE}[信息]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[成功]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[警告]${NC} $1"
}

print_error() {
    echo -e "${RED}[错误]${NC} $1"
}

# 打印标题
echo ""
echo "=============================================="
echo "   AI 写作助手 - 一键启动脚本"
echo "=============================================="
echo ""

# 1. 检测 Node.js
print_info "检测 Node.js..."
if command -v node &> /dev/null; then
    NODE_VERSION=$(node -v)
    print_success "Node.js 已安装: $NODE_VERSION"
else
    print_error "Node.js 未安装"
    print_info "请访问 https://nodejs.org/ 下载安装 Node.js"
    exit 1
fi

# 2. 检测 npm
print_info "检测 npm..."
if command -v npm &> /dev/null; then
    NPM_VERSION=$(npm -v)
    print_success "npm 已安装: $NPM_VERSION"
else
    print_error "npm 未安装"
    exit 1
fi

# 3. 检测 lark-cli
print_info "检测 lark-cli..."
if command -v lark-cli &> /dev/null; then
    LARK_VERSION=$(lark-cli --version 2>&1 | head -1)
    print_success "lark-cli 已安装: $LARK_VERSION"
else
    print_warning "lark-cli 未安装"
    print_info "正在安装 lark-cli..."

    if npm install -g @larksuiteoapi/cli; then
        print_success "lark-cli 安装成功"
    else
        print_error "lark-cli 安装失败"
        print_info "请手动安装: npm install -g @larksuiteoapi/cli"
        exit 1
    fi
fi

# 4. 检测 lark-cli 登录状态
print_info "检测 lark-cli 登录状态..."
LARK_STATUS=$(lark-cli auth status 2>&1)
if echo "$LARK_STATUS" | grep -q "No user logged in"; then
    print_warning "lark-cli 未登录"
    print_info "请在浏览器中完成登录授权"
    print_info "正在打开登录页面..."

    # 启动登录流程（后台运行）
    lark-cli auth login --recommend &
    LOGIN_PID=$!

    print_info "登录进程已启动 (PID: $LOGIN_PID)"
    print_info "完成授权后，脚本将继续..."

    # 等待用户登录（最多等待 60 秒）
    for i in {1..60}; do
        sleep 1
        LARK_STATUS=$(lark-cli auth status 2>&1)
        if ! echo "$LARK_STATUS" | grep -q "No user logged in"; then
            print_success "lark-cli 登录成功"
            break
        fi

        if [ $i -eq 60 ]; then
            print_warning "登录超时，但服务器仍会启动"
            print_info "你可以稍后在设置页面完成登录"
        fi
    done
else
    print_success "lark-cli 已登录"
fi

# 5. 进入服务器目录
cd "$(dirname "$0")/server"
print_info "当前目录: $(pwd)"

# 6. 检测并安装 npm 依赖
print_info "检测 npm 依赖..."
if [ ! -d "node_modules" ]; then
    print_warning "node_modules 不存在"
    print_info "正在安装依赖..."

    if npm install; then
        print_success "依赖安装成功"
    else
        print_error "依赖安装失败"
        exit 1
    fi
else
    print_success "依赖已安装"
fi

# 7. 启动服务器
echo ""
print_info "正在启动服务器..."
echo ""

# 启动服务器
node server.js
