const blocks = document.querySelector('#blocks');
const preview = document.querySelector('#preview');
const markup = document.querySelector('#markup');
const copy = document.querySelector('#copy');
const status = document.querySelector('#status');
const draftKey = 'profile-maker-draft-v1';
let activeField;
const raw = document.querySelector('#raw');
const mode = document.querySelector('#mode');
let editingMarkup = true;
let restoring = false;
let history = [];
let historyIndex = -1;
let workspace = 'profile';
const workspaceSessions = new Map();
const lengthEncoder = new TextEncoder();
const draftName = document.querySelector('#draft-name');
const draftList = document.querySelector('#draft-list');
const previewCard = document.querySelector('#preview-card');

function readLocal(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}

function writeLocal(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function workspaceKey(suffix) {
  return draftKey + '-' + workspace + '-' + suffix;
}

function addBlock(value = '', before = null) {
  const block = document.createElement('div');
  block.className = 'block';
  block.innerHTML = `
    <div class="controls">
      <button type="button" class="bold" aria-pressed="false"><b>Bold</b></button>
      <button type="button" class="italic" aria-pressed="false"><i>Italic</i></button>
      <label>Size <input class="size" type="number" min="10" max="100" step="1" placeholder="Auto"></label>
      <label><input class="use-color" type="checkbox"> Color</label>
      <input class="color" type="color" value="#a77bff" aria-label="Text color">
      <label>Opacity <input class="opacity" type="number" min="0" max="100" step="1" value="100">%</label>
    </div>
    <textarea rows="2" placeholder="Write something…" aria-label="Bio text"></textarea>
    <div class="actions">
      <button type="button" class="up" aria-label="Move block up">↑</button>
      <button type="button" class="down" aria-label="Move block down">↓</button>
      <button type="button" class="remove">Remove</button>
    </div>`;
  block.querySelector('textarea').value = value;
  blocks.insertBefore(block, before);
  return block;
}

function readStyle(block) {
  const read = selector => block.querySelector(selector);
  return {
    bold: read('.bold').getAttribute('aria-pressed') === 'true',
    italic: read('.italic').getAttribute('aria-pressed') === 'true',
    size: read('.size').value,
    color: read('.use-color').checked ? read('.color').value : '',
    opacity: read('.opacity').value
  };
}

function applyStyle(block, style) {
  block.querySelector('.bold').setAttribute('aria-pressed', String(Boolean(style.bold)));
  block.querySelector('.italic').setAttribute('aria-pressed', String(Boolean(style.italic)));
  block.querySelector('.size').value = style.size ?? '';
  block.querySelector('.opacity').value = style.opacity ?? '100';
  if (style.color) {
    block.querySelector('.color').value = style.color;
    block.querySelector('.use-color').checked = true;
  }
}

function outputText(value, style) {
  let result = value;
  if (style.italic) result = '<i>' + result + '</i>';
  if (style.bold) result = '<b>' + result + '</b>';
  if (style.size) result = '<size=' + Number(style.size) + '>' + result + '</size>';
  if (style.color) result = '<color=' + colorWithOpacity(style) + '>' + result + '</color>';
  return result;
}

function colorWithOpacity(style) {
  if (Number(style.opacity) === 100) return style.color;
  const alpha = Math.round(Number(style.opacity) * 255 / 100).toString(16).padStart(2, '0');
  return style.color + alpha;
}

function render() {
  const gift = workspace === 'gift';
  preview.classList.toggle('gift-preview', gift);
  previewCard.classList.toggle('gift-card', gift);
  document.querySelector('#gift-art').hidden = !gift;
  previewCard.classList.toggle('profile-card', !gift);
  fitProfilePreview();
  document.querySelector('#profile-card-header').hidden = gift;
  document.querySelector('#profile-about-heading').hidden = gift;
  updateTagSuggestions();
  document.querySelector('#raw-tools').hidden = !editingMarkup;
  document.querySelector('#block-tools').hidden = editingMarkup;
  document.querySelector('#add').hidden = editingMarkup;
  mode.hidden = editingMarkup;
  document.querySelector('#use-blocks').hidden = gift || !editingMarkup;
  document.querySelector('#center-tools').hidden = gift;
  if (editingMarkup) {
    renderMarkup();
    finishRender();
    return;
  }
  const allBlocks = Array.from(blocks.children);
  const fragments = [];
  let problem = '';
  preview.replaceChildren();
  allBlocks.forEach((block, index) => {
    const field = block.querySelector('textarea');
    const style = readStyle(block);
    const containsBrackets = /[<>]/.test(field.value);
    const invalidNumber = Array.from(block.querySelectorAll('input[type=number]')).some(input => !input.validity.valid)
      || (style.color && style.opacity === '');
    if (containsBrackets) problem = 'Remove angle brackets from your bio. Use the controls to add formatting.';
    else if (invalidNumber && !problem) problem = 'Use a whole-number size from 10 to 100 and an opacity from 0 to 100.';
    field.setAttribute('aria-invalid', String(containsBrackets));
    block.querySelector('.up').disabled = index === 0;
    block.querySelector('.down').disabled = index === allBlocks.length - 1;
    const span = document.createElement('span');
    span.textContent = field.value;
    if (style.bold) span.style.fontWeight = 'bold';
    if (style.italic) span.style.fontStyle = 'italic';
    if (style.size && !invalidNumber) span.style.fontSize = style.size + 'px';
    if (style.color && !invalidNumber) span.style.color = colorWithOpacity(style);
    if (index) preview.append('\n');
    preview.append(span);
    fragments.push(field.value && !containsBrackets && !invalidNumber ? outputText(field.value, style) : '');
  });
  const result = fragments.join('\n');
  markup.value = problem ? '' : result;
  copy.disabled = Boolean(problem || !result.trim());
  status.textContent = problem;
  if (!preview.textContent) preview.textContent = 'Your bio will appear here.';
  finishRender();
}

function buildMarkup(source) {
  const fragment = document.createDocumentFragment();
  const stack = [{ tag: '', node: fragment }];
  for (const { 0: token, index } of source.matchAll(/<[^<>]*>|[^<>]+|[<>]/g)) {
    const current = stack.at(-1);
    if (!/[<>]/.test(token)) {
      current.node.append(token);
      continue;
    }
    if (current.tag && token === '</' + current.tag + '>') {
      stack.pop();
      continue;
    }
    const tag = token.match(/^<(b|i)>$/)?.[1];
    const size = token.match(/^<size=(10[0]|[1-9][0-9])>$/)?.[1];
    const color = token.match(/^<color=(#[\da-fA-F]{6}(?:[\da-fA-F]{2})?)>$/)?.[1];
    if (!tag && !size && !color) {
      const expected = token.startsWith('</') && current.tag ? 'Expected </' + current.tag + '>.' : 'Unsupported or unexpected tag.';
      return { error: expected, index };
    }
    const span = document.createElement('span');
    if (tag === 'b') span.style.fontWeight = 'bold';
    if (tag === 'i') span.style.fontStyle = 'italic';
    if (size) span.style.fontSize = size + 'px';
    if (color) span.style.color = color;
    current.node.append(span);
    stack.push({ tag: tag || (size ? 'size' : 'color'), node: span, index });
  }
  if (stack.length !== 1) {
    const unclosed = stack.at(-1);
    return { error: 'Missing </' + unclosed.tag + '>.', index: unclosed.index };
  }
  return { fragment };
}

function renderMarkup() {
  const parsed = buildMarkup(raw.value);
  if (parsed.error) {
    showMarkupError(parsed.error, parsed.index);
    return;
  }
  const display = profilePreviewText(raw.value);
  preview.replaceChildren(display === raw.value ? parsed.fragment : buildMarkup(display).fragment);
  const hasText = Boolean(preview.textContent.trim());
  markup.value = hasText ? raw.value : '';
  copy.disabled = !hasText;
  status.textContent = '';
  raw.setAttribute('aria-invalid', 'false');
  if (!preview.textContent) preview.textContent = workspace === 'gift' ? 'Your gift message will appear here.' : 'Your bio will appear here.';
}

function showMarkupError(message, index) {
  preview.textContent = raw.value;
  markup.value = '';
  copy.disabled = true;
  raw.setAttribute('aria-invalid', 'true');
  const lines = raw.value.slice(0, index).split('\n');
  status.textContent = 'Line ' + lines.length + ', column ' + (lines.at(-1).length + 1) + '. ' + message;
}

function snapshot() {
  return {
    editorVersion: 2,
    editingMarkup,
    raw: raw.value,
    blocks: Array.from(blocks.children, block => ({
      text: block.querySelector('textarea').value,
      style: readStyle(block)
    }))
  };
}

function finishRender() {
  const payload = editingMarkup ? raw.value : markup.value;
  const characters = payload.length;
  const gift = workspace === 'gift';
  const characterLimit = gift ? 240 : 1000;
  const bytes = gift ? lengthEncoder.encode(payload).length : 0;
  const visible = markup.value ? markup.value.replace(/<[^<>]+>/g, '').length : null;
  document.querySelector('#count').textContent = characters + ' / ' + characterLimit + ' characters incl. tags'
    + (gift ? ' · ' + bytes + ' / 255 UTF-8 bytes' : '')
    + (visible !== null ? ' · ' + visible + ' without tags' : '');
  const exceeded = [];
  if (characters > characterLimit) exceeded.push(characterLimit + ' characters');
  if (gift && bytes > 255) exceeded.push('255 UTF-8 bytes');
  const warning = document.querySelector('#length-warning');
  warning.hidden = !exceeded.length;
  warning.textContent = exceeded.length ? 'Above the reported limit of ' + exceeded.join(' and ') + '. Check how it saves in-game.' : '';
  document.querySelector('#download').disabled = copy.disabled;
  const state = JSON.stringify(snapshot());
  if (!restoring) writeLocal(workspaceKey('autosave'), JSON.parse(state));
  if (!restoring && state !== history[historyIndex]) {
    history.splice(historyIndex + 1, history.length, state);
    if (history.length > 200) history.shift();
    historyIndex = history.length - 1;
  }
  document.querySelector('#undo').disabled = historyIndex <= 0;
  document.querySelector('#redo').disabled = historyIndex >= history.length - 1;
  if (workspace === 'gift') renderGifts();
  document.querySelector('#template-save').disabled = copy.disabled && !editingTemplate;
  document.querySelector('#share-current').disabled = copy.disabled;
  document.querySelector('#center-lines').disabled = copy.disabled || !editingMarkup;
  document.querySelector('#center-reference').disabled = copy.disabled || !editingMarkup;
  document.querySelector('#center-all').disabled = copy.disabled;
}

function restoreHistory(index) {
  const state = JSON.parse(history[index]);
  historyIndex = index;
  restoreState(state);
  writeLocal(workspaceKey('autosave'), state);
}

function restoreState(state) {
  restoring = true;
  editingMarkup = state.editingMarkup;
  raw.value = state.raw;
  blocks.replaceChildren();
  for (const { text, style } of state.blocks) applyStyle(addBlock(text), style);
  render();
  restoring = false;
}

function switchWorkspace(next) {
  const gallery = next === 'gallery';
  const home = next === 'home';
  document.querySelector('#home').hidden = !home;
  document.querySelector('#gallery-tools').hidden = !gallery;
  document.querySelector('#text-workspace').hidden = gallery || home;
  for (const tool of ['home', 'profile', 'gift', 'gallery']) {
    const link = document.querySelector('#' + tool + '-mode');
    if (next === tool) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (gallery || home) return;
  if (next === workspace) return;
  workspaceSessions.set(workspace, { state: snapshot(), history, historyIndex });
  workspace = next;
  const saved = workspaceSessions.get(next);
  history = saved?.history || [];
  historyIndex = saved?.historyIndex ?? -1;
  const gift = next === 'gift';
  document.querySelector('#editor-heading').textContent = gift ? 'Gift message' : 'Bio editor';
  document.querySelector('#gift-batch').hidden = !gift;
  raw.setAttribute('aria-label', gift ? 'Gift message markup' : 'Bio markup');
  raw.placeholder = gift ? 'Write your gift message…' : 'Write your bio…';
  copy.textContent = gift ? 'Copy gift message' : 'Copy bio';
  restoreState(saved?.state || readLocal(workspaceKey('autosave'), null)
    || { editingMarkup: true, raw: '', blocks: [{ text: '', style: {} }] });
  finishRender();
  draftName.value = '';
  refreshDrafts();
  resetTemplateForm();
  renderTemplates();
  renderPresets(true);
}

const mobileViewButtons = document.querySelectorAll('button[data-mobile-view]');
const textWorkspace = document.querySelector('#text-workspace');
const mobileViewBar = document.querySelector('.mobile-view');
for (const button of mobileViewButtons) {
  button.addEventListener('click', () => {
    textWorkspace.dataset.mobileView = button.dataset.mobileView;
    for (const option of mobileViewButtons) {
      option.setAttribute('aria-pressed', String(option === button));
    }
    mobileViewBar.scrollIntoView({ block: 'start' });
  });
}
const mobileStatus = document.querySelector('#mobile-editor-status');
new MutationObserver(() => {
  mobileStatus.textContent = status.textContent;
}).observe(status, { childList: true });

const toolGroupButtons = document.querySelectorAll('[data-tool-group]');
function showToolGroup(group) {
  for (const button of toolGroupButtons) {
    const active = button.dataset.toolGroup === group;
    button.setAttribute('aria-pressed', String(active));
    document.getElementById(button.getAttribute('aria-controls')).hidden = !active;
  }
}
for (const button of toolGroupButtons) {
  button.addEventListener('click', () => showToolGroup(button.dataset.toolGroup));
}
for (const button of document.querySelectorAll('[data-jump]')) {
  button.addEventListener('click', () => {
    const heading = document.getElementById(button.dataset.jump);
    heading.scrollIntoView({ block: 'start' });
    heading.focus({ preventScroll: true });
  });
}
const exampleButtons = document.querySelectorAll('[data-example]');
for (const button of exampleButtons) {
  button.addEventListener('click', () => {
    for (const example of exampleButtons) {
      const active = example === button;
      example.setAttribute('aria-pressed', String(active));
      document.querySelector('#example-' + example.dataset.example).hidden = !active;
    }
  });
}

function openMarkup(value, focus = true) {
  editingMarkup = true;
  raw.value = value;
  render();
  if (focus) raw.focus();
}

function replaceSelection(field, value) {
  field.setRangeText(value, field.selectionStart, field.selectionEnd, 'end');
  field.focus();
  render();
}

function measureBioLines(source) {
  const context = document.createElement('canvas').getContext('2d');
  const styles = [{ size: 14, bold: false, italic: false }];
  const font = style => (style.italic ? 'italic ' : '') + (style.bold ? 'bold ' : '') + style.size + 'px Arial';
  return source.split('\n').map(line => {
    context.font = font(styles.at(-1));
    const spaceWidth = context.measureText(' ').width;
    let seenText = false;
    let lineWidth = 0;
    let indentWidth = 0;
    const output = (line.match(/<[^<>]+>|[^<>]+/g) || []).map(token => {
      if (token.startsWith('</')) {
        styles.pop();
        return token;
      }
      if (token.startsWith('<')) {
        const style = { ...styles.at(-1) };
        if (token === '<b>') style.bold = true;
        if (token === '<i>') style.italic = true;
        if (token.startsWith('<size=')) style.size = Number(token.slice(6, -1));
        styles.push(style);
        return token;
      }
      const text = seenText ? token : token.replace(/^[ \t]+/, '');
      context.font = font(styles.at(-1));
      if (!seenText) indentWidth += context.measureText(token.slice(0, token.length - text.length)).width;
      seenText ||= /\S/.test(text);
      lineWidth += context.measureText(text).width;
      return text;
    }).join('');
    return { line, output, seenText, lineWidth, indentWidth, spaceWidth };
  });
}

const profileViewport = document.querySelector('.preview-viewport');
const defaultProfileWidth = measureBioLines('a'.repeat(59))[0].lineWidth
  + measureBioLines('a')[0].lineWidth / 2;
const profileWidthKey = 'profile-maker-wrap-width-v1';
const savedProfileWidth = readLocal(profileWidthKey, null);
let profileContentWidth = Number.isFinite(savedProfileWidth) && savedProfileWidth > 0
  ? savedProfileWidth : defaultProfileWidth;

function fitProfilePreview() {
  const style = getComputedStyle(profileViewport);
  const available = profileViewport.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  if (available <= 0) return;
  const scale = Math.min(1, available / (profileContentWidth + 54));
  previewCard.style.setProperty('--profile-content-width', profileContentWidth + 'px');
  previewCard.style.setProperty('--profile-card-scale', String(scale));
}

new ResizeObserver(fitProfilePreview).observe(profileViewport);

function centeredBio(source, center, offset, first, last) {
  let wideLines = 0;
  const lines = measureBioLines(source).map(({ line, output, seenText, lineWidth, spaceWidth }, index) => {
    if (index < first || index > last || !seenText) return line;
    if (lineWidth / 2 >= center) {
      wideLines++;
      return output;
    }
    const spaces = Math.max(0, Math.round((center - lineWidth / 2) / spaceWidth) + offset);
    return ' '.repeat(spaces) + output;
  });
  return { lines, wideLines };
}

function profilePreviewText(source) {
  if (workspace !== 'profile') return source;
  const offset = Number(centerOffset.value);
  if (!offset || !centerOffset.validity.valid) return source;
  const center = centerReference ?? profileContentWidth / 2;
  const lines = source.split('\n');
  const withOffset = centeredBio(source, center, offset, 0, lines.length - 1).lines;
  const withoutOffset = centeredBio(source, center, 0, 0, lines.length - 1).lines;
  return lines.map((line, index) => line === withOffset[index] ? withoutOffset[index] : line).join('\n');
}

let centerReference = null;
const referenceStatus = document.querySelector('#center-reference-status');
const resetCenterReference = document.querySelector('#center-reset');
function setCenterReference(value, message) {
  centerReference = value;
  referenceStatus.textContent = message;
  resetCenterReference.disabled = value === null;
  writeLocal('profile-maker-centering-reference-v1', value === null ? null : { value, message });
}

document.querySelector('#center-reference').addEventListener('click', () => {
  if (copy.disabled || !editingMarkup) return;
  const index = raw.value.slice(0, raw.selectionStart).split('\n').length - 1;
  const line = measureBioLines(markup.value)[index];
  if (!line?.seenText) {
    referenceStatus.textContent = 'Place the cursor on a line with text.';
    return;
  }
  setCenterReference(line.indentWidth + line.lineWidth / 2, 'Using line ' + (index + 1) + ' as the center reference.');
});
resetCenterReference.addEventListener('click', () => {
  profileContentWidth = defaultProfileWidth;
  writeLocal(profileWidthKey, null);
  fitProfilePreview();
  setCenterReference(null, 'Using the default preview width and midpoint.');
});
document.querySelector('#preview-unwrapped').addEventListener('change', event => {
  preview.classList.toggle('unwrapped-preview', event.target.checked);
});

const wrapTest = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
  + '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const wrapSample = document.querySelector('#wrap-test-sample');
const wrapResult = document.querySelector('#wrap-test-result');
const centerOffset = document.querySelector('#center-offset');
const centerOffsetKey = 'profile-maker-centering-offset-v1';
const savedOffset = readLocal(centerOffsetKey, 0);
if (Number.isInteger(savedOffset) && savedOffset >= -40 && savedOffset <= 40) centerOffset.value = savedOffset;
function saveCenterOffset() {
  if (centerOffset.validity.valid) writeLocal(centerOffsetKey, Number(centerOffset.value));
}
centerOffset.addEventListener('change', saveCenterOffset);
const savedCenterReference = readLocal('profile-maker-centering-reference-v1', null);
if (savedCenterReference && Number.isFinite(savedCenterReference.value) && savedCenterReference.value > 0) {
  setCenterReference(savedCenterReference.value, savedCenterReference.message);
}
document.querySelector('#copy-wrap-test').addEventListener('click', () => {
  wrapSample.hidden = false;
  wrapSample.value = wrapTest;
  copyField(wrapSample, 'Test line copied.', referenceStatus);
});
function applyWrapResult(result, message) {
  if (!result || /[<>\r\n]/.test(result) || result === wrapTest) {
    referenceStatus.textContent = 'Enter only the first full line of plain text from the rendered profile.';
    return;
  }
  const fitted = measureBioLines(result)[0].lineWidth;
  const repeated = /^(.)\1+$/u.exec(result);
  const nextCharacter = wrapTest.startsWith(result) ? wrapTest[result.length] : repeated?.[1];
  const next = nextCharacter ? measureBioLines(result + nextCharacter)[0].lineWidth : fitted;
  profileContentWidth = (fitted + next) / 2;
  writeLocal(profileWidthKey, profileContentWidth);
  fitProfilePreview();
  setCenterReference(profileContentWidth / 2, message);
}
document.querySelector('#apply-wrap-test').addEventListener('click', () => {
  applyWrapResult(wrapResult.value.trim(), 'Using your rendered-profile wrap result as the center reference.');
});
function loadTestedCenterReference(message) {
  wrapResult.value = 'a'.repeat(59);
  applyWrapResult(wrapResult.value, message);
}
document.querySelector('#use-59-a').addEventListener('click', () => {
  loadTestedCenterReference('Using the tested 59 lowercase a’s from the rendered profile.');
});
function loadTestedCenterPreset() {
  centerOffset.value = '23';
  saveCenterOffset();
  loadTestedCenterReference('Loaded 59 lowercase a’s and a +23 space offset. Use Center all to apply.');
}
document.querySelector('#center-tested-preset').addEventListener('click', () => {
  loadTestedCenterPreset();
  render();
});

function centerBio(all) {
  if (copy.disabled || workspace !== 'profile') return;
  if (!centerOffset.validity.valid) {
    status.textContent = 'Use a whole-number offset from −40 to 40 spaces.';
    return;
  }
  const source = markup.value;
  const center = centerReference ?? profileContentWidth / 2;
  if (center <= 0) return;
  const first = all ? 0 : source.slice(0, raw.selectionStart).split('\n').length - 1;
  const selectionEnd = raw.selectionEnd > raw.selectionStart && source[raw.selectionEnd - 1] === '\n'
    ? raw.selectionEnd - 1 : raw.selectionEnd;
  const last = all ? source.split('\n').length - 1 : source.slice(0, selectionEnd).split('\n').length - 1;
  saveCenterOffset();
  const { lines, wideLines } = centeredBio(source, center, Number(centerOffset.value), first, last);
  openMarkup(lines.join('\n'), !all);
  if (!all) {
    const start = first ? lines.slice(0, first).join('\n').length + 1 : 0;
    raw.setSelectionRange(start, start + lines.slice(first, last + 1).join('\n').length);
  }
  status.textContent = wideLines
    ? 'Centered the shorter lines. ' + wideLines + (wideLines === 1 ? ' line reaches' : ' lines reach') + ' the current width estimate.'
    : 'Centered with spaces. Check the result in-game and adjust Offset if needed.';
}

document.querySelector('#center-lines').addEventListener('click', () => centerBio(false));
document.querySelector('#center-all').addEventListener('click', () => centerBio(true));

const galleryFile = document.querySelector('#gallery-file');
const galleryCanvas = document.querySelector('#gallery-canvas');
const galleryStatus = document.querySelector('#gallery-status');
const galleryControls = document.querySelector('#gallery-controls');
const gallery = Object.fromEntries(['ratio', 'zoom', 'x', 'y', 'frame', 'color', 'accent', 'width', 'tone', 'vignette', 'glow', 'keyline']
  .map(name => [name, document.querySelector('#gallery-' + name)]));
let galleryImage;
let galleryRequest = 0;
const galleryLookDefaults = {
  frame: 'none', color: '#d8b67a', accent: '#a77bff', width: '4', tone: 'none',
  vignette: false, glow: false, keyline: false
};
const builtInGalleryLooks = [
  ['Gold portrait', { frame: 'double', color: '#d8b67a', width: '3', tone: 'warm', vignette: true }],
  ['Neon night', { frame: 'gradient', color: '#f37cc7', accent: '#75e7f2', width: '5', tone: 'vivid', glow: true }],
  ['Silver screen', { frame: 'film', color: '#242130', width: '7', tone: 'mono', vignette: true }],
  ['Moon halo', { frame: 'circle', color: '#352950', tone: 'cool', glow: true, keyline: true }],
  ['Soft postcard', { frame: 'corners', color: '#f0b89f', width: '3', tone: 'warm', keyline: true }],
  ['Electric dash', { frame: 'dashed', color: '#7de7cd', width: '3', tone: 'vivid', keyline: true }]
];
const galleryLookKey = 'profile-maker-gallery-looks-v1';
let savedGalleryLooks = readLocal(galleryLookKey, []);
const galleryLookName = document.querySelector('#gallery-look-name');
const galleryLookList = document.querySelector('#gallery-saved-looks');
const galleryLookStatus = document.querySelector('#gallery-look-status');
const galleryApplyLook = document.querySelector('#gallery-apply-look');
const galleryDeleteLook = document.querySelector('#gallery-delete-look');
const galleryLookFile = document.querySelector('#gallery-look-file');
const galleryExportLooks = document.querySelector('#gallery-export-looks');
const galleryLookFormat = 'ankh-dx-gallery-presets';

function readGalleryLook() {
  return Object.fromEntries(Object.keys(galleryLookDefaults).map(key => {
    const field = gallery[key];
    return [key, field.type === 'checkbox' ? field.checked : field.value || galleryLookDefaults[key]];
  }));
}

function applyGalleryLook(name, settings) {
  for (const [key, fallback] of Object.entries(galleryLookDefaults)) {
    const field = gallery[key];
    const value = settings[key] ?? fallback;
    if (field.type === 'checkbox') field.checked = value;
    else field.value = value;
  }
  renderGallery();
  galleryLookStatus.textContent = 'Applied ' + name + '.';
}

function updateGalleryLookActions() {
  galleryApplyLook.disabled = galleryDeleteLook.disabled = !galleryLookList.value;
}

function showSavedGalleryLooks(selected = '') {
  galleryLookList.replaceChildren(new Option('Saved presets', ''));
  for (const { name } of savedGalleryLooks) galleryLookList.add(new Option(name, name));
  galleryLookList.value = selected;
  updateGalleryLookActions();
  galleryExportLooks.disabled = !savedGalleryLooks.length;
}

for (const [name, settings] of builtInGalleryLooks) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = name;
  button.style.setProperty('--look-color', settings.color);
  button.addEventListener('click', () => applyGalleryLook(name, settings));
  document.querySelector('#gallery-built-in-looks').append(button);
}
galleryLookList.addEventListener('change', updateGalleryLookActions);
document.querySelector('#gallery-save-look').addEventListener('click', () => {
  const name = galleryLookName.value.trim();
  if (!name) {
    galleryLookStatus.textContent = 'Enter a name for your preset.';
    galleryLookName.focus();
    return;
  }
  if (!gallery.width.validity.valid) {
    galleryLookStatus.textContent = 'Enter a frame width from 1 to 16%.';
    return;
  }
  const previous = savedGalleryLooks.find(preset => preset.name === name);
  if (previous && !window.confirm('Replace the saved preset “' + name + '”?')) return;
  savedGalleryLooks = [...savedGalleryLooks.filter(preset => preset.name !== name), { name, settings: readGalleryLook() }];
  const persisted = writeLocal(galleryLookKey, savedGalleryLooks);
  showSavedGalleryLooks(name);
  galleryLookStatus.textContent = persisted ? 'Saved ' + name + ' in this browser.' : 'Saved for this session. Browser storage is unavailable.';
});
galleryApplyLook.addEventListener('click', () => {
  const preset = savedGalleryLooks.find(entry => entry.name === galleryLookList.value);
  if (preset) applyGalleryLook(preset.name, preset.settings);
});
galleryDeleteLook.addEventListener('click', () => {
  const name = galleryLookList.value;
  if (!name || !window.confirm('Delete the saved preset “' + name + '”?')) return;
  savedGalleryLooks = savedGalleryLooks.filter(preset => preset.name !== name);
  const persisted = writeLocal(galleryLookKey, savedGalleryLooks);
  showSavedGalleryLooks();
  galleryLookStatus.textContent = persisted ? 'Deleted ' + name + '.' : 'Removed for this session. Browser storage is unavailable.';
});

function galleryLookFromFile(entry) {
  if (!entry || typeof entry.name !== 'string' || !entry.name.trim() ||
      !entry.settings || typeof entry.settings !== 'object') return null;
  const { frame, color, accent, width, tone, vignette, glow, keyline } = entry.settings;
  if (![...gallery.frame.options].some(option => option.value === frame) ||
      ![...gallery.tone.options].some(option => option.value === tone) ||
      ![color, accent].every(value => typeof value === 'string' && /^#[\da-f]{6}$/i.test(value)) ||
      ![vignette, glow, keyline].every(value => typeof value === 'boolean') ||
      !['string', 'number'].includes(typeof width) || !/^(?:[1-9]|1[0-6])$/.test(String(width))) return null;
  return {
    name: entry.name.trim().slice(0, 60),
    settings: { frame, color: color.toLowerCase(), accent: accent.toLowerCase(), width: String(width), tone, vignette, glow, keyline }
  };
}

document.querySelector('#gallery-import-looks').addEventListener('click', () => galleryLookFile.click());
galleryLookFile.addEventListener('change', async () => {
  const file = galleryLookFile.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (data?.format !== galleryLookFormat || data.version !== 1 || !Array.isArray(data.presets)) {
      throw new Error('Invalid preset library');
    }
    const incoming = data.presets.map(galleryLookFromFile);
    if (incoming.some(preset => !preset)) throw new Error('Invalid preset');
    let imported = 0;
    for (const preset of incoming) {
      const signature = JSON.stringify(preset.settings);
      let name = preset.name;
      let suffix = 2;
      let match = savedGalleryLooks.find(entry => entry.name === name);
      while (match && JSON.stringify(match.settings) !== signature) {
        const ending = ' (' + suffix++ + ')';
        name = preset.name.slice(0, 60 - ending.length) + ending;
        match = savedGalleryLooks.find(entry => entry.name === name);
      }
      if (match) continue;
      savedGalleryLooks.push({ name, settings: preset.settings });
      imported++;
    }
    const saved = writeLocal(galleryLookKey, savedGalleryLooks);
    showSavedGalleryLooks(galleryLookList.value);
    galleryLookStatus.textContent = !saved ? 'Presets are available for this session. Browser storage is unavailable.'
      : imported ? 'Imported ' + imported + (imported === 1 ? ' preset.' : ' presets.')
      : 'No new presets to import.';
  } catch {
    galleryLookStatus.textContent = 'Choose a valid Ankh DX Tools Gallery preset file.';
  } finally {
    galleryLookFile.value = '';
  }
});
galleryExportLooks.addEventListener('click', () => {
  const data = { format: galleryLookFormat, version: 1, presets: savedGalleryLooks };
  downloadFile(JSON.stringify(data, null, 2), 'ankh-gallery-presets.json', 'application/json;charset=utf-8');
});
showSavedGalleryLooks();
const gallerySwatchKey = 'profile-maker-gallery-swatches-v1';
const galleryPresets = [
  ['Black', '#17171d'], ['White', '#ffffff'], ['Gold', '#d8b67a'],
  ['Rose', '#e97994'], ['Lavender', '#a77bff'], ['Teal', '#4ebdb1']
];
let gallerySavedSwatches = readLocal(gallerySwatchKey, []);
const galleryPalette = document.querySelector('#gallery-palette');
const gallerySwatches = document.querySelector('#gallery-swatches');
const gallerySaveSwatch = document.querySelector('#gallery-save-swatch');
const galleryRemoveSwatch = document.querySelector('#gallery-remove-swatch');
const galleryEyedropper = document.querySelector('#gallery-eyedropper');
const sampler = document.createElement('canvas');
sampler.width = sampler.height = 1;
const sampleContext = sampler.getContext('2d', { willReadFrequently: true });
let galleryCrop;
let galleryPan;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const galleryNumber = (field, fallback) => field.value
  ? clamp(Number(field.value), Number(field.min), Number(field.max)) : fallback;

function setGalleryPosition(x, y, crop = galleryCrop) {
  if (!crop) return;
  const pan = (start, remaining) => remaining > 0 ? Math.round(clamp(100 * start / remaining, 0, 100)) : 50;
  gallery.x.value = pan(x, galleryImage.naturalWidth - crop.width);
  gallery.y.value = pan(y, galleryImage.naturalHeight - crop.height);
}

function galleryZoomBy(delta, anchorX = .5, anchorY = .5) {
  if (!galleryCrop) return;
  const oldZoom = galleryNumber(gallery.zoom, 100);
  const newZoom = clamp(oldZoom + delta, 100, 400);
  if (newZoom === oldZoom) return;
  const crop = galleryCrop;
  const width = crop.width * oldZoom / newZoom;
  const height = crop.height * oldZoom / newZoom;
  gallery.zoom.value = newZoom;
  setGalleryPosition(crop.x + (crop.width - width) * anchorX,
    crop.y + (crop.height - height) * anchorY, { width, height });
  renderGallery();
}

galleryCanvas.addEventListener('pointerdown', event => {
  if (galleryEyedropper.getAttribute('aria-pressed') === 'true' || !galleryCrop || event.button !== 0 || !event.isPrimary) return;
  galleryCanvas.focus({ preventScroll: true });
  galleryCanvas.setPointerCapture(event.pointerId);
  galleryPan = { pointer: event.pointerId, x: event.clientX, y: event.clientY, crop: galleryCrop };
  galleryCanvas.classList.add('is-panning');
});
galleryCanvas.addEventListener('pointermove', event => {
  if (event.pointerId !== galleryPan?.pointer) return;
  const { crop, x, y } = galleryPan;
  const rect = galleryCanvas.getBoundingClientRect();
  setGalleryPosition(crop.x - (event.clientX - x) * crop.width / rect.width,
    crop.y - (event.clientY - y) * crop.height / rect.height);
  renderGallery();
});
galleryCanvas.addEventListener('lostpointercapture', () => {
  galleryPan = null;
  galleryCanvas.classList.remove('is-panning');
});
galleryCanvas.addEventListener('wheel', event => {
  if (document.activeElement !== galleryCanvas || !galleryCrop) return;
  event.preventDefault();
  const rect = galleryCanvas.getBoundingClientRect();
  galleryZoomBy(event.deltaY < 0 ? 10 : -10,
    (event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
}, { passive: false });
galleryCanvas.addEventListener('keydown', event => {
  if (!galleryCrop) return;
  const movements = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  const move = movements[event.key];
  if (move) {
    event.preventDefault();
    const step = event.shiftKey ? .1 : .025;
    setGalleryPosition(galleryCrop.x + move[0] * galleryCrop.width * step,
      galleryCrop.y + move[1] * galleryCrop.height * step);
    renderGallery();
  } else if (['+', '=', '−', '-'].includes(event.key)) {
    event.preventDefault();
    galleryZoomBy(['+', '='].includes(event.key) ? 10 : -10);
  }
});
document.querySelector('#gallery-zoom-out').addEventListener('click', () => galleryZoomBy(-10));
document.querySelector('#gallery-zoom-in').addEventListener('click', () => galleryZoomBy(10));
document.querySelector('#gallery-reset-crop').addEventListener('click', () => {
  gallery.zoom.value = '100';
  gallery.x.value = gallery.y.value = '50';
  renderGallery();
});

function setGallerySampling(enabled) {
  galleryEyedropper.setAttribute('aria-pressed', String(enabled));
  galleryCanvas.classList.toggle('is-sampling', enabled);
}

function applySampledColor(color) {
  gallery.color.value = color;
  setGallerySampling(false);
  renderGallery();
  galleryStatus.textContent = 'Picked ' + gallery.color.value + '. Save it as a swatch to reuse it.';
}

galleryEyedropper.addEventListener('click', async () => {
  if (typeof window.EyeDropper === 'function') {
    setGallerySampling(false);
    galleryEyedropper.disabled = true;
    try {
      const { sRGBHex } = await new window.EyeDropper().open();
      applySampledColor(sRGBHex);
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
    } finally {
      galleryEyedropper.disabled = false;
    }
  }
  const enabled = galleryEyedropper.getAttribute('aria-pressed') !== 'true';
  setGallerySampling(enabled);
  if (enabled) galleryStatus.textContent = 'Click the photo to pick a colour. Press Escape to cancel.';
  else renderGallery();
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && galleryEyedropper.getAttribute('aria-pressed') === 'true') {
    setGallerySampling(false);
    renderGallery();
  }
});

galleryCanvas.addEventListener('click', event => {
  if (galleryEyedropper.getAttribute('aria-pressed') !== 'true' || !galleryCrop) return;
  const rect = galleryCanvas.getBoundingClientRect();
  const x = (event.clientX - rect.left - galleryCanvas.clientLeft) / galleryCanvas.clientWidth;
  const y = (event.clientY - rect.top - galleryCanvas.clientTop) / galleryCanvas.clientHeight;
  if (x < 0 || x >= 1 || y < 0 || y >= 1 ||
      (gallery.frame.value === 'circle' && Math.hypot(x - 0.5, y - 0.5) > 0.5)) {
    galleryStatus.textContent = 'Click inside the photo to pick a colour.';
    return;
  }
  const sourceX = Math.floor(galleryCrop.x + x * galleryCrop.width);
  const sourceY = Math.floor(galleryCrop.y + y * galleryCrop.height);
  sampleContext.clearRect(0, 0, 1, 1);
  sampleContext.drawImage(galleryImage, sourceX, sourceY, 1, 1, 0, 0, 1, 1);
  const [red, green, blue, alpha] = sampleContext.getImageData(0, 0, 1, 1).data;
  if (!alpha) {
    galleryStatus.textContent = 'That pixel is transparent. Pick another spot.';
    return;
  }
  applySampledColor('#' + [red, green, blue].map(channel => channel.toString(16).padStart(2, '0')).join(''));
});

function renderGallerySwatches() {
  const active = document.activeElement?.dataset.swatch;
  gallerySwatches.replaceChildren();
  for (const [label, color] of [...galleryPresets, ...gallerySavedSwatches.map(color => [color, color])]) {
    const swatch = document.createElement('button');
    swatch.type = 'button';
    swatch.className = 'gallery-swatch';
    swatch.style.background = color;
    swatch.dataset.swatch = color;
    swatch.setAttribute('aria-label', label + ' frame colour');
    swatch.setAttribute('aria-pressed', String(gallery.color.value === color));
    swatch.title = label;
    swatch.addEventListener('click', () => {
      gallery.color.value = color;
      renderGallery();
    });
    gallerySwatches.append(swatch);
    if (active === color) swatch.focus();
  }
  gallerySaveSwatch.disabled = galleryPresets.some(([, color]) => color === gallery.color.value) ||
    gallerySavedSwatches.includes(gallery.color.value);
  galleryRemoveSwatch.disabled = !gallerySavedSwatches.includes(gallery.color.value);
}

for (const [button, update] of [
  [gallerySaveSwatch, color => [...gallerySavedSwatches, color]],
  [galleryRemoveSwatch, color => gallerySavedSwatches.filter(saved => saved !== color)]
]) {
  button.addEventListener('click', () => {
    gallerySavedSwatches = update(gallery.color.value);
    renderGallerySwatches();
    if (!writeLocal(gallerySwatchKey, gallerySavedSwatches)) {
      galleryStatus.textContent = 'Swatches are available for this session.';
    }
  });
}

function renderGallery() {
  if (!galleryImage) return;
  const { naturalWidth, naturalHeight } = galleryImage;
  const circle = gallery.frame.value === 'circle';
  const ratio = circle ? 1 : gallery.ratio.value === 'original' ? naturalWidth / naturalHeight : Number(gallery.ratio.value);
  const sourceWidth = Math.min(naturalWidth, naturalHeight * ratio) * 100 / galleryNumber(gallery.zoom, 100);
  const sourceHeight = sourceWidth / ratio;
  const sourceX = (naturalWidth - sourceWidth) * galleryNumber(gallery.x, 50) / 100;
  const sourceY = (naturalHeight - sourceHeight) * galleryNumber(gallery.y, 50) / 100;
  galleryCrop = { x: sourceX, y: sourceY, width: sourceWidth, height: sourceHeight };
  const scale = Math.min(1, 2048 / Math.max(sourceWidth, sourceHeight));
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));
  galleryCanvas.width = width;
  galleryCanvas.height = height;
  galleryCanvas.style.setProperty('--gallery-image-ratio', String(width / height));
  const context = galleryCanvas.getContext('2d');
  context.imageSmoothingQuality = 'high';
  if (circle) {
    context.fillStyle = gallery.color.value;
    context.fillRect(0, 0, width, height);
    context.save();
    context.beginPath();
    context.arc(width / 2, height / 2, width / 2, 0, 2 * Math.PI);
    context.clip();
  }
  context.filter = {
    none: 'none', mono: 'grayscale(1)', warm: 'sepia(.28) saturate(1.15)',
    cool: 'sepia(.15) hue-rotate(155deg) saturate(1.2)', vivid: 'saturate(1.45) contrast(1.08)'
  }[gallery.tone.value];
  context.drawImage(galleryImage, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, width, height);
  context.filter = 'none';
  drawGalleryEffects(context, width, height, circle);
  if (circle) context.restore();
  else drawGalleryFrame(context, width, height);
  gallery.x.disabled = naturalWidth - sourceWidth < 0.01;
  gallery.y.disabled = naturalHeight - sourceHeight < 0.01;
  gallery.ratio.disabled = circle;
  gallery.color.disabled = gallery.frame.value === 'none' && !gallery.glow.checked && !gallery.keyline.checked;
  gallery.width.disabled = circle || gallery.frame.value === 'none';
  document.querySelector('#gallery-accent-label').hidden = gallery.frame.value !== 'gradient';
  galleryPalette.hidden = gallery.color.disabled;
  if (galleryPalette.hidden) setGallerySampling(false);
  if (!galleryPalette.hidden) renderGallerySwatches();
  galleryStatus.textContent = width + ' × ' + height + ' px' + (circle ? ' · Square crop for circle frame' : '');
}

function drawGalleryEffects(context, width, height, circle) {
  const size = Math.min(width, height);
  const radius = circle ? size / 2 : Math.hypot(width, height) / 2;
  for (const [enabled, color, start] of [
    [gallery.vignette.checked, '#101019c9', .36],
    [gallery.glow.checked, gallery.color.value + 'a8', .75]
  ]) {
    if (!enabled) continue;
    const gradient = context.createRadialGradient(width / 2, height / 2, radius * start, width / 2, height / 2, radius);
    gradient.addColorStop(0, color.slice(0, 7) + '00');
    gradient.addColorStop(1, color);
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
  }
  if (!gallery.keyline.checked) return;
  const frameWidth = gallery.frame.value === 'none' || circle ? 0 : galleryNumber(gallery.width, 4) / 100;
  const inset = size * (Math.max(.035, frameWidth * 2) + .015);
  context.strokeStyle = gallery.color.value;
  context.lineWidth = Math.max(1, size * .005);
  if (circle) {
    context.beginPath();
    context.arc(width / 2, height / 2, radius - inset, 0, 2 * Math.PI);
    context.stroke();
  } else context.strokeRect(inset, inset, width - inset * 2, height - inset * 2);
}

function drawGalleryFrame(context, width, height) {
  const style = gallery.frame.value;
  if (style === 'none') return;
  const size = Math.min(width, height);
  const thickness = size * galleryNumber(gallery.width, 4) / 100;
  context.strokeStyle = gallery.color.value;
  context.lineWidth = thickness;
  if (style === 'corners') {
    const inset = thickness / 2;
    const length = size * 0.23;
    context.beginPath();
    for (const [x, y, dx, dy] of [
      [inset, inset, 1, 1], [width - inset, inset, -1, 1],
      [inset, height - inset, 1, -1], [width - inset, height - inset, -1, -1]
    ]) {
      context.moveTo(x, y + dy * length);
      context.lineTo(x, y);
      context.lineTo(x + dx * length, y);
    }
    context.stroke();
    return;
  }
  const inset = thickness / 2;
  if (style === 'gradient') {
    const gradient = context.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, gallery.color.value);
    gradient.addColorStop(1, gallery.accent.value);
    context.strokeStyle = gradient;
  }
  if (style === 'dashed') context.setLineDash([thickness * 1.8, thickness]);
  context.strokeRect(inset, inset, width - thickness, height - thickness);
  context.setLineDash([]);
  if (style === 'double') {
    const inner = thickness * 1.65;
    context.lineWidth = thickness / 3;
    context.strokeRect(inner, inner, width - 2 * inner, height - 2 * inner);
  }
  if (style === 'film') {
    context.fillStyle = '#ffffffab';
    const step = thickness * 1.6;
    for (let x = step; x + thickness < width - step; x += step) {
      context.fillRect(x, thickness * .3, thickness * .72, thickness * .4);
      context.fillRect(x, height - thickness * .7, thickness * .72, thickness * .4);
    }
  }
}

async function openGalleryPhoto(file) {
  if (!file) return;
  const request = ++galleryRequest;
  const image = new Image();
  const url = URL.createObjectURL(file);
  image.src = url;
  try {
    await image.decode();
    if (request !== galleryRequest) return;
    galleryImage = image;
    document.querySelector('#gallery-drop-title').textContent = 'Drop a photo to replace it';
    document.querySelector('#gallery-file-name').textContent = file.name;
    document.querySelector('#gallery-choose').textContent = 'Replace photo';
    setGallerySampling(false);
    gallery.zoom.value = '100';
    gallery.x.value = gallery.y.value = '50';
    galleryControls.hidden = false;
    renderGallery();
  } catch {
    if (request === galleryRequest) galleryStatus.textContent = 'Could not open this photo. Try a PNG, JPEG, or WebP.';
  } finally {
    URL.revokeObjectURL(url);
    if (request === galleryRequest) galleryFile.value = '';
  }
}

document.querySelector('#gallery-choose').addEventListener('click', () => galleryFile.click());
galleryFile.addEventListener('change', () => openGalleryPhoto(galleryFile.files[0]));
const galleryDrop = document.querySelector('#gallery-drop');
galleryDrop.addEventListener('dragover', event => {
  if (!event.dataTransfer.types.includes('Files')) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'copy';
  galleryDrop.classList.add('is-dragging');
});
galleryDrop.addEventListener('dragleave', event => {
  if (!galleryDrop.contains(event.relatedTarget)) galleryDrop.classList.remove('is-dragging');
});
galleryDrop.addEventListener('drop', event => {
  event.preventDefault();
  galleryDrop.classList.remove('is-dragging');
  openGalleryPhoto(event.dataTransfer.files[0]);
});
for (const field of Object.values(gallery)) field.addEventListener('input', renderGallery);
document.querySelector('#gallery-export').addEventListener('click', () => {
  if (!galleryImage) return;
  galleryCanvas.toBlob(blob => {
    if (blob) downloadFile(blob, '3dx-gallery-photo.png', 'image/png');
    else galleryStatus.textContent = 'Could not create the PNG.';
  }, 'image/png');
});

const tagSuggestions = document.querySelector('#tag-suggestions');
const supportedTags = { b: '<b>', i: '<i>', size: '<size=24>', color: '<color=#a77bff>' };
function tagPrefix() {
  if (!editingMarkup || raw.selectionStart !== raw.selectionEnd) return null;
  return raw.value.slice(0, raw.selectionStart).match(/<\/?[a-z]*$/i);
}

function completeTag(tag) {
  const prefix = tagPrefix();
  if (!prefix) return;
  const closing = '</' + tag + '>';
  const opening = prefix[0].startsWith('</') ? '' : supportedTags[tag];
  raw.setRangeText(opening + closing, prefix.index, raw.selectionStart, 'end');
  if (opening) raw.setSelectionRange(prefix.index + opening.length, prefix.index + opening.length);
  raw.focus();
  render();
}

function updateTagSuggestions() {
  const prefix = tagPrefix();
  const query = prefix?.[0].replace(/^<\/?/, '').toLowerCase();
  const tags = prefix ? Object.keys(supportedTags).filter(tag => tag.startsWith(query)) : [];
  tagSuggestions.replaceChildren();
  tagSuggestions.hidden = !tags.length;
  for (const tag of tags) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = prefix[0].startsWith('</') ? '</' + tag + '>' : supportedTags[tag];
    button.addEventListener('click', () => completeTag(tag));
    tagSuggestions.append(button);
  }
}

