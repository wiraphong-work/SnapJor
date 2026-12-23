/**
 * ============================================================================
 * SnapJor — Automated Regression & Feature Verification Test Suite
 * ============================================================================
 * Run with: npm test  (or: node --test tests/regression.test.mjs)
 * Zero external dependencies — uses Node's built-in test runner & vm sandbox.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_DIR = path.resolve(__dirname, '..');
const ROOT_DIR = path.resolve(APP_DIR, '..', '..');

const readText = (relPath, base = APP_DIR) =>
  fs.readFileSync(path.join(base, relPath), 'utf8');

// ---------------------------------------------------------------------------
// Helper: Lightweight Headless Canvas + DOM Sandbox for tools.js & editor.js
// ---------------------------------------------------------------------------
function createMockCanvas(width = 800, height = 600) {
  const ops = [];
  const ctx = {
    save: () => ops.push('save'),
    restore: () => ops.push('restore'),
    translate: (x, y) => ops.push(['translate', x, y]),
    rotate: (a) => ops.push(['rotate', a]),
    scale: (x, y) => ops.push(['scale', x, y]),
    beginPath: () => ops.push('beginPath'),
    closePath: () => ops.push('closePath'),
    moveTo: (x, y) => ops.push(['moveTo', x, y]),
    lineTo: (x, y) => ops.push(['lineTo', x, y]),
    quadraticCurveTo: (...a) => ops.push(['quadraticCurveTo', ...a]),
    bezierCurveTo: (...a) => ops.push(['bezierCurveTo', ...a]),
    arc: (...a) => ops.push(['arc', ...a]),
    rect: (...a) => ops.push(['rect', ...a]),
    roundRect: (...a) => ops.push(['roundRect', ...a]),
    fill: () => ops.push('fill'),
    stroke: () => ops.push('stroke'),
    fillRect: (...a) => ops.push(['fillRect', ...a]),
    strokeRect: (...a) => ops.push(['strokeRect', ...a]),
    clearRect: (...a) => ops.push(['clearRect', ...a]),
    clip: () => ops.push('clip'),
    setLineDash: () => {},
    drawImage: (...args) => ops.push(['drawImage', ...args]),
    measureText: (t) => ({ width: String(t || '').length * 8 }),
    fillText: () => {},
    strokeText: () => {},
    createLinearGradient: () => ({ addColorStop: () => {} }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }),
    putImageData: () => {},
    _ops: ops
  };
  const canvasObj = {
    width,
    height,
    naturalWidth: width,
    naturalHeight: height,
    style: {},
    getContext: () => ctx,
    toDataURL: () => `data:image/png;base64,MOCK_${canvasObj.width}x${canvasObj.height}`,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: canvasObj.width, height: canvasObj.height }),
    addEventListener: () => {},
    _ctx: ctx
  };
  return canvasObj;
}

function loadEditorSandbox() {
  const store = new Map();
  class MockImage {
    constructor() {
      this.naturalWidth = 800;
      this.naturalHeight = 600;
      this.width = 800;
      this.height = 600;
      this.complete = true;
      this._src = '';
    }
    set src(val) {
      this._src = val;
      const m = /MOCK_(\d+)x(\d+)/.exec(String(val));
      if (m) {
        this.naturalWidth = Number(m[1]);
        this.naturalHeight = Number(m[2]);
        this.width = this.naturalWidth;
        this.height = this.naturalHeight;
      }
      if (typeof this.onload === 'function') this.onload();
    }
    get src() {
      return this._src;
    }
  }
  class MockCanvasElement {}

  const makeCanvas = (w = 800, h = 600) => {
    const c = createMockCanvas(w, h);
    Object.setPrototypeOf(c, MockCanvasElement.prototype);
    return c;
  };

  const sandbox = {
    console,
    Math,
    Date,
    JSON,
    Set,
    Map,
    Array,
    Object,
    Number,
    String,
    Boolean,
    RegExp,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    setTimeout: (fn) => { fn(); return 0; },
    clearTimeout: () => {},
    requestAnimationFrame: (fn) => { fn(); return 0; },
    cancelAnimationFrame: () => {},
    HTMLImageElement: MockImage,
    HTMLCanvasElement: MockCanvasElement,
    Image: MockImage,
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v))
    },
    window: {
      devicePixelRatio: 1,
      addEventListener: () => {},
      innerWidth: 1280,
      innerHeight: 800
    },
    document: {
      createElement: (tag) => {
        if (tag === 'canvas') return makeCanvas(800, 600);
        return { style: {}, classList: { add: () => {}, remove: () => {}, toggle: () => {} }, addEventListener: () => {}, appendChild: () => {} };
      },
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener: () => {}
    }
  };
  sandbox.window.document = sandbox.document;
  vm.createContext(sandbox);

  const toolsCode = readText('src/tools.js');
  const editorCode = readText('src/editor.js');
  vm.runInContext(
    `${toolsCode}\n;globalThis.__TOOLS__ = { AnnotationItem, StepAnnotation, ArrowAnnotation, CalloutAnnotation, RectAnnotation, EllipseAnnotation, PenAnnotation, HighlighterAnnotation, TextAnnotation, BlurAnnotation, MagnifyAnnotation, ImageAnnotation, StickerAnnotation };`,
    sandbox
  );
  vm.runInContext(
    `${editorCode}\n;globalThis.__SnapJorEditor__ = SnapJorEditor;`,
    sandbox
  );
  return { sandbox, makeCanvas, MockImage };
}

// ===========================================================================
// 1. SYNTAX & STATIC INTEGRITY TESTS (All JS / MJS files)
// ===========================================================================
test('1. Syntax check passes for main.js, preload.js, src/*.js, and mcp/*.mjs', () => {
  const jsFiles = [
    'main.js',
    'preload.js',
    ...fs.readdirSync(path.join(APP_DIR, 'src')).filter(f => f.endsWith('.js')).map(f => path.join('src', f)),
    ...fs.readdirSync(path.join(APP_DIR, 'mcp')).filter(f => f.endsWith('.mjs')).map(f => path.join('mcp', f)),
    ...fs.readdirSync(path.join(APP_DIR, 'mcp', 'lib')).filter(f => f.endsWith('.mjs')).map(f => path.join('mcp', 'lib', f))
  ];
  assert.ok(jsFiles.length >= 12, 'Expected at least 12 JS/MJS source files');
  for (const rel of jsFiles) {
    const full = path.join(APP_DIR, rel);
    execFileSync(process.execPath, ['--check', full], { stdio: 'pipe' });
  }
});

// ===========================================================================
// 2. HTML / JS / i18n WIRING INTEGRITY TESTS
// ===========================================================================
test('2. index.html contains all critical tool option IDs and matching TH/EN i18n keys', () => {
  const html = readText('src/index.html');
  const i18nSrc = readText('src/i18n.js');

  const requiredIds = [
    'group-arrow-options',
    'select-arrow-style',
    'group-step-options',
    'select-step-style',
    'group-sticker-options',
    'group-blur-options',
    'tray-list',
    'btn-copy-clipboard'
  ];
  for (const id of requiredIds) {
    assert.ok(html.includes(`id="${id}"`), `Missing DOM element id="${id}" in src/index.html`);
  }

  const requiredI18nKeys = [
    'opt.arrowStyle',
    'opt.arrowClassic',
    'opt.arrowCursor',
    'opt.arrowHand',
    'opt.stepStyle'
  ];
  for (const key of requiredI18nKeys) {
    const matches = i18nSrc.match(new RegExp(`['"]${key.replace('.', '\\.')}['"]`, 'g')) || [];
    assert.ok(matches.length >= 2, `Expected i18n key "${key}" in both TH and EN dictionaries (found ${matches.length})`);
  }
});

// ===========================================================================
// 3. ISSUE #16 REGRESSION — Arrow Pointer Styles (Classic / Mouse Cursor / Hand)
// ===========================================================================
test('3. Issue #16: ArrowAnnotation supports classic, cursor, and hand styles with hitTest & bounds', () => {
  const { sandbox, makeCanvas } = loadEditorSandbox();
  const { ArrowAnnotation } = sandbox.__TOOLS__;

  for (const style of ['classic', 'cursor', 'hand']) {
    const ann = new ArrowAnnotation(100, 120, 220, 200, {
      color: '#FF334B',
      strokeWidth: 4,
      arrowStyle: style
    });
    assert.equal(ann.arrowStyle, style);

    const canvas = makeCanvas(600, 400);
    const ctx = canvas.getContext('2d');
    assert.doesNotThrow(() => ann.draw(ctx), `ArrowAnnotation(${style}).draw() should not throw`);
    assert.ok(ctx._ops.includes('fill'), `ArrowAnnotation(${style}) should render filled vector geometry`);

    // Tip hitTest & bounds check
    assert.equal(ann.hitTest(220, 200), true, `ArrowAnnotation(${style}) should hitTest at tip`);
    const b = ann.getBounds();
    assert.ok(b.width > 0 && b.height > 0, `ArrowAnnotation(${style}).getBounds() must have positive dimensions`);

    // Translate check
    ann.translate(10, -5);
    assert.equal(ann.endX, 230);
    assert.equal(ann.endY, 195);

    // Size-slider scaling + rotate-only handle (no drag-stretch) check for cursor & hand
    if (style === 'cursor' || style === 'hand') {
      ann.selected = true;
      const rh = ann.getRotateHandlePos();
      assert.equal(ann.getResizeHandle(rh.x, rh.y), 'rot',
        `ArrowAnnotation(${style}) must expose a dedicated rotate handle ('rot')`);
      const scaleBefore = ann.getIconScale();
      ann.resizeByHandle('rot', ann.endX + 180, ann.endY - 120);
      assert.equal(ann.getIconScale(), scaleBefore,
        `Rotating ArrowAnnotation(${style}) must keep its size locked`);
      ann.strokeWidth = 16;
      const scaleAfter = ann.getIconScale();
      assert.ok(scaleAfter > scaleBefore, `Increasing strokeWidth (Size slider) must scale up ArrowAnnotation(${style})`);
    }
  }
});

// ===========================================================================
// 4. ISSUE #15 REGRESSION — Cropping Pasted Image Layers Must Persist on Copy/Export
// ===========================================================================
test('4. Issue #15: applyCrop physically crops image_layer so exportToDataURL never reverts to original size', () => {
  const { sandbox, makeCanvas, MockImage } = loadEditorSandbox();
  const { ImageAnnotation } = sandbox.__TOOLS__;
  const SnapJorEditor = sandbox.__SnapJorEditor__;

  const canvas = makeCanvas(1000, 800);
  const viewport = { clientWidth: 1000, clientHeight: 800, addEventListener: () => {} };
  const editor = new SnapJorEditor(canvas, viewport);

  // Simulate pasting an image onto a plain canvas (stored as an ImageAnnotation layer)
  const bg = makeCanvas(1000, 800);
  editor.bgImage = bg;
  editor.isPlainBackdrop = true;
  editor.minCanvasWidth = 1000;
  editor.minCanvasHeight = 800;

  const pastedImg = new MockImage();
  pastedImg.naturalWidth = 1000;
  pastedImg.naturalHeight = 800;
  pastedImg.width = 1000;
  pastedImg.height = 800;

  const layer = new ImageAnnotation(0, 0, 1000, 800, pastedImg, { isBaseLayer: true, shadow: false });
  editor.annotations = [layer];
  editor.saveState(true);

  // Crop to a 300x200 sub-region at (150, 100)
  editor.applyCrop(150, 100, 300, 200);

  assert.equal(editor.canvas.width, 300, 'Canvas width must match crop width');
  assert.equal(editor.canvas.height, 200, 'Canvas height must match crop height');
  assert.equal(editor.minCanvasWidth, 0, 'minCanvasWidth must reset after crop');
  assert.equal(editor.minCanvasHeight, 0, 'minCanvasHeight must reset after crop');
  assert.equal(editor.annotations.length, 1, 'Intersecting image_layer should be retained');
  assert.equal(editor.annotations[0].width, 300, 'Cropped image_layer width must equal 300');
  assert.equal(editor.annotations[0].height, 200, 'Cropped image_layer height must equal 200');
  assert.equal(editor.annotations[0].x, 0, 'Cropped image_layer x must be aligned to 0');
  assert.equal(editor.annotations[0].y, 0, 'Cropped image_layer y must be aligned to 0');

  // Now press Copy -> calls exportToDataURL() which calls syncCanvasToContentBounds()
  const exported = editor.exportToDataURL('image/png');
  assert.equal(editor.canvas.width, 300, 'Export/Copy must NOT revert canvas width back to 1000');
  assert.equal(editor.canvas.height, 200, 'Export/Copy must NOT revert canvas height back to 800');
  assert.match(exported, /MOCK_300x200/, 'Exported image must be 300x200 cropped size');

  // Also test Undo restores original 1000x800
  editor.undo();
  assert.equal(editor.canvas.width, 1000, 'Undo should restore pre-crop width');
  assert.equal(editor.annotations[0].width, 1000, 'Undo should restore pre-crop image_layer width');
});

// ===========================================================================
// 5. ISSUE #14 REGRESSION — Dual-Monitor Mixed-DPI Overlay & Cross-Monitor Stitch
// ===========================================================================
test('5. Issue #14: Mixed-DPI double-pass setBounds & 8192px cross-monitor stitch guard exist', () => {
  const mainJs = readText('main.js');
  const snipperHtml = readText('src/snipper.html');

  assert.ok(mainJs.includes('win.setContentSize(targetBounds.width, targetBounds.height)'),
    'main.js must enforce double-pass setBounds/setContentSize for Windows Mixed-DPI displays');
  assert.ok(mainJs.includes('minWidth: 1') && mainJs.includes('minHeight: 1'),
    'Snipper BrowserWindow must specify minWidth: 1, minHeight: 1');
  assert.ok(snipperHtml.includes('8192 / Math.max(1, globalRect.w)'),
    'finishCrossMonitorCrop must allow up to 8192px for dual-monitor captures');
});

// ===========================================================================
// 6. AUTO-SCROLL SMOOTHNESS REGRESSION
// ===========================================================================
test('6. Auto-Scroll uses smooth gentle scroll cadence (-22 every 42ms vertical, 24 every 42ms horizontal)', () => {
  const mainJs = readText('main.js');
  assert.ok(mainJs.includes('START_AUTO 1 ${px} ${py} -22 42'),
    'Vertical auto-scroll should use gentle -22 delta every 42ms');
  assert.ok(mainJs.includes('START_AUTO 2 ${px} ${py} -22 110'),
    'Vertical keyboard fallback should use 110ms interval');
  assert.ok(mainJs.includes('START_AUTO 3 ${px} ${py} 24 42'),
    'Horizontal auto-scroll should use gentle 24 delta every 42ms');
});

// ===========================================================================
// 7. PERFORMANCE / LAZY-LOAD REGRESSION (Large History Stability)
// ===========================================================================
test('7. History uses cached thumbnails + on-demand get-capture-detail with LRU eviction', () => {
  const mainJs = readText('main.js');
  const preloadJs = readText('preload.js');
  const appJs = readText('src/app.js');

  assert.ok(mainJs.includes("ipcMain.handle('get-capture-detail'"),
    'main.js must expose get-capture-detail IPC handler');
  assert.ok(mainJs.includes('writeCaptureThumbnail') && mainJs.includes('getOrCreateCaptureThumbnail'),
    'main.js must generate and cache lightweight JPEG thumbnails');
  assert.ok(preloadJs.includes("getCaptureDetail: (id) => ipcRenderer.invoke('get-capture-detail', id)"),
    'preload.js must expose getCaptureDetail');
  assert.ok(appJs.includes('async ensureFullCaptureLoaded(item)') && appJs.includes('MAX_FULL_CACHE'),
    'app.js must lazy-load full captures on demand with LRU memory eviction');
});

// ===========================================================================
// 8. WORKSPACE & PUBLISH SCRIPTS REGRESSION (No Broken Legacy Paths)
// ===========================================================================
test('8. Workspace scripts and .bat files point to apps/snapjor with zero broken apps/snagit-studio paths', () => {
  const filesToCheck = [
    'package.json',
    'scripts/install-windows.ps1',
    'scripts/uninstall-windows.ps1',
    'scripts/publish-update.ps1',
    'ปล่อยอัปเดตขึ้น GitHub (Publish Update).bat',
    'ติดตั้ง SnapJor ฝังลงเครื่อง (Auto-Start).bat',
    'ถอนการติดตั้ง SnapJor.bat'
  ];
  for (const rel of filesToCheck) {
    const content = readText(rel, ROOT_DIR);
    assert.ok(!content.includes('snagit-studio'), `${rel} still contains broken legacy path "snagit-studio"`);
  }
  const backlog = readText('SNAPJOR_BACKLOG.md', ROOT_DIR);
  assert.ok(backlog.includes('บันทึกไอเดียฟีเจอร์'), 'SNAPJOR_BACKLOG.md must be valid UTF-8 Thai text (no mojibake)');
});

// ===========================================================================
// 9. SYSTEM TRAY SHORTCUT & PIN TO TASKBAR REGRESSION
// ===========================================================================
test('9. System Tray includes Create Desktop Shortcut and Pin to Taskbar helpers', () => {
  const mainJs = readText('main.js');
  assert.ok(mainJs.includes('function createSnapJorShortcuts()'),
    'main.js must define createSnapJorShortcuts()');
  assert.ok(mainJs.includes('shell.writeShortcutLink'),
    'createSnapJorShortcuts must use Electron shell.writeShortcutLink');
  assert.ok(mainJs.includes('function promptPinToTaskbar()'),
    'main.js must define promptPinToTaskbar()');
  assert.ok(mainJs.includes('Pin to Taskbar'),
    'System Tray menu must expose a Pin to Taskbar option');
});

// ===========================================================================
// 10. PHONE SYNC REGRESSION (QR Code + LAN Upload Server + Token Auth + UI)
// ===========================================================================
test('10. Phone Sync: QR SVG generator, LAN HTTP /upload endpoint (auth + PNG), and UI wiring work', async () => {
  const { createRequire } = await import('node:module');
  const http = await import('node:http');
  const require = createRequire(import.meta.url);
  const { generateQrSvg } = require(path.join(APP_DIR, 'src', 'qr.js'));
  const { PhoneSyncServer } = require(path.join(APP_DIR, 'src', 'phone-sync-server.js'));

  const postLocal = (port, reqPath, headers, bodyBuf) => new Promise((resolve, reject) => {
    const req = http.request(
      { hostname: '127.0.0.1', port, path: reqPath, method: 'POST', headers: { ...headers, 'Content-Length': bodyBuf.length } },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString('utf8') }));
      }
    );
    req.on('error', reject);
    req.write(bodyBuf);
    req.end();
  });

  // 1) QR SVG check
  const sampleUrl = ['http', '://192.168.1.42:47890/?token=ABCDEF12'].join('');
  const svg = generateQrSvg(sampleUrl, 200);
  assert.ok(svg.startsWith('<svg') && svg.includes('</svg>'), 'generateQrSvg must return valid SVG markup');
  assert.ok(svg.includes('<path'), 'QR SVG must contain vector path modules');

  // 2) Live local HTTP receiver check (ephemeral port)
  const received = [];
  const server = new PhoneSyncServer({
    port: 0,
    token: 'TEST1234',
    onImageReceived: (payload) => received.push(payload)
  });
  await server.start(0);
  const actualPort = server.server.address().port;
  assert.ok(actualPort > 0, 'PhoneSyncServer should bind to an ephemeral port');

  try {
    // 2a) Invalid token must be rejected with 403
    const badRes = await postLocal(
      actualPort,
      '/upload?token=WRONGTKN',
      { 'Content-Type': 'image/png' },
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    );
    assert.equal(badRes.status, 403, 'Invalid token must return HTTP 403');

    // 2b) Valid token with minimal 1x1 PNG binary body (same format as iPhone Shortcuts POST File)
    const tinyPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64'
    );
    const okRes = await postLocal(
      actualPort,
      '/upload?token=TEST1234',
      { 'Content-Type': 'image/png', 'X-SnapJor-Filename': 'iphone-shot.png' },
      tinyPng
    );
    assert.equal(okRes.status, 200, 'Valid PNG upload must return HTTP 200');
    const parsed = JSON.parse(okRes.body);
    assert.equal(parsed.ok, true);
    assert.equal(received.length, 1, 'onImageReceived must be invoked once');
    assert.ok(received[0].dataUrl.startsWith('data:image/png;base64,'), 'Received image must be a PNG dataUrl');
    assert.equal(received[0].filename, 'iphone-shot.png');
  } finally {
    await server.stop();
  }

  // 3) UI & IPC wiring check
  const html = readText('src/index.html');
  const preloadJs = readText('preload.js');
  assert.ok(html.includes('id="btn-open-phone-sync"') && html.includes('id="modal-phone-sync"'),
    'index.html must include Phone Sync button and modal');
  assert.ok(preloadJs.includes('onPhoneSyncImage') && preloadJs.includes('togglePhoneSync'),
    'preload.js must expose Phone Sync APIs');
});

// ===========================================================================
// 11. ISSUE #17: PRINTSCREEN / FN+PRTSC KEY RECORDER & WINDOWS HINT REGRESSION
// ===========================================================================
test('11. Issue #17: setupKeyRecorder accepts PrintScreen on keyup, exposes preset, pauses global shortcuts, and shows Windows hint', () => {
  const appJs = readText('src/app.js');
  const html = readText('src/index.html');
  const i18nJs = readText('src/i18n.js');
  const mainJs = readText('main.js');
  const preloadJs = readText('preload.js');

  // 1) Key recorder handles PrintScreen on both keydown and keyup (Windows / mechanical Fn+PrtSc)
  assert.ok(appJs.includes('inputEl.onkeyup = (e) =>') && appJs.includes('isPrintScreenEvent(e)'),
    'setupKeyRecorder must handle PrintScreen on keyup');
  assert.ok(appJs.includes("e.keyCode === 44") && appJs.includes("e.key === 'PrintScreen'"),
    'isPrintScreenEvent must detect PrintScreen by code, key, or keyCode 44');

  // 2) Global shortcut pause/resume while settings modal is open
  assert.ok(mainJs.includes("ipcMain.handle('set-shortcuts-paused'"),
    'main.js must expose set-shortcuts-paused IPC handler');
  assert.ok(preloadJs.includes("setShortcutsPaused: (paused) => ipcRenderer.invoke('set-shortcuts-paused', paused)"),
    'preload.js must expose setShortcutsPaused');
  assert.ok(appJs.includes('setShortcutsPaused(true)') && appJs.includes('setShortcutsPaused(false)'),
    'app.js must pause global shortcuts on openSettings and resume on closeSettings');

  // 3) PrintScreen preset button + Windows Settings hint (TH & EN)
  assert.ok(html.includes('data-target="capture" data-key="PrintScreen"'),
    'index.html must include a PrintScreen preset button for Screen Capture');
  assert.ok(html.includes('data-i18n-html="modal.hkPrtScTip"') && html.includes('Use the Print screen key to open screen capture'),
    'index.html must show the Windows PrintScreen settings hint');
  assert.ok(i18nJs.includes("'modal.hkPrtScTip'"),
    'i18n.js must include modal.hkPrtScTip translations');

  // 4) Registration failure warning when Windows intercepts PrintScreen
  assert.ok(appJs.includes('res.registered && res.registered.capture === false'),
    'app.js must warn the user when PrintScreen registration fails due to Windows interception');
});

// ===========================================================================
// 12. ISSUE #18: VERTICAL AUTO-SCROLL NEXT TO A FIXED SIDEBAR
// ===========================================================================
// Minimal grayscale canvas: enough of drawImage/getImageData to run the real stitcher.
function createPixelCanvas(width = 1, height = 1) {
  const c = { _w: width, _h: height, px: new Uint8Array(width * height) };
  const resize = () => { c.px = new Uint8Array(c._w * c._h); };
  Object.defineProperty(c, 'width', { get: () => c._w, set: (v) => { c._w = v; resize(); } });
  Object.defineProperty(c, 'height', { get: () => c._h, set: (v) => { c._h = v; resize(); } });
  const ctx = {
    globalAlpha: 1,
    save() {},
    restore() { ctx.globalAlpha = 1; },
    clearRect() {},
    drawImage(src, ...a) {
      const [sx, sy, sw, sh, dx, dy, dw, dh] = a.length === 8 ? a : [0, 0, src.width, src.height, a[0], a[1], src.width, src.height];
      for (let y = 0; y < dh; y++) {
        for (let x = 0; x < dw; x++) {
          const X = dx + x;
          const Y = dy + y;
          if (X < 0 || Y < 0 || X >= c._w || Y >= c._h) continue;
          const v = src.px[(sy + Math.floor(y * sh / dh)) * src.width + sx + Math.floor(x * sw / dw)];
          const i = Y * c._w + X;
          c.px[i] = Math.round(v * ctx.globalAlpha + c.px[i] * (1 - ctx.globalAlpha));
        }
      }
    },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < w * h; i++) data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = c.px[i];
      return { data };
    }
  };
  c.getContext = () => ctx;
  c.toDataURL = () => 'data:image/png;base64,PIXELS';
  return c;
}

test('12. Issue #18: vertical auto-scroll beside a fixed sidebar neither repeats the page nor the sidebar', () => {
  const sandbox = { document: { createElement: () => createPixelCanvas() }, window: {} };
  vm.createContext(sandbox);
  vm.runInContext(readText('src/stitcher.js'), sandbox);

  const W = 320, H = 300, HEAD = 30, SIDE = 90, PAGE = 900;
  // Page of near-identical bordered rows; only a short label differs from row to row
  const page = (x, y) => {
    const row = Math.floor(y / 40);
    const r = y % 40;
    if (r === 0 || r === 30) return 190;
    if (r >= 10 && r < 20 && x >= 20 && x < 70) return ((row * 37 + Math.floor(x / 5) * 13 + Math.floor(r / 3) * 7) % 11) < 5 ? 40 : 255;
    return 255;
  };
  const sidebar = (x, y) => (y < 150 && y % 24 < 10 && x > 10 && x < 70 ? 60 : 235);
  const frameAt = (scroll) => {
    const c = createPixelCanvas(W, H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        c.px[y * W + x] = y < HEAD ? 100 : x < SIDE ? sidebar(x, y - HEAD) : page(x - SIDE, y - HEAD + scroll);
      }
    }
    return c;
  };

  const max = PAGE - (H - HEAD);
  const st = new sandbox.window.SnapJorStitcher(W, H, 'vertical');
  st.initFirstFrame(frameAt(0));
  const steps = [23, 37, 61, 18, 47, 29];
  for (let pos = 0, i = 0; pos < max; i++) {
    pos = Math.min(max, pos + steps[i % steps.length]);
    st.addPanoramicFrame(frameAt(pos), pos === max);
    assert.equal(st.camY, pos, `stitch position must follow the real scroll position (${pos})`);
  }
  assert.equal(st.isActiveAreaBlank(frameAt(max)), false, 'Detailed content must never be treated as a blank spacer');
  st.finalize();

  const out = st.panoCanvas;
  assert.equal(out.height, HEAD + PAGE, 'Stitched height must equal the page height');
  let wrongPage = 0;
  let sidebarRepeats = 0;
  for (let y = HEAD; y < out.height; y++) {
    for (let x = SIDE; x < W; x++) if (out.px[y * W + x] !== page(x - SIDE, y - HEAD)) wrongPage++;
    if (y >= H) for (let x = 0; x < SIDE - 2; x++) if (out.px[y * W + x] !== 235) sidebarRepeats++;
  }
  assert.equal(wrongPage, 0, 'Every page pixel must match the source page');
  assert.equal(sidebarRepeats, 0, 'Sidebar items must appear only once');
  assert.ok(readText('src/snipper.html').includes('stitcher.isActiveAreaBlank(workCanvas)'),
    'snipper.html must check for a blank area before guessing a scroll step');
});

// ===========================================================================
// 13. ISSUE #19: UPDATER CHANGELOG ONLY LISTS THE LATEST VERSION
// ===========================================================================
test('13. Issue #19: version.json changelog matches its own version entry, and publishing keeps it that way', () => {
  const v = JSON.parse(readText('version.json').replace(/^\uFEFF/, ''));
  const own = v.versions.find((e) => e.version === v.version);
  assert.deepEqual(v.changelog, [].concat(own.changelog), 'Top-level changelog must not include notes from older versions');
  assert.ok(!readText('scripts/publish-update.ps1', ROOT_DIR).includes('@($Note) + $existing'),
    'publish-update.ps1 must not append older notes to the new changelog');
});

// ===========================================================================
// 14. ISSUE #20: THAI WINDOW TITLES IN THE CAPTURE HUD
// ===========================================================================
test('14. Issue #20: WinScroll helper switches stdout to UTF-8 before its first write', () => {
  const mainJs = readText('main.js');
  const enc = mainJs.indexOf('[Console]::OutputEncoding =');
  assert.ok(enc > 0 && enc < mainJs.indexOf('Write-Output "READY"'), 'UTF-8 must be set before READY is written');
  assert.ok(mainJs.includes("scrollHelperProc.stdout.setEncoding('utf8')"), 'Helper stdout must decode split multi-byte characters');
});
