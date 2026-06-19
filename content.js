// 存储选中的消息元素
const selectedMessages = new Set();
let screenshotButton = null;

// 安全地检查元素的className是否包含指定的字符串
function safeClassNameIncludes(element, className) {
    if (!element || !className) return false;
    
    // 使用classList API (最安全的方式)
    if (element.classList && element.classList.contains(className)) {
        return true;
    }
    
    // 检查className属性
    if (typeof element.className === 'string') {
        return element.className.includes(className);
    } else if (element.className && typeof element.className.baseVal === 'string') {
        // SVG元素的特殊处理
        return element.className.baseVal.includes(className);
    }
    
    return false;
}

// 处理消息点击事件
function handleMessageClick(e) {
    // 更新选择器以匹配 Deepseek 的消息结构 (包含新的选择器)
    const messageContainer = e.target.closest('.f9bf7997') || // 旧版匹配整个消息块
                           e.target.closest('.fbb737a4') || // 旧版匹配消息文本容器
                           e.target.closest('[class^="message_item"]') || // 新版消息容器
                           e.target.closest('[class^="markdown_content"]') || // 新版内容容器
                           e.target.closest('[class*="message-content"]') || // 备用选择器
                           e.target.closest('.ds-markdown') || // DeepSeek回答容器
                           e.target.closest('.ba94db8a') || // DeepSeek深度思考段落
                           e.target.closest('.e1675d8b') || // DeepSeek深度思考容器
                           e.target.closest('._4f9bf79') || // DeepSeek深度思考外层容器（包含logo）
                           e.target.closest('.ds-markdown-paragraph'); // DeepSeek回答段落
                           
    if (!messageContainer) return;
    
    // 使用点击的消息容器作为完整消息块 (添加新选择器)
    const fullMessageBlock = messageContainer.closest('.f9bf7997') || 
                           messageContainer.closest('[class^="message_item"]') || 
                           messageContainer.closest('[class*="message-content"]') || 
                           messageContainer.closest('.ds-markdown') || 
                           messageContainer.closest('.e1675d8b') ||
                           messageContainer.closest('._4f9bf79') || // DeepSeek深度思考外层容器
                           messageContainer.closest('.ds-markdown--block') ||
                           messageContainer;
    
    // 切换选中状态
    if (fullMessageBlock.classList.contains('message-selected')) {
        fullMessageBlock.classList.remove('message-selected');
        selectedMessages.delete(fullMessageBlock);
    } else {
        fullMessageBlock.classList.add('message-selected');
        selectedMessages.add(fullMessageBlock);
    }
    
    // 更新截图按钮显示状态
    updateScreenshotButton();
}

// 更新截图按钮的显示状态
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

// 创建截图按钮
function createScreenshotButton() {
    screenshotButton = document.createElement('button');
    screenshotButton.className = 'screenshot-button';
    screenshotButton.textContent = '截图';
    screenshotButton.style.setProperty('display', 'none', 'important');
    screenshotButton.addEventListener('click', captureSelectedMessages);
    document.body.appendChild(screenshotButton);
}

// 修改初始化函数
function init() {
    // 移除可能存在的旧事件监听器
    document.removeEventListener('click', handleMessageClick);
    
    // 添加新的事件监听器
    document.addEventListener('click', handleMessageClick);
    
    // 创建截图按钮（如果不存在）
    if (!document.querySelector('.screenshot-button')) {
        createScreenshotButton();
    }
    
    console.log('初始化完成');
}

// 修改观察器的配置
const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
        if (mutation.addedNodes.length) {
            // 更新对话容器选择器
            const messages = document.querySelector('.dad65929') ||  // 旧版对话容器 
                            document.querySelector('[class^="chat-main"]') || // 新版主聊天区域
                            document.querySelector('[class*="conversation-container"]') || // 备用选择器
                            document.querySelector('.ds-markdown--block') || // DeepSeek回答容器
                            document.querySelector('.e1675d8b'); // DeepSeek深度思考容器
                            
            if (messages && !document.querySelector('.screenshot-button')) {
                console.log('检测到对话容器，初始化插件...');
                init();
                break;
            }
        }
    }
});