raw.addEventListener('click', updateTagSuggestions);
raw.addEventListener('keyup', event => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) updateTagSuggestions();
});
raw.addEventListener('keydown', event => {
  if (event.key === 'Enter' && !tagSuggestions.hidden) {
    event.preventDefault();
    tagSuggestions.firstElementChild.click();
  }
});

const findText = document.querySelector('#find-text');
const replaceText = document.querySelector('#replace-text');
let lastMatch;
findText.addEventListener('input', () => { lastMatch = null; });
function findMatches() {
  const query = findText.value;
  if (!query) return [];
  const fields = editingMarkup ? [raw] : Array.from(blocks.querySelectorAll('textarea'));
  const matches = [];
  for (const field of fields) {
    const segments = editingMarkup ? field.value.matchAll(/<[^<>]*(?:>|$)|[^<>]+|[<>]/g)
      : [{ 0: field.value, index: 0 }];
    for (const { 0: segment, index } of segments) {
      if (editingMarkup && /[<>]/.test(segment)) continue;
      for (let start = segment.indexOf(query); start !== -1; start = segment.indexOf(query, start + query.length)) {
        matches.push({ field, start: index + start, end: index + start + query.length });
      }
    }
  }
  return matches;
}

function runSearch(action) {
  const matches = findMatches();
  if (!matches.length) {
    status.textContent = findText.value ? 'No matching text.' : 'Enter text to find.';
    return;
  }
  const selected = matches.findIndex(({ field, start, end }) =>
    field === lastMatch?.field && start === lastMatch.start && end === lastMatch.end
    && field.selectionStart === start && field.selectionEnd === end);
  const following = lastMatch ? matches.findIndex(({ field, start }) =>
    field === lastMatch.field ? start >= lastMatch.end
      : Boolean(lastMatch.field.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING)
  ) : 0;
  const next = selected >= 0 ? (selected + 1) % matches.length : Math.max(0, following);
  if (action === 'find') {
    lastMatch = matches[next];
    lastMatch.field.focus();
    lastMatch.field.setSelectionRange(lastMatch.start, lastMatch.end);
    status.textContent = 'Match ' + (next + 1) + ' of ' + matches.length + '.';
    return;
  }
  if (/[<>]/.test(replaceText.value)) {
    status.textContent = 'Replacement text must be plain text without angle brackets.';
    return;
  }
  const targets = action === 'all' ? matches.reverse() : [matches[selected >= 0 ? selected : next]];
  for (const { field, start, end } of targets) field.setRangeText(replaceText.value, start, end, 'end');
  const { field, start } = targets[0];
  lastMatch = action === 'all' ? null : { field, start, end: start + replaceText.value.length };
  render();
  if (!status.textContent) status.textContent = 'Replaced ' + targets.length + (targets.length === 1 ? ' match.' : ' matches.');
}

