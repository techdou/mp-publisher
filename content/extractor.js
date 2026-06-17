/**
 * 模块B：公众号文章抓取器（按需注入到 mp.weixin.qq.com/*）
 * 接收 MPP_EXTRACT_RUN，抓取 #js_content 正文，分析样式，回传模版候选
 *
 * 注意：本文件不在 manifest 的 content_scripts 里（避免污染所有页面），
 * 由 background 在用户点击「抓取」时通过 chrome.scripting.executeScript 注入。
 */
(function () {
  if (window.__MPP_EXTRACTOR_BOUND__) return;
  window.__MPP_EXTRACTOR_BOUND__ = true;

  if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
      if (msg.type !== 'MPP_EXTRACT_RUN') return;
      try {
        const result = extract(msg.mode || 'semantic', msg.name || '克隆模版');
        chrome.runtime?.sendMessage({
          type: 'MPP_TEMPLATE_EXTRACTED',
          template: result
        });
        sendResponse({ ok: true });
        flashHighlight();
      } catch (e) {
        chrome.runtime?.sendMessage({
          type: 'MPP_EXTRACT_FAILED',
          error: String(e && e.message || e)
        });
      }
      return true;
    });
  }

  /** 公众号正文容器多选择器兜底 */
  function findContentRoot() {
    const selectors = [
      '#js_content',
      '#page-content',
      '.rich_media_content',
      '.rich_media_area_primary'
    ];
    for (const s of selectors) {
      const el = document.querySelector(s);
      if (el && el.innerHTML.trim()) return el;
    }
    return null;
  }

  /**
   * 抓取并生成模版
   * @param {'semantic'|'exact'} mode
   * @param {string} name
   */
  function extract(mode, name) {
    const root = findContentRoot();
    if (!root) {
      throw new Error('未找到公众号正文容器（#js_content）。请确认当前页是公众号文章页。');
    }

    // 先在 live DOM 上提取语义化规则（getComputedStyle 依赖文档连接）
    const rules = analyzeSemanticRules(root);

    // 再 clone 做清洗（用于 exact 快照）
    const clone = root.cloneNode(true);
    cleanExtractedDom(clone);

    const tpl = {
      id: 'tmpl_' + Date.now(),
      name: name,
      source: 'cloned',
      sourceUrl: location.href,
      mode: mode,
      createdAt: Date.now(),
      rules: rules
    };

    if (mode === 'exact') {
      tpl.exactSnapshot = { html: clone.innerHTML };
    }

    // 抓取文章标题作为参考
    const titleEl = document.querySelector('#activity-name, .rich_media_title');
    if (titleEl) tpl.sampleTitle = (titleEl.textContent || '').trim();

    return tpl;
  }

  /**
   * 语义化规则提取：遍历常见标签，取每组首个元素的 computed style 关键属性
   * 输出形如 { h1: {...}, p: {...}, blockquote: {...} }
   *
   * 注意：getComputedStyle 对简写属性（margin/padding/background/border）大多返回空串，
   *       必须读展开属性（margin-top 等）再拼回简写，否则规则会全部丢失。
   */
  function analyzeSemanticRules(liveRoot) {
    const TAGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'blockquote', 'pre', 'code', 'ul', 'ol', 'li', 'table', 'th', 'td', 'img', 'a', 'hr', 'strong', 'em'];
    // 单值属性（直接可读）
    const SIMPLE_PROPS = [
      'font-size', 'font-weight', 'color', 'line-height', 'letter-spacing',
      'background-color', 'text-align', 'text-decoration', 'border-radius'
    ];
    const rules = {};

    TAGS.forEach((tag) => {
      const sample = liveRoot.querySelector(tag);
      if (!sample) return;
      const cs = window.getComputedStyle(sample);
      const decls = {};

      // 单值属性
      SIMPLE_PROPS.forEach((p) => {
        const v = cs.getPropertyValue(p);
        if (v) decls[p] = v.trim();
      });

      // 边框：单独读 width/style/color，拼成 border 简写
      const bw = cs.getPropertyValue('border-left-width').trim();
      const bs = cs.getPropertyValue('border-left-style').trim();
      const bc = cs.getPropertyValue('border-left-color').trim();
      if (bw && bs && bs !== 'none') {
        decls['border'] = `${bw} ${bs} ${bc}`;
      } else {
        const blw = cs.getPropertyValue('border-left-width').trim();
        const bls = cs.getPropertyValue('border-left-style').trim();
        const blc = cs.getPropertyValue('border-left-color').trim();
        if (blw && bls && bls !== 'none') decls['border-left'] = `${blw} ${bls} ${blc}`;
      }

      // margin / padding：读四个方向，相等则简写
      const mTop = cs.getPropertyValue('margin-top').trim();
      const mRight = cs.getPropertyValue('margin-right').trim();
      const mBottom = cs.getPropertyValue('margin-bottom').trim();
      const mLeft = cs.getPropertyValue('margin-left').trim();
      if (mTop && mTop !== '0px') {
        if (mTop === mBottom && mLeft === mRight) {
          decls['margin'] = mTop === mLeft ? mTop : `${mTop} ${mRight}`;
        } else {
          decls['margin'] = `${mTop} ${mRight} ${mBottom} ${mLeft}`;
        }
      }

      const pTop = cs.getPropertyValue('padding-top').trim();
      const pRight = cs.getPropertyValue('padding-right').trim();
      const pBottom = cs.getPropertyValue('padding-bottom').trim();
      const pLeft = cs.getPropertyValue('padding-left').trim();
      if (pTop && pTop !== '0px') {
        if (pTop === pBottom && pLeft === pRight) {
          decls['padding'] = pTop === pLeft ? pTop : `${pTop} ${pRight}`;
        } else {
          decls['padding'] = `${pTop} ${pRight} ${pBottom} ${pLeft}`;
        }
      }

      if (Object.keys(decls).length > 0) rules[tag] = decls;
    });

    // 若原作者没用 h1-h6，给个保底（套到 Markdown 时必须有）
    ensureHeading(rules, 'h1', { 'font-size': '22px', 'font-weight': 'bold', 'color': '#333' });
    ensureHeading(rules, 'h2', { 'font-size': '18px', 'font-weight': 'bold', 'color': '#333' });
    ensureHeading(rules, 'p', { 'font-size': '15px', 'line-height': '1.75', 'color': '#3f3f3f', 'margin': '0 0 16px' });

    return rules;
  }

  function ensureHeading(rules, tag, fallback) {
    if (!rules[tag]) rules[tag] = fallback;
  }

  /** 清洗抓取 DOM：去掉 script/style/data 属性，保留 inline style */
  function cleanExtractedDom(root) {
    root.querySelectorAll('script,style,noscript,iframe').forEach((el) => el.remove());
    root.querySelectorAll('*').forEach((el) => {
      const attrs = Array.from(el.attributes);
      attrs.forEach((a) => {
        if (a.name.startsWith('on')) el.removeAttribute(a.name);
        if (a.name.startsWith('data-')) el.removeAttribute(a.name);
        if (a.name === 'class' || a.name === 'id') el.removeAttribute(a.name);
      });
    });
  }

  /** 抓取时给正文加高亮闪一下（注入页面） */
  function flashHighlight() {
    const root = findContentRoot();
    if (!root) return;
    const overlay = document.createElement('div');
    overlay.setAttribute('data-mpp-editor', 'true');
    overlay.setAttribute('data-mpp-extract-flash', 'true');
    const rect = root.getBoundingClientRect();
    overlay.style.top = rect.top + 'px';
    overlay.style.left = rect.left + 'px';
    overlay.style.width = rect.width + 'px';
    overlay.style.height = rect.height + 'px';
    document.body.appendChild(overlay);
    setTimeout(() => overlay.remove(), 900);
  }
})();
