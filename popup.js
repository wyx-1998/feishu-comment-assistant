// popup.js - 插件弹窗逻辑

const SERVER_URL = 'http://localhost:8000';

// 全局状态
let currentDoc = null;
let questions = [];

// DOM 元素
let serverStatusEl, docStatusEl, docInfoEl, docTitleEl, wordCountEl;
let analyzeBtnEl, submitBtnEl, questionsListEl, questionCountEl;
let emptyStateEl, loadingStateEl, questionsSectionEl;
let studentNameEl, studentClassEl, studentInfoEl;

// 初始化
document.addEventListener('DOMContentLoaded', async function() {
    initElements();
    await checkServerStatus();
    await loadDocumentInfo();
    setupEventListeners();
});

// 初始化 DOM 元素
function initElements() {
    serverStatusEl = document.getElementById('serverStatus');
    docStatusEl = document.getElementById('docStatus');
    docInfoEl = document.getElementById('docInfo');
    docTitleEl = document.getElementById('docTitle');
    wordCountEl = document.getElementById('wordCount');
    analyzeBtnEl = document.getElementById('analyzeBtn');
    submitBtnEl = document.getElementById('submitBtn');
    questionsListEl = document.getElementById('questionsList');
    questionCountEl = document.getElementById('questionCount');
    emptyStateEl = document.getElementById('emptyState');
    loadingStateEl = document.getElementById('loadingState');
    questionsSectionEl = document.getElementById('questionsSection');
    studentNameEl = document.getElementById('studentName');
    studentClassEl = document.getElementById('studentClass');
    studentInfoEl = document.getElementById('studentInfo');
}

// 检查服务器状态
async function checkServerStatus() {
    try {
        const response = await fetch(`${SERVER_URL}/api/health`);
        if (response.ok) {
            updateServerStatus(true);
        } else {
            updateServerStatus(false);
        }
    } catch (error) {
        updateServerStatus(false);
    }
}

// 更新服务器状态显示
function updateServerStatus(isOnline) {
    const iconEl = serverStatusEl.querySelector('.status-icon');
    const textEl = serverStatusEl.querySelector('.status-text');

    if (isOnline) {
        iconEl.textContent = '🟢';
        textEl.textContent = '服务器已连接';
    } else {
        iconEl.textContent = '🔴';
        textEl.textContent = '服务器未启动';
        showError('请先启动本地服务器：npm start');
    }
}

// 加载文档信息
async function loadDocumentInfo() {
    try {
        // 获取当前标签页
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

        // 检查是否是飞书文档页面
        if (!tab.url.includes('feishu.cn') && !tab.url.includes('larksuite.com')) {
            updateDocStatus(false, '请在飞书文档页面使用');
            return;
        }

        // 通过服务器使用 CLI 读取文档
        const response = await fetch(`${SERVER_URL}/api/feishu/read-doc`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                url: tab.url
            })
        });

        if (!response.ok) {
            throw new Error('读取文档失败');
        }

        const result = await response.json();

        if (result.success) {
            currentDoc = result.data;
            updateDocStatus(true, '已检测到文档');
            displayDocInfo(currentDoc);
            analyzeBtnEl.disabled = false;
        } else {
            updateDocStatus(false, result.error || '无法读取文档内容');
        }
    } catch (error) {
        console.error('加载文档信息失败:', error);
        updateDocStatus(false, '无法读取文档内容');
    }
}

// 更新文档状态显示
function updateDocStatus(hasDoc, message) {
    const iconEl = docStatusEl.querySelector('.status-icon');
    const textEl = docStatusEl.querySelector('.status-text');

    iconEl.textContent = hasDoc ? '📄' : '❌';
    textEl.textContent = message;
}

// 显示文档信息
function displayDocInfo(doc) {
    docTitleEl.textContent = doc.title || '未命名文档';
    wordCountEl.textContent = doc.wordCount || 0;
    docInfoEl.style.display = 'block';
    studentInfoEl.style.display = 'block';
}

// 设置事件监听
function setupEventListeners() {
    analyzeBtnEl.addEventListener('click', analyzeDocument);
    submitBtnEl.addEventListener('click', submitToFeishu);

    document.getElementById('settingsLink').addEventListener('click', (e) => {
        e.preventDefault();
        alert('设置功能开发中...');
    });

    document.getElementById('helpLink').addEventListener('click', (e) => {
        e.preventDefault();
        window.open('https://github.com/your-repo/help', '_blank');
    });
}

