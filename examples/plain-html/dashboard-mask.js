(function () {
  var excluded = 'a, button, input, select, textarea, option, label, summary, [role=button], [role=link], script, style, noscript, svg, [contenteditable], [data-mask-copy]';
  function maskText(node) {
    if (!node.parentElement || !node.nodeValue.trim() || node.parentElement.closest(excluded)) return;
    var text = node.nodeValue;
    var span = document.createElement('span');
    span.className = 'masked-copy';
    span.setAttribute('data-mask-copy', '');
    span.setAttribute('aria-label', text.trim());
    var visual = document.createElement('span');
    visual.className = 'masked-copy-visual';
    visual.setAttribute('aria-hidden', 'true');
    visual.textContent = text;
    span.appendChild(visual);
    node.replaceWith(span);
  }
  function maskTree(root) {
    if (root.nodeType === Node.TEXT_NODE) { maskText(root); return; }
    if (root.nodeType !== Node.ELEMENT_NODE || root.matches(excluded)) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(maskText);
  }
  function start() {
    maskTree(document.body);
    new MutationObserver(function (records) {
      records.forEach(function (record) {
        if (record.type === 'characterData') maskText(record.target);
        else record.addedNodes.forEach(maskTree);
      });
    }).observe(document.body, { childList: true, characterData: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
