chrome.action.onClicked.addListener((tab) => {
  if (tab.url && tab.url.includes('chat.deepseek.com')) {
    // 使用 try-catch 捕获可能的错误
    try {
      // 检查标签页是否已完成加载
      if (tab.status === 'complete') {
        // 添加更强大的错误处理回调函数
        chrome.tabs.sendMessage(tab.id, { action: "toggleScreenshot" }, (response) => {
          if (chrome.runtime.lastError) {
            // 忽略错误，防止在控制台显示
            console.log("消息发送失败，可能是content script尚未准备好：", chrome.runtime.lastError.message);
            
            // 可以尝试向用户显示通知而不是控制台日志
            // chrome.notifications.create({
            //   type: 'basic',
            //   iconUrl: 'icon128.png',
            //   title: 'DeepSnap提示',
            //   message: '请确保页面已完全加载，然后再次尝试'
            // });
          }
        });
      } else {
        // 页面未完全加载，可以提示用户等待
        console.log("页面尚未完全加载，请稍后再试");
      }
    } catch (error) {
      console.log("发送消息时出错：", error);
      // 防止未捕获的promise错误
      return false;
    }
  } else {
    // 不在目标页面上，只更新图标
    chrome.action.setIcon({
      path: {
        "48": "icon48.png",
        "128": "icon128.png"
      },
      tabId: tab.id
    });
  }
  
  // 返回true保持消息通道打开
  return true;
}); 