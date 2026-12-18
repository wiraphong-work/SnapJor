/**
 * ==========================================================
 * SNAPJOR - CANVAS EDITOR ENGINE
 * ==========================================================
 */

class SnapJorEditor {
  constructor(canvasElement, viewportElement) {
    this.canvas = canvasElement;
    this.ctx = this.canvas.getContext('2d');
    this.viewport = viewportElement;

    // State
    this.bgImage = null; // HTMLImageElement or HTMLCanvasElement
    this.coreImage = null; // Pure un-padded screenshot source for non-destructive auto-shrink!
    this.coreBounds = null; // { x, y, width, height } of coreImage inside canvas
    this.manualMargin = { top: 0, right: 0, bottom: 0, left: 0 };
    this.annotations = [];
    this.selectedAnnotation = null;
    this.copiedAnnotation = null;
    this._copiedPasteCount = 0;
    this._preferInternalPaste = false;

    // Undo / Redo Stacks
    this.history = [];
    this.redoStack = [];

    // Current Tool & Style Settings
    this.activeTool = 'step';
    this.color = '#FF334B';
    this.strokeWidth = 4;
    this.isFilled = false;
    this.stepNumber = 1;
    this.blurType = 'pixelate';
    this.blurRadius = 14;
    this.fontSize = 18;
    this.magnifyScale = 2.0;
    this.magnifyShape = 'circle';
    this.cutoutStyle = 'torn';
    this.arrowStyle = localStorage.getItem('snapjor_arrow_style') || 'classic';
    this.stepStyle = localStorage.getItem('snapjor_step_style') || 'circle';
    const savedAngle = parseFloat(localStorage.getItem('snapjor_step_angle'));
    this.stepAngle = Number.isNaN(savedAngle) ? 0 : savedAngle;
    this.aimingStep = null;
    this.aimingStepOrigin = null;
    this.activeSticker = { kind: 'emoji', value: '✅', bgColor: '#10B981', textColor: '#FFFFFF' };

    // Viewport Zoom & Pan
    this.zoom = 1.0;
    this.panX = 0;
    this.panY = 0;
    this.userAdjustedZoom = false;
    this.isPanning = false;
    this.isSpacePressed = false;
    this.startPanX = 0;
    this.startPanY = 0;

    // Drawing interaction state
    this.isDrawing = false;
    this.isDraggingSelected = false;
    this.activeResizeHandle = null;
    this.startX = 0;
    this.startY = 0;
    this.currentX = 0;
    this.currentY = 0;
    this.tempPoints = [];

    // Event listeners
    this.setupEvents();
    this.setupCanvasScrollbars();
  }

  // Load a screenshot image into the editor, optionally restoring annotations, step number & core bounds
  loadImage(imageSource, restoredAnnotations = null, restoredStepNumber = null, restoredMeta = null) {
    const img = new Image();
    img.onload = () => {
      const asMovableLayer = !!(restoredMeta && restoredMeta.asMovableLayer);
      if (asMovableLayer) {
        const bgCanvas = document.createElement('canvas');
        bgCanvas.width = img.naturalWidth;
        bgCanvas.height = img.naturalHeight;
        this.bgImage = bgCanvas;
        this.isPlainBackdrop = true;
        this.canvasBgColor = 'transparent';
        this.minCanvasWidth = 0;
        this.minCanvasHeight = 0;
        this.coreImage = null;
        this.coreBounds = null;
        this.manualMargin = { top: 0, right: 0, bottom: 0, left: 0 };
        this.canvas.width = img.naturalWidth;
        this.canvas.height = img.naturalHeight;
        const movableLayer = new ImageAnnotation(0, 0, img.naturalWidth, img.naturalHeight, img, {
          isBaseLayer: true,
          shadow: false
        });
        this.annotations = [movableLayer];
        this.history = [];
        this.redoStack = [];
        this.selectedAnnotation = (this.activeTool === 'select') ? movableLayer : null;
        if (this.selectedAnnotation) this.selectedAnnotation.selected = true;
        this.stepNumber = (typeof restoredStepNumber === 'number' && restoredStepNumber > 0) ? restoredStepNumber : 1;
      } else {
        const hasRestoredPlain = !!(restoredMeta && typeof restoredMeta.isPlainBackdrop === 'boolean');
        const hasRestoredBg = !!(restoredMeta && restoredMeta.canvasBgColor !== undefined);
        const backdropInfo = (!hasRestoredPlain || !hasRestoredBg) ? this.detectCanvasBackdrop(img) : null;

        this.isPlainBackdrop = hasRestoredPlain ? restoredMeta.isPlainBackdrop : backdropInfo.isPlainBackdrop;
        this.canvasBgColor = hasRestoredBg ? restoredMeta.canvasBgColor : backdropInfo.bgColor;
        this.minCanvasWidth = (restoredMeta && typeof restoredMeta.minCanvasWidth === 'number')
          ? restoredMeta.minCanvasWidth
          : (this.isPlainBackdrop ? img.naturalWidth : 0);
        this.minCanvasHeight = (restoredMeta && typeof restoredMeta.minCanvasHeight === 'number')
          ? restoredMeta.minCanvasHeight
          : (this.isPlainBackdrop ? img.naturalHeight : 0);

        const targetW = (restoredMeta && restoredMeta.canvasWidth > 0) ? restoredMeta.canvasWidth : img.naturalWidth;
        const targetH = (restoredMeta && restoredMeta.canvasHeight > 0) ? restoredMeta.canvasHeight : img.naturalHeight;

        if (this.isPlainBackdrop) {
          const bgCanvas = document.createElement('canvas');
          bgCanvas.width = targetW;
          bgCanvas.height = targetH;
          const bgCtx = bgCanvas.getContext('2d');
          this.fillCanvasBackground(bgCtx, this.canvasBgColor || 'transparent', targetW, targetH);
          this.bgImage = bgCanvas;
          this.coreImage = null;
          this.coreBounds = null;
          this.manualMargin = { top: 0, right: 0, bottom: 0, left: 0 };
        } else if (restoredMeta && restoredMeta.coreBounds) {
          this.coreImage = restoredMeta.coreImage || img;
          this.coreBounds = { ...restoredMeta.coreBounds };
          this.manualMargin = { ...(restoredMeta.manualMargin || { top: 0, right: 0, bottom: 0, left: 0 }) };
          const offCanvas = document.createElement('canvas');
          offCanvas.width = targetW;
          offCanvas.height = targetH;
          const offCtx = offCanvas.getContext('2d');
          this.fillCanvasBackground(offCtx, this.canvasBgColor || '#FFFFFF', targetW, targetH);
          offCtx.drawImage(
            this.coreImage,
            this.coreBounds.x,
            this.coreBounds.y,
            this.coreBounds.width,
            this.coreBounds.height
          );
          this.bgImage = offCanvas;
        } else {
          this.bgImage = img;
          this.coreImage = img;
          this.coreBounds = { x: 0, y: 0, width: img.naturalWidth, height: img.naturalHeight };
          this.manualMargin = { top: 0, right: 0, bottom: 0, left: 0 };
        }
        this.canvas.width = targetW;
        this.canvas.height = targetH;
        this.annotations = Array.isArray(restoredAnnotations)
          ? restoredAnnotations.map(a => {
              const inst = this.cloneOrReconstructAnnotation(a);
              if (inst) inst.selected = false;
              return inst;
            }).filter(Boolean)
          : [];
        this.history = [];
        this.redoStack = [];
        this.selectedAnnotation = null;
        this.stepNumber = (typeof restoredStepNumber === 'number' && restoredStepNumber > 0) ? restoredStepNumber : 1;
      }

      // Update badge
      const resBadge = document.getElementById('badge-resolution');
      if (resBadge) {
        resBadge.textContent = `${this.canvas.width} × ${this.canvas.height} px`;
      }

      if (!asMovableLayer && !(restoredMeta && restoredMeta.preserveExactCanvas)) {
        this.syncCanvasToContentBounds(24, false);
      }
      this.updateStepUI();
      this.updateSelectionUI();
      this.saveState(true);
      this.fitToScreen();
      this.render();

      // Trigger UI callback (clears loading guard before persisting asMovableLayer project state!)
      if (this.onImageLoaded) this.onImageLoaded(img);
      if (asMovableLayer && this.onStateChanged) this.onStateChanged();
    };
    img.onerror = () => {
      if (this.onImageLoaded) this.onImageLoaded(null);
    };

    if (typeof imageSource === 'string') {
      img.src = imageSource;
    } else if (imageSource instanceof HTMLImageElement || imageSource instanceof HTMLCanvasElement) {
      img.src = imageSource.src || imageSource.toDataURL();
    }
  }

  // Detect whether a loaded image is a blank backdrop (transparent or solid color) so pasting layers keeps clean layout
  detectCanvasBackdrop(img) {
    try {
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      if (!w || !h) return { isPlainBackdrop: false, bgColor: '#FFFFFF' };
      const size = 8;
      const probe = document.createElement('canvas');
      probe.width = size;
      probe.height = size;
      const pCtx = probe.getContext('2d', { willReadFrequently: true });
      pCtx.drawImage(img, 0, 0, w, h, 0, 0, size, size);
      const data = pCtx.getImageData(0, 0, size, size).data;
      const total = size * size;

      let allTransparent = true;
      let uniform = true;
      const r0 = data[0], g0 = data[1], b0 = data[2], a0 = data[3];
      for (let i = 0; i < total; i++) {
        const off = i * 4;
        if (data[off + 3] >= 8) allTransparent = false;
        if (
          Math.abs(data[off] - r0) > 2 ||
          Math.abs(data[off + 1] - g0) > 2 ||
          Math.abs(data[off + 2] - b0) > 2 ||
          Math.abs(data[off + 3] - a0) > 4
        ) {
          uniform = false;
        }
      }

      if (allTransparent) {
        return { isPlainBackdrop: true, bgColor: 'transparent' };
      }
      if (uniform && a0 >= 245) {
        const toHex = (n) => n.toString(16).padStart(2, '0');
        return { isPlainBackdrop: true, bgColor: `#${toHex(r0)}${toHex(g0)}${toHex(b0)}` };
      }

      const cornerIdx = [0, size - 1, size * (size - 1), total - 1];
      const allCornersTransparent = cornerIdx.every((idx) => data[idx * 4 + 3] < 8);
      return { isPlainBackdrop: false, bgColor: allCornersTransparent ? 'transparent' : '#FFFFFF' };
    } catch (_) {
      return { isPlainBackdrop: false, bgColor: '#FFFFFF' };
    }
  }

  // Clone or rehydrate annotation instances
  cloneOrReconstructAnnotation(a) {
    if (!a) return null;
    if (typeof a.draw === 'function') {
      return Object.assign(Object.create(Object.getPrototypeOf(a)), a);
    }
    try {
      let inst = null;
      switch (a.type) {
        case 'step':
          inst = new StepAnnotation(a.x, a.y, a.number, a);
          break;
        case 'arrow':
          inst = new ArrowAnnotation(a.startX, a.startY, a.endX, a.endY, a);
          break;
        case 'callout':
          inst = new CalloutAnnotation(
            a.x !== undefined ? a.x : a.boxX,
            a.y !== undefined ? a.y : a.boxY,
            a.width !== undefined ? a.width : a.boxW,
            a.height !== undefined ? a.height : a.boxH,
            a.text,
            a
          );
          break;
        case 'rect': {
          const rw = a.width !== undefined ? a.width : a.w;
          const rh = a.height !== undefined ? a.height : a.h;
          inst = new RectAnnotation(a.x, a.y, rw, rh, a);
          break;
        }
        case 'ellipse': {
          const rx = a.rx !== undefined ? a.rx : ((a.width !== undefined ? a.width : a.w) / 2);
          const ry = a.ry !== undefined ? a.ry : ((a.height !== undefined ? a.height : a.h) / 2);
          const cx = a.cx !== undefined ? a.cx : (a.x + rx);
          const cy = a.cy !== undefined ? a.cy : (a.y + ry);
          inst = new EllipseAnnotation(cx, cy, rx, ry, a);
          break;
        }
        case 'pen':
          inst = new PenAnnotation(a.points, a);
          break;
        case 'highlighter':
          inst = new HighlighterAnnotation(a.points, a);
          break;
        case 'text':
          inst = new TextAnnotation(a.x, a.y, a.text, a);
          break;
        case 'blur': {
          const bw = a.width !== undefined ? a.width : a.w;
          const bh = a.height !== undefined ? a.height : a.h;
          inst = new BlurAnnotation(a.x, a.y, bw, bh, a);
          break;
        }
        case 'magnify':
          inst = new MagnifyAnnotation(a.x, a.y, a.radius, a);
          break;
        case 'image_layer': {
          const src = a.img || a.dataUrl;
          inst = new ImageAnnotation(a.x, a.y, a.width, a.height, src, a);
          if (inst.img instanceof HTMLImageElement && !inst.img.complete) {
            inst.img.onload = () => { this.render(); };
          }
          break;
        }
        case 'sticker':
          inst = new StickerAnnotation(a.x, a.y, a);
          break;
        default:
          return null;
      }
      const hydrated = Object.assign(inst, a);
      // Never overwrite newly created HTMLImageElement with null/plain object from JSON
      if (a.type === 'image_layer' && !(hydrated.img instanceof HTMLImageElement || hydrated.img instanceof HTMLCanvasElement)) {
        hydrated.img = new Image();
        hydrated.img.onload = () => { this.render(); };
        if (hydrated.dataUrl) hydrated.img.src = hydrated.dataUrl;
      }
      hydrated.selected = false;
      return hydrated;
    } catch (err) {
      console.warn('Failed to reconstruct annotation:', a, err);
      return null;
    }
  }

  // Serialize an annotation into clean JSON-safe data for disk persistence across app restarts
  serializeAnnotationForDisk(a) {
    if (!a) return null;
    const out = {};
    for (const key of Object.keys(a)) {
      if (key === 'img' || key === 'selected' || key === 'isEditing') continue;
      const val = a[key];
      if (typeof val === 'function') continue;
      out[key] = val;
    }
    if (a.type === 'image_layer') {
      let dataUrl = a._cachedDataUrl || a.dataUrl || '';
      if (!dataUrl && a.img) {
        try {
          if (a.img instanceof HTMLCanvasElement) {
            dataUrl = a.img.toDataURL('image/png');
          } else if (a.img instanceof HTMLImageElement && a.img.src && a.img.src.startsWith('data:')) {
            dataUrl = a.img.src;
          } else if (a.img instanceof HTMLImageElement && a.img.naturalWidth > 0) {
            const c = document.createElement('canvas');
            c.width = a.img.naturalWidth;
            c.height = a.img.naturalHeight;
            c.getContext('2d').drawImage(a.img, 0, 0);
            dataUrl = c.toDataURL('image/png');
          }
          if (dataUrl) a._cachedDataUrl = dataUrl;
        } catch (_) {}
      }
      out.dataUrl = dataUrl;
    }
    return out;
  }

