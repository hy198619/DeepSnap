// ============================================================
// DeepSnap v1.4 — Chrome Extension for DeepSeek Chat Screenshots
// 适配 2025-2026 版 DeepSeek 网页结构
// ============================================================

const selectedMessages = new Set();
let screenshotButton = null;

// ----- 新版 DeepSeek CSS 选择器 -----
// .ds-message           — 消息气泡（用户和 AI 通用，ds- 前缀是设计系统组件，较稳定）
// ._9663006._2c189bc    — 用户消息外层容器（气泡 + 操作按钮行）
// ._4f9bf79             — AI 回复外层容器（思考过程 + 回答正文）
// .ds-markdown          — AI 回答的 markdown 正文区域
// .e1675d8b             — 深度思考内容展开区
// .ds-virtual-list-visible-items — 对话列表的可见项容器

function handleMessageClick(e) {
    // 如果点击的是截图按钮本身，不处理
    if (e.target.closest('.screenshot-button')) return;

    // 以 .ds-message 为锚点 — 最稳定的消息气泡选择器
    // 先往上找（点在气泡内部的情况）
    let messageBubble = e.target.closest('.ds-message');

    // 如果往上没找到，可能点在了外层容器上（_9663006 / _4f9bf79），
    // .ds-message 是子元素而非父元素，closest() 找不到，需要往下找
    if (!messageBubble) {
        const outerWrapper = e.target.closest('._9663006') || e.target.closest('._4f9bf79');
        if (outerWrapper) {
            messageBubble = outerWrapper.querySelector('.ds-message');
        }
    }

    if (!messageBubble) return;

    // 往上找到完整的消息外层容器
    // 用户消息：_9663006 包含气泡 + 复制/分享按钮行
    // AI 回复：_4f9bf79 包含思考过程 + 回答正文
    const fullMessageBlock =
        messageBubble.closest('._9663006') ||   // 用户消息
        messageBubble.closest('._4f9bf79') ||   // AI 回复
        messageBubble;                           // 兜底：消息气泡本身

    // 切换选中状态
    if (fullMessageBlock.classList.contains('message-selected')) {
        fullMessageBlock.classList.remove('message-selected');
        selectedMessages.delete(fullMessageBlock);
    } else {
        fullMessageBlock.classList.add('message-selected');
        selectedMessages.add(fullMessageBlock);
    }

    updateScreenshotButton();
}

function updateScreenshotButton() {
    if (!screenshotButton) {
        createScreenshotButton();
    }
    if (selectedMessages.size > 0) {
        screenshotButton.style.setProperty('display', 'block', 'important');
    } else {
        screenshotButton.style.setProperty('display', 'none', 'important');
    }
}

function createScreenshotButton() {
    screenshotButton = document.createElement('button');
    screenshotButton.className = 'screenshot-button';
    screenshotButton.textContent = '截图 (' + selectedMessages.size + ')';
    screenshotButton.style.setProperty('display', 'none', 'important');
    screenshotButton.addEventListener('click', captureSelectedMessages);
    document.body.appendChild(screenshotButton);
}

// ----- 初始化 -----

function init() {
    document.removeEventListener('click', handleMessageClick, true);
    document.addEventListener('click', handleMessageClick, true); // capture phase: 在 DeepSeek 拦截之前捕获

    if (!document.querySelector('.screenshot-button')) {
        createScreenshotButton();
    }

    console.log('DeepSnap: 初始化完成，监听消息点击');
}

// 监听 DOM 变化，检测对话区域是否加载
const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
        if (mutation.addedNodes.length) {
            const messages =
                document.querySelector('.ds-virtual-list-visible-items') ||
                document.querySelector('._4f9bf79') ||
                document.querySelector('.ds-message');

            if (messages && !document.querySelector('.screenshot-button')) {
                console.log('DeepSnap: 检测到对话内容，初始化插件…');
                init();
                break;
            }
        }
    }
});

observer.observe(document.body, { childList: true, subtree: true });

// ----- Chrome Runtime Message -----

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'toggleScreenshot') {
        try {
            if (!screenshotButton) {
                init();
                setTimeout(() => handleToggleScreenshot(sendResponse), 100);
            } else {
                handleToggleScreenshot(sendResponse);
            }
        } catch (error) {
            console.error('DeepSnap: 处理截图命令出错:', error);
            sendResponse({ success: false, error: error.message });
        }
    }
    return true; // 保持异步通道
});

