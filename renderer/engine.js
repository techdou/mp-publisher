/**
 * 渲染引擎（模块A核心）
 * 流水线：解析（Markdown/HTML）→ 套模版 rules → 内联化 → 片段输出
 *
 * 暴露：
 *   MPP_Engine.render({ source, type, template }) -> { html, fragment, warnings }
 *     source   : string  原始内容
 *     type     : 'markdown' | 'html'
 *     template : 模版对象 { rules, mode, exactSnapshot? }
 *
 * 关键点：
 *   - 公众号只认 inline style，必须把 CSS 规则转成元素的 style 属性
 *   - 自研轻量内联化器（无 cheerio/juice 依赖），直接在 DOM 上操作
 *   - 输出 body 片段（不含 <html>/<head>/<body>），可直接复制粘贴
 */
window.MPP_Engine = (function () {

  /** 主入口 */
  async function render(opts) {
    const { source = '', type = 'markdown', template } = opts;
    const warnings = [];

    // 1. 解析为 DOM 片段
    const fragment = parseToFragment(source, type);

    // 2. 套模版
    if (template) {
      applyTemplate(fragment, template);
    }

    // 3. 代码高亮（marked 已渲染 <pre><code>）
    highlightAll(fragment);

    // 4. base64 图片检测（公众号不支持）
    scanBase64Images(fragment, warnings);

    // 5. 输出序列化 HTML（不含外壳）
    const html = serializeFragment(fragment);

    return { html, fragment, warnings };
  }

  // ---- 解析 ----

  /** 把 source 解析成 detached DocumentFragment */
  function parseToFragment(source, type) {
    const tpl = document.createElement('template');
    if (type === 'markdown') {
      tpl.innerHTML = renderMarkdown(source);
    } else {
      // HTML：直接喂给 template 解析，自动产出片段
      tpl.innerHTML = source;
    }
    return tpl.content.cloneNode(true);
  }

  /** Markdown → HTML（marked 全局，由 vendor/marked.min.js 提供） */
  function renderMarkdown(md) {
    if (typeof marked === 'undefined') {
      // 退化：极简转换，至少不崩
      return escapeHtml(md).replace(/\n/g, '<br>');
    }
    // marked v12 的 API：marked.parse
    if (typeof marked.parse === 'function') return marked.parse(md);
    return marked(md);
  }

  // ---- 模版应用 + 内联化 ----

  /**
   * 应用模版：把 template.rules 中的每条 {标签: 样式} 合并到对应元素的 style 上。
   * exact 模式优先使用 exactSnapshot（克隆的原文 HTML，已是 inline），
   * 但语义化规则可叠加（让用户在克隆模版基础上微调）。
   */
  function applyTemplate(fragment, template) {
    if (!template) return;
    const rules = template.rules || {};

    // 语义化规则：按标签名匹配元素
    for (const tag of Object.keys(rules)) {
      const decls = rules[tag];
      // 片段内查询（querySelectorAll 支持片段）
      let els;
      try {
        els = fragment.querySelectorAll(tag);
      } catch (e) { continue; }
      els.forEach((el) => mergeInlineStyle(el, decls));
    }

    // 容器/段落整体可读性默认（除非 rules 已指定 p）
    if (!rules.p) {
      fragment.querySelectorAll('p').forEach((p) => {
        mergeInlineStyle(p, { 'line-height': '1.75', 'margin': '0 0 16px', 'font-size': '15px' });
      });
    }
  }

  /** 把 declarations 合并到 element.style（已有 inline style 优先级更高，模版作为缺省） */
  function mergeInlineStyle(el, decls) {
    for (const prop of Object.keys(decls)) {
      // 已显式设置的 inline style 不覆盖（保留用户在富文本里的精细控制）
      if (el.style.getPropertyValue(prop)) continue;
      // 拆出 !important：CSSStyleDeclaration.setProperty 的第三个参数是 priority
      // （传 'important'，不是把 !important 拼在值里）
      const raw = String(decls[prop]);
      let value = raw;
      let priority = '';
      const m = raw.match(/\s*!important\s*$/i);
      if (m) {
        value = raw.slice(0, m.index).trim();
        priority = 'important';
      }
      try { el.style.setProperty(prop, value, priority); } catch (e) { /* 非法属性忽略 */ }
    }
  }

  // ---- 代码高亮 ----

  function highlightAll(root) {
    if (typeof hljs === 'undefined') return;
    root.querySelectorAll('pre code').forEach((block) => {
      try { hljs.highlightElement(block); } catch (e) { /* 语言无法识别忽略 */ }
    });
  }

  // ---- base64 图片扫描 ----

  function scanBase64Images(root, warnings) {
    const imgs = root.querySelectorAll('img');
    imgs.forEach((img, i) => {
      const src = img.getAttribute('src') || '';
      if (src.startsWith('data:image/')) {
        warnings.push({
          type: 'base64_image',
          message: `第 ${i + 1} 张图片是 base64 内联，公众号不渲染，粘贴后需在后台重新上传。`
        });
      }
    });
  }

  // ---- 序列化 ----

  /** 把片段序列化成可直接粘贴的 HTML 字符串 */
  function serializeFragment(fragment) {
    const div = document.createElement('div');
    div.appendChild(fragment.cloneNode(true));
    return div.innerHTML;
  }

  // ---- 辅助 ----

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  return { render, parseToFragment, applyTemplate, serializeFragment };
})();
