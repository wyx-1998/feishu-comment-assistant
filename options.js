// options.js - 设置页面逻辑

// 默认配置
const DEFAULT_CONFIG = {
    apiBaseUrl: 'https://api.openai.com/v1',
    apiKey: '',
    model: 'gpt-4o-mini',
    systemPrompt: `你是一位专业的高中语文教师，专注于浙江高考议论文写作指导。

【评价维度】
1. 论点：中心论点是否明确、深刻、有思辨性
2. 论据：材料是否充分、典型、有说服力
3. 论证：逻辑是否严密、论证方法是否恰当、是否有辩证思维
4. 结构：层次是否清晰、过渡是否自然、首尾是否呼应
5. 语言：表达是否准确、简洁、有文采

【分析要求】
- 关注思想深度：是否有独立思考，是否触及问题本质
- 检查逻辑严密性：论证过程是否完整，推理是否合理
- 评估辩证思维：是否能多角度分析，是否考虑对立面
- 审视材料运用：材料是否贴切，分析是否深入
- 注重语言表达：是否准确、简洁、有表现力

【反馈原则】
- 具体指出问题所在（第几段、哪句话）
- 说明问题的性质（论证不足/逻辑跳跃/表达不清等）
- 给出改进方向和具体建议
- 保持建设性和启发性，引导学生深入思考

请以专业、严谨、启发的方式提供反馈，帮助学生提升议论文写作能力。`
};

// DOM 元素
let apiBaseUrlEl, apiKeyEl, modelEl, systemPromptEl, saveBtnEl, testBtnEl, statusEl;
let cliInstalledEl, cliLoggedInEl, cliVersionEl, cliGuideEl, recheckBtnEl, loginBtnEl;
let guideInstallEl, guideLoginEl;

const SERVER_URL = 'http://localhost:8000';

// 初始化
document.addEventListener('DOMContentLoaded', async function() {
    initElements();
    await checkCliStatus();
    await loadSettings();
    setupEventListeners();
});

// 初始化 DOM 元素
function initElements() {
    apiBaseUrlEl = document.getElementById('apiBaseUrl');
    apiKeyEl = document.getElementById('apiKey');
    modelEl = document.getElementById('model');
    systemPromptEl = document.getElementById('systemPrompt');
    saveBtnEl = document.getElementById('saveBtn');
    testBtnEl = document.getElementById('testBtn');
    statusEl = document.getElementById('status');

    // CLI 状态元素
    cliInstalledEl = document.getElementById('cliInstalled');
    cliLoggedInEl = document.getElementById('cliLoggedIn');
    cliVersionEl = document.getElementById('cliVersion');
    cliGuideEl = document.getElementById('cliGuide');
    recheckBtnEl = document.getElementById('recheckBtn');
    loginBtnEl = document.getElementById('loginBtn');
    guideInstallEl = document.getElementById('guideInstall');
    guideLoginEl = document.getElementById('guideLogin');
}

// 加载设置
async function loadSettings() {
    try {
        const result = await chrome.storage.local.get(['aiConfig']);
        const config = result.aiConfig || DEFAULT_CONFIG;

        apiBaseUrlEl.value = config.apiBaseUrl || DEFAULT_CONFIG.apiBaseUrl;
        apiKeyEl.value = config.apiKey || '';
        modelEl.value = config.model || DEFAULT_CONFIG.model;
        systemPromptEl.value = config.systemPrompt || DEFAULT_CONFIG.systemPrompt;
    } catch (error) {
        console.error('加载设置失败:', error);
        showStatus('加载设置失败', 'error');
    }
}

// 保存设置
async function saveSettings() {
    try {
        const config = {
            apiBaseUrl: apiBaseUrlEl.value.trim(),
            apiKey: apiKeyEl.value.trim(),
            model: modelEl.value.trim(),
            systemPrompt: systemPromptEl.value.trim()
        };

        // 验证必填项
        if (!config.apiBaseUrl) {
            showStatus('请填写 API Base URL', 'error');
            return;
        }

        if (!config.apiKey) {
            showStatus('请填写 API Key', 'error');
            return;
        }

        if (!config.model) {
            showStatus('请填写模型名称', 'error');
            return;
        }

        // 保存到 Chrome Storage
        await chrome.storage.local.set({ aiConfig: config });

        showStatus('设置已保存', 'success');
    } catch (error) {
        console.error('保存设置失败:', error);
        showStatus('保存失败：' + error.message, 'error');
    }
}

// 设置事件监听
function setupEventListeners() {
    saveBtnEl.addEventListener('click', saveSettings);
    testBtnEl.addEventListener('click', testConnection);
    recheckBtnEl.addEventListener('click', checkCliStatus);
    loginBtnEl.addEventListener('click', loginLarkCli);
}

