# Who Notes

Bloco de notas pessoal, minimalista e escuro, com sons ASMR de digitação, feito para rodar como aplicativo desktop nativo no Windows.

## 1. Stack e arquitetura

| Camada | Escolha | Por quê |
|---|---|---|
| Desktop shell | **Electron** | Única opção viável sem instalar toolchain extra (Rust/MSVC C++ não estão disponíveis nesta máquina); gera `.exe`/instalador de forma confiável com `electron-builder`. |
| Interface | HTML/CSS/JS puro (sem framework) | Interface minimalista não precisa de build step de framework; menos peso, mais fácil de manter. |
| Banco de dados | **SQLite via `sql.js`** (SQLite compilado para WebAssembly) | O requisito original sugeria SQLite, mas o `better-sqlite3` nativo exige Visual Studio Build Tools (não instalados aqui e confirmado por teste). `sql.js` entrega o mesmo formato de arquivo `.db`/SQL real, 100% em JavaScript/WASM, sem compilação nativa — build e instalação ficam confiáveis em qualquer máquina Windows. |
| Sons de digitação | **Web Audio API (síntese em tempo real)** | Em vez de usar arquivos de áudio de origem incerta (risco de direitos autorais, citado como preocupação no pedido), os 4 perfis de som são sintetizados proceduralmente (ruído filtrado + osciladores). Resultado: zero dependência de licenciamento, funciona 100% offline, arquivo final mais leve. |
| Empacotamento | **electron-builder** (NSIS + portátil) | Gera instalador `.exe` com atalho no Menu Iniciar/Área de Trabalho, e também uma versão portátil `.exe` única. |

### Arquitetura (processos Electron)

```
Main process (Node.js)         Renderer process (janela)
┌─────────────────────┐        ┌─────────────────────────┐
│ main.js              │        │ index.html + CSS         │
│ db.js  (sql.js/SQLite)│ <─IPC─>│ app.js (estado, eventos) │
│ ipc.js (handlers)     │        │ sounds.js (Web Audio)    │
└─────────────────────┘        └─────────────────────────┘
        ▲
        │ preload.js (contextBridge — expõe apenas
        │ a API IPC, sem acesso direto a Node)
```

Todo acesso a disco (banco de dados, diálogos de importar/exportar, abrir pasta de dados) acontece no processo principal; a janela (renderer) roda com `contextIsolation` ativado e sem `nodeIntegration`, por segurança.

## 2. Banco de dados

Arquivo único `pauletenotes.db` (SQLite real) salvo em:

```
%APPDATA%\Who Notes\pauletenotes.db
```

Tabelas:

```sql
CREATE TABLE notes (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
```

`settings` guarda `soundProfile`, `soundEnabled` e `volume`. Toda escrita é persistida em disco automaticamente (debounce de 150ms) — fechar, reiniciar ou atualizar o app não perde dados.

## 3. Estrutura de pastas

```
PAULETE_NOTES_APP/
  package.json
  src/
    main/         -> processo principal (main.js, db.js, ipc.js)
    preload/       -> preload.js (ponte segura IPC)
    renderer/       -> index.html, styles/main.css, scripts/(app.js, sounds.js)
  build/
    icon.ico        -> ícone do instalador/exe
  release/          -> gerado pelo build (instalador + portátil), não versionado
```

## 4. Como instalar (uso normal)

1. Vá em `release/`.
2. Execute **`Who Notes Setup 1.0.0.exe`** e siga o instalador (permite escolher pasta de instalação, cria atalho no Menu Iniciar e na Área de Trabalho).
3. Abra "Who Notes" pelo Menu Iniciar ou pelo atalho — funciona como qualquer outro programa instalado, sem navegador.

Alternativa sem instalar: use **`Who Notes 1.0.0.exe`** (versão portátil) diretamente — não precisa instalar nada, é só executar.

> O instalador não é assinado digitalmente (não há certificado de code signing). O Windows SmartScreen pode exibir um aviso na primeira execução — clique em "Mais informações" → "Executar assim mesmo". Isso é esperado para um app pessoal sem assinatura e não indica problema no aplicativo.

## 5. Como rodar em modo desenvolvimento

Pré-requisito: Node.js 22.12+.

```bash
npm install
npm start
```

## 6. Como gerar o instalador novamente no futuro

```bash
npm install
npm run dist
```

Gera em `release/`:
- `Who Notes Setup 1.0.0.exe` — instalador NSIS.
- `Who Notes 1.0.0.exe` — versão portátil.

Para mudar a versão, edite `"version"` em `package.json`.

## 7. Funcionalidades

- Tela de boas-vindas na primeira execução, com opção de "não mostrar novamente".
- Criar, editar, renomear e excluir anotações, com salvamento automático.
- Barra lateral removível (botão "☰" no canto superior esquerdo, desliza pro lado).
- Importar `.txt` direto pela barra lateral ("Importar Arquivo .txt").
- Cada anotação da lista tem um botão de salvar (grava no arquivo já vinculado, ou abre o diálogo "salvar como" na primeira vez) e um botão de excluir — excluir remove a anotação apenas da lista do app, nunca apaga nenhum arquivo do seu PC. Exclusão com 1 clique quando a anotação já está vinculada a um arquivo; caso contrário, pede confirmação.
- Data de criação e última atualização visíveis por anotação.
- Editor com linhas de caderno (fundo preto, linhas brancas sutis), sem scrollbar duplicada.
- 4 perfis de som de digitação (Velvet Typing, Click Click, Soft Keyboard, Typewriter), todos sintetizados via Web Audio API — nenhum arquivo de áudio externo é usado — além da opção de adicionar um áudio próprio (substitui o anterior).
- Controle de volume e ativação/desativação dos sons, com preferências persistidas (tudo em Configurações).
- Personalização em Configurações, tudo via "Buscar no PC" (sem precisar mexer em pastas manualmente):
  - Fonte do editor (`.ttf`, `.otf`).
  - Imagem de fundo (`.png`, `.jpg`, `.jpeg`, `.webp`; recomendado 1920×1080, paisagem).
  - Áudio de digitação personalizado (`.wav`, `.mp3`, `.ogg`).
  - Cores (fundo, linha do caderno, letra, destaque) com paleta de cor **e** campo de texto que aceita hex ou `rgb()`/`rgba()`.
  - Opacidade da linha, opacidade da cor de fundo sobre a imagem de fundo, e tamanho da fonte, por slider.
  - Botão para restaurar o tema padrão a qualquer momento.
- Botão em Configurações para abrir a pasta onde os dados ficam salvos.
- Contador de palavras/caracteres em tempo real.
- Funciona inteiramente offline.

## 8. Licença

Copyright (c) 2026 Paulo Almeida. Distribuído sob a licença MIT — veja o arquivo [LICENSE](LICENSE).