// 立即注册消息监听器，不依赖于DOM是否已加载完成
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log('收到消息:', request);
    
    // 确保只处理我们关心的消息类型
    if (request.action === "toggleScreenshot") {
        try {
            // 如果还没有初始化，先初始化
            if (!screenshotButton) {
                console.log('插件尚未初始化，正在初始化...');
                init();
                // 延迟回应，确保初始化完成
                setTimeout(() => {
                    handleToggleScreenshot(sendResponse);
                }, 100);
            } else {
                handleToggleScreenshot(sendResponse);
            }
        } catch (error) {
            console.error('处理截图命令时出错:', error);
            sendResponse({ success: false, error: error.message });
        }
    }
    
    // 这个return true很重要，它告诉Chrome我们会异步发送响应
    return true;
});

// 抽取处理截图命令的逻辑，便于复用
function handleToggleScreenshot(sendResponse) {
    // 如果已经选择了消息，触发截图功能
    if (selectedMessages.size > 0) {
        captureSelectedMessages();
        sendResponse({ success: true });
    } else {
        // 提示用户先选择消息
        alert("请先点击选择要截图的对话消息");
        sendResponse({ success: false, reason: "no_selection" });
    }
}

// 等待 DOM 加载完成后再初始化，但消息监听器已提前注册
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}