// 检查 lark-cli 状态
async function checkCliStatus() {
    try {
        cliInstalledEl.textContent = '检查中...';
        cliLoggedInEl.textContent = '检查中...';
        cliVersionEl.textContent = '-';

        const response = await fetch(`${SERVER_URL}/api/feishu/auth-status`);
        const result = await response.json();

        // 更新安装状态
        if (result.installed) {
            cliInstalledEl.textContent = '✓ 已安装';
            cliInstalledEl.className = 'cli-value success';
            cliVersionEl.textContent = result.version || '-';
        } else {
            cliInstalledEl.textContent = '✗ 未安装';
            cliInstalledEl.className = 'cli-value error';
            guideInstallEl.style.display = 'block';
        }

        // 更新登录状态
        if (result.loggedIn) {
            cliLoggedInEl.textContent = '✓ 已登录';
            cliLoggedInEl.className = 'cli-value success';
        } else {
            cliLoggedInEl.textContent = '✗ 未登录';
            cliLoggedInEl.className = 'cli-value error';
            if (result.installed) {
                guideLoginEl.style.display = 'block';
            }
        }

        // 显示或隐藏配置指南
        if (!result.installed || !result.loggedIn) {
            cliGuideEl.style.display = 'block';
        } else {
            cliGuideEl.style.display = 'none';
        }

        console.log('CLI 状态检查完成:', result);

    } catch (error) {
        console.error('检查 CLI 状态失败:', error);
        cliInstalledEl.textContent = '✗ 检查失败';
        cliInstalledEl.className = 'cli-value error';
        cliLoggedInEl.textContent = '✗ 检查失败';
        cliLoggedInEl.className = 'cli-value error';
        showStatus('无法连接到服务器，请确保服务器已启动', 'error');
    }
}

// 一键登录 lark-cli
async function loginLarkCli() {
    try {
        loginBtnEl.disabled = true;
        loginBtnEl.textContent = '启动登录中...';

        // 调用服务器 API 启动登录流程
        const response = await fetch(`${SERVER_URL}/api/lark-cli/login`, {
            method: 'POST'
        });

        const result = await response.json();

        if (result.success && result.authUrl) {
            // 在新窗口打开授权链接
            window.open(result.authUrl, '_blank');

            loginBtnEl.textContent = '等待授权中...';
            showStatus('已打开授权页面，请在新窗口中完成授权', 'success');

            // 轮询检查登录状态
            let attempts = 0;
            const maxAttempts = 60; // 最多等待 60 秒

            const checkInterval = setInterval(async () => {
                attempts++;

                try {
                    const statusResponse = await fetch(`${SERVER_URL}/api/feishu/auth-status`);
                    const statusResult = await statusResponse.json();

                    if (statusResult.loggedIn) {
                        clearInterval(checkInterval);
                        loginBtnEl.textContent = '登录成功';
                        showStatus('✓ 登录成功！', 'success');

                        // 刷新 CLI 状态
                        setTimeout(() => {
                            checkCliStatus();
                            loginBtnEl.textContent = '一键登录';
                            loginBtnEl.disabled = false;
                        }, 2000);
                    } else if (attempts >= maxAttempts) {
                        clearInterval(checkInterval);
                        loginBtnEl.textContent = '一键登录';
                        loginBtnEl.disabled = false;
                        showStatus('登录超时，请重试', 'error');
                    }
                } catch (error) {
                    console.error('检查登录状态失败:', error);
                }
            }, 1000);

        } else {
            throw new Error(result.error || '启动登录失败');
        }

    } catch (error) {
        console.error('登录失败:', error);
        showStatus('登录失败：' + error.message, 'error');
        loginBtnEl.textContent = '一键登录';
        loginBtnEl.disabled = false;
    }
}

// 测试 API 连接
async function testConnection() {
    try {
        const config = {
            apiBaseUrl: apiBaseUrlEl.value.trim(),
            apiKey: apiKeyEl.value.trim(),
            model: modelEl.value.trim(),
            systemPrompt: systemPromptEl.value.trim()
        };

        // 验证必填项
        if (!config.apiBaseUrl) {
            showStatus('请填写 API Base URL', 'error');
            return;
        }

        if (!config.apiKey) {
            showStatus('请填写 API Key', 'error');
            return;
        }

        if (!config.model) {
            showStatus('请填写模型名称', 'error');
            return;
        }

        // 禁用按钮，显示测试中
        testBtnEl.disabled = true;
        testBtnEl.textContent = '测试中...';

        // 调用 API 测试
        const response = await fetch(`${config.apiBaseUrl}/chat/completions`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${config.apiKey}`
            },
            body: JSON.stringify({
                model: config.model,
                messages: [
                    { role: 'user', content: '测试连接' }
                ],
                max_tokens: 10
            })
        });

        if (!response.ok) {
            const errorText = await response.text();
            let errorMessage = `API 调用失败 (${response.status})`;

            try {
                const errorJson = JSON.parse(errorText);
                if (errorJson.message) {
                    errorMessage += `: ${errorJson.message}`;
                } else if (errorJson.error && errorJson.error.message) {
                    errorMessage += `: ${errorJson.error.message}`;
                }
            } catch (e) {
                errorMessage += `: ${errorText.substring(0, 100)}`;
            }

            throw new Error(errorMessage);
        }

        const result = await response.json();

        if (result.choices && result.choices.length > 0) {
            showStatus('✓ 连接成功！API 配置正确', 'success');
        } else {
            throw new Error('API 返回格式异常');
        }

    } catch (error) {
        console.error('测试连接失败:', error);
        showStatus('✗ ' + error.message, 'error');
    } finally {
        // 恢复按钮状态
        testBtnEl.disabled = false;
        testBtnEl.textContent = '测试连接';
    }
}

// 显示状态信息
function showStatus(message, type) {
    statusEl.textContent = message;
    statusEl.className = `status ${type}`;
    statusEl.style.display = 'block';

    if (type === 'success') {
        setTimeout(() => {
            statusEl.style.display = 'none';
        }, 3000);
    }
}
