const express = require('express');
const cors = require('cors');
const { exec } = require('child_process');
const util = require('util');

const execPromise = util.promisify(exec);
const app = express();

// 中间件
app.use(cors()); // 允许跨域请求
app.use(express.json());

// 日志中间件
app.use((req, res, next) => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
    next();
});

// ==================== 辅助函数 ====================

// 执行 lark-cli 命令
async function runLarkCli(command) {
    try {
        console.log('执行命令:', command);
        const { stdout, stderr } = await execPromise(command);

        if (stderr && !stderr.includes('Warning')) {
            console.error('stderr:', stderr);
        }

        // 尝试解析 JSON 输出
        try {
            return JSON.parse(stdout);
        } catch (e) {
            // 如果不是 JSON，返回原始输出
            return { output: stdout };
        }
    } catch (error) {
        console.error('执行命令失败:', command);
        console.error('错误:', error.message);
        throw new Error(`lark-cli 执行失败: ${error.message}`);
    }
}

// 调用 OpenAI 兼容 API
async function callAIAPI(content, title, aiConfig) {
    const { apiBaseUrl, apiKey, model, systemPrompt } = aiConfig;

    const userPrompt = `请分析以下学生作业，找出需要改进的地方：

标题：${title}

内容：
${content}

请仔细阅读全文，从多个维度进行全面分析。

分析维度包括但不限于：
1. 论点是否明确、深刻、有思辨性
2. 论据是否充分、典型、有说服力
3. 论证逻辑是否严密、论证方法是否恰当
4. 结构层次是否清晰、过渡是否自然
5. 语言表达是否准确、简洁、有文采

重要说明：
- 首先给出整篇文章的总体评价（优点和不足）
- 然后列出具体段落的问题
- 根据文章实际质量判断建议数量，不要固定数量
- 同一段落如果有多个不同类型的问题，应该分别列出
- 每条建议应该针对一个具体的问题，不要合并多个问题

请以 JSON 对象格式返回分析结果，包含一个 questions 数组：

第一条必须是整体评价：
- id: 0
- paragraph: 0
- type: "整体评价"
- content: 整篇文章的总体评价（包括优点和需要改进的地方，100-200字）
- originalText: ""（空字符串）
- revisedText: ""（空字符串）

后续是具体段落的问题：
- id: 从1开始递增
- paragraph: 段落位置（估算第几段）
- type: 问题类型（论证不足/逻辑跳跃/表达不清/论据不当/结构问题/其他）
- content: 具体的质疑和建议（详细说明问题所在及改进方向）
- originalText: 有问题的原文段落（完整准确地摘录，用于定位）
- revisedText: 修改后的段落（保持原意，改进表达和论证）

示例格式：
{
  "questions": [
    {
      "id": 0,
      "paragraph": 0,
      "type": "整体评价",
      "content": "整体来看，文章结构完整，论点明确，论证较为清晰。优点是..., 但存在以下不足：1. 论证深度还可以进一步加强；2. 部分论据不够典型；3. 语言表达还可以更加精炼。",
      "originalText": "",
      "revisedText": ""
    },
    {
      "id": 1,
      "paragraph": 2,
      "type": "论证不足",
      "content": "具体的质疑内容...",
      "originalText": "原文段落...",
      "revisedText": "修改后的段落..."
    }
  ]
}

注意：请返回完整的 JSON 对象，questions 数组中第一条必须是整体评价，后续是具体问题。`;

    try {
        const response = await fetch(`${apiBaseUrl}/chat/completions`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${apiKey}`
            },
            body: JSON.stringify({
                model: model,
                messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: userPrompt }
                ],
                temperature: 0.7,
                response_format: { type: 'json_object' }
            })
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`AI API 调用失败: ${response.status} ${errorText}`);
        }

        const result = await response.json();
        const aiResponse = result.choices[0].message.content;

        console.log('AI 原始响应:', aiResponse);

        // 清理 markdown 代码块标记
        let cleanedResponse = aiResponse.trim();
        if (cleanedResponse.startsWith('```json')) {
            cleanedResponse = cleanedResponse.replace(/^```json\s*\n?/, '').replace(/\n?```\s*$/, '');
        } else if (cleanedResponse.startsWith('```')) {
            cleanedResponse = cleanedResponse.replace(/^```\s*\n?/, '').replace(/\n?```\s*$/, '');
        }

        console.log('清理后的响应:', cleanedResponse);

        // 解析 AI 返回的 JSON
        let questions;
        try {
            const parsed = JSON.parse(cleanedResponse);

            // 处理不同的返回格式
            if (Array.isArray(parsed)) {
                questions = parsed;
            } else if (parsed.questions && Array.isArray(parsed.questions)) {
                questions = parsed.questions;
            } else if (parsed.id && parsed.content) {
                // 单个对象，包装成数组
                questions = [parsed];
            } else {
                questions = [];
            }

            console.log('解析后的反馈数量:', questions.length);
        } catch (e) {
            console.error('解析 AI 响应失败:', cleanedResponse);
            throw new Error('AI 返回格式错误');
        }

        return questions;

    } catch (error) {
        console.error('调用 AI API 失败:', error);
        throw error;
    }
}

