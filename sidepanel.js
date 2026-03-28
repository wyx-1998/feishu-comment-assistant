// popup.js - 插件弹窗逻辑

const SERVER_URL = 'http://localhost:8000';

// 全局状态
let currentDoc = null;
let questions = [];
let currentUrl = null;  // 记录当前文档 URL
let currentAnalysisController = null;  // 用于取消正在进行的分析请求

// DOM 元素
let docTitleEl, docAuthorEl, authorNameEl, analyzeBtnEl, questionsListEl, questionCountEl;
let emptyStateEl, loadingStateEl, questionsSectionEl, clearAllBtnEl;

// 初始化
document.addEventListener('DOMContentLoaded', async function() {
    initElements();
    await loadDocumentInfo();
    setupEventListeners();
    setupTabListener();  // 监听标签页切换
    setupModalListeners();  // 设置模态框监听
});

// 监听标签页切换
function setupTabListener() {
    // 监听标签页更新事件
    chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
        // 只处理当前活动标签页的 URL 变化
        if (changeInfo.url) {
            const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
            if (activeTab && activeTab.id === tabId) {
                handlePageChange(changeInfo.url);
            }
        }
    });

    // 监听标签页激活事件（切换标签页）
    chrome.tabs.onActivated.addListener(async (activeInfo) => {
        const tab = await chrome.tabs.get(activeInfo.tabId);
        if (tab.url) {
            handlePageChange(tab.url);
        }
    });
}

// 处理页面切换
async function handlePageChange(newUrl) {
    // 如果 URL 发生变化
    if (currentUrl && currentUrl !== newUrl) {
        console.log('页面已切换，取消正在进行的分析并保存当前建议');

        // 取消正在进行的分析请求
        if (currentAnalysisController) {
            currentAnalysisController.abort();
            currentAnalysisController = null;
            console.log('已取消正在进行的分析请求');
        }

        // 保存当前建议到缓存
        if (currentDoc && currentDoc.docId && questions.length > 0) {
            await saveSuggestionsToCache(currentDoc.docId, questions);
        }

        // 清空当前状态
        currentDoc = null;
        questions = [];
        currentUrl = null;

        // 隐藏分析结果和加载状态
        questionsSectionEl.style.display = 'none';
        loadingStateEl.style.display = 'none';
        emptyStateEl.style.display = 'flex';

        // 禁用分析按钮
        analyzeBtnEl.disabled = true;

        // 重新加载文档信息
        loadDocumentInfo();
    }
}

// 初始化 DOM 元素
function initElements() {
    docTitleEl = document.getElementById('docTitle');
    docAuthorEl = document.getElementById('docAuthor');
    authorNameEl = document.getElementById('authorName');
    analyzeBtnEl = document.getElementById('analyzeBtn');
    questionsListEl = document.getElementById('questionsList');
    questionCountEl = document.getElementById('questionCount');
    emptyStateEl = document.getElementById('emptyState');
    loadingStateEl = document.getElementById('loadingState');
    questionsSectionEl = document.getElementById('questionsSection');
    clearAllBtnEl = document.getElementById('clearAllBtn');
}

// 加载文档信息
async function loadDocumentInfo() {
    try {
        // 获取当前标签页
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

        // 检查是否是飞书文档页面
        if (!tab.url.includes('feishu.cn') && !tab.url.includes('larksuite.com')) {
            return;
        }

        // 记录当前 URL
        currentUrl = tab.url;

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
            displayDocInfo(currentDoc);
            analyzeBtnEl.disabled = false;

            // 尝试加载缓存的建议
            await loadSuggestionsFromCache(currentDoc.docId);
        }
    } catch (error) {
        console.error('加载文档信息失败:', error);
    }
}

// 显示文档信息
function displayDocInfo(doc) {
    // 显示标题和字数
    const wordCount = doc.wordCount || 0;
    docTitleEl.textContent = `${doc.title || '未命名文档'} (${wordCount}字)`;

    // 显示作者信息
    if (doc.author && doc.author !== '未知作者') {
        authorNameEl.textContent = doc.author;
        docAuthorEl.style.display = 'block';
    } else {
        docAuthorEl.style.display = 'none';
    }
}

// 设置事件监听
function setupEventListeners() {
    analyzeBtnEl.addEventListener('click', analyzeDocument);

    document.getElementById('settingsLink').addEventListener('click', (e) => {
        e.preventDefault();
        chrome.runtime.openOptionsPage();
    });

    // 清空全部按钮
    clearAllBtnEl.addEventListener('click', clearAllSuggestions);
}

