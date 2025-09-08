const { app, BrowserWindow, Menu, shell, ipcMain, nativeImage, dialog } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');
const fs = require('fs');
const fsp = require('fs/promises');
const mm = require('music-metadata');

let mainWindow = null;

function createWindow() {
  const isDev = process.env.VITE_DEV_SERVER_URL;
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 720,
    minWidth: 800,
    minHeight: 540,
    backgroundColor: '#0b0b10',
    show: false,
    frame: false,
    titleBarStyle: 'hidden',
    icon: path.join(process.cwd(), 'icon.png'),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, 'preload.cjs'),
      webSecurity: false,
      allowRunningInsecureContent: true
    }
  });

  mainWindow.once('ready-to-show', () => mainWindow && mainWindow.show());

  if (isDev) {
    mainWindow.loadURL(isDev);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

app.whenReady().then(() => {
  // Hide the application menu bar
  Menu.setApplicationMenu(null);
  createWindow();
});

ipcMain.handle('scan-audio', async (_e, dir) => {
  const bases = [];
  if (dir) bases.push(dir);
  try { bases.push(app.getPath('music')); } catch {}
  bases.push(process.cwd());
  const seen = new Set();
  const entries = [];
  const walk = (p) => {
    let items = [];
    try { items = fs.readdirSync(p, { withFileTypes: true }); } catch { return; }
    for (const it of items) {
      const fp = path.join(p, it.name);
      if (it.isDirectory()) walk(fp);
      else if (/\.mp3$/i.test(it.name)) {
        if (!seen.has(fp)) { seen.add(fp); entries.push(fp); }
      }
    }
  };
  for (const b of bases) walk(b);
  const tracks = [];
  for (const file of entries.slice(0, 200)) {
    try {
      const meta = await mm.parseFile(file, { duration: true });
      const title = meta.common.title || path.basename(file);
      const artist = meta.common.artist || '';
      const year = meta.common.year || 0;
      const gain = (meta.common && (meta.common.replaygain_track_gain || meta.common.trackGain)) || null;
      let coverDataUrl;
      const pic = meta.common.picture?.[0];
      if (pic) {
        const mime = pic.format || 'image/jpeg';
        const b64 = Buffer.from(pic.data).toString('base64');
        coverDataUrl = `data:${mime};base64,${b64}`;
      } else {
        // Fallback to OS file icon as artwork
        try {
          const icon = await app.getFileIcon(file, { size: 'large' });
          if (icon && !icon.isEmpty()) {
            coverDataUrl = icon.toDataURL();
          }
        } catch {}
      }
      tracks.push({ title, artist, year, gain, file, fileUrl: pathToFileURL(file).href, cover: coverDataUrl, duration: meta.format.duration || 0 });
    } catch {
      let coverDataUrl;
      try {
        const icon = await app.getFileIcon(file, { size: 'large' });
        if (icon && !icon.isEmpty()) coverDataUrl = icon.toDataURL();
      } catch {}
      tracks.push({ title: path.basename(file), artist: '', year: 0, gain: null, file, fileUrl: pathToFileURL(file).href, cover: coverDataUrl, duration: 0 });
    }
  }
  return tracks;
});

ipcMain.handle('probe-cover', async (_e, file) => {
  try {
    const meta = await mm.parseFile(file, { duration: false });
    const pic = meta.common.picture?.[0];
    if (pic) {
      const mime = pic.format || 'image/jpeg';
      const b64 = Buffer.from(pic.data).toString('base64');
      return `data:${mime};base64,${b64}`;
    }
  } catch {}
  try {
    const icon = await app.getFileIcon(file, { size: 'large' });
    if (icon && !icon.isEmpty()) return icon.toDataURL();
  } catch {}
  return null;
});

// Read .lrc lyrics file next to an audio file
// removed lyrics support IPC

ipcMain.handle('choose-music-dir', async () => {
  try {
    const res = await dialog.showOpenDialog({ properties: ['openDirectory'] });
    if (res.canceled || !res.filePaths || res.filePaths.length === 0) return null;
    return res.filePaths[0];
  } catch {
    return null;
  }
});

// Window control handlers
ipcMain.handle('minimize-window', () => {
  if (mainWindow) {
    mainWindow.minimize();
  }
});

ipcMain.handle('maximize-window', () => {
  if (mainWindow) {
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
  }
});

ipcMain.handle('close-window', () => {
  if (mainWindow) {
    mainWindow.close();
  }
});


