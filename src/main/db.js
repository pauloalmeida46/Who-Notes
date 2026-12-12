const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');
const { randomUUID } = require('crypto');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS notes (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

const DEFAULT_SETTINGS = {
  soundProfile: 'velvet',
  soundEnabled: 'true',
  volume: '0.5',
  customFontFile: '',
  customFontFamily: '',
  customSoundFile: '',
  customSoundName: '',
  backgroundImageFile: '',
  themeBg: '#080808',
  themeLine: '#ffffff',
  themeLineOpacity: '80',
  themeBgOverlayOpacity: '55',
  themeText: '#e8e8e6',
  themeAccent: '#cfcfcf',
  themeFontSize: '17',
  hideWelcome: 'false',
};

class Database {
  constructor(userDataPath, wasmBinaryPath) {
    this.dbPath = path.join(userDataPath, 'pauletenotes.db');
    this.wasmBinaryPath = wasmBinaryPath;
    this.db = null;
    this.saveTimer = null;
  }

  async init() {
    const SQL = await initSqlJs({
      locateFile: () => this.wasmBinaryPath,
    });

    if (fs.existsSync(this.dbPath)) {
      const fileBuffer = fs.readFileSync(this.dbPath);
      this.db = new SQL.Database(fileBuffer);
    } else {
      this.db = new SQL.Database();
    }

    this.db.run(SCHEMA);

    // Migração: adiciona a coluna file_path a bancos criados antes dela existir.
    try {
      this.db.run('ALTER TABLE notes ADD COLUMN file_path TEXT');
    } catch (err) {
      // Só ignora o erro esperado (coluna já existe); qualquer outro motivo de
      // falha é registrado, já que silenciá-lo esconderia uma coluna ausente
      // que quebraria notes:create/list/setNoteFilePath mais à frente.
      if (!/duplicate column/i.test(err.message || '')) {
        console.error('Falha inesperada ao migrar a coluna file_path:', err);
      }
    }

    for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
      this.db.run('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)', [key, value]);
    }

    this.persist();
  }

  persist() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flushToDisk(), 150);
  }

  flushToDisk() {
    if (!this.db) return;
    const data = this.db.export();
    // Escreve num arquivo temporário e troca com rename (atômico no mesmo
    // volume) em vez de sobrescrever o .db direto: se o processo for morto
    // no meio da escrita, o pior caso é perder o .tmp, nunca corromper o
    // banco real que já estava salvo.
    const tmpPath = `${this.dbPath}.tmp`;
    fs.writeFileSync(tmpPath, Buffer.from(data));
    fs.renameSync(tmpPath, this.dbPath);
  }

  close() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.flushToDisk();
    if (this.db) this.db.close();
    this.db = null;
  }

  // ---------- Notes ----------

  listNotes() {
    const stmt = this.db.prepare(
      'SELECT id, title, created_at, updated_at, file_path FROM notes ORDER BY updated_at DESC'
    );
    const rows = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    stmt.free();
    return rows;
  }

  getNote(id) {
    const stmt = this.db.prepare('SELECT * FROM notes WHERE id = ?');
    stmt.bind([id]);
    let row = null;
    if (stmt.step()) row = stmt.getAsObject();
    stmt.free();
    return row;
  }

  createNote({ title = 'Nova anotação', content = '', filePath = null } = {}) {
    const id = randomUUID();
    const now = new Date().toISOString();
    this.db.run(
      'INSERT INTO notes (id, title, content, created_at, updated_at, file_path) VALUES (?, ?, ?, ?, ?, ?)',
      [id, title, content, now, now, filePath]
    );
    this.persist();
    return this.getNote(id);
  }

  setNoteFilePath(id, filePath) {
    this.db.run('UPDATE notes SET file_path = ? WHERE id = ?', [filePath, id]);
    this.persist();
    return this.getNote(id);
  }

  updateNoteContent(id, { title, content }) {
    const now = new Date().toISOString();
    this.db.run('UPDATE notes SET title = ?, content = ?, updated_at = ? WHERE id = ?', [
      title,
      content,
      now,
      id,
    ]);
    this.persist();
    return this.getNote(id);
  }

  renameNote(id, title) {
    const now = new Date().toISOString();
    this.db.run('UPDATE notes SET title = ?, updated_at = ? WHERE id = ?', [title, now, id]);
    this.persist();
    return this.getNote(id);
  }

  deleteNote(id) {
    this.db.run('DELETE FROM notes WHERE id = ?', [id]);
    this.persist();
  }

  // ---------- Settings ----------

  getAllSettings() {
    const stmt = this.db.prepare('SELECT key, value FROM settings');
    const result = {};
    while (stmt.step()) {
      const row = stmt.getAsObject();
      result[row.key] = row.value;
    }
    stmt.free();
    return result;
  }

  setSetting(key, value) {
    this.db.run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [key, String(value)]);
    this.persist();
  }
}

module.exports = { Database, DEFAULT_SETTINGS };
