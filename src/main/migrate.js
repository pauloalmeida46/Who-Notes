const fs = require('fs');
const path = require('path');

// Move só o banco de dados e a pasta de customização (fontes/fundo/sons) da
// pasta antiga "Paulete Notes" para a nova "Who Notes". Não move a pasta
// inteira: o Electron/Chromium já cria sozinho (antes mesmo do whenReady)
// subpastas internas de cache dentro da pasta userData nova, então checar
// "a pasta nova não existe" não é confiável — checar o arquivo do banco é.
function migrateOldUserData(appDataDir, newDir) {
  const oldDir = path.join(appDataDir, 'Paulete Notes');
  const oldDb = path.join(oldDir, 'pauletenotes.db');
  const newDb = path.join(newDir, 'pauletenotes.db');

  if (!fs.existsSync(oldDb) || fs.existsSync(newDb)) return false;

  fs.mkdirSync(newDir, { recursive: true });
  fs.renameSync(oldDb, newDb);

  const oldCustomDir = path.join(oldDir, 'customizacao');
  const newCustomDir = path.join(newDir, 'customizacao');
  if (fs.existsSync(oldCustomDir) && !fs.existsSync(newCustomDir)) {
    fs.renameSync(oldCustomDir, newCustomDir);
  }

  return true;
}

module.exports = { migrateOldUserData };