document.querySelector('#find-next').addEventListener('click', () => runSearch('find'));
document.querySelector('#replace-next').addEventListener('click', () => runSearch('next'));
document.querySelector('#replace-all').addEventListener('click', () => runSearch('all'));

function currentField() {
  return editingMarkup ? raw : blocks.contains(activeField) ? activeField : blocks.querySelector('textarea');
}

document.querySelector('#insert-frame').addEventListener('click', () => {
  const width = document.querySelector('#frame-width');
  const title = document.querySelector('#frame-title').value.trim();
  if (!width.value || !width.validity.valid || /[<>]/.test(title)) {
    status.textContent = 'Enter a width from 4 to 40 and a title without angle brackets.';
    return;
  }
  const line = '═'.repeat(Number(width.value));
  const text = ['╔' + line + '╗', title || 'Your title', '╚' + line + '╝'].join('\n');
  if (editingMarkup) replaceSelection(raw, text);
  else appendTemplate([{ text }]);
});

const paletteColor = document.querySelector('#palette-color');
const savedColors = document.querySelector('#saved-colors');
const colorsKey = 'profile-maker-colors-v1';
let colors = readLocal(colorsKey, []);
function applyPalette(start, end = start) {
  paletteColor.value = start;
  document.querySelector('#raw-color').value = start;
  document.querySelector('#end-color').value = end;
  if (editingMarkup) return;
  const block = currentField().closest('.block');
  block.querySelector('.color').value = start;
  block.querySelector('.use-color').checked = true;
  render();
}

