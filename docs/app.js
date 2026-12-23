/**
 * SnapJor Download Portal — Multi-Version GitHub Sync, Dark/Light & TH/EN
 */
(function () {
  'use strict';

  const REPO = 'wiraphong-work/SnapJor';
  const RELEASES_API = `https://api.github.com/repos/${REPO}/releases?per_page=30`;
  const VERSION_JSON_URL = `https://raw.githubusercontent.com/${REPO}/main/version.json`;
  const CACHE_KEY = 'snapjor_web_releases_cache_v2';
  const CACHE_TTL_MS = 5 * 60 * 1000;

  // Offline / rate-limit fallback snapshot (auto-overridden by live GitHub Releases + version.json)
  const FALLBACK_RELEASES = [
    {
      version: '2.3.2',
      releaseDate: '2026-12-23',
      sizeMb: 110.6,
      portableSizeMb: 151.2,
      downloads: 0,
      assetName: 'SnapJor-Setup-v2.3.2.exe',
      portableAssetName: 'SnapJor-v2.3.2-win64.zip',
      downloadUrl: `https://github.com/${REPO}/releases/download/v2.3.2/SnapJor-Setup-v2.3.2.exe`,
      portableDownloadUrl: `https://github.com/${REPO}/releases/download/v2.3.2/SnapJor-v2.3.2-win64.zip`,
      releaseUrl: `https://github.com/${REPO}/releases/tag/v2.3.2`,
      sha256: '5b7c31d38b76ee0589e23db5e3dad4b2398a757acbe581c09d645e0995a3ab16',
      notesTh: [
        '🧩 แก้แคปหน้าจอยาวแล้วภาพต่อซ้ำ/ทับซ้อนบนเว็บที่มี Sidebar (Issue #18)',
        '🇹🇭 ชื่อหน้าต่างภาษาไทยในแถบตอนแคปแสดงถูกต้อง ไม่เป็นอักษรประหลาด (Issue #20)',
        '📋 หน้าอัปเดตแสดงเฉพาะรายการของเวอร์ชันล่าสุด ไม่ปนกับเวอร์ชันเก่า (Issue #19)'
      ],
      notesEn: [
        'Fixed repeated and overlapping content in vertical scrolling capture on pages with a fixed sidebar (Issue #18).',
        'Thai window titles now display correctly in the capture HUD (Issue #20).',
        'The updater now lists only the changes in the latest version (Issue #19).'
      ]
    },
    {
      version: '2.3.1',
      releaseDate: '2026-12-21',
      sizeMb: 110.6,
      portableSizeMb: 151.2,
      downloads: 0,
      assetName: 'SnapJor-Setup-v2.3.1.exe',
      portableAssetName: 'SnapJor-v2.3.1-win64.zip',
      downloadUrl: `https://github.com/${REPO}/releases/download/v2.3.1/SnapJor-Setup-v2.3.1.exe`,
      portableDownloadUrl: `https://github.com/${REPO}/releases/download/v2.3.1/SnapJor-v2.3.1-win64.zip`,
      releaseUrl: `https://github.com/${REPO}/releases/tag/v2.3.1`,
      sha256: 'befec065e23688a85b2e42c27e6c8a00a5528103d8bce553d11a60065ed92d83',
      notesTh: [
        '⌨️ แก้ปัญหาตั้งคีย์ลัด PrintScreen / Fn + PrtSc บนคีย์บอร์ด mechanical (Issue #17): รองรับการบันทึกปุ่ม PrintScreen ผ่าน keyup และระงับ Global Shortcut ชั่วคราวระหว่างเปิดหน้าตั้งค่าคีย์ลัด',
        '💡 เพิ่มคำแนะนำในหน้าตั้งค่าและแจ้งเตือนเมื่อ Windows ดึงปุ่ม PrintScreen ไปใช้ก่อน (Windows Settings > Accessibility > Keyboard)'
      ],
      notesEn: [
        'Fixed PrintScreen / Fn + PrtSc hotkey recording on compact mechanical keyboards (Issue #17): now captures PrintScreen via keyup and pauses global shortcuts while the Hotkey Settings modal is open.',
        'Added in-app tip and toast warning when Windows intercepts PrintScreen first (Windows Settings > Accessibility > Keyboard).'
      ]
    },
    {
      version: '2.3.0',
      releaseDate: '2026-12-19',
      sizeMb: 110.6,
      portableSizeMb: 151.2,
      downloads: 0,
      assetName: 'SnapJor-Setup-v2.3.0.exe',
      portableAssetName: 'SnapJor-v2.3.0-win64.zip',
      downloadUrl: `https://github.com/${REPO}/releases/download/v2.3.0/SnapJor-Setup-v2.3.0.exe`,
      portableDownloadUrl: `https://github.com/${REPO}/releases/download/v2.3.0/SnapJor-v2.3.0-win64.zip`,
      releaseUrl: `https://github.com/${REPO}/releases/tag/v2.3.0`,
      sha256: '1893e5f99fd1a5bd991f1af7fef107a59c97b0a3b12e2782eb1f12071a5503a9',
      notesTh: [
        '📱 ฟีเจอร์ใหม่ Phone Sync (Wi-Fi Local Receiver + QR Code): สแกน QR Code ด้วยกล้อง iPhone หรือ Android เพื่อส่งภาพแคปหน้าจอหรือถ่ายรูปใหม่เด้งเข้า SnapJor Editor บนคอมทันทีพร้อมคัดลอกลงคลิปบอร์ด',
        '⚡ ไม่ต้องลงแอปเสริม ข้อมูลวิ่งเฉพาะในวง Wi-Fi เดียวกัน พร้อมรองรับยิงตรงผ่าน Apple Shortcuts / Android'
      ],
      notesEn: [
        'New Phone Sync (Wi-Fi Local Receiver + QR Code): Scan the QR code with iPhone or Android camera to upload screenshots or take photos straight into SnapJor Editor with instant clipboard copy.',
        'Zero extra apps required; transfers stay strictly on your local Wi-Fi network, with direct /upload API support for Apple Shortcuts and Android.'
      ]
    },
    {
      version: '2.2.1',
      releaseDate: '2026-12-19',
      sizeMb: 151.3,
      downloads: 0,
      assetName: 'SnapJor-v2.2.1-win64.zip',
      downloadUrl: `https://github.com/${REPO}/releases/download/v2.2.1/SnapJor-v2.2.1-win64.zip`,
      releaseUrl: `https://github.com/${REPO}/releases/tag/v2.2.1`,
      sha256: 'c3dfaaca9437b555968792cabe9f32b257285492c76ea69cf3a1d414930a459f',
      notesTh: [
        '🛠️ แก้บัคเล็กน้อยและเก็บรายละเอียดหลัง v2.2.0: Flush คิวบันทึกก่อนสลับรูปใน History ป้องกันงานแก้ล่าสุดหาย',
        '🎯 เผื่อขอบปุ่มหมุน ↻ บนมือชี้/เคอร์เซอร์ไม่ให้เบียดขอบแคนวาส และลบโค้ดตกค้างที่ไม่ได้ใช้งาน',
        '🔗 แก้ลิงก์ Rollback เวอร์ชันเก่าใน version.json ให้ชี้มาที่ Repo SnapJor ทั้งหมด'
      ],
      notesEn: [
        'Minor bug fixes & polish after v2.2.0: Flush pending History save queue before switching images so recent edits are never lost.',
        'Expanded selected bounds for cursor/hand rotate handle and removed leftover dead code.',
        'Updated legacy rollback URLs in version.json to point to the SnapJor repository.'
      ]
    },
    {
      version: '2.2.0',
      releaseDate: '2026-12-19',
      sizeMb: 151.3,
      downloads: 0,
      assetName: 'SnapJor-v2.2.0-win64.zip',
      downloadUrl: `https://github.com/${REPO}/releases/download/v2.2.0/SnapJor-v2.2.0-win64.zip`,
      releaseUrl: `https://github.com/${REPO}/releases/tag/v2.2.0`,
      sha256: 'a6b5373618ad0027f00bf7c08c4701789a03f43a2e170f94dc7110ecf3a98182',
      notesTh: [
        '👆 เพิ่มหัวลูกศรแบบเคอร์เซอร์เมาส์และมือชี้สไตล์อิโมจิ (เปลี่ยนสี/หมุน 360°/คลิกวางขนาดเท่ากัน, Issue #16)',
        '✂️ แก้ปัญหาครอปรูปที่วางแล้วกดคัดลอกไม่กลับเป็นขนาดต้นฉบับ (Issue #15)',
        '🖥️ แก้ปัญหาแคป 2 จอ Mixed-DPI จอใหญ่ไม่โดนตัดขนาดเท่าจอเล็ก (Issue #14)',
        '⚡ ปรับ Auto-Scroll ให้นุ่มนวลขึ้น + อัปเกรด Lazy-Load History ลดอาการหน่วงเมื่อภาพสะสมเยอะ + เพิ่มเมนูสร้างไอคอน Desktop / ปักหมุด Taskbar ใน System Tray'
      ],
      notesEn: [
        'Mouse Cursor & Emoji Pointing Hand Arrow Styles (Issue #16): 1-click uniform stamping, 360° rotate handle, full color customization, and toolbar Size slider.',
        'Crop Pasted Image Fix (Issue #15): Physically crops pasted image layers so Copy/Export preserves the cropped region.',
        'Dual-Monitor Mixed-DPI Capture Fix (Issue #14): Double-pass bounds enforcement prevents large-monitor capture clipping.',
        'Smoother Auto-Scroll, Lazy-Load History thumbnails, System Tray Desktop/Taskbar shortcuts, and Automated Regression Test Suite.'
      ]
    },
    {
      version: '2.1.2',
      releaseDate: '2026-12-12',
      sizeMb: 151.3,
      downloads: 0,
      assetName: 'SnapJor-v2.1.2-win64.zip',
      downloadUrl: `https://github.com/${REPO}/releases/download/v2.1.2/SnapJor-v2.1.2-win64.zip`,
      releaseUrl: `https://github.com/${REPO}/releases/tag/v2.1.2`,
      sha256: 'de3d3433f6844a337d09a9aaeb0d3a630c6400f7414df032429919ed69a3b84c',
      notesTh: [
        '🚀 แก้ปัญหาเปิดเครื่องใหม่แล้ว SnapJor ไม่รันอัตโนมัติ (Auto-Start Migration): ลงทะเบียนสิทธิ์เปิดพร้อม Windows ใหม่ในชื่อ SnapJor ให้อัตโนมัติสำหรับเครื่องที่ย้าย/อัปเกรดมาจาก SnapFlow หรือ SnagitStudio และเคารพการตั้งค่าเปิด-ปิดของผู้ใช้'
      ],
      notesEn: [
        'Windows Auto-Start Migration Fix: Automatically migrates and registers Windows startup under SnapJor for users upgrading from legacy SnapFlow or SnagitStudio builds while respecting explicit user toggle choices.'
      ]
    },
    {
      version: '2.1.1',
      releaseDate: '2026-12-11',
      sizeMb: 151.3,
      downloads: 0,
      assetName: 'SnapJor-v2.1.1-win64.zip',
      downloadUrl: `https://github.com/${REPO}/releases/download/v2.1.1/SnapJor-v2.1.1-win64.zip`,
      releaseUrl: `https://github.com/${REPO}/releases/tag/v2.1.1`,
      sha256: '23149cb8dac5fbd2fe5314a03f3f0070f1d29fa5628640f83b5763645ac0fe4d',
      notesTh: [
        '📝 Text Tool Pro (Issue #13) & Copy ทั้งกรอบ: ขยายกรอบข้อความได้ 8 ทิศ + ลากมุมขวาล่างขณะพิมพ์, Enter ขึ้นบรรทัดใหม่ (Ctrl+Enter เสร็จ), คัดลอกเฉพาะข้อความในกล่องพิมพ์ และคลิก Focus กรอบ Text/Callout/รูปทรง กด Ctrl+C → Ctrl+V หรือ Ctrl+D ทำสำเนาทั้งกรอบได้ทันที',
        '📋 คลิกขวาแล้ว Copy ได้ทุกจุด (Issue #12): เพิ่มเมนูคลิกขวาบนหน้าต่างปักหมุดลอยหน้าจอ (Ctrl+P) และบนผืนผ้าใบสำหรับ Copy รูปภาพ / Copy กรอบที่เลือก / ทำสำเนา / Copy เฉพาะตัวอักษร',
        '🛡️ ปรับปรุง Auto-Updater ถาวร: ล้างแคช CDN (?cb=...) อัตโนมัติและดึงแพ็กเกจเวอร์ชันตรงจาก vX.Y.Z.zip ป้องกันปัญหา SHA-256 mismatch'
      ],
      notesEn: [
        'Text Tool Pro (Issue #13) & Copy Whole Frame: 8-point & live corner resizable text box, Enter for newline (Ctrl+Enter to finish), inline Copy Text button, and Ctrl+C -> Ctrl+V / Ctrl+D to duplicate any focused Text/Callout/Shape frame.',
        'Right-Click Copy Everywhere (Issue #12): Right-click context menu on pinned floating windows (Ctrl+P) and canvas objects for Copy Image, Copy Frame, Duplicate, and Copy Text Only.',
        'Permanent Auto-Updater CDN Fix: Cache-busted manifest/zip fetching with immutable versioned vX.Y.Z.zip downloads to prevent SHA-256 mismatch errors.'
      ]
    },
    {
      version: '2.1.0',
      releaseDate: '2026-12-10',
      sizeMb: 151.3,
      downloads: 0,
      assetName: 'SnapJor-v2.1.0-win64.zip',
      downloadUrl: `https://github.com/${REPO}/releases/download/v2.1.0/SnapJor-v2.1.0-win64.zip`,
      releaseUrl: `https://github.com/${REPO}/releases/tag/v2.1.0`,
      sha256: '9c4ff981a13479a1942bebbac5a320107fe7c9f668e037e9ce9a5035b5617bdf',
      notesTh: [
        '🔢 อัปเกรดแสตมป์ลำดับ 1,2,3 (Issue #11): รองรับขนาดเล็ก 1px, ย่อขยายได้, 4 รูปทรงพร้อมทรงหยดน้ำชี้จุด 360° (Teardrop Pointer) และปรับสีตัวเลขดำ/ขาวอัตโนมัติ',
        '✨ เพิ่มเครื่องมือสติกเกอร์/แสตมป์ E (Issue #7): แปะ QA Badge (OK/BUG/PASS/FIX) และ Emoji หมุน/ย่อขยายได้ + เมนู 📄 ใหม่ สร้างภาพเปล่าโปร่งใส / New from Clipboard (Issue #9)',
        '🎨 จัดแต่งโปรระดับ Snagit: คลิกโฟกัสรูปใด Copy เฉพาะรูปนั้น (พร้อมคลิกขวาเคลียร์เลือก/วาง/เปลี่ยนสีพื้นหลัง+Gradient 18 แบบ), บันทึกเลเยอร์ถาวรข้าม Restart (.project.json), ล็อก Zoom + แถบ Scrollbar ซ้าย-ขวา (Issue #8), กด Esc ยกเลิกแคปทันทีและไม่เด้ง Editor เมื่อยกเลิก (Issue #10) + คลิกขวาตั้ง Default Tool'
      ],
      notesEn: [
        'Step Counter Pro (Issue #11): Tiny 1px scale, resize handle, 4 badge styles including seamless 360° Teardrop Pointer with auto-contrast numbers.',
        'Stickers & Stamps Tool (Issue #7) & New Blank / From Clipboard Menu (Issue #9) with transparent default canvas and full movable layers.',
        'Single-Layer Copy & Selection Clear, Right-click Paste + 18 Solid/Gradient Backgrounds, Persistent .project.json layers across restarts, Canvas Scrollbars + Locked Zoom (Issue #8), Global Esc snip cancel staying on source window (Issue #10), Right-click Default Tool, plus rAF & Blur Performance + Security hardening.'
      ]
    },
    {
      version: '2.0.0',
      releaseDate: '2026-12-09',
      sizeMb: 151.7,
      downloads: 0,
      assetName: 'SnapJor-v2.0.0-win64.zip',
      downloadUrl: `https://github.com/${REPO}/releases/download/v2.0.0/SnapJor-v2.0.0-win64.zip`,
      releaseUrl: `https://github.com/${REPO}/releases/tag/v2.0.0`,
      sha256: '2fc48947d576860e3f6b89b79fdbd5ac4ca6b7c399b4b70c69a29f2d66c7833a',
      notesTh: [
        '🚀 เปิดตัวแบรนด์ใหม่ SnapJor v2.0.0 อย่างเป็นทางการ (พร้อมเว็บ https://snapjor.work และโฟลเดอร์ข้อมูล %APPDATA%\\SnapJor)',
        '📋 คลิกขวาคัดลอกรูปภาพได้ทันที (Issue #6): คลิกขวาได้ทั้งบนรูปใน Editor และการ์ดรูปในแถบ History / คลังภาพ',
        '🛡️ Auto-Migration ไร้ข้อมูลสูญหาย + อัปเกรด Built-in MCP เป็น snapjor (14 Tools)'
      ],
      notesEn: [
        'Official SnapJor v2.0.0 rebrand & launch (new domain https://snapjor.work and clean %APPDATA%\\SnapJor user data directory).',
        'Right-Click Context Menu (Issue #6): Right-click on the Editor canvas or any History/Library thumbnail to Copy, Save, Pin, Float, or Delete in 1 click.',
        'Zero-data-loss Auto-Migration from SnapFlow & Built-in MCP upgraded to snapjor (14 tools).'
      ]
    },
    {
      version: '1.2.12',
      releaseDate: '2026-12-04',
      sizeMb: 151.7,
      downloads: 2,
      assetName: 'SnapFlow-v1.2.12-win64.zip',
      downloadUrl: `https://github.com/${REPO}/releases/download/v1.2.12/SnapFlow-v1.2.12-win64.zip`,
      releaseUrl: `https://github.com/${REPO}/releases/tag/v1.2.12`,
      sha256: 'b211c153cbd82b9e6a17799bfc7cf2754c489ef3383eedc3ed005eb2137c5404',
      notesTh: [
        '✨ รีแบรนด์เป็น SnapJor 100% เต็มรูปแบบ: ย้ายโฟลเดอร์ข้อมูลเป็น %APPDATA%\\SnapJor พร้อมระบบ Auto-Migration ย้ายประวัติภาพและหมุดปักจากเวอร์ชันเดิมให้อัตโนมัติโดยข้อมูลไม่หาย',
        '🧹 ปรับ API ภายใน (window.snapjorAPI), คลาส, ชื่อไฟล์ส่งออก และเอกสารทั้งหมดเป็น SnapJor ล้วน',
        '🌐 เปิดตัวหน้าเว็บดาวน์โหลด SnapJor อย่างเป็นทางการ (รองรับ Dark/Light + TH/EN และโหลดได้ทุกเวอร์ชัน)'
      ],
      notesEn: [
        '100% pure SnapJor branding & %APPDATA%\\SnapJor user data directory with automatic zero-data-loss migration for existing users.',
        'Renamed internal APIs (window.snapjorAPI), classes, exported filenames, and docs cleanly to SnapJor.',
        'Launched official SnapJor single-page download portal (Dark/Light + TH/EN + multi-version archive).'
      ]
    },
    {
      version: '1.2.11',
      releaseDate: '2026-12-03',
      sizeMb: 151.7,
      downloads: 1,
      assetName: 'SnapFlow-v1.2.11-win64.zip',
      downloadUrl: `https://github.com/${REPO}/releases/download/v1.2.11/SnapFlow-v1.2.11-win64.zip`,
      releaseUrl: `https://github.com/${REPO}/releases/tag/v1.2.11`,
      sha256: '83170473d524af557c76b9d76f7681a47819b91242f34b3b7898594f11a78a99',
      notesTh: [
        '🖥️ ลากแคปข้าม 2 จอ (จอ 1 ↔ จอ 2) บน Mixed-DPI ได้แล้ว! คงความคมชัด 1:1 Native Resolution แยก 1 Overlay ต่อ 1 จอ พร้อมต่อภาพข้ามจอไร้รอยต่อ',
        '🎉 เด้งหน้า Editor + Popup แจ้งอัปเดตเสร็จอัตโนมัติ (แสดง vเดิม → vใหม่) แม้เปิดโปรแกรมแบบซ่อน (--hidden)'
      ],
      notesEn: [
        'Cross-Monitor Drag Capture on Mixed-DPI (Monitor 1 ↔ Monitor 2) with 1:1 per-display overlays and seamless stitching.',
        'Auto-Open Editor + Post-Update Celebration Popup after updating or rolling back, even on --hidden autostart machines.'
      ]
    },
    {
      version: '1.2.10',
      releaseDate: '2026-12-03',
      sizeMb: 151.7,
      downloads: 1,
      assetName: 'SnapFlow-v1.2.10-win64.zip',
      downloadUrl: `https://github.com/${REPO}/releases/download/v1.2.10/SnapFlow-v1.2.10-win64.zip`,
      releaseUrl: `https://github.com/${REPO}/releases/tag/v1.2.10`,
      sha256: 'd73ae0c944851fcbe689519e5402f0c9ff4a8581677d0ca3c793f5bd09c6b8e0',
      notesTh: [
        '🖥️ แก้ปัญหาแคป 2 จอ Mixed-DPI ซ้อน/หด (100% + 150%) ด้วยสถาปัตยกรรม 1 Overlay Window แยกต่อ 1 จอ',
        '⚡ เร่งความเร็วตอนกด Ctrl+Q ขึ้นหลายเท่า ข้ามหน้าต่างค้าง (IsHungAppWindow) และลดดีเลย์เหลือ 30ms',
        '🤖 อัปเกรด Built-in MCP: ยิง GitHub Issue API แบบเงียบไม่เด้ง Browser ใหม่'
      ],
      notesEn: [
        'True per-display Mixed-DPI capture (100% + 150%) with zero Monitor 2 shrinking or overlap.',
        'Much faster Ctrl+Q capture launch (30ms settle delay, hung-window skipping).',
        'Silent non-interactive auth for snapjor_create_github_issue MCP tool.'
      ]
    },
    {
      version: '1.2.9',
      releaseDate: '2026-12-03',
      sizeMb: 151.7,
      downloads: 1,
      assetName: 'SnapFlow-v1.2.9-win64.zip',
      downloadUrl: `https://github.com/${REPO}/releases/download/v1.2.9/SnapFlow-v1.2.9-win64.zip`,
      releaseUrl: `https://github.com/${REPO}/releases/tag/v1.2.9`,
      sha256: 'a7195260ea564e9082c55539b159a26320218497be4e242d2d4f21da27fbd7c9',
      notesTh: [
        '🎯 Smart Auto-Detect & 1-Click Capture: ชี้เมาส์จับกรอบหน้าต่างอัตโนมัติ คลิก 1 ทีแคปทันที หรือกดค้างลากอิสระ',
        '🤖 Built-in AI / MCP (14 Tools ไม่ต้องลง Node.js เพิ่ม): เชื่อม Antigravity / Claude Desktop / Cursor ใน 1 คลิก'
      ],
      notesEn: [
        'Smart Auto-Detect & 1-Click Capture (Win32 DWM bounds).',
        'Zero-dependency Built-in AI / MCP Server with 14 tools and 1-click client setup.'
      ]
    },
    {
      version: '1.2.8',
      releaseDate: '2026-12-03',
      sizeMb: 151.6,
      downloads: 1,
      assetName: 'SnapFlow-v1.2.8-win64.zip',
      downloadUrl: `https://github.com/${REPO}/releases/download/v1.2.8/SnapFlow-v1.2.8-win64.zip`,
      releaseUrl: `https://github.com/${REPO}/releases/tag/v1.2.8`,
      sha256: 'a4b2427d84ba67412a9010f00666126ce469e68686688852dda54875f42dc5c2',
      notesTh: [
        '📌 ปักหมุดภาพใน History & Library ให้อยู่อันแรกเสมอ พร้อมแท็บกรองปักหมุด',
        '🪟 แยกปุ่มลอยหน้าจอ (Float on Top — Ctrl+P) ชัดเจน'
      ],
      notesEn: [
        'Pin to First in Captures History & Library with persistent amber badge and filter tab.',
        'Dedicated Float on Top (Ctrl+P) top toolbar action.'
      ]
    },
    {
      version: '1.2.7',
      releaseDate: '2026-12-03',
      sizeMb: 151.6,
      downloads: 1,
      assetName: 'SnapFlow-v1.2.7-win64.zip',
      downloadUrl: `https://github.com/${REPO}/releases/download/v1.2.7/SnapFlow-v1.2.7-win64.zip`,
      releaseUrl: `https://github.com/${REPO}/releases/tag/v1.2.7`,
      sha256: '70a832ae24628b89ad1aa5f2f7f9da20b1634e4c5c6a1cb31593cad65b6f22f6',
      notesTh: [
        '📌 Pin Image: ปักหมุดภาพลอยทับหน้าจอตลอดเวลา ลากข้ามจอ ซูมและปรับความโปร่งใสได้',
        'Quick Bar เลื่อนสุดขอบจอและลากข้ามจอ 2/3 ได้อิสระ'
      ],
      notesEn: [
        'Pin Image always-on-top floating windows with zoom and opacity controls.',
        'Multi-monitor Quick Bar full-edge dragging.'
      ]
    },
    {
      version: '1.2.6',
      releaseDate: '2026-12-02',
      sizeMb: 151.6,
      downloads: 3,
      assetName: 'SnapFlow-v1.2.6-win64.zip',
      downloadUrl: `https://github.com/${REPO}/releases/download/v1.2.6/SnapFlow-v1.2.6-win64.zip`,
      releaseUrl: `https://github.com/${REPO}/releases/tag/v1.2.6`,
      sha256: '1c26ea9c5f40ca54a0c9b079f43c9bb380a1ebf4b894665610e12cb997cabbcb',
      notesTh: ['🛡️ Security Hardening: SHA-256 Updater + URL Allowlist, Electron Sandbox & CSP'],
      notesEn: ['Security Hardening: SHA-256 Updater, URL Allowlist, Electron Sandbox & strict CSP.']
    },
    {
      version: '1.2.5',
      releaseDate: '2026-12-02',
      sizeMb: 151.6,
      downloads: 1,
      assetName: 'SnapFlow-v1.2.5-win64.zip',
      downloadUrl: `https://github.com/${REPO}/releases/download/v1.2.5/SnapFlow-v1.2.5-win64.zip`,
      releaseUrl: `https://github.com/${REPO}/releases/tag/v1.2.5`,
      sha256: '69e0ee0bee589dba2aeae278cd1e6c5455ddfbed2530f908696b12b0cfa9c0f3',
      notesTh: ['✨ Popup แสดงรายการอัปเดตใหม่ (What\'s New), เส้นประตอนลาก Blur และแก้ Undo หลัง Crop/Cut Out'],
      notesEn: ['What\'s New popup, Blur dashed preview guide, and Undo fixes after Crop/Cut Out.']
    },
    {
      version: '1.2.4',
      releaseDate: '2026-12-02',
      sizeMb: 151.6,
      downloads: 1,
      assetName: 'SnapFlow-v1.2.4-win64.zip',
      downloadUrl: `https://github.com/${REPO}/releases/download/v1.2.4/SnapFlow-v1.2.4-win64.zip`,
      releaseUrl: `https://github.com/${REPO}/releases/tag/v1.2.4`,
      sha256: '32ee7067eb3d0fba2882f9a20f63403554385dd760aa326de0c44785519e2430',
      notesTh: ['รองรับแคป 2 จอตามเมาส์, Undo Cut Out & Crop, เพิ่ม Blur Solid Mask และปุ่มแจ้ง Issue'],
      notesEn: ['Mouse-following 2-monitor capture, Undo for Cut Out & Crop, Blur Solid Mask.']
    },
    {
      version: '1.2.3',
      releaseDate: '2026-12-01',
      sizeMb: 151.6,
      downloads: 8,
      assetName: 'SnapFlow-v1.2.3-win64.zip',
      downloadUrl: `https://github.com/${REPO}/releases/download/v1.2.3/SnapFlow-v1.2.3-win64.zip`,
      releaseUrl: `https://github.com/${REPO}/releases/tag/v1.2.3`,
      sha256: 'd5a28325ce23fe11cf835a05ad1857136ced818ce1ab8b5b39c794bce2dd4c05',
      notesTh: ['รองรับ 2 ภาษา (TH/EN), คลังภาพ Grid + กรองวันที่, คีย์ลัด Ctrl+Z/Y ทุกภาษา'],
      notesEn: ['TH/EN language toggle, Grid History Library with date filters, layout-independent shortcuts.']
    },
    {
      version: '1.2.1',
      releaseDate: '2026-12-01',
      sizeMb: 151.6,
      downloads: 1,
      assetName: 'SnapFlow-v1.2.1-win64.zip',
      downloadUrl: `https://github.com/${REPO}/releases/download/v1.2.1/SnapFlow-v1.2.1-win64.zip`,
      releaseUrl: `https://github.com/${REPO}/releases/tag/v1.2.1`,
      sha256: '3abb0242598d5719848837d4fa48f045412a74e85e8e8f215c0dbd5940bb0eb8',
      notesTh: ['SnapJor v1.2.1 — รีแบรนด์เป็น SnapJor พร้อม Auto-Scroll, Panoramic และ GitHub Auto-Update'],
      notesEn: ['Initial SnapJor rebrand with Auto-Scroll, Panoramic capture, and GitHub Auto-Update.']
    }
  ];

  const I18N = {
    th: {
      'nav.features': 'ฟีเจอร์เด่น',
      'nav.versions': 'ทุกเวอร์ชัน',
      'nav.phoneSync': '📱 Phone Sync',
      'nav.quickstart': 'วิธีใช้งาน',
      'nav.faq': 'คำถามที่พบบ่อย',
      'nav.download': 'ดาวน์โหลด',
      'hero.portable': 'Windows 64-bit · ฟรี · ไม่ต้องติดตั้ง',
      'hero.title': 'แคปหน้าจอ ส่งภาพมือถือไว<br /><span class="gradient-text">พร้อม AI / MCP ในตัว</span>',
      'hero.subtitle': 'เครื่องมือแคปหน้าจอระดับโปรสำหรับ Windows — ชี้เมาส์จับกรอบอัตโนมัติ, ลากแคปข้าม 2 จอ Mixed-DPI คมชัด 1:1, Auto-Scroll, 📱 Phone Sync สแกน QR ส่งภาพจาก iPhone/Android เข้าคอมทันที และเชื่อมต่อ AI (Antigravity / Claude / Cursor) ได้ใน 1 คลิก',
      'hero.allVersionsBtn': '📦 เลือกโหลดเวอร์ชันอื่น',
      'stat.downloads': 'ยอดดาวน์โหลดรวม',
      'stat.phoneSync': '📱 Phone Sync',
      'stat.autodetect': 'Auto-Detect กรอบ',
      'stat.multimonitor': 'Mixed-DPI 1:1',
      'stat.mcp': 'Built-in AI / MCP',
      'stat.update': 'Hot-Patch อัปเดต',
      'ps.badge': '✨ ใหม่ใน v2.3.0 · 📱 Phone Sync',
      'ps.title': 'ส่งภาพจาก iPhone & Android เข้าคอมใน 3 วินาที — แค่สแกน QR Code',
      'ps.desc': 'ไม่ต้องต่อสาย USB ไม่ต้องส่งเข้า LINE ให้ภาพแตก และไม่ต้องลงแอปเสริมบนมือถือ! แค่กดเปิด 📱 Phone Sync ใน SnapJor แล้วใช้กล้องมือถือสแกน QR เพื่อเลือกรูปแคปหน้าจอหรือถ่ายรูปใหม่ส่งเด้งเข้า Editor บนคอมพร้อมคัดลอกลงคลิปบอร์ดทันที',
      'ps.step1.title': '1. ต่อ Wi-Fi เดียวกัน',
      'ps.step1.desc': 'คอมและมือถืออยู่ในวง Wi-Fi เดียวกัน',
      'ps.step2.title': '2. สแกน QR Code',
      'ps.step2.desc': 'ใช้กล้อง iPhone / Android ส่องได้เลย',
      'ps.step3.title': '3. เลือกรูปกดส่ง',
      'ps.step3.desc': 'ภาพเด้งเข้า SnapJor พร้อม Ctrl+V ทันที',
      'ps.pill1': '✅ ไม่ต้องลงแอปบนมือถือ',
      'ps.pill2': '🔒 วิ่งเฉพาะใน LAN ส่วนตัว',
      'ps.pill3': '🖼️ รองรับส่งหลายรูป + แปลง HEIC',
      'ps.cardTitle': 'สแกนครั้งเดียว ส่งภาพได้ทันที',
      'ps.cardSub': 'เลือกภาพแคปจากเครื่องหรือเปิดกล้องถ่ายรูปใหม่ ส่งตรงเข้าคอมด้วยความละเอียดเต็มผ่าน Wi-Fi',
      'feat.eyebrow': 'ทำไมต้อง SnapJor?',
      'feat.title': 'ครบทุกเครื่องมือแคปหน้าจอ ในไฟล์เดียว',
      'feat.desc': 'ออกแบบมาให้เปิดไว แคปจบ แต่งสวย และเชื่อมต่อ AI ได้ทันทีโดยไม่ต้องลงโปรแกรมเสริม',
      'feat.1.title': 'Smart Auto-Detect & คลิกเดียวแคป',
      'feat.1.desc': 'กด Ctrl+Q แล้วชี้เมาส์จับกรอบหน้าต่างหรือพาเนลย่อยอัตโนมัติ (ตัดเงาขอบ DWM) คลิก 1 ทีแคปทันที หรือกดค้างแล้วลากครอบอิสระได้ตามใจ',
      'feat.2.title': '2 จอ Mixed-DPI & ลากแคปข้ามจอ',
      'feat.2.desc': 'รองรับจอแยก 100% + Notebook 150% คมชัด 1:1 ไม่มีภาพหดหรือซ้อนกัน พร้อมลากแคปพาดข้ามจอ 1 ↔ จอ 2 ต่อภาพไร้รอยต่อ',
      'feat.3.title': 'Auto-Scroll & Panoramic Capture',
      'feat.3.desc': 'แคปหน้าเว็บ แชท หรือเอกสารยาว ๆ ต่อเป็นภาพเดียวอัตโนมัติ พร้อม Live HUD ควบคุมบนจอที่กำลังแคปและรวมภาพหลายรูป (Combiner)',
      'feat.4.title': 'แต่งภาพเร็ว เบลอลับ & ลอยหน้าจอ',
      'feat.4.desc': 'ลูกศร, เลขลำดับ 1-2-3 ต่อเนื่อง, Callout, Pixelate/Smooth/Solid Mask เบลอข้อมูลลับ, ปักหมุดใน History (📌) และลอยภาพทับหน้าจอ (Ctrl+P)',
      'feat.5.title': 'Built-in AI / MCP (14 Tools ในตัว)',
      'feat.5.desc': 'ไม่ต้องลง Node.js เพิ่ม! กดปุ่ม 🤖 AI / MCP เชื่อมต่อ Antigravity, Claude Desktop หรือ Cursor ใน 1 คลิก ให้ AI แคป วาดกรอบ สร้างคู่มือ SOP และค้นภาพด้วย OCR',
      'feat.6.title': 'อัปเดต 1 คลิก & ย้อนกลับเวอร์ชัน',
      'feat.6.desc': 'อัปเดตจาก GitHub ภายใน 3 วินาที ตรวจสอบ SHA-256 ทุกครั้ง สำรองเวอร์ชันเดิมให้อัตโนมัติ และรักษาประวัติภาพ History ครบ 100%',
      'dl.eyebrow': 'Multi-Version Download Hub',
      'dl.title': 'ดาวน์โหลด SnapJor ทุกเวอร์ชัน',
      'dl.desc': 'ดึงรายการเวอร์ชันตรงจาก GitHub Releases อัตโนมัติ เลือกโหลดได้ทั้งเวอร์ชันล่าสุดและเวอร์ชันก่อนหน้าทุกตัว',
      'dl.quickDownload': '⬇️ โหลดตัวที่เลือก',
      'dl.refresh': 'รีเฟรช',
      'dl.viewAllGithub': 'ดูทั้งหมดบน GitHub Releases ↗',
      'qs.eyebrow': 'เริ่มใช้งานใน 30 วินาที',
      'qs.title': 'ไม่ต้องติดตั้ง แตกไฟล์แล้วเปิดใช้ได้เลย',
      'qs.1.title': 'ดาวน์โหลดไฟล์ .zip',
      'qs.1.desc': 'เลือกดาวน์โหลดเวอร์ชันที่ต้องการด้านบน (แนะนำเวอร์ชันล่าสุด Latest) รองรับ Windows 10 / 11 (64-bit)',
      'qs.2.title': 'แตกไฟล์ & เปิด SnapJor.exe',
      'qs.2.desc': 'คลิกขวาแตกไฟล์ไปยังโฟลเดอร์ที่ต้องการ แล้วดับเบิลคลิก SnapJor.exe ใช้งานได้ทันที ไม่ต้องมีสิทธิ์ Admin',
      'qs.3.title': 'กด Ctrl+Q หรือเชื่อม AI / MCP',
      'qs.3.desc': 'กด Ctrl+Q เพื่อแคปหน้าจอทันที, กด 🔄 อัปเดต ในแอปเพื่อรับเวอร์ชันใหม่ หรือกด 🤖 AI / MCP เพื่อต่อ AI ใน 1 คลิก',
      'qs.tipTitle': 'มี SnapJor อยู่ในเครื่องแล้วใช่ไหม?',
      'qs.tipDesc': 'ไม่ต้องดาวน์โหลดไฟล์ใหญ่ 150 MB ใหม่ทุกครั้ง — แค่เปิดแอปแล้วกดปุ่ม <strong>🔄 อัปเดต</strong> มุมขวาบน ระบบจะอัปเดตแบบ Hot-Patch (~380 KB) ภายใน 3 วินาที พร้อมเก็บประวัติภาพและภาพที่ปักหมุดไว้ครบ 100%',
      'faq.eyebrow': 'FAQ',
      'faq.title': 'คำถามที่พบบ่อย',
      'faq.1.q': 'อัปเดตเวอร์ชันใหม่แล้วประวัติรูปที่เคยแคปไว้จะหายไหม?',
      'faq.1.a': 'ไม่หายครับ! ประวัติภาพและการปักหมุดทั้งหมดเก็บแยกไว้ในโฟลเดอร์ข้อมูลผู้ใช้ (%APPDATA%) แยกจากไฟล์ตัวโปรแกรม ทำให้ทั้งการอัปเดตในแอปและการสลับเวอร์ชันยังคงรูปเดิมครบ 100%',
      'faq.2.q': 'ถ้า Windows SmartScreen แจ้งเตือนตอนเปิดครั้งแรกต้องทำอย่างไร?',
      'faq.2.a': 'เนื่องจากเป็นแอปฟรีโอเพนซอร์สที่ยังไม่ได้ซื้อใบรับรอง EV Code Signing ให้คลิก <strong>More info (ข้อมูลเพิ่มเติม)</strong> แล้วกด <strong>Run anyway (เรียกใช้ต่อไป)</strong> ครั้งเดียวครับ หรือตรวจสอบซอร์สโค้ดทั้งหมดได้บน GitHub',
      'faq.3.q': 'ฟีเจอร์ Built-in AI / MCP ต้องลง Node.js เพิ่มไหม?',
      'faq.3.a': 'ไม่ต้องลงอะไรเพิ่มเลยครับ! SnapJor ใช้ Node runtime ที่ฝังมาในตัว SnapJor.exe (ELECTRON_RUN_AS_NODE=1) พร้อม SQLite + OCR ในตัว กดปุ่ม 🤖 AI / MCP ในแอปเพื่อติดตั้งลง Antigravity / Claude Desktop / Cursor ได้ทันที',
      'faq.4.q': 'ถ้าอยากย้อนกลับไปใช้เวอร์ชันเก่ากว่าทำอย่างไร?',
      'faq.4.a': 'ทำได้ 2 วิธีครับ: กดเลือกดาวน์โหลดไฟล์ .zip ของเวอร์ชันที่ต้องการจากหน้าเว็บนี้ หรือเปิดแอป SnapJor → กดปุ่ม 🔄 อัปเดต → เลือก ⏪ ย้อนกลับ เวอร์ชันที่ต้องการในแอปได้เลย',
      'faq.5.q': 'ฟีเจอร์ 📱 Phone Sync ต้องลงแอปเพิ่มบน iPhone หรือ Android ไหม? ปลอดภัยหรือเปล่า?',
      'faq.5.a': 'ไม่ต้องลงแอปอะไรเพิ่มเลยครับ! ใช้กล้องมือถือสแกน QR Code จากหน้าต่าง Phone Sync ใน SnapJor เพื่อเปิดหน้าอัปโหลดผ่านเบราว์เซอร์ได้ทันที และภาพทั้งหมดถูกส่งตรงในวง Wi-Fi ส่วนตัว (LAN) ของคุณพร้อมรหัส Token โดยไม่ผ่านเซิร์ฟเวอร์ภายนอกหรืออินเทอร์เน็ตครับ',
      'footer.tagline': 'โปรแกรมแคปหน้าจอ แต่งภาพ และ Built-in AI / MCP โอเพนซอร์สสำหรับ Windows',
      'footer.reportBug': '🐞 แจ้งบั๊ก / เสนอฟีเจอร์',
      // Dynamic
      'dyn.searchPlaceholder': 'ค้นหาเวอร์ชันหรือฟีเจอร์ เช่น 1.2.11, MCP, 2 จอ...',
      'dyn.latestHeroBadge': '✨ เวอร์ชันล่าสุด v{ver}',
      'dyn.heroDownload': 'ดาวน์โหลด SnapJor v{ver}',
      'dyn.latestPill': '✨ ล่าสุด (Latest)',
      'dyn.downloadBtn': 'ดาวน์โหลด .zip',
      'dyn.downloadExeBtn': 'ดาวน์โหลด .exe',
      'dyn.portableLink': '📦 หรือดาวน์โหลดแบบพกพา Portable (.zip{size})',
      'dyn.githubNotes': 'GitHub ↗',
      'dyn.copySha': 'SHA-256',
      'dyn.showNotes': '▾ ดูรายละเอียดการเปลี่ยนแปลง ({n} รายการ)',
      'dyn.hideNotes': '▴ ซ่อนรายละเอียด',
      'dyn.showMoreVersions': '▾ ดูเวอร์ชันเก่ากว่าทั้งหมด (อีก {n} เวอร์ชัน)',
      'dyn.showLessVersions': '▴ ย่อกลับ (แสดง 4 เวอร์ชันล่าสุด)',
      'dyn.syncLive': 'ซิงก์สดจาก GitHub Releases แล้ว ({n} เวอร์ชัน)',
      'dyn.syncFallback': 'แสดงข้อมูลสำรองในหน้าเว็บ ({n} เวอร์ชัน) — ลิงก์ดาวน์โหลดใช้งานได้ปกติ',
      'dyn.syncLoading': 'กำลังซิงก์รายการเวอร์ชันล่าสุดจาก GitHub Releases...',
      'dyn.emptySearch': 'ไม่พบเวอร์ชันที่ตรงกับคำค้นหา "{q}"',
      'dyn.shaCopied': '✅ คัดลอก SHA-256 ของ v{ver} แล้ว',
      'dyn.dlStarted': '⬇️ กำลังดาวน์โหลด SnapJor v{ver}...',
      'dyn.refreshed': '🔄 รีเฟรชรายการเวอร์ชันล่าสุดแล้ว',
      'dyn.downloadsCount': '⬇️ โหลดแล้ว {n} ครั้ง',
      'dyn.totalDownloads': '⬇️ โหลดรวม {n} ครั้ง',
      'dyn.hubTotalDownloads': '📊 ยอดดาวน์โหลดสะสม: {total} ครั้ง (v{ver}: {latest} ครั้ง)'
    },
    en: {
      'nav.features': 'Features',
      'nav.phoneSync': '📱 Phone Sync',
      'nav.versions': 'All Versions',
      'nav.quickstart': 'Quick Start',
      'nav.faq': 'FAQ',
      'nav.download': 'Download',
      'hero.portable': 'Windows 64-bit · Free · Portable',
      'hero.title': 'Fast Screen Capture &amp; Phone Sync<br /><span class="gradient-text">with Built-in AI / MCP</span>',
      'hero.subtitle': 'Pro-grade screen capture & annotator for Windows — 1-click smart auto-detect, crisp 1:1 Mixed-DPI cross-monitor drag capture, Auto-Scroll, 📱 Phone Sync via Wi-Fi QR Code for iPhone & Android, and 1-click AI/MCP integration.',
      'hero.allVersionsBtn': '📦 Browse All Versions',
      'stat.downloads': 'Total Downloads',
      'stat.phoneSync': '📱 Phone Sync',
      'stat.autodetect': 'Smart Auto-Detect',
      'stat.multimonitor': 'Mixed-DPI 1:1',
      'stat.mcp': 'Built-in AI / MCP',
      'stat.update': 'Hot-Patch Update',
      'ps.badge': '✨ New in v2.3.0 · 📱 Phone Sync',
      'ps.title': 'Send Photos from iPhone & Android to PC in 3 Seconds — Just Scan QR',
      'ps.desc': 'No USB cables, no chat compression, and zero mobile apps to install! Open 📱 Phone Sync in SnapJor, scan the QR code with your phone camera, and upload screenshots or snap new photos straight into SnapJor Editor with instant clipboard copy.',
      'ps.step1.title': '1. Same Wi-Fi',
      'ps.step1.desc': 'Connect PC & phone to the same Wi-Fi',
      'ps.step2.title': '2. Scan QR Code',
      'ps.step2.desc': 'Point your iPhone or Android camera',
      'ps.step3.title': '3. Pick & Send',
      'ps.step3.desc': 'Pops into SnapJor ready for Ctrl+V',
      'ps.pill1': '✅ Zero mobile app install',
      'ps.pill2': '🔒 Private local LAN transfer',
      'ps.pill3': '🖼️ Multi-photo + auto HEIC convert',
      'ps.cardTitle': 'Scan Once, Upload Instantly',
      'ps.cardSub': 'Pick multiple screenshots or snap a live photo — delivered full-resolution straight to your desktop over Wi-Fi.',
      'feat.eyebrow': 'Why SnapJor?',
      'feat.title': 'Everything You Need in One Portable App',
      'feat.desc': 'Engineered for instant launch, pixel-sharp captures, effortless annotation, and zero-dependency AI workflows.',
      'feat.1.title': 'Smart Auto-Detect & 1-Click Capture',
      'feat.1.desc': 'Press Ctrl+Q and hover to auto-detect windows and child panels (DWM shadow-trimmed). Click once to capture instantly, or click-and-drag freely.',
      'feat.2.title': 'Dual-Monitor Mixed-DPI & Cross-Drag',
      'feat.2.desc': 'True 1:1 native overlays on 100% + 150% displays with zero shrinking or overlap — plus seamless cross-monitor drag selection and stitching.',
      'feat.3.title': 'Auto-Scroll & Panoramic Capture',
      'feat.3.desc': 'Capture long web pages, chats, or spreadsheets into one crisp stitched image with live HUD controls and a multi-image Combiner.',
      'feat.4.title': 'Fast Annotator, Privacy Blur & Pinning',
      'feat.4.desc': 'Arrows, continuous 1-2-3 step badges, callouts, Pixelate/Smooth/Solid privacy masks, pinned History (📌), and always-on-top screen pins (Ctrl+P).',
      'feat.5.title': 'Built-in AI / MCP (14 Native Tools)',
      'feat.5.desc': 'Zero Node.js install required! Click 🤖 AI / MCP to connect Antigravity, Claude Desktop, or Cursor in 1 click for AI captures, annotations, SOP manuals, and OCR search.',
      'feat.6.title': '1-Click Updates & Instant Rollback',
      'feat.6.desc': 'SHA-256 verified hot-patch updates from GitHub in 3 seconds, automatic local version backups for offline rollback, and 100% preserved capture history.',
      'dl.eyebrow': 'Multi-Version Download Hub',
      'dl.title': 'Download Any SnapJor Version',
      'dl.desc': 'Automatically synced from GitHub Releases. Download the newest release or grab any previous version whenever you need it.',
      'dl.quickDownload': '⬇️ Download Selected',
      'dl.refresh': 'Refresh',
      'dl.viewAllGithub': 'View all on GitHub Releases ↗',
      'qs.eyebrow': 'Ready in 30 Seconds',
      'qs.title': 'No Installer Needed — Extract & Run',
      'qs.1.title': 'Download the .zip Archive',
      'qs.1.desc': 'Pick the version you want above (Latest recommended). Works on Windows 10 and Windows 11 (64-bit).',
      'qs.2.title': 'Extract & Launch SnapJor.exe',
      'qs.2.desc': 'Unzip into any folder and double-click SnapJor.exe. Runs immediately with zero admin privileges required.',
      'qs.3.title': 'Press Ctrl+Q or Connect AI / MCP',
      'qs.3.desc': 'Hit Ctrl+Q to capture right away, use 🔄 Updates inside the app for 3-second patches, or click 🤖 AI / MCP for 1-click AI setup.',
      'qs.tipTitle': 'Already using SnapJor?',
      'qs.tipDesc': 'No need to re-download the full 150 MB zip every time — just open SnapJor and click <strong>🔄 Updates</strong> in the top bar for a 3-second ~380 KB SHA-256 hot-patch while keeping 100% of your captures & pins.',
      'faq.eyebrow': 'FAQ',
      'faq.title': 'Frequently Asked Questions',
      'faq.1.q': 'Will updating delete my capture history or pinned images?',
      'faq.1.a': 'Never! All captures and pins are stored safely in your Windows %APPDATA% user profile directory, separate from the app binaries, so updates and rollbacks keep 100% of your history.',
      'faq.2.q': 'What if Windows SmartScreen appears on first launch?',
      'faq.2.a': 'Because SnapJor is a free open-source build without an EV code-signing certificate, click <strong>More info</strong> → <strong>Run anyway</strong> once. You can inspect the full source code on GitHub anytime.',
      'faq.3.q': 'Does the Built-in AI / MCP server require installing Node.js?',
      'faq.3.a': 'No extra downloads needed! SnapJor runs its MCP server directly through SnapJor.exe (ELECTRON_RUN_AS_NODE=1) with built-in SQLite FTS5 & Windows OCR. Just click 🤖 AI / MCP inside the app.',
      'faq.4.q': 'How do I roll back to an older version?',
      'faq.4.a': 'Either download any previous release .zip directly from the list above, or open SnapJor → click 🔄 Updates → click ⏪ Rollback next to any version right inside the app.',
      'faq.5.q': 'Does 📱 Phone Sync require installing an app on iPhone or Android? Is it private?',
      'faq.5.a': 'No app installation required! Simply scan the QR code from SnapJor with your phone camera to open the upload page in your browser. All images travel directly over your local Wi-Fi network with token protection—never through external cloud servers.',
      'footer.tagline': 'Open-source screen capture, annotator & AI/MCP studio for Windows.',
      'footer.reportBug': '🐞 Report Bug / Request Feature',
      // Dynamic
      'dyn.searchPlaceholder': 'Search version or feature e.g. 1.2.11, MCP, Mixed-DPI...',
      'dyn.latestHeroBadge': '✨ Latest Release v{ver}',
      'dyn.heroDownload': 'Download SnapJor v{ver}',
      'dyn.latestPill': '✨ Latest',
      'dyn.downloadBtn': 'Download .zip',
      'dyn.downloadExeBtn': 'Download .exe',
      'dyn.portableLink': '📦 Or download Portable (.zip{size})',
      'dyn.githubNotes': 'GitHub ↗',
      'dyn.copySha': 'SHA-256',
      'dyn.showNotes': '▾ Show release notes ({n} items)',
      'dyn.hideNotes': '▴ Hide release notes',
      'dyn.showMoreVersions': '▾ Show all older versions ({n} more)',
      'dyn.showLessVersions': '▴ Show fewer versions (latest 4)',
      'dyn.syncLive': 'Live synced from GitHub Releases ({n} versions)',
      'dyn.syncFallback': 'Showing built-in release catalog ({n} versions) — all download links active',
      'dyn.syncLoading': 'Syncing latest releases from GitHub...',
      'dyn.emptySearch': 'No versions match "{q}"',
      'dyn.shaCopied': '✅ Copied SHA-256 for v{ver}',
      'dyn.dlStarted': '⬇️ Starting download for SnapJor v{ver}...',
      'dyn.refreshed': '🔄 Refreshed release list from GitHub',
      'dyn.downloadsCount': '⬇️ {n} downloads',
      'dyn.totalDownloads': '⬇️ {n} downloads',
      'dyn.hubTotalDownloads': '📊 Total Downloads: {total} (v{ver}: {latest})'
    }
  };

  let currentLang = (document.documentElement.getAttribute('lang') === 'en') ? 'en' : 'th';
  let currentTheme = (document.documentElement.getAttribute('data-theme') === 'light') ? 'light' : 'dark';
  let releasesData = FALLBACK_RELEASES.slice();
  let syncSource = 'loading'; // 'loading' | 'live' | 'fallback'
  const INITIAL_VISIBLE_VERSIONS = 4;
  let showAllVersions = false;
  let expandedVersions = new Set();
  let toastTimer = null;

  function t(key, vars) {
    const dict = I18N[currentLang] || I18N.th;
    let str = dict[key] || I18N.th[key] || key;
    if (vars) {
      Object.keys(vars).forEach((k) => {
        str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), String(vars[k]));
      });
    }
    return str;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeGithubUrl(url, fallback) {
    try {
      const u = new URL(String(url || ''));
      if (u.protocol === 'https:' && (u.hostname === 'github.com' || u.hostname === 'raw.githubusercontent.com')) {
        return u.toString();
      }
    } catch (_) {}
    return fallback;
  }

  function compareSemver(a, b) {
    const pa = String(a || '0.0.0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
    const pb = String(b || '0.0.0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < 3; i++) {
      if ((pa[i] || 0) > (pb[i] || 0)) return 1;
      if ((pa[i] || 0) < (pb[i] || 0)) return -1;
    }
    return 0;
  }

  function parseGithubBullets(body) {
    if (!body) return [];
    const lines = String(body).split(/\r?\n/);
    const bullets = [];
    let inInstall = false;
    for (const raw of lines) {
      const line = raw.trim();
      if (/^###\s*(how to update|install|download)/i.test(line)) {
        inInstall = true;
        continue;
      }
      if (/^###\s+/.test(line)) {
        inInstall = false;
        continue;
      }
      if (inInstall) continue;
      if (/^[-*]\s+/.test(line)) {
        const clean = line
          .replace(/^[-*]\s+/, '')
          .replace(/\*\*(.*?)\*\*/g, '$1')
          .replace(/`([^`]+)`/g, '$1')
          .trim();
        if (clean) bullets.push(clean);
      }
    }
    return bullets.slice(0, 6);
  }

  function showToast(msg) {
    const el = document.getElementById('web-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove('show');
    }, 2800);
  }

  function applyTheme(theme) {
    currentTheme = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', currentTheme);
    try { localStorage.setItem('snapjor_web_theme', currentTheme); } catch (_) {}
    const icon = document.getElementById('theme-icon');
    if (icon) icon.textContent = currentTheme === 'dark' ? '🌙' : '☀️';
  }

  function applyLanguage(lang) {
    currentLang = lang === 'en' ? 'en' : 'th';
    document.documentElement.setAttribute('lang', currentLang);
    try { localStorage.setItem('snapjor_web_lang', currentLang); } catch (_) {}

    const langLabel = document.getElementById('lang-label');
    if (langLabel) langLabel.textContent = currentLang.toUpperCase();

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      const val = t(key);
      if (key === 'hero.title' || key === 'qs.tipDesc' || key === 'faq.2.a') {
        el.innerHTML = val;
      } else {
        el.textContent = val;
      }
    });

    const searchInput = document.getElementById('version-search');
    if (searchInput) searchInput.placeholder = t('dyn.searchPlaceholder');

    renderHero();
    renderSyncStatus();
    renderQuickSelect();
    renderVersionsList();
  }

  function renderHero() {
    const latest = releasesData[0];
    if (!latest) return;

    const ver = latest.version;
    const navPill = document.getElementById('nav-version-pill');
    const mockVer = document.getElementById('mockup-ver');
    const heroBadge = document.getElementById('hero-latest-badge');
    const heroBtn = document.getElementById('hero-download-btn');
    const heroBtnLabel = document.getElementById('hero-download-label');
    const heroCount = document.getElementById('hero-version-count');
    const metaFile = document.getElementById('hero-meta-file');
    const metaSize = document.getElementById('hero-meta-size');
    const metaDate = document.getElementById('hero-meta-date');
    const metaDl = document.getElementById('hero-meta-downloads');

    if (navPill) navPill.textContent = `v${ver}`;
    if (mockVer) mockVer.textContent = `v${ver}`;
    if (heroBadge) heroBadge.textContent = t('dyn.latestHeroBadge', { ver });
    if (heroBtnLabel) heroBtnLabel.textContent = t('dyn.heroDownload', { ver });
    if (heroBtn) {
      heroBtn.href = safeGithubUrl(latest.downloadUrl, `https://github.com/${REPO}/releases/latest`);
      heroBtn.onclick = () => {
        bumpDownloadCount(ver);
        showToast(t('dyn.dlStarted', { ver }));
      };
    }
    if (heroCount) heroCount.textContent = String(releasesData.length);
    if (metaFile) metaFile.textContent = latest.assetName || `SnapJor-v${ver}-win64.zip`;
    if (metaSize) metaSize.textContent = latest.sizeMb ? `${latest.sizeMb} MB` : 'Windows 64-bit';
    if (metaDate) metaDate.textContent = latest.releaseDate || '';

    const portableRow = document.getElementById('hero-portable-row');
    const portableLink = document.getElementById('hero-portable-link');
    if (portableRow && portableLink) {
      if (latest.portableDownloadUrl) {
        portableRow.style.display = '';
        portableLink.href = safeGithubUrl(latest.portableDownloadUrl, '#downloads');
        const pSize = latest.portableSizeMb ? ` · ${latest.portableSizeMb} MB` : '';
        portableLink.textContent = t('dyn.portableLink', { size: pSize });
        portableLink.onclick = () => {
          bumpDownloadCount(ver);
          showToast(t('dyn.dlStarted', { ver }));
        };
      } else {
        portableRow.style.display = 'none';
      }
    }

    const totalDownloads = releasesData.reduce((sum, r) => sum + (Number(r.downloads) || 0), 0);
    const totalFmt = totalDownloads.toLocaleString();
    const latestDlFmt = (Number(latest.downloads) || 0).toLocaleString();

    const heroStatDl = document.getElementById('hero-stat-downloads');
    if (heroStatDl) {
      heroStatDl.textContent = totalFmt;
    }
    const hubTotalDl = document.getElementById('hub-total-downloads');
    if (hubTotalDl) {
      hubTotalDl.textContent = t('dyn.hubTotalDownloads', { total: totalFmt, ver, latest: latestDlFmt });
    }
    if (metaDl) {
      if (totalDownloads > 0) {
        metaDl.textContent = t('dyn.totalDownloads', { n: totalFmt });
        metaDl.style.display = '';
      } else {
        metaDl.textContent = 'Portable .zip';
      }
    }
  }

  function bumpDownloadCount(ver) {
    const found = releasesData.find((r) => r.version === ver);
    if (found) {
      found.downloads = (Number(found.downloads) || 0) + 1;
      try { sessionStorage.removeItem(CACHE_KEY); } catch (_) {}
      renderHero();
      renderVersionsList();
    }
  }

  function renderSyncStatus() {
    const el = document.getElementById('sync-status-text');
    if (!el) return;
    const n = releasesData.length;
    if (syncSource === 'live') {
      el.innerHTML = `<span class="status-dot"></span><span>${escapeHtml(t('dyn.syncLive', { n }))}</span>`;
    } else if (syncSource === 'fallback') {
      el.innerHTML = `<span class="status-dot cached"></span><span>${escapeHtml(t('dyn.syncFallback', { n }))}</span>`;
    } else {
      el.innerHTML = `<span class="status-dot loading"></span><span>${escapeHtml(t('dyn.syncLoading'))}</span>`;
    }
  }

  function renderQuickSelect() {
    const sel = document.getElementById('quick-version-select');
    if (!sel) return;
    const prev = sel.value;
    sel.innerHTML = '';
    releasesData.forEach((rel, idx) => {
      const opt = document.createElement('option');
      opt.value = rel.version;
      const suffix = idx === 0 ? (currentLang === 'en' ? ' (Latest)' : ' (ล่าสุด)') : '';
      const sizeText = rel.sizeMb ? ` · ${rel.sizeMb} MB` : '';
      opt.textContent = `v${rel.version}${suffix}${sizeText}`;
      sel.appendChild(opt);
    });
    if (prev && releasesData.some((r) => r.version === prev)) {
      sel.value = prev;
    }
  }

  function getNotesForRelease(rel) {
    if (currentLang === 'en') {
      if (rel.notesEn && rel.notesEn.length > 0) return rel.notesEn;
      if (rel.notesTh && rel.notesTh.length > 0) return rel.notesTh;
    } else {
      if (rel.notesTh && rel.notesTh.length > 0) return rel.notesTh;
      if (rel.notesEn && rel.notesEn.length > 0) return rel.notesEn;
    }
    return [];
  }

  function renderVersionsList() {
    const container = document.getElementById('versions-list');
    if (!container) return;

    const searchInput = document.getElementById('version-search');
    const query = searchInput ? searchInput.value.trim().toLowerCase() : '';

    const filtered = releasesData.filter((rel) => {
      if (!query) return true;
      const hay = [
        `v${rel.version}`,
        rel.version,
        rel.releaseDate || '',
        ...(rel.notesTh || []),
        ...(rel.notesEn || [])
      ].join(' ').toLowerCase();
      return hay.includes(query);
    });

    if (filtered.length === 0) {
      container.innerHTML = `<div class="empty-versions">${escapeHtml(t('dyn.emptySearch', { q: query }))}</div>`;
      return;
    }

    const latestVersion = releasesData[0] ? releasesData[0].version : '';
    container.innerHTML = '';

    const shouldTruncate = !query && !showAllVersions && filtered.length > INITIAL_VISIBLE_VERSIONS;
    const visibleList = shouldTruncate ? filtered.slice(0, INITIAL_VISIBLE_VERSIONS) : filtered;
    const hiddenCount = filtered.length - visibleList.length;

    visibleList.forEach((rel) => {
      const isLatest = rel.version === latestVersion;
      const notes = getNotesForRelease(rel);
      const isExpanded = expandedVersions.has(rel.version);
      const safeDl = safeGithubUrl(rel.downloadUrl, `https://github.com/${REPO}/releases/tag/v${rel.version}`);
      const safeRelUrl = safeGithubUrl(rel.releaseUrl, `https://github.com/${REPO}/releases/tag/v${rel.version}`);

      const card = document.createElement('article');
      card.className = `version-card${isLatest ? ' is-latest' : ''}`;

      const metaParts = [];
      if (rel.releaseDate) metaParts.push(`<span class="meta-pill">📅 ${escapeHtml(rel.releaseDate)}</span>`);
      if (rel.sizeMb) metaParts.push(`<span class="meta-pill">📦 ${escapeHtml(rel.sizeMb)} MB</span>`);
      if (typeof rel.downloads === 'number') {
        metaParts.push(`<span class="meta-pill dl-pill">${escapeHtml(t('dyn.downloadsCount', { n: rel.downloads.toLocaleString() }))}</span>`);
      }

      const shaBtnHtml = rel.sha256
        ? `<button type="button" class="btn btn-ghost btn-sm btn-copy-sha" data-ver="${escapeHtml(rel.version)}" data-sha="${escapeHtml(rel.sha256)}" title="${escapeHtml(rel.sha256)}">🔒 ${escapeHtml(t('dyn.copySha'))}</button>`
        : '';

      let notesHtml = '';
      if (notes.length > 0) {
        const itemsHtml = notes.map((n) => `<li>${escapeHtml(n)}</li>`).join('');
        notesHtml = `
          <button type="button" class="notes-toggle" data-toggle-ver="${escapeHtml(rel.version)}">
            ${escapeHtml(isExpanded ? t('dyn.hideNotes') : t('dyn.showNotes', { n: notes.length }))}
          </button>
          <div class="version-notes" style="display: ${isExpanded ? 'block' : 'none'};">
            <ul class="notes-list">${itemsHtml}</ul>
          </div>
        `;
      }

      card.innerHTML = `
        <div class="version-card-top">
          <div>
            <div class="version-id-group">
              <span class="version-tag">v${escapeHtml(rel.version)}</span>
              ${isLatest ? `<span class="badge-latest">${escapeHtml(t('dyn.latestPill'))}</span>` : ''}
            </div>
            <div class="version-meta-pills">${metaParts.join('')}</div>
          </div>

          <div class="version-actions">
            <a href="${escapeHtml(safeDl)}" class="btn ${isLatest ? 'btn-primary' : 'btn-secondary'} btn-sm btn-dl-ver" data-ver="${escapeHtml(rel.version)}">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                <polyline points="7 10 12 15 17 10"/>
                <line x1="12" y1="15" x2="12" y2="3"/>
              </svg>
              <span>${escapeHtml(/\.exe$/i.test(rel.assetName || '') ? t('dyn.downloadExeBtn') : t('dyn.downloadBtn'))}</span>
            </a>
            ${rel.portableDownloadUrl ? `<a href="${escapeHtml(safeGithubUrl(rel.portableDownloadUrl, safeDl))}" class="btn btn-secondary btn-sm btn-dl-ver" data-ver="${escapeHtml(rel.version)}">📦 .zip</a>` : ''}
            ${shaBtnHtml}
            <a href="${escapeHtml(safeRelUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-ghost btn-sm">
              ${escapeHtml(t('dyn.githubNotes'))}
            </a>
          </div>
        </div>
        ${notesHtml}
      `;

      container.appendChild(card);
    });

    if (!query && filtered.length > INITIAL_VISIBLE_VERSIONS) {
      const wrap = document.createElement('div');
      wrap.style.cssText = 'display:flex;justify-content:center;margin-top:16px;';
      const btnMore = document.createElement('button');
      btnMore.type = 'button';
      btnMore.className = 'btn btn-secondary';
      btnMore.style.cssText = 'padding:10px 22px;font-size:13.5px;';
      btnMore.textContent = showAllVersions
        ? t('dyn.showLessVersions')
        : t('dyn.showMoreVersions', { n: hiddenCount });
      btnMore.addEventListener('click', () => {
        showAllVersions = !showAllVersions;
        renderVersionsList();
      });
      wrap.appendChild(btnMore);
      container.appendChild(wrap);
    }

    // Wire dynamic buttons inside version list
    container.querySelectorAll('.notes-toggle').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ver = btn.getAttribute('data-toggle-ver');
        if (!ver) return;
        if (expandedVersions.has(ver)) expandedVersions.delete(ver);
        else expandedVersions.add(ver);
        renderVersionsList();
      });
    });

    container.querySelectorAll('.btn-dl-ver').forEach((link) => {
      link.addEventListener('click', () => {
        const ver = link.getAttribute('data-ver') || '';
        bumpDownloadCount(ver);
        showToast(t('dyn.dlStarted', { ver }));
      });
    });

    container.querySelectorAll('.btn-copy-sha').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const sha = btn.getAttribute('data-sha') || '';
        const ver = btn.getAttribute('data-ver') || '';
        try {
          await navigator.clipboard.writeText(sha);
          showToast(t('dyn.shaCopied', { ver }));
        } catch (_) {
          showToast(`SHA-256: ${sha.slice(0, 16)}...`);
        }
      });
    });
  }

  function mergeReleases(ghReleases, versionJson) {
    const map = new Map();

    const ensure = (ver) => {
      const clean = String(ver || '').replace(/^v/i, '').trim();
      if (!clean) return null;
      if (!map.has(clean)) {
        map.set(clean, {
          version: clean,
          releaseDate: '',
          sizeMb: null,
          downloads: null,
          assetName: `SnapJor-v${clean}-win64.zip`,
          downloadUrl: `https://github.com/${REPO}/releases/download/v${clean}/SnapJor-v${clean}-win64.zip`,
          releaseUrl: `https://github.com/${REPO}/releases/tag/v${clean}`,
          sha256: '',
          notesTh: [],
          notesEn: []
        });
      }
      return map.get(clean);
    };

    // 1. Seed with GitHub Releases (authoritative for standalone win64.zip, size, download counts, EN notes)
    if (Array.isArray(ghReleases)) {
      ghReleases.forEach((rel) => {
        if (!rel || rel.draft) return;
        const ver = String(rel.tag_name || '').replace(/^v/i, '').trim();
        if (!/^\d+\.\d+\.\d+/.test(ver)) return;
        const entry = ensure(ver);
        if (!entry) return;
        if (rel.published_at) entry.releaseDate = String(rel.published_at).slice(0, 10);
        if (rel.html_url) entry.releaseUrl = rel.html_url;

        const assets = Array.isArray(rel.assets) ? rel.assets : [];
        const exeAsset = assets.find((a) => a && /\.exe$/i.test(a.name || ''));
        const zipAsset = assets.find((a) => a && /\.zip$/i.test(a.name || ''));
        const primaryAsset = exeAsset || zipAsset;
        if (primaryAsset) {
          entry.assetName = primaryAsset.name;
          entry.downloadUrl = primaryAsset.browser_download_url;
          if (primaryAsset.size) entry.sizeMb = Math.round((primaryAsset.size / (1024 * 1024)) * 10) / 10;
        }
        if (exeAsset && zipAsset) {
          entry.portableAssetName = zipAsset.name;
          entry.portableDownloadUrl = zipAsset.browser_download_url;
          if (zipAsset.size) entry.portableSizeMb = Math.round((zipAsset.size / (1024 * 1024)) * 10) / 10;
        }
        const totalAssetDl = assets.reduce((s, a) => s + (a && typeof a.download_count === 'number' ? a.download_count : 0), 0);
        if (assets.length > 0) entry.downloads = totalAssetDl;
        const parsedEn = parseGithubBullets(rel.body);
        if (parsedEn.length > 0) entry.notesEn = parsedEn;
      });
    }

    // 2. Enrich with version.json (rich Thai changelogs + SHA-256)
    if (versionJson && Array.isArray(versionJson.versions)) {
      versionJson.versions.forEach((v) => {
        if (!v || !v.version) return;
        const entry = ensure(v.version);
        if (!entry) return;
        if (!entry.releaseDate && v.releaseDate) entry.releaseDate = v.releaseDate;
        if (v.sha256) entry.sha256 = v.sha256;
        if (Array.isArray(v.changelog) && v.changelog.length > 0) {
          entry.notesTh = v.changelog.filter(Boolean);
        }
      });
    }

    // 3. Merge any missing notes from static fallback
    FALLBACK_RELEASES.forEach((fb) => {
      const entry = map.get(fb.version);
      if (entry) {
        if (entry.notesTh.length === 0) entry.notesTh = fb.notesTh.slice();
        if (entry.notesEn.length === 0) entry.notesEn = fb.notesEn.slice();
        if (!entry.sha256 && fb.sha256) entry.sha256 = fb.sha256;
        if (!entry.sizeMb && fb.sizeMb) entry.sizeMb = fb.sizeMb;
      }
    });

    return Array.from(map.values()).sort((a, b) => compareSemver(b.version, a.version));
  }

  async function loadReleases(forceRefresh = false) {
    syncSource = 'loading';
    renderSyncStatus();

    if (!forceRefresh) {
      try {
        const cachedRaw = sessionStorage.getItem(CACHE_KEY);
        if (cachedRaw) {
          const cached = JSON.parse(cachedRaw);
          if (cached && Array.isArray(cached.data) && cached.data.length > 0 && (Date.now() - cached.ts < CACHE_TTL_MS)) {
            releasesData = cached.data;
            syncSource = 'live';
            if (expandedVersions.size === 0) {
              releasesData.slice(0, 2).forEach((r) => expandedVersions.add(r.version));
            }
            renderHero();
            renderSyncStatus();
            renderQuickSelect();
            renderVersionsList();
            return;
          }
        }
      } catch (_) {}
    }

    try {
      const [relRes, verRes] = await Promise.allSettled([
        fetch(RELEASES_API, { headers: { Accept: 'application/vnd.github+json' }, cache: forceRefresh ? 'no-store' : 'default' }),
        fetch(`${VERSION_JSON_URL}?t=${Date.now()}`, { cache: 'no-store' })
      ]);

      let ghJson = null;
      let verJson = null;
      if (relRes.status === 'fulfilled' && relRes.value && relRes.value.ok) {
        ghJson = await relRes.value.json();
      }
      if (verRes.status === 'fulfilled' && verRes.value && verRes.value.ok) {
        verJson = await verRes.value.json();
      }

      if (Array.isArray(ghJson) && ghJson.length > 0) {
        const merged = mergeReleases(ghJson, verJson);
        if (merged.length > 0) {
          releasesData = merged;
          syncSource = 'live';
          try {
            sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), data: merged }));
          } catch (_) {}
        } else {
          syncSource = 'fallback';
        }
      } else if (verJson && Array.isArray(verJson.versions) && verJson.versions.length > 0) {
        releasesData = mergeReleases([], verJson);
        syncSource = 'live';
      } else {
        syncSource = 'fallback';
      }
    } catch (_) {
      syncSource = 'fallback';
    }

    if (expandedVersions.size === 0) {
      releasesData.slice(0, 2).forEach((r) => expandedVersions.add(r.version));
    }

    renderHero();
    renderSyncStatus();
    renderQuickSelect();
    renderVersionsList();
  }

  function init() {
    // Expand latest 2 versions by default
    releasesData.slice(0, 2).forEach((r) => expandedVersions.add(r.version));

    applyTheme(currentTheme);
    applyLanguage(currentLang);

    const btnTheme = document.getElementById('btn-theme-toggle');
    if (btnTheme) {
      btnTheme.addEventListener('click', () => {
        applyTheme(currentTheme === 'dark' ? 'light' : 'dark');
      });
    }

    const btnLang = document.getElementById('btn-lang-toggle');
    if (btnLang) {
      btnLang.addEventListener('click', () => {
        applyLanguage(currentLang === 'th' ? 'en' : 'th');
      });
    }

    const searchInput = document.getElementById('version-search');
    if (searchInput) {
      searchInput.addEventListener('input', () => renderVersionsList());
    }

    const btnQuickDl = document.getElementById('btn-quick-dl');
    if (btnQuickDl) {
      btnQuickDl.addEventListener('click', () => {
        const sel = document.getElementById('quick-version-select');
        const chosenVer = sel ? sel.value : '';
        const found = releasesData.find((r) => r.version === chosenVer) || releasesData[0];
        if (!found) return;
        const url = safeGithubUrl(found.downloadUrl, `https://github.com/${REPO}/releases/tag/v${found.version}`);
        bumpDownloadCount(found.version);
        showToast(t('dyn.dlStarted', { ver: found.version }));
        window.location.href = url;
      });
    }

    const btnRefresh = document.getElementById('btn-refresh-releases');
    if (btnRefresh) {
      btnRefresh.addEventListener('click', async () => {
        await loadReleases(true);
        showToast(t('dyn.refreshed'));
      });
    }

    loadReleases(false);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
