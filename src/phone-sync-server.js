/**
 * ============================================================================
 * SnapJor — Phone Sync Wi-Fi Local Receiver Server (iPhone & Android)
 * ============================================================================
 * Zero external dependencies — pure Node.js http/os/crypto + Electron nativeImage.
 * Supports:
 *  - GET  /?token=...         -> Mobile-friendly web upload UI (single & multi-image)
 *  - POST /upload?token=...   -> Raw binary image (iPhone Shortcuts!), multipart/form-data, or JSON base64
 *  - GET  /ping               -> Health check
 */
const http = require('http');
const os = require('os');
const crypto = require('crypto');

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB safety limit

function getLocalLanAddresses() {
  const nets = os.networkInterfaces();
  const candidates = [];
  for (const [name, addrs] of Object.entries(nets)) {
    if (!Array.isArray(addrs)) continue;
    const lowerName = name.toLowerCase();
    const isVirtual = /vethernet|wsl|docker|vmware|virtualbox|vbox|hyper-v|loopback|tailscale|zerotier|hamachi|bluetooth/.test(lowerName);
    const isWifi = /wi-?fi|wlan|wireless/.test(lowerName);
    const isEthernet = /ethernet|lan|en\d/.test(lowerName);

    for (const addr of addrs) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      const ip = addr.address;
      const isPrivate =
        ip.startsWith('192.168.') ||
        ip.startsWith('10.') ||
        /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip);
      if (!isPrivate) continue;

      let priority = 50;
      if (isVirtual) priority = 5;
      else if (isWifi) priority = 100;
      else if (isEthernet) priority = 80;
      if (ip.startsWith('192.168.')) priority += 10;

      candidates.push({ name, ip, priority, isVirtual });
    }
  }
  candidates.sort((a, b) => b.priority - a.priority);
  return candidates;
}

function generateToken() {
  return crypto.randomBytes(4).toString('hex').toUpperCase();
}

function detectImageMime(buf) {
  if (!buf || buf.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47) return 'image/png';
  // JPEG: FF D8 FF
  if (buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) return 'image/jpeg';
  // WEBP: RIFF....WEBP
  if (buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  // GIF: GIF87a / GIF89a
  if (buf.slice(0, 3).toString('ascii') === 'GIF') return 'image/gif';
  // BMP: BM
  if (buf[0] === 0x42 && buf[1] === 0x4D) return 'image/bmp';
  return null;
}

function extractMultipartImages(bodyBuf, contentType) {
  const m = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentType || '');
  if (!m) return [];
  const boundary = m[1] || m[2];
  const sep = Buffer.from(`--${boundary}`);
  const images = [];

  let pos = bodyBuf.indexOf(sep);
  while (pos !== -1) {
    const partStart = pos + sep.length;
    if (bodyBuf[partStart] === 0x2D && bodyBuf[partStart + 1] === 0x2D) break; // closing --
    const nextPos = bodyBuf.indexOf(sep, partStart);
    if (nextPos === -1) break;

    const headerEnd = bodyBuf.indexOf(Buffer.from('\r\n\r\n'), partStart);
    if (headerEnd !== -1 && headerEnd < nextPos) {
      const headerText = bodyBuf.slice(partStart, headerEnd).toString('utf8');
      let dataEnd = nextPos;
      if (bodyBuf[dataEnd - 2] === 0x0D && bodyBuf[dataEnd - 1] === 0x0A) {
        dataEnd -= 2;
      }
      const partBuf = bodyBuf.slice(headerEnd + 4, dataEnd);
      const mime = detectImageMime(partBuf);
      if (mime) {
        const fnMatch = /filename="([^"]+)"/i.exec(headerText);
        images.push({
          buffer: partBuf,
          mime,
          filename: fnMatch ? fnMatch[1] : `phone_${Date.now()}.png`
        });
      }
    }
    pos = nextPos;
  }
  return images;
}