// AI 分析文档
async function analyzeDocument() {
    if (!currentDoc) {
        showError('请先加载文档');
        return;
    }

    // 显示加载状态
    showLoading(true);
    emptyStateEl.style.display = 'none';

    try {
        // 调用本地服务器的 AI 分析接口
        const response = await fetch(`${SERVER_URL}/api/analyze`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                content: currentDoc.content,
                title: currentDoc.title,
                studentName: studentNameEl.value,
                studentClass: studentClassEl.value
            })
        });

        if (!response.ok) {
            throw new Error('分析失败');
        }

        const result = await response.json();

        if (result.success) {
            questions = result.questions;
            displayQuestions(questions);
        } else {
            throw new Error(result.error || '分析失败');
        }
    } catch (error) {
        console.error('AI 分析失败:', error);
        showError('AI 分析失败：' + error.message);
    } finally {
        showLoading(false);
    }
}

// 显示 AI 质疑列表
function displayQuestions(questions) {
    if (questions.length === 0) {
        emptyStateEl.style.display = 'flex';
        questionsSectionEl.style.display = 'none';
        return;
    }

    questionCountEl.textContent = questions.length;
    questionsListEl.innerHTML = '';

    questions.forEach((q, index) => {
        const card = createQuestionCard(q, index);
        questionsListEl.appendChild(card);
    });

    emptyStateEl.style.display = 'none';
    questionsSectionEl.style.display = 'block';
}

// 创建质疑卡片
function createQuestionCard(question, index) {
    const card = document.createElement('div');
    card.className = 'question-card';
    card.innerHTML = `
        <div class="question-header">
            <span class="question-badge">💬 质疑 #${index + 1}</span>
            <span class="question-meta">📍 第 ${question.paragraph} 段 | 🏷️ ${question.type}</span>
        </div>
        <div class="question-content">${question.content}</div>
        <div class="question-actions">
            <button class="btn-small btn-edit" data-index="${index}">✏️ 编辑</button>
            <button class="btn-small btn-delete" data-index="${index}">🗑️ 删除</button>
        </div>
    `;

    // 编辑按钮
    card.querySelector('.btn-edit').addEventListener('click', () => {
        editQuestion(index);
    });

    // 删除按钮
    card.querySelector('.btn-delete').addEventListener('click', () => {
        deleteQuestion(index);
    });

    return card;
}

// 编辑质疑
function editQuestion(index) {
    const question = questions[index];
    const newContent = prompt('编辑质疑内容：', question.content);

    if (newContent && newContent !== question.content) {
        questions[index].content = newContent;
        displayQuestions(questions);
    }
}

// 删除质疑
function deleteQuestion(index) {
    if (confirm('确定要删除这条质疑吗？')) {
        questions.splice(index, 1);
        displayQuestions(questions);
    }
}

// 提交到飞书文档
async function submitToFeishu() {
    if (questions.length === 0) {
        showError('没有质疑可以提交');
        return;
    }

    if (!currentDoc || !currentDoc.docId) {
        showError('无法获取文档 ID');
        return;
    }

    if (!confirm(`确定要提交 ${questions.length} 条质疑到学生的飞书文档吗？`)) {
        return;
    }

    showLoading(true);

    try {
        // 调用本地服务器的提交接口
        const response = await fetch(`${SERVER_URL}/api/feishu/submit-feedback`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                docId: currentDoc.docId,
                questions: questions,
                studentName: studentNameEl.value,
                studentClass: studentClassEl.value
            })
        });

        if (!response.ok) {
            throw new Error('提交失败');
        }

        const result = await response.json();

        if (result.success) {
            alert('✅ 质疑已成功提交到飞书文档！\n\n学生将收到通知。');
            // 清空质疑列表
            questions = [];
            displayQuestions(questions);
        } else {
            throw new Error(result.error || '提交失败');
        }
    } catch (error) {
        console.error('提交失败:', error);
        showError('提交失败：' + error.message);
    } finally {
        showLoading(false);
    }
}

// 显示加载状态
function showLoading(show) {
    loadingStateEl.style.display = show ? 'flex' : 'none';
    analyzeBtnEl.disabled = show;
    submitBtnEl.disabled = show;
}

// 显示错误信息
function showError(message) {
    alert('❌ ' + message);
}