async function captureSelectedMessages() {
    if (selectedMessages.size === 0) return;
    
    try {
        // 保存原始滚动位置
        const originalScroll = window.scrollY;
        const screenshots = [];
        
        console.log('开始截图处理，选中消息数量:', selectedMessages.size);
        
        // 转换 Set 为数组并按照在页面中的位置排序
        const sortedMessages = Array.from(selectedMessages).sort((a, b) => {
            const rectA = a.getBoundingClientRect();
            const rectB = b.getBoundingClientRect();
            return (rectA.top + window.scrollY) - (rectB.top + window.scrollY);
        });
        
        // 临时移除选中状态的样式
        const selectedClass = 'message-selected';
        sortedMessages.forEach(msg => msg.classList.remove(selectedClass));
        
        // 等待样式更新
        await new Promise(resolve => setTimeout(resolve, 50));
        
        for (const msg of sortedMessages) {
            try {
                // 检查当前消息是否是完整的深度思考容器或者包含DeepSeek logo
                const isFullDeepThinkingContainer = msg.classList.contains('_4f9bf79') || 
                                                   msg.querySelector('._4f9bf79') || 
                                                   msg.querySelector('._7eb2358');
                
                // 如果是完整容器，直接截取整个元素
                if (isFullDeepThinkingContainer) {
                    console.log('直接截取整个深度思考容器（包含logo）');
                    
                    // 扩大宽度以确保完全捕获
                    const rect = msg.getBoundingClientRect();
                    const canvas = await html2canvas(msg, {
                        scale: 2,
                        useCORS: true,
                        logging: false,
                        allowTaint: true,
                        backgroundColor: '#ffffff',
                        width: rect.width + 50, // 增加宽度确保logo完全显示
                        height: rect.height
                    });
                    
                    screenshots.push(canvas);
                    continue;
                }
                
                // 查找消息是否有相关的深度思考标题部分
                const deepThinkingHeader = findDeepThinkingHeader(msg);
                
                // 如果找到了完整的深度思考容器，直接截取整个容器
                if (deepThinkingHeader && deepThinkingHeader.classList.contains('_4f9bf79')) {
                    console.log('找到完整深度思考容器，整体截取');
                    
                    // 先截取深度思考容器
                    const headerRect = deepThinkingHeader.getBoundingClientRect();
                    const headerCanvas = await html2canvas(deepThinkingHeader, {
                        scale: 2,
                        useCORS: true,
                        logging: false,
                        allowTaint: true,
                        backgroundColor: '#ffffff',
                        width: headerRect.width + 50 // 增加宽度确保logo完全显示
                    });
                    
                    // 截取消息内容
                    const msgRect = msg.getBoundingClientRect();
                    const messageCanvas = await html2canvas(msg, {
                        scale: 2,
                        useCORS: true,
                        logging: false,
                        allowTaint: true,
                        backgroundColor: '#ffffff'
                    });
                    
                    // 合并画布
                    const combinedCanvas = document.createElement('canvas');
                    const ctx = combinedCanvas.getContext('2d');
                    combinedCanvas.width = Math.max(headerCanvas.width, messageCanvas.width);
                    combinedCanvas.height = headerCanvas.height + messageCanvas.height + 8;
                    
                    ctx.fillStyle = '#ffffff';
                    ctx.fillRect(0, 0, combinedCanvas.width, combinedCanvas.height);
                    
                    ctx.drawImage(headerCanvas, 0, 0);
                    ctx.drawImage(messageCanvas, 0, headerCanvas.height + 8);
                    
                    screenshots.push(combinedCanvas);
                    continue;
                }

                // 如果找到深度思考标题，但不是完整容器，尝试直接截取页面上的元素
                if (deepThinkingHeader) {
                    try {
                        console.log('找到部分深度思考标题，尝试直接截取');
                        
                        // 单独截取标题，宽度足够
                        const headerRect = deepThinkingHeader.getBoundingClientRect();
                        const headerCanvas = await html2canvas(deepThinkingHeader, {
                            scale: 2,
                            useCORS: true,
                            logging: false,
                            allowTaint: true,
                            backgroundColor: null,
                            width: headerRect.width + 100  // 大幅增加宽度
                        });
                        
                        // 单独截取消息
                        const messageCanvas = await html2canvas(msg, {
                            scale: 2,
                            useCORS: true,
                            logging: false,
                            allowTaint: true,
                            backgroundColor: '#ffffff'
                        });
                        
                        // 合并两个canvas
                        const combinedCanvas = document.createElement('canvas');
                        const ctx = combinedCanvas.getContext('2d');
                        
                        combinedCanvas.width = Math.max(messageCanvas.width, headerCanvas.width);
                        combinedCanvas.height = headerCanvas.height + messageCanvas.height + 8;
                        
                        ctx.fillStyle = '#ffffff';
                        ctx.fillRect(0, 0, combinedCanvas.width, combinedCanvas.height);
                        
                        ctx.drawImage(headerCanvas, 0, 0);
                        ctx.drawImage(messageCanvas, 0, headerCanvas.height + 8);
                        
                        screenshots.push(combinedCanvas);
                        continue;
                    } catch (directCaptureError) {
                        console.error('直接截取失败，尝试使用备用方法:', directCaptureError);
                    }
                    
                    // 如果直接截取失败，使用备用方法
                    console.log('尝试使用备用截图方法');
                    
                    // 获取原始元素的尺寸和位置
                    const headerRect = deepThinkingHeader.getBoundingClientRect();
                    const msgRect = msg.getBoundingClientRect();
                    
                    // 尝试直接截取原始DOM的两部分内容
                    const fullWidth = Math.max(headerRect.width, msgRect.width);
                    
                    // 创建一个包装器元素
                    const wrapper = document.createElement('div');
                    wrapper.style.position = 'absolute';
                    wrapper.style.left = '-9999px';
                    wrapper.style.top = '0';
                    wrapper.style.backgroundColor = '#ffffff';
                    wrapper.style.padding = '0';
                    wrapper.style.width = `${fullWidth + 100}px`; // 大幅增加宽度
                    document.body.appendChild(wrapper);
                    
                    try {
                        // 回退到克隆方式
                        // 克隆标题和消息元素
                        const headerClone = deepThinkingHeader.cloneNode(true);
                        const messageClone = msg.cloneNode(true);
                        
                        // 保留原始样式
                        const headerComputedStyle = window.getComputedStyle(deepThinkingHeader);
                        const msgComputedStyle = window.getComputedStyle(msg);
                        
                        // 放置在外部的容器，确保有足够的空间显示logo
                        const outerContainer = document.createElement('div');
                        outerContainer.style.paddingLeft = '100px'; // 给左侧logo留出更多空间
                        outerContainer.style.position = 'relative';
                        
                        // 应用计算样式
                        headerClone.style.width = `${headerRect.width + 100}px`; // 大幅增加宽度
                        headerClone.style.backgroundColor = headerComputedStyle.backgroundColor;
                        headerClone.style.color = headerComputedStyle.color;
                        headerClone.style.padding = headerComputedStyle.padding;
                        headerClone.style.margin = '0';
                        headerClone.style.borderRadius = headerComputedStyle.borderRadius;
                        headerClone.style.display = 'block';
                        headerClone.style.position = 'relative';
                        
                        messageClone.style.width = `${msgRect.width}px`;
                        messageClone.style.backgroundColor = msgComputedStyle.backgroundColor;
                        messageClone.style.color = msgComputedStyle.color;
                        messageClone.style.padding = msgComputedStyle.padding;
                        messageClone.style.margin = '0';
                        messageClone.style.marginTop = '8px';
                        messageClone.style.display = 'block';
                        
                        // 添加到包装器
                        outerContainer.appendChild(headerClone);
                        outerContainer.appendChild(messageClone);
                        wrapper.appendChild(outerContainer);
                        
                        // 直接截取整个包装器
                        const canvas = await html2canvas(wrapper, {
                            scale: 2,
                            useCORS: true,
                            logging: false,
                            allowTaint: true,
                            backgroundColor: '#ffffff'
                        });
                        
                        screenshots.push(canvas);
                    } catch (error) {
                        console.error('组合截图失败，尝试单独截图:', error);
                        
                        // 回退方案：单独截取两部分然后合并
                        try {
                            // 截图范围扩大，确保捕获到左侧logo
                            const headerOptions = {
                                scale: 2,
                                useCORS: true,
                                logging: false,
                                allowTaint: true,
                                backgroundColor: null, // 使用透明背景
                                width: headerRect.width + 100, // 大幅增加宽度
                                height: headerRect.height
                            };
                            
                            // 单独截取标题
                            const headerCanvas = await html2canvas(deepThinkingHeader, headerOptions);
                            
                            // 单独截取消息
                            const messageCanvas = await html2canvas(msg, {
                                scale: 2,
                                useCORS: true,
                                logging: false,
                                allowTaint: true,
                                backgroundColor: '#ffffff'
                            });
                            
                            // 合并两个canvas
                            const combinedCanvas = document.createElement('canvas');
                            const ctx = combinedCanvas.getContext('2d');
                            
                            // 设置合并画布的尺寸
                            combinedCanvas.width = Math.max(messageCanvas.width, headerCanvas.width);
                            combinedCanvas.height = headerCanvas.height + messageCanvas.height + 8; // 8px间距
                            
                            // 填充白色背景
                            ctx.fillStyle = '#ffffff';
                            ctx.fillRect(0, 0, combinedCanvas.width, combinedCanvas.height);
                            
                            // 绘制标题和内容
                            ctx.drawImage(headerCanvas, 0, 0);
                            ctx.drawImage(messageCanvas, 0, headerCanvas.height + 8);
                            
                            screenshots.push(combinedCanvas);
                        } catch (e) {
                            console.error('回退截图也失败了:', e);
                            throw e;
                        }
                    } finally {
                        // 清理
                        document.body.removeChild(wrapper);
                    }
                } else {
                    // 仅截取消息本身
                    const rect = msg.getBoundingClientRect();
                    const canvas = await html2canvas(msg, {
                        scale: 2,
                        useCORS: true,
                        logging: false,
                        allowTaint: true,
                        backgroundColor: '#ffffff',
                        height: rect.height,
                        width: rect.width
                    });
                    
                    screenshots.push(canvas);
                }
            } catch (error) {
                console.error('截图单个元素失败:', error);
            }
        }
        
        // 恢复原始滚动位置和选中状态
        window.scrollTo(0, originalScroll);
        sortedMessages.forEach(msg => msg.classList.add(selectedClass));
        
        if (screenshots.length === 0) {
            throw new Error('没有成功截取任何内容');
        }
        
        // 创建最终画布
        const finalCanvas = document.createElement('canvas');
        const ctx = finalCanvas.getContext('2d');
        
        // 计算总高度（包括间距）
        const padding = 30; // 增加间距
        const totalHeight = screenshots.reduce((sum, canvas) => sum + canvas.height + padding, 0);
        const maxWidth = Math.max(...screenshots.map(canvas => canvas.width));
        
        // 添加额外的边距
        const marginX = 40; // 左右边距
        const marginY = 40; // 上下边距
        
        finalCanvas.width = maxWidth + marginX * 2;
        finalCanvas.height = totalHeight + marginY * 2;
        
        // 填充白色背景
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, finalCanvas.width, finalCanvas.height);
        
        // 绘制所有截图
        let y = marginY; // 从上边距开始
        for (const canvas of screenshots) {
            // 绘制轻微阴影
            ctx.shadowColor = 'rgba(0, 0, 0, 0.08)';
            ctx.shadowBlur = 15;
            ctx.shadowOffsetX = 0;
            ctx.shadowOffsetY = 2;
            
            const x = marginX + (maxWidth - canvas.width) / 2;
            ctx.drawImage(canvas, x, y);
            
            // 重置阴影
            ctx.shadowColor = 'transparent';
            ctx.shadowBlur = 0;
            ctx.shadowOffsetX = 0;
            ctx.shadowOffsetY = 0;
            
            y += canvas.height + padding;
        }
        
        // 下载图片
        const link = document.createElement('a');
        link.download = `deepsnap-${new Date().getTime()}.png`;
        link.href = finalCanvas.toDataURL('image/png');
        link.click();
        
        // 清理选中状态
        selectedMessages.forEach(msg => msg.classList.remove(selectedClass));
        selectedMessages.clear();
        screenshotButton.style.setProperty('display', 'none', 'important');
        
    } catch (error) {
        console.error('截图失败:', error);
        // 提供更详细的错误信息
        let errorMessage = '截图失败，请重试';
        
        if (error instanceof TypeError && error.message.includes('is not a function')) {
            errorMessage = '截图处理错误：DOM元素属性类型不匹配';
        } else if (error instanceof Error) {
            errorMessage = `截图失败：${error.message}`;
        }
        
        // 恢复选中状态，防止界面出错
        try {
            const selectedClass = 'message-selected';
            selectedMessages.forEach(msg => msg.classList.add(selectedClass));
        } catch (e) {
            console.error('恢复选中状态失败:', e);
        }
        
        // 向用户显示错误
        alert(errorMessage);
    }
}