function buildMobileUploadHtml(token) {
  const safeToken = String(token || '').replace(/[^a-zA-Z0-9_-]/g, '');
  return `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>SnapJor Phone Sync</title>
  <style>
    :root { --bg: #0b1120; --card: #111827; --border: rgba(148,163,184,0.22); --accent: #38bdf8; --accent2: #6366f1; --ok: #22c55e; --err: #ef4444; }
    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: radial-gradient(circle at top, #172554, var(--bg) 60%); color: #f8fafc; min-height: 100vh; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 20px; }
    .card { width: 100%; max-width: 420px; background: rgba(17,24,39,0.88); backdrop-filter: blur(14px); border: 1px solid var(--border); border-radius: 22px; padding: 24px 20px; box-shadow: 0 20px 50px rgba(0,0,0,0.45); text-align: center; }
    .badge { display: inline-flex; align-items: center; gap: 6px; padding: 5px 12px; border-radius: 999px; background: rgba(34,197,94,0.14); color: #86efac; font-size: 12px; font-weight: 600; margin-bottom: 12px; }
    h1 { margin: 0 0 6px; font-size: 22px; letter-spacing: -0.02em; }
    p.sub { margin: 0 0 20px; font-size: 13.5px; color: #94a3b8; line-height: 1.5; }
    .upload-btn { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; width: 100%; padding: 26px 16px; border-radius: 16px; border: 2px dashed rgba(56,189,248,0.55); background: linear-gradient(135deg, rgba(56,189,248,0.12), rgba(99,102,241,0.14)); color: #f8fafc; font-size: 16px; font-weight: 700; cursor: pointer; transition: transform 0.12s ease, border-color 0.15s ease; }
    .upload-btn:active { transform: scale(0.98); }
    .upload-btn span.hint { font-size: 12px; font-weight: 500; color: #cbd5e1; }
    input[type=file] { display: none; }
    .cam-btn { display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; margin-top: 10px; padding: 13px 16px; border-radius: 14px; border: 1px solid var(--border); background: rgba(148,163,184,0.1); color: #e2e8f0; font-size: 14px; font-weight: 600; cursor: pointer; }
    .cam-btn:active { transform: scale(0.98); }
    .status { margin-top: 16px; min-height: 24px; font-size: 13.5px; font-weight: 600; }
    .status.ok { color: #4ade80; }
    .status.err { color: #f87171; }
    .status.busy { color: #38bdf8; }
    .thumbs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 16px; }
    .thumbs img { width: 100%; aspect-ratio: 1/1; object-fit: cover; border-radius: 10px; border: 1px solid var(--border); }
    .tip { margin-top: 16px; font-size: 12px; color: #94a3b8; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">● เชื่อมต่อ SnapJor บนคอมแล้ว</div>
    <h1>📱 SnapJor Phone Sync</h1>
    <p class="sub">เลือกรูปหรือถ่ายภาพจากมือถือ ส่งเด้งขึ้น SnapJor บนคอมพิวเตอร์ได้ทันที</p>
    <label class="upload-btn" for="file-input">
      <span style="font-size:34px;">🖼️</span>
      <span>เลือกรูปจากเครื่องส่งเข้า SnapJor</span>
      <span class="hint">เลือกทีเดียวหลายรูปได้ (PNG / JPG / HEIC)</span>
    </label>
    <label class="cam-btn" for="cam-input">
      <span>📷</span>
      <span>ถ่ายรูปใหม่ส่งเข้า SnapJor ทันที</span>
    </label>
    <input id="file-input" type="file" accept="image/*" multiple />
    <input id="cam-input" type="file" accept="image/*" capture="environment" />
    <div id="status" class="status"></div>
    <div id="thumbs" class="thumbs"></div>
    <div class="tip">
      💡 ใช้ได้ทั้ง iPhone และ Android ไม่ต้องลงแอปเพิ่ม • แนะนำกด <strong>เพิ่มไปยังหน้าจอโฮม</strong> เพื่อเปิดส่งรูปครั้งต่อไปในแตะเดียว
    </div>
  </div>
  <script>
    const TOKEN = ${JSON.stringify(safeToken)};
    const input = document.getElementById('file-input');
    const camInput = document.getElementById('cam-input');
    const statusEl = document.getElementById('status');
    const thumbsEl = document.getElementById('thumbs');

    async function convertToPngBlob(file) {
      if (file.type === 'image/png' || file.type === 'image/jpeg' || file.type === 'image/webp') {
        return file;
      }
      // Convert HEIC / other browser-decodable formats to PNG via canvas
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      canvas.getContext('2d').drawImage(bitmap, 0, 0);
      return await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    }

    async function handleFiles(fileList, sourceEl) {
      const files = Array.from(fileList || []);
      if (!files.length) return;
      statusEl.className = 'status busy';
      statusEl.textContent = '⏳ กำลังส่ง ' + files.length + ' รูปเข้า SnapJor...';
      let sent = 0;
      for (const file of files) {
        try {
          const payload = await convertToPngBlob(file);
          const res = await fetch('/upload?token=' + encodeURIComponent(TOKEN), {
            method: 'POST',
            headers: {
              'Content-Type': payload.type || 'image/png',
              'X-SnapJor-Filename': encodeURIComponent(file.name || 'phone.png')
            },
            body: payload
          });
          const data = await res.json();
          if (!res.ok || !data.ok) throw new Error(data.error || 'Upload failed');
          sent++;
          const img = document.createElement('img');
          img.src = URL.createObjectURL(payload);
          thumbsEl.prepend(img);
        } catch (err) {
          statusEl.className = 'status err';
          statusEl.textContent = '❌ ส่งไม่สำเร็จ: ' + err.message;
          return;
        }
      }
      statusEl.className = 'status ok';
      statusEl.textContent = '✅ ส่งสำเร็จ ' + sent + ' รูป! เด้งขึ้นบน SnapJor แล้ว';
      if (sourceEl) sourceEl.value = '';
    }

    input.addEventListener('change', () => handleFiles(input.files, input));
    camInput.addEventListener('change', () => handleFiles(camInput.files, camInput));
  </script>
</body>
</html>`;
}

