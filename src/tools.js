/**
 * ==========================================================
 * SNAPJOR - ANNOTATION MODELS & VECTOR RENDERING
 * ==========================================================
 */

class AnnotationItem {
  constructor(type, options = {}) {
    this.id = 'ann_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
    this.type = type;
    this.color = options.color || '#FF334B';
    this.strokeWidth = options.strokeWidth || 4;
    this.isFilled = !!options.isFilled;
    this.selected = false;
  }

  // Check if click/hover hits this annotation
  hitTest(x, y) {
    return false;
  }

  // Draw on Canvas
  draw(ctx, bgImage) {}

  // Move annotation by delta
  translate(dx, dy) {}
}

// Helper: Pick crisp dark or white text color automatically based on badge background luminance
function getContrastTextColor(color) {
  if (!color || typeof color !== 'string') return '#FFFFFF';
  let r = 0, g = 0, b = 0;
  const hex = color.trim();
  if (hex.startsWith('#')) {
    const clean = hex.slice(1);
    if (clean.length === 3) {
      r = parseInt(clean[0] + clean[0], 16);
      g = parseInt(clean[1] + clean[1], 16);
      b = parseInt(clean[2] + clean[2], 16);
    } else if (clean.length >= 6) {
      r = parseInt(clean.slice(0, 2), 16);
      g = parseInt(clean.slice(2, 4), 16);
      b = parseInt(clean.slice(4, 6), 16);
    }
  } else {
    const m = hex.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
    if (m) {
      r = parseInt(m[1], 10);
      g = parseInt(m[2], 10);
      b = parseInt(m[3], 10);
    }
  }
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.60 ? '#0F172A' : '#FFFFFF';
}

// 1. STEP COUNTER BADGE (SnapJor Signature Tool — Issue #11: Tiny Sizes, Resizable & Seamless Teardrop Pointer)
class StepAnnotation extends AnnotationItem {
  constructor(x, y, number, options = {}) {
    super('step', options);
    this.x = x;
    this.y = y;
    this.number = number || 1;
    this.stepStyle = options.stepStyle || 'circle'; // 'circle' | 'pointer' | 'arrow-tag' | 'rounded'
    this.angle = (typeof options.angle === 'number') ? options.angle : 0; // Right-pointing default (drag 360°!)
    this.tipScale = (typeof options.tipScale === 'number') ? Math.max(1.32, Math.min(2.65, options.tipScale)) : 1.56;
    this.radius = (typeof options.radius === 'number')
      ? Math.max(8, options.radius)
      : Math.max(8, 7 + (this.strokeWidth * 1.4));
  }

  hasPointerTip() {
    return this.stepStyle === 'pointer' || this.stepStyle === 'arrow-tag';
  }

  getTipDist() {
    if (this.stepStyle === 'arrow-tag') {
      return this.radius * Math.max(1.75, (this.tipScale || 1.56) + 0.35);
    }
    return this.radius * (this.tipScale || 1.56);
  }

  getTipPoint() {
    const tipDist = this.getTipDist();
    return {
      x: this.x + Math.cos(this.angle) * tipDist,
      y: this.y + Math.sin(this.angle) * tipDist
    };
  }

  getResizeHandlePoint() {
    const pad = this.radius + 5;
    return { x: this.x + pad * 0.78, y: this.y + pad * 0.78 };
  }

  getBounds() {
    let left = this.x - this.radius - 4;
    let top = this.y - this.radius - 4;
    let right = this.x + this.radius + 4;
    let bottom = this.y + this.radius + 4;
    if (this.hasPointerTip()) {
      const tip = this.getTipPoint();
      left = Math.min(left, tip.x - 4);
      top = Math.min(top, tip.y - 4);
      right = Math.max(right, tip.x + 4);
      bottom = Math.max(bottom, tip.y + 4);
    }
    return { left, top, right, bottom, width: right - left, height: bottom - top };
  }

  getResizeHandle(x, y) {
    if (!this.selected) return null;
    if (this.hasPointerTip()) {
      const tip = this.getTipPoint();
      if (Math.hypot(x - tip.x, y - tip.y) <= 13) return 'tail';
    }
    const rh = this.getResizeHandlePoint();
    if (Math.hypot(x - rh.x, y - rh.y) <= 11) return 'br';
    return null;
  }

  resizeByHandle(handle, mouseX, mouseY) {
    if (handle === 'tail') {
      this.angle = Math.atan2(mouseY - this.y, mouseX - this.x);
      const dist = Math.hypot(mouseX - this.x, mouseY - this.y);
      const r = Math.max(8, this.radius);
      const baseScale = this.stepStyle === 'arrow-tag' ? (dist / r - 0.35) : (dist / r);
      this.tipScale = Math.max(1.32, Math.min(2.65, baseScale));
    } else if (handle === 'br') {
      const dist = Math.hypot(mouseX - this.x, mouseY - this.y);
      this.radius = Math.max(8, Math.min(90, Math.round(dist * 0.9)));
    }
  }

  hitTest(x, y) {
    if (this.getResizeHandle(x, y)) return true;
    const dist = Math.hypot(x - this.x, y - this.y);
    if (dist <= this.radius + 6) return true;
    if (this.hasPointerTip()) {
      const tip = this.getTipPoint();
      if (distToSegment({ x, y }, { x: this.x, y: this.y }, tip) <= Math.max(8, this.radius * 0.65)) {
        return true;
      }
    }
    return false;
  }

  translate(dx, dy) {
    this.x += dx;
    this.y += dy;
  }

