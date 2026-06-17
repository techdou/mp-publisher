/**
 * 公众号仿真预览（模块A）
 * 677px 宽容器，套公众号正文字体栈，确保所见即所得。
 *
 * 暴露：
 *   MPP_Preview.mount(containerEl)
 *   MPP_Preview.update(htmlString)   // 更新预览内容
 *   MPP_Preview.clear()
 */
window.MPP_Preview = (function () {
  const WECHAT_CONTENT_WIDTH = 677; // 公众号正文实际宽度（px）

  let _root = null;     // 预览外层（含手机壳）
  let _content = null;  // 实际内容容器

  /** 在 container 内挂载预览骨架，返回内容节点 */
  function mount(container) {
    container.innerHTML = '';
    _root = document.createElement('div');
    _root.className = 'mpp-preview';
    _root.setAttribute('data-mpp-preview', '');

    _content = document.createElement('div');
    _content.className = 'mpp-preview-content';
    _content.setAttribute('data-mpp-preview-content', '');

    _root.appendChild(_content);
    container.appendChild(_root);
    return _content;
  }

  /** 更新预览内容（接收渲染好的 HTML 字符串） */
  function update(html) {
    if (!_content) return;
    _content.innerHTML = html || '';
  }

  function clear() {
    if (!_content) return;
    _content.innerHTML = '';
  }

  /** 取当前内容 HTML（供复制） */
  function getHTML() {
    return _content ? _content.innerHTML : '';
  }

  return {
    WECHAT_CONTENT_WIDTH,
    mount,
    update,
    clear,
    getHTML,
    _getContent: () => _content
  };
})();