// AI 分析文档
async function analyzeDocument() {
    if (!currentDoc) {
        showError('请先加载文档');
        return;
    }

    // 读取 AI 配置
    const result = await chrome.storage.local.get(['aiConfig']);
    const aiConfig = result.aiConfig;

    if (!aiConfig || !aiConfig.apiKey) {
        showError('请先在设置中配置 AI API');
        return;
    }

    // 检查是否有选中文本
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    let contentToAnalyze = currentDoc.content;
    let analyzeScope = '整个文档';

    try {
        const response = await chrome.tabs.sendMessage(tab.id, { action: 'getSelectedText' });
        if (response && response.success && response.hasSelection) {
            contentToAnalyze = response.selectedText;
            analyzeScope = '选中文本';
            console.log('使用选中文本进行分析，长度:', contentToAnalyze.length);
        }
    } catch (error) {
        console.log('无法获取选中文本，使用整个文档:', error);
    }

    // 显示加载状态
    showLoading(true);
    emptyStateEl.style.display = 'none';

    // 创建 AbortController 用于取消请求
    currentAnalysisController = new AbortController();
    const analysisDocId = currentDoc.docId;  // 保存当前文档ID用于验证

    try {
        // 调用本地服务器的 AI 分析接口
        const response = await fetch(`${SERVER_URL}/api/analyze`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                content: contentToAnalyze,
                title: currentDoc.title,
                aiConfig: aiConfig,
                analyzeScope: analyzeScope
            }),
            signal: currentAnalysisController.signal  // 添加取消信号
        });

        if (!response.ok) {
            throw new Error('分析失败');
        }

        const result = await response.json();

        // 验证文档ID是否匹配（防止结果显示在错误的文档上）
        if (!currentDoc || currentDoc.docId !== analysisDocId) {
            console.log('文档已切换，忽略分析结果');
            return;
        }

        if (result.success) {
            questions = result.questions;
            displayQuestions(questions);

            // 保存到缓存
            if (currentDoc && currentDoc.docId) {
                await saveSuggestionsToCache(currentDoc.docId, questions);
            }
        } else {
            throw new Error(result.error || '分析失败');
        }
    } catch (error) {
        // 如果是取消请求，不显示错误
        if (error.name === 'AbortError') {
            console.log('分析请求已取消');
            return;
        }

        console.error('AI 分析失败:', error);
        showError('AI 分析失败：' + error.message);
    } finally {
        showLoading(false);
        currentAnalysisController = null;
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

// 创建反馈卡片
function createQuestionCard(question, index) {
    const card = document.createElement('div');
    card.className = 'question-card';

    // 为"整体评价"类型添加特殊样式
    if (question.paragraph === 0 || question.type === '整体评价') {
        card.classList.add('question-card-overall');
    }
    // 为"论据不当"类型添加特殊样式
    else if (question.type === '论据不当') {
        card.classList.add('question-card-warning');
    }

    // 构建原文部分（如果存在）
    const originalTextHtml = question.originalText
        ? `<div class="question-original">
               <div class="original-label">原文：</div>
               <div class="original-text">${question.originalText}</div>
           </div>`
        : '';

    // 构建修改建议部分（如果存在）
    const revisedTextHtml = question.revisedText
        ? `<div class="question-revised">
               <div class="revised-header">
                   <div class="revised-label">修改建议：</div>
                   <button class="btn-tiny btn-edit-revised" data-index="${index}">编辑</button>
               </div>
               <div class="revised-text">${question.revisedText}</div>
           </div>`
        : '';

    card.innerHTML = `
        <div class="question-header">
            <span class="question-badge">#${index + 1}</span>
            <span class="question-meta">第 ${question.paragraph} 段 · ${question.type}</span>
        </div>
        ${originalTextHtml}
        <div class="question-content">${question.content}</div>
        ${revisedTextHtml}
        <div class="question-actions">
            <button class="btn-small btn-insert" data-index="${index}">插入评论</button>
        </div>
    `;

    // 插入按钮
    card.querySelector('.btn-insert').addEventListener('click', () => {
        insertSingleComment(index);
    });

    // 编辑修改建议按钮
    const editRevisedBtn = card.querySelector('.btn-edit-revised');
    if (editRevisedBtn) {
        editRevisedBtn.addEventListener('click', () => {
            editRevisedText(index);
        });
    }

    return card;
}

// 编辑修改建议
function editRevisedText(index) {
    const question = questions[index];

    // 显示模态框
    const modal = document.getElementById('editModal');
    const textarea = document.getElementById('editTextarea');

    textarea.value = question.revisedText;
    modal.style.display = 'flex';

    // 聚焦到 textarea
    setTimeout(() => textarea.focus(), 100);

    // 保存当前编辑的索引
    modal.dataset.editIndex = index;
}

// 插入单条评论
async function insertSingleComment(index) {
    const question = questions[index];

    if (!currentDoc || !currentDoc.docId) {
        showError('无法获取文档 ID');
        return;
    }

    if (!confirm(`确定要插入这条评论到飞书文档吗？`)) {
        return;
    }

    // 禁用按钮，显示加载状态
    const btn = document.querySelector(`[data-index="${index}"]`);
    const originalText = btn.textContent;
    btn.disabled = true;
    btn.textContent = '插入中...';

    try {
        const response = await fetch(`${SERVER_URL}/api/feishu/submit-feedback`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                docId: currentDoc.docId,
                questions: [question],  // 只传递单条
                docContent: currentDoc.content
            })
        });

        if (!response.ok) {
            throw new Error('插入失败');
        }

        const result = await response.json();

        if (result.success) {
            // 插入成功，从列表中删除这条建议
            questions.splice(index, 1);
            displayQuestions(questions);

            // 更新缓存
            if (currentDoc && currentDoc.docId) {
                await saveSuggestionsToCache(currentDoc.docId, questions);
            }

            // 如果没有建议了，显示空状态
            if (questions.length === 0) {
                questionsSectionEl.style.display = 'none';
                emptyStateEl.style.display = 'flex';
            }
        } else {
            throw new Error(result.error || '插入失败');
        }
    } catch (error) {
        console.error('插入失败:', error);
        showError('插入失败：' + error.message);
        // 恢复按钮状态
        btn.disabled = false;
        btn.textContent = originalText;
    }
}