  draw(ctx) {
    ctx.save();

    const r = Math.max(8, this.radius);
    const borderW = Math.max(1.5, Math.min(3, r * 0.14));

    ctx.shadowColor = 'rgba(15, 23, 42, 0.24)';
    ctx.shadowBlur = Math.max(3, r * 0.3);
    ctx.shadowOffsetY = 1.5;
    ctx.fillStyle = this.color;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = borderW;
    ctx.lineJoin = 'round';

    if (this.stepStyle === 'pointer') {
      // Seamless Teardrop Pin Pointer (true mathematical circle tangents + subtly softened tip, no harsh outline!)
      const tipDist = this.getTipDist();
      const tangent = Math.acos(Math.min(0.92, r / tipDist));
      const tx = Math.cos(tangent) * r;
      const ty = Math.sin(tangent) * r;
      const vx = tx - tipDist;
      const vy = ty;
      const sideLen = Math.hypot(vx, vy) || 1;
      const t = Math.min(0.22, Math.max(1.8, r * 0.14) / sideLen);

      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.angle);
      ctx.beginPath();
      ctx.moveTo(tipDist + vx * t, -vy * t);
      ctx.quadraticCurveTo(tipDist, 0, tipDist + vx * t, vy * t);
      ctx.lineTo(tx, ty);
      ctx.arc(0, 0, r, tangent, Math.PI * 2 - tangent, false);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (this.stepStyle === 'arrow-tag') {
      // Sideways / Angled Arrow Ribbon Tag (Snagit-like directional step pointer!)
      const tipDist = this.getTipDist();
      const backX = -r * 1.05;
      const halfH = r * 0.92;
      const neckX = r * 0.92;
      const cornerR = Math.min(6, r * 0.38);
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.angle);
      ctx.beginPath();
      ctx.moveTo(backX + cornerR, -halfH);
      ctx.lineTo(neckX, -halfH);
      ctx.lineTo(tipDist, 0);
      ctx.lineTo(neckX, halfH);
      ctx.lineTo(backX + cornerR, halfH);
      ctx.quadraticCurveTo(backX, halfH, backX, halfH - cornerR);
      ctx.lineTo(backX, -halfH + cornerR);
      ctx.quadraticCurveTo(backX, -halfH, backX + cornerR, -halfH);
      ctx.closePath();
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.stroke();
      ctx.restore();
    } else if (this.stepStyle === 'rounded') {
      // Crisp Rounded Square Badge
      const s = r * 1.88;
      const cr = Math.max(4, r * 0.42);
      const bx = this.x - s / 2;
      const by = this.y - s / 2;
      ctx.beginPath();
      ctx.moveTo(bx + cr, by);
      ctx.lineTo(bx + s - cr, by);
      ctx.quadraticCurveTo(bx + s, by, bx + s, by + cr);
      ctx.lineTo(bx + s, by + s - cr);
      ctx.quadraticCurveTo(bx + s, by + s, bx + s - cr, by + s);
      ctx.lineTo(bx + cr, by + s);
      ctx.quadraticCurveTo(bx, by + s, bx, by + s - cr);
      ctx.lineTo(bx, by + cr);
      ctx.quadraticCurveTo(bx, by, bx + cr, by);
      ctx.closePath();
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.stroke();
    } else {
      // Classic Circle Badge
      ctx.beginPath();
      ctx.arc(this.x, this.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.stroke();
    }

    // Number text (always upright & auto-contrast dark/white!)
    const numStr = this.number.toString();
    const fontScale = numStr.length >= 2 ? 0.88 : 1.06;
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = getContrastTextColor(this.color);
    ctx.font = `800 ${Math.max(9, Math.round(r * fontScale))}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(numStr, this.x, this.y + 0.5);

    // Selection highlight + interactive resize & pointer-direction handles
    if (this.selected) {
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = '#00E5FF';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(this.x, this.y, r + 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Resize handle (bottom-right)
      const rh = this.getResizeHandlePoint();
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#0066FF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rh.x, rh.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Direction/Length handle at arrow tip (cyan/dark dot — drag 360° & stretch!)
      if (this.hasPointerTip()) {
        const tip = this.getTipPoint();
        ctx.fillStyle = '#00E5FF';
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(tip.x, tip.y, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    ctx.restore();
  }
}

// 2. ARROW POINTER (Classic Arrow, Mouse Cursor, & Pointing Hand — Issue #16)
class ArrowAnnotation extends AnnotationItem {
  constructor(startX, startY, endX, endY, options = {}) {
    super('arrow', options);
    this.startX = startX;
    this.startY = startY;
    this.endX = endX;
    this.endY = endY;
    this.arrowStyle = options.arrowStyle || 'classic'; // 'classic' | 'cursor' | 'hand'
  }

  translate(dx, dy) {
    this.startX += dx;
    this.startY += dy;
    this.endX += dx;
    this.endY += dy;
  }

  getIconScale() {
    return Math.max(0.85, (this.strokeWidth + 8) / 12);
  }

  getBounds() {
    if (this.arrowStyle === 'cursor' || this.arrowStyle === 'hand') {
      const r = Math.ceil(42 * this.getIconScale() + (this.selected ? 24 : 4));
      const left = Math.min(this.startX, this.endX) - r;
      const top = Math.min(this.startY, this.endY) - r;
      const right = Math.max(this.startX, this.endX) + r;
      const bottom = Math.max(this.startY, this.endY) + r;
      return { left, top, right, bottom, width: right - left, height: bottom - top };
    }
    const pad = Math.max(12, (this.strokeWidth || 4) * 3.5);
    const left = Math.min(this.startX, this.endX) - pad;
    const top = Math.min(this.startY, this.endY) - pad;
    const right = Math.max(this.startX, this.endX) + pad;
    const bottom = Math.max(this.startY, this.endY) + pad;
    return { left, top, right, bottom, width: right - left, height: bottom - top };
  }

  getRotateHandlePos() {
    const s = this.getIconScale();
    const angle = Math.atan2(this.endY - this.startY, this.endX - this.startX);
    const tailDist = 42 * s + 16;
    return {
      x: this.endX - Math.cos(angle) * tailDist,
      y: this.endY - Math.sin(angle) * tailDist
    };
  }

  getResizeHandle(x, y) {
    if (!this.selected) return null;
    // Mouse Cursor & Pointing Hand: rotate-only handle (size is controlled by toolbar Size slider)
    if (this.arrowStyle === 'cursor' || this.arrowStyle === 'hand') {
      const rh = this.getRotateHandlePos();
      if (Math.hypot(x - rh.x, y - rh.y) <= 14) return 'rot';
      return null;
    }
    const tol = Math.max(12, this.strokeWidth * 0.7);
    if (Math.hypot(x - this.endX, y - this.endY) <= tol) return 'end';
    if (Math.hypot(x - this.startX, y - this.startY) <= tol) return 'start';
    return null;
  }

  resizeByHandle(handle, mouseX, mouseY) {
    if (handle === 'rot') {
      // Rotate 360° smoothly around the pointer/fingertip without changing icon size
      const dx = mouseX - this.endX;
      const dy = mouseY - this.endY;
      const d = Math.hypot(dx, dy);
      if (d > 4) {
        this.startX = this.endX + (dx / d) * 34;
        this.startY = this.endY + (dy / d) * 34;
      }
      return;
    }
    if (handle === 'start') {
      this.startX = mouseX;
      this.startY = mouseY;
    } else if (handle === 'end') {
      this.endX = mouseX;
      this.endY = mouseY;
    }
  }

  hitTest(x, y) {
    if (this.getResizeHandle(x, y)) return true;
    if (this.arrowStyle === 'cursor' || this.arrowStyle === 'hand') {
      const s = this.getIconScale();
      const angle = Math.atan2(this.endY - this.startY, this.endX - this.startX);
      const rot = angle + Math.PI / 2;
      const dx = x - this.endX;
      const dy = y - this.endY;
      const cos = Math.cos(-rot);
      const sin = Math.sin(-rot);
      const lx = (dx * cos - dy * sin) / s;
      const ly = (dx * sin + dy * cos) / s;
      if (this.arrowStyle === 'cursor') {
        if (lx >= -10 && lx <= 24 && ly >= -6 && ly <= 40) return true;
      } else {
        if (lx >= -18 && lx <= 24 && ly >= -6 && ly <= 40) return true;
      }
    }
    // Distance from point to line segment
    const d = distToSegment({ x, y }, { x: this.startX, y: this.startY }, { x: this.endX, y: this.endY });
    return d <= Math.max(10, this.strokeWidth * 0.9);
  }

  drawMouseCursor(ctx, angle) {
    const s = this.getIconScale();
    ctx.save();
    ctx.translate(this.endX, this.endY);
    ctx.rotate(angle + Math.PI / 2);
    ctx.scale(s, s);

    ctx.shadowColor = 'rgba(0, 0, 0, 0.38)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 2;

    // Classic crisp OS mouse pointer silhouette (tip anchored at 0,0)
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-3.5, 27.5);
    ctx.lineTo(3.2, 21.2);
    ctx.lineTo(8.8, 33.5);
    ctx.lineTo(13.8, 31.2);
    ctx.lineTo(8.2, 19.0);
    ctx.lineTo(17.2, 18.8);
    ctx.closePath();

    ctx.fillStyle = this.color;
    ctx.fill();

    // Crisp white outline so cursor pops on both dark and light screenshots
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.4;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.restore();
  }

  drawPointingHand(ctx, angle) {
    const s = this.getIconScale();
    ctx.save();
    ctx.translate(this.endX, this.endY);
    ctx.rotate(angle + Math.PI / 2);
    ctx.scale(s, s);

    // Classic cute Emoji-style pointing hand (👆) — fingertip at (0,0), palm bottom at y=34
    const traceEmojiHand = () => {
      ctx.beginPath();
      // Rounded index fingertip pointing up
      ctx.moveTo(-4.0, 4.0);
      ctx.arc(0, 4.0, 4.0, Math.PI, 0, false);
      // Right side of index finger
      ctx.lineTo(4.0, 14.2);
      // Plump curled middle finger
      ctx.bezierCurveTo(5.2, 12.2, 8.6, 12.2, 9.2, 15.0);
      // Plump curled ring finger
      ctx.bezierCurveTo(10.6, 13.4, 13.4, 14.0, 13.8, 16.8);
      // Plump curled pinky finger
      ctx.bezierCurveTo(15.4, 15.6, 17.4, 17.0, 17.2, 20.6);
      // Smooth round emoji palm bottom (pure emoji shape)
      ctx.bezierCurveTo(17.0, 28.8, 11.4, 34.0, 3.2, 34.0);
      ctx.lineTo(-0.8, 34.0);
      // Left palm curving smoothly into plump emoji thumb
      ctx.bezierCurveTo(-8.4, 34.0, -12.8, 28.8, -13.2, 22.0);
      ctx.bezierCurveTo(-13.6, 17.6, -10.0, 15.4, -7.2, 17.2);
      ctx.bezierCurveTo(-5.8, 18.0, -4.8, 19.2, -4.0, 20.4);
      ctx.closePath();
    };

    // 1. Crisp white outer sticker border + soft drop shadow (pops on dark & light screens)
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.32)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 2;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 4.2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    traceEmojiHand();
    ctx.stroke();
    ctx.restore();

    // 2. Main fill using user's selected color (works with yellow, red, pink, blue, etc.!)
    traceEmojiHand();
    ctx.fillStyle = this.color;
    ctx.fill();

    // 3. Soft 3D Emoji-style glossy top highlight & gentle bottom shading
    ctx.save();
    traceEmojiHand();
    ctx.clip();

    const shadeGrad = ctx.createLinearGradient(0, 0, 0, 34);
    shadeGrad.addColorStop(0, 'rgba(255, 255, 255, 0.30)');
    shadeGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.04)');
    shadeGrad.addColorStop(1, 'rgba(0, 0, 0, 0.22)');
    ctx.fillStyle = shadeGrad;
    ctx.fillRect(-16, -2, 36, 38);

    // Subtle glossy shine along index finger
    ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.beginPath();
    ctx.roundRect(-2.4, 2.2, 2.0, 9.5, 1.0);
    ctx.fill();
    ctx.restore();

    // 4. Clean emoji-style inner contour & curled finger creases
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.lineWidth = 1.45;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    traceEmojiHand();
    ctx.stroke();

    // Curled middle / ring / pinky creases + thumb tuck
    ctx.beginPath();
    ctx.moveTo(4.0, 14.2);
    ctx.quadraticCurveTo(3.6, 18.8, 5.4, 20.6);
    ctx.moveTo(9.2, 15.0);
    ctx.quadraticCurveTo(8.8, 19.4, 10.2, 21.0);
    ctx.moveTo(13.8, 16.8);
    ctx.quadraticCurveTo(13.4, 20.2, 14.4, 21.6);
    // Thumb crease
    ctx.moveTo(-4.0, 20.4);
    ctx.quadraticCurveTo(-2.2, 23.2, -5.0, 25.4);
    ctx.stroke();

    ctx.restore();
  }

  draw(ctx) {
    ctx.save();
    const angle = Math.atan2(this.endY - this.startY, this.endX - this.startX);

    if (this.arrowStyle === 'cursor' || this.arrowStyle === 'hand') {
      if (this.arrowStyle === 'cursor') {
        this.drawMouseCursor(ctx, angle);
      } else {
        this.drawPointingHand(ctx, angle);
      }
      if (this.selected) {
        const s = this.getIconScale();
        ctx.save();
        ctx.translate(this.endX, this.endY);
        ctx.rotate(angle + Math.PI / 2);
        ctx.strokeStyle = 'rgba(0, 229, 255, 0.85)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        const bx = (this.arrowStyle === 'cursor' ? -8 : -17) * s;
        const by = -5 * s;
        const bw = (this.arrowStyle === 'cursor' ? 30 : 38) * s;
        const bh = 44 * s;
        ctx.strokeRect(bx, by, bw, bh);

        // Stem + circular Rotate knob (↻) at bottom of selection frame
        const knobY = 42 * s + 16;
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(0, by + bh);
        ctx.lineTo(0, knobY - 8);
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#00B8D4';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, knobY, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Crisp mini curved rotate arrow inside the knob
        ctx.strokeStyle = '#00838F';
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, knobY, 4.0, -Math.PI * 0.75, Math.PI * 0.65, false);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(3.2, knobY - 3.6);
        ctx.lineTo(4.6, knobY - 0.8);
        ctx.lineTo(1.6, knobY - 1.1);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
      return;
    }

    ctx.strokeStyle = this.color;
    ctx.fillStyle = this.color;
    ctx.lineWidth = this.strokeWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Drop shadow
    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;

    const headLen = Math.max(16, this.strokeWidth * 3.5);

    // Main line shaft (shortened so it meets arrowhead nicely)
    const shaftEndX = this.endX - (headLen * 0.4) * Math.cos(angle);
    const shaftEndY = this.endY - (headLen * 0.4) * Math.sin(angle);

    ctx.beginPath();
    ctx.moveTo(this.startX, this.startY);
    ctx.lineTo(shaftEndX, shaftEndY);
    ctx.stroke();

    // Triangular arrowhead
    ctx.beginPath();
    ctx.moveTo(this.endX, this.endY);
    ctx.lineTo(
      this.endX - headLen * Math.cos(angle - Math.PI / 6),
      this.endY - headLen * Math.sin(angle - Math.PI / 6)
    );
    ctx.lineTo(
      this.endX - (headLen * 0.6) * Math.cos(angle),
      this.endY - (headLen * 0.6) * Math.sin(angle)
    );
    ctx.lineTo(
      this.endX - headLen * Math.cos(angle + Math.PI / 6),
      this.endY - headLen * Math.sin(angle + Math.PI / 6)
    );
    ctx.closePath();
    ctx.fill();

    // Selection handles
    if (this.selected) {
      drawHandle(ctx, this.startX, this.startY);
      drawHandle(ctx, this.endX, this.endY);
    }

    ctx.restore();
  }
}

// 3. CALLOUT SPEECH BUBBLE (SnapJor Style: Smart Dynamic Tail & Interactive Handles)
class CalloutAnnotation extends AnnotationItem {
  constructor(x, y, width, height, text, options = {}) {
    super('callout', options);
    this.x = x;
    this.y = y;
    this.width = Math.max(100, width || 150);
    this.height = Math.max(36, height || 42);
    this.tailX = options.tailX !== undefined ? options.tailX : (x - 30);
    this.tailY = options.tailY !== undefined ? options.tailY : (y + this.height + 35);
    this.text = text || 'ข้อความอธิบาย...';
    this.fontSize = options.fontSize || 18;
  }

  translate(dx, dy) {
    this.x += dx;
    this.y += dy;
    this.tailX += dx;
    this.tailY += dy;
  }

  // Get handle at point (x, y) - 8 handles + tail handle + rotation handle
  getResizeHandle(x, y) {
    if (!this.selected) return null;

    // Check tail pointer handle first (tolerance 14px)
    if (Math.hypot(x - this.tailX, y - this.tailY) <= 14) {
      return 'tail';
    }

    // Check top rotation handle (tolerance 10px)
    if (Math.hypot(x - (this.x + this.width / 2), y - (this.y - 22)) <= 10) {
      return 'rot';
    }

    // Check 8-point handles
    const handles = get8BoxHandles(this.x, this.y, this.width, this.height);
    const hit = check8BoxHit(handles, x, y, 10);
    if (hit) return hit;

    return null;
  }

  hitTest(x, y) {
    if (this.getResizeHandle(x, y)) return true;
    // Inside bubble bounds
    if (x >= this.x - 6 && x <= this.x + this.width + 6 && y >= this.y - 6 && y <= this.y + this.height + 6) {
      return true;
    }
    // Along the tail pointer
    const cx = this.x + this.width / 2;
    const cy = this.y + this.height / 2;
    if (distToSegment({ x, y }, { x: cx, y: cy }, { x: this.tailX, y: this.tailY }) <= 12) {
      return true;
    }
    return false;
  }

  resizeByHandle(handle, mouseX, mouseY) {
    if (handle === 'tail') {
      this.tailX = mouseX;
      this.tailY = mouseY;
    } else {
      resizeBy8BoxHandle(this, handle, mouseX, mouseY, 60, 30);
    }
  }

  draw(ctx) {
    ctx.save();
    const r = 10;
    const x = this.x;
    const y = this.y;
    const w = this.width;
    const h = this.height;
    const tx = this.tailX;
    const ty = this.tailY;

    // Drop shadow
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;

    // Compute nearest anchor point on the rounded box perimeter facing (tailX, tailY)
    const cx = x + w / 2;
    const cy = y + h / 2;
    const dx = tx - cx;
    const dy = ty - cy;
    const isTailOutside = (tx < x - 4 || tx > x + w + 4 || ty < y - 4 || ty > y + h + 4);

    // 1. Draw sleek normal arrow pointer (shaft + crisp arrowhead) from box edge to (tailX, tailY)
    if (isTailOutside && Math.hypot(dx, dy) > 10) {
      // Find intersection of ray from (cx, cy) -> (tx, ty) with box border
      const scaleX = dx !== 0 ? (w / 2) / Math.abs(dx) : Infinity;
      const scaleY = dy !== 0 ? (h / 2) / Math.abs(dy) : Infinity;
      const tEdge = Math.min(scaleX, scaleY);
      const ax = cx + dx * tEdge;
      const ay = cy + dy * tEdge;

      const arrowDist = Math.hypot(tx - ax, ty - ay);
      if (arrowDist > 8) {
        const angle = Math.atan2(ty - ay, tx - ax);
        const shaftW = Math.max(8, Math.min(20, this.strokeWidth + 4));
        const headLen = Math.max(28, Math.min(54, shaftW * 3.5));
        const shaftEndX = tx - (headLen * 0.5) * Math.cos(angle);
        const shaftEndY = ty - (headLen * 0.5) * Math.sin(angle);

        // White outer halo for crisp readability on dark/busy backgrounds
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
        ctx.shadowBlur = 6;
        ctx.shadowOffsetY = 2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Outer white stroke on shaft
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = shaftW + 3;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(shaftEndX, shaftEndY);
        ctx.stroke();

        // Arrowhead polygon path helper
        const drawHeadPath = () => {
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(
            tx - headLen * Math.cos(angle - Math.PI / 6.5),
            ty - headLen * Math.sin(angle - Math.PI / 6.5)
          );
          ctx.lineTo(
            tx - (headLen * 0.65) * Math.cos(angle),
            ty - (headLen * 0.65) * Math.sin(angle)
          );
          ctx.lineTo(
            tx - headLen * Math.cos(angle + Math.PI / 6.5),
            ty - headLen * Math.sin(angle + Math.PI / 6.5)
          );
          ctx.closePath();
        };

        // White outline around arrowhead
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 3;
        drawHeadPath();
        ctx.stroke();

        // Colored shaft & arrowhead fill
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = this.color;
        ctx.lineWidth = shaftW;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(shaftEndX, shaftEndY);
        ctx.stroke();

        ctx.fillStyle = this.color;
        drawHeadPath();
        ctx.fill();
        ctx.restore();
      }
    }

    // 2. Draw clean rounded rectangle box
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();

    ctx.fillStyle = this.color;
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Text inside callout (clipped strictly inside the rounded box so it can never overflow)
    if (!this.isEditing) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + 8, y + 5, Math.max(10, w - 16), Math.max(10, h - 10));
      ctx.clip();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `600 ${this.fontSize}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';

      const lineH = this.fontSize * 1.35;
      const maxTextW = Math.max(20, w - 24);
      const isSingleLine = !String(this.text || '').includes('\n') && ctx.measureText(String(this.text || '')).width <= maxTextW;
      const startY = isSingleLine ? (y + Math.max(7, Math.round((h - this.fontSize * 1.15) / 2))) : (y + 10);

      wrapText(ctx, this.text, x + 12, startY, maxTextW, lineH);
      ctx.restore();
    }

