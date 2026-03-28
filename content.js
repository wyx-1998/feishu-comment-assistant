// content.js - 内容脚本，运行在飞书文档页面

console.log('AI 写作助手 - Content Script 已加载');

// 监听来自 popup 的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'getDocContent') {
        console.log('收到获取文档内容的请求');

        // 等待页面完全加载
        setTimeout(() => {
            getDocumentContent().then(data => {
                console.log('成功获取文档内容:', data);
                sendResponse({ success: true, data: data });
            }).catch(error => {
                console.error('获取文档内容失败:', error);
                sendResponse({ success: false, error: error.message });
            });
        }, 1000); // 等待1秒确保页面加载完成

        return true; // 保持消息通道开启
    }

    if (request.action === 'getSelectedText') {
        console.log('收到获取选中文本的请求');

        const selectedText = window.getSelection().toString().trim();
        console.log('选中文本长度:', selectedText.length);

        sendResponse({
            success: true,
            selectedText: selectedText,
            hasSelection: selectedText.length > 0
        });

        return true;
    }
});

// 获取文档内容
async function getDocumentContent() {
    try {
        console.log('开始获取文档内容...');

        // 获取文档标题
        const title = getDocumentTitle();
        console.log('文档标题:', title);

        // 获取文档内容
        const content = getDocumentText();
        console.log('文档内容长度:', content.length);

        // 获取文档 ID（从 URL）
        const docId = getDocumentId();
        console.log('文档 ID:', docId);

        // 计算字数
        const wordCount = content.trim().length;

        if (!content || content.length === 0) {
            throw new Error('无法读取文档内容，请确保文档已完全加载');
        }

        return {
            title: title,
            content: content,
            docId: docId,
            wordCount: wordCount,
            url: window.location.href
        };
    } catch (error) {
        console.error('获取文档内容失败:', error);
        throw error;
    }
}

// 获取文档标题
function getDocumentTitle() {
    // 尝试多种方式获取标题

    // 方式 1: 从页面标题
    let title = document.title;

    // 方式 2: 从特定的标题元素（飞书文档的多种可能选择器）
    const titleSelectors = [
        '[data-testid="doc-title"]',
        '.doc-title',
        '.suite-title-input',
        'h1',
        '[contenteditable="true"]'
    ];

    for (const selector of titleSelectors) {
        const element = document.querySelector(selector);
        if (element && element.textContent.trim()) {
            title = element.textContent.trim();
            break;
        }
    }

    // 清理标题（移除 "- 飞书文档" 等后缀）
    title = title.replace(/\s*[-–—]\s*(飞书文档|Lark Docs|飞书云文档).*$/, '');

    return title || '未命名文档';
}

// 获取文档文本内容
function getDocumentText() {
    console.log('尝试获取文档文本...');

    // 方式 1: 尝试从编辑器容器获取
    const editorSelectors = [
        '[data-testid="doc-editor"]',
        '.doc-editor',
        '.editor-content',
        '[role="textbox"]',
        '.ql-editor',
        '[contenteditable="true"]',
        '.suite-editor-content',
        '.editor-container'
    ];

    for (const selector of editorSelectors) {
        const editor = document.querySelector(selector);
        if (editor) {
            console.log('找到编辑器:', selector);
            const text = extractTextFromElement(editor);
            if (text && text.length > 0) {
                return text;
            }
        }
    }

    // 方式 2: 从主内容区域获取
    const mainContent = document.querySelector('main') ||
                       document.querySelector('[role="main"]') ||
                       document.querySelector('.main-content');

    if (mainContent) {
        console.log('从主内容区域获取');
        const text = extractTextFromElement(mainContent);
        if (text && text.length > 0) {
            return text;
        }
    }

    // 方式 3: 获取整个 body 的文本（最后的备选方案）
    console.log('使用备选方案：从 body 获取');
    return extractTextFromElement(document.body);
}

// 从元素中提取文本
function extractTextFromElement(element) {
    if (!element) return '';

    let text = '';

    // 尝试获取所有段落
    const paragraphSelectors = [
        'p',
        'div[data-block-type="paragraph"]',
        '.paragraph',
        '[data-type="paragraph"]'
    ];

    let foundParagraphs = false;
    for (const selector of paragraphSelectors) {
        const paragraphs = element.querySelectorAll(selector);
        if (paragraphs.length > 0) {
            console.log(`找到 ${paragraphs.length} 个段落 (${selector})`);
            paragraphs.forEach(p => {
                const pText = p.textContent.trim();
                if (pText && pText.length > 10) { // 过滤掉太短的文本
                    text += pText + '\n\n';
                }
            });
            foundParagraphs = true;
            break;
        }
    }

    // 如果没有找到段落，直接获取文本
    if (!foundParagraphs || text.length === 0) {
        console.log('未找到段落，直接获取文本');
        text = element.textContent.trim();
    }

    return text;
}

// 获取文档 ID
function getDocumentId() {
    // 从 URL 中提取文档 ID
    // 飞书文档 URL 格式: https://xxx.feishu.cn/docx/xxxxx 或 /docs/xxxxx
    const url = window.location.href;
    const match = url.match(/\/(docx?|wiki)\/([a-zA-Z0-9_-]+)/);

    if (match && match[2]) {
        return match[2];
    }

    return null;
}

// 页面加载完成后的初始化
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        console.log('文档加载完成');
    });
} else {
    console.log('文档已加载');
}
