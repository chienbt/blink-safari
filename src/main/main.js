import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, ipcMain, Menu, session } from 'electron';
import { readKey, readSettings } from './settings.js';
import { chooseVulkan } from './vulkan.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const vulkan = chooseVulkan();   // asked while the window opens, takes about a second
let consent = false;   // the camera stays blocked for the window until the player says yes

function lockDown(win) {
  // The page is local. It may use the camera after consent, and nothing else.
  const mayUseCamera = (wc, permission, details) =>
    wc === win.webContents && permission === 'media' && consent &&
    !(details?.mediaTypes ?? [details?.mediaType]).includes('audio');
  session.defaultSession.setPermissionRequestHandler((wc, permission, done, details) => done(mayUseCamera(wc, permission, details)));
  session.defaultSession.setPermissionCheckHandler((wc, permission, _origin, details) => mayUseCamera(wc, permission, details));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
}

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  const win = new BrowserWindow({
    width: 1280, height: 720, minWidth: 1024, minHeight: 640, useContentSize: true,
    backgroundColor: '#a9ddd6', title: 'Blink Safari',
    webPreferences: { preload: path.join(root, 'dist', 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  lockDown(win);

  const vulkanLine = await vulkan;
  if (vulkanLine) console.log(`Blink Safari: ${vulkanLine}`);
  if (win.isDestroyed()) return;   // closed again before the game was ready

  let sdkProblem = '';
  try {
    const { bindSmartSpectraIpc } = await import('@smartspectra/node-sdk/main');
    bindSmartSpectraIpc(win);
  } catch (e) {
    sdkProblem = e.message;   // the keyboard game and the replay still work
  }

  const fromUs = (event) => event.sender === win.webContents;
  ipcMain.handle('safari:settings', (e) => (fromUs(e) ? { ...readSettings(process.env, process.argv), sdkProblem, smallPicture: vulkanLine !== '' } : null));
  ipcMain.handle('safari:consent', (e, given) => { if (fromUs(e)) consent = given === true; });
  ipcMain.handle('safari:key', (e) => (fromUs(e) && consent ? readKey(process.env) : ''));

  await win.loadFile(path.join(root, 'dist', 'index.html'));
});

app.on('window-all-closed', () => app.quit());
