import { campaignColors, campaignFonts, normalizeCopy, normalizeRuns } from './campaign-content.js';

export function createCopyEditor(field, { runs, text, style, defaultFont, limit }) {
  const input = field.querySelector('[contenteditable]');
  const font = field.querySelector('[data-editor-font]');
  const color = field.querySelector('[data-editor-color]');
  const commands = [...field.querySelectorAll('[data-editor-command]')];
  let lastRange;

  for (const [value, label] of Object.entries(campaignFonts)) font.add(new Option(label, value));
  for (const [value, label] of Object.entries(campaignColors)) color.add(new Option(label, value));
  const appearance = normalizeCopy(style, defaultFont);
  font.value = appearance.font;
  color.value = appearance.color;

  for (const run of runs?.length ? runs : [{ text }]) {
    let child = document.createTextNode(run.text);
    if (run.italic) {
      const emphasis = document.createElement('em');
      emphasis.append(child);
      child = emphasis;
    }
    if (run.bold) {
      const strong = document.createElement('strong');
      strong.append(child);
      child = strong;
    }
    input.append(child);
  }

  function refreshAppearance() {
    input.dataset.copyFont = font.value;
    input.dataset.copyColor = color.value;
  }

  font.addEventListener('change', refreshAppearance);
  color.addEventListener('change', refreshAppearance);
  refreshAppearance();

  function selectionInEditor() {
    const selection = window.getSelection();
    return selection.rangeCount && input.contains(selection.getRangeAt(0).commonAncestorContainer)
      ? selection : null;
  }

  document.addEventListener('selectionchange', () => {
    const selection = selectionInEditor();
    if (!selection) return;
    lastRange = selection.getRangeAt(0).cloneRange();
    commands.forEach(button => button.setAttribute('aria-pressed',
      String(document.queryCommandState(button.dataset.editorCommand))));
  });

  commands.forEach(button => {
    button.addEventListener('mousedown', event => event.preventDefault());
    button.addEventListener('click', () => {
      input.focus();
      const selection = window.getSelection();
      if (lastRange && input.contains(lastRange.commonAncestorContainer)) {
        selection.removeAllRanges();
        selection.addRange(lastRange);
      }
      // Native editing commands retain the browser undo history.
      document.execCommand(button.dataset.editorCommand);
      button.setAttribute('aria-pressed', String(document.queryCommandState(button.dataset.editorCommand)));
    });
  });

  function room() {
    return limit - input.textContent.length + (selectionInEditor()?.toString().length || 0);
  }

  input.addEventListener('beforeinput', event => {
    if (['insertParagraph', 'insertLineBreak', 'insertFromDrop'].includes(event.inputType) ||
        (!event.isComposing && event.data && event.inputType === 'insertText' && event.data.length > room())) {
      event.preventDefault();
    }
  });

  input.addEventListener('paste', event => {
    event.preventDefault();
    const text = event.clipboardData.getData('text/plain').replace(/[\r\n]+/g, ' ');
    document.execCommand('insertText', false, text.slice(0, Math.max(0, room())));
  });

  function exportRuns() {
    const runs = [];
    function visit(node, bold, italic) {
      if (node.nodeType === Node.TEXT_NODE) {
        runs.push({ text: node.textContent, bold, italic });
        return;
      }
      if (node.nodeName === 'BR') {
        runs.push({ text: ' ', bold, italic });
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const strong = bold || ['B', 'STRONG'].includes(node.nodeName) ||
        node.style.fontWeight === 'bold' || Number(node.style.fontWeight) >= 600;
      const emphasis = italic || ['I', 'EM'].includes(node.nodeName) || node.style.fontStyle === 'italic';
      node.childNodes.forEach(child => visit(child, strong, emphasis));
    }
    input.childNodes.forEach(node => visit(node, false, false));
    return normalizeRuns(runs, limit);
  }

  return {
    read() {
      const runs = exportRuns();
      return { text: runs.map(run => run.text).join('').trim(), runs, style: { font: font.value, color: color.value } };
    },
    focus: () => input.focus()
  };
}
