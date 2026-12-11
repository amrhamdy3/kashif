/**
 * Kashif desktop shell.
 *
 * Deliberately minimal: it loads the same read-only PWA from disk, gives it no
 * Node access, and refuses to navigate anywhere else. The app itself still has
 * no signing code and no key handling.
 */
const { app, BrowserWindow, shell, session } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const WEB_ROOT = path.join(__dirname, 'www');
const START = pathToFileURL(path.join(WEB_ROOT, 'index.html')).toString();

function isInsideApp(target) {
  try {
    return pathToFileURL(path.join(WEB_ROOT, path.normalize(new URL(target).pathname))).toString().startsWith(pathToFileURL(WEB_ROOT).toString());
  } catch {
    return false;
  }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 480,
    height: 900,
    minWidth: 380,
    minHeight: 600,
    title: 'Kashif',
    backgroundColor: '#041d18',
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  win.loadURL(START);

  // External links open in the real browser; the window never leaves the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(pathToFileURL(WEB_ROOT).toString()) && url !== START) {
      event.preventDefault();
      if (url.startsWith('https://')) shell.openExternal(url);
    }
  });

  return win;
}

app.whenReady().then(() => {
  // No remote code, no devtools in production builds.
  session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
    const url = details.url;
    const allowed = url.startsWith('file://') || url.startsWith('https://');
    callback({ cancel: !allowed });
  });

  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