for (const [label, start, end] of [
  ['Pastel', '#edb4f4', '#b6e4ff'], ['Neon', '#fa4fff', '#54f8d5'],
  ['Gold', '#ffd77c', '#ec9c42'], ['Sunset', '#ff9862', '#d263ba']
]) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.addEventListener('click', () => applyPalette(start, end));
  document.querySelector('#palettes').append(button);
}

function renderSavedColors() {
  savedColors.replaceChildren();
  for (const color of colors) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = color;
    button.style.borderColor = color;
    button.addEventListener('click', () => applyPalette(color));
    savedColors.append(button);
  }
}

for (const [id, update] of [
  ['#save-color', color => [...new Set([...colors, color])]],
  ['#remove-color', color => colors.filter(saved => saved !== color)]
]) {
  document.querySelector(id).addEventListener('click', () => {
    colors = update(paletteColor.value);
    renderSavedColors();
    if (!writeLocal(colorsKey, colors)) status.textContent = 'Colours are available for this session.';
  });
}
renderSavedColors();

const recipients = document.querySelector('#recipients');
const giftResults = document.querySelector('#gift-results');
function renderGifts() {
  giftResults.replaceChildren();
  const names = recipients.value.split('\n').map(name => name.trim()).filter(Boolean);
  if (!names.length) return;
  if (copy.disabled || !markup.value.includes('%username%')) {
    giftResults.textContent = 'Add %username% to a valid gift message to generate personalized copies.';
    return;
  }
  for (const name of names) {
    const row = document.createElement('div');
    const label = document.createElement('p');
    row.append(label);
    giftResults.append(row);
    if (/[<>]/.test(name)) {
      label.textContent = name + ' · Remove angle brackets from this name.';
      continue;
    }
    const message = markup.value.replaceAll('%username%', () => name);
    const bytes = lengthEncoder.encode(message).length;
    label.textContent = name + ' · ' + message.length + ' characters · ' + bytes + ' bytes'
      + (message.length > 240 || bytes > 255 ? ' · Above reported limit' : '');
    const field = document.createElement('textarea');
    field.value = message;
    field.readOnly = true;
    field.rows = 2;
    field.setAttribute('aria-label', 'Gift for ' + name);
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Copy gift for ' + name;
    button.addEventListener('click', () => copyField(field, 'Gift message copied.'));
    row.append(field, button);
  }
}
recipients.addEventListener('input', renderGifts);
document.querySelector('#insert-recipient').addEventListener('click', () => replaceSelection(raw, '%username%'));

