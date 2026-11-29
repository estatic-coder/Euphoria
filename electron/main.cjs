const { app, BrowserWindow, Menu, dialog, ipcMain, shell } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');
const BACKEND_DIR = path.join(ROOT_DIR, 'backend');
const FRONTEND_DIST = path.join(ROOT_DIR, 'frontend', 'dist');
const IS_WIN = process.platform === 'win32';
const DATA_DIR = IS_WIN
  ? path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'euphoria')
  : path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share'), 'euphoria');
const USER_DATA_DIR = IS_WIN
  ? path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'euphoria')
  : path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'euphoria');
const ENV_FILE = fs.existsSync(path.join(BACKEND_DIR, '.env'))
  ? path.join(BACKEND_DIR, '.env')
  : path.join(USER_DATA_DIR, '.env');
const MONGO_DB_PATH = path.join(DATA_DIR, 'mongodb');
const MONGO_LOG_PATH = path.join(DATA_DIR, 'mongod.log');

let mainWindow = null;
let mongoProcess = null;
let backendProcess = null;
let serverPort = null;
let mongoManaged = false;
let downloadsDir = path.join(os.homedir(), 'Music', 'Euphoria');
let isQuitting = false;

app.setName('Euphoria');
fs.mkdirSync(USER_DATA_DIR, { recursive: true });
app.setPath('userData', USER_DATA_DIR);
if (process.platform === 'linux') {
  app.setDesktopName('euphoria.desktop');
}

const gotSingleLock = app.requestSingleInstanceLock();
if (!gotSingleLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

function parseEnvFile(filePath) {
  const vars = {};
  if (!fs.existsSync(filePath)) return vars;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex === -1) continue;
    const key = line.slice(0, eqIndex).trim();
    let val = line.slice(eqIndex + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    vars[key] = val;
  }
  return vars;
}

function canConnectTcp(host, port, timeoutMs = 400) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    const done = (ok) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
  });
}

function findAvailablePort(preferredPort) {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', () => {
      const fallback = net.createServer();
      fallback.unref();
      fallback.on('error', reject);
      fallback.listen(0, '127.0.0.1', () => {
        const { port } = fallback.address();
        fallback.close(() => resolve(port));
      });
    });
    server.listen(preferredPort, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

function findWindowsMongod() {
  if (!IS_WIN) return [];
  const roots = [
    process.env.ProgramFiles || 'C:\\Program Files',
    process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)',
  ];
  const found = [];
  for (const root of roots) {
    const serverDir = path.join(root, 'MongoDB', 'Server');
    if (!fs.existsSync(serverDir)) continue;
    try {
      const versions = fs.readdirSync(serverDir).sort().reverse();
      for (const ver of versions) {
        found.push(path.join(serverDir, ver, 'bin', 'mongod.exe'));
      }
    } catch {
      // ignore unreadable directories
    }
  }
  found.push('C:\\mongodb\\bin\\mongod.exe');
  return found;
}

function findExecutable(candidates) {
  const pathEntries = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  for (const candidate of candidates) {
    if (path.isAbsolute(candidate)) {
      if (fs.existsSync(candidate)) return candidate;
      continue;
    }
    for (const dir of pathEntries) {
      const full = path.join(dir, candidate);
      if (fs.existsSync(full)) return full;
    }
  }
  return null;
}

async function waitForTcp(host, port, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await canConnectTcp(host, port, 300)) return true;
    await new Promise((r) => setTimeout(r, 200));
  }
  return false;
}

