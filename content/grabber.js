/**
 * 模块C：右键抓取选区/页面正文富文本
 * 注入到 <all_urls>，接收来自 background 的 MPP_GRAB_REQUEST
 *
 * 触发：用户右键 → 「发送到公众号渲染器（选区/正文）」
 * 输出：chrome.runtime.sendMessage({ type: 'MPP_CONTENT_GRABBED', html, title })
 */
(function () {
  // 防止重复绑定
  if (window.__MPP_GRABBER_BOUND__) return;
  window.__MPP_GRABBER_BOUND__ = true;

  if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
      if (msg.type !== 'MPP_GRAB_REQUEST') return;
      try {
        const result = msg.mode === 'selection'
          ? grabSelection()
          : grabPageMain();
        if (result.html) {
          chrome.runtime?.sendMessage({
            type: 'MPP_CONTENT_GRABBED',
            html: result.html,
            title: result.title || document.title || ''
          });
          sendResponse({ ok: true });
          flashToast(result.html.length);
        } else {
          // 抓取为空：回传空内容 + 原因，让 sidepanel 能给用户反馈
          chrome.runtime?.sendMessage({
            type: 'MPP_CONTENT_GRABBED',
            html: '',
            emptyReason: result.reason || 'empty'
          });
          sendResponse({ ok: false, reason: result.reason });
        }
      } catch (e) {
        chrome.runtime?.sendMessage({
          type: 'MPP_CONTENT_GRABBED',
          html: '',
          error: String(e)
        });
      }
      return true;
    });
  }

  /** 抓选区 → HTML 片段（保留 inline style） */
  function grabSelection() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
      return { html: '', reason: 'no-selection' };
    }
    const range = sel.getRangeAt(0);
    const frag = range.cloneContents();
    const wrap = document.createElement('div');
    wrap.appendChild(frag);
    cleanForPublish(wrap);
    return { html: wrap.innerHTML, title: document.title };
  }

  /** 抓页面正文（readability 启发式：article > main > 最长文本块） */
  function grabPageMain() {
    const candidates = [
      'article',
      'main',
      '[role="main"]',
      '.article-content',
      '.post-content',
      '.markdown-body',
      '.prose',
      '#content',
      '.content'
    ];
    let best = null;
    for (const sel of candidates) {
      const el = document.querySelector(sel);
      if (el && el.innerText && el.innerText.trim().length > 200) {
        best = el; break;
      }
    }
    if (!best) {
      // 退化：找文本最长的 div
      const divs = Array.from(document.querySelectorAll('div,section'));
      best = divs.reduce((a, b) => {
        const la = a ? (a.innerText || '').length : 0;
        const lb = (b.innerText || '').length;
        return lb > la ? b : a;
      }, null);
    }
    if (!best) return { html: '', reason: 'no-content' };
    const clone = best.cloneNode(true);
    cleanForPublish(clone);
    return { html: clone.innerHTML, title: document.title };
  }

  /**
   * 清洗抓取到的 DOM，去掉脚本/样式/广告，但保留 inline style
   * （AI 对话页的富文本通常带 inline style，保留即可直接用）
   */
  function cleanForPublish(root) {
    const remove = root.querySelectorAll(
      'script,style,noscript,iframe,svg[aria-hidden],.ad,.ads,ins,nav,footer,header[role="banner"]'
    );
    remove.forEach((el) => el.remove());
    // 去掉事件属性
    root.querySelectorAll('*').forEach((el) => {
      const attrs = Array.from(el.attributes);
      attrs.forEach((a) => {
        if (a.name.startsWith('on')) el.removeAttribute(a.name);
        if (a.name === 'class' || a.name === 'id') el.removeAttribute(a.name);
      });
    });
  }

  /** 抓取成功的轻量提示（注入页面） */
  function flashToast(charCount) {
    const t = document.createElement('div');
    t.setAttribute('data-mpp-editor', 'true');
    t.setAttribute('data-mpp-toast', 'true');
    t.textContent = `已抓取 ${charCount} 字符到渲染器 ✓`;
    document.body.appendChild(t);
    setTimeout(() => t.classList.add('mpp-toast-show'), 10);
    setTimeout(() => {
      t.classList.remove('mpp-toast-show');
      setTimeout(() => t.remove(), 300);
    }, 2200);
  }
})();
