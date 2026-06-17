/**
 * Popup 弹出面板逻辑
 * 唯一动作：打开侧边栏（在当前活动 tab）
 */
(function () {
  const btn = document.getElementById('btn-open-panel');
  btn.addEventListener('click', async () => {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab) {
        await chrome.sidePanel.open({ tabId: tab.id });
        window.close();
      }
    } catch (e) {
      // 某些页面无法打开 sidePanel（如 chrome://），给个提示
      btn.querySelector('span').textContent = '请在普通网页上使用';
      console.warn('[MPP] 打开侧边栏失败:', e);
    }
  });
})();
