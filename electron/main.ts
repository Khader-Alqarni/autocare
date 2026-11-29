import { app, BrowserWindow, dialog, shell } from 'electron';
import path from 'path';
import { startAutoCareServer } from '../server';

process.env.AUTOCARE_EMBEDDED = 'true';

let mainWindow: BrowserWindow | null = null;
let serverHandle: Awaited<ReturnType<typeof startAutoCareServer>> | null = null;

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }
      mainWindow.focus();
    }
  });
}

function getIconPath(): string {
  const iconFile = process.platform === 'win32' ? 'icon.ico' : 'icon.png';
  if (app.isPackaged) {
    return path.join(process.resourcesPath, iconFile);
  }
  return path.resolve(__dirname, '../build', iconFile);
}

async function createMainWindow(url: string): Promise<void> {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 1024,
    minHeight: 700,
    title: 'AutoCare — Smart Vehicle Maintenance',
    icon: getIconPath(),
    autoHideMenuBar: true,
    show: false,
    backgroundColor: '#0B0F17',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url: targetUrl }) => {
    if (targetUrl.startsWith('http://') || targetUrl.startsWith('https://')) {
      shell.openExternal(targetUrl);
    }
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  await mainWindow.loadURL(url);
}

app.whenReady().then(async () => {
  if (!gotTheLock) return;

  try {
    const isPackaged = app.isPackaged;
    const isProd = isPackaged || process.env.NODE_ENV === 'production';

    const dbPath = isPackaged
      ? path.join(app.getPath('userData'), 'data', 'autocare.db')
      : path.resolve(process.cwd(), 'data', 'autocare.db');

    const distDir = isPackaged
      ? path.join(app.getAppPath(), 'dist')
      : path.resolve(process.cwd(), 'dist');

    serverHandle = await startAutoCareServer({
      port: isProd ? 0 : 3000,
      host: '127.0.0.1',
      dbPath,
      distDir,
      isProd,
    });

    await createMainWindow(`http://127.0.0.1:${serverHandle.port}`);
  } catch (err) {
    dialog.showErrorBox(
      'AutoCare Startup Error',
      `Failed to start AutoCare local service:\n${(err as Error).message}`
    );
    app.quit();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

let isQuitting = false;
app.on('before-quit', async (event) => {
  if (isQuitting || !serverHandle) return;
  event.preventDefault();
  isQuitting = true;
  try {
    await serverHandle.close();
  } finally {
    serverHandle = null;
    app.quit();
  }
});