const gradientMode = document.querySelector('#gradient-mode');
const gradientStops = document.querySelector('#gradient-stops');
const customGradient = document.querySelector('#gradient-custom');
const addStop = document.querySelector('#add-gradient-stop');
const rainbowColors = ['#ff5573', '#ff9a54', '#ffe266', '#6ce38a', '#51ceff', '#8476ff', '#ef79df'];

function updateGradientStops() {
  const stops = Array.from(gradientStops.children);
  stops.forEach((stop, index) => {
    stop.querySelector('input').setAttribute('aria-label', 'Color stop ' + (index + 1));
    const remove = stop.querySelector('button');
    remove.setAttribute('aria-label', 'Remove color stop ' + (index + 1));
    remove.disabled = stops.length <= 2;
  });
  addStop.disabled = stops.length >= 12;
}

function appendGradientStop(color) {
  const stop = document.createElement('span');
  stop.className = 'actions';
  const input = document.createElement('input');
  input.type = 'color';
  input.value = color;
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.textContent = '×';
  remove.addEventListener('click', () => {
    stop.remove();
    updateGradientStops();
    addStop.focus();
  });
  stop.append(input, remove);
  gradientStops.append(stop);
  updateGradientStops();
  return input;
}

gradientMode.addEventListener('change', () => {
  const custom = gradientMode.value === 'custom';
  customGradient.hidden = !custom;
  document.querySelector('#end-color').hidden = gradientMode.value !== 'two';
  if (custom && !gradientStops.children.length) {
    appendGradientStop(document.querySelector('#raw-color').value);
    appendGradientStop('#ffc478');
    appendGradientStop(document.querySelector('#end-color').value);
  }
});
addStop.addEventListener('click', () => {
  appendGradientStop(gradientStops.lastElementChild.querySelector('input').value).focus();
});

function gradientText(text, unit, colors) {
  const parts = unit === 'line' ? text.split(/(\n)/)
    : unit === 'word' ? text.split(/(\s+)/)
    : Array.from(new Intl.Segmenter().segment(text), item => item.segment);
  const channels = hex => [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16));
  const stops = colors.map(channels);
  const coloredParts = parts.filter(part => /\S/.test(part)).length;
  let index = 0;
  return parts.map(part => {
    if (!/\S/.test(part)) return part;
    const progress = index++ * (stops.length - 1) / Math.max(1, coloredParts - 1);
    const segment = Math.min(Math.floor(progress), stops.length - 2);
    const startRgb = stops[segment];
    const endRgb = stops[segment + 1];
    const hex = startRgb.map((start, channel) =>
      Math.round(start + (endRgb[channel] - start) * (progress - segment)).toString(16).padStart(2, '0')
    ).join('');
    return '<color=#' + hex + '>' + part + '</color>';
  }).join('');
}

function unicodeStyle(text, style) {
  const smallCaps = Array.from('ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ');
  if (style === 'small-caps') {
    return text.replace(/[a-z]/gi, letter => smallCaps[letter.toLowerCase().charCodeAt(0) - 97]);
  }
  if (style === 'fullwidth') {
    return text.replace(/[A-Za-z0-9]/g, character => String.fromCodePoint(character.charCodeAt(0) + 0xfee0));
  }
  if (style === 'circled') {
    return text.replace(/[A-Za-z0-9]/g, character => {
      const code = character.charCodeAt(0);
      if (code >= 97) return String.fromCodePoint(0x24d0 + code - 97);
      if (code >= 65) return String.fromCodePoint(0x24b6 + code - 65);
      return code === 48 ? '⓪' : String.fromCodePoint(0x2460 + code - 49);
    });
  }
  if (style === 'monospace') {
    return text.replace(/[A-Za-z0-9]/g, character => {
      const code = character.charCodeAt(0);
      if (code >= 97) return String.fromCodePoint(0x1d68a + code - 97);
      if (code >= 65) return String.fromCodePoint(0x1d670 + code - 65);
      return String.fromCodePoint(0x1d7f6 + code - 48);
    });
  }
  if (style === 'superscript') {
    const digits = '⁰¹²³⁴⁵⁶⁷⁸⁹';
    const letters = new Map(Object.entries({
      a: 'ᵃ', b: 'ᵇ', c: 'ᶜ', d: 'ᵈ', e: 'ᵉ', f: 'ᶠ', g: 'ᵍ', h: 'ʰ', i: 'ⁱ', j: 'ʲ', k: 'ᵏ', l: 'ˡ',
      m: 'ᵐ', n: 'ⁿ', o: 'ᵒ', p: 'ᵖ', r: 'ʳ', s: 'ˢ', t: 'ᵗ', u: 'ᵘ', v: 'ᵛ', w: 'ʷ', x: 'ˣ', y: 'ʸ', z: 'ᶻ'
    }));
    return text.replace(/[A-Za-z0-9]/g, character =>
      /\d/.test(character) ? digits[Number(character)] : letters.get(character.toLowerCase()) ?? character
    );
  }
  if (style === 'script') {
    const exceptions = { B: 'ℬ', E: 'ℰ', F: 'ℱ', H: 'ℋ', I: 'ℐ', L: 'ℒ', M: 'ℳ', R: 'ℛ', e: 'ℯ', g: 'ℊ', o: 'ℴ' };
    return text.replace(/[A-Za-z]/g, letter => {
      const code = letter.charCodeAt(0);
      return exceptions[letter] || String.fromCodePoint(code >= 97 ? 0x1d4b6 + code - 97 : 0x1d49c + code - 65);
    });
  }
  if (style === 'flipped' || style === 'mirrored') {
    const letters = style === 'flipped'
      ? 'ɐqɔpǝɟƃɥᴉɾʞlɯuodbɹsʇnʌʍxʎz'
      : 'ɒdɔbɘǫǥʜiꞁʞlmoopǫɿꙅƚuvwxyz';
    const map = Array.from(letters);
    const segmenter = new Intl.Segmenter();
    return text.split('\n').map(line => Array.from(segmenter.segment(line), ({ segment }) => {
      if (!/^[a-z]$/i.test(segment)) return segment;
      return map[segment.toLowerCase().charCodeAt(0) - 97] ?? segment;
    }).reverse().join('')).join('\n');
  }
  const mark = { dotted: '\u0307', underline: '\u0332', slashed: '\u0338' }[style];
  return Array.from(new Intl.Segmenter().segment(text), ({ segment }) =>
    /\S/.test(segment) ? segment + mark : segment
  ).join('');
}

const unicodeInput = document.querySelector('#unicode-input');
const unicodeResults = document.querySelector('#unicode-styles');
const unicodeStatus = document.querySelector('#unicode-status');
const unicodeRows = [
  ['small-caps', 'Small caps'], ['circled', 'Circled'], ['fullwidth', 'Full-width'],
  ['monospace', 'Monospace'], ['superscript', 'Superscript'], ['script', 'Script'],
  ['flipped', 'Upside down'], ['mirrored', 'Mirrored'], ['slashed', 'Slashed'],
  ['underline', 'Underline'], ['dotted', 'Dotted']
].map(([style, label]) => {
  const row = document.createElement('div');
  row.className = 'unicode-row';
  const fieldLabel = document.createElement('label');
  fieldLabel.textContent = label;
  const field = document.createElement('textarea');
  field.rows = 1;
  field.readOnly = true;
  fieldLabel.append(field);
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Copy';
  button.setAttribute('aria-label', 'Copy ' + label.toLowerCase() + ' text');
  button.addEventListener('click', () => copyField(field, label + ' text copied.', unicodeStatus));
  row.append(fieldLabel, button);
  unicodeResults.append(row);
  return { style, field, button };
});

function renderUnicodeSampler() {
  const value = unicodeInput.value;
  const hasAngles = /[<>]/.test(value);
  for (const { style, field, button } of unicodeRows) {
    field.value = unicodeStyle(value, style);
    button.disabled = !value.trim() || hasAngles;
  }
  unicodeStatus.textContent = hasAngles ? 'Remove angle brackets to copy styled text.' : '';
}
unicodeInput.addEventListener('input', renderUnicodeSampler);
renderUnicodeSampler();

function markupForPreset(lines) {
  return lines.map(({ text, style }) => text && style ? outputText(text, style) : text).join('\n');
}

function appendMarkupTemplate(lines) {
  const template = markupForPreset(lines);
  raw.setSelectionRange(raw.value.length, raw.value.length);
  replaceSelection(raw, (raw.value ? '\n\n' : '') + template);
}

mode.addEventListener('click', () => {
  if (Array.from(blocks.querySelectorAll('textarea')).some(field => field.value.trim()) && !markup.value) {
    status.textContent = 'Fix the bio text before switching to markup.';
    return;
  }
  openMarkup(markup.value);
});
document.querySelector('#use-blocks').addEventListener('click', () => {
  const previous = snapshot().blocks.map(({ text, style }) => text ? outputText(text, style) : '').join('\n');
  if (raw.value && /[<>]/.test(raw.value) && raw.value !== previous) {
    status.textContent = 'This bio uses inline formatting. Keep editing it here to preserve the styling.';
    return;
  }
  if (raw.value !== previous) {
    blocks.replaceChildren();
    addBlock(raw.value);
  }
  editingMarkup = false;
  render();
  blocks.querySelector('textarea').focus();
});
document.querySelector('#undo').addEventListener('click', () => restoreHistory(historyIndex - 1));
document.querySelector('#redo').addEventListener('click', () => restoreHistory(historyIndex + 1));
raw.addEventListener('input', render);
document.querySelector('#raw-tools').addEventListener('click', event => {
  const tag = event.target.dataset.tag;
  if (!tag) return;
  const selected = raw.value.slice(raw.selectionStart, raw.selectionEnd);
  if (!selected || /[<>]/.test(selected)) {
    status.textContent = 'Select plain text to format.';
    return;
  }
  const size = document.querySelector('#raw-size');
  const color = document.querySelector('#raw-color').value;
  if (tag === 'size' && (!size.value || !size.validity.valid)) {
    status.textContent = 'Enter a whole-number size from 10 to 100.';
    return;
  }
  if (tag === 'gradient') {
    const end = document.querySelector('#end-color').value;
    const unit = document.querySelector('#gradient-unit').value;
    const colors = gradientMode.value === 'rainbow' ? rainbowColors
      : gradientMode.value === 'custom' ? Array.from(gradientStops.querySelectorAll('input'), input => input.value)
      : [color, end];
    replaceSelection(raw, gradientText(selected, unit, colors));
    return;
  }
  const attribute = tag === 'size' ? '=' + Number(size.value) : tag === 'color' ? '=' + color : '';
  replaceSelection(raw, '<' + tag + attribute + '>' + selected + '</' + tag + '>');
});

