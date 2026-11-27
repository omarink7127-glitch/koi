const { app, BrowserWindow, Tray, Menu, screen, ipcMain, session, desktopCapturer, nativeImage, dialog } = require('electron');
const path = require('path'), fs = require('fs');
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => showSettings());

const DEF = { fish: 10, audio: true, sens: 1, flee: 220, theme: 'daylight', autostart: false, wallpaper: true, fps: 60, testBeat: false };
const cfgFile = () => path.join(app.getPath('userData'), 'settings.json');
let cfg = { ...DEF };
try { cfg = { ...DEF, ...JSON.parse(fs.readFileSync(cfgFile(), 'utf8')) }; } catch {}
const save = () => { try { fs.writeFileSync(cfgFile(), JSON.stringify(cfg)); } catch {} };

// ---------- Win32 (koffi) ----------
let W32 = null;
function loadWin32() {
  if (process.platform !== 'win32') return null;
  try {
    const koffi = require('koffi'), u = koffi.load('user32.dll');
    const POINT = koffi.struct('POINT', { x: 'int32', y: 'int32' });
    const RECT = koffi.struct('RECT', { left: 'int32', top: 'int32', right: 'int32', bottom: 'int32' });
    const EnumProc = koffi.proto('bool __stdcall EnumProc(intptr hwnd, intptr lp)');
    return {
      koffi,
      FindWindowW: u.func('intptr __stdcall FindWindowW(str16 c, str16 n)'),
      FindWindowExW: u.func('intptr __stdcall FindWindowExW(intptr p, intptr a, str16 c, str16 n)'),
      SendMessageTimeoutW: u.func('intptr __stdcall SendMessageTimeoutW(intptr h, uint32 m, intptr w, intptr l, uint32 f, uint32 t, _Out_ intptr* r)'),
      EnumWindows: u.func('bool __stdcall EnumWindows(EnumProc* cb, intptr lp)'),
      EnumProc, SetParent: u.func('intptr __stdcall SetParent(intptr c, intptr p)'),
      GetParent: u.func('intptr __stdcall GetParent(intptr h)'),
      SetWindowPos: u.func('bool __stdcall SetWindowPos(intptr h, intptr after, int x, int y, int cx, int cy, uint32 f)'),
      GetWindowRect: u.func('bool __stdcall GetWindowRect(intptr h, _Out_ RECT* r)'),
      GetForegroundWindow: u.func('intptr __stdcall GetForegroundWindow()'),
      GetClassNameW: u.func('int __stdcall GetClassNameW(intptr h, _Out_ uint16_t* b, int n)'),
      GetAsyncKeyState: u.func('int16 __stdcall GetAsyncKeyState(int k)'),
      WindowFromPoint: u.func('intptr __stdcall WindowFromPoint(POINT p)')
    };
  } catch (e) { console.error('win32 load failed', e); return null; }
}
const cls = h => { const b = new Uint16Array(256); const n = W32.GetClassNameW(h, b, 256); return String.fromCharCode(...b.slice(0, n)); };

function attachBehindIcons(win) {
  if (!W32) return false;
  try {
    const hwnd = Number(win.getNativeWindowHandle().readBigUInt64LE(0));
    const prog = W32.FindWindowW('Progman', null); if (!prog) return false;
    W32.SendMessageTimeoutW(prog, 0x052C, 0xD, 0, 0, 1000, [0]);
    W32.SendMessageTimeoutW(prog, 0x052C, 0xD, 1, 0, 1000, [0]);
    let target = 0;
    const cb = W32.koffi.register((h) => { if (W32.FindWindowExW(h, 0, 'SHELLDEF_VIEW', null)) target = W32.FindWindowExW(0, h, 'WorkerW', null); return true; }, W32.koffi.pointer(W32.EnumProc));
    W32.EnumWindows(cb, 0); W32.koffi.unregister(cb);
    const classic = !!target;                       // Win10 / Win11 pre-24H2 layout
    if (!target) target = prog;                     // Win11 24H2: icons+wallpaper live under Progman
    const d = screen.getPrimaryDisplay(), pr = screen.dipToScreenRect(null, d.bounds);
    W32.SetParent(hwnd, target);
    const r = {}; W32.GetWindowRect(target, r);
    W32.SetWindowPos(hwnd, classic ? 0 : 1 /*HWND_BOTTOM*/, pr.x - r.left, pr.y - r.top, pr.width, pr.height, 0x0040 | 0x0010);
    return W32.GetParent(hwnd) === target;
  } catch (e) { console.error('attach failed', e); return false; }
}

