const fs = require('fs');
const path = require('path');
const os = require('os');
const assert = require('assert');
const { Database } = require('../src/main/db');

const WASM_PATH = path.join(__dirname, '..', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm');

async function run() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'who-notes-db-test-'));

  let db = new Database(dir, WASM_PATH);
  await db.init();

  const settings = db.getAllSettings();
  assert.strictEqual(settings.soundProfile, 'velvet', 'settings padrão soundProfile');
  assert.strictEqual(settings.volume, '0.5', 'settings padrão volume');

  const note = db.createNote({ title: 'Teste', content: 'Conteúdo com acentuação: ção ã é' });
  assert.ok(note.id, 'nota criada com id');
  assert.strictEqual(note.title, 'Teste', 'título correto na criação');
  assert.strictEqual(db.listNotes().length, 1, 'listNotes retorna 1 nota');

  const updated = db.updateNoteContent(note.id, { title: 'Teste 2', content: 'Novo conteúdo' });
  assert.strictEqual(updated.title, 'Teste 2', 'updateNoteContent atualiza título');
  assert.notStrictEqual(updated.updated_at, note.created_at, 'updated_at avançou');

  const imported = db.createNote({ title: 'Importada', content: 'x', filePath: 'C:/fake/caminho.txt' });
  const linked = db.setNoteFilePath(note.id, 'C:/fake/outro.txt');
  assert.strictEqual(linked.file_path, 'C:/fake/outro.txt', 'setNoteFilePath grava o caminho');
  assert.strictEqual(
    db.listNotes().find((n) => n.id === imported.id).file_path,
    'C:/fake/caminho.txt',
    'listNotes retorna file_path das notas importadas'
  );

  db.setSetting('soundProfile', 'click');
  assert.strictEqual(db.getAllSettings().soundProfile, 'click', 'setSetting grava novo perfil de som');

  db.deleteNote(imported.id);
  assert.strictEqual(db.listNotes().length, 1, 'listNotes retorna 1 nota após exclusão');

  // Contrato que o app.js depende: atualizar uma nota já excluída não deve
  // lançar erro, só retornar null — foi exatamente a falta dessa checagem no
  // renderer que causava uma exceção ao excluir uma nota com edição pendente.
  const updateAfterDelete = db.updateNoteContent(imported.id, { title: 'x', content: 'y' });
  assert.strictEqual(updateAfterDelete, null, 'updateNoteContent numa nota excluída retorna null, não lança erro');

  db.close();

  // Reabre o mesmo diretório simulando reiniciar o app.
  db = new Database(dir, WASM_PATH);
  await db.init();

  const reloaded = db.listNotes();
  assert.strictEqual(reloaded.length, 1, 'nota persiste após reabrir o banco');
  assert.strictEqual(reloaded[0].title, 'Teste 2', 'título persistido corretamente após reabrir');
  assert.strictEqual(db.getAllSettings().soundProfile, 'click', 'configuração persistida após reabrir');

  db.close();
  fs.rmSync(dir, { recursive: true, force: true });

  console.log('db.test.js: todos os testes passaram.');
}

run().catch((err) => {
  console.error('db.test.js FALHOU:', err);
  process.exitCode = 1;
});