class PhoneSyncServer {
  constructor(options = {}) {
    this.port = options.port || 47890;
    this.token = options.token || generateToken();
    this.preferredIp = options.preferredIp || '';
    this.onImageReceived = typeof options.onImageReceived === 'function' ? options.onImageReceived : () => {};
    this.convertBufferToDataUrl = typeof options.convertBufferToDataUrl === 'function'
      ? options.convertBufferToDataUrl
      : (buf, mime) => `data:${mime || 'image/png'};base64,${buf.toString('base64')}`;
    this.server = null;
    this.running = false;
    this.receivedCount = 0;
    this.lastReceivedAt = null;
  }

  getActiveIp() {
    const addrs = getLocalLanAddresses();
    if (this.preferredIp && addrs.some(a => a.ip === this.preferredIp)) {
      return this.preferredIp;
    }
    return addrs.length ? addrs[0].ip : '127.0.0.1';
  }

  getStatus() {
    const addresses = getLocalLanAddresses();
    const ip = this.getActiveIp();
    const baseUrl = `http://${ip}:${this.port}`;
    return {
      running: this.running,
      ip,
      port: this.port,
      token: this.token,
      addresses,
      webUrl: `${baseUrl}/?token=${encodeURIComponent(this.token)}`,
      uploadUrl: `${baseUrl}/upload?token=${encodeURIComponent(this.token)}`,
      receivedCount: this.receivedCount,
      lastReceivedAt: this.lastReceivedAt
    };
  }

  setToken(newToken) {
    this.token = newToken || generateToken();
    return this.token;
  }

  setPreferredIp(ip) {
    this.preferredIp = ip || '';
  }

  verifyToken(req, parsedUrl) {
    const qToken = parsedUrl.searchParams.get('token') || '';
    const hToken = req.headers['x-snapjor-token'] || '';
    const auth = req.headers['authorization'] || '';
    const bToken = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : '';
    const supplied = String(qToken || hToken || bToken).trim();
    return supplied.length > 0 && supplied === this.token;
  }

