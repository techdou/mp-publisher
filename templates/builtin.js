/**
 * 内置模版 —— 3 个开箱即用样式
 *
 * 模版 schema（与克隆模版统一）：
 * {
 *   id, name, source: 'builtin'|'cloned'|'manual',
 *   mode: 'semantic'|'exact',  // 内置全是 semantic
 *   createdAt, rules: { tag: { prop: value } },
 *   css?: string               // 内置模版可选附带原始 CSS 文本（方便内联化器用）
 * }
 *
 * rules 的 key 用标准 Markdown 渲染出的标签名：h1-h6, p, blockquote, pre, code,
 * ul, ol, li, table, th, td, img, a, hr, strong, em
 *
 * 注意：service worker 无 window，本文件只能在扩展页面（sidepanel/popup）加载。
 * 首次打开 sidepanel 时调用 MPP_Builtin.seedIfNeeded()。
 */
(function () {
  const now = Date.now();

  const TEMPLATES = [
    {
      id: 'builtin_techblue',
      name: '科技蓝',
      source: 'builtin',
      mode: 'semantic',
      createdAt: now - 3000,
      rules: {
        h1: { 'font-size': '24px', 'font-weight': 'bold', 'color': '#1a3a6b', 'margin': '24px 0 16px', 'line-height': '1.4', 'border-left': '5px solid #1a3a6b', 'padding-left': '12px' },
        h2: { 'font-size': '20px', 'font-weight': 'bold', 'color': '#1a3a6b', 'margin': '22px 0 14px', 'line-height': '1.4', 'border-left': '4px solid #4a90e2', 'padding-left': '10px' },
        h3: { 'font-size': '17px', 'font-weight': 'bold', 'color': '#2c5aa0', 'margin': '18px 0 12px', 'line-height': '1.5' },
        p: { 'font-size': '15px', 'color': '#3f3f3f', 'line-height': '1.8', 'margin': '0 0 16px', 'letter-spacing': '0.5px' },
        blockquote: { 'margin': '0 0 16px', 'padding': '12px 16px', 'background': '#f0f6ff', 'border-left': '4px solid #4a90e2', 'color': '#5a6a80', 'font-size': '14px', 'border-radius': '0 4px 4px 0' },
        pre: { 'background': '#1e293b', 'color': '#e2e8f0', 'padding': '16px', 'border-radius': '6px', 'overflow-x': 'auto', 'font-size': '13px', 'line-height': '1.6', 'margin': '0 0 16px' },
        code: { 'background': '#f1f5f9', 'color': '#d6336c', 'padding': '2px 6px', 'border-radius': '3px', 'font-size': '13px', 'font-family': 'Menlo, Monaco, Consolas, monospace' },
        ul: { 'font-size': '15px', 'color': '#3f3f3f', 'line-height': '1.8', 'margin': '0 0 16px', 'padding-left': '24px' },
        ol: { 'font-size': '15px', 'color': '#3f3f3f', 'line-height': '1.8', 'margin': '0 0 16px', 'padding-left': '24px' },
        li: { 'margin': '4px 0' },
        table: { 'width': '100%', 'border-collapse': 'collapse', 'margin': '0 0 16px', 'font-size': '14px' },
        th: { 'background': '#1a3a6b', 'color': '#fff', 'padding': '10px', 'border': '1px solid #1a3a6b', 'text-align': 'left' },
        td: { 'padding': '10px', 'border': '1px solid #d0d7de', 'color': '#3f3f3f' },
        img: { 'max-width': '100%', 'border-radius': '6px', 'margin': '12px auto', 'display': 'block' },
        a: { 'color': '#4a90e2', 'text-decoration': 'none', 'border-bottom': '1px solid #4a90e2' },
        hr: { 'border': 'none', 'border-top': '1px solid #e1e4e8', 'margin': '24px 0' },
        strong: { 'color': '#1a3a6b', 'font-weight': 'bold' }
      }
    },
    {
      id: 'builtin_minimal',
      name: '极简黑',
      source: 'builtin',
      mode: 'semantic',
      createdAt: now - 2000,
      rules: {
        h1: { 'font-size': '24px', 'font-weight': 'bold', 'color': '#111', 'margin': '32px 0 18px', 'line-height': '1.4', 'letter-spacing': '1px' },
        h2: { 'font-size': '20px', 'font-weight': 'bold', 'color': '#111', 'margin': '28px 0 16px', 'line-height': '1.4', 'padding-bottom': '8px', 'border-bottom': '1px solid #e1e1e1' },
        h3: { 'font-size': '17px', 'font-weight': 'bold', 'color': '#222', 'margin': '24px 0 12px', 'line-height': '1.5' },
        p: { 'font-size': '15px', 'color': '#333', 'line-height': '1.85', 'margin': '0 0 18px', 'letter-spacing': '0.3px' },
        blockquote: { 'margin': '0 0 18px', 'padding': '4px 16px', 'border-left': '3px solid #999', 'color': '#666', 'font-size': '14px', 'font-style': 'italic' },
        pre: { 'background': '#fafafa', 'color': '#333', 'padding': '14px 16px', 'border-radius': '4px', 'overflow-x': 'auto', 'font-size': '13px', 'line-height': '1.6', 'margin': '0 0 18px', 'border': '1px solid #eaeaea' },
        code: { 'background': '#f0f0f0', 'color': '#c7254e', 'padding': '2px 5px', 'border-radius': '3px', 'font-size': '13px', 'font-family': 'Menlo, Monaco, Consolas, monospace' },
        ul: { 'font-size': '15px', 'color': '#333', 'line-height': '1.85', 'margin': '0 0 18px', 'padding-left': '24px' },
        ol: { 'font-size': '15px', 'color': '#333', 'line-height': '1.85', 'margin': '0 0 18px', 'padding-left': '24px' },
        li: { 'margin': '4px 0' },
        table: { 'width': '100%', 'border-collapse': 'collapse', 'margin': '0 0 18px', 'font-size': '14px' },
        th: { 'background': '#f5f5f5', 'color': '#111', 'padding': '10px', 'border': '1px solid #d0d0d0', 'text-align': 'left', 'font-weight': 'bold' },
        td: { 'padding': '10px', 'border': '1px solid #d0d0d0', 'color': '#333' },
        img: { 'max-width': '100%', 'margin': '14px auto', 'display': 'block' },
        a: { 'color': '#111', 'text-decoration': 'underline' },
        hr: { 'border': 'none', 'border-top': '1px solid #ccc', 'margin': '28px 0' },
        strong: { 'color': '#000', 'font-weight': 'bold' }
      }
    },
    {
      id: 'builtin_warmamber',
      name: '暖橙',
      source: 'builtin',
      mode: 'semantic',
      createdAt: now - 1000,
      rules: {
        h1: { 'font-size': '23px', 'font-weight': 'bold', 'color': '#92400e', 'margin': '24px 0 16px', 'line-height': '1.4', 'text-align': 'center', 'letter-spacing': '1px' },
        h2: { 'font-size': '19px', 'font-weight': 'bold', 'color': '#b45309', 'margin': '22px 0 14px', 'line-height': '1.4', 'background': 'linear-gradient(90deg,#fef3c7,transparent)', 'padding': '4px 10px' },
        h3: { 'font-size': '16px', 'font-weight': 'bold', 'color': '#d97706', 'margin': '18px 0 12px', 'line-height': '1.5' },
        p: { 'font-size': '15px', 'color': '#3f3f3f', 'line-height': '1.8', 'margin': '0 0 16px', 'letter-spacing': '0.4px' },
        blockquote: { 'margin': '0 0 16px', 'padding': '12px 16px', 'background': '#fffbeb', 'border-left': '4px solid #d97706', 'color': '#7c5a2e', 'font-size': '14px', 'border-radius': '0 6px 6px 0' },
        pre: { 'background': '#2d1810', 'color': '#fde68a', 'padding': '16px', 'border-radius': '8px', 'overflow-x': 'auto', 'font-size': '13px', 'line-height': '1.6', 'margin': '0 0 16px' },
        code: { 'background': '#fef3c7', 'color': '#92400e', 'padding': '2px 6px', 'border-radius': '3px', 'font-size': '13px', 'font-family': 'Menlo, Monaco, Consolas, monospace' },
        ul: { 'font-size': '15px', 'color': '#3f3f3f', 'line-height': '1.8', 'margin': '0 0 16px', 'padding-left': '24px' },
        ol: { 'font-size': '15px', 'color': '#3f3f3f', 'line-height': '1.8', 'margin': '0 0 16px', 'padding-left': '24px' },
        li: { 'margin': '4px 0' },
        table: { 'width': '100%', 'border-collapse': 'collapse', 'margin': '0 0 16px', 'font-size': '14px' },
        th: { 'background': '#d97706', 'color': '#fff', 'padding': '10px', 'border': '1px solid #b45309', 'text-align': 'left' },
        td: { 'padding': '10px', 'border': '1px solid #f0d9a8', 'color': '#3f3f3f' },
        img: { 'max-width': '100%', 'border-radius': '8px', 'margin': '12px auto', 'display': 'block', 'box-shadow': '0 2px 8px rgba(146,64,14,0.12)' },
        a: { 'color': '#d97706', 'text-decoration': 'none', 'border-bottom': '1px dashed #d97706' },
        hr: { 'border': 'none', 'border-top': '2px dashed #f0d9a8', 'margin': '24px 0' },
        strong: { 'color': '#92400e', 'font-weight': 'bold' }
      }
    }
  ];

  /** 首次安装时种入（仅扩展页面调用，service worker 无 window） */
  async function seedIfNeeded() {
    if (!window.MPP_DB) return;
    for (const tpl of TEMPLATES) {
      const existing = await window.MPP_DB.getTemplate(tpl.id);
      if (!existing) {
        await window.MPP_DB.putTemplate(tpl);
      }
    }
  }

  /** 返回所有内置模版定义（不带种入逻辑） */
  function all() {
    return TEMPLATES.slice();
  }

  window.MPP_Builtin = { seedIfNeeded, all };
})();