function handleToggleScreenshot(sendResponse) {
    if (selectedMessages.size > 0) {
        captureSelectedMessages();
        sendResponse({ success: true });
    } else {
        alert('请先在对话中点击要截图的消息气泡（支持多选）');
        sendResponse({ success: false, reason: 'no_selection' });
    }
}

// 页面加载完成后初始化
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}

// ----- 截图核心逻辑 -----

async function captureSelectedMessages() {
    if (selectedMessages.size === 0) return;

    try {
        const originalScroll = window.scrollY;
        const screenshots = [];

        console.log('DeepSnap: 开始截图，已选', selectedMessages.size, '条消息');

        // 按页面位置排序
        const sortedMessages = Array.from(selectedMessages).sort((a, b) => {
            const rectA = a.getBoundingClientRect();
            const rectB = b.getBoundingClientRect();
            return (rectA.top + window.scrollY) - (rectB.top + window.scrollY);
        });

        // 临时移除选中样式
        sortedMessages.forEach(msg => msg.classList.remove('message-selected'));
        await new Promise(resolve => setTimeout(resolve, 50));

        for (const msg of sortedMessages) {
            try {
                const canvas = await captureSingleMessage(msg);
                if (canvas) screenshots.push(canvas);
            } catch (error) {
                console.error('DeepSnap: 截取单条消息失败:', error);
            }
        }

        // 恢复状态
        window.scrollTo(0, originalScroll);
        sortedMessages.forEach(msg => msg.classList.add('message-selected'));

        if (screenshots.length === 0) {
            throw new Error('没有成功截取任何内容');
        }

        // 拼接最终图片
        const finalCanvas = document.createElement('canvas');
        const ctx = finalCanvas.getContext('2d');

        const padding = 30;
        const totalHeight = screenshots.reduce((sum, c) => sum + c.height + padding, 0);
        const maxWidth = Math.max(...screenshots.map(c => c.width));
        const marginX = 40;
        const marginY = 40;

        finalCanvas.width = maxWidth + marginX * 2;
        finalCanvas.height = totalHeight + marginY * 2;

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, finalCanvas.width, finalCanvas.height);

        let y = marginY;
        for (const canvas of screenshots) {
            ctx.shadowColor = 'rgba(0, 0, 0, 0.08)';
            ctx.shadowBlur = 15;
            ctx.shadowOffsetX = 0;
            ctx.shadowOffsetY = 2;

            const x = marginX + (maxWidth - canvas.width) / 2;
            ctx.drawImage(canvas, x, y);

            ctx.shadowColor = 'transparent';
            ctx.shadowBlur = 0;
            ctx.shadowOffsetX = 0;
            ctx.shadowOffsetY = 0;

            y += canvas.height + padding;
        }

        // 下载
        const link = document.createElement('a');
        link.download = 'deepsnap-' + new Date().getTime() + '.png';
        link.href = finalCanvas.toDataURL('image/png');
        link.click();

        // 清理
        selectedMessages.forEach(m => m.classList.remove('message-selected'));
        selectedMessages.clear();
        screenshotButton.style.setProperty('display', 'none', 'important');

    } catch (error) {
        console.error('DeepSnap: 截图失败:', error);
        // 恢复选中状态
        try {
            sortedMessages?.forEach(msg => msg.classList.add('message-selected'));
        } catch (e) { /* ignore */ }

        alert('截图失败：' + (error.message || '请重试'));
    }
}

// ----- html2canvas 封装（统一处理代码块渲染问题）-----

function getCaptureOptions() {
    return {
        scale: 2,
        useCORS: true,
        logging: false,
        allowTaint: true,
        backgroundColor: '#ffffff',
        onclone: function(clonedDoc) {
            // 修复 html2canvas 对 <pre>/<code> 的渲染 bug：
            // 强制 overflow: visible 和 white-space: pre-wrap，
            // 确保代码块完整显示不被裁剪
            clonedDoc.querySelectorAll('pre, code').forEach(function(el) {
                el.style.overflow = 'visible';
                el.style.overflowX = 'visible';
                el.style.overflowY = 'visible';
                el.style.whiteSpace = 'pre-wrap';
                el.style.maxHeight = 'none';
                el.style.height = 'auto';
                el.style.width = 'auto';
            });
        }
    };
}

// 截取单条消息（用户问题 或 AI 回答）
async function captureSingleMessage(msg) {
    return await html2canvas(msg, getCaptureOptions());
}