    // Selected visual handles (SnapJor 8-point handles + rotation handle + tail target)
    if (this.selected) {
      draw8BoxHandles(ctx, x, y, w, h, { centerAnchor: true, rotationHandle: true });

      // Tail target handle (Yellow/Amber ring with red/white center dot)
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = 6;
      ctx.fillStyle = '#F59E0B';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(this.tailX, this.tailY, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Red inner dot
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.arc(this.tailX, this.tailY, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  getBounds() {
    const minX = Math.min(this.x, this.tailX);
    const maxX = Math.max(this.x + this.width, this.tailX);
    const minY = Math.min(this.y, this.tailY);
    const maxY = Math.max(this.y + this.height, this.tailY);
    return {
      left: minX - 2,
      top: minY - 2,
      right: maxX + 2,
      bottom: maxY + 2,
      width: (maxX - minX) + 4,
      height: (maxY - minY) + 4
    };
  }
}

// 4. RECTANGLE
class RectAnnotation extends AnnotationItem {
  constructor(x, y, width, height, options = {}) {
    super('rect', options);
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
  }

  translate(dx, dy) {
    this.x += dx;
    this.y += dy;
  }

  getResizeHandle(x, y) {
    if (!this.selected) return null;
    // Check top rotation handle (tolerance 10px)
    if (Math.hypot(x - (this.x + this.width / 2), y - (this.y - 22)) <= 10) {
      return 'rot';
    }
    const handles = get8BoxHandles(this.x, this.y, this.width, this.height);
    return check8BoxHit(handles, x, y, 10);
  }

  resizeByHandle(handle, mouseX, mouseY) {
    resizeBy8BoxHandle(this, handle, mouseX, mouseY, 15, 15);
  }

  hitTest(x, y) {
    if (this.selected && this.getResizeHandle(x, y)) return true;
    const minX = Math.min(this.x, this.x + this.width);
    const maxX = Math.max(this.x, this.x + this.width);
    const minY = Math.min(this.y, this.y + this.height);
    const maxY = Math.max(this.y, this.y + this.height);
    return x >= minX - 6 && x <= maxX + 6 && y >= minY - 6 && y <= maxY + 6;
  }

  draw(ctx) {
    ctx.save();
    ctx.lineWidth = this.strokeWidth;
    ctx.strokeStyle = this.color;

    // Drop shadow
    ctx.shadowColor = 'rgba(0, 0, 0, 0.3)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 1;

    if (this.isFilled) {
      ctx.fillStyle = hexToRgba(this.color, 0.25);
      ctx.fillRect(this.x, this.y, this.width, this.height);
    }

    ctx.strokeRect(this.x, this.y, this.width, this.height);

    if (this.selected) {
      draw8BoxHandles(ctx, this.x, this.y, this.width, this.height, { centerAnchor: true, rotationHandle: true });
    }

    ctx.restore();
  }
}

// 5. ELLIPSE
class EllipseAnnotation extends AnnotationItem {
  constructor(centerX, centerY, radiusX, radiusY, options = {}) {
    super('ellipse', options);
    this.centerX = centerX;
    this.centerY = centerY;
    this.radiusX = Math.abs(radiusX);
    this.radiusY = Math.abs(radiusY);
  }

  translate(dx, dy) {
    this.centerX += dx;
    this.centerY += dy;
  }

  hitTest(x, y) {
    const normX = (x - this.centerX) / (this.radiusX + 5);
    const normY = (y - this.centerY) / (this.radiusY + 5);
    return (normX * normX + normY * normY) <= 1.1;
  }

  draw(ctx) {
    ctx.save();
    ctx.lineWidth = this.strokeWidth;
    ctx.strokeStyle = this.color;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.3)';
    ctx.shadowBlur = 4;

    ctx.beginPath();
    ctx.ellipse(this.centerX, this.centerY, this.radiusX, this.radiusY, 0, 0, Math.PI * 2);

    if (this.isFilled) {
      ctx.fillStyle = hexToRgba(this.color, 0.25);
      ctx.fill();
    }
    ctx.stroke();

    if (this.selected) {
      drawBoundingBox(ctx, this.centerX - this.radiusX - 4, this.centerY - this.radiusY - 4, (this.radiusX * 2) + 8, (this.radiusY * 2) + 8);
    }

    ctx.restore();
  }
}

// 6. PEN / FREEHAND DRAWING
class PenAnnotation extends AnnotationItem {
  constructor(points, options = {}) {
    super('pen', options);
    this.points = points || [];
  }

  translate(dx, dy) {
    this.points.forEach(p => {
      p.x += dx;
      p.y += dy;
    });
  }

  hitTest(x, y) {
    for (let i = 0; i < this.points.length - 1; i++) {
      if (distToSegment({ x, y }, this.points[i], this.points[i + 1]) <= Math.max(8, this.strokeWidth)) {
        return true;
      }
    }
    return false;
  }

  draw(ctx) {
    if (this.points.length < 2) return;
    ctx.save();
    ctx.strokeStyle = this.color;
    ctx.lineWidth = this.strokeWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.3)';
    ctx.shadowBlur = 3;

    ctx.beginPath();
    ctx.moveTo(this.points[0].x, this.points[0].y);
    for (let i = 1; i < this.points.length; i++) {
      ctx.lineTo(this.points[i].x, this.points[i].y);
    }
    ctx.stroke();

    if (this.selected) {
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#00E5FF';
      ctx.setLineDash([3, 3]);
      ctx.stroke();
    }
    ctx.restore();
  }
}

// 7. HIGHLIGHTER
class HighlighterAnnotation extends AnnotationItem {
  constructor(points, options = {}) {
    super('highlighter', options);
    this.points = points || [];
    this.strokeWidth = options.strokeWidth || 18;
    this.color = options.color || '#FFB300';
  }

