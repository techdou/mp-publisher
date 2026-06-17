/**
 * 侧边栏主逻辑
 * 串联三个模块：渲染（A） / 模版库（B） / 仿刻（B） + 接收模块 C 抓取推送
 *
 * 沿用 HVE panel.js 的 IIFE 模式 + DOM 缓存 + chrome.runtime 消息监听
 */
(function () {
  // ---- DOM 缓存 ----
  const $ = (sel) => document.querySelector(sel);
  const dom = {
    tabs: document.querySelectorAll('.mpp-tab'),
    panels: document.querySelectorAll('.mpp-tab-panel'),
    // 渲染
    inputTypeBtns: document.querySelectorAll('[data-input-type]'),
    input: $('#render-input'),
    templateSelect: $('#render-template'),
    btnRender: $('#btn-render'),
    btnCopy: $('#btn-copy'),
    warnings: $('#render-warnings'),
    previewHost: $('#render-preview-host'),
    // 模版库
    btnRefreshLibrary: $('#btn-refresh-library'),
    libraryList: $('#library-list'),
    // 仿刻
    cloneUrl: $('#clone-url'),
    cloneModeBtns: document.querySelectorAll('[data-clone-mode]'),
    cloneName: $('#clone-name'),
    btnClone: $('#btn-clone'),
    cloneStatus: $('#clone-status'),
    // toast
    toast: $('#mpp-toast')
  };

  // ---- 状态 ----
  const state = {
    activeTab: 'render',
    inputType: 'markdown',
    cloneMode: 'semantic',
    templates: [],          // 全部模版
    currentTemplateId: null,
    lastRenderedHTML: ''    // 最近一次渲染结果（供复制）
  };

  // ==================== 初始化 ====================
  async function init() {
    try {
      await window.MPP_Templates.seedIfNeeded();
      bindEvents();
      bindIncomingMessages();
      await refreshTemplates();
      await loadDraft();
      // 挂载预览容器
      window.MPP_Preview.mount(dom.previewHost);
      showPreviewEmpty();
    } catch (e) {
      console.error('[MPP] 初始化失败:', e);
      // 在面板顶部显示错误，避免白屏无提示
      const err = document.createElement('div');
      err.className = 'mpp-warnings';
      err.style.display = 'block';
      err.style.margin = '12px 16px';
      err.textContent = '初始化失败（可能是 IndexedDB 被禁用）：' + (e.message || e);
      document.body.insertBefore(err, document.body.firstChild);
    }
  }

  // ==================== 事件绑定 ====================
  function bindEvents() {
    // 标签切换
    dom.tabs.forEach((tab) => {
      tab.addEventListener('click', () => switchTab(tab.dataset.tab));
    });

    // 输入类型
    dom.inputTypeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        dom.inputTypeBtns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.inputType = btn.dataset.inputType;
        const ph = state.inputType === 'markdown'
          ? '在此粘贴 Markdown，标题用 ##，代码用 ``` 围栏…'
          : '在此粘贴富文本 HTML（AI 协作产物、网页源码）…';
        dom.input.placeholder = ph;
      });
    });

    // 渲染
    dom.btnRender.addEventListener('click', onRender);
    dom.templateSelect.addEventListener('change', () => {
      state.currentTemplateId = dom.templateSelect.value;
    });

    // 复制
    dom.btnCopy.addEventListener('click', onCopy);

    // 输入变化时自动存草稿（防抖）
    let draftTimer = null;
    dom.input.addEventListener('input', () => {
      clearTimeout(draftTimer);
      draftTimer = setTimeout(saveDraft, 800);
    });

    // 模版库
    dom.btnRefreshLibrary.addEventListener('click', refreshLibraryView);
    dom.libraryList.addEventListener('click', onLibraryClick);

    // 仿刻
    dom.cloneModeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        dom.cloneModeBtns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.cloneMode = btn.dataset.cloneMode;
      });
    });
    dom.btnClone.addEventListener('click', onClone);
  }

  /** 接收来自 content script（经 background 中继）的消息 */
  function bindIncomingMessages() {
    if (typeof chrome === 'undefined' || !chrome.runtime?.onMessage) return;
    chrome.runtime.onMessage.addListener((msg) => {
      // 模块 C：抓取的富文本
      if (msg.type === 'MPP_CONTENT_GRABBED') {
        handleGrabbedContent(msg);
        return false;
      }
      // 模块 B：模版抓取结果
      if (msg.type === 'MPP_TEMPLATE_EXTRACTED') {
        handleExtractedTemplate(msg.template);
        return false;
      }
      if (msg.type === 'MPP_EXTRACT_FAILED') {
        setCloneStatus('抓取失败：' + (msg.error || '未知错误'), 'error');
        return false;
      }
      return false;
    });
  }

  // ==================== 标签切换 ====================
  function switchTab(name) {
    state.activeTab = name;
    dom.tabs.forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
    dom.panels.forEach((p) => p.classList.toggle('active', p.id === 'tab-' + name));
    if (name === 'library') refreshLibraryView();
  }

  // ==================== 模版列表加载 ====================
  async function refreshTemplates() {
    try {
      state.templates = await window.MPP_Templates.list();
      // 填充下拉
      dom.templateSelect.innerHTML = state.templates.map((t) =>
        `<option value="${t.id}">${escapeHtml(t.name)}${t.source === 'builtin' ? '（内置）' : ''}</option>`
      ).join('');
      if (!state.currentTemplateId && state.templates.length) {
        state.currentTemplateId = state.templates[0].id;
        dom.templateSelect.value = state.currentTemplateId;
      }
    } catch (e) {
      console.error('[MPP] 加载模版失败:', e);
    }
  }

  // ==================== 渲染（模块A） ====================
  async function onRender() {
    const source = dom.input.value.trim();
    if (!source) { toast('请先输入内容', 'error'); return; }

    const tpl = state.templates.find((t) => t.id === state.currentTemplateId) || null;
    dom.btnRender.disabled = true;
    dom.btnRender.querySelector('span').textContent = '渲染中…';

    try {
      const result = window.MPP_Engine.render({
        source,
        type: state.inputType,
        template: tpl
      });
      state.lastRenderedHTML = result.html;
      window.MPP_Preview.update(result.html);
      dom.btnCopy.disabled = false;

      // 警告
      if (result.warnings.length) {
        dom.warnings.style.display = 'block';
        dom.warnings.innerHTML = result.warnings.map((w) =>
          `<span class="mpp-warn-item">⚠️ ${escapeHtml(w.message)}</span>`
        ).join('');
      } else {
        dom.warnings.style.display = 'none';
        dom.warnings.innerHTML = '';
      }

      if (result.warnings.length === 0) toast('渲染完成，可一键复制', 'success');
    } catch (e) {
      toast('渲染失败：' + (e.message || e), 'error');
      console.error('[MPP] 渲染失败:', e);
    } finally {
      dom.btnRender.disabled = false;
      dom.btnRender.querySelector('span').textContent = '渲染预览';
    }
  }

  function showPreviewEmpty() {
    dom.previewHost.querySelector('.mpp-preview-content')?.remove();
    if (!dom.previewHost.querySelector('.mpp-preview-empty')) {
      const empty = document.createElement('div');
      empty.className = 'mpp-preview-empty';
      empty.textContent = '点击「渲染预览」查看效果';
      dom.previewHost.appendChild(empty);
    }
  }

  // ==================== 复制（写 text/html 到剪贴板） ====================
  async function onCopy() {
    if (!state.lastRenderedHTML) return;
    try {
      // Clipboard API 写入 text/html，公众号后台粘贴时保留样式
      const blob = new Blob([state.lastRenderedHTML], { type: 'text/html' });
      const textBlob = new Blob([stripHtml(state.lastRenderedHTML)], { type: 'text/plain' });
      if (navigator.clipboard && navigator.clipboard.write) {
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': blob,
            'text/plain': textBlob
          })
        ]);
      } else {
        // 退化：用 execCommand
        fallbackCopyHtml(state.lastRenderedHTML);
      }
      toast('已复制！去公众号后台 Ctrl+V 粘贴即可', 'success');
    } catch (e) {
      console.warn('[MPP] Clipboard API 失败，回退:', e);
      try {
        fallbackCopyHtml(state.lastRenderedHTML);
        toast('已复制（兼容模式），去公众号后台粘贴', 'success');
      } catch (e2) {
        toast('复制失败：' + e2.message, 'error');
      }
    }
  }

  /** 兼容性回退：临时隐藏 div + Selection + execCommand */
  function fallbackCopyHtml(html) {
    const tmp = document.createElement('div');
    tmp.style.position = 'fixed';
    tmp.style.left = '-9999px';
    tmp.style.opacity = '0';
    tmp.innerHTML = html;
    document.body.appendChild(tmp);
    const range = document.createRange();
    range.selectNodeContents(tmp);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) {}
    sel.removeAllRanges();
    tmp.remove();
    if (!ok) throw new Error('execCommand copy 失败');
  }

  // ==================== 模版库视图 ====================
  async function refreshLibraryView() {
    dom.libraryList.innerHTML = '<div class="mpp-loading">加载中…</div>';
    try {
      const list = await window.MPP_Templates.list();
      if (!list.length) {
        dom.libraryList.innerHTML = '<div class="mpp-empty-state">还没有模版，去「仿刻」抓一个吧</div>';
        return;
      }
      dom.libraryList.innerHTML = list.map((t) => {
        const tag = `<span class="mpp-tpl-tag ${t.source}">${t.source === 'builtin' ? '内置' : t.source === 'cloned' ? '克隆' : '手工'}</span>`;
        const modeTag = t.mode === 'exact' ? '· 精确' : '· 语义';
        const meta = `${tag}${escapeHtml(modeTag)} · ${formatTime(t.createdAt)}`;
        const canDelete = t.source !== 'builtin';
        return `
          <div class="mpp-tpl-item ${t.id === state.currentTemplateId ? 'active' : ''}" data-id="${t.id}">
            <div class="mpp-tpl-info">
              <div class="mpp-tpl-name">${escapeHtml(t.name)}</div>
              <div class="mpp-tpl-meta">${meta}</div>
            </div>
            <div class="mpp-tpl-actions">
              <button class="mpp-tpl-use" data-id="${t.id}" title="选用此模版">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
              </button>
              ${canDelete ? `<button class="mpp-tpl-del danger" data-id="${t.id}" title="删除">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-2 14a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L5 6"></path></svg>
              </button>` : ''}
            </div>
          </div>`;
      }).join('');
    } catch (e) {
      dom.libraryList.innerHTML = '<div class="mpp-empty-state">加载失败：' + escapeHtml(e.message) + '</div>';
    }
  }

  function onLibraryClick(e) {
    const useBtn = e.target.closest('.mpp-tpl-use');
    const delBtn = e.target.closest('.mpp-tpl-del');
    if (useBtn) {
      const id = useBtn.dataset.id;
      state.currentTemplateId = id;
      dom.templateSelect.value = id;
      document.querySelectorAll('.mpp-tpl-item').forEach((el) =>
        el.classList.toggle('active', el.dataset.id === id));
      toast('已选用，去「渲染」试试效果', 'success');
      switchTab('render');
    } else if (delBtn) {
      const id = delBtn.dataset.id;
      if (confirm('确定删除这个模版？')) {
        window.MPP_Templates.remove(id).then(() => {
          refreshTemplates();
          refreshLibraryView();
          toast('已删除', 'success');
        }).catch((err) => toast(err.message, 'error'));
      }
    }
  }

  // ==================== 仿刻（模块B） ====================
  async function onClone() {
    const url = dom.cloneUrl.value.trim();
    if (!url) { toast('请输入公众号文章链接', 'error'); return; }
    if (!/^https?:\/\/mp\.weixin\.qq\.com\//.test(url)) {
      toast('目前仅支持 mp.weixin.qq.com 链接', 'error');
      return;
    }
    const name = dom.cloneName.value.trim() || '克隆模版 ' + new Date().toLocaleString('zh-CN');

    setCloneStatus('正在打开文章页…', 'info');
    try {
      // 新标签打开文章
      const tab = await chrome.tabs.create({ url, active: false });
      // 等待加载
      await waitForTabComplete(tab.id);
      // 注入 extractor 配套样式（高亮闪需要）+ 脚本
      await chrome.scripting.insertCSS({
        target: { tabId: tab.id },
        files: ['styles/inject.css']
      });
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['content/extractor.js']
      });
      // 发起抓取
      await chrome.tabs.sendMessage(tab.id, {
        type: 'MPP_EXTRACT_RUN',
        mode: state.cloneMode,
        name: name
      });
      setCloneStatus('抓取中… 请稍候', 'info');
      // 结果由消息监听器接收
    } catch (e) {
      setCloneStatus('抓取失败：' + (e.message || e), 'error');
      console.error('[MPP] 仿刻失败:', e);
    }
  }

  /** 接收 extractor 回传的模版 */
  async function handleExtractedTemplate(tpl) {
    try {
      const saved = await window.MPP_Templates.save(tpl);
      await refreshTemplates();
      await refreshLibraryView();
      setCloneStatus(`✓ 已抓取并存为「${saved.name}」，可在「模版库」查看`, 'success');
      toast('模版已加入库', 'success');
    } catch (e) {
      setCloneStatus('保存失败：' + e.message, 'error');
    }
  }

  function setCloneStatus(text, type) {
    dom.cloneStatus.textContent = text;
    dom.cloneStatus.className = 'mpp-status-area ' + (type || '');
  }

  // ==================== 接收模块C 抓取内容 ====================
  function handleGrabbedContent(msg) {
    if (msg.error) {
      toast('抓取失败：' + msg.error, 'error');
      return;
    }
    if (!msg.html) {
      const reason = msg.emptyReason === 'no-selection'
        ? '请先在网页上选中要抓取的内容'
        : msg.emptyReason === 'no-content'
          ? '未识别到页面正文'
          : '未抓取到内容';
      toast(reason, 'error');
      return;
    }
    // 自动切到渲染标签，自动识别为 HTML 模式
    switchTab('render');
    // 切换到 HTML 模式
    const htmlBtn = document.querySelector('[data-input-type="html"]');
    if (htmlBtn) htmlBtn.click();
    dom.input.value = msg.html;
    toast('已填入抓取的内容，点击「渲染预览」', 'success');
    saveDraft();
  }

  // ==================== 草稿 ====================
  async function saveDraft() {
    try {
      await window.MPP_DB.setDraft('render-input', {
        value: dom.input.value,
        type: state.inputType
      });
    } catch (e) { /* ignore */ }
  }

  async function loadDraft() {
    try {
      const d = await window.MPP_DB.getDraft('render-input');
      if (d && d.value) {
        dom.input.value = d.value;
        if (d.type === 'html') {
          const htmlBtn = document.querySelector('[data-input-type="html"]');
          if (htmlBtn) htmlBtn.click();
        }
      }
    } catch (e) { /* ignore */ }
  }

  // ==================== 工具 ====================
  function toast(msg, type) {
    dom.toast.textContent = msg;
    dom.toast.className = 'mpp-toast show' + (type ? ' ' + type : '');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => {
      dom.toast.classList.remove('show');
    }, 2400);
  }

  function waitForTabComplete(tabId) {
    return new Promise((resolve, reject) => {
      let elapsed = 0;
      const check = () => {
        chrome.tabs.get(tabId, (tab) => {
          if (chrome.runtime.lastError) {
            return reject(new Error(chrome.runtime.lastError.message));
          }
          if (tab.status === 'complete') {
            // 多等 800ms 让动态内容加载
            setTimeout(resolve, 800);
          } else {
            elapsed += 400;
            if (elapsed > 15000) return reject(new Error('页面加载超时'));
            setTimeout(check, 400);
          }
        });
      };
      check();
    });
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function stripHtml(html) {
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    return tmp.textContent || tmp.innerText || '';
  }

  function formatTime(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${m}-${day}`;
  }

  // ---- 启动 ----
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
