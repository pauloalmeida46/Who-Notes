const { app, BrowserWindow, shell, dialog } = require('electron');
const fs = require('fs');
const path = require('path');
const { Database } = require('./db');
const { registerIpcHandlers } = require('./ipc');
const { migrateOldUserData } = require('./migrate');

app.setName('Who Notes');

try {
  migrateOldUserData(app.getPath('appData'), app.getPath('userData'));
} catch (err) {
  console.error('Falha ao migrar dados antigos do Paulete Notes:', err);
}

let mainWindow = null;
let db = null;

function resolveWasmPath() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'sql-wasm.wasm');
  }
  return path.join(__dirname, '..', '..', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm');
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#080808',
    show: false,
    autoHideMenuBar: true,
    icon: path.join(__dirname, '..', 'renderer', 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.setMenuBarVisibility(false);

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  // Antes de fechar de fato, dá uma chance pro renderer gravar qualquer
  // edição ainda pendente no debounce de 500ms (ver flushPendingSave em
  // app.js) — sem isso, fechar a janela logo após digitar podia descartar
  // a última edição, já que o autosave do renderer nunca chegava a mandar
  // o IPC pro processo principal a tempo.
  let closeConfirmed = false;
  mainWindow.on('close', (e) => {
    if (closeConfirmed) return;
    e.preventDefault();

    const flush = mainWindow.webContents
      .executeJavaScript('window.__flushPendingSave ? window.__flushPendingSave() : Promise.resolve()')
      .catch(() => {});
    const timeout = new Promise((resolve) => setTimeout(resolve, 2000));

    Promise.race([flush, timeout]).then(() => {
      closeConfirmed = true;
      mainWindow.close();
    });
  });

  await mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
}

async function initDatabase() {
  const userDataPath = app.getPath('userData');
  try {
    db = new Database(userDataPath, resolveWasmPath());
    await db.init();
  } catch (err) {
    console.error('Falha ao abrir o banco de dados:', err);

    // Tenta se recuperar: põe o arquivo corrompido de lado e começa um banco
    // novo, em vez de deixar o app simplesmente não abrir sem explicação.
    const corruptPath = path.join(userDataPath, 'pauletenotes.db');
    try {
      if (fs.existsSync(corruptPath)) {
        fs.renameSync(corruptPath, path.join(userDataPath, `pauletenotes.corrompido-${Date.now()}.db`));
      }
      db = new Database(userDataPath, resolveWasmPath());
      await db.init();
      dialog.showErrorBox(
        'Who Notes',
        'O banco de dados estava corrompido e não pôde ser aberto. Uma cópia do arquivo antigo foi guardada ' +
          'na pasta de dados (acessível em Configurações → Abrir pasta de dados), e o app foi reiniciado com ' +
          'um banco novo e vazio.'
      );
    } catch (err2) {
      console.error('Falha ao reiniciar o banco de dados:', err2);
      dialog.showErrorBox(
        'Who Notes',
        'Não foi possível abrir nem reiniciar o banco de dados. O aplicativo será fechado.'
      );
      app.quit();
      // Não relança o erro: já avisou o usuário e já chamou app.quit() aqui
      // mesmo — relançar faria o .catch() de app.whenReady() mostrar um
      // segundo diálogo de erro redundante por cima deste.
      return false;
    }
  }
  return true;
}

app.whenReady().then(async () => {
  const dbReady = await initDatabase();
  if (!dbReady) return;

  registerIpcHandlers({
    db,
    getMainWindow: () => mainWindow,
    app,
    shell,
  });

  await createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
}).catch((err) => {
  console.error('Erro inesperado ao iniciar o Who Notes:', err);
  dialog.showErrorBox('Who Notes', `Erro inesperado ao iniciar o aplicativo: ${err.message || err}`);
  app.quit();
});

app.on('window-all-closed', () => {
  if (db) db.close();
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  if (db) db.flushToDisk();
});