// 显示加载状态
function showLoading(show) {
    loadingStateEl.style.display = show ? 'flex' : 'none';
    analyzeBtnEl.disabled = show;
}

// 显示错误信息
function showError(message) {
    alert('❌ ' + message);
}

// 设置模态框监听器
function setupModalListeners() {
    const modal = document.getElementById('editModal');
    const closeBtn = document.getElementById('modalClose');
    const cancelBtn = document.getElementById('modalCancel');
    const saveBtn = document.getElementById('modalSave');

    // 关闭按钮
    closeBtn.addEventListener('click', () => {
        modal.style.display = 'none';
    });

    // 取消按钮
    cancelBtn.addEventListener('click', () => {
        modal.style.display = 'none';
    });

    // 保存按钮
    saveBtn.addEventListener('click', async () => {
        const textarea = document.getElementById('editTextarea');
        const index = parseInt(modal.dataset.editIndex);
        const newText = textarea.value.trim();

        if (newText && newText !== questions[index].revisedText) {
            questions[index].revisedText = newText;
            displayQuestions(questions);

            // 更新缓存
            if (currentDoc && currentDoc.docId) {
                await saveSuggestionsToCache(currentDoc.docId, questions);
            }
        }

        modal.style.display = 'none';
    });

    // 点击背景关闭
    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            modal.style.display = 'none';
        }
    });

    // ESC 键关闭
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && modal.style.display === 'flex') {
            modal.style.display = 'none';
        }
    });
}

// 保存建议到缓存
async function saveSuggestionsToCache(docId, suggestions) {
    try {
        const key = `suggestions_${docId}`;
        await chrome.storage.local.set({
            [key]: {
                suggestions: suggestions,
                timestamp: Date.now()
            }
        });
        console.log(`已缓存 ${suggestions.length} 条建议，文档 ID: ${docId}`);
    } catch (error) {
        console.error('保存缓存失败:', error);
    }
}

// 从缓存加载建议
async function loadSuggestionsFromCache(docId) {
    try {
        const key = `suggestions_${docId}`;
        const result = await chrome.storage.local.get(key);

        if (result[key] && result[key].suggestions) {
            const cached = result[key];
            const age = Date.now() - cached.timestamp;
            const maxAge = 24 * 60 * 60 * 1000; // 24 小时

            // 如果缓存未过期
            if (age < maxAge) {
                questions = cached.suggestions;
                displayQuestions(questions);
                console.log(`已加载 ${questions.length} 条缓存建议，文档 ID: ${docId}`);
                return true;
            } else {
                // 清除过期缓存
                await chrome.storage.local.remove(key);
                console.log('缓存已过期，已清除');
            }
        }
    } catch (error) {
        console.error('加载缓存失败:', error);
    }
    return false;
}

// 清空所有建议
async function clearAllSuggestions() {
    if (questions.length === 0) {
        return;
    }

    if (!confirm(`确定要清空所有 ${questions.length} 条建议吗？此操作不可恢复。`)) {
        return;
    }

    // 清空建议列表
    questions = [];
    displayQuestions(questions);

    // 清空缓存
    if (currentDoc && currentDoc.docId) {
        await chrome.storage.local.remove(`suggestions_${currentDoc.docId}`);
        console.log('已清空建议和缓存');
    }

    // 隐藏建议区域，显示空状态
    questionsSectionEl.style.display = 'none';
    emptyStateEl.style.display = 'flex';
}