  // Export full editable project state (layers, annotations, background color/gradient, margins) for disk persistence
  exportProjectState() {
    if (!this.bgImage) return null;
    const mm = this.manualMargin || { top: 0, right: 0, bottom: 0, left: 0 };
    const hasMargin = !!(mm.top || mm.right || mm.bottom || mm.left);
    const hasCustomBg = !!(this.canvasBgColor && this.canvasBgColor !== '#FFFFFF');
    const hasAnnotations = Array.isArray(this.annotations) && this.annotations.length > 0;

    if (!this.isPlainBackdrop && !hasAnnotations && !hasCustomBg && !hasMargin) {
      return null;
    }

    const serializedAnnotations = (this.annotations || [])
      .map(a => this.serializeAnnotationForDisk(a))
      .filter(Boolean);

    // Avoid redundant baseDataUrl re-encoding if cached on coreImage/bgImage
    const srcImg = (!this.isPlainBackdrop && this.coreImage) ? this.coreImage : null;
    let baseDataUrl = null;
    if (srcImg) {
      baseDataUrl = srcImg._cachedDataUrl || (srcImg.src && srcImg.src.startsWith('data:') ? srcImg.src : this.getBaseImageDataUrl());
      if (baseDataUrl) srcImg._cachedDataUrl = baseDataUrl;
    }

    return {
      version: 1,
      canvasWidth: this.canvas.width,
      canvasHeight: this.canvas.height,
      canvasBgColor: this.canvasBgColor || 'transparent',
      isPlainBackdrop: !!this.isPlainBackdrop,
      minCanvasWidth: this.minCanvasWidth || 0,
      minCanvasHeight: this.minCanvasHeight || 0,
      stepNumber: this.stepNumber || 1,
      manualMargin: { ...mm },
      coreBounds: this.coreBounds ? { ...this.coreBounds } : null,
      baseDataUrl,
      annotations: serializedAnnotations
    };
  }

  // Get raw clean background image data URL (prefer original unpadded coreImage so auto-shrink never bakes white margins)
  getBaseImageDataUrl() {
    const srcImg = (!this.isPlainBackdrop && this.coreImage) ? this.coreImage : this.bgImage;
    if (!srcImg) return null;
    if (srcImg._cachedDataUrl) return srcImg._cachedDataUrl;
    if (srcImg instanceof HTMLCanvasElement) {
      const url = srcImg.toDataURL('image/png');
      srcImg._cachedDataUrl = url;
      return url;
    }
    return srcImg.src || null;
  }

  // Fast thumbnail export without mutating autoExpand
  getThumbnailDataURL() {
    const wasSelected = this.selectedAnnotation;
    if (wasSelected) {
      this.annotations.forEach(a => a.selected = false);
      this.render();
    }
    const dataUrl = this.canvas.toDataURL('image/png', 0.85);
    if (wasSelected) {
      wasSelected.selected = true;
      this.render();
    }
    return dataUrl;
  }

  // Initialize a blank backdrop canvas for multiple independent layers (e.g. from Combiner)
  initBackdrop(width, height, bgColor = '#FFFFFF') {
    const bgCanvas = document.createElement('canvas');
    bgCanvas.width = width;
    bgCanvas.height = height;
    const bgCtx = bgCanvas.getContext('2d');
    this.canvasBgColor = bgColor || 'transparent';
    this.fillCanvasBackground(bgCtx, this.canvasBgColor, width, height);

    this.bgImage = bgCanvas;
    this.coreImage = null;
    this.coreBounds = null;
    this.manualMargin = { top: 0, right: 0, bottom: 0, left: 0 };
    this.isPlainBackdrop = true;
    this.minCanvasWidth = width;
    this.minCanvasHeight = height;
    this.canvas.width = width;
    this.canvas.height = height;
    this.annotations = [];
    this.history = [];
    this.redoStack = [];
    this.selectedAnnotation = null;
    this.stepNumber = 1;

    const resBadge = document.getElementById('badge-resolution');
    if (resBadge) {
      resBadge.textContent = `${width} × ${height} px`;
    }

    this.saveState();
    this.fitToScreen();
    this.render();

    if (this.onImageLoaded) this.onImageLoaded();
  }

  // Coalesce high-frequency mousemove redraws into display vsync (silky 60fps+ on high-DPI mice!)
  scheduleCanvasRender() {
    if (this._rafRenderId) return;
    this._rafRenderId = requestAnimationFrame(() => {
      this._rafRenderId = null;
      this.render();
    });
  }

  // Render everything onto canvas
  render() {
    if (this._rafRenderId) {
      cancelAnimationFrame(this._rafRenderId);
      this._rafRenderId = null;
    }
    if (!this.bgImage) return;

    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    // 1. Draw base screenshot
    ctx.drawImage(this.bgImage, 0, 0);

    // 2. Draw annotations in order
    for (const ann of this.annotations) {
      ann.draw(ctx, this.bgImage);
    }

    // 3. Draw in-progress live preview annotation
    if (this.isDrawing) {
      this.renderLivePreview(ctx);
    }
  }

