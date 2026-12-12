# Changelog

## 1.1.0 — 2026-12-12

### Correções de perda de dados
- Fechar o app logo depois de digitar não descarta mais a última edição: a janela agora espera o autosave pendente ser gravado antes de fechar de verdade.
- Trocar de nota rapidamente não descarta mais a edição da nota anterior: os dados a salvar são capturados no momento da digitação, não no momento em que o autosave dispara.
- Excluir uma nota enquanto ainda havia um autosave pendente dela (dentro da janela de 500ms de debounce) não trava mais o app: a edição pendente é descartada antes da exclusão.
- A escrita do banco de dados agora é atômica (escreve em arquivo temporário e troca com rename), evitando corromper o banco inteiro se o processo for encerrado no meio de uma gravação.
- Se o banco de dados não puder ser aberto (corrompido), o app agora guarda o arquivo antigo de lado, reinicia com um banco novo e avisa o usuário, em vez de simplesmente não abrir (e, se mesmo essa recuperação falhar, não mostra mais dois avisos de erro em sequência).

### Segurança
- Electron atualizado de `33` para `45` (12 versões major, resolvendo diversas vulnerabilidades já corrigidas em versões mais novas do Chromium, incluindo um bypass de integridade do ASAR). Exigiu Node.js `22.12+` pra instalar (ver seção "Como rodar em modo desenvolvimento" do README).
- electron-builder atualizado de `25` para `26`.
- Corrigida uma falha intermitente no `.exe` portátil (não instalável): a extração padrão para a pasta temporária às vezes copiava só uma parte dos arquivos do Chromium (faltava `resources.pak`, `icudtl.dat`, os idiomas, etc.), o que podia travar a abertura do app com um erro `ERR_FAILED`. Trocada a extração do portátil para usar `.zip` em vez do mecanismo padrão (`portable.useZip`), que copia os arquivos de forma confiável. Como efeito colateral, o `.exe` portátil ficou um pouco maior (zip comprime menos que o formato anterior) e a primeira abertura pode demorar mais alguns segundos, por causa da checagem do antivírus do Windows nos arquivos recém-extraídos.
- Renderer agora roda com `sandbox: true` (reforço de isolamento do Chromium).
- Erros ao importar/salvar `.txt` ou ao definir fonte/imagem de fundo/som personalizados agora mostram um aviso claro, em vez de falhar silenciosamente.

### Qualidade e manutenção
- Lógica de migração de pasta de dados (`Paulete Notes` → `Who Notes`) extraída para `src/main/migrate.js`, testável isoladamente.
- Adicionada a pasta `tests/` (persistência/CRUD do banco e migração de dados) e o script `npm test`.
- A troca de áudio de digitação personalizado agora copia o novo arquivo antes de remover o anterior, para não ficar sem nenhum dos dois se a cópia falhar.
- Migração de schema (`ALTER TABLE ... ADD COLUMN file_path`) não ignora mais silenciosamente erros inesperados.
- Removidos ~31MB de arquivos do `sql.js` que não eram usados em tempo de execução (variantes de debug/worker/memory-growth e arquivos `.zip`), reduzindo o instalador em cerca de 11MB.

## 1.0.0

- Primeira versão completa: notas com autosave, sons de digitação sintetizados, importar/exportar `.txt`, personalização de fonte/imagem de fundo/som/cores, tela de boas-vindas.
- Renomeado de "Paulete Notes" para "Who Notes", com migração automática dos dados existentes.