const file = document.querySelector('#file');
document.querySelector('#import').addEventListener('click', () => file.click());
file.addEventListener('change', async () => {
  const selected = file.files[0];
  if (!selected) return;
  try {
    const value = await selected.text();
    openMarkup(value);
  } catch {
    status.textContent = 'The text file could not be opened.';
  } finally {
    file.value = '';
  }
});
function downloadFile(value, filename, type) {
  const url = URL.createObjectURL(new Blob([value], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
document.querySelector('#download').addEventListener('click', () => {
  downloadFile(markup.value, workspace === 'gift' ? 'gift-message.txt' : 'profile-bio.txt', 'text/plain;charset=utf-8');
});

const templatesKey = 'profile-maker-template-library-v1';
const templateName = document.querySelector('#template-name');
const templateTags = document.querySelector('#template-tags');
const templateSearch = document.querySelector('#template-search');
const templateTagFilter = document.querySelector('#template-tag-filter');
const templateList = document.querySelector('#template-list');
const templateStatus = document.querySelector('#template-status');
const templateSave = document.querySelector('#template-save');
const templateCancel = document.querySelector('#template-cancel');
let templates = readLocal(templatesKey, []);
let editingTemplate = null;

function resetTemplateForm() {
  editingTemplate = null;
  templateName.value = '';
  templateTags.value = '';
  templateSave.textContent = 'Save current as template';
  templateSave.disabled = copy.disabled;
  templateCancel.hidden = true;
}

function editTemplate(entry) {
  editingTemplate = entry;
  templateName.value = entry.name;
  templateTags.value = entry.tags.join(', ');
  templateSave.textContent = 'Save template details';
  templateSave.disabled = false;
  templateCancel.hidden = false;
  templateName.focus();
}

function renderTemplates() {
  const current = templates.filter(entry => entry.mode === workspace);
  const tags = [...new Set(current.flatMap(entry => entry.tags))].sort();
  const selectedTag = templateTagFilter.value;
  templateTagFilter.replaceChildren(new Option('All tags', ''), ...tags.map(tag => new Option(tag, tag)));
  if (tags.includes(selectedTag)) templateTagFilter.value = selectedTag;
  const query = templateSearch.value.trim().toLowerCase();
  const visible = current.filter(entry =>
    (!templateTagFilter.value || entry.tags.includes(templateTagFilter.value)) &&
    [entry.name, ...entry.tags, entry.text].some(value => value.toLowerCase().includes(query))
  ).sort((left, right) => left.name.localeCompare(right.name));
  templateList.replaceChildren();
  document.querySelector('#template-export').disabled = !templates.length;
  if (!visible.length) {
    templateList.textContent = current.length ? 'No matching templates.' : 'No templates saved for this mode.';
    return;
  }
  for (const entry of visible) {
    const row = document.createElement('div');
    row.className = 'template-entry';
    const title = document.createElement('strong');
    title.textContent = entry.name;
    row.append(title);
    if (entry.tags.length) {
      const tagsLabel = document.createElement('p');
      tagsLabel.textContent = entry.tags.join(' · ');
      row.append(tagsLabel);
    }
    const actions = document.createElement('div');
    actions.className = 'actions';
    for (const [label, action] of [
      ['Open', () => openMarkup(entry.text)],
      ['Share link', () => shareEntry(entry)],
      ['Edit details', () => editTemplate(entry)],
      ['Duplicate', () => {
        const duplicate = { ...entry, name: (entry.name.slice(0, 73) + ' (copy)') };
        templates.push(duplicate);
        persistTemplates('Template duplicated.');
        editTemplate(duplicate);
      }],
      ['Delete', () => {
        if (!window.confirm('Delete the template “' + entry.name + '”?')) return;
        templates = templates.filter(template => template !== entry);
        if (editingTemplate === entry) resetTemplateForm();
        persistTemplates('Template deleted.');
      }]
    ]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.setAttribute('aria-label', label + ' ' + entry.name);
      button.addEventListener('click', action);
      actions.append(button);
    }
    row.append(actions);
    templateList.append(row);
  }
}

function persistTemplates(message) {
  templateStatus.textContent = writeLocal(templatesKey, templates)
    ? message : 'Browser storage is unavailable. Export the library to keep these changes.';
  renderTemplates();
}

function normalizeTags(values) {
  return [...new Set(values.map(value => value.trim().toLowerCase()).filter(Boolean))].slice(0, 20);
}

templateSave.addEventListener('click', () => {
  const name = templateName.value.trim();
  if (!name) {
    templateStatus.textContent = 'Enter a template name.';
    templateName.focus();
    return;
  }
  const tags = normalizeTags(templateTags.value.split(','));
  if (editingTemplate) Object.assign(editingTemplate, { name, tags });
  else templates.push({ name, tags, mode: workspace, text: markup.value });
  resetTemplateForm();
  persistTemplates('Template saved.');
});
templateCancel.addEventListener('click', resetTemplateForm);
templateSearch.addEventListener('input', renderTemplates);
templateTagFilter.addEventListener('change', renderTemplates);

const templateFile = document.querySelector('#template-file');
document.querySelector('#template-import').addEventListener('click', () => templateFile.click());
templateFile.addEventListener('change', async () => {
  const file = templateFile.files[0];
  if (!file) return;
  try {
    const library = JSON.parse(await file.text());
    if (library.version !== 1 || !Array.isArray(library.templates) || !library.templates.every(entry =>
      entry && typeof entry.name === 'string' && entry.name.trim() && typeof entry.text === 'string' &&
      ['profile', 'gift'].includes(entry.mode) && Array.isArray(entry.tags) &&
      entry.tags.every(tag => typeof tag === 'string')
    )) throw new Error('Invalid template library');
    const key = ({ mode, name, text, tags }) => JSON.stringify([mode, name, text, [...tags].sort()]);
    const existing = new Set(templates.map(key));
    let imported = 0;
    for (const entry of library.templates) {
      const normalized = {
        name: entry.name.trim().slice(0, 80),
        mode: entry.mode,
        text: entry.text,
        tags: normalizeTags(entry.tags.map(tag => tag.slice(0, 80)))
      };
      const id = key(normalized);
      if (existing.has(id)) continue;
      templates.push(normalized);
      existing.add(id);
      imported++;
    }
    persistTemplates(imported ? 'Imported ' + imported + (imported === 1 ? ' template.' : ' templates.') : 'All templates are already in your library.');
  } catch {
    templateStatus.textContent = 'Choose a valid Profile Maker template library JSON file.';
  } finally {
    templateFile.value = '';
  }
});
document.querySelector('#template-export').addEventListener('click', () => {
  downloadFile(JSON.stringify({ version: 1, templates }, null, 2), '3dx-template-library.json', 'application/json;charset=utf-8');
});

blocks.addEventListener('input', event => {
  if (event.target.matches('.color')) event.target.closest('.block').querySelector('.use-color').checked = true;
  render();
});

blocks.addEventListener('focusin', event => {
  if (event.target.matches('textarea')) activeField = event.target;
});

blocks.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const block = button.closest('.block');
  if (button.matches('.bold, .italic')) button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'));
  if (button.matches('.up')) blocks.insertBefore(block, block.previousElementSibling);
  if (button.matches('.down')) blocks.insertBefore(block.nextElementSibling, block);
  if (button.matches('.remove')) {
    const neighbor = block.nextElementSibling || block.previousElementSibling;
    block.remove();
    (neighbor || addBlock()).querySelector('textarea').focus();
  }
  render();
});

function appendBlock(value) {
  addBlock(value).querySelector('textarea').focus();
  render();
}

function appendTemplate(lines, track) {
  if (track && workspace === 'profile') {
    if (!editingMarkup && !markup.value && snapshot().blocks.some(block => block.text.trim())) {
      status.textContent = 'Fix the bio text before adding a centered music player.';
      return;
    }
    const existing = editingMarkup ? raw.value : markup.value;
    loadTestedCenterPreset();
    const template = markupForPreset(lines);
    const { lines: centered } = centeredBio(template, centerReference, Number(centerOffset.value), 0, template.split('\n').length - 1);
    const prefix = existing ? existing + '\n\n' : '';
    openMarkup(prefix + centered.join('\n'));
    raw.setSelectionRange(prefix.length, raw.value.length);
    status.textContent ||= 'Added a centered music player. Adjust Offset and use Center lines to fine-tune it.';
    return;
  }
  if (editingMarkup) {
    appendMarkupTemplate(lines);
    return;
  }
  if (blocks.children.length === 1 && !blocks.firstElementChild.querySelector('textarea').value) {
    blocks.firstElementChild.remove();
  }
  const added = lines.map(({ text, style }) => {
    const block = addBlock(text);
    applyStyle(block, style || {});
    return block;
  });
  activeField = added[0].querySelector('textarea');
  activeField.focus();
  render();
}

function spaceColumns(left, right, rightColumn, context) {
  const gap = rightColumn - context.measureText(left).width;
  const spaces = Math.max(2, Math.round(gap / context.measureText(' ').width));
  return left + ' '.repeat(spaces) + right;
}

function likesPreset() {
  const context = document.createElement('canvas').getContext('2d');
  context.font = 'bold 14px Arial';
  const heading = spaceColumns('Likes', 'Dislikes', 150, context);
  context.font = '14px Arial';
  const rows = [
    ['♥ Good music', '× Drama'],
    ['♥ Late nights', '× Rude messages'],
    ['♥ Dancing', '× Awkward silences']
  ];
  return [
    presetLine(heading, '#58d9d4', { bold: true }),
    presetLine(rows.map(([left, right]) => spaceColumns(left, right, 150, context)).join('\n'))
  ];
}

function presetLine(text, color, style = {}) {
  return { text, style: { ...style, color, opacity: '100' } };
}

function flagPreset(name, colors, width = 6) {
  return [name, 'Flags & block art', colors.map(color => presetLine('█'.repeat(width), color))];
}

function railFrame(lines, color, ornament) {
  const contentWidth = Math.max(...measureBioLines(markupForPreset(lines)).map(line => line.lineWidth));
  const ornamentWidth = measureBioLines(ornament + ornament)[0].lineWidth;
  const ruleWidth = measureBioLines('─')[0].lineWidth;
  const count = Math.max(6, Math.ceil((contentWidth + 8 - ornamentWidth) / ruleWidth));
  const rail = presetLine(ornament + '─'.repeat(count) + ornament, color);
  return [rail, ...lines, rail];
}

const prideFlags = [
  flagPreset('Rainbow pride', ['#e84855', '#ff9c51', '#ffdb60', '#5cba73', '#5289ec', '#a368d4']),
  flagPreset('Trans pride', ['#60c7f5', '#efa4ba', '#ffffff', '#efa4ba', '#60c7f5']),
  flagPreset('Bi pride', ['#d33186', '#9856ab', '#485cd6']),
  flagPreset('Pan pride', ['#fa54a3', '#ffdf52', '#53b5ff']),
  flagPreset('Lesbian pride', ['#dc683f', '#ffac84', '#ffffff', '#d98db3', '#aa4779']),
  flagPreset('Nonbinary pride', ['#fff06b', '#ffffff', '#a97bd5', '#282433']),
  flagPreset('Ace pride', ['#282433', '#9d9ba4', '#ffffff', '#9c56c1'])
];

const sampleTrack = {
  title: 'Midnight Signal', artist: 'Your artist', elapsed: '1:08', duration: '3:24', accent: '#e8a9ff'
};
const cassetteTrack = { ...sampleTrack, layout: 'cassette', accent: '#ffb47c' };
const equalizerTrack = { ...sampleTrack, layout: 'equalizer', accent: '#78ead4' };

function trackSeconds(value) {
  if (!/^\d{1,3}:[0-5]\d$/.test(value)) return NaN;
  const [minutes, seconds] = value.split(':').map(Number);
  return minutes * 60 + seconds;
}

function cassetteArt(color) {
  const top = '╔══════════════╗';
  const reels = '◎════◎';
  const context = document.createElement('canvas').getContext('2d');
  context.font = '14px Arial';
  const padding = Math.max(0, Math.round(
    (context.measureText(top).width - context.measureText('║' + reels + '║').width) /
    (2 * context.measureText(' ').width)
  ));
  const spaces = ' '.repeat(padding);
  return [
    presetLine(top, color),
    presetLine('║' + spaces + reels + spaces + '║', color),
    presetLine('╚══════════════╝', color)
  ];
}

function nowPlayingLines(track) {
  const elapsed = trackSeconds(track.elapsed);
  const duration = trackSeconds(track.duration);
  if (!track.title.trim() || /[<>]/.test(track.title + track.artist) ||
      !Number.isFinite(elapsed) || !Number.isFinite(duration) || duration <= 0 || elapsed > duration) return null;
  const barWidth = track.compact ? 8 : 14;
  const played = Math.round(barWidth * elapsed / duration);
  const seek = '─'.repeat(played) + '●' + '─'.repeat(barWidth - played);
  if (track.compact) {
    const header = { cassette: '◎═◎  MIXTAPE', equalizer: '▂▅▇▃▆  EQ' }[track.layout] || '♫  NOW PLAYING';
    const title = [track.title.trim(), track.artist.trim()].filter(Boolean).join(' · ');
    return [
      presetLine(header, track.accent),
      presetLine(title),
      presetLine(track.elapsed + '  ' + seek + '  ' + track.duration),
      presetLine('◀◀  ▶  ■  ▶▶')
    ];
  }
  const details = [
    presetLine(track.title.trim(), null, { bold: true }),
    ...(track.artist.trim() ? [presetLine(track.artist.trim(), null, { italic: true })] : []),
    presetLine(track.elapsed + '  ' + seek + '  ' + track.duration, track.accent),
    presetLine('◀◀     ▶     ■     ▶▶')
  ];
  if (track.layout === 'cassette') return [
    presetLine('MIXTAPE · SIDE A', track.accent, { bold: true }),
    ...cassetteArt(track.accent),
    ...details
  ];
  if (track.layout === 'equalizer') return [
    presetLine('♫  EQUALIZER', track.accent, { bold: true }),
    presetLine('▂ ▅ ▃ ▇ ▄ █ ▆ ▂ ▅', track.accent),
    ...details
  ];
  return [presetLine('♫  NOW PLAYING', track.accent, { bold: true }), ...details];
}

function seasonalGift(name, greeting, message, color) {
  return [name, 'Seasonal', [
    { ...presetLine(greeting, color, { bold: true }), label: 'Greeting' },
    { ...presetLine(message), label: 'Message' }
  ]];
}

const seasonalGifts = [
  seasonalGift('New Year’s', '✦  Happy New Year!  ✦', 'Here’s to more nights worth remembering.', '#ffd991'),
  seasonalGift('Lunar New Year', '✦  Happy Lunar New Year  ✦', 'Wishing you good fortune, good health, and a joyful year.', '#ff947e'),
  seasonalGift('Valentine’s Day', '♡  Happy Valentine’s Day  ♡', 'A little love for someone who brightens my day.', '#ffa1cd'),
  seasonalGift('St. Patrick’s Day', '✦  Happy St. Patrick’s Day  ✦', 'Sending a little luck your way today.', '#92e9a1'),
  seasonalGift('Easter', '✿  Happy Easter  ✿', 'Hope your day brings sweet surprises and good company.', '#ecb4fa'),
  seasonalGift('Spring', '✿  Hello, spring  ✿', 'Here’s to fresh starts and brighter days.', '#aee2a3'),
  seasonalGift('Holi', '✦  Happy Holi  ✦', 'Wishing you a celebration full of colour and joy.', '#ffabed'),
  seasonalGift('Eid', '☾  Eid Mubarak  ✦', 'Wishing you and your loved ones peace and joy.', '#a8e8d0'),
  seasonalGift('Mother’s Day', '♡  Happy Mother’s Day  ♡', 'Thank you for all the ways you show up and care.', '#f4a8ba'),
  seasonalGift('Father’s Day', '✦  Happy Father’s Day  ✦', 'Thank you for the laughs, the lessons, and the good memories.', '#9dcfff'),
  seasonalGift('Pride Month', '♡  Happy Pride  ♡', 'Here’s to being yourself and finding your people.', '#f6aed5'),
  seasonalGift('Summer', '☀  Happy summer  ☀', 'Wishing you warm evenings and long nights with friends.', '#ffd27d'),
  seasonalGift('Mid-Autumn Festival', '☾  Happy Mid-Autumn Festival  ☾', 'Wishing you a bright moon and a happy gathering.', '#ffcb90'),
  seasonalGift('Autumn', '✦  Hello, autumn  ✦', 'Hope the season brings cosy nights and your favourite people.', '#efad93'),
  seasonalGift('Halloween', '☾  Happy Halloween  ☾', 'See you after dark.', '#ffae65'),
  seasonalGift('Diwali', '✦  Happy Diwali  ✦', 'Wishing you light, warmth, and a joyful celebration.', '#ffc578'),
  seasonalGift('Thanksgiving', '♡  Happy Thanksgiving  ♡', 'A little thank-you for making my year brighter.', '#eeb088'),
  seasonalGift('Hanukkah', '✦  Happy Hanukkah  ✦', 'Wishing you eight nights of light and good company.', '#a8cbff'),
  seasonalGift('Christmas', '❄  Merry Christmas  ❄', 'Hope your Christmas is warm, bright, and full of good company.', '#f8a5ae'),
  seasonalGift('Kwanzaa', '✦  Happy Kwanzaa  ✦', 'Wishing you a joyful celebration with family and community.', '#b1e2ab'),
  seasonalGift('Winter wishes', '❄  Warm winter wishes  ❄', 'Hope the season brings you good company.', '#a8e8f4')
];

const readyPresets = {
  profile: [
    ['Framed bio', 'Bio layouts', railFrame([
      presetLine('✦  ABOUT ME  ✦', '#a77bff', { bold: true }),
      presetLine('Good music. Late nights.\nCome say hi.')
    ], '#a77bff', '◇')],
    ['Likes / Dislikes', 'Bio layouts', likesPreset()],
    ['Now Playing', 'Bio layouts', nowPlayingLines(sampleTrack), sampleTrack],
    ['Retro Cassette', 'Bio layouts', nowPlayingLines(cassetteTrack), cassetteTrack],
    ['Equalizer', 'Bio layouts', nowPlayingLines(equalizerTrack), equalizerTrack],
    ['After hours', 'Bio layouts', [
      presetLine('☾  AFTER HOURS', '#cda4ff', { bold: true }),
      presetLine('Music, moonlight & good company.', null, { italic: true }),
      presetLine('Usually online after dark.')
    ]],
    ['Say hello', 'Snippets', [
      presetLine('✉  SAY HELLO', '#84e1d3', { bold: true }),
      presetLine('If I’m away, leave me a message.\nTell me what brought you here.')
    ]],
    ['Room etiquette', 'Snippets', [
      presetLine('✦  HOUSE RULES', '#ffc87f', { bold: true }),
      presetLine('• Ask first.\n• Respect a no.\n• Give others room to play.')
    ]],
    ['DJ schedule', 'Snippets', [
      presetLine('♫  ON THE DECKS', '#ff84c5', { bold: true }),
      presetLine('Friday · 21:00 UTC\nRoom: Your room name')
    ]],
    ['Divider', 'Decorations', [presetLine('────── ◇ ──────')]],
    ['Hearts', 'Decorations', [presetLine('♡     ♡     ♡', '#ffa1cd')]],
    ['Moonlit', 'Themed packs', [
      presetLine('☾ ───  UNDER THE MOON  ─── ☾', '#cda4ff', { bold: true }),
      presetLine('Late nights · slow songs · good company', null, { italic: true }),
      presetLine('✦  ·  ☾  ·  ✧', '#cda4ff')
    ]],
    ['Neon lounge', 'Themed packs', [
      presetLine('♫  THE NEON LOUNGE', '#ff75c7', { bold: true }),
      presetLine('━━━━━━━━━━━━━━━━', '#68eddd'),
      presetLine('Now playing: Your track\nNext set: Your time')
    ]],
    ['Rose gold', 'Themed packs', railFrame([
      presetLine('✿  A LITTLE ABOUT ME  ✿', '#ffc3a9', { bold: true }),
      presetLine('Favourite places, people, and things.')
    ], '#efad93', '✿')],
    ['Status line', 'Snippets', [
      presetLine('●  Around, but slow to reply', '#a4f0ce', { bold: true }),
      presetLine('Leave me a note and I’ll get back to you.')
    ]],
    ...prideFlags,
    flagPreset('Sunset colour bar', ['#ffc384', '#f78da8', '#ae8af1'], 8),
    flagPreset('Ocean colour bar', ['#a8e8f4', '#46b3cd', '#5179bd'], 8)
  ],
  gift: [
    ['Birthday message', 'Occasions', [
      presetLine('✦  Happy Birthday!  ✦', '#ffc478', { bold: true, size: '24' }),
      presetLine('Wishing you a day full of good surprises.'),
      presetLine('Make a wish! ♡', null, { italic: true })
    ]],
    ...seasonalGifts,
    ['Framed note', 'Notes', railFrame([
      presetLine('A little note for you', null, { bold: true }),
      presetLine('You made my day. ♡')
    ], '#a77bff', '✦')],
    ['Thank you', 'Notes', [
      presetLine('Thank you, %username%! ♡', '#ffa1cd', { bold: true }),
      presetLine('I’m glad you were there.')
    ]],
    ['Good night', 'Notes', [
      presetLine('☾  Sweet dreams  ✦', '#cda4ff', { bold: true }),
      presetLine('See you on the next night out.', null, { italic: true })
    ]],
    ['Anniversary', 'Occasions', [
      presetLine('♡  Happy anniversary  ♡', '#ffa1cd', { bold: true }),
      presetLine('Here’s to everything still ahead of us.')
    ]],
    ['Heart stack', 'Flags & block art', [
      presetLine('♡  ♥  ♡', '#ffa1cd'), presetLine('♥', '#f76d9f'), presetLine('Thinking of you.')
    ]],
    ...prideFlags,
    flagPreset('Tall sunset', ['#ffc384', '#ffc384', '#f78da8', '#f78da8', '#ae8af1', '#ae8af1'], 4),
    ...[
      ['Now Playing', sampleTrack], ['Retro Cassette', cassetteTrack], ['Equalizer', equalizerTrack]
    ].map(([name, track]) => {
      const compact = { ...track, compact: true };
      return [name, 'Music players', nowPlayingLines(compact), compact];
    })
  ]
};

const presetCategory = document.querySelector('#preset-category');
const presetGrid = document.querySelector('#preset-grid');
const presetCustomizer = document.querySelector('#preset-customizer');
const presetCustomFields = document.querySelector('#preset-custom-fields');
const presetCustomPreview = document.querySelector('#preset-custom-preview');
const presetCustomLength = document.querySelector('#preset-custom-length');
const presetCustomAdd = document.querySelector('#preset-custom-add');
let customPresetLines = [];
let customPresetTrack = null;

function renderPresetArt(art, lines) {
  const content = document.createElement('span');
  content.className = 'preset-sample-content';
  const measurableLines = lines.map(line => ({
    ...line, text: line.text.replaceAll('<', '‹').replaceAll('>', '›')
  }));
  const width = Math.max(1, ...measureBioLines(markupForPreset(measurableLines)).map(line => line.lineWidth));
  content.style.setProperty('--preset-font-factor', String(14 / (width + 4)));
  art.replaceChildren(content);
  art.classList.toggle('gift-sample', workspace === 'gift');
  for (const { text, style } of lines) {
    if (content.childNodes.length) content.append('\n');
    const line = document.createElement('span');
    line.textContent = text;
    if (style.color) line.style.color = style.color;
    if (style.bold) line.style.fontWeight = 'bold';
    if (style.italic) line.style.fontStyle = 'italic';
    if (style.size) line.style.fontSize = Number(style.size) / 14 + 'em';
    content.append(line);
  }
}

function presetLength(lines) {
  const text = lines.map(({ text, style }) => outputText(text, style)).join('\n');
  const bytes = lengthEncoder.encode(text).length;
  const gift = workspace === 'gift';
  const over = gift ? text.length > 240 || bytes > 255 : text.length > 1000;
  return text.length + ' characters' + (gift ? ' · ' + bytes + ' / 255 UTF-8 bytes' : '') + (over ? ' · Above reported limit' : '');
}

function updatePresetCustomizer() {
  renderPresetArt(presetCustomPreview, customPresetLines);
  const invalid = customPresetLines.some(line => /[<>]/.test(line.text));
  presetCustomAdd.disabled = invalid || !customPresetLines.some(line => line.text.trim());
  presetCustomLength.textContent = invalid ? 'Remove angle brackets to add this template.' : presetLength(customPresetLines);
}

function customizeTrack(track) {
  const inputs = [
    ['title', 'Song title'], ['artist', 'Artist'], ['elapsed', 'Elapsed (m:ss)'],
    ['duration', 'Duration (m:ss)'], ['accent', 'Accent colour']
  ].map(([key, labelText]) => {
    const label = document.createElement('label');
    label.textContent = labelText + ' ';
    const input = document.createElement('input');
    input.type = key === 'accent' ? 'color' : 'text';
    input.value = track[key];
    if (key !== 'accent') input.maxLength = key === 'elapsed' || key === 'duration' ? 6 : 80;
    label.append(input);
    presetCustomFields.append(label);
    return [key, input];
  });
  const update = () => {
    const updated = { ...track, ...Object.fromEntries(inputs.map(([key, input]) => [key, input.value])) };
    const lines = nowPlayingLines(updated);
    if (!lines) {
      customPresetLines = [];
      presetCustomPreview.replaceChildren();
      presetCustomAdd.disabled = true;
      presetCustomLength.textContent = 'Enter a song title and valid m:ss times. Elapsed time must be within the track duration.';
      return;
    }
    customPresetLines = lines;
    updatePresetCustomizer();
  };
  for (const [, input] of inputs) input.addEventListener('input', update);
  presetCustomizer.hidden = false;
  update();
  inputs[0][1].focus();
}

function customizePreset(name, lines, track) {
  customPresetLines = lines.map(line => ({ ...line, style: { ...line.style } }));
  customPresetTrack = track;
  document.querySelector('#preset-custom-title').textContent = 'Customize ' + name;
  presetCustomFields.replaceChildren();
  if (track) {
    customizeTrack(track);
    return;
  }
  const editableText = [];
  customPresetLines.forEach((line, index) => {
    const row = document.createElement('div');
    row.className = 'preset-custom-line';
    const label = document.createElement('label');
    label.textContent = line.label || 'Section ' + (index + 1);
    const text = document.createElement('textarea');
    text.rows = line.text.includes('\n') ? 3 : 1;
    text.value = line.text;
    text.addEventListener('input', () => {
      line.text = text.value;
      updatePresetCustomizer();
    });
    editableText.push(text);
    label.append(text);
    const color = document.createElement('input');
    color.type = 'color';
    color.value = line.style.color || '#f0edf4';
    color.setAttribute('aria-label', 'Colour for section ' + (index + 1));
    color.addEventListener('input', () => {
      line.style.color = color.value;
      updatePresetCustomizer();
    });
    row.append(label, color);
    presetCustomFields.append(row);
  });
  const borderRun = /([═─━█])\1{2,}/g;
  const initialWidth = lines.map(line => line.text.match(borderRun)?.[0].length).find(Boolean);
  if (initialWidth) {
    const label = document.createElement('label');
    label.textContent = 'Frame or bar width ';
    const width = document.createElement('input');
    width.type = 'number';
    width.min = '3';
    width.max = '40';
    width.value = initialWidth;
    width.addEventListener('input', () => {
      if (!width.value || !width.validity.valid) return;
      customPresetLines.forEach((line, index) => {
        line.text = line.text.replace(borderRun, (_, character) => character.repeat(Number(width.value)));
        editableText[index].value = line.text;
      });
      updatePresetCustomizer();
    });
    label.append(width);
    presetCustomFields.prepend(label);
  }
  presetCustomizer.hidden = false;
  updatePresetCustomizer();
  editableText[0].focus();
}

presetCustomAdd.addEventListener('click', () => appendTemplate(customPresetLines, customPresetTrack));
document.querySelector('#preset-custom-close').addEventListener('click', () => {
  presetCustomizer.hidden = true;
});

function renderPresets(reset = false) {
  const presets = readyPresets[workspace];
  if (reset) {
    presetCustomizer.hidden = true;
    const categories = [...new Set(presets.map(([, category]) => category))];
    presetCategory.replaceChildren(new Option('All templates', ''), ...categories.map(category => new Option(category)));
  }
  presetGrid.replaceChildren();
  for (const [name, category, lines, track] of presets) {
    if (presetCategory.value && presetCategory.value !== category) continue;
    const card = document.createElement('article');
    card.className = 'preset-card';
    const title = document.createElement('strong');
    title.textContent = name;
    const art = document.createElement('span');
    art.className = 'preset-art';
    renderPresetArt(art, lines);
    const actions = document.createElement('div');
    actions.className = 'actions';
    for (const [label, action] of [
      ['Add', () => appendTemplate(lines, track)], ['Customize', () => customizePreset(name, lines, track)]
    ]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.setAttribute('aria-label', label + ' ' + name);
      button.addEventListener('click', action);
      actions.append(button);
    }
    card.append(title, art);
    if (workspace === 'gift') {
      const length = document.createElement('small');
      length.textContent = presetLength(lines);
      card.append(length);
    }
    card.append(actions);
    presetGrid.append(card);
  }
}
presetCategory.addEventListener('change', () => renderPresets());

document.querySelector('#add').addEventListener('click', () => appendBlock(''));

const symbols = document.querySelector('#symbols');
const favourites = document.querySelector('#favourites');
const pinMode = document.querySelector('#pin-mode');
const favouritesKey = 'profile-maker-favourites-v1';
const pinned = new Set();
try {
  const stored = JSON.parse(localStorage.getItem(favouritesKey));
  if (Array.isArray(stored)) for (const label of stored) pinned.add(label);
} catch {
  // Pinning still works for the current page if local storage is unavailable.
}
const library = new Map();

function refreshPins() {
  const pinning = pinMode.getAttribute('aria-pressed') === 'true';
  favourites.replaceChildren();
  for (const [label, { button, value }] of library) {
    if (pinning) button.setAttribute('aria-pressed', String(pinned.has(label)));
    else button.removeAttribute('aria-pressed');
    button.setAttribute('aria-label', (pinning ? (pinned.has(label) ? 'Unpin ' : 'Pin ') : 'Insert ') + label.toLowerCase());
    if (!pinned.has(label)) continue;
    const favourite = button.cloneNode(true);
    favourite.removeAttribute('aria-pressed');
    favourite.setAttribute('aria-label', (pinning ? 'Unpin ' : 'Insert favourite ') + label.toLowerCase());
    favourite.addEventListener('click', () => useInsert(label, value));
    favourites.append(favourite);
  }
  favourites.hidden = !favourites.children.length;
}

function useInsert(label, value) {
  if (pinMode.getAttribute('aria-pressed') === 'true') {
    if (pinned.has(label)) pinned.delete(label);
    else pinned.add(label);
    refreshPins();
    try {
      localStorage.setItem(favouritesKey, JSON.stringify(Array.from(pinned)));
    } catch {
      status.textContent = 'Favourites are available for this session.';
    }
    return;
  }
  const field = editingMarkup ? raw : blocks.contains(activeField) ? activeField : blocks.querySelector('textarea');
  replaceSelection(field, value);
}

pinMode.addEventListener('click', () => {
  pinMode.setAttribute('aria-pressed', String(pinMode.getAttribute('aria-pressed') !== 'true'));
  refreshPins();
});
const insertCategories = {
  Symbols: [
    ['Heart', '♡'], ['Solid heart', '♥'], ['Sparkle', '✦'], ['Four-point star', '✧'],
    ['Star', '★'], ['Moon', '☾'], ['Sun', '☀'], ['Diamond', '◇'],
    ['Flower', '✿'], ['Snowflake', '❄'], ['Music note', '♫'], ['Crown', '♛'],
    ['Infinity', '∞'], ['Check mark', '✓'], ['Cross mark', '✗']
  ],
  Arrows: [
    ['Arrow', '→'], ['Left arrow', '←'], ['Up arrow', '↑'], ['Down arrow', '↓'],
    ['Two-way arrow', '↔'], ['Diagonal arrow', '↗'], ['Curved arrow', '↳'], ['Heavy arrow', '➜']
  ],
  Lines: [
    ['Single line', '────────'], ['Double line', '════════'], ['Dotted line', '· · · · · ·'],
    ['Diamond divider', '──── ◇ ────'], ['Star divider', '── ✦ ──'],
    ['Double frame', '╔════════╗\n   Your text\n╚════════╝'],
    ['Rounded frame', '╭────────╮\n   Your text\n╰────────╯']
  ],
  Headings: [
    ['Small caps heading', 'ᴀʙᴏᴜᴛ ᴍᴇ'], ['Spaced heading', 'A B O U T  M E'],
    ['Intro snippet', 'A little about me\n'], ['Music heading', '♫  NOW PLAYING  ♫']
  ],
  'Text art': [
    ['Cat text art', '=^･ω･^='], ['Bear face', 'ʕ•ᴥ•ʔ'], ['Happy face', '(◕‿◕)'],
    ['Heart trail', '♡  ♥  ♡'], ['Night sky', '✦  ·  ☾  ·  ✧'],
    ['Music bars', '▁ ▃ ▅ ▇ ▅ ▃ ▁'], ['Envelope', '╭─────╮\n│ ♥ ✉ │\n╰─────╯']
  ]
};
for (const [category, entries] of Object.entries(insertCategories)) {
  for (const [label, value] of entries) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = value.length > 10 || value.includes('\n') ? label : value;
    button.title = label;
    button.dataset.category = category;
    button.addEventListener('click', () => useInsert(label, value));
    library.set(label, { button, value });
    symbols.append(button);
  }
}
refreshPins();
const insertSearch = document.querySelector('#symbol-search');
const insertCategory = document.querySelector('#symbol-category');
function filterInserts() {
  const query = insertSearch.value.trim().toLowerCase();
  for (const button of symbols.children) {
    const categoryMatches = !insertCategory.value || insertCategory.value === button.dataset.category;
    const textMatches = button.title.toLowerCase().includes(query) ||
      library.get(button.title).value.toLowerCase().includes(query);
    button.hidden = !categoryMatches || !textMatches;
  }
}
insertSearch.addEventListener('input', filterInserts);
insertCategory.addEventListener('change', filterInserts);