// 查找消息相关的深度思考标题
function findDeepThinkingHeader(messageElement) {
    // 首先尝试查找包含完整深度思考的父容器（包括deepseek logo和深度思考logo）
    if (messageElement.classList.contains('_4f9bf79') || messageElement.closest('._4f9bf79')) {
        return null; // 如果已经是完整容器，不需要单独查找header
    }
    
    // 检查是否有深度思考的顶层容器在附近
    const fullDeepThinkingContainer = messageElement.previousElementSibling;
    if (fullDeepThinkingContainer && fullDeepThinkingContainer.classList.contains('_4f9bf79')) {
        return fullDeepThinkingContainer; // 返回整个容器而不是仅仅返回标题
    }
    
    // 首先检查前一个兄弟元素
    let header = messageElement.previousElementSibling;
    
    // 检查是否是深度思考标题
    if (header && isDeepThinkingHeader(header)) {
        return header;
    }
    
    // 如果没有找到，检查父元素的前一个子元素
    const parent = messageElement.parentElement;
    if (parent) {
        const children = Array.from(parent.children);
        const index = children.indexOf(messageElement);
        
        if (index > 0) {
            const previousSibling = children[index - 1];
            if (isDeepThinkingHeader(previousSibling)) {
                return previousSibling;
            }
        }
        
        // 检查父元素是否包含深度思考标题
        const headerInParent = parent.querySelector('[class*="_58a6d71"], [class*="_19db599"], [class*="_7580acb"], [class*="_54f4262"]');
        if (headerInParent) {
            // 寻找包含这个header的直接子元素
            for (const child of children) {
                if (child !== messageElement && child.contains(headerInParent)) {
                    return child;
                }
            }
        }
    }
    
    return null;
}

// 检查元素是否是深度思考标题
function isDeepThinkingHeader(element) {
    if (!element) return false;
    
    // 检查是否是完整的深度思考容器
    if (element.classList.contains('_4f9bf79')) {
        return true;
    }
    
    // 检查类名
    if (element.className && 
        (element.className.includes('_58a6d71') || 
         element.className.includes('_19db599') || 
         element.className.includes('_7580acb') || 
         element.className.includes('_54f4262'))) {
        return true;
    }
    
    // 检查内容
    if (element.textContent && 
        (element.textContent.includes('深度思考') || 
         element.textContent.includes('已思考') || 
         element.textContent.includes('用时'))) {
        return true;
    }
    
    // 检查是否包含SVG
    if (element.querySelector('svg')) {
        return true;
    }
    
    return false;
}