#!/bin/bash

# AI 写作助手 - 浏览器插件服务器启动脚本

set -e

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

print_info() {
    echo -e "${BLUE}ℹ️  $1${NC}"
}

print_success() {
    echo -e "${GREEN}✅ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

print_error() {
    echo -e "${RED}❌ $1${NC}"
}

print_header() {
    echo ""
    echo "=========================================="
    echo "$1"
    echo "=========================================="
    echo ""
}

# 检查命令是否存在
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# 主流程
main() {
    print_header "🚀 AI 写作助手 - 服务器启动"

    # 检查 Node.js
    print_info "检查 Node.js 环境..."
    if ! command_exists node; then
        print_error "未安装 Node.js"
        exit 1
    fi
    print_success "Node.js: $(node -v)"

    # 检查 npm
    print_info "检查 npm 环境..."
    if ! command_exists npm; then
        print_error "未安装 npm"
        exit 1
    fi
    print_success "npm: $(npm -v)"

    # 安装依赖
    print_info "检查项目依赖..."
    if [ ! -d "node_modules" ]; then
        print_info "安装依赖..."
        npm install
        print_success "依赖安装完成"
    else
        print_success "依赖已存在"
    fi

    # 检查 lark-cli
    print_info "检查 lark-cli..."
    if ! command_exists lark-cli; then
        print_warning "未安装 lark-cli"
        echo ""
        echo "请安装 lark-cli："
        echo "  npm install -g @larksuite/cli"
        echo ""
        read -p "是否现在安装？(y/n) " -n 1 -r
        echo ""
        if [[ $REPLY =~ ^[Yy]$ ]]; then
            npm install -g @larksuite/cli
            print_success "lark-cli 安装完成"
        else
            print_warning "跳过 lark-cli 安装"
        fi
    else
        print_success "lark-cli 已安装"
    fi

    # 检查飞书登录状态
    if command_exists lark-cli; then
        print_info "检查飞书登录状态..."
        if lark-cli auth status >/dev/null 2>&1; then
            print_success "已登录飞书"
        else
            print_warning "未登录飞书"
            echo ""
            echo "请先登录飞书："
            echo "  lark-cli config init"
            echo "  lark-cli auth login --recommend"
            echo ""
        fi
    fi

    # 启动服务器
    print_header "🎉 准备就绪！"
    echo ""
    echo "即将启动服务器..."
    echo ""
    echo "📍 访问地址: http://localhost:8000"
    echo "📊 健康检查: http://localhost:8000/api/health"
    echo ""
    echo "按 Ctrl+C 停止服务器"
    echo ""

    sleep 2

    # 启动
    npm start
}

# 错误处理
trap 'print_error "启动失败！"; exit 1' ERR

# 运行
main