  // Live preview while user is dragging
  renderLivePreview(ctx) {
    const opts = {
      color: this.color,
      strokeWidth: this.strokeWidth,
      isFilled: this.isFilled,
      fontSize: this.fontSize,
      blurType: this.blurType,
      radius: this.blurRadius,
      arrowStyle: this.arrowStyle
    };

    ctx.save();
    if (this.activeTool === 'arrow') {
      if (this.arrowStyle !== 'cursor' && this.arrowStyle !== 'hand') {
        const tempArrow = new ArrowAnnotation(this.startX, this.startY, this.currentX, this.currentY, opts);
        tempArrow.draw(ctx);
      }
    } else if (this.activeTool === 'rect') {
      const w = this.currentX - this.startX;
      const h = this.currentY - this.startY;
      const tempRect = new RectAnnotation(this.startX, this.startY, w, h, opts);
      tempRect.draw(ctx);
    } else if (this.activeTool === 'ellipse') {
      const rx = (this.currentX - this.startX) / 2;
      const ry = (this.currentY - this.startY) / 2;
      const cx = this.startX + rx;
      const cy = this.startY + ry;
      const tempEll = new EllipseAnnotation(cx, cy, rx, ry, opts);
      tempEll.draw(ctx);
    } else if (this.activeTool === 'pen') {
      const tempPen = new PenAnnotation(this.tempPoints, opts);
      tempPen.draw(ctx);
    } else if (this.activeTool === 'highlighter') {
      const tempHigh = new HighlighterAnnotation(this.tempPoints, opts);
      tempHigh.draw(ctx);
    } else if (this.activeTool === 'blur') {
      const w = this.currentX - this.startX;
      const h = this.currentY - this.startY;
      const tempBlur = new BlurAnnotation(this.startX, this.startY, w, h, opts);
      tempBlur.draw(ctx, this.bgImage);
      // Crisp dashed guide only during live drag preview (never baked into final export)
      ctx.strokeStyle = 'rgba(0, 102, 255, 0.85)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(tempBlur.x, tempBlur.y, tempBlur.width, tempBlur.height);
      ctx.setLineDash([]);
    } else if (this.activeTool === 'crop') {
      // Crop guide box
      const minX = Math.min(this.startX, this.currentX);
      const minY = Math.min(this.startY, this.currentY);
      const w = Math.abs(this.currentX - this.startX);
      const h = Math.abs(this.currentY - this.startY);

      ctx.strokeStyle = '#00E5FF';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.strokeRect(minX, minY, w, h);
      ctx.fillStyle = 'rgba(0, 229, 255, 0.1)';
      ctx.fillRect(minX, minY, w, h);
    } else if (this.activeTool === 'magnify') {
      const radius = Math.max(25, Math.hypot(this.currentX - this.startX, this.currentY - this.startY));
      const tempMag = new MagnifyAnnotation(this.startX, this.startY, radius, {
        color: this.color,
        strokeWidth: this.strokeWidth,
        scale: this.magnifyScale,
        shape: this.magnifyShape
      });
      tempMag.draw(ctx, this.bgImage);
    } else if (this.activeTool === 'cutout') {
      const minY = Math.min(this.startY, this.currentY);
      const h = Math.abs(this.currentY - this.startY);

      ctx.fillStyle = 'rgba(239, 68, 68, 0.22)';
      ctx.fillRect(0, minY, this.canvas.width, h);

      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(0, minY);
      ctx.lineTo(this.canvas.width, minY);
      ctx.moveTo(0, minY + h);
      ctx.lineTo(this.canvas.width, minY + h);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.fillStyle = '#EF4444';
      ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`✂️ ตัดพื้นที่ ${Math.round(h)}px ทิ้งแล้วประกบภาพ`, this.canvas.width / 2, minY + h / 2);
    } else if (this.activeTool === 'callout') {
      const dist = Math.hypot(this.currentX - this.startX, this.currentY - this.startY);
      const fs = this.fontSize || 18;
      const bubbleW = Math.max(150, Math.round(fs * 8.0));
      const bubbleH = Math.max(42, Math.round(fs * 2.3));
      let bx, by;
      if (dist < 15) {
        bx = Math.max(10, Math.min(this.canvas.width - bubbleW - 10, this.startX - Math.round(bubbleW * 0.25)));
        by = Math.max(10, this.startY - bubbleH - 46);
      } else {
        bx = this.currentX - (bubbleW / 2);
        by = this.currentY - (bubbleH / 2);
      }
      const isEn = window.SnapJorI18n && window.SnapJorI18n.getLang() === 'en';
      const tempCallout = new CalloutAnnotation(bx, by, bubbleW, bubbleH, isEn ? 'Type text...' : 'ข้อความอธิบาย', {
        color: this.color,
        strokeWidth: this.strokeWidth,
        tailX: this.startX,
        tailY: this.startY,
        fontSize: fs
      });
      tempCallout.draw(ctx);
    }
    ctx.restore();
  }

  // Convert client viewport coordinates to canvas pixel coordinates
  clientToCanvas(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width / rect.width;
    const scaleY = this.canvas.height / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY
    };
  }

  // Convert canvas pixel coordinates to client viewport coordinates
  canvasToClient(canvasX, canvasY) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = rect.width / this.canvas.width;
    const scaleY = rect.height / this.canvas.height;
    return {
      x: rect.left + (canvasX * scaleX),
      y: rect.top + (canvasY * scaleY)
    };
  }

  // Mouse / Pointer Event Handling
  setupEvents() {
    this.canvas.addEventListener('mousedown', (e) => this.onMouseDown(e));
    window.addEventListener('mousemove', (e) => this.onMouseMove(e));
    window.addEventListener('mouseup', (e) => this.onMouseUp(e));
    this.canvas.addEventListener('dblclick', (e) => this.onDoubleClick(e));

    // Pan with Middle Click or Space + Left Click; clicking empty viewport area clears selection
    this.viewport.addEventListener('mousedown', (e) => {
      if (e.button === 1 || (e.button === 0 && this.isSpacePressed)) {
        this.isPanning = true;
        this.startPanX = e.clientX - this.panX;
        this.startPanY = e.clientY - this.panY;
        this.viewport.style.cursor = 'grabbing';
        this.canvas.style.cursor = 'grabbing';
        e.preventDefault();
      } else if (e.button === 0 && e.target === this.viewport && this.selectedAnnotation) {
        this.deselectAll();
        this.render();
      }
    });

    // Spacebar Hand Tool (Pan with mouse drag like Photoshop/Figma)
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' && !this.isSpacePressed) {
        if (['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
        this.isSpacePressed = true;
        this.viewport.style.cursor = 'grab';
        this.canvas.style.cursor = 'grab';
        e.preventDefault();
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space') {
        this.isSpacePressed = false;
        if (!this.isPanning) {
          this.viewport.style.cursor = 'default';
          this.canvas.style.cursor = this.activeTool === 'select' ? 'default' : 'crosshair';
        }
      }
    });

    // Wheel navigation: Ctrl + Wheel to Zoom in/out, Shift + Wheel to scroll horizontal, Normal Wheel to scroll vertical
    this.viewport.addEventListener('wheel', (e) => {
      e.preventDefault();

      if (e.ctrlKey || e.metaKey) {
        // Zoom in / out centered around mouse position
        const zoomFactor = e.deltaY < 0 ? 1.12 : (1 / 1.12);
        this.zoomAtPoint(e.clientX, e.clientY, zoomFactor);
      } else if (e.shiftKey) {
        this.panX -= (e.deltaY || e.deltaX);
        this.applyTransform();
      } else {
        this.panY -= e.deltaY;
        this.panX -= (e.deltaX || 0);
        this.applyTransform();
      }
    }, { passive: false });

    // Prevent Chromium from zooming the entire window on Ctrl+Wheel; route zoom to canvas
    window.addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        if (!e.target.closest('#canvas-viewport')) {
          const zoomFactor = e.deltaY < 0 ? 1.12 : (1 / 1.12);
          const vpRect = this.viewport.getBoundingClientRect();
          this.zoomAtPoint(vpRect.left + vpRect.width / 2, vpRect.top + vpRect.height / 2, zoomFactor);
        }
      }
    }, { passive: false });

    window.addEventListener('keydown', (e) => {
      const tag = document.activeElement ? document.activeElement.tagName : '';
      const isTyping = ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag);
      const hasOpenModal = Array.from(document.querySelectorAll('.modal-backdrop')).some(
        m => m && m.style.display && m.style.display !== 'none'
      );

      // Delete selected
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (this.selectedAnnotation && !isTyping && !hasOpenModal) {
          this.deleteSelected();
          e.preventDefault();
        }
      }

      // Undo (Ctrl+Z) & Redo (Ctrl+Y / Ctrl+Shift+Z) — works on BOTH English and Thai keyboards via e.code!
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !isTyping && !hasOpenModal) {
        const keyLower = (e.key || '').toLowerCase();
        const code = e.code || '';
        if (code === 'KeyZ' || keyLower === 'z') {
          e.preventDefault();
          if (e.shiftKey) {
            this.redo();
          } else {
            this.undo();
          }
          return;
        }
        if ((code === 'KeyY' || keyLower === 'y') && !e.shiftKey) {
          e.preventDefault();
          this.redo();
          return;
        }
      }

      // Esc: Deselect
      if (e.key === 'Escape' && !isTyping && !hasOpenModal) {
        this.deselectAll();
        this.render();
      }
    });
  }

  onMouseDown(e) {
    if (!this.bgImage) return;

    // Pan with Middle Click or Space + Left Click
    if (e.button === 1 || (e.button === 0 && this.isSpacePressed)) {
      this.isPanning = true;
      this.startPanX = e.clientX - this.panX;
      this.startPanY = e.clientY - this.panY;
      this.viewport.style.cursor = 'grabbing';
      this.canvas.style.cursor = 'grabbing';
      e.preventDefault();
      return;
    }

    if (e.button !== 0) return;

    const { x, y } = this.clientToCanvas(e.clientX, e.clientY);
    this.startX = x;
    this.startY = y;
    this.currentX = x;
    this.currentY = y;

    // 1. DIRECT INTERACT & SELECT TOOL:
    // Allow grabbing/moving/resizing any existing symbol directly without switching to Select tool!
    // (Skip direct-grab on freehand Pen/Highlighter/Crop/Cutout so drawing over shapes works naturally)
    const allowDirectGrab = !['pen', 'highlighter', 'crop', 'cutout'].includes(this.activeTool);
    if (this.activeTool === 'select' || allowDirectGrab) {
      // First check if user clicked on a resize / endpoint / tail handle of the currently selected annotation
      if (this.selectedAnnotation && typeof this.selectedAnnotation.getResizeHandle === 'function') {
        const handle = this.selectedAnnotation.getResizeHandle(x, y);
        if (handle) {
          this.activeResizeHandle = handle;
          this.isDraggingSelected = true;
          return;
        }
      }

      // When using a drawing tool, ignore background image_layer so user can still draw symbols ON TOP of pasted layers
      let hit = this.findHitAnnotation(x, y, this.activeTool !== 'select');

      if (hit) {
        this.deselectAll();
        hit.selected = true;
        this.selectedAnnotation = hit;
        this.isDraggingSelected = true;
        if (typeof hit.getResizeHandle === 'function') {
          this.activeResizeHandle = hit.getResizeHandle(x, y);
        }
        this.render();
        this.updateSelectionUI();
        return;
      }

      if (this.activeTool === 'select') {
        this.deselectAll();
        this.render();
        this.updateSelectionUI();
        return;
      }

      // Clicking empty canvas while a symbol is selected: clear its selection frame immediately!
      // (Exclude Step tool so user can rapidly stamp 1 -> 2 -> 3 without wasting a click!)
      if (this.selectedAnnotation) {
        this.deselectAll();
        this.render();
        this.updateSelectionUI();
        const isIconArrow = (this.activeTool === 'arrow' && (this.arrowStyle === 'cursor' || this.arrowStyle === 'hand'));
        if (this.activeTool === 'text' || this.activeTool === 'callout' || this.activeTool === 'sticker' || isIconArrow) {
          return;
        }
      }
    }

    // 2. STEP TOOL (Click to stamp instantly OR click-and-drag to aim teardrop/arrow pointer 360° live!)
    if (this.activeTool === 'step') {
      const step = new StepAnnotation(x, y, this.stepNumber, {
        color: this.color,
        strokeWidth: this.strokeWidth,
        stepStyle: this.stepStyle,
        angle: this.stepAngle
      });
      this.annotations.push(step);
      this.stepNumber++;
      this.updateStepUI();
      if (step.hasPointerTip()) {
        this.aimingStep = step;
        this.aimingStepOrigin = { x, y };
        this.render();
      } else {
        this.syncCanvasToContentBounds(20);
        this.saveState();
        this.render();
      }
      return;
    }

    // 2.5 STICKER / STAMP TOOL (Issue #7: Click to place crisp Emoji or QA Status Badge!)
    if (this.activeTool === 'sticker') {
      const sticker = new StickerAnnotation(x, y, {
        kind: this.activeSticker.kind || 'emoji',
        value: this.activeSticker.value || '✅',
        bgColor: this.activeSticker.bgColor || this.color || '#10B981',
        textColor: this.activeSticker.textColor || '#FFFFFF',
        size: Math.max(28, 28 + (this.strokeWidth * 4))
      });
      this.deselectAll();
      sticker.selected = true;
      this.selectedAnnotation = sticker;
      this.annotations.push(sticker);
      this.syncCanvasToContentBounds(20);
      this.saveState();
      this.render();
      this.updateSelectionUI();
      return;
    }

    // 3. CALLOUT TOOL (Click or Drag to place Callout box with arrow pointer)
    if (this.activeTool === 'callout') {
      this.isDrawing = true;
      this.startX = x;
      this.startY = y;
      this.currentX = x;
      this.currentY = y;
      return;
    }

    // 4. TEXT TOOL (Click to place text label)
    if (this.activeTool === 'text') {
      const txt = new TextAnnotation(x, y, 'พิมพ์ข้อความที่นี่', {
        color: this.color,
        fontSize: this.fontSize
      });
      this.deselectAll();
      txt.selected = true;
      this.selectedAnnotation = txt;
      this.annotations.push(txt);

      // Auto-switch to select tool so user can move/resize right away
      this.activeTool = 'select';
      const selBtn = document.querySelector('.tool-btn[data-tool="select"]');
      if (selBtn) {
        document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
        selBtn.classList.add('active');
      }
      const toolSelect = document.getElementById('select-active-tool');
      if (toolSelect) toolSelect.value = 'select';

      this.syncCanvasToContentBounds(20);
      this.saveState();
      this.render();
      this.updateSelectionUI();

      this.openInlineTextEditor(txt);
      return;
    }

    // 5. DRAG-BASED TOOLS (Arrow, Rect, Ellipse, Pen, Highlighter, Blur, Crop)
    this.isDrawing = true;
    this.tempPoints = [{ x, y }];
  }

  onMouseMove(e) {
    if (this.isPanning) {
      this.panX = e.clientX - this.startPanX;
      this.panY = e.clientY - this.startPanY;
      this.applyTransform();
      return;
    }

    if (!this.bgImage) return;
    const { x, y } = this.clientToCanvas(e.clientX, e.clientY);
    this.currentX = x;
    this.currentY = y;

    // Live aim while click-dragging a pointer/arrow-tag Step badge (360° direction + tip length!)
    if (this.aimingStep) {
      const dist = Math.hypot(x - this.aimingStepOrigin.x, y - this.aimingStepOrigin.y);
      if (dist > 8) {
        this.aimingStep.angle = Math.atan2(y - this.aimingStep.y, x - this.aimingStep.x);
        const r = Math.max(8, this.aimingStep.radius);
        const baseScale = this.aimingStep.stepStyle === 'arrow-tag' ? (dist / r - 0.35) : (dist / r);
        this.aimingStep.tipScale = Math.max(1.36, Math.min(2.65, baseScale));
        this.stepAngle = this.aimingStep.angle;
        this.scheduleCanvasRender();
      }
      return;
    }

    // Moving or resizing selected annotation
    if (this.isDraggingSelected && this.selectedAnnotation) {
      if (this.activeResizeHandle && typeof this.selectedAnnotation.resizeByHandle === 'function') {
        this.selectedAnnotation.resizeByHandle(this.activeResizeHandle, x, y);
      } else {
        const dx = x - this.startX;
        const dy = y - this.startY;
        this.selectedAnnotation.translate(dx, dy);
        this.startX = x;
        this.startY = y;
      }

      this.scheduleCanvasRender();
      return;
    }

    // Cursor feedback for resize handles & direct hover-to-move over any existing symbol
    if (!this.isDrawing) {
      const allowDirectGrab = !['pen', 'highlighter', 'crop', 'cutout'].includes(this.activeTool);
      const defaultCursor = this.activeTool === 'select' ? 'default' : 'crosshair';
      let nextCursor = defaultCursor;

      if ((this.activeTool === 'select' || allowDirectGrab) && this.selectedAnnotation && typeof this.selectedAnnotation.getResizeHandle === 'function') {
        const handle = this.selectedAnnotation.getResizeHandle(x, y);
        if (handle === 'tail' || handle === 'start' || handle === 'end') {
          nextCursor = 'grab';
        } else if (handle === 'tl' || handle === 'br') {
          nextCursor = 'nwse-resize';
        } else if (handle === 'tr' || handle === 'bl') {
          nextCursor = 'nesw-resize';
        } else if (handle === 't' || handle === 'b') {
          nextCursor = 'ns-resize';
        } else if (handle === 'l' || handle === 'r') {
          nextCursor = 'ew-resize';
        } else if (handle === 'rot') {
          nextCursor = 'grab';
        }
      }

      if (nextCursor === defaultCursor && (this.activeTool === 'select' || allowDirectGrab)) {
        const hoverHit = this.findHitAnnotation(x, y, this.activeTool !== 'select');
        if (hoverHit) {
          nextCursor = 'move';
        }
      }

      this.canvas.style.cursor = nextCursor;
    }

    // Drawing in progress
    if (this.isDrawing) {
      if (this.activeTool === 'pen' || this.activeTool === 'highlighter') {
        this.tempPoints.push({ x, y });
      }
      this.scheduleCanvasRender();
    }
  }

  onMouseUp(e) {
    if (this.isPanning) {
      this.isPanning = false;
      this.viewport.style.cursor = this.isSpacePressed ? 'grab' : 'default';
      this.canvas.style.cursor = this.isSpacePressed ? 'grab' : (this.activeTool === 'select' ? 'default' : 'crosshair');
      return;
    }

    if (this.aimingStep) {
      try { localStorage.setItem('snapjor_step_angle', String(this.stepAngle)); } catch (_) { }
      this.aimingStep = null;
      this.aimingStepOrigin = null;
      this.syncCanvasToContentBounds(20);
      this.saveState();
      this.render();
      return;
    }

    if (this.isDraggingSelected) {
      this.isDraggingSelected = false;
      this.activeResizeHandle = null;
      this.syncCanvasToContentBounds(24);
      this.saveState();
      return;
    }

    if (!this.isDrawing) return;
    this.isDrawing = false;

    const opts = {
      color: this.color,
      strokeWidth: this.strokeWidth,
      isFilled: this.isFilled,
      fontSize: this.fontSize,
      blurType: this.blurType,
      radius: this.blurRadius,
      arrowStyle: this.arrowStyle
    };

    // Finalize drag tools
    if (this.activeTool === 'arrow') {
      const dist = Math.hypot(this.currentX - this.startX, this.currentY - this.startY);
      const isIconPointer = (this.arrowStyle === 'cursor' || this.arrowStyle === 'hand');
      if (isIconPointer) {
        // Fixed-angle uniform stamp for Mouse Cursor & Emoji Pointing Hand (resize via toolbar Size slider)
        const ex = this.startX;
        const ey = this.startY;
        const sx = this.arrowStyle === 'cursor' ? ex + 16 : ex;
        const sy = this.arrowStyle === 'cursor' ? ey + 34 : ey + 34;
        const arrow = new ArrowAnnotation(sx, sy, ex, ey, opts);
        this.deselectAll();
        arrow.selected = true;
        this.selectedAnnotation = arrow;
        this.annotations.push(arrow);
        this.syncCanvasToContentBounds(24);
        this.saveState();
        this.updateSelectionUI();
      } else if (dist > 10) {
        const arrow = new ArrowAnnotation(this.startX, this.startY, this.currentX, this.currentY, opts);
        this.deselectAll();
        arrow.selected = true;
        this.selectedAnnotation = arrow;
        this.annotations.push(arrow);
        this.syncCanvasToContentBounds(24);
        this.saveState();
        this.updateSelectionUI();
      }
    } else if (this.activeTool === 'rect') {
      const w = this.currentX - this.startX;
      const h = this.currentY - this.startY;
      if (Math.abs(w) > 5 && Math.abs(h) > 5) {
        const rect = new RectAnnotation(this.startX, this.startY, w, h, opts);
        this.deselectAll();
        rect.selected = true;
        this.selectedAnnotation = rect;
        this.annotations.push(rect);
        this.syncCanvasToContentBounds(24);
        this.saveState();
        this.updateSelectionUI();
      }
    } else if (this.activeTool === 'ellipse') {
      const rx = (this.currentX - this.startX) / 2;
      const ry = (this.currentY - this.startY) / 2;
      const cx = this.startX + rx;
      const cy = this.startY + ry;
      if (Math.abs(rx) > 5 && Math.abs(ry) > 5) {
        const ell = new EllipseAnnotation(cx, cy, rx, ry, opts);
        this.deselectAll();
        ell.selected = true;
        this.selectedAnnotation = ell;
        this.annotations.push(ell);
        this.syncCanvasToContentBounds(24);
        this.saveState();
        this.updateSelectionUI();
      }
    } else if (this.activeTool === 'pen') {
      if (this.tempPoints.length > 2) {
        this.annotations.push(new PenAnnotation([...this.tempPoints], opts));
        this.syncCanvasToContentBounds(24);
        this.saveState();
      }
    } else if (this.activeTool === 'highlighter') {
      if (this.tempPoints.length > 2) {
        this.annotations.push(new HighlighterAnnotation([...this.tempPoints], opts));
        this.syncCanvasToContentBounds(24);
        this.saveState();
      }
    } else if (this.activeTool === 'blur') {
      const w = this.currentX - this.startX;
      const h = this.currentY - this.startY;
      if (Math.abs(w) > 10 && Math.abs(h) > 10) {
        const blurAnn = new BlurAnnotation(this.startX, this.startY, w, h, opts);
        this.deselectAll();
        blurAnn.selected = true;
        this.selectedAnnotation = blurAnn;
        this.annotations.push(blurAnn);
        this.syncCanvasToContentBounds(24);
        this.saveState();
        this.updateSelectionUI();
      }
    } else if (this.activeTool === 'crop') {
      const minX = Math.round(Math.min(this.startX, this.currentX));
      const minY = Math.round(Math.min(this.startY, this.currentY));
      const w = Math.round(Math.abs(this.currentX - this.startX));
      const h = Math.round(Math.abs(this.currentY - this.startY));
      if (w > 20 && h > 20) {
        this.applyCrop(minX, minY, w, h);
      }
    } else if (this.activeTool === 'magnify') {
      const radius = Math.max(25, Math.hypot(this.currentX - this.startX, this.currentY - this.startY));
      this.annotations.push(new MagnifyAnnotation(this.startX, this.startY, radius, {
        color: this.color,
        strokeWidth: this.strokeWidth,
        scale: this.magnifyScale,
        shape: this.magnifyShape
      }));
      this.syncCanvasToContentBounds(24);
      this.saveState();
    } else if (this.activeTool === 'cutout') {
      const minY = Math.min(this.startY, this.currentY);
      const maxY = Math.max(this.startY, this.currentY);
      if (maxY - minY > 10) {
        this.applyCutOut(minY, maxY, this.cutoutStyle);
      }
    } else if (this.activeTool === 'callout') {
      const dist = Math.hypot(this.currentX - this.startX, this.currentY - this.startY);
      const fs = this.fontSize || 18;
      const bubbleW = Math.max(150, Math.round(fs * 8.0));
      const bubbleH = Math.max(42, Math.round(fs * 2.3));
      let bx, by;

      if (dist < 15) {
        // Single click: place bubble neatly above click point with clean arrow gap
        bx = Math.max(10, Math.min(this.canvas.width - bubbleW - 10, this.startX - Math.round(bubbleW * 0.25)));
        by = Math.max(10, this.startY - bubbleH - 46);
      } else {
        // Dragged: bubble centered at release point, arrow tip locked at click point
        bx = this.currentX - (bubbleW / 2);
        by = this.currentY - (bubbleH / 2);
      }

      const isEn = window.SnapJorI18n && window.SnapJorI18n.getLang() === 'en';
      const callout = new CalloutAnnotation(bx, by, bubbleW, bubbleH, isEn ? 'Type text...' : 'ข้อความอธิบาย', {
        color: this.color,
        strokeWidth: this.strokeWidth,
        tailX: this.startX,
        tailY: this.startY,
        fontSize: fs
      });

      this.deselectAll();
      callout.selected = true;
      this.selectedAnnotation = callout;
      this.annotations.push(callout);

      // Auto-switch to select tool so user can move/resize right away
      this.activeTool = 'select';
      const selBtn = document.querySelector('.tool-btn[data-tool="select"]');
      if (selBtn) {
        document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
        selBtn.classList.add('active');
      }
      const toolSelect = document.getElementById('select-active-tool');
      if (toolSelect) toolSelect.value = 'select';

      this.syncCanvasToContentBounds(24);
      this.saveState();
      this.render();
      this.updateSelectionUI();

      this.openInlineTextEditor(callout);
      return;
    }

    this.render();
  }

  onDoubleClick(e) {
    const { x, y } = this.clientToCanvas(e.clientX, e.clientY);
    const hit = this.findHitAnnotation(x, y);
    if (hit) {
      if (hit instanceof CalloutAnnotation || hit instanceof TextAnnotation || hit.type === 'callout' || hit.type === 'text') {
        this.openInlineTextEditor(hit);
      }
    }
  }

  // Direct In-Place Text Editor for Callout and Text annotations (SnapJor Style: Type directly inside the shape!)
  openInlineTextEditor(ann) {
    if (!ann) return;

    // Remove any previously opened inline editor & floating bar
    if (this.activeInlineEditor && this.activeInlineEditor.parentNode) {
      this.activeInlineEditor.parentNode.removeChild(this.activeInlineEditor);
      this.activeInlineEditor = null;
    }
    const oldBar = document.getElementById('snapjor-inline-text-bar');
    if (oldBar && oldBar.parentNode) oldBar.parentNode.removeChild(oldBar);

    const isCallout = (ann instanceof CalloutAnnotation) || ann.type === 'callout';

    // Mark annotation as currently being edited so canvas doesn't draw duplicate text underneath
    ann.isEditing = true;
    this.render();

    // Compute screen position based on annotation coordinates
    let ptTopLeft, ptBottomRight, w, h;
    const canvasRect = this.canvas.getBoundingClientRect();
    const canvasScale = canvasRect.width / this.canvas.width;

    if (isCallout) {
      ptTopLeft = this.canvasToClient(ann.x + 12, ann.y + 9);
      ptBottomRight = this.canvasToClient(ann.x + ann.width - 12, ann.y + ann.height - 9);
      w = Math.max(40, ptBottomRight.x - ptTopLeft.x);
      h = Math.max(20, ptBottomRight.y - ptTopLeft.y);
    } else {
      ptTopLeft = this.canvasToClient(ann.x, ann.y);
      const measuredW = (ann.boxWidth || ann.width || 160) * canvasScale;
      const measuredH = (ann.boxHeight || ann.height || (ann.fontSize * 1.4)) * canvasScale;
      w = Math.max(190, measuredW + 24);
      h = Math.max(Math.round(ann.fontSize * canvasScale * 1.8) + 12, measuredH + 14);
    }

    // Match exact visual scale on screen without inflating larger than the callout box
    const maxFitPx = isCallout ? Math.max(9, Math.floor(h * 0.74)) : 200;
    const scaledFontSize = Math.max(9, Math.min(maxFitPx, Math.round(ann.fontSize * canvasScale)));

    // Create resizable multiline textarea directly on canvas (Enter = newline, Ctrl+Enter = finish, right-click & Ctrl+C = Copy Text!)
    const textarea = document.createElement('textarea');
    textarea.className = isCallout ? 'snapjor-direct-canvas-input' : 'snapjor-direct-canvas-input is-plain-text';
    const currentText = ann.text || '';
    const isDefaultPlaceholder = (currentText === 'ข้อความอธิบาย' || currentText === 'ข้อความอธิบาย...' || currentText === 'ข้อความ...' || currentText === 'พิมพ์ข้อความที่นี่' || currentText === 'Type text...');
    textarea.value = isDefaultPlaceholder ? '' : currentText;
    const isEn = window.SnapJorI18n && window.SnapJorI18n.getLang() === 'en';
    textarea.placeholder = isEn ? 'Type text... (Enter: new line • Ctrl+Enter: done)' : 'พิมพ์ข้อความ... (Enter ขึ้นบรรทัดใหม่ • Ctrl+Enter เสร็จ)';
    textarea.spellcheck = false;

    const textColor = isCallout ? '#FFFFFF' : (ann.color || '#FF334B');
    const plainBorder = isCallout
      ? 'border: none !important; background: transparent !important; resize: none !important; overflow: hidden !important; padding: 0 !important;'
      : 'border: 1.5px dashed rgba(0, 102, 255, 0.78) !important; border-radius: 6px !important; background: rgba(255, 255, 255, 0.14) !important; backdrop-filter: blur(2px); padding: 4px 8px !important; resize: both !important; overflow: auto !important; box-sizing: border-box !important;';

    textarea.style.cssText = `
      position: fixed;
      left: ${Math.max(8, ptTopLeft.x - (isCallout ? 0 : 8))}px;
      top: ${Math.max(8, ptTopLeft.y - (isCallout ? 0 : 4))}px;
      width: ${w}px;
      height: ${h}px;
      min-width: ${isCallout ? 40 : 120}px;
      min-height: ${Math.max(24, Math.round(scaledFontSize * 1.6))}px;
      color: ${textColor} !important;
      text-shadow: none !important;
      outline: none !important;
      box-shadow: ${isCallout ? 'none' : '0 4px 16px rgba(15, 23, 42, 0.14)'} !important;
      margin: 0 !important;
      font-family: 'Plus Jakarta Sans', system-ui, sans-serif !important;
      font-weight: ${isCallout ? '600' : '700'} !important;
      font-size: ${scaledFontSize}px !important;
      line-height: 1.35 !important;
      text-align: left !important;
      caret-color: ${textColor} !important;
      z-index: 99999 !important;
      ${plainBorder}
    `;

    // Floating quick bar above/below textarea: Copy Text + Done + Enter/Ctrl+Enter hint
    const bar = document.createElement('div');
    bar.id = 'snapjor-inline-text-bar';
    bar.className = 'inline-text-action-bar';
    const copyLbl = isEn ? '📋 Copy Text' : '📋 คัดลอกข้อความ';
    const doneLbl = isEn ? '✓ Done (Ctrl+Enter)' : '✓ เสร็จ (Ctrl+Enter)';
    const nlHint = isEn ? 'Enter: ↵ new line • Drag ↘ corner to resize' : 'Enter: ↵ ขึ้นบรรทัดใหม่ • ลากมุม ↘ ขยายช่องได้';
    bar.innerHTML = `
      <span class="inline-text-hint">${nlHint}</span>
      <button type="button" class="inline-text-btn" id="btn-inline-copy-text">${copyLbl}</button>
      <button type="button" class="inline-text-btn primary" id="btn-inline-done-text">${doneLbl}</button>
    `;
    const taLeft = Math.max(8, ptTopLeft.x - (isCallout ? 0 : 8));
    const taTop = Math.max(8, ptTopLeft.y - (isCallout ? 0 : 4));
    const barTop = (taTop > 54) ? (taTop - 34) : (taTop + h + 8);
    bar.style.left = `${Math.max(8, Math.min(window.innerWidth - 420, taLeft))}px`;
    bar.style.top = `${Math.max(8, Math.min(window.innerHeight - 40, barTop))}px`;

    document.body.appendChild(textarea);
    document.body.appendChild(bar);
    this.activeInlineEditor = textarea;

    const initialRenderW = textarea.offsetWidth;
    const initialRenderH = textarea.offsetHeight;
    let didManuallyResize = false;
    let resizeObserver = null;
    if (!isCallout && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        if (Math.abs(textarea.offsetWidth - initialRenderW) > 6 || Math.abs(textarea.offsetHeight - initialRenderH) > 6) {
          didManuallyResize = true;
        }
        const rect = textarea.getBoundingClientRect();
        bar.style.left = `${Math.max(8, Math.min(window.innerWidth - 420, rect.left))}px`;
        bar.style.top = `${(rect.top > 54) ? (rect.top - 34) : Math.min(window.innerHeight - 40, rect.bottom + 8)}px`;
      });
      resizeObserver.observe(textarea);
    }

    let isClosed = false;
    const cleanup = () => {
      document.removeEventListener('mousedown', onDocMouseDown, true);
      window.removeEventListener('wheel', onViewportChange, true);
      window.removeEventListener('resize', onViewportChange, true);
      if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver = null;
      }
      if (bar.parentNode) bar.parentNode.removeChild(bar);
      if (textarea.parentNode) textarea.parentNode.removeChild(textarea);
      this.activeInlineEditor = null;
    };

    const commit = () => {
      if (isClosed) return;
      isClosed = true;

      if (!isCallout && (didManuallyResize || ann.boxWidth)) {
        const padW = 16;
        const padH = 10;
        ann.boxWidth = Math.max(60, Math.round((textarea.offsetWidth - padW) / canvasScale));
        ann.boxHeight = Math.max(Math.round(ann.fontSize * 1.4), Math.round((textarea.offsetHeight - padH) / canvasScale));
      }

      cleanup();

      const val = textarea.value.replace(/\r\n/g, '\n').trim();
      ann.text = val || (isCallout ? 'ข้อความอธิบาย' : 'ข้อความ...');
      ann.isEditing = false;

      this.syncCanvasToContentBounds(24);
      this.saveState();
      this.render();
    };

    const cancel = () => {
      if (isClosed) return;
      isClosed = true;
      cleanup();
      ann.isEditing = false;
      this.render();
    };

    const copyTextareaText = async (selectedOnly = false) => {
      const s = textarea.selectionStart || 0;
      const e = textarea.selectionEnd || 0;
      const str = (selectedOnly && e > s) ? textarea.value.slice(s, e) : textarea.value;
      if (!str) return;
      if (window.snapjorAPI && window.snapjorAPI.copyTextToClipboard) {
        await window.snapjorAPI.copyTextToClipboard(str);
      } else if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(str);
      }
      if (window.app && window.app.showToast) {
        window.app.showToast(isEn ? '📋 Text copied to clipboard!' : '📋 คัดลอกข้อความลงคลิปบอร์ดแล้ว!');
      }
    };

    const btnCopyText = bar.querySelector('#btn-inline-copy-text');
    const btnDoneText = bar.querySelector('#btn-inline-done-text');
    if (btnCopyText) {
      btnCopyText.onclick = (e) => {
        e.stopPropagation();
        copyTextareaText(false);
        textarea.focus();
      };
    }
    if (btnDoneText) {
      btnDoneText.onclick = (e) => {
        e.stopPropagation();
        commit();
      };
    }

    // Right-click menu inside textarea: Cut / Copy Text / Paste Text / Select All!
    textarea.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!window.app || !window.app.showImageContextMenu) return;
      const hasSel = (textarea.selectionEnd || 0) > (textarea.selectionStart || 0);
      window.app.showImageContextMenu(e.clientX, e.clientY, [
        {
          label: isEn ? '📋 Copy Text' : '📋 คัดลอกข้อความ',
          kbd: 'Ctrl+C',
          variant: 'primary',
          disabled: !textarea.value,
          onClick: () => { copyTextareaText(true); textarea.focus(); }
        },
        {
          label: isEn ? '✂️ Cut Text' : '✂️ ตัดข้อความ',
          kbd: 'Ctrl+X',
          disabled: !hasSel,
          onClick: () => {
            const s = textarea.selectionStart || 0;
            const en = textarea.selectionEnd || 0;
            if (en > s) {
              copyTextareaText(true);
              textarea.setRangeText('', s, en, 'end');
              textarea.dispatchEvent(new Event('input'));
            }
            textarea.focus();
          }
        },
        {
          label: isEn ? '📥 Paste Text' : '📥 วางข้อความ',
          kbd: 'Ctrl+V',
          onClick: async () => {
            try {
              const clipTxt = await navigator.clipboard.readText();
              if (clipTxt) {
                const s = textarea.selectionStart || 0;
                const en = textarea.selectionEnd || 0;
                textarea.setRangeText(clipTxt, s, en, 'end');
                textarea.dispatchEvent(new Event('input'));
              }
            } catch (_) {}
            textarea.focus();
          }
        },
        { separator: true },
        {
          label: isEn ? '☑️ Select All' : '☑️ เลือกทั้งหมด',
          kbd: 'Ctrl+A',
          onClick: () => { textarea.focus(); textarea.select(); }
        }
      ]);
    });

    // Auto-grow height dynamically as user presses Enter / types extra lines
    textarea.addEventListener('input', () => {
      ann.text = textarea.value;
      if (isCallout) {
        const lineCount = (textarea.value.split('\n') || []).length;
        const neededHeight = Math.max(42, Math.round((lineCount * ann.fontSize * 1.35) + 18));
        if (neededHeight > ann.height) {
          ann.height = neededHeight;
          this.render();
          const newBottomRight = this.canvasToClient(ann.x + ann.width - 12, ann.y + ann.height - 9);
          textarea.style.height = `${Math.max(22, newBottomRight.y - ptTopLeft.y)}px`;
        }
      } else {
        if (!didManuallyResize && !ann.boxWidth) {
          const lines = (textarea.value || '').split('\n');
          const maxChars = Math.max(8, ...lines.map(l => l.length));
          const nextW = Math.max(190, Math.min(window.innerWidth - ptTopLeft.x - 24, Math.round(maxChars * scaledFontSize * 0.72) + 44));
          textarea.style.width = `${nextW}px`;
        }
        // Always auto-expand height cleanly when pressing Enter onto new lines
        const prevH = textarea.offsetHeight;
        if (textarea.scrollHeight > prevH + 2) {
          textarea.style.height = `${Math.min(window.innerHeight - taTop - 48, textarea.scrollHeight + 10)}px`;
        }
      }
    });

    // Keyboard handling: Enter = newline! Ctrl+Enter or Esc = commit & finish!
    textarea.addEventListener('keydown', (e) => {
      e.stopPropagation(); // Don't trigger canvas hotkeys (V, S, Delete, etc.)
      if (e.key === 'Escape') {
        e.preventDefault();
        commit();
      } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        commit();
      }
    });

    textarea.addEventListener('keyup', (e) => {
      e.stopPropagation();
    });

    const onDocMouseDown = (e) => {
      const ctxMenu = document.getElementById('image-context-menu');
      if (e.target === textarea || bar.contains(e.target) || (ctxMenu && ctxMenu.contains(e.target))) {
        return;
      }
      commit();
    };

    const onViewportChange = (e) => {
      if (e && e.target === textarea) return;
      commit();
    };

    setTimeout(() => {
      document.addEventListener('mousedown', onDocMouseDown, true);
      window.addEventListener('wheel', onViewportChange, true);
      window.addEventListener('resize', onViewportChange, true);
      textarea.focus();
      textarea.select();
    }, 40);
  }

  // Hit test helper
  findHitAnnotation(x, y, skipImageLayers = false) {
    // Reverse iterate so top-most item is checked first
    for (let i = this.annotations.length - 1; i >= 0; i--) {
      const ann = this.annotations[i];
      if (skipImageLayers && ann.type === 'image_layer') continue;
      if (ann.hitTest(x, y)) {
        return ann;
      }
    }
    return null;
  }

  deselectAll() {
    this.annotations.forEach(a => a.selected = false);
    this.selectedAnnotation = null;
    this.updateSelectionUI();
  }

  deleteSelected() {
    if (!this.selectedAnnotation) return;
    this.annotations = this.annotations.filter(a => a !== this.selectedAnnotation);
    this.selectedAnnotation = null;
    this.syncCanvasToContentBounds(24);
    this.saveState();
    this.render();
    this.updateSelectionUI();
  }

  clearAllAnnotations() {
    if (this.annotations.length === 0) return;
    if (confirm('คุณแน่ใจหรือไม่ว่าต้องการลบคำอธิบาย (Annotations) ทั้งหมด?')) {
      this.annotations = [];
      this.selectedAnnotation = null;
      this.stepNumber = 1;
      this.updateStepUI();
      this.syncCanvasToContentBounds(24);
      this.saveState();
      this.render();
      this.updateSelectionUI();
    }
  }

  // Deep-safe annotation clone (preserves Pen/Highlighter points arrays cleanly for Undo/Redo!)
  cloneAnnotation(a) {
    if (!a) return a;
    const cloned = Object.assign(Object.create(Object.getPrototypeOf(a)), a);
    if (Array.isArray(a.points)) {
      cloned.points = a.points.map(p => ({ x: p.x, y: p.y }));
    }
    return cloned;
  }

  // Crop image and adjust annotations (preserves full Undo/Redo history without mutating old snapshots)
  // Issue #15: Physically crop intersecting image_layer annotations so Copy/Export NEVER reverts to the original uncropped image!
  applyCrop(cropX, cropY, cropW, cropH) {
    const offCanvas = document.createElement('canvas');
    offCanvas.width = cropW;
    offCanvas.height = cropH;
    const offCtx = offCanvas.getContext('2d');

    // Draw cropped slice from current background
    offCtx.drawImage(this.bgImage, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);

    // Clone and adjust annotations so previous Undo snapshots stay completely untouched
    const nextAnnotations = [];
    for (const a of this.annotations) {
      if (a.type === 'image_layer') {
        const ix1 = Math.max(a.x, cropX);
        const iy1 = Math.max(a.y, cropY);
        const ix2 = Math.min(a.x + a.width, cropX + cropW);
        const iy2 = Math.min(a.y + a.height, cropY + cropH);
        if (ix2 <= ix1 || iy2 <= iy1) {
          // Image layer is completely outside the cropped region
          continue;
        }
        const c = this.cloneAnnotation(a);
        const wasClipped = (
          ix1 > a.x + 0.5 ||
          iy1 > a.y + 0.5 ||
          ix2 < a.x + a.width - 0.5 ||
          iy2 < a.y + a.height - 0.5
        );
        if (wasClipped && a.img) {
          const natW = a.img.naturalWidth || a.img.width || a.width;
          const natH = a.img.naturalHeight || a.img.height || a.height;
          const sx = ((ix1 - a.x) / Math.max(1, a.width)) * natW;
          const sy = ((iy1 - a.y) / Math.max(1, a.height)) * natH;
          const sw = ((ix2 - ix1) / Math.max(1, a.width)) * natW;
          const sh = ((iy2 - iy1) / Math.max(1, a.height)) * natH;
          const outW = Math.max(1, Math.round(ix2 - ix1));
          const outH = Math.max(1, Math.round(iy2 - iy1));
          const layerCanvas = document.createElement('canvas');
          layerCanvas.width = outW;
          layerCanvas.height = outH;
          const layerCtx = layerCanvas.getContext('2d');
          layerCtx.drawImage(a.img, sx, sy, sw, sh, 0, 0, outW, outH);
          c.img = layerCanvas;
          c.dataUrl = layerCanvas.toDataURL('image/png');
          c._cachedDataUrl = c.dataUrl;
          c.x = ix1 - cropX;
          c.y = iy1 - cropY;
          c.width = outW;
          c.height = outH;
          c.aspectRatio = outW / Math.max(1, outH);
        } else {
          if (typeof c.translate === 'function') c.translate(-cropX, -cropY);
        }
        nextAnnotations.push(c);
      } else {
        const c = this.cloneAnnotation(a);
        if (typeof c.translate === 'function') c.translate(-cropX, -cropY);
        nextAnnotations.push(c);
      }
    }

    // Update base image & reset coreBounds to new cropped image
    const croppedImg = new Image();
    croppedImg.onload = () => {
      this.bgImage = croppedImg;
      this.coreImage = croppedImg;
      this.coreBounds = { x: 0, y: 0, width: cropW, height: cropH };
      this.manualMargin = { top: 0, right: 0, bottom: 0, left: 0 };
      this.minCanvasWidth = 0;
      this.minCanvasHeight = 0;
      this.isPlainBackdrop = false;
      this.canvas.width = cropW;
      this.canvas.height = cropH;
      this.annotations = nextAnnotations;
      this.selectedAnnotation = null;
      const resBadge = document.getElementById('badge-resolution');
      if (resBadge) resBadge.textContent = `${cropW} × ${cropH} px`;
      this.saveState();
      this.fitToScreen();
      this.render();
      this.updateSelectionUI();
    };
    croppedImg.src = offCanvas.toDataURL('image/png');
  }

  // State / Undo / Redo
  saveState(silent = false) {
    // Clone serialized annotations list (deep-copy points so Undo/Redo never drifts)
    const snapshot = this.annotations.map(a => this.cloneAnnotation(a));
    this.history.push({
      annotations: snapshot,
      stepNumber: this.stepNumber,
      bgImage: this.bgImage,
      coreImage: this.coreImage,
      coreBounds: this.coreBounds ? { ...this.coreBounds } : null,
      manualMargin: this.manualMargin ? { ...this.manualMargin } : { top: 0, right: 0, bottom: 0, left: 0 },
      canvasBgColor: this.canvasBgColor || '#FFFFFF',
      isPlainBackdrop: !!this.isPlainBackdrop,
      width: this.canvas.width,
      height: this.canvas.height
    });
    // Cap history
    if (this.history.length > 50) this.history.shift();
    this.redoStack = [];
    this.updateUndoRedoUI();
    if (!silent && this.onStateChanged) this.onStateChanged();
  }

  undo() {
    if (this.history.length <= 1) return;
    const currentState = this.history.pop();
    this.redoStack.push(currentState);

    const prevState = this.history[this.history.length - 1];
    this.annotations = prevState.annotations.map(a => this.cloneAnnotation(a));
    this.stepNumber = prevState.stepNumber;
    if (prevState.bgImage) {
      this.bgImage = prevState.bgImage;
      this.coreImage = prevState.coreImage || null;
      this.coreBounds = prevState.coreBounds ? { ...prevState.coreBounds } : null;
      this.manualMargin = prevState.manualMargin ? { ...prevState.manualMargin } : { top: 0, right: 0, bottom: 0, left: 0 };
      if (prevState.canvasBgColor !== undefined) this.canvasBgColor = prevState.canvasBgColor;
      if (prevState.isPlainBackdrop !== undefined) this.isPlainBackdrop = prevState.isPlainBackdrop;
      this.canvas.width = prevState.width || this.canvas.width;
      this.canvas.height = prevState.height || this.canvas.height;
      const resBadge = document.getElementById('badge-resolution');
      if (resBadge) resBadge.textContent = `${this.canvas.width} × ${this.canvas.height} px`;
    }
    this.selectedAnnotation = null;
    this.updateStepUI();
    this.updateUndoRedoUI();
    this.applyTransform();
    this.render();
    if (this.onStateChanged) this.onStateChanged();
  }

  redo() {
    if (this.redoStack.length === 0) return;
    const nextState = this.redoStack.pop();
    this.history.push(nextState);

    this.annotations = nextState.annotations.map(a => this.cloneAnnotation(a));
    this.stepNumber = nextState.stepNumber;
    if (nextState.bgImage) {
      this.bgImage = nextState.bgImage;
      this.coreImage = nextState.coreImage || null;
      this.coreBounds = nextState.coreBounds ? { ...nextState.coreBounds } : null;
      this.manualMargin = nextState.manualMargin ? { ...nextState.manualMargin } : { top: 0, right: 0, bottom: 0, left: 0 };
      if (nextState.canvasBgColor !== undefined) this.canvasBgColor = nextState.canvasBgColor;
      if (nextState.isPlainBackdrop !== undefined) this.isPlainBackdrop = nextState.isPlainBackdrop;
      this.canvas.width = nextState.width || this.canvas.width;
      this.canvas.height = nextState.height || this.canvas.height;
      const resBadge = document.getElementById('badge-resolution');
      if (resBadge) resBadge.textContent = `${this.canvas.width} × ${this.canvas.height} px`;
    }
    this.selectedAnnotation = null;
    this.updateStepUI();
    this.updateUndoRedoUI();
    this.applyTransform();
    this.render();
    if (this.onStateChanged) this.onStateChanged();
  }

  // Zoom controls
  setZoom(zoomFactor) {
    this.userAdjustedZoom = true;
    this.zoom = Math.max(0.08, Math.min(6.0, zoomFactor));
    this.applyTransform();
  }

  // Zoom centered at specific client (mouse) coordinates
  zoomAtPoint(clientX, clientY, factor) {
    const oldZoom = this.zoom;
    const newZoom = Math.max(0.08, Math.min(6.0, oldZoom * factor));
    if (Math.abs(newZoom - oldZoom) < 0.001) return;

    const vpRect = this.viewport.getBoundingClientRect();
    const mouseX = clientX - (vpRect.left + vpRect.width / 2);
    const mouseY = clientY - (vpRect.top + vpRect.height / 2);

    const canvasX = (mouseX - this.panX) / oldZoom;
    const canvasY = (mouseY - this.panY) / oldZoom;

    this.userAdjustedZoom = true;
    this.zoom = newZoom;
    this.panX = Math.round(mouseX - (canvasX * newZoom));
    this.panY = Math.round(mouseY - (canvasY * newZoom));

    this.applyTransform();
  }

  zoomIn() {
    this.setZoom(this.zoom * 1.2);
  }

  zoomOut() {
    this.setZoom(this.zoom / 1.2);
  }

  fitToScreen() {
    if (!this.bgImage) return;
    this.userAdjustedZoom = false;
    const viewportW = this.viewport.clientWidth - 40;
    const viewportH = this.viewport.clientHeight - 40;
    const canvasW = this.canvas.width || (this.bgImage.naturalWidth || this.bgImage.width || 800);
    const canvasH = this.canvas.height || (this.bgImage.naturalHeight || this.bgImage.height || 600);
    const scaleX = viewportW / canvasW;
    const scaleY = viewportH / canvasH;
    this.zoom = Math.min(1.0, Math.min(scaleX, scaleY));
    this.panX = 0;
    this.panY = 0;
    this.applyTransform();
  }

  applyTransform() {
    const container = document.getElementById('canvas-container');
    if (container) {
      container.style.transform = `translate(${this.panX}px, ${this.panY}px) scale(${this.zoom})`;
    }
    const labelZoom = document.getElementById('label-zoom');
    if (labelZoom) {
      labelZoom.textContent = `${Math.round(this.zoom * 100)}%`;
    }
    this.scheduleScrollbarUpdate();
  }

  scheduleScrollbarUpdate() {
    if (this._rafScrollbarId) return;
    this._rafScrollbarId = requestAnimationFrame(() => {
      this._rafScrollbarId = null;
      this.updateScrollbars();
    });
  }

  // Synced Horizontal & Vertical Canvas Scrollbars (for zoomed, ultra-wide, or ultra-tall captures)
  setupCanvasScrollbars() {
    this.sbX = document.getElementById('canvas-scrollbar-x');
    this.sbY = document.getElementById('canvas-scrollbar-y');
    this.sbThumbX = document.getElementById('canvas-scrollbar-thumb-x');
    this.sbThumbY = document.getElementById('canvas-scrollbar-thumb-y');
    if (!this.sbX || !this.sbY || !this.sbThumbX || !this.sbThumbY) return;

    this._sbDrag = null;

    const getScrollMetrics = (axis) => {
      const vpSize = axis === 'x' ? this.viewport.clientWidth : this.viewport.clientHeight;
      const scaledSize = (axis === 'x' ? this.canvas.width : this.canvas.height) * this.zoom;
      const pan = axis === 'x' ? this.panX : this.panY;
      const pad = 48;
      const baseMaxPan = Math.max(0, (scaledSize - vpSize) / 2 + pad);
      const range = Math.max(baseMaxPan, Math.abs(pan));
      const trackEl = axis === 'x' ? this.sbX : this.sbY;
      const trackSize = axis === 'x' ? trackEl.clientWidth : trackEl.clientHeight;
      const virtualContent = Math.max(vpSize, scaledSize + pad * 2, vpSize + range * 2);
      const thumbSize = Math.max(36, Math.min(trackSize, (vpSize / virtualContent) * trackSize));
      const travel = Math.max(1, trackSize - thumbSize);
      const t = range > 0 ? Math.max(0, Math.min(1, (range - pan) / (2 * range))) : 0.5;
      return { vpSize, scaledSize, pan, range, trackSize, thumbSize, travel, t };
    };

    const startThumbDrag = (axis, e) => {
      e.preventDefault();
      e.stopPropagation();
      const m = getScrollMetrics(axis);
      if (m.range <= 0) return;
      const trackEl = axis === 'x' ? this.sbX : this.sbY;
      trackEl.classList.add('dragging');
      this._sbDrag = {
        axis,
        startClient: axis === 'x' ? e.clientX : e.clientY,
        startT: m.t,
        range: m.range,
        travel: m.travel
      };
    };

    const jumpTrack = (axis, e) => {
      if (e.target === this.sbThumbX || e.target === this.sbThumbY) return;
      e.preventDefault();
      e.stopPropagation();
      const m = getScrollMetrics(axis);
      if (m.range <= 0) return;
      const trackEl = axis === 'x' ? this.sbX : this.sbY;
      const rect = trackEl.getBoundingClientRect();
      const clickPos = axis === 'x' ? (e.clientX - rect.left) : (e.clientY - rect.top);
      const targetT = Math.max(0, Math.min(1, (clickPos - m.thumbSize / 2) / m.travel));
      const nextPan = Math.round(m.range - targetT * 2 * m.range);
      if (axis === 'x') this.panX = nextPan;
      else this.panY = nextPan;
      this.applyTransform();
    };

    this.sbThumbX.addEventListener('mousedown', (e) => startThumbDrag('x', e));
    this.sbThumbY.addEventListener('mousedown', (e) => startThumbDrag('y', e));
    this.sbX.addEventListener('mousedown', (e) => jumpTrack('x', e));
    this.sbY.addEventListener('mousedown', (e) => jumpTrack('y', e));

    window.addEventListener('mousemove', (e) => {
      if (!this._sbDrag) return;
      const d = this._sbDrag;
      const curClient = d.axis === 'x' ? e.clientX : e.clientY;
      const deltaPx = curClient - d.startClient;
      const nextT = Math.max(0, Math.min(1, d.startT + (deltaPx / d.travel)));
      const nextPan = Math.round(d.range - nextT * 2 * d.range);
      if (d.axis === 'x') this.panX = nextPan;
      else this.panY = nextPan;
      this.applyTransform();
    });

    window.addEventListener('mouseup', () => {
      if (!this._sbDrag) return;
      this.sbX.classList.remove('dragging');
      this.sbY.classList.remove('dragging');
      this._sbDrag = null;
    });

    window.addEventListener('resize', () => this.updateScrollbars());
  }

  updateScrollbars() {
    if (!this.sbX || !this.sbY || !this.sbThumbX || !this.sbThumbY) return;
    if (!this.bgImage || !this.canvas.width || !this.canvas.height) {
      this.sbX.classList.remove('visible');
      this.sbY.classList.remove('visible');
      return;
    }

    const vpW = this.viewport.clientWidth;
    const vpH = this.viewport.clientHeight;
    const scaledW = this.canvas.width * this.zoom;
    const scaledH = this.canvas.height * this.zoom;
    const pad = 48;

    const showX = (scaledW + 16 > vpW) || Math.abs(this.panX) > 4;
    const showY = (scaledH + 16 > vpH) || Math.abs(this.panY) > 4;

    this.sbX.classList.toggle('visible', showX);
    this.sbY.classList.toggle('visible', showY);

    if (showX) {
      const rangeX = Math.max(Math.max(0, (scaledW - vpW) / 2 + pad), Math.abs(this.panX));
      const trackW = this.sbX.clientWidth || Math.max(100, vpW - 20);
      const virtualW = Math.max(vpW, scaledW + pad * 2, vpW + rangeX * 2);
      const thumbW = Math.max(36, Math.min(trackW, (vpW / virtualW) * trackW));
      const travelX = Math.max(0, trackW - thumbW);
      const tX = rangeX > 0 ? Math.max(0, Math.min(1, (rangeX - this.panX) / (2 * rangeX))) : 0.5;
      this.sbThumbX.style.width = Math.round(thumbW) + 'px';
      this.sbThumbX.style.left = Math.round(tX * travelX) + 'px';
    }

    if (showY) {
      const rangeY = Math.max(Math.max(0, (scaledH - vpH) / 2 + pad), Math.abs(this.panY));
      const trackH = this.sbY.clientHeight || Math.max(100, vpH - 20);
      const virtualH = Math.max(vpH, scaledH + pad * 2, vpH + rangeY * 2);
      const thumbH = Math.max(36, Math.min(trackH, (vpH / virtualH) * trackH));
      const travelY = Math.max(0, trackH - thumbH);
      const tY = rangeY > 0 ? Math.max(0, Math.min(1, (rangeY - this.panY) / (2 * rangeY))) : 0.5;
      this.sbThumbY.style.height = Math.round(thumbH) + 'px';
      this.sbThumbY.style.top = Math.round(tY * travelY) + 'px';
    }
  }

  // Cut Out a horizontal slice and stitch remaining sections together (preserves Undo/Redo history!)
  applyCutOut(minY, maxY, cutStyle = 'torn') {
    if (!this.bgImage) return;
    const cutY1 = Math.max(0, Math.round(minY));
    const cutY2 = Math.min(this.canvas.height, Math.round(maxY));
    const cutH = cutY2 - cutY1;
    if (cutH <= 5 || cutH >= this.canvas.height) return;

    const newW = this.canvas.width;
    const newH = this.canvas.height - cutH;
    const offCanvas = document.createElement('canvas');
    offCanvas.width = newW;
    offCanvas.height = newH;
    const offCtx = offCanvas.getContext('2d');

    // Top part: 0 to cutY1
    if (cutY1 > 0) {
      offCtx.drawImage(this.bgImage, 0, 0, newW, cutY1, 0, 0, newW, cutY1);
    }

    // Bottom part: cutY2 to height -> placed at cutY1
    const bottomH = this.canvas.height - cutY2;
    if (bottomH > 0) {
      offCtx.drawImage(this.bgImage, 0, cutY2, newW, bottomH, 0, cutY1, newW, bottomH);
    }

    // Decorative seam at cut junction
    if (cutStyle === 'torn') {
      offCtx.save();
      offCtx.shadowColor = 'rgba(0, 0, 0, 0.4)';
      offCtx.shadowBlur = 5;
      offCtx.shadowOffsetY = 2;
      offCtx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
      offCtx.lineWidth = 2.5;
      offCtx.beginPath();
      const toothW = 12;
      let x = 0;
      let up = false;
      offCtx.moveTo(0, cutY1);
      while (x < newW) {
        x += toothW;
        up = !up;
        offCtx.lineTo(x, cutY1 + (up ? 4 : -4));
      }
      offCtx.stroke();
      offCtx.restore();
    } else if (cutStyle === 'wave') {
      offCtx.save();
      offCtx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      offCtx.lineWidth = 2;
      offCtx.beginPath();
      const wavelength = 24;
      offCtx.moveTo(0, cutY1);
      for (let x = 0; x < newW; x += wavelength) {
        offCtx.quadraticCurveTo(x + wavelength / 4, cutY1 - 4, x + wavelength / 2, cutY1);
        offCtx.quadraticCurveTo(x + (wavelength * 3) / 4, cutY1 + 4, x + wavelength, cutY1);
      }
      offCtx.stroke();
      offCtx.restore();
    } else {
      offCtx.save();
      offCtx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      offCtx.lineWidth = 1.5;
      offCtx.setLineDash([6, 6]);
      offCtx.beginPath();
      offCtx.moveTo(0, cutY1);
      offCtx.lineTo(newW, cutY1);
      offCtx.stroke();
      offCtx.restore();
    }

    // Adjust existing annotations cleanly (remove items fully inside cut band, shift items below up by -cutH)
    const nextAnnotations = [];
    for (const ann of this.annotations) {
      const b = this.getAnnotationBounds(ann);
      if (b && b.top >= cutY1 && b.bottom <= cutY2) {
        continue;
      }
      const cloned = this.cloneAnnotation(ann);
      if (b && b.top >= cutY2 && typeof cloned.translate === 'function') {
        cloned.translate(0, -cutH);
      }
      nextAnnotations.push(cloned);
    }

    const cutImg = new Image();
    cutImg.onload = () => {
      this.bgImage = cutImg;
      this.coreImage = cutImg;
      this.coreBounds = { x: 0, y: 0, width: newW, height: newH };
      this.manualMargin = { top: 0, right: 0, bottom: 0, left: 0 };
      this.isPlainBackdrop = false;
      this.canvas.width = newW;
      this.canvas.height = newH;
      this.annotations = nextAnnotations;
      this.selectedAnnotation = null;

      const resBadge = document.getElementById('badge-resolution');
      if (resBadge) resBadge.textContent = `${newW} × ${newH} px`;

      this.saveState();
      this.fitToScreen();
      this.render();
      this.updateSelectionUI();
    };
    cutImg.src = offCanvas.toDataURL('image/png');
  }

  // Export full flattened image with background and annotations
  exportToDataURL(format = 'image/png', quality = 0.95) {
    // Before exporting, sync canvas tightly around core screenshot + protruding annotations
    this.syncCanvasToContentBounds(24, false);

    // Make sure no selection bounding boxes are visible in export
    const wasSelected = this.selectedAnnotation;
    this.deselectAll();
    this.render();

    const dataUrl = this.canvas.toDataURL(format, quality);

    // Restore selection
    if (wasSelected) {
      wasSelected.selected = true;
      this.selectedAnnotation = wasSelected;
      this.render();
    }
    return dataUrl;
  }

  // Export only the currently focused/selected image layer cleanly (Snagit-style single-object copy)
  exportSelectedImageLayerToDataURL(format = 'image/png', quality = 0.95) {
    const ann = this.selectedAnnotation;
    if (!ann || ann.type !== 'image_layer' || !ann.img) return null;
    if (ann.img instanceof HTMLImageElement && !ann.img.complete) return null;

    const w = Math.max(1, Math.round(ann.width || ann.img.naturalWidth || ann.img.width || 1));
    const h = Math.max(1, Math.round(ann.height || ann.img.naturalHeight || ann.img.height || 1));
    const offCanvas = document.createElement('canvas');
    offCanvas.width = w;
    offCanvas.height = h;
    const offCtx = offCanvas.getContext('2d');
    offCtx.drawImage(ann.img, 0, 0, w, h);
    return offCanvas.toDataURL(format, quality);
  }

  // Merge another image onto the current canvas (Vertical or Horizontal)
  mergeImage(newImageSource, direction = 'bottom', gap = 0, bgColor = '#FFFFFF') {
    return new Promise((resolve, reject) => {
      const newImg = new Image();
      newImg.onload = () => {
        if (!this.bgImage) {
          this.loadImage(newImg);
          resolve(newImg.src);
          return;
        }

        // Export current canvas (with annotations flattened)
        const currentDataUrl = this.exportToDataURL('image/png');
        const currentImg = new Image();
        currentImg.onload = () => {
          const currentW = currentImg.naturalWidth;
          const currentH = currentImg.naturalHeight;
          const newW = newImg.naturalWidth;
          const newH = newImg.naturalHeight;

          let finalW, finalH;
          let img1X = 0, img1Y = 0, img1W = currentW, img1H = currentH;
          let img2X = 0, img2Y = 0, img2W = newW, img2H = newH;

          if (direction === 'bottom') {
            // Equalize width to match
            finalW = Math.max(currentW, newW);
            const scale1 = finalW / currentW;
            const scale2 = finalW / newW;
            img1W = finalW;
            img1H = Math.round(currentH * scale1);
            img2W = finalW;
            img2H = Math.round(newH * scale2);

            img1X = 0;
            img1Y = 0;
            img2X = 0;
            img2Y = img1H + gap;
            finalH = img1H + gap + img2H;
          } else {
            // Right (Horizontal) - Equalize height to match
            finalH = Math.max(currentH, newH);
            const scale1 = finalH / currentH;
            const scale2 = finalH / newH;
            img1H = finalH;
            img1W = Math.round(currentW * scale1);
            img2H = finalH;
            img2W = Math.round(newW * scale2);

            img1X = 0;
            img1Y = 0;
            img2X = img1W + gap;
            img2Y = 0;
            finalW = img1W + gap + img2W;
          }

          const offCanvas = document.createElement('canvas');
          offCanvas.width = finalW;
          offCanvas.height = finalH;
          const offCtx = offCanvas.getContext('2d');

          if (bgColor) {
            offCtx.fillStyle = bgColor;
            offCtx.fillRect(0, 0, finalW, finalH);
          }

          offCtx.drawImage(currentImg, img1X, img1Y, img1W, img1H);
          offCtx.drawImage(newImg, img2X, img2Y, img2W, img2H);

          const combinedDataUrl = offCanvas.toDataURL('image/png');
          this.loadImage(combinedDataUrl);
          resolve(combinedDataUrl);
        };
        currentImg.onerror = reject;
        currentImg.src = currentDataUrl;
      };
      newImg.onerror = reject;
      if (typeof newImageSource === 'string') {
        newImg.src = newImageSource;
      } else if (newImageSource instanceof HTMLImageElement) {
        newImg.src = newImageSource.src;
      }
    });
  }

  // Promote the base screenshot to an independent movable/resizable ImageAnnotation layer
  promoteBgImageToLayer() {
    if (!this.bgImage || this.isPlainBackdrop) return null;
    const existing = this.annotations.find(a => a.type === 'image_layer' && a.isBaseLayer);
    if (existing) return existing;

    const w = this.bgImage.naturalWidth || this.bgImage.width || this.canvas.width;
    const h = this.bgImage.naturalHeight || this.bgImage.height || this.canvas.height;

    // Create a clean background matching current canvasBgColor (preserves transparency!)
    const bgCanvas = document.createElement('canvas');
    bgCanvas.width = this.canvas.width;
    bgCanvas.height = this.canvas.height;
    const bgCtx = bgCanvas.getContext('2d');
    this.fillCanvasBackground(bgCtx, this.canvasBgColor || 'transparent', bgCanvas.width, bgCanvas.height);

    const oldBg = this.bgImage;
    this.bgImage = bgCanvas;
    this.isPlainBackdrop = true;
    this.coreImage = null;
    this.coreBounds = null;

    // Create the layer for the base image
    const baseLayer = new ImageAnnotation(0, 0, w, h, oldBg, { isBaseLayer: true, shadow: true });
    this.annotations.unshift(baseLayer);
    return baseLayer;
  }

  // Add another image as a movable, resizable layer on top of canvas
  addImageLayer(imageSource, x, y, width, height) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        if (!this.bgImage) {
          this.loadImage(img);
          resolve(null);
          return;
        }

        const wasFreshBlankCanvas = this.isPlainBackdrop && this.annotations.length === 0;

        // When adding an image layer onto a real screenshot, promote base screenshot so ALL images are movable
        // (For New Blank Image canvases, isPlainBackdrop is already true so no phantom empty base layer is created!)
        this.promoteBgImageToLayer();

        // Keep 1:1 original natural resolution so layered images match perfectly in size!
        const w = width || img.naturalWidth;
        const h = height || img.naturalHeight;

        const existingLayersCount = this.annotations.filter(a => a.type === 'image_layer').length;
        const offsetCascade = (x === undefined && y === undefined && existingLayersCount > 0)
          ? Math.min(120, existingLayersCount * 24)
          : 0;
        const posX = x !== undefined ? x : Math.max(24, Math.round((this.canvas.width - w) / 2) + offsetCascade);
        const posY = y !== undefined ? y : Math.max(24, Math.round((this.canvas.height - h) / 2) + offsetCascade);

        const layer = new ImageAnnotation(posX, posY, w, h, img, { shadow: true });
        this.deselectAll();
        layer.selected = true;
        this.selectedAnnotation = layer;
        this.annotations.push(layer);

        // Auto-fit canvas around pasted layer (expands if larger, never balloons infinitely!)
        this.syncCanvasToContentBounds(36, false, true);
        if (wasFreshBlankCanvas && !this.userAdjustedZoom) {
          this.fitToScreen();
        }

        // Switch tool to select so user can immediately move / resize it
        this.activeTool = 'select';
        const selBtn = document.querySelector('.tool-btn[data-tool="select"]');
        if (selBtn) {
          document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
          selBtn.classList.add('active');
        }
        const toolSelect = document.getElementById('select-active-tool');
        if (toolSelect) toolSelect.value = 'select';

        this.saveState();
        this.render();
        this.updateSelectionUI();
        resolve(layer);
      };
      img.onerror = () => resolve(null);
      if (typeof imageSource === 'string') {
        img.src = imageSource;
      } else if (imageSource instanceof HTMLImageElement || imageSource instanceof HTMLCanvasElement) {
        img.src = imageSource.src || imageSource.toDataURL();
      }
    });
  }

  // Add another image stitched at bottom or right with a clean gap, keeping all images independent layers
  addStitchedLayer(imageSource, direction = 'bottom', gap = 24) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        if (!this.bgImage) {
          this.loadImage(img);
          resolve(null);
          return;
        }

        // 1. Promote base image so ALL images (old and new) can be selected, moved, and resized
        this.promoteBgImageToLayer();

        // 2. Find bounding box of all existing image layers
        const imageLayers = this.annotations.filter(a => a.type === 'image_layer');
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (const l of imageLayers) {
          minX = Math.min(minX, l.x);
          minY = Math.min(minY, l.y);
          maxX = Math.max(maxX, l.x + l.width);
          maxY = Math.max(maxY, l.y + l.height);
        }
        if (minX === Infinity) { minX = 0; minY = 0; maxX = 0; maxY = 0; }

        let newX = 0;
        let newY = 0;
        let w = img.naturalWidth;
        let h = img.naturalHeight;

        if (direction === 'bottom') {
          // Place below existing layers with gap
          newX = minX;
          newY = maxY + gap;
          if (imageLayers.length > 0) {
            const lastLayer = imageLayers[imageLayers.length - 1];
            const targetW = lastLayer.width;
            if (targetW > 0) {
              const scale = targetW / w;
              w = targetW;
              h = Math.round(h * scale);
            }
          }
        } else {
          // Place to the right of existing layers with gap
          newX = maxX + gap;
          newY = minY;
          if (imageLayers.length > 0) {
            const lastLayer = imageLayers[imageLayers.length - 1];
            const targetH = lastLayer.height;
            if (targetH > 0) {
              const scale = targetH / h;
              h = targetH;
              w = Math.round(w * scale);
            }
          }
        }

        const newLayer = new ImageAnnotation(newX, newY, w, h, img, { shadow: true });
        this.deselectAll();
        newLayer.selected = true;
        this.selectedAnnotation = newLayer;
        this.annotations.push(newLayer);

        // Switch to select tool so user can freely reposition any image
        this.activeTool = 'select';
        const selBtn = document.querySelector('.tool-btn[data-tool="select"]');
        if (selBtn) {
          document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
          selBtn.classList.add('active');
        }

        // Auto-expand canvas with comfortable margin (60px)
        this.autoExpandCanvasIfNeeded(60);
        this.saveState();
        this.render();
        this.updateSelectionUI();
        resolve(newLayer);
      };
      img.onerror = () => resolve(null);

      if (typeof imageSource === 'string') {
        img.src = imageSource;
      } else if (imageSource instanceof HTMLImageElement || imageSource instanceof HTMLCanvasElement) {
        img.src = imageSource.src || imageSource.toDataURL();
      }
    });
  }

  // Calculate bounding box for any annotation item (including Callout tails & Arrow endpoints!)
  getAnnotationBounds(ann) {
    if (!ann) return null;
    if (typeof ann.getBounds === 'function') return ann.getBounds();

    if (ann.type === 'callout' && ann.x !== undefined && ann.width !== undefined) {
      let left = Math.min(ann.x, ann.x + ann.width);
      let top = Math.min(ann.y, ann.y + ann.height);
      let right = Math.max(ann.x, ann.x + ann.width);
      let bottom = Math.max(ann.y, ann.y + ann.height);
      if (typeof ann.tailX === 'number' && typeof ann.tailY === 'number') {
        left = Math.min(left, ann.tailX);
        top = Math.min(top, ann.tailY);
        right = Math.max(right, ann.tailX);
        bottom = Math.max(bottom, ann.tailY);
      }
      return { left, top, right, bottom, width: right - left, height: bottom - top };
    }
    if (ann.startX !== undefined && ann.endX !== undefined) {
      const pad = Math.max(8, (ann.strokeWidth || 4) * 2);
      const left = Math.min(ann.startX, ann.endX) - pad;
      const top = Math.min(ann.startY, ann.endY) - pad;
      const right = Math.max(ann.startX, ann.endX) + pad;
      const bottom = Math.max(ann.startY, ann.endY) + pad;
      return { left, top, right, bottom, width: right - left, height: bottom - top };
    }
    if (ann.x !== undefined && ann.width !== undefined) {
      const left = Math.min(ann.x, ann.x + ann.width);
      const top = Math.min(ann.y, ann.y + ann.height);
      const right = Math.max(ann.x, ann.x + ann.width);
      const bottom = Math.max(ann.y, ann.y + ann.height);
      return { left, top, right, bottom, width: right - left, height: bottom - top };
    }
    if (ann.x1 !== undefined && ann.x2 !== undefined) {
      const left = Math.min(ann.x1, ann.x2);
      const top = Math.min(ann.y1, ann.y2);
      const right = Math.max(ann.x1, ann.x2);
      const bottom = Math.max(ann.y1, ann.y2);
      return { left, top, right, bottom, width: right - left, height: bottom - top };
    }
    if (ann.cx !== undefined && ann.rx !== undefined) {
      const left = ann.cx - ann.rx;
      const top = ann.cy - ann.ry;
      const right = ann.cx + ann.rx;
      const bottom = ann.cy + ann.ry;
      return { left, top, right, bottom, width: right - left, height: bottom - top };
    }
    if (ann.points && Array.isArray(ann.points) && ann.points.length > 0) {
      let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
      for (const p of ann.points) {
        if (p.x < left) left = p.x;
        if (p.x > right) right = p.x;
        if (p.y < top) top = p.y;
        if (p.y > bottom) bottom = p.y;
      }
      return { left, top, right, bottom, width: right - left, height: bottom - top };
    }
    if (ann.x !== undefined && ann.radius !== undefined) {
      const r = ann.radius || 18;
      return { left: ann.x - r, top: ann.y - r, right: ann.x + r, bottom: ann.y + r, width: r * 2, height: r * 2 };
    }
    if (ann.x !== undefined && ann.y !== undefined) {
      return { left: ann.x, top: ann.y - 20, right: ann.x + 120, bottom: ann.y + 20, width: 120, height: 40 };
    }
    return null;
  }

  /**
   * Smart Bi-Directional Canvas Bounds Sync (Issue #8):
   * - Expands cleanly when layers/annotations extend outside the frame.
   * - Automatically re-packs & shrinks excess empty space when moved back or deleted (never balloons infinitely!).
   * - Keeps the user's exact Zoom % AND visual screen position locked (zero jumping / zero zoom-reset!).
   */
  syncCanvasToContentBounds(padding = 24, refitZoom = false, allowShrink = true) {
    if (!this.bgImage) return false;
    if (this.isPlainBackdrop || !this.coreImage || !this.coreBounds) {
      return this.syncPlainBackdropToContent(padding, refitZoom, allowShrink);
    }

    const oldW = this.canvas.width;
    const oldH = this.canvas.height;
    const mm = this.manualMargin || { top: 0, right: 0, bottom: 0, left: 0 };
    const baseLeft = allowShrink ? (this.coreBounds.x - mm.left) : Math.min(0, this.coreBounds.x - mm.left);
    const baseTop = allowShrink ? (this.coreBounds.y - mm.top) : Math.min(0, this.coreBounds.y - mm.top);
    const baseRight = allowShrink ? (this.coreBounds.x + this.coreBounds.width + mm.right) : Math.max(oldW, this.coreBounds.x + this.coreBounds.width + mm.right);
    const baseBottom = allowShrink ? (this.coreBounds.y + this.coreBounds.height + mm.bottom) : Math.max(oldH, this.coreBounds.y + this.coreBounds.height + mm.bottom);

    let targetLeft = baseLeft;
    let targetTop = baseTop;
    let targetRight = baseRight;
    let targetBottom = baseBottom;

    for (const ann of this.annotations) {
      const b = this.getAnnotationBounds(ann);
      if (!b) continue;
      if (b.left < baseLeft) targetLeft = Math.min(targetLeft, b.left - padding);
      if (b.top < baseTop) targetTop = Math.min(targetTop, b.top - padding);
      if (b.right > baseRight) targetRight = Math.max(targetRight, b.right + padding);
      if (b.bottom > baseBottom) targetBottom = Math.max(targetBottom, b.bottom + padding);
    }

    targetLeft = Math.floor(targetLeft);
    targetTop = Math.floor(targetTop);
    targetRight = Math.ceil(targetRight);
    targetBottom = Math.ceil(targetBottom);

    const newW = Math.max(50, targetRight - targetLeft);
    const newH = Math.max(50, targetBottom - targetTop);
    const shiftX = -targetLeft;
    const shiftY = -targetTop;

    if (
      Math.abs(newW - oldW) <= 1 &&
      Math.abs(newH - oldH) <= 1 &&
      Math.abs(shiftX) <= 1 &&
      Math.abs(shiftY) <= 1
    ) {
      return false;
    }

    if (shiftX !== 0 || shiftY !== 0) {
      if (this.coreBounds) {
        this.coreBounds.x += shiftX;
        this.coreBounds.y += shiftY;
      }
      for (const ann of this.annotations) {
        if (typeof ann.translate === 'function') {
          ann.translate(shiftX, shiftY);
        }
      }
    }

    // If canvas matches coreImage 1:1 with zero margin, restore pure coreImage directly!
    if (
      this.coreBounds.x === 0 &&
      this.coreBounds.y === 0 &&
      newW === this.coreBounds.width &&
      newH === this.coreBounds.height
    ) {
      this.bgImage = this.coreImage;
    } else {
      const offCanvas = document.createElement('canvas');
      offCanvas.width = newW;
      offCanvas.height = newH;
      const offCtx = offCanvas.getContext('2d');
      this.fillCanvasBackground(offCtx, this.canvasBgColor || 'transparent', newW, newH);
      offCtx.drawImage(
        this.coreImage,
        this.coreBounds.x,
        this.coreBounds.y,
        this.coreBounds.width,
        this.coreBounds.height
      );
      this.bgImage = offCanvas;
    }

    this.canvas.width = newW;
    this.canvas.height = newH;

    const resBadge = document.getElementById('badge-resolution');
    if (resBadge) resBadge.textContent = `${newW} × ${newH} px`;

    if (refitZoom) {
      this.fitToScreen();
    } else {
      // Compensate pan so existing content stays anchored to the exact same screen pixels (zero jump!)
      this.panX -= Math.round((shiftX - (newW - oldW) / 2) * this.zoom);
      this.panY -= Math.round((shiftY - (newH - oldH) / 2) * this.zoom);
      this.applyTransform();
    }
    this.render();
    return true;
  }

  // Bi-directional bounds sync for Blank Canvas / Multi-Layer mode (prevents infinite expansion when dragging!)
  syncPlainBackdropToContent(padding = 24, refitZoom = false, allowShrink = true) {
    if (!this.bgImage) return false;
    if (this.annotations.length === 0) return false;

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const ann of this.annotations) {
      const b = this.getAnnotationBounds(ann);
      if (!b) continue;
      minX = Math.min(minX, b.left);
      minY = Math.min(minY, b.top);
      maxX = Math.max(maxX, b.right);
      maxY = Math.max(maxY, b.bottom);
    }
    if (!isFinite(minX)) return false;

    const oldW = this.canvas.width;
    const oldH = this.canvas.height;
    const minW = allowShrink ? (this.minCanvasWidth || 0) : oldW;
    const minH = allowShrink ? (this.minCanvasHeight || 0) : oldH;

    const cLeft = Math.floor(minX - padding);
    const cTop = Math.floor(minY - padding);
    const cRight = Math.ceil(maxX + padding);
    const cBottom = Math.ceil(maxY + padding);
    const cW = Math.max(50, cRight - cLeft);
    const cH = Math.max(50, cBottom - cTop);

    // If all content already sits comfortably inside the current frame and there is no excess bloat, keep it as-is!
    const fitsInside = (minX >= 0 && minY >= 0 && maxX <= oldW && maxY <= oldH);
    const desiredW = Math.max(200, minW, cW);
    const desiredH = Math.max(200, minH, cH);
    if (fitsInside && Math.abs(oldW - desiredW) <= 4 && Math.abs(oldH - desiredH) <= 4) {
      return false;
    }

    // Compute clean target frame & shift (shrinks excess dead space while keeping visual screen position stable!)
    let shiftX, shiftY;
    if (desiredW > cW && minX >= 0 && maxX <= desiredW) {
      shiftX = 0;
    } else {
      shiftX = -cLeft + Math.floor((desiredW - cW) / 2);
    }
    if (desiredH > cH && minY >= 0 && maxY <= desiredH) {
      shiftY = 0;
    } else {
      shiftY = -cTop + Math.floor((desiredH - cH) / 2);
    }

    if (
      Math.abs(desiredW - oldW) <= 1 &&
      Math.abs(desiredH - oldH) <= 1 &&
      Math.abs(shiftX) <= 1 &&
      Math.abs(shiftY) <= 1
    ) {
      return false;
    }

    const offCanvas = document.createElement('canvas');
    offCanvas.width = desiredW;
    offCanvas.height = desiredH;
    const offCtx = offCanvas.getContext('2d');
    this.fillCanvasBackground(offCtx, this.canvasBgColor || 'transparent', desiredW, desiredH);

    this.bgImage = offCanvas;
    this.canvas.width = desiredW;
    this.canvas.height = desiredH;

    if (shiftX !== 0 || shiftY !== 0) {
      for (const ann of this.annotations) {
        if (typeof ann.translate === 'function') {
          ann.translate(shiftX, shiftY);
        }
      }
    }

    const resBadge = document.getElementById('badge-resolution');
    if (resBadge) resBadge.textContent = `${desiredW} × ${desiredH} px`;

    if (refitZoom) {
      this.fitToScreen();
    } else {
      this.panX -= Math.round((shiftX - (desiredW - oldW) / 2) * this.zoom);
      this.panY -= Math.round((shiftY - (desiredH - oldH) / 2) * this.zoom);
      this.applyTransform();
    }
    this.render();
    return true;
  }

  // Detect & strip baked-in pure #FFFFFF borders from coreImage (fixes previously saved padded captures too!)
  trimBakedWhiteBordersFromCore() {
    if (this.canvasBgColor === 'transparent') return false;
    const src = this.coreImage || this.bgImage;
    if (!src) return false;
    const sw = src.naturalWidth || src.width;
    const sh = src.naturalHeight || src.height;
    if (!sw || !sh || sw < 40 || sh < 40) return false;

    const tmp = document.createElement('canvas');
    tmp.width = sw;
    tmp.height = sh;
    const tCtx = tmp.getContext('2d', { willReadFrequently: true });
    tCtx.drawImage(src, 0, 0, sw, sh);
    const data = tCtx.getImageData(0, 0, sw, sh).data;

    const isWhitePixel = (x, y) => {
      const i = (y * sw + x) * 4;
      return data[i + 3] < 10 || (data[i] >= 251 && data[i + 1] >= 251 && data[i + 2] >= 251);
    };

    let top = 0;
    while (top < sh - 20) {
      let allWhite = true;
      for (let x = 0; x < sw; x += 2) {
        if (!isWhitePixel(x, top)) { allWhite = false; break; }
      }
      if (!allWhite) break;
      top++;
    }

    let bottom = sh - 1;
    while (bottom > top + 20) {
      let allWhite = true;
      for (let x = 0; x < sw; x += 2) {
        if (!isWhitePixel(x, bottom)) { allWhite = false; break; }
      }
      if (!allWhite) break;
      bottom--;
    }

    let left = 0;
    while (left < sw - 20) {
      let allWhite = true;
      for (let y = top; y <= bottom; y += 2) {
        if (!isWhitePixel(left, y)) { allWhite = false; break; }
      }
      if (!allWhite) break;
      left++;
    }

    let right = sw - 1;
    while (right > left + 20) {
      let allWhite = true;
      for (let y = top; y <= bottom; y += 2) {
        if (!isWhitePixel(right, y)) { allWhite = false; break; }
      }
      if (!allWhite) break;
      right--;
    }

    const trimW = right - left + 1;
    const trimH = bottom - top + 1;
    if (left <= 2 && top <= 2 && right >= sw - 3 && bottom >= sh - 3) {
      return false;
    }

    const trimmedCanvas = document.createElement('canvas');
    trimmedCanvas.width = trimW;
    trimmedCanvas.height = trimH;
    trimmedCanvas.getContext('2d').drawImage(src, left, top, trimW, trimH, 0, 0, trimW, trimH);

    const prevCoreX = this.coreBounds ? this.coreBounds.x : 0;
    const prevCoreY = this.coreBounds ? this.coreBounds.y : 0;
    this.coreImage = trimmedCanvas;
    this.coreBounds = {
      x: prevCoreX + left,
      y: prevCoreY + top,
      width: trimW,
      height: trimH
    };
    return true;
  }

  // Expand canvas boundaries to give more room for placing & moving images (preserves user zoom!)
  expandCanvas(newW, newH, shiftX = 0, shiftY = 0, bgColor = null, refitZoom = false) {
    if (!this.bgImage) return;
    newW = Math.max(100, Math.round(newW));
    newH = Math.max(100, Math.round(newH));
    shiftX = Math.round(shiftX || 0);
    shiftY = Math.round(shiftY || 0);

    const offCanvas = document.createElement('canvas');
    offCanvas.width = newW;
    offCanvas.height = newH;
    const offCtx = offCanvas.getContext('2d');

    // Fill new background (preserve transparency, solid colors, and gradients!)
    const fillBg = (bgColor !== null && bgColor !== undefined) ? bgColor : (this.canvasBgColor || '#FFFFFF');
    this.fillCanvasBackground(offCtx, fillBg, newW, newH);

    // Draw existing base image shifted
    offCtx.drawImage(this.bgImage, shiftX, shiftY);

    this.bgImage = offCanvas;
    this.canvas.width = newW;
    this.canvas.height = newH;

    // Shift all existing annotations if shiftX or shiftY != 0
    if (shiftX !== 0 || shiftY !== 0) {
      if (this.coreBounds) {
        this.coreBounds.x += shiftX;
        this.coreBounds.y += shiftY;
      }
      for (const ann of this.annotations) {
        if (typeof ann.translate === 'function') {
          ann.translate(shiftX, shiftY);
        }
      }
    }

    const resBadge = document.getElementById('badge-resolution');
    if (resBadge) resBadge.textContent = `${newW} × ${newH} px`;
    if (refitZoom && !this.userAdjustedZoom) {
      this.fitToScreen();
    } else {
      this.applyTransform();
    }
    this.render();
  }

  // Fast synchronous live expansion while user is actively dragging near or past canvas edges
  expandCanvasLive(newW, newH, shiftX = 0, shiftY = 0, bgColor = null) {
    if (!this.bgImage) return;
    newW = Math.max(100, Math.round(newW));
    newH = Math.max(100, Math.round(newH));
    shiftX = Math.round(shiftX || 0);
    shiftY = Math.round(shiftY || 0);

    const offCanvas = document.createElement('canvas');
    offCanvas.width = newW;
    offCanvas.height = newH;
    const offCtx = offCanvas.getContext('2d');

    const fillBg = (bgColor !== null && bgColor !== undefined) ? bgColor : (this.canvasBgColor || '#FFFFFF');
    this.fillCanvasBackground(offCtx, fillBg, newW, newH);
    offCtx.drawImage(this.bgImage, shiftX, shiftY);

    this.bgImage = offCanvas;
    this.canvas.width = newW;
    this.canvas.height = newH;

    if (shiftX !== 0 || shiftY !== 0) {
      if (this.coreBounds) {
        this.coreBounds.x += shiftX;
        this.coreBounds.y += shiftY;
      }
      for (const ann of this.annotations) {
        if (typeof ann.translate === 'function') {
          ann.translate(shiftX, shiftY);
        }
      }
    }

    const resBadge = document.getElementById('badge-resolution');
    if (resBadge) resBadge.textContent = `${newW} × ${newH} px`;

    // Keep zoom constant during live drag to prevent mouse jump
    this.applyTransform();
    this.render();
  }

  // Automatically expand canvas if any annotation or image layer extends beyond borders
  autoExpandCanvasIfNeeded(padding = 50) {
    if (!this.bgImage) return false;

    let minX = 0;
    let minY = 0;
    let maxX = this.canvas.width;
    let maxY = this.canvas.height;

    let hasAny = false;
    for (const ann of this.annotations) {
      const b = this.getAnnotationBounds(ann);
      if (!b) continue;
      hasAny = true;
      minX = Math.min(minX, b.left);
      minY = Math.min(minY, b.top);
      maxX = Math.max(maxX, b.right);
      maxY = Math.max(maxY, b.bottom);
    }

    if (!hasAny) return false;

    const overflowLeft = minX < 0;
    const overflowTop = minY < 0;
    const overflowRight = maxX > this.canvas.width;
    const overflowBottom = maxY > this.canvas.height;

    if (!overflowLeft && !overflowTop && !overflowRight && !overflowBottom) {
      return false;
    }

    const shiftX = overflowLeft ? Math.ceil(-minX) + padding : 0;
    const shiftY = overflowTop ? Math.ceil(-minY) + padding : 0;

    const newW = overflowRight ? Math.ceil(maxX + shiftX) + padding : (this.canvas.width + shiftX);
    const newH = overflowBottom ? Math.ceil(maxY + shiftY) + padding : (this.canvas.height + shiftY);

    this.expandCanvas(newW, newH, shiftX, shiftY);
    return true;
  }

  // Fit canvas frame tightly around screenshot & annotations (also strips excess white borders!)
  fitCanvasToContent(padding = 24) {
    if (!this.bgImage) return false;

    if (!this.isPlainBackdrop && this.coreImage && this.coreBounds) {
      this.manualMargin = { top: 0, right: 0, bottom: 0, left: 0 };
      this.trimBakedWhiteBordersFromCore();
      this.syncCanvasToContentBounds(padding, true, true);
      this.saveState();
      return true;
    }

    // Plain backdrop fallback (Blank Canvas / Combiner multi-layer mode)
    this.minCanvasWidth = 0;
    this.minCanvasHeight = 0;
    const changed = this.syncPlainBackdropToContent(padding, true, true);
    if (!changed) this.fitToScreen();
    this.saveState();
    return true;
  }

  // Equalize sizes of image layers to match the base image or 100% natural scale
  equalizeLayers(matchType = 'width') {
    const imageLayers = this.annotations.filter(a => a.type === 'image_layer');
    if (imageLayers.length === 0) return false;

    const targetW = this.bgImage ? (this.bgImage.naturalWidth || this.bgImage.width || this.canvas.width) : 800;
    const targetH = this.bgImage ? (this.bgImage.naturalHeight || this.bgImage.height || this.canvas.height) : 600;

    // If an image layer is currently selected, equalize only that one; otherwise equalize all
    const targets = (this.selectedAnnotation && this.selectedAnnotation.type === 'image_layer')
      ? [this.selectedAnnotation]
      : imageLayers;

    for (const layer of targets) {
      if (matchType === 'width' && layer.aspectRatio) {
        layer.width = targetW;
        layer.height = Math.round(targetW / layer.aspectRatio);
      } else if (matchType === 'height' && layer.aspectRatio) {
        layer.height = targetH;
        layer.width = Math.round(targetH * layer.aspectRatio);
      } else if (matchType === 'original') {
        if (layer.img && layer.img.naturalWidth) {
          layer.width = layer.img.naturalWidth;
          layer.height = layer.img.naturalHeight;
        }
      }
    }

    this.autoExpandCanvasIfNeeded(50);
    this.saveState();
    this.render();
    return true;
  }

  // Add margin around existing canvas
  addCanvasMargin(margin = 80) {
    if (!this.bgImage) return;
    if (!this.isPlainBackdrop && this.coreImage && this.coreBounds) {
      this.manualMargin = {
        top: (this.manualMargin?.top || 0) + margin,
        right: (this.manualMargin?.right || 0) + margin,
        bottom: (this.manualMargin?.bottom || 0) + margin,
        left: (this.manualMargin?.left || 0) + margin
      };
      this.syncCanvasToContentBounds(24, false, false);
      this.saveState();
      return;
    }
    const newW = this.canvas.width + (margin * 2);
    const newH = this.canvas.height + (margin * 2);
    this.minCanvasWidth = Math.max(this.minCanvasWidth || 0, newW);
    this.minCanvasHeight = Math.max(this.minCanvasHeight || 0, newH);
    this.expandCanvas(newW, newH, margin, margin, this.canvasBgColor || '#FFFFFF', false);
    this.saveState();
  }

  // Shared helper: Paint canvas background (supports 'transparent', any solid color, or 'grad:#c1,#c2' gradient!)
  fillCanvasBackground(ctx, bg, w, h) {
    if (!ctx || !bg || bg === 'transparent') return;
    if (typeof bg === 'string' && bg.startsWith('grad:')) {
      const parts = bg.slice(5).split(',').map(s => s.trim()).filter(Boolean);
      if (parts.length >= 2) {
        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, parts[0]);
        grad.addColorStop(1, parts[1]);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        return;
      }
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
  }

  // Change Canvas Background Color (supports 'transparent', vibrant solids, gradients, or custom hex, with Undo/Redo!)
  setCanvasBackground(bgColor = 'transparent', commitHistory = true) {
    if (!this.bgImage) return false;
    const nextBg = bgColor || 'transparent';
    this.canvasBgColor = nextBg;

    const w = this.canvas.width;
    const h = this.canvas.height;
    const offCanvas = document.createElement('canvas');
    offCanvas.width = w;
    offCanvas.height = h;
    const offCtx = offCanvas.getContext('2d');

    this.fillCanvasBackground(offCtx, nextBg, w, h);

    if (!this.isPlainBackdrop && this.coreImage && this.coreBounds) {
      offCtx.drawImage(
        this.coreImage,
        this.coreBounds.x,
        this.coreBounds.y,
        this.coreBounds.width,
        this.coreBounds.height
      );
    }

    this.bgImage = offCanvas;
    if (commitHistory) {
      this.saveState();
    }
    this.render();
    return true;
  }

  // Copy & Paste / Duplicate selected annotation frame (Text, Callout, Shapes, Arrows, etc.)
  copyAnnotation(ann = this.selectedAnnotation) {
    if (!ann || ann.type === 'image_layer') return false;
    const copy = this.cloneAnnotation(ann);
    copy.selected = false;
    copy.isEditing = false;
    this.copiedAnnotation = copy;
    this._copiedPasteCount = 0;
    this._preferInternalPaste = true;
    return true;
  }

  pasteAnnotation(sourceAnn = this.copiedAnnotation, isDirectDuplicate = false) {
    if (!this.bgImage || !sourceAnn || sourceAnn.type === 'image_layer') return null;
    const pasted = this.cloneAnnotation(sourceAnn);
    pasted.isEditing = false;

    let stepMultiplier = 1;
    if (!isDirectDuplicate && sourceAnn === this.copiedAnnotation) {
      this._copiedPasteCount = (this._copiedPasteCount || 0) + 1;
      stepMultiplier = this._copiedPasteCount;
    }
    const offset = 24 * stepMultiplier;
    if (typeof pasted.translate === 'function') {
      pasted.translate(offset, offset);
    }

    if (pasted.type === 'step') {
      pasted.stepNumber = this.stepNumber++;
      this.updateStepUI();
    }

    this.deselectAll();
    pasted.selected = true;
    this.selectedAnnotation = pasted;
    this.annotations.push(pasted);

    this.syncCanvasToContentBounds(24);
    this.saveState();
    this.render();
    this.updateSelectionUI();
    return pasted;
  }

  // UI status callbacks
  updateStepUI() {
    const preview = document.getElementById('preview-step-num');
    if (preview) preview.textContent = this.stepNumber;
  }

  updateSelectionUI() {
    const delBtn = document.getElementById('btn-delete-selected');
    if (delBtn) {
      delBtn.disabled = !this.selectedAnnotation;
    }
    if (this.onSelectionChanged) {
      this.onSelectionChanged(this.selectedAnnotation);
    }
  }

  updateUndoRedoUI() {
    const undoBtn = document.getElementById('btn-undo');
    const redoBtn = document.getElementById('btn-redo');
    if (undoBtn) undoBtn.disabled = this.history.length <= 1;
    if (redoBtn) redoBtn.disabled = this.redoStack.length === 0;
  }
}