// ==================== API 路由 ====================

// 健康检查
app.get('/api/health', (req, res) => {
    res.json({
        status: 'ok',
        timestamp: new Date().toISOString(),
        message: 'AI 写作助手服务器运行正常'
    });
});

// AI 分析接口
app.post('/api/analyze', async (req, res) => {
    try {
        const { content, title, studentName, studentClass, aiConfig, analyzeScope } = req.body;

        if (!content) {
            return res.status(400).json({
                success: false,
                error: '缺少必要参数: content'
            });
        }

        if (!aiConfig || !aiConfig.apiKey) {
            return res.status(400).json({
                success: false,
                error: '请先在设置中配置 AI API'
            });
        }

        console.log('开始 AI 分析...');
        console.log('文档标题:', title);
        console.log('学生姓名:', studentName);
        console.log('分析范围:', analyzeScope || '整个文档');
        console.log('内容长度:', content.length);

        // 调用 OpenAI 兼容 API
        const questions = await callAIAPI(content, title, aiConfig);

        console.log('AI 分析完成，生成', questions.length, '条质疑');

        res.json({
            success: true,
            questions: questions,
            metadata: {
                studentName: studentName,
                studentClass: studentClass,
                analyzedAt: new Date().toISOString()
            }
        });

    } catch (error) {
        console.error('AI 分析失败:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// 读取飞书文档（使用 CLI）
app.post('/api/feishu/read-doc', async (req, res) => {
    try {
        const { url } = req.body;

        if (!url) {
            return res.status(400).json({
                success: false,
                error: '缺少必要参数: url'
            });
        }

        console.log('开始读取飞书文档...');
        console.log('文档 URL:', url);

        // 使用 lark-cli 读取文档
        const command = `lark-cli docs +fetch --doc "${url}" --format json`;
        const result = await runLarkCli(command);

        // 解析文档内容
        const docData = {
            docId: result.data?.doc_id || extractDocId(url),
            title: result.data?.title || '未命名文档',
            content: result.data?.markdown || '',
            wordCount: result.data?.total_length || 0,
            url: url,
            // 获取文档作者信息
            author: result.data?.owner?.name || result.data?.creator?.name || '未知作者',
            authorId: result.data?.owner?.id || result.data?.creator?.id || null
        };

        console.log('文档读取成功:', docData.title, '字数:', docData.wordCount, '作者:', docData.author);

        res.json({
            success: true,
            data: docData
        });

    } catch (error) {
        console.error('读取文档失败:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// 从 URL 中提取文档 ID
function extractDocId(url) {
    // 飞书文档 URL 格式: https://xxx.feishu.cn/docx/xxxxx
    const match = url.match(/\/docx\/([^/?]+)/);
    return match ? match[1] : null;
}

// 应用修改到飞书文档
app.post('/api/feishu/apply-revisions', async (req, res) => {
    try {
        const { docId, questions } = req.body;

        if (!docId || !questions || questions.length === 0) {
            return res.status(400).json({
                success: false,
                error: '缺少必要参数: docId 或 questions'
            });
        }

        console.log('开始应用修改到飞书文档...');
        console.log('文档 ID:', docId);
        console.log('修改数量:', questions.length);

        // 逐条应用修改
        const results = [];
        for (const question of questions) {
            try {
                if (!question.originalText || !question.revisedText) {
                    console.log(`跳过反馈 #${question.id}：缺少原文或修改后的文本`);
                    continue;
                }

                // 标准化原文文本（统一引号等字符）
                const normalizedText = normalizeText(question.originalText);
                const textLength = normalizedText.length;
                const startText = normalizedText.substring(0, Math.min(50, textLength));
                const endText = textLength > 50 ? normalizedText.substring(textLength - 50) : '';
                const locator = endText ? `${startText}...${endText}` : startText;

                // 使用 lark-cli 替换文档内容
                const command = `lark-cli docs +update --doc "${docId}" --mode replace_range --selection-with-ellipsis "${locator}" --markdown "${question.revisedText.replace(/"/g, '\\"')}"`;

                const result = await runLarkCli(command);
                results.push({
                    questionId: question.id,
                    success: true,
                    result: result
                });

                console.log(`✓ 修改 #${question.id} 已应用`);

                // 避免请求过快，稍微延迟
                await new Promise(resolve => setTimeout(resolve, 500));

            } catch (error) {
                console.error(`✗ 修改 #${question.id} 应用失败:`, error.message);
                results.push({
                    questionId: question.id,
                    success: false,
                    error: error.message
                });
            }
        }

        // 统计成功和失败的数量
        const successCount = results.filter(r => r.success).length;
        const failCount = results.filter(r => !r.success).length;

        console.log(`应用完成: ${successCount} 成功, ${failCount} 失败`);

        res.json({
            success: failCount === 0,
            message: `已应用 ${successCount}/${questions.length} 条修改`,
            results: results
        });

    } catch (error) {
        console.error('应用修改失败:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// 标准化文本，统一引号和标点符号
function normalizeText(text) {
    if (!text) return text;

    return text
        // 统一引号：半角转全角
        .replace(/"/g, '"')
        .replace(/"/g, '"')
        .replace(/'/g, '\u2018')  // '
        .replace(/'/g, '\u2019')  // '
        // 统一破折号
        .replace(/--/g, '——')
        // 统一省略号
        .replace(/\.\.\./g, '…')
        // 移除多余空格
        .replace(/\s+/g, ' ')
        .trim();
}

// 提交反馈到飞书文档
app.post('/api/feishu/submit-feedback', async (req, res) => {
    try {
        const { docId, questions, studentName, studentClass, docContent } = req.body;

        if (!docId || !questions || questions.length === 0) {
            return res.status(400).json({
                success: false,
                error: '缺少必要参数: docId 或 questions'
            });
        }

        console.log('开始提交反馈到飞书文档...');
        console.log('文档 ID:', docId);
        console.log('质疑数量:', questions.length);

        // 逐条添加评论
        const results = [];
        for (const question of questions) {
            try {
                // 构建评论内容（使用正确的 JSON 格式）
                const commentText = `反馈 #${question.id}\n\n` +
                                  `类型：${question.type}\n\n` +
                                  `${question.content}`;

                // 构建 reply_elements JSON 数组
                const replyElements = JSON.stringify([
                    {
                        type: "text",
                        text: commentText
                    }
                ]);

                // 如果有原文且有文档内容，尝试在文档中查找匹配的文本
                let command;

                // 判断是否为整体评价（paragraph === 0 或 type === "整体评价"）
                const isOverallComment = question.paragraph === 0 || question.type === '整体评价';

                if (isOverallComment) {
                    // 整体评价：添加为全文档评论（底部评论）
                    command = `lark-cli drive +add-comment --doc "${docId}" --content '${replyElements}' --full-comment`;
                    console.log('添加整体评价（全文档评论）');
                } else if (question.originalText && question.originalText.length > 0 && docContent) {
                    // 从 AI 返回的原文中提取关键短语（去除标点符号）
                    const keyPhrase = question.originalText
                        .replace(/[""''，。！？、；：]/g, '')
                        .substring(0, 20);

                    // 在文档内容中查找包含关键短语的段落
                    const docLines = docContent.split('\n');
                    let matchedText = null;

                    for (const line of docLines) {
                        const cleanLine = line.replace(/[""''，。！？、；：]/g, '');
                        if (cleanLine.includes(keyPhrase)) {
                            matchedText = line.trim();
                            break;
                        }
                    }

                    if (matchedText && matchedText.length > 10) {
                        // 使用文档中实际的文本来定位
                        const textLength = matchedText.length;
                        const startText = matchedText.substring(0, Math.min(30, textLength));
                        const endText = textLength > 30 ? matchedText.substring(textLength - 30) : '';
                        const locator = endText ? `${startText}...${endText}` : startText;

                        command = `lark-cli drive +add-comment --doc "${docId}" --content '${replyElements}' --selection-with-ellipsis "${locator}"`;
                        console.log(`定位到段落: ${locator.substring(0, 30)}...`);
                    } else {
                        // 找不到匹配，使用全文档评论
                        command = `lark-cli drive +add-comment --doc "${docId}" --content '${replyElements}' --full-comment`;
                        console.log('未找到匹配段落，添加全文档评论');
                    }
                } else {
                    // 没有原文时，添加全文档评论
                    command = `lark-cli drive +add-comment --doc "${docId}" --content '${replyElements}' --full-comment`;
                    console.log('添加全文档评论');
                }

                const result = await runLarkCli(command);
                results.push({
                    questionId: question.id,
                    success: true,
                    result: result
                });

                console.log(`✓ 反馈 #${question.id} 已提交`);

                // 避免请求过快，稍微延迟
                await new Promise(resolve => setTimeout(resolve, 500));

            } catch (error) {
                console.error(`✗ 反馈 #${question.id} 提交失败:`, error.message);
                results.push({
                    questionId: question.id,
                    success: false,
                    error: error.message
                });
            }
        }

        // 统计成功和失败的数量
        const successCount = results.filter(r => r.success).length;
        const failCount = results.filter(r => !r.success).length;

        console.log(`提交完成: ${successCount} 成功, ${failCount} 失败`);

        res.json({
            success: failCount === 0,
            message: `已提交 ${successCount}/${questions.length} 条质疑`,
            results: results,
            metadata: {
                studentName: studentName,
                studentClass: studentClass,
                submittedAt: new Date().toISOString()
            }
        });

    } catch (error) {
        console.error('提交反馈失败:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// 检查飞书登录状态
app.get('/api/feishu/auth-status', async (req, res) => {
    try {
        console.log('检查 lark-cli 状态...');

        // 检查 lark-cli 是否已安装
        let installed = false;
        let version = null;
        try {
            const { stdout } = await execPromise('lark-cli --version');
            version = stdout.trim();
            installed = true;
            console.log('lark-cli 已安装:', version);
        } catch (error) {
            console.log('lark-cli 未安装');
            return res.json({
                success: false,
                installed: false,
                loggedIn: false,
                message: 'lark-cli 未安装，请先安装：npm install -g @larksuiteoapi/cli'
            });
        }

        // 检查登录状态
        try {
            const { stdout } = await execPromise('lark-cli auth status');
            const authInfo = JSON.parse(stdout);

            // 检查是否有用户登录
            // 如果 identity 是 'bot' 且有 "No user logged in" 的提示，说明未登录
            const hasUserLogin = !(authInfo.identity === 'bot' && authInfo.note && authInfo.note.includes('No user logged in'));

            console.log('Auth Info:', authInfo);
            console.log('Has User Login:', hasUserLogin);

            res.json({
                success: true,
                installed: true,
                version: version,
                loggedIn: hasUserLogin,
                authInfo: authInfo,
                message: hasUserLogin ? '已登录' : '未登录，请运行：lark-cli auth login'
            });
        } catch (error) {
            console.error('获取登录状态失败:', error);
            res.json({
                success: false,
                installed: true,
                version: version,
                loggedIn: false,
                error: error.message,
                message: '无法获取登录状态'
            });
        }
    } catch (error) {
        res.json({
            success: false,
            installed: false,
            loggedIn: false,
            error: error.message
        });
    }
});

// 启动 lark-cli 登录流程
app.post('/api/lark-cli/login', async (req, res) => {
    try {
        console.log('启动 lark-cli 登录流程...');

        // 使用 spawn 启动登录命令，这样可以实时捕获输出
        const { spawn } = require('child_process');
        const loginProcess = spawn('lark-cli', ['auth', 'login', '--recommend']);

        let authUrl = null;
        let userCode = null;
        let outputBuffer = '';

        // 处理输出的函数
        const processOutput = (data) => {
            const output = data.toString();
            outputBuffer += output;
            console.log('Login output:', output);

            // 提取授权链接
            const urlMatch = output.match(/https:\/\/accounts\.feishu\.cn\/oauth\/v1\/device\/verify\?[^\s]+/);
            if (urlMatch) {
                authUrl = urlMatch[0];
                console.log('找到授权链接:', authUrl);
            }

            // 提取用户代码
            const codeMatch = output.match(/user_code=([A-Z0-9-]+)/);
            if (codeMatch) {
                userCode = codeMatch[1];
                console.log('找到用户代码:', userCode);
            }
        };

        // 监听标准输出和标准错误输出（lark-cli 输出到 stderr）
        loginProcess.stdout.on('data', processOutput);
        loginProcess.stderr.on('data', processOutput);

        // 等待授权链接生成（最多等待 3 秒）
        const startTime = Date.now();
        while (!authUrl && (Date.now() - startTime) < 3000) {
            await new Promise(resolve => setTimeout(resolve, 100));
        }

        if (authUrl) {
            res.json({
                success: true,
                authUrl: authUrl,
                userCode: userCode,
                message: '请在浏览器中完成授权'
            });
        } else {
            console.error('未能获取授权链接，输出内容:', outputBuffer);
            throw new Error('无法获取授权链接');
        }

    } catch (error) {
        console.error('启动登录流程失败:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// 404 处理
app.use((req, res) => {
    res.status(404).json({
        error: 'Not Found',
        path: req.path
    });
});

// 错误处理中间件
app.use((err, req, res, next) => {
    console.error('服务器错误:', err);
    res.status(500).json({
        success: false,
        error: '服务器内部错误',
        message: err.message
    });
});

// ==================== 启动服务器 ====================

const PORT = process.env.PORT || 8000;

app.listen(PORT, () => {
    console.log('');
    console.log('='.repeat(60));
    console.log('🚀 AI 写作助手服务器已启动');
    console.log('='.repeat(60));
    console.log(`📍 访问地址: http://localhost:${PORT}`);
    console.log(`📊 健康检查: http://localhost:${PORT}/api/health`);
    console.log('='.repeat(60));
    console.log('');
    console.log('💡 提示:');
    console.log('  1. 确保已安装 lark-cli: npm install -g @larksuite/cli');
    console.log('  2. 确保已登录飞书: lark-cli auth login --recommend');
    console.log('  3. 在浏览器中安装插件并开始使用');
    console.log('');
    console.log('📡 API 接口:');
    console.log('  - POST /api/feishu/read-doc      - 读取飞书文档（CLI）');
    console.log('  - POST /api/analyze              - AI 分析文档');
    console.log('  - POST /api/feishu/submit-feedback - 提交反馈到飞书');
    console.log('  - GET  /api/feishu/auth-status   - 检查登录状态');
    console.log('');
    console.log('按 Ctrl+C 停止服务器');
    console.log('='.repeat(60));
});

// 优雅关闭
process.on('SIGTERM', () => {
    console.log('\n正在关闭服务器...');
    process.exit(0);
});

process.on('SIGINT', () => {
    console.log('\n正在关闭服务器...');
    process.exit(0);
});