  translate(dx, dy) {
    this.points.forEach(p => {
      p.x += dx;
      p.y += dy;
    });
  }

  hitTest(x, y) {
    for (let i = 0; i < this.points.length - 1; i++) {
      if (distToSegment({ x, y }, this.points[i], this.points[i + 1]) <= this.strokeWidth / 2) {
        return true;
      }
    }
    return false;
  }

  draw(ctx) {
    if (this.points.length < 2) return;
    ctx.save();
    ctx.globalAlpha = 0.45;
    ctx.strokeStyle = this.color;
    ctx.lineWidth = this.strokeWidth;
    ctx.lineCap = 'square';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.moveTo(this.points[0].x, this.points[0].y);
    for (let i = 1; i < this.points.length; i++) {
      ctx.lineTo(this.points[i].x, this.points[i].y);
    }
    ctx.stroke();
    ctx.restore();
  }
}

// 8. TEXT LABEL
class TextAnnotation extends AnnotationItem {
  constructor(x, y, text, options = {}) {
    super('text', options);
    this.x = x;
    this.y = y;
    this.text = text || 'ข้อความ...';
    this.fontSize = options.fontSize || 24;
    if (options.boxWidth) this.boxWidth = options.boxWidth;
    if (options.boxHeight) this.boxHeight = options.boxHeight;
  }