// ---------- windows ----------
let wall, settingsWin, tray, attached = false, paused = false, audioStatus = 'none';
const prel = path.join(__dirname, 'preload.js');
function createWall(frame) {
  if (wall && !wall.isDestroyed()) wall.destroy();
  const d = screen.getPrimaryDisplay(), b = d.bounds, fb = !!frame;
  wall = new BrowserWindow({ x: fb ? b.x + 80 : b.x, y: fb ? b.y + 60 : b.y, width: fb ? b.width - 160 : b.width, height: fb ? b.height - 160 : b.height,
    frame: fb, show: false, skipTaskbar: !fb, focusable: fb, resizable: fb, backgroundColor: '#073d52', title: 'Koi Wallpaper',
    webPreferences: { preload: prel, autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: false } });
  wall.setMenu(null);
  wall.loadFile(path.join(__dirname, 'index.html'));
  wall.once('ready-to-show', () => {
    wall.showInactive();
    if (!cfg.wallpaper || fb) { attached = false; return; }
    attached = attachBehindIcons(wall);
    if (!attached) {
      dialog.showMessageBox({ type: 'warning', title: 'Koi Wallpaper', message: 'Could not attach behind the desktop icons.', detail: 'Running as a normal window instead.' });
      createWall(true);
    }
  });
  wall.webContents.on('did-finish-load', () => wall.webContents.send('cfg', cfg));
}
function showSettings() {
  if (settingsWin && !settingsWin.isDestroyed()) { settingsWin.show(); settingsWin.focus(); return; }
  const wa = screen.getPrimaryDisplay().workArea, w = 340, h = 560;
  settingsWin = new BrowserWindow({ width: w, height: h, x: wa.x + wa.width - w - 12, y: wa.y + wa.height - h - 12, frame: false, resizable: false, skipTaskbar: true, alwaysOnTop: true, backgroundColor: '#10242b', webPreferences: { preload: prel } });
  settingsWin.setMenu(null);
  settingsWin.loadFile(path.join(__dirname, 'settings.html'));
  settingsWin.on('blur', () => { if (settingsWin && !settingsWin.isDestroyed() && !settingsWin.webContents.isDevToolsOpened()) settingsWin.hide(); });
}
function applyCfg(patch) {
  const prev = cfg; cfg = { ...cfg, ...patch }; save();
  app.setLoginItemSettings({ openAtLogin: !!cfg.autostart });
  if (cfg.wallpaper !== prev.wallpaper) createWall(false);
  if (wall && !wall.isDestroyed()) wall.webContents.send('cfg', cfg);
}

// ---------- polling: cursor, clicks, fullscreen apps ----------
let wasDown = false;
setInterval(() => {
  if (!wall || wall.isDestroyed()) return;
  const b = screen.getPrimaryDisplay().bounds, p = screen.getCursorScreenPoint();
  let click = false;
  if (W32) {
    const down = (W32.GetAsyncKeyState(1) & 0x8000) !== 0;
    if (down && !wasDown) {
      try { const sp = screen.dipToScreenPoint(p), c = cls(W32.WindowFromPoint({ x: sp.x, y: sp.y }));
        click = ['SysListView32', 'SHELLDEF_VIEW', 'WorkerW', 'Progman', 'Chrome_RenderWidgetHostHWND', 'Chrome_WidgetWin_1'].includes(c); } catch {}
    }
    wasDown = down;
  }
  wall.webContents.send('input', { x: p.x - b.x, y: p.y - b.y, click });
}, 16);
setInterval(() => {
  if (!W32 || !wall || wall.isDestroyed()) return;
  try {
    const fg = W32.GetForegroundWindow(); let fs_ = false;
    if (fg) {
      const c = cls(fg);
      if (!['Progman', 'WorkerW', 'Shell_TrayWnd', 'Shell_SecondaryTrayWnd', ''].includes(c)) {
        const r = {}; W32.GetWindowRect(fg, r); const pr = screen.dipToScreenRect(null, screen.getPrimaryDisplay().bounds);
        fs_ = r.left <= pr.x && r.top <= pr.y && r.right >= pr.x + pr.width && r.bottom >= pr.y + pr.height;
        if (fs_ && (BrowserWindow.getAllWindows().some(w => w.getNativeWindowHandle().readBigUInt64LE(0) === BigInt(fg)))) fs_ = false;
      }
    }
    if (fs_ !== paused) { paused = fs_; wall.webContents.send('pause', paused); }
  } catch {}
}, 1500);

// ---------- app ----------
ipcMain.handle('cfg:get', () => cfg);
ipcMain.on('cfg:set', (_, patch) => applyCfg(patch));
ipcMain.on('quit', () => app.quit());
ipcMain.on('audio-status', (_, s) => { audioStatus = s; if (settingsWin && !settingsWin.isDestroyed()) settingsWin.webContents.send('status', { audio: s, attached }); });
ipcMain.handle('status', () => ({ audio: audioStatus, attached }));

app.whenReady().then(() => {
  W32 = loadWin32();
  session.defaultSession.setDisplayMediaRequestHandler((req, cb) => {
    desktopCapturer.getSources({ types: ['screen'] }).then(s => cb({ video: s[0], audio: 'loopback' })).catch(() => cb({}));
  });
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, '..', 'assets', 'icon.png')).resize({ width: 32, height: 32 }));
  tray.setToolTip('Koi Wallpaper');
  tray.on('click', showSettings);
  tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Settings', click: showSettings }, { label: 'Quit', click: () => app.quit() }]));
  createWall(false);
});
app.on('window-all-closed', e => e.preventDefault());