async function ensureMongoUri(envVars) {
  const configuredUri = process.env.MONGO_URI || envVars.MONGO_URI;
  if (configuredUri && !configuredUri.includes('<user>')) {
    return configuredUri;
  }

  // Reuse an already running local MongoDB on default port if available
  if (await canConnectTcp('127.0.0.1', 27017, 400)) {
    return 'mongodb://127.0.0.1:27017/euphoria';
  }

  const mongodBin = findExecutable([
    process.env.MONGOD_PATH || '',
    ...(IS_WIN ? ['mongod.exe', ...findWindowsMongod()] : ['/usr/bin/mongod', '/usr/local/bin/mongod']),
    'mongod',
  ].filter(Boolean));

  if (!mongodBin) {
    throw new Error('MongoDB (mongod) was not found on this machine and no MONGO_URI is configured.');
  }

  fs.mkdirSync(MONGO_DB_PATH, { recursive: true });
  const mongoPort = await findAvailablePort(27017);

  updateSplashStatus('Starting local database...');
  mongoProcess = spawn(
    mongodBin,
    [
      '--dbpath', MONGO_DB_PATH,
      '--bind_ip', '127.0.0.1',
      '--port', String(mongoPort),
      '--logpath', MONGO_LOG_PATH,
      '--logappend',
    ],
    {
      stdio: 'ignore',
      detached: false,
    }
  );
  mongoManaged = true;

  mongoProcess.once('exit', (code) => {
    if (!isQuitting && code !== 0) {
      console.error(`mongod exited unexpectedly with code ${code}. Check ${MONGO_LOG_PATH}`);
    }
  });

  const ready = await waitForTcp('127.0.0.1', mongoPort, 15000);
  if (!ready) {
    throw new Error(`Local MongoDB failed to start on port ${mongoPort}. Check ${MONGO_LOG_PATH}`);
  }

  return `mongodb://127.0.0.1:${mongoPort}/euphoria`;
}

function waitForHealth(port, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const check = () => {
      const req = http.get(`http://127.0.0.1:${port}/health`, (res) => {
        res.resume();
        if (res.statusCode === 200) return resolve();
        retry();
      });
      req.on('error', retry);
      req.setTimeout(1000, () => {
        req.destroy();
        retry();
      });
    };
    const retry = () => {
      if (Date.now() >= deadline) {
        return reject(new Error(`Euphoria backend did not become ready on port ${port}`));
      }
      setTimeout(check, 200);
    };
    check();
  });
}

async function startBackend(envVars, mongoUri) {
  if (!fs.existsSync(path.join(FRONTEND_DIST, 'index.html'))) {
    throw new Error(
      'Frontend build is missing (frontend/dist/index.html). Run "npm run build" in the Euphoria folder first.'
    );
  }

  const nodeBin = findExecutable(
    IS_WIN
      ? [
          'node.exe',
          path.join(process.env.ProgramFiles || 'C:\\Program Files', 'nodejs', 'node.exe'),
          'node',
        ]
      : ['/usr/bin/node', '/usr/local/bin/node', 'node']
  );
  const port = await findAvailablePort(Number(process.env.PORT || envVars.PORT || 5001));
  serverPort = port;

  const spawnCmd = nodeBin || process.execPath;
  const spawnEnv = {
    ...process.env,
    ...envVars,
    PORT: String(port),
    HOST: '127.0.0.1',
    MONGO_URI: mongoUri,
    DOWNLOADS_DIR: downloadsDir,
    SERVE_FRONTEND: 'true',
    FRONTEND_DIST: FRONTEND_DIST,
    FRONTEND_URL: `http://127.0.0.1:${port}`,
  };
  if (!nodeBin) {
    spawnEnv.ELECTRON_RUN_AS_NODE = '1';
  }

  updateSplashStatus('Launching Euphoria server...');
  backendProcess = spawn(spawnCmd, ['server.js'], {
    cwd: BACKEND_DIR,
    env: spawnEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  backendProcess.stdout.on('data', (chunk) => {
    process.stdout.write(`[backend] ${chunk}`);
  });
  backendProcess.stderr.on('data', (chunk) => {
    process.stderr.write(`[backend] ${chunk}`);
  });

  backendProcess.once('exit', (code) => {
    if (!isQuitting && code !== 0) {
      console.error(`Backend exited unexpectedly with code ${code}`);
    }
  });

  await waitForHealth(port, 20000);
  return port;
}

function updateSplashStatus(msg) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents
      .executeJavaScript(`window.setSplashStatus && window.setSplashStatus(${JSON.stringify(msg)})`)
      .catch(() => {});
  }
}

function showSplashError(msg) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents
      .executeJavaScript(`window.setSplashError && window.setSplashError(${JSON.stringify(msg)})`)
      .catch(() => {});
  }
}

