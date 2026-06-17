/**
 * Background Service Worker
 * 职责：右键菜单 + content→sidepanel 消息中继 + badge 状态
 * 沿用 HVE service-worker.js 的中继模式（content→runtime→重广播→sidepanel）
 */

// ---- 右键菜单注册 ----
// 注：内置模版的种入在 sidepanel 首次启动时做（builtin.js 依赖 window，
//     service worker 环境没有 window），见 sidepanel/panel.js
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'mpp-grab-selection',
    title: '发送到公众号渲染器（选区）',
    contexts: ['selection']
  });
  chrome.contextMenus.create({
    id: 'mpp-grab-page',
    title: '发送到公众号渲染器（正文）',
    contexts: ['page']
  });
});

// ---- 右键点击：注入 grabber（如未注入）并触发抓取 ----
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab || !tab.id) return;
  const grabSelection = info.menuItemId === 'mpp-grab-selection';
  const grabPage = info.menuItemId === 'mpp-grab-page';
  if (!grabSelection && !grabPage) return;

  // 打开侧边栏（需要用户手势，右键点击算手势）
  try { await chrome.sidePanel.open({ tabId: tab.id }); } catch (e) { /* ignore */ }

  try {
    await chrome.tabs.sendMessage(tab.id, {
      type: 'MPP_GRAB_REQUEST',
      mode: grabSelection ? 'selection' : 'page'
    });
  } catch (e) {
    // grabber 可能未注入（被页面 CSP 拦截等），手动注入后重试
    try {
      await chrome.scripting.insertCSS({ target: { tabId: tab.id }, files: ['styles/inject.css'] });
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content/grabber.js'] });
      await new Promise((r) => setTimeout(r, 200));
      await chrome.tabs.sendMessage(tab.id, {
        type: 'MPP_GRAB_REQUEST',
        mode: grabSelection ? 'selection' : 'page'
      });
    } catch (err) {
      console.error('[MPP] 抓取注入失败:', err);
    }
  }
});

// ---- 消息中继（content → sidepanel）----
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // 状态变更 → 更新 badge
  if (message.type === 'MPP_STATE_CHANGED') {
    if (sender.tab) {
      const text = message.active ? 'ON' : '';
      const color = message.active ? '#22c55e' : '#94a3b8';
      chrome.action.setBadgeText({ text, tabId: sender.tab.id });
      chrome.action.setBadgeBackgroundColor({ color, tabId: sender.tab.id });
    }
    return false;
  }

  // sidepanel 请求打开（占位，目前通过右键触发）
  if (message.type === 'MPP_OPEN_SIDEPANEL') {
    if (sender.tab) chrome.sidePanel.open({ tabId: sender.tab.id }).catch(() => {});
    return false;
  }

  // content → sidepanel：抓取/抽取结果回传（重广播，sidepanel 才能收到）
  // 注：sidepanel 的仿刻流程直接注入 extractor 并发送 MPP_EXTRACT_RUN，
  //     extractor 处理后把 MPP_TEMPLATE_EXTRACTED 经这里中继回 sidepanel
  if (
    message.type === 'MPP_TEMPLATE_EXTRACTED' ||
    message.type === 'MPP_CONTENT_GRABBED' ||
    message.type === 'MPP_EXTRACT_FAILED'
  ) {
    chrome.runtime.sendMessage(message).catch(() => {
      // sidepanel 可能未打开，忽略
    });
    return false;
  }

  return false;
});
