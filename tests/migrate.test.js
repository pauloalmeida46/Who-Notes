const fs = require('fs');
const path = require('path');
const os = require('os');
const assert = require('assert');
const { migrateOldUserData } = require('../src/main/migrate');

function run() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'who-notes-migrate-test-'));

  const oldDir = path.join(base, 'Paulete Notes');
  fs.mkdirSync(oldDir);
  fs.writeFileSync(path.join(oldDir, 'pauletenotes.db'), 'FAKE-DB-CONTENT');
  fs.mkdirSync(path.join(oldDir, 'customizacao', 'fontes'), { recursive: true });
  fs.writeFileSync(path.join(oldDir, 'customizacao', 'fontes', 'font.ttf'), 'FAKE-FONT');

  // Simula o Electron/Chromium já tendo criado a pasta nova (com cache
  // interno dele) antes da nossa migração rodar — é a corrida real que
  // causava a migração nunca acontecer.
  const newDir = path.join(base, 'Who Notes');
  fs.mkdirSync(path.join(newDir, 'Cache'), { recursive: true });
  fs.writeFileSync(path.join(newDir, 'Preferences'), '{}');

  const migrated = migrateOldUserData(base, newDir);

  assert.strictEqual(migrated, true, 'migração reporta sucesso');
  assert.ok(fs.existsSync(path.join(newDir, 'pauletenotes.db')), 'db movido mesmo com pasta nova pré-existente');
  assert.strictEqual(
    fs.readFileSync(path.join(newDir, 'pauletenotes.db'), 'utf8'),
    'FAKE-DB-CONTENT',
    'conteúdo do db preservado'
  );
  assert.ok(!fs.existsSync(path.join(oldDir, 'pauletenotes.db')), 'db antigo não existe mais');
  assert.strictEqual(
    fs.readFileSync(path.join(newDir, 'customizacao', 'fontes', 'font.ttf'), 'utf8'),
    'FAKE-FONT',
    'customizacao movida'
  );
  assert.ok(fs.existsSync(path.join(newDir, 'Cache')), 'cache do Chromium não é mexido');

  // Segunda chamada precisa ser um no-op e não pode sobrescrever dados reais.
  fs.writeFileSync(path.join(newDir, 'pauletenotes.db'), 'REAL-DATA-AFTER-FIRST-RUN');
  fs.mkdirSync(oldDir, { recursive: true });
  fs.writeFileSync(path.join(oldDir, 'pauletenotes.db'), 'STALE-OLD-COPY');

  const migratedAgain = migrateOldUserData(base, newDir);
  assert.strictEqual(migratedAgain, false, 'segunda chamada não migra de novo');
  assert.strictEqual(
    fs.readFileSync(path.join(newDir, 'pauletenotes.db'), 'utf8'),
    'REAL-DATA-AFTER-FIRST-RUN',
    'segunda chamada não sobrescreve os dados novos'
  );

  fs.rmSync(base, { recursive: true, force: true });
  console.log('migrate.test.js: todos os testes passaram.');
}

try {
  run();
} catch (err) {
  console.error('migrate.test.js FALHOU:', err);
  process.exitCode = 1;
}