function namedDrafts() {
  const drafts = readLocal(workspaceKey('named'), []);
  const legacy = readLocal(workspace === 'gift' ? draftKey + '-gift' : draftKey, null);
  if (legacy && !drafts.some(entry => entry.name === 'Previous saved draft')) {
    drafts.unshift({ name: 'Previous saved draft', state: Array.isArray(legacy) ? { blocks: legacy } : legacy });
  }
  return drafts;
}

function refreshDrafts(selected = '') {
  const drafts = namedDrafts();
  draftList.replaceChildren();
  for (const { name } of drafts) draftList.add(new Option(name, name));
  if (!drafts.length) draftList.add(new Option('No saved drafts', ''));
  if (selected) draftList.value = selected;
  document.querySelector('#load-draft').disabled = !drafts.length;
  document.querySelector('#open-draft').disabled = !drafts.length;
  renderQuickDrafts(drafts);
}

const quickDrafts = document.querySelector('#quick-drafts');
const pinDraft = document.querySelector('#pin-draft');
const quickDraftLimit = 5;

function pinnedDraftNames(drafts) {
  const saved = readLocal(workspaceKey('quick-drafts'), []);
  return saved.filter(name => drafts.some(draft => draft.name === name));
}

function renderQuickDrafts(drafts = namedDrafts()) {
  const pins = pinnedDraftNames(drafts);
  quickDrafts.replaceChildren();
  quickDrafts.hidden = !pins.length;
  for (const name of pins) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = name;
    button.setAttribute('aria-label', 'Open pinned draft ' + name);
    button.addEventListener('click', () => {
      draftList.value = name;
      openNamedDraft(name);
      renderQuickDrafts();
      Array.from(quickDrafts.children).find(slot => slot.textContent === name)?.focus();
    });
    quickDrafts.append(button);
  }
  pinDraft.disabled = !draftList.value;
  pinDraft.textContent = pins.includes(draftList.value) ? 'Unpin draft' : 'Pin draft';
}