  handleRequest(req, res) {
    let parsedUrl;
    try {
      parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    } catch (_) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: 'Bad URL' }));
      return;
    }

    const pathname = parsedUrl.pathname;

    // Health check
    if (req.method === 'GET' && pathname === '/ping') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, app: 'SnapJor', running: this.running }));
      return;
    }

    // Mobile upload webpage
    if (req.method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
      if (!this.verifyToken(req, parsedUrl)) {
        res.writeHead(403, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<html><body style="font-family:sans-serif;background:#0b1120;color:#f8fafc;display:flex;align-items:center;justify-content:center;height:100vh;text-align:center;padding:20px;"><div><h2>🔒 รหัสเชื่อมต่อไม่ถูกต้องหรือหมดอายุ</h2><p style="color:#94a3b8;">กรุณาสแกน QR Code ใหม่จากหน้าต่าง 📱 Phone Sync ใน SnapJor บนคอมพิวเตอร์</p></div></body></html>');
        return;
      }
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store'
      });
      res.end(buildMobileUploadHtml(this.token));
      return;
    }

    // Universal image upload endpoint (Raw binary / Multipart / JSON base64)
    if (req.method === 'POST' && pathname === '/upload') {
      if (!this.verifyToken(req, parsedUrl)) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'Invalid or missing token' }));
        return;
      }

      const chunks = [];
      let totalBytes = 0;
      let aborted = false;

      req.on('data', (chunk) => {
        if (aborted) return;
        totalBytes += chunk.length;
        if (totalBytes > MAX_UPLOAD_BYTES) {
          aborted = true;
          res.writeHead(413, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: 'Image too large (max 25 MB)' }));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });

      req.on('end', () => {
        if (aborted) return;
        try {
          const bodyBuf = Buffer.concat(chunks);
          const contentType = String(req.headers['content-type'] || '').toLowerCase();
          const sourceIp = (req.socket && req.socket.remoteAddress || '').replace(/^::ffff:/, '');
          const headerFilename = req.headers['x-snapjor-filename']
            ? decodeURIComponent(String(req.headers['x-snapjor-filename']))
            : `phone_${Date.now()}.png`;

          let extracted = [];

          if (contentType.includes('multipart/form-data')) {
            extracted = extractMultipartImages(bodyBuf, req.headers['content-type']);
          } else if (contentType.includes('application/json')) {
            const parsed = JSON.parse(bodyBuf.toString('utf8'));
            const rawStr = parsed.image || parsed.dataUrl || parsed.base64 || '';
            if (typeof rawStr === 'string' && rawStr.length > 32) {
              const cleaned = rawStr.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
              const imgBuf = Buffer.from(cleaned, 'base64');
              const mime = detectImageMime(imgBuf);
              if (mime) {
                extracted.push({ buffer: imgBuf, mime, filename: parsed.filename || headerFilename });
              }
            }
          } else {
            // Raw binary body (iPhone Shortcuts "Request Body: File" sends this directly!)
            const mime = detectImageMime(bodyBuf);
            if (mime) {
              extracted.push({ buffer: bodyBuf, mime, filename: headerFilename });
            } else {
              // Fallback: maybe Shortcuts sent base64 text directly
              const maybeText = bodyBuf.toString('utf8').trim();
              if (maybeText.length > 32 && /^[A-Za-z0-9+/=\r\n]+$/.test(maybeText.slice(0, 128))) {
                const decoded = Buffer.from(maybeText.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, ''), 'base64');
                const decodedMime = detectImageMime(decoded);
                if (decodedMime) {
                  extracted.push({ buffer: decoded, mime: decodedMime, filename: headerFilename });
                }
              }
            }
          }

          if (!extracted.length) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: 'No valid image found (supported: PNG, JPG, WEBP)' }));
            return;
          }

          for (const item of extracted) {
            const dataUrl = this.convertBufferToDataUrl(item.buffer, item.mime);
            if (!dataUrl) continue;
            this.receivedCount++;
            this.lastReceivedAt = Date.now();
            this.onImageReceived({
              dataUrl,
              filename: item.filename,
              sourceIp,
              sizeBytes: item.buffer.length
            });
          }

          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, received: extracted.length }));
        } catch (err) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: err.message || 'Server error' }));
        }
      });
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'Not found' }));
  }

  start(preferredPort) {
    if (this.running && this.server) {
      return Promise.resolve(this.getStatus());
    }
    const basePort = preferredPort || this.port || 47890;
    return new Promise((resolve, reject) => {
      const tryListen = (portAttempt, retriesLeft) => {
        const srv = http.createServer((req, res) => this.handleRequest(req, res));
        srv.once('error', (err) => {
          if (err.code === 'EADDRINUSE' && retriesLeft > 0) {
            tryListen(portAttempt + 1, retriesLeft - 1);
          } else {
            reject(err);
          }
        });
        srv.listen(portAttempt, '0.0.0.0', () => {
          this.server = srv;
          this.port = portAttempt;
          this.running = true;
          resolve(this.getStatus());
        });
      };
      tryListen(basePort, 10);
    });
  }

  stop() {
    if (!this.server) {
      this.running = false;
      return Promise.resolve(this.getStatus());
    }
    return new Promise((resolve) => {
      const srv = this.server;
      this.server = null;
      this.running = false;
      srv.close(() => resolve(this.getStatus()));
    });
  }
}

module.exports = {
  PhoneSyncServer,
  getLocalLanAddresses,
  generateToken,
  detectImageMime,
  extractMultipartImages
};
