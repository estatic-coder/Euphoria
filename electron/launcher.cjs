const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');
const FRONTEND_DIR = path.join(ROOT_DIR, 'frontend');
const DIST_INDEX = path.join(FRONTEND_DIR, 'dist', 'index.html');
const IS_WIN = process.platform === 'win32';

function findElectronBinary() {
  if (process.env.ELECTRON_BIN && fs.existsSync(process.env.ELECTRON_BIN)) {
    return process.env.ELECTRON_BIN;
  }

  // Resolve npm-installed electron binary cleanly on Windows, macOS, and Linux
  try {
    const resolved = require('electron');
    if (typeof resolved === 'string' && fs.existsSync(resolved)) {
      return resolved;
    }
  } catch {
    // Not installed via npm; fall back to system/local binaries
  }

  const candidates = IS_WIN
    ? [
        path.join(ROOT_DIR, 'node_modules', 'electron', 'dist', 'electron.exe'),
        path.join(ROOT_DIR, 'electron', 'dist', 'electron.exe'),
      ]
    : [
        path.join(ROOT_DIR, 'node_modules', '.bin', 'electron'),
        '/usr/bin/electron43',
        '/usr/bin/electron40',
        '/usr/bin/electron',
        '/usr/local/bin/electron',
      ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

if (!fs.existsSync(DIST_INDEX)) {
  console.log('Building Euphoria frontend...');
  const npmCmd = IS_WIN ? 'npm.cmd' : 'npm';
  const buildResult = spawnSync(npmCmd, ['--prefix', FRONTEND_DIR, 'run', 'build'], {
    stdio: 'inherit',
    shell: IS_WIN,
  });
  if (buildResult.status !== 0) {
    process.exit(buildResult.status || 1);
  }
}

const electronBin = findElectronBinary();
if (!electronBin) {
  console.error(
    IS_WIN
      ? 'Could not locate Electron. Run "npm install --no-save electron" or "powershell -ExecutionPolicy Bypass -File scripts\\install.ps1".'
      : 'Could not locate an Electron binary. Install electron43/electron or set ELECTRON_BIN.'
  );
  process.exit(1);
}

const args = [ROOT_DIR, ...process.argv.slice(2)];
const childEnv = { ...process.env };
delete childEnv.ELECTRON_RUN_AS_NODE;
delete childEnv.ELECTRON_NO_ATTACH_CONSOLE;

const child = spawn(electronBin, args, {
  cwd: ROOT_DIR,
  env: childEnv,
  stdio: 'inherit',
});

child.on('exit', (code) => {
  process.exit(code ?? 0);
});