function buildMenu() {
  const template = [
    {
      label: 'Euphoria',
      submenu: [
        {
          label: 'Open Music Folder',
          accelerator: 'CmdOrCtrl+Shift+O',
          click: () => {
            fs.mkdirSync(downloadsDir, { recursive: true });
            shell.openPath(downloadsDir);
          },
        },
        { type: 'separator' },
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  const iconPath = path.join(__dirname, 'assets', IS_WIN ? 'icon.ico' : 'icon.png');
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 900,
    minHeight: 620,
    backgroundColor: '#000000',
    title: 'Euphoria',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://127.0.0.1:')) {
      return { action: 'allow' };
    }
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.loadFile(path.join(__dirname, 'splash.html'));
}

function registerIpcHandlers() {
  ipcMain.handle('euphoria:select-directory', async () => {
    if (!mainWindow) return null;
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Export Folder',
      defaultPath: downloadsDir,
      properties: ['openDirectory', 'createDirectory'],
    });
    if (result.canceled || !result.filePaths.length) return null;
    return result.filePaths[0];
  });

  ipcMain.handle('euphoria:save-track', async (_event, { targetDir, fileName, downloadUrl }) => {
    if (!targetDir || !fileName || !downloadUrl) {
      throw new Error('Missing export arguments');
    }
    const parsedUrl = new URL(downloadUrl);
    if (parsedUrl.hostname !== '127.0.0.1' || Number(parsedUrl.port) !== serverPort) {
      throw new Error('Blocked unexpected download origin');
    }

    const safeFileName = path.basename(fileName).replace(/[<>:"/\\|?*\x00-\x1f]/g, '') || 'track.mp3';
    const destPath = path.join(targetDir, safeFileName);
    const res = await fetch(downloadUrl);
    if (!res.ok) {
      throw new Error(`Download failed (${res.status})`);
    }
    const arrayBuffer = await res.arrayBuffer();
    fs.writeFileSync(destPath, Buffer.from(arrayBuffer));
    return destPath;
  });

  ipcMain.handle('euphoria:open-music-folder', async () => {
    fs.mkdirSync(downloadsDir, { recursive: true });
    return shell.openPath(downloadsDir);
  });

  ipcMain.handle('euphoria:get-app-info', async () => ({
    downloadsDir,
    dataDir,
    port: serverPort,
    mongoManaged,
  }));
}

function cleanupChildren() {
  if (backendProcess && !backendProcess.killed) {
    backendProcess.kill();
  }
  if (mongoProcess && !mongoProcess.killed) {
    mongoProcess.kill();
  }
}

function startApp() {
  app.whenReady().then(async () => {
  const envVars = parseEnvFile(ENV_FILE);
  if (process.env.DOWNLOADS_DIR || envVars.DOWNLOADS_DIR) {
    downloadsDir = path.resolve(BACKEND_DIR, process.env.DOWNLOADS_DIR || envVars.DOWNLOADS_DIR);
  }
  fs.mkdirSync(downloadsDir, { recursive: true });

  buildMenu();
  registerIpcHandlers();
  createWindow();

  // Allow dev URL override if launching with Vite dev server
  if (process.env.EUPHORIA_DEV_URL) {
    const devMongoUri = await ensureMongoUri(envVars).catch((err) => {
      showSplashError(err.message);
      return null;
    });
    if (!devMongoUri) return;
    try {
      await startBackend(envVars, devMongoUri);
      await mainWindow.loadURL(process.env.EUPHORIA_DEV_URL);
    } catch (err) {
      showSplashError(err.message);
    }
    return;
  }

  try {
    const mongoUri = await ensureMongoUri(envVars);
    const port = await startBackend(envVars, mongoUri);
    await mainWindow.loadURL(`http://127.0.0.1:${port}`);
    if (process.env.EUPHORIA_SMOKE_TEST === '1') {
      const hasBridge = await mainWindow.webContents.executeJavaScript(
        'Boolean(window.euphoriaDesktop && window.euphoriaDesktop.isDesktop)'
      );
      const title = await mainWindow.webContents.executeJavaScript('document.title');
      console.log('ELECTRON_SMOKE_PASS', JSON.stringify({ port, hasBridge, title }));
      app.quit();
    }
  } catch (err) {
    console.error('Startup error:', err);
    showSplashError(err.message);
    if (process.env.EUPHORIA_SMOKE_TEST === '1') {
      app.exit(1);
    }
  }
  });
}

if (gotSingleLock) {
  startApp();
}

app.on('before-quit', () => {
  isQuitting = true;
  cleanupChildren();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