  translate(dx, dy) {
    this.x += dx;
    this.y += dy;
  }

  getResizeHandle(x, y) {
    if (!this.selected) return null;
    const w = this.boxWidth || this.width || 100;
    const h = this.height || (this.fontSize * 1.35);
    const handles = get8BoxHandles(this.x - 4, this.y - 2, w + 8, h + 4);
    return check8BoxHit(handles, x, y, 10);
  }

  resizeByHandle(handle, mouseX, mouseY) {
    this.width = this.boxWidth || this.width || 100;
    this.height = this.height || (this.fontSize * 1.35);
    const minH = Math.max(24, Math.round(this.fontSize * 1.35));
    resizeBy8BoxHandle(this, handle, mouseX, mouseY, 60, minH);
    this.boxWidth = Math.max(60, Math.round(this.width));
    this.boxHeight = Math.max(minH, Math.round(this.height));
  }

  hitTest(x, y) {
    if (this.selected && this.getResizeHandle(x, y)) return true;
    const pad = 8;
    const w = this.boxWidth || this.width || 100;
    const h = this.height || (this.fontSize * 1.35);
    return x >= this.x - pad && x <= this.x + w + pad && y >= this.y - pad && y <= this.y + h + pad;
  }

  draw(ctx) {
    ctx.save();
    ctx.font = `700 ${this.fontSize}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    const lineHeight = this.fontSize * 1.35;
    const rawText = String(this.text || '');

    if (this.boxWidth && this.boxWidth > 0) {
      const wrapRes = wrapText(ctx, rawText, this.x, this.y, this.boxWidth, lineHeight, true);
      const wrappedH = wrapRes ? Math.max(lineHeight, wrapRes.endY - this.y) : lineHeight;
      this.width = this.boxWidth;
      this.height = Math.max(this.boxHeight || 0, lineHeight, wrappedH);

      if (!this.isEditing) {
        ctx.fillStyle = this.color || '#FF334B';
        wrapText(ctx, rawText, this.x, this.y, this.boxWidth, lineHeight, false);
      }
    } else {
      const lines = rawText.split('\n');
      let maxW = 40;
      for (const l of lines) {
        const m = ctx.measureText(l);
        maxW = Math.max(maxW, m.width);
      }
      this.width = maxW;
      this.height = Math.max(lineHeight, lines.length * lineHeight);

      // Pure clean flat text (no box, no border, no white outline)
      if (!this.isEditing) {
        ctx.fillStyle = this.color || '#FF334B';
        for (let i = 0; i < lines.length; i++) {
          const ly = this.y + (i * lineHeight);
          ctx.fillText(lines[i], this.x, ly);
        }
      }
    }

    if (this.selected && !this.isEditing) {
      draw8BoxHandles(ctx, this.x - 4, this.y - 2, this.width + 8, this.height + 4, { centerAnchor: true, rotationHandle: false });
    }

    ctx.restore();
  }

  getBounds() {
    const w = this.boxWidth || this.width || 100;
    const h = this.height || (this.fontSize * 1.35);
    return {
      left: this.x - 8,
      top: this.y - 6,
      right: this.x + w + 8,
      bottom: this.y + h + 6,
      width: w + 16,
      height: h + 12
    };
  }
}

// Reusable shared scratch canvas for pixelate blur (avoids per-frame DOM canvas allocation)
let _blurScratchCanvas = null;
let _blurScratchCtx = null;

// 9. BLUR / PIXELATE / SOLID PRIVACY MASK
class BlurAnnotation extends AnnotationItem {
  constructor(x, y, width, height, options = {}) {
    super('blur', options);
    this.x = Math.min(x, x + width);
    this.y = Math.min(y, y + height);
    this.width = Math.abs(width);
    this.height = Math.abs(height);
    this.blurType = options.blurType || 'pixelate'; // 'pixelate' | 'smooth' | 'solid'
    this.radius = options.radius || 12;
    this.maskColor = options.maskColor || '#0F172A';
  }

  translate(dx, dy) {
    this.x += dx;
    this.y += dy;
  }

  getResizeHandle(x, y) {
    if (!this.selected) return null;
    const handles = get8BoxHandles(this.x, this.y, this.width, this.height);
    return check8BoxHit(handles, x, y, 10);
  }

  resizeByHandle(handle, mouseX, mouseY) {
    resizeBy8BoxHandle(this, handle, mouseX, mouseY, 20, 20);
  }

  hitTest(x, y) {
    if (this.selected && this.getResizeHandle(x, y)) return true;
    return x >= this.x - 6 && x <= this.x + this.width + 6 && y >= this.y - 6 && y <= this.y + this.height + 6;
  }

  draw(ctx, bgImage) {
    if (!bgImage || this.width <= 0 || this.height <= 0) return;

    ctx.save();
    ctx.beginPath();
    ctx.rect(this.x, this.y, this.width, this.height);
    ctx.clip();

    if (this.blurType === 'solid') {
      // Irreversible Solid Privacy Mask (recommended for passwords, API keys, PII)
      ctx.fillStyle = this.maskColor || '#0F172A';
      ctx.fillRect(this.x, this.y, this.width, this.height);
    } else if (this.blurType === 'pixelate') {
      // Pixelate effect by downscaling and upscaling the region (reuses scratch canvas for zero GC churn!)
      const sampleSize = Math.max(4, this.radius);
      const sampleW = Math.max(1, Math.floor(this.width / sampleSize));
      const sampleH = Math.max(1, Math.floor(this.height / sampleSize));

      if (!_blurScratchCanvas) {
        _blurScratchCanvas = document.createElement('canvas');
        _blurScratchCtx = _blurScratchCanvas.getContext('2d');
      }
      _blurScratchCanvas.width = sampleW;
      _blurScratchCanvas.height = sampleH;
      _blurScratchCtx.imageSmoothingEnabled = false;
      _blurScratchCtx.clearRect(0, 0, sampleW, sampleH);

      // Draw cropped slice into small reusable canvas
      _blurScratchCtx.drawImage(bgImage, this.x, this.y, this.width, this.height, 0, 0, sampleW, sampleH);

      // Draw back stretched without smoothing
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(_blurScratchCanvas, 0, 0, sampleW, sampleH, this.x, this.y, this.width, this.height);
    } else {
      // Smooth blur over ONLY the padded local patch instead of full canvas (~50-100x faster!)
      const srcW = bgImage.naturalWidth || bgImage.width || 0;
      const srcH = bgImage.naturalHeight || bgImage.height || 0;
      const pad = Math.ceil(this.radius * 3);
      const sx = Math.max(0, Math.floor(this.x - pad));
      const sy = Math.max(0, Math.floor(this.y - pad));
      const sw = srcW > 0 ? Math.max(1, Math.min(srcW - sx, Math.ceil(this.width + pad * 2))) : this.width;
      const sh = srcH > 0 ? Math.max(1, Math.min(srcH - sy, Math.ceil(this.height + pad * 2))) : this.height;
      ctx.filter = `blur(${this.radius}px)`;
      if (sw > 0 && sh > 0) {
        ctx.drawImage(bgImage, sx, sy, sw, sh, sx, sy, sw, sh);
      } else {
        ctx.drawImage(bgImage, 0, 0);
      }
    }

    ctx.restore();

    // Only draw dashed selection guide & handles while selected (never baked into exported images!)
    if (this.selected) {
      ctx.save();
      ctx.strokeStyle = 'rgba(0, 102, 255, 0.75)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(this.x, this.y, this.width, this.height);
      ctx.setLineDash([]);
      draw8BoxHandles(ctx, this.x, this.y, this.width, this.height, { centerAnchor: true, rotationHandle: false });
      ctx.restore();
    }
  }
}

// 8. MAGNIFY LOUPE ANNOTATION (SnapJor Signature Tool)
class MagnifyAnnotation extends AnnotationItem {
  constructor(cx, cy, radius, options = {}) {
    super('magnify', options);
    this.cx = cx;
    this.cy = cy;
    this.radius = Math.max(25, radius);
    this.scale = options.scale || 2.0;
    this.shape = options.shape || 'circle'; // 'circle' | 'rect'
  }

  hitTest(x, y) {
    if (this.shape === 'rect') {
      return x >= this.cx - this.radius && x <= this.cx + this.radius &&
             y >= this.cy - this.radius && y <= this.cy + this.radius;
    }
    const dist = Math.hypot(x - this.cx, y - this.cy);
    return dist <= this.radius + 6;
  }

  translate(dx, dy) {
    this.cx += dx;
    this.cy += dy;
  }

  draw(ctx, bgImage) {
    if (!bgImage) return;

    ctx.save();

    const r = this.radius;
    const cx = this.cx;
    const cy = this.cy;
    const scale = this.scale;

    // Drop shadow around the lens
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;

    // Path for clipping and bezel
    ctx.beginPath();
    if (this.shape === 'rect') {
      const rx = 12;
      const x = cx - r;
      const y = cy - r;
      const w = r * 2;
      const h = r * 2;
      ctx.moveTo(x + rx, y);
      ctx.arcTo(x + w, y, x + w, y + h, rx);
      ctx.arcTo(x + w, y + h, x, y + h, rx);
      ctx.arcTo(x, y + h, x, y, rx);
      ctx.arcTo(x, y, x + w, y, rx);
      ctx.closePath();
    } else {
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
    }

    // Clip to loupe shape
    ctx.save();
    ctx.clip();
    ctx.shadowColor = 'transparent';

    // Source coordinates on background image
    const srcW = (r * 2) / scale;
    const srcH = (r * 2) / scale;
    const srcX = cx - srcW / 2;
    const srcY = cy - srcH / 2;

    // Draw magnified image
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bgImage, srcX, srcY, srcW, srcH, cx - r, cy - r, r * 2, r * 2);

    // Subtle inner glass glare gradient
    const glare = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    glare.addColorStop(0, 'rgba(255, 255, 255, 0.15)');
    glare.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
    glare.addColorStop(1, 'rgba(0, 0, 0, 0.1)');
    ctx.fillStyle = glare;
    ctx.fill();

    ctx.restore(); // Exit clip

    // Outer Bezel Ring (crisp metallic frame)
    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = 8;
    ctx.lineWidth = Math.max(3, this.strokeWidth);
    ctx.strokeStyle = this.color || '#FFFFFF';
    ctx.stroke();

    // Inner subtle highlight ring
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.stroke();

    // Magnification Factor Badge at bottom-right of loupe
    const badgeText = `${scale.toFixed(1)}×`;
    ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
    const textW = ctx.measureText(badgeText).width;
    const badgeW = textW + 12;
    const badgeH = 18;
    const badgeX = cx + (r * 0.7) - (badgeW / 2);
    const badgeY = cy + (r * 0.7) - (badgeH / 2);

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = 4;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 9) : ctx.rect(badgeX, badgeY, badgeW, badgeH);
    ctx.fill();

    ctx.fillStyle = '#00E5FF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, badgeX + badgeW / 2, badgeY + badgeH / 2 + 0.5);
    ctx.restore();

    // Selection border
    if (this.selected) {
      if (this.shape === 'rect') {
        drawBoundingBox(ctx, cx - r - 3, cy - r - 3, r * 2 + 6, r * 2 + 6);
      } else {
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#00E5FF';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(cx, cy, r + 5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    ctx.restore();
  }
}

// 12. MOVABLE IMAGE LAYER (Freeform Drag, Move & Resize Image Object)
class ImageAnnotation extends AnnotationItem {
  constructor(x, y, width, height, imageSource, options = {}) {
    super('image_layer', options);
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
    this.dataUrl = typeof imageSource === 'string' ? imageSource : (imageSource && imageSource.src ? imageSource.src : '');

    if (imageSource instanceof HTMLCanvasElement || imageSource instanceof HTMLImageElement) {
      this.img = imageSource;
    } else if (typeof imageSource === 'string') {
      this.img = new Image();
      this.img.src = imageSource;
    } else {
      this.img = new Image();
    }

    this.aspectRatio = (this.width > 0 && this.height > 0) ? (this.width / this.height) : 1;
    this.shadow = options.shadow !== false;
    this.handleRadius = 7;
    this.isBaseLayer = !!options.isBaseLayer;
  }

  // Get resize handle at point (x, y) - 8 handles
  getResizeHandle(x, y) {
    if (!this.selected) return null;
    const handles = get8BoxHandles(this.x, this.y, this.width, this.height);
    return check8BoxHit(handles, x, y, 11);
  }

  hitTest(x, y) {
    if (this.getResizeHandle(x, y)) return true;
    const pad = 6;
    return (
      x >= this.x - pad &&
      x <= this.x + this.width + pad &&
      y >= this.y - pad &&
      y <= this.y + this.height + pad
    );
  }

  translate(dx, dy) {
    this.x += dx;
    this.y += dy;
  }

  resizeByHandle(handle, mouseX, mouseY) {
    resizeBy8BoxHandle(this, handle, mouseX, mouseY, 24, 24, false);
  }

  draw(ctx) {
    if (!this.img || this.width <= 0 || this.height <= 0) return;
    if (this.img instanceof HTMLImageElement && !this.img.complete) return;

    ctx.save();
    if (this.shadow) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.3)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 4;
    }
    ctx.drawImage(this.img, this.x, this.y, this.width, this.height);
    ctx.restore();

    if (this.selected) {
      ctx.save();
      draw8BoxHandles(ctx, this.x, this.y, this.width, this.height, { centerAnchor: true, rotationHandle: false });

      const dimText = `${Math.round(this.width)} × ${Math.round(this.height)}`;
      ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
      const tw = ctx.measureText(dimText).width;
      const pw = tw + 14;
      const ph = 18;
      const px = this.x + (this.width / 2) - (pw / 2);
      const py = this.y + this.height + 8;

      ctx.shadowColor = 'rgba(0, 0, 0, 0.3)';
      ctx.shadowBlur = 4;
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(px, py, pw, ph, 9);
      else ctx.rect(px, py, pw, ph);
      ctx.fill();

      ctx.fillStyle = '#00E5FF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(dimText, px + pw / 2, py + ph / 2 + 0.5);
      ctx.restore();
    }
  }
}

// -------------------------------------------------------------
// HELPER DRAWING UTILITIES
// -------------------------------------------------------------

function drawSquareHandle(ctx, x, y, size = 8) {
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.4;
  ctx.fillRect(x - size / 2, y - size / 2, size, size);
  ctx.strokeRect(x - size / 2, y - size / 2, size, size);
  ctx.restore();
}

function drawHandle(ctx, x, y) {
  drawSquareHandle(ctx, x, y, 8);
}

function drawBoundingBox(ctx, x, y, w, h) {
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = 3;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 4]);
  ctx.strokeRect(x, y, w, h);
  ctx.restore();
}

function get8BoxHandles(x, y, w, h) {
  const mx = x + w / 2;
  const my = y + h / 2;
  const r = x + w;
  const b = y + h;
  return {
    tl: { x: x, y: y },
    t:  { x: mx, y: y },
    tr: { x: r, y: y },
    r:  { x: r, y: my },
    br: { x: r, y: b },
    b:  { x: mx, y: b },
    bl: { x: x, y: b },
    l:  { x: x, y: my }
  };
}

function check8BoxHit(handles, px, py, radius = 9) {
  for (const [handle, pt] of Object.entries(handles)) {
    if (Math.hypot(px - pt.x, py - pt.y) <= radius) {
      return handle;
    }
  }
  return null;
}

function draw8BoxHandles(ctx, x, y, w, h, options = {}) {
  const handles = get8BoxHandles(x, y, w, h);
  drawBoundingBox(ctx, x - 1, y - 1, w + 2, h + 2);

  // Draw 8 square handles (white squares with slate border)
  for (const pt of Object.values(handles)) {
    drawSquareHandle(ctx, pt.x, pt.y, 8);
  }

  // Center anchor
  if (options.centerAnchor !== false) {
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Rotation Handle at top center (Green pin SnapJor style)
  if (options.rotationHandle) {
    const mx = x + w / 2;
    const rotY = y - 22;
    ctx.save();
    ctx.strokeStyle = '#10B981';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(mx, y);
    ctx.lineTo(mx, rotY);
    ctx.stroke();

    ctx.fillStyle = '#10B981';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(mx, rotY, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function resizeBy8BoxHandle(target, handle, mouseX, mouseY, minW = 20, minH = 20, keepAspect = false) {
  const curRight = target.x + target.width;
  const curBottom = target.y + target.height;

  switch (handle) {
    case 't': {
      const newH = Math.max(minH, curBottom - mouseY);
      target.y = curBottom - newH;
      target.height = newH;
      break;
    }
    case 'b': {
      target.height = Math.max(minH, mouseY - target.y);
      break;
    }
    case 'l': {
      const newW = Math.max(minW, curRight - mouseX);
      target.x = curRight - newW;
      target.width = newW;
      break;
    }
    case 'r': {
      target.width = Math.max(minW, mouseX - target.x);
      break;
    }
    case 'tl': {
      let newW = Math.max(minW, curRight - mouseX);
      let newH = keepAspect && target.aspectRatio ? Math.round(newW / target.aspectRatio) : Math.max(minH, curBottom - mouseY);
      target.x = curRight - newW;
      target.y = curBottom - newH;
      target.width = newW;
      target.height = newH;
      break;
    }
    case 'tr': {
      let newW = Math.max(minW, mouseX - target.x);
      let newH = keepAspect && target.aspectRatio ? Math.round(newW / target.aspectRatio) : Math.max(minH, curBottom - mouseY);
      target.y = curBottom - newH;
      target.width = newW;
      target.height = newH;
      break;
    }
    case 'bl': {
      let newW = Math.max(minW, curRight - mouseX);
      let newH = keepAspect && target.aspectRatio ? Math.round(newW / target.aspectRatio) : Math.max(minH, mouseY - target.y);
      target.x = curRight - newW;
      target.width = newW;
      target.height = newH;
      break;
    }
    case 'br': {
      let newW = Math.max(minW, mouseX - target.x);
      let newH = keepAspect && target.aspectRatio ? Math.round(newW / target.aspectRatio) : Math.max(minH, mouseY - target.y);
      target.width = newW;
      target.height = newH;
      break;
    }
  }
}

function distToSegment(p, v, w) {
  const l2 = (v.x - w.x) * (v.x - w.x) + (v.y - w.y) * (v.y - w.y);
  if (l2 === 0) return Math.hypot(p.x - v.x, p.y - v.y);
  let t = ((p.x - v.x) * (w.x - v.x) + (p.y - v.y) * (w.y - v.y)) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (v.x + t * (w.x - v.x)), p.y - (v.y + t * (w.y - v.y)));
}

function hexToRgba(hex, alpha) {
  hex = hex.replace('#', '');
  if (hex.length === 3) {
    hex = hex.split('').map(c => c + c).join('');
  }
  const r = parseInt(hex.substring(0, 2), 16) || 0;
  const g = parseInt(hex.substring(2, 4), 16) || 0;
  const b = parseInt(hex.substring(4, 6), 16) || 0;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, measureOnly = false) {
  if (!text) return { endY: y };
  const safeMaxW = Math.max(20, maxWidth);
  const paras = String(text).split('\n');
  for (const para of paras) {
    if (!para) {
      y += lineHeight;
      continue;
    }
    const tokens = para.includes(' ') ? para.split(' ') : Array.from(para);
    const joiner = para.includes(' ') ? ' ' : '';
    let line = '';

    const pushTokenChars = (tok) => {
      const chars = Array.from(tok);
      for (const ch of chars) {
        const test = line + ch;
        if (ctx.measureText(test).width > safeMaxW && line.length > 0) {
          if (!measureOnly) ctx.fillText(line, x, y);
          line = ch;
          y += lineHeight;
        } else {
          line = test;
        }
      }
    };

    for (let n = 0; n < tokens.length; n++) {
      const tok = tokens[n];
      const testLine = line ? (line + joiner + tok) : tok;
      if (ctx.measureText(testLine).width > safeMaxW) {
        if (line.length > 0) {
          if (!measureOnly) ctx.fillText(line, x, y);
          line = '';
          y += lineHeight;
        }
        if (ctx.measureText(tok).width > safeMaxW) {
          pushTokenChars(tok);
        } else {
          line = tok;
        }
      } else {
        line = testLine;
      }
    }
    if (line) {
      if (!measureOnly) ctx.fillText(line, x, y);
      y += lineHeight;
    }
  }
  return { endY: y };
}

// 10. STICKER / STAMP ANNOTATION (Issue #7: Emoji Stickers & Vector QA Status Badges)
class StickerAnnotation extends AnnotationItem {
  constructor(x, y, options = {}) {
    super('sticker', options);
    this.x = x; // center X
    this.y = y; // center Y
    this.kind = options.kind || 'emoji'; // 'emoji' | 'badge'
    this.value = options.value || '✅';
    this.bgColor = options.bgColor || '#10B981';
    this.textColor = options.textColor || '#FFFFFF';
    this.size = Math.max(24, options.size || 56);
    this.rotation = typeof options.rotation === 'number' ? options.rotation : 0;
  }

  getDimensions() {
    if (this.kind === 'badge') {
      const len = Math.max(2, String(this.value || 'OK').length);
      const h = Math.round(this.size * 0.62);
      const w = Math.max(Math.round(h * 1.75), Math.round(len * this.size * 0.34 + h * 0.8));
      return { w, h };
    }
    return { w: this.size, h: this.size };
  }

  getBounds() {
    const { w, h } = this.getDimensions();
    const half = Math.hypot(w / 2, h / 2) + 4;
    return {
      left: this.x - half,
      top: this.y - half,
      right: this.x + half,
      bottom: this.y + half,
      width: half * 2,
      height: half * 2
    };
  }

  toLocal(px, py) {
    const dx = px - this.x;
    const dy = py - this.y;
    const cos = Math.cos(-this.rotation);
    const sin = Math.sin(-this.rotation);
    return { x: dx * cos - dy * sin, y: dx * sin + dy * cos };
  }

  getResizeHandle(px, py) {
    if (!this.selected) return null;
    const { w, h } = this.getDimensions();
    const lp = this.toLocal(px, py);
    const hw = w / 2 + 6;
    const hh = h / 2 + 6;
    if (Math.hypot(lp.x, lp.y - (-hh - 22)) <= 12) return 'rot';
    if (Math.hypot(lp.x - (-hw), lp.y - (-hh)) <= 12) return 'tl';
    if (Math.hypot(lp.x - hw, lp.y - (-hh)) <= 12) return 'tr';
    if (Math.hypot(lp.x - (-hw), lp.y - hh) <= 12) return 'bl';
    if (Math.hypot(lp.x - hw, lp.y - hh) <= 12) return 'br';
    return null;
  }

  resizeByHandle(handle, mouseX, mouseY) {
    if (handle === 'rot') {
      this.rotation = Math.atan2(mouseY - this.y, mouseX - this.x) + Math.PI / 2;
      return;
    }
    const dist = Math.hypot(mouseX - this.x, mouseY - this.y);
    const factor = this.kind === 'badge' ? 1.35 : 1.42;
    this.size = Math.max(24, Math.min(320, Math.round(dist * factor)));
  }

  hitTest(px, py) {
    if (this.getResizeHandle(px, py)) return true;
    const { w, h } = this.getDimensions();
    const lp = this.toLocal(px, py);
    return Math.abs(lp.x) <= (w / 2 + 8) && Math.abs(lp.y) <= (h / 2 + 8);
  }

  translate(dx, dy) {
    this.x += dx;
    this.y += dy;
  }

  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rotation);

    const { w, h } = this.getDimensions();

    if (this.kind === 'badge') {
      const r = h / 2;
      ctx.shadowColor = 'rgba(15, 23, 42, 0.35)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 3;
      ctx.fillStyle = this.bgColor;
      ctx.beginPath();
      ctx.moveTo(-w / 2 + r, -h / 2);
      ctx.lineTo(w / 2 - r, -h / 2);
      ctx.arc(w / 2 - r, 0, r, -Math.PI / 2, Math.PI / 2);
      ctx.lineTo(-w / 2 + r, h / 2);
      ctx.arc(-w / 2 + r, 0, r, Math.PI / 2, -Math.PI / 2);
      ctx.closePath();
      ctx.fill();

      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = Math.max(2, h * 0.08);
      ctx.stroke();

      ctx.fillStyle = this.textColor;
      ctx.font = `800 ${Math.max(12, Math.round(h * 0.54))}px "Plus Jakarta Sans", "Noto Sans Thai", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(this.value || 'OK'), 0, 1);
    } else {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 3;
      ctx.font = `${Math.round(this.size * 0.86)}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(this.value || '✅'), 0, 2);
    }

    if (this.selected) {
      ctx.shadowColor = 'transparent';
      const hw = w / 2 + 6;
      const hh = h / 2 + 6;
      ctx.strokeStyle = '#0066FF';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(-hw, -hh, hw * 2, hh * 2);
      ctx.setLineDash([]);

      // Rotation stem & green pin
      ctx.beginPath();
      ctx.moveTo(0, -hh);
      ctx.lineTo(0, -hh - 20);
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.fillStyle = '#10B981';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -hh - 22, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 4 Corner resize handles
      const corners = [[-hw, -hh], [hw, -hh], [-hw, hh], [hw, hh]];
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#0066FF';
      ctx.lineWidth = 2;
      for (const [cx, cy] of corners) {
        ctx.beginPath();
        ctx.arc(cx, cy, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    ctx.restore();
  }
}
