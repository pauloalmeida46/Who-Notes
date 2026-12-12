const { ipcMain, dialog } = require('electron');
const fs = require('fs');
const path = require('path');
const customization = require('./customization');

function registerIpcHandlers({ db, getMainWindow, app, shell }) {
  const customDir = path.join(app.getPath('userData'), 'customizacao');
  customization.ensureDirs(customDir);
  const fontsDir = path.join(customDir, 'fontes');
  const backgroundDir = path.join(customDir, 'fundo');
  const soundsDir = path.join(customDir, 'sons');

  ipcMain.handle('notes:list', () => db.listNotes());

  ipcMain.handle('notes:get', (_event, id) => db.getNote(id));

  ipcMain.handle('notes:create', (_event, payload) => db.createNote(payload));

  ipcMain.handle('notes:update', (_event, { id, title, content }) =>
    db.updateNoteContent(id, { title, content })
  );

  ipcMain.handle('notes:rename', (_event, { id, title }) => db.renameNote(id, title));

  ipcMain.handle('notes:delete', (_event, id) => {
    db.deleteNote(id);
    return true;
  });

  ipcMain.handle('settings:getAll', () => db.getAllSettings());

  ipcMain.handle('settings:set', (_event, { key, value }) => {
    db.setSetting(key, value);
    return true;
  });

  ipcMain.handle('app:openDataFolder', () => {
    shell.openPath(app.getPath('userData'));
    return true;
  });

  ipcMain.handle('app:getVersion', () => app.getVersion());

  ipcMain.handle('notes:importTxt', async () => {
    const win = getMainWindow();
    const result = await dialog.showOpenDialog(win, {
      title: 'Importar anotação (.txt)',
      properties: ['openFile'],
      filters: [{ name: 'Arquivos de texto', extensions: ['txt'] }],
    });

    if (result.canceled || result.filePaths.length === 0) return null;

    const filePath = result.filePaths[0];
    const content = fs.readFileSync(filePath, 'utf-8');
    const title = path.basename(filePath, path.extname(filePath));
    // A nota importada já nasce "ligada" ao arquivo de origem: o próximo
    // "Salvar" grava direto nele, sem precisar perguntar onde salvar.
    return db.createNote({ title, content, filePath });
  });

  // "Salvar": se a anotação já está ligada a um arquivo .txt (importada ou
  // salva antes), grava direto nele. Senão, abre o gerenciador de arquivos
  // (Salvar como) e passa a ligar a anotação a esse arquivo escolhido.
  ipcMain.handle('notes:saveToFile', async (_event, id) => {
    const note = db.getNote(id);
    if (!note) return { saved: false };

    if (note.file_path) {
      fs.writeFileSync(note.file_path, note.content ?? '', 'utf-8');
      return { saved: true, filePath: note.file_path };
    }

    const win = getMainWindow();
    const result = await dialog.showSaveDialog(win, {
      title: 'Salvar anotação',
      defaultPath: `${sanitizeFilename(note.title) || 'anotacao'}.txt`,
      filters: [{ name: 'Arquivos de texto', extensions: ['txt'] }],
    });

    if (result.canceled || !result.filePath) return { saved: false };

    fs.writeFileSync(result.filePath, note.content ?? '', 'utf-8');
    db.setNoteFilePath(id, result.filePath);
    return { saved: true, filePath: result.filePath };
  });

  // ---------- Personalização: fonte ----------

  ipcMain.handle('customization:pickFont', async () => {
    const win = getMainWindow();
    const result = await dialog.showOpenDialog(win, {
      title: 'Selecionar fonte personalizada',
      properties: ['openFile'],
      filters: [{ name: 'Fontes', extensions: ['ttf', 'otf'] }],
    });
    if (result.canceled || !result.filePaths[0]) return null;

    const dest = customization.copyFileInto(fontsDir, result.filePaths[0]);
    const fileName = path.basename(dest);
    const family = customization.sanitizeBaseName(path.basename(dest, path.extname(dest))) || 'FontePersonalizada';

    db.setSetting('customFontFile', fileName);
    db.setSetting('customFontFamily', family);

    return { fileName, family, url: customization.toFileUrl(dest) };
  });

  ipcMain.handle('customization:resetFont', () => {
    db.setSetting('customFontFile', '');
    db.setSetting('customFontFamily', '');
    return true;
  });

  // ---------- Personalização: imagem de fundo ----------

  ipcMain.handle('customization:pickBackground', async () => {
    const win = getMainWindow();
    const result = await dialog.showOpenDialog(win, {
      title: 'Selecionar imagem de fundo',
      properties: ['openFile'],
      filters: [{ name: 'Imagens', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
    });
    if (result.canceled || !result.filePaths[0]) return null;

    const dest = customization.copyFileInto(backgroundDir, result.filePaths[0]);
    const fileName = path.basename(dest);
    db.setSetting('backgroundImageFile', fileName);

    return { fileName, url: customization.toFileUrl(dest) };
  });

  ipcMain.handle('customization:resetBackground', () => {
    db.setSetting('backgroundImageFile', '');
    return true;
  });

  // ---------- Personalização: som de digitação personalizado (um único slot) ----------

  ipcMain.handle('customization:pickCustomSound', async () => {
    const win = getMainWindow();
    const result = await dialog.showOpenDialog(win, {
      title: 'Selecionar áudio de digitação personalizado',
      properties: ['openFile'],
      filters: [{ name: 'Áudios', extensions: ['wav', 'mp3', 'ogg'] }],
    });
    if (result.canceled || !result.filePaths[0]) return null;

    // Copia o novo arquivo primeiro: se isso falhar (disco cheio, origem
    // sumiu etc.), o áudio personalizado anterior continua intacto em vez de
    // o usuário ficar sem nenhum dos dois.
    const dest = customization.copyFileInto(soundsDir, result.filePaths[0]);
    const fileName = path.basename(dest);
    const name = customization.sanitizeBaseName(path.basename(dest, path.extname(dest))) || 'Personalizado';

    // Só existe um áudio personalizado por vez: agora que a cópia deu certo,
    // remove qualquer outro arquivo que tenha sobrado na pasta.
    for (const existing of fs.readdirSync(soundsDir)) {
      if (existing !== fileName) {
        fs.rmSync(path.join(soundsDir, existing), { force: true });
      }
    }

    db.setSetting('customSoundFile', fileName);
    db.setSetting('customSoundName', name);

    return { fileName, name, url: customization.toFileUrl(dest) };
  });

  // ---------- Personalização: resolver URLs salvas ----------

  ipcMain.handle('customization:resolveUrl', (_event, { kind, fileName }) => {
    const dirByKind = { font: fontsDir, background: backgroundDir, sound: soundsDir };
    const dir = dirByKind[kind];
    if (!dir) return null;
    const full = customization.safeFileNameWithin(dir, fileName);
    if (!full) return null;
    return customization.toFileUrl(full);
  });
}

function sanitizeFilename(name) {
  return String(name || '').replace(/[\\/:*?"<>|]/g, '_').trim();
}

module.exports = { registerIpcHandlers };
