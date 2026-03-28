// background.js - 后台脚本

console.log('AI 写作助手 - Background Script 已加载');

// 点击插件图标时打开侧边栏
chrome.action.onClicked.addListener((tab) => {
    chrome.sidePanel.open({ windowId: tab.windowId });
});

// 监听插件安装事件
chrome.runtime.onInstalled.addListener((details) => {
    if (details.reason === 'install') {
        console.log('插件已安装');
        // 打开设置页面
        chrome.runtime.openOptionsPage();
    } else if (details.reason === 'update') {
        console.log('插件已更新');
    }
});

// 监听来自 content script 或 popup 的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log('收到消息:', request);

    // 这里可以处理一些后台任务
    // 例如：缓存数据、定时任务等

    sendResponse({ received: true });
});

// 监听标签页更新
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    // 当标签页加载完成且是飞书文档页面时
    if (changeInfo.status === 'complete' && tab.url) {
        if (tab.url.includes('feishu.cn') || tab.url.includes('larksuite.com')) {
            console.log('检测到飞书文档页面:', tab.url);
            // 可以在这里做一些初始化工作
        }
    }
});