draftList.addEventListener('change', () => renderQuickDrafts());
pinDraft.addEventListener('click', () => {
  const name = draftList.value;
  if (!name) return;
  const pins = pinnedDraftNames(namedDrafts());
  const alreadyPinned = pins.includes(name);
  if (!alreadyPinned && pins.length >= quickDraftLimit) {
    status.textContent = 'All five slots are in use. Unpin a draft to free a slot.';
    return;
  }
  const next = alreadyPinned ? pins.filter(pinned => pinned !== name) : [...pins, name];
  if (!writeLocal(workspaceKey('quick-drafts'), next)) {
    status.textContent = 'Quick draft slots could not be saved in this browser.';
    return;
  }
  renderQuickDrafts();
  status.textContent = alreadyPinned ? 'Draft unpinned.' : 'Draft pinned.';
});

document.querySelector('#save-draft').addEventListener('click', () => {
  const name = draftName.value.trim();
  if (!name) {
    status.textContent = 'Enter a draft name.';
    draftName.focus();
    return;
  }
  const drafts = namedDrafts().filter(entry => entry.name !== name);
  drafts.push({ name, state: snapshot() });
  if (writeLocal(workspaceKey('named'), drafts)) {
    refreshDrafts(name);
    status.textContent = 'Saved “' + name + '” in this browser.';
  } else {
    status.textContent = 'Draft storage is unavailable in this browser.';
  }
});

function openNamedDraft(draftNameToOpen) {
  const entry = namedDrafts().find(draft => draft.name === draftNameToOpen);
  if (!entry) return;
  const { state, name } = entry;
  restoreState({ ...state, raw: state.raw || '' });
  finishRender();
  draftName.value = name;
}

document.querySelector('#load-draft').addEventListener('click', () => openNamedDraft(draftList.value));

document.querySelector('#open-draft').addEventListener('click', () => {
  try {
    const stored = namedDrafts().find(draft => draft.name === draftList.value)?.state;
    if (!stored) {
      status.textContent = 'There is no saved draft yet.';
      return;
    }
    if (stored.editingMarkup || editingMarkup) {
      const incoming = stored.editingMarkup ? stored.raw : (stored.blocks || stored).map(({ text, style }) =>
        text ? outputText(text, style) : ''
      ).join('\n');
      openMarkup([editingMarkup ? raw.value : markup.value, incoming].filter(Boolean).join('\n'));
      return;
    }
    if (blocks.children.length === 1 && !blocks.firstElementChild.querySelector('textarea').value) {
      blocks.firstElementChild.remove();
    }
    for (const { text, style } of stored.blocks || stored) applyStyle(addBlock(text), style);
    render();
  } catch {
    status.textContent = 'The saved draft could not be opened.';
  }
});

async function copyField(field, message, feedback = status) {
  try {
    await navigator.clipboard.writeText(field.value);
    feedback.textContent = message;
  } catch {
    if (field === markup) document.querySelector('#export').open = true;
    field.focus();
    field.select();
    if (document.execCommand('copy')) {
      feedback.textContent = message;
    } else {
      feedback.textContent = 'Text selected. Press Ctrl+C or Command+C to copy.';
    }
  }
}

const sharePrefix = '#3dx=';
const shareTools = document.querySelector('#share-tools');
const shareOutput = document.querySelector('#share-output');
const shareInput = document.querySelector('#share-input');
const maxShareText = 20000;

function shareEntry({ mode, text, name, tags }) {
  if (!text || text.length > maxShareText) {
    status.textContent = 'This text cannot fit in a share link. Export it as a file instead.';
    return;
  }
  const url = new URL(mode + '.html', location.href);
  url.hash = sharePrefix + encodeURIComponent(JSON.stringify({ version: 1, mode, text, name, tags }));
  showToolGroup('share');
  shareTools.open = true;
  shareOutput.hidden = false;
  shareOutput.value = url.href;
  copyField(shareOutput, 'Share link copied.');
}

function openShare(value) {
  const start = value.indexOf(sharePrefix);
  if (start < 0) return false;
  let entry;
  try {
    entry = JSON.parse(decodeURIComponent(value.slice(start + sharePrefix.length)));
  } catch {
    return false;
  }
  if (!entry || entry.version !== 1 || !['profile', 'gift'].includes(entry.mode) ||
      typeof entry.text !== 'string' || !entry.text.length || entry.text.length > maxShareText) return false;
  switchWorkspace(entry.mode);
  openMarkup(entry.text);
  if (typeof entry.name === 'string' && entry.name.trim()) {
    resetTemplateForm();
    templateName.value = entry.name.trim().slice(0, 80);
    if (Array.isArray(entry.tags)) {
      templateTags.value = normalizeTags(entry.tags.filter(tag => typeof tag === 'string')).join(', ').slice(0, 250);
    }
    if (!copy.disabled) status.textContent = 'Opened shared template “' + templateName.value + '”.';
  } else if (!copy.disabled) {
    status.textContent = entry.mode === 'gift' ? 'Opened shared gift.' : 'Opened shared profile bio.';
  }
  return true;
}

document.querySelector('#share-current').addEventListener('click', () =>
  shareEntry({ mode: workspace, text: markup.value })
);
document.querySelector('#open-share').addEventListener('click', () => {
  if (!openShare(shareInput.value.trim())) status.textContent = 'Paste a valid Profile Maker share link.';
});
if (location.protocol === 'file:') {
  document.querySelector('#share-help').textContent =
    'Links contain the text. On another computer, paste the link into Open link in a copy of this editor.';
}

function openLocationShare() {
  if (!location.hash.startsWith(sharePrefix)) return;
  if (!openShare(location.hash)) {
    status.textContent = 'This Profile Maker share link could not be opened.';
    return;
  }
  const url = new URL(location.href);
  url.hash = '';
  try { window.history.replaceState(null, '', url.href); }
  catch { /* The editor can still open links if this browser restricts file URL changes. */ }
}

copy.addEventListener('click', () => {
  copyField(markup, workspace === 'gift' ? 'Gift message copied.' : 'Bio copied.');
});

const autosaved = readLocal(workspaceKey('autosave'), null);
if (autosaved) restoreState(autosaved);
else addBlock();
render();
if (autosaved && !autosaved.editorVersion && !editingMarkup &&
    (markup.value || !snapshot().blocks.some(block => block.text.trim()))) {
  openMarkup(markup.value, false);
}
refreshDrafts();
renderTemplates();
renderPresets(true);
switchWorkspace(document.body.dataset.page || 'home');
openLocationShare();
window.addEventListener('hashchange', openLocationShare);
