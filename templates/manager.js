/**
 * 模版管理器（模块B包装层）
 * 对接 MPP_DB 和 MPP_Builtin，提供统一的模版列表/保存/删除/种入接口
 * 供 sidepanel 调用
 */
window.MPP_Templates = (function () {

  /** 首次启动种入内置模版 */
  async function seedIfNeeded() {
    if (window.MPP_Builtin) await window.MPP_Builtin.seedIfNeeded();
  }

  /** 列出全部模版（内置置顶，克隆/手工按时间倒序） */
  async function list() {
    await seedIfNeeded();
    const all = await window.MPP_DB.listTemplates();
    // 内置置顶
    return all.sort((a, b) => {
      const sa = a.source === 'builtin' ? 0 : 1;
      const sb = b.source === 'builtin' ? 0 : 1;
      if (sa !== sb) return sa - sb;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  }

  /** 按 id 取 */
  async function get(id) {
    return await window.MPP_DB.getTemplate(id);
  }

  /** 保存模版（新增或更新）。补全 schema 字段。 */
  async function save(tpl) {
    const now = Date.now();
    const full = Object.assign({
      id: tpl.id || ('tmpl_' + now),
      name: tpl.name || '未命名模版',
      source: tpl.source || 'manual',
      mode: tpl.mode || 'semantic',
      createdAt: tpl.createdAt || now,
      rules: tpl.rules || {}
    }, tpl);
    await window.MPP_DB.putTemplate(full);
    return full;
  }

  /** 删除（内置模版不允许删） */
  async function remove(id) {
    const tpl = await window.MPP_DB.getTemplate(id);
    if (tpl && tpl.source === 'builtin') {
      throw new Error('内置模版不可删除');
    }
    await window.MPP_DB.deleteTemplate(id);
  }

  return { seedIfNeeded, list, get, save, remove };
})();
