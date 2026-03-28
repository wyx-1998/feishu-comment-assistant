# AI 写作助手 - 服务器文档

> 浏览器插件的后端服务器

## 🎯 功能

这是一个轻量级的 Express 服务器，专门为浏览器插件提供后端支持。

**核心功能**：
1. AI 分析文档内容
2. 提交反馈到飞书文档
3. 检查飞书登录状态

## 📦 安装

### 方式 1：使用启动脚本（推荐）

```bash
cd server
chmod +x start.sh
./start.sh
```

### 方式 2：手动安装

```bash
# 1. 进入目录
cd server

# 2. 安装依赖
npm install

# 3. 安装 lark-cli（如果还没安装）
npm install -g @larksuite/cli

# 4. 配置飞书
lark-cli config init
lark-cli auth login --recommend

# 5. 启动服务器
npm start
```

## 🚀 使用

### 启动服务器

```bash
npm start
```

服务器启动后会显示：
```
🚀 AI 写作助手服务器已启动
📍 访问地址: http://localhost:8000
📊 健康检查: http://localhost:8000/api/health
```

### 停止服务器

按 `Ctrl+C`

## 📡 API 接口

### 1. 健康检查

```bash
GET /api/health
```

**响应**：
```json
{
  "status": "ok",
  "timestamp": "2026-03-28T10:00:00.000Z",
  "message": "AI 写作助手服务器运行正常"
}
```

### 2. AI 分析

```bash
POST /api/analyze
Content-Type: application/json

{
  "content": "文档内容...",
  "title": "文档标题",
  "studentName": "张三",
  "studentClass": "一班"
}
```

**响应**：
```json
{
  "success": true,
  "questions": [
    {
      "id": 1,
      "paragraph": 2,
      "type": "论证不足",
      "content": "这里的论证不够充分..."
    }
  ],
  "metadata": {
    "studentName": "张三",
    "studentClass": "一班",
    "analyzedAt": "2026-03-28T10:00:00.000Z"
  }
}
```

### 3. 提交反馈到飞书

```bash
POST /api/feishu/submit-feedback
Content-Type: application/json

{
  "docId": "doxcnXXXXXXXXXXX",
  "questions": [
    {
      "id": 1,
      "paragraph": 2,
      "type": "论证不足",
      "content": "这里的论证不够充分..."
    }
  ],
  "studentName": "张三",
  "studentClass": "一班"
}
```

**响应**：
```json
{
  "success": true,
  "message": "已提交 3/3 条质疑",
  "results": [
    {
      "questionId": 1,
      "success": true
    }
  ]
}
```

### 4. 检查飞书登录状态

```bash
GET /api/feishu/auth-status
```

**响应**：
```json
{
  "success": true,
  "loggedIn": true,
  "data": { ... }
}
```

## 🔧 配置

### 修改端口

编辑 `server.js`：
```javascript
const PORT = process.env.PORT || 8001; // 改为其他端口
```

或者使用环境变量：
```bash
PORT=8001 npm start
```

### 集成真实的豆包 API

编辑 `server.js` 中的 `/api/analyze` 接口：

```javascript
// 替换 generateMockQuestions(content)
// 改为调用真实的豆包 API

const response = await fetch('豆包API地址', {
    method: 'POST',
    headers: {
        'Authorization': 'Bearer YOUR_API_KEY',
        'Content-Type': 'application/json'
    },
    body: JSON.stringify({
        prompt: `请分析以下文章，提出质疑：\n\n${content}`,
        model: 'doubao-pro'
    })
});

const result = await response.json();
// 解析结果并返回
```

## 🐛 故障排除

### 问题 1：端口被占用

```
Error: listen EADDRINUSE: address already in use :::8000
```

**解决方案**：
1. 修改端口（见上面的配置部分）
2. 或者关闭占用端口的程序：
   ```bash
   lsof -ti:8000 | xargs kill
   ```

### 问题 2：lark-cli 命令找不到

```
lark-cli: command not found
```

**解决方案**：
```bash
npm install -g @larksuite/cli
```

### 问题 3：飞书 API 调用失败

```
lark-cli 执行失败: ...
```

**解决方案**：
1. 检查登录状态：`lark-cli auth status`
2. 重新登录：`lark-cli auth login --recommend`
3. 检查权限：`lark-cli auth scopes`

### 问题 4：CORS 错误

如果浏览器插件调用 API 时出现 CORS 错误，检查：
1. 服务器是否启用了 CORS（已启用）
2. 插件的 `manifest.json` 是否包含 `http://localhost:8000/*`

## 📊 日志

服务器会在终端输出详细的日志：

```
[2026-03-28T10:00:00.000Z] POST /api/analyze
开始 AI 分析...
文档标题: 学生作业
学生姓名: 张三
内容长度: 1234
AI 分析完成，生成 3 条质疑
```

## 🔒 安全注意事项

1. **仅本地使用**：服务器默认只监听 localhost，不对外开放
2. **不要暴露到公网**：这是一个开发服务器，不适合生产环境
3. **保护 API Key**：如果集成真实的豆包 API，不要将 API Key 提交到代码仓库

## 📝 开发

### 开发模式（自动重启）

```bash
npm run dev
```

使用 nodemon 自动监听文件变化并重启服务器。

### 添加新的 API 接口

在 `server.js` 中添加：

```javascript
app.post('/api/your-endpoint', async (req, res) => {
    try {
        // 你的逻辑
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});
```

## 📚 相关文档

- [浏览器插件文档](../README.md)
- [快速启动指南](../快速启动指南.md)
- [larksuite/cli 文档](https://github.com/larksuite/cli)

---

**创建时间**：2026-03-28
**版本**：v1.0.0
**状态**：✅ 可用
