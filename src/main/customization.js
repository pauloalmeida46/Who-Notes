const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

function ensureDirs(baseDir) {
  const dirs = [baseDir, path.join(baseDir, 'fontes'), path.join(baseDir, 'fundo'), path.join(baseDir, 'sons')];
  for (const dir of dirs) fs.mkdirSync(dir, { recursive: true });
}

// Remove caracteres inválidos em nomes de arquivo/pasta no Windows e aspas
// (que quebrariam a string injetada em @font-face no renderer).
function sanitizeBaseName(name) {
  return String(name || '').replace(/[\\/:*?"<>|'`]/g, '_').trim();
}

function uniqueDestPath(destDir, fileName) {
  const ext = path.extname(fileName);
  const base = path.basename(fileName, ext);
  let candidate = fileName;
  let i = 1;
  while (fs.existsSync(path.join(destDir, candidate))) {
    candidate = `${base} (${i})${ext}`;
    i++;
  }
  return path.join(destDir, candidate);
}

function copyFileInto(destDir, sourcePath) {
  fs.mkdirSync(destDir, { recursive: true });
  const fileName = path.basename(sourcePath);
  const dest = uniqueDestPath(destDir, fileName);
  fs.copyFileSync(sourcePath, dest);
  return dest;
}

function toFileUrl(absPath) {
  return pathToFileURL(absPath).href;
}

// Garante que um nome de arquivo vindo do renderer não escape da pasta esperada.
function safeFileNameWithin(dir, fileName) {
  if (!fileName) return null;
  const base = path.basename(fileName);
  if (base !== fileName) return null;
  const full = path.join(dir, base);
  if (!fs.existsSync(full)) return null;
  return full;
}

module.exports = { ensureDirs, copyFileInto, toFileUrl, sanitizeBaseName, safeFileNameWithin };
