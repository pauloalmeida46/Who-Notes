(function () {
  const api = window.pauleteAPI;
  const soundEngine = window.typingSoundEngine;

  const el = {
    notesList: document.getElementById('notes-list'),
    btnNewNote: document.getElementById('btn-new-note'),
    btnSettings: document.getElementById('btn-settings'),
    titleInput: document.getElementById('note-title'),
    contentArea: document.getElementById('note-content'),
    saveIndicator: document.getElementById('save-indicator'),
    wordCount: document.getElementById('word-count'),
    noteDates: document.getElementById('note-dates'),
    btnImport: document.getElementById('btn-import'),
    btnToggleSidebar: document.getElementById('btn-toggle-sidebar'),
    settingsOverlay: document.getElementById('settings-overlay'),
    btnCloseSettings: document.getElementById('btn-close-settings'),
    settingSoundEnabled: document.getElementById('setting-sound-enabled'),
    settingVolume: document.getElementById('setting-volume'),
    soundProfileRow: document.getElementById('sound-profile-row'),
    soundPillCustom: document.getElementById('sound-pill-custom'),
    btnAddSound: document.getElementById('btn-add-sound'),
    btnOpenDataFolder: document.getElementById('btn-open-data-folder'),
    appVersion: document.getElementById('app-version'),
    confirmOverlay: document.getElementById('confirm-overlay'),
    confirmMessage: document.getElementById('confirm-message'),
    confirmOk: document.getElementById('confirm-ok'),
    confirmCancel: document.getElementById('confirm-cancel'),
    fontStatus: document.getElementById('font-status'),
    btnPickFont: document.getElementById('btn-pick-font'),
    btnResetFont: document.getElementById('btn-reset-font'),
    backgroundStatus: document.getElementById('background-status'),
    btnPickBackground: document.getElementById('btn-pick-background'),
    btnResetBackground: document.getElementById('btn-reset-background'),
    themeBgColor: document.getElementById('theme-bg-color'),
    themeBgText: document.getElementById('theme-bg-text'),
    themeBgOverlayOpacity: document.getElementById('theme-bg-overlay-opacity'),
    themeLineColor: document.getElementById('theme-line-color'),
    themeLineText: document.getElementById('theme-line-text'),
    themeLineOpacity: document.getElementById('theme-line-opacity'),
    themeTextColor: document.getElementById('theme-text-color'),
    themeTextText: document.getElementById('theme-text-text'),
    themeAccentColor: document.getElementById('theme-accent-color'),
    themeAccentText: document.getElementById('theme-accent-text'),
    themeFontSize: document.getElementById('theme-font-size'),
    btnResetTheme: document.getElementById('btn-reset-theme'),
    welcomeOverlay: document.getElementById('welcome-overlay'),
    welcomeDontShow: document.getElementById('welcome-dont-show'),
    btnCloseWelcome: document.getElementById('btn-close-welcome'),
  };

  const DEFAULT_THEME = {
    themeBg: '#080808',
    themeLine: '#ffffff',
    themeLineOpacity: '80',
    themeBgOverlayOpacity: '55',
    themeText: '#e8e8e6',
    themeAccent: '#cfcfcf',
    themeFontSize: '17',
  };

  const state = {
    notes: [],
    currentNote: null,
    settings: {},
    theme: { ...DEFAULT_THEME },
  };

  function formatDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function countWords(text) {
    const trimmed = text.trim();
    const words = trimmed.length === 0 ? 0 : trimmed.split(/\s+/).length;
    return { words, chars: text.length };
  }

  function updateWordCount() {
    const { words, chars } = countWords(el.contentArea.value);
    el.wordCount.textContent = `${words} palavra${words === 1 ? '' : 's'} · ${chars} caractere${chars === 1 ? '' : 's'}`;
  }

  function updateDatesLabel(note) {
    if (!note) {
      el.noteDates.textContent = '';
      return;
    }
    el.noteDates.textContent = `Criado em ${formatDate(note.created_at)} · Atualizado em ${formatDate(note.updated_at)}`;
  }

  let saveIndicatorTimer = null;
  function flashSaveIndicator(text) {
    el.saveIndicator.textContent = text;
    el.saveIndicator.classList.add('visible');
    clearTimeout(saveIndicatorTimer);
    saveIndicatorTimer = setTimeout(() => {
      el.saveIndicator.classList.remove('visible');
    }, 1200);
  }

  // Erros de IPC (disco cheio, arquivo bloqueado, permissão negada etc.) antes
  // só rejeitavam a Promise sem nenhum aviso — a tela parecia ter travado.
  // Isso garante que o usuário sempre veja o que deu errado.
  function showErrorMessage(text) {
    alert(text);
  }

  // ---------- Ícones (SVG desenhado, não emoji) ----------

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const SAVE_ICON_PATHS = ['M8 2.5 L8 10', 'M4.5 7 L8 10.5 L11.5 7', 'M3 13 H13'];
  const DELETE_ICON_PATHS = ['M4 4 L12 12', 'M12 4 L4 12'];

  function createIcon(paths) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('class', 'icon-svg');
    for (const d of paths) {
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', d);
      svg.appendChild(path);
    }
    return svg;
  }

  // ---------- Notes list ----------

  async function refreshNotesList(activeId) {
    state.notes = await api.notes.list();
    renderNotesList(activeId);
  }

  function renderNotesList(activeId) {
    el.notesList.innerHTML = '';
    for (const note of state.notes) {
      const item = document.createElement('div');
      item.className = 'note-item' + (note.id === activeId ? ' active' : '');

      const title = document.createElement('div');
      title.className = 'note-item-title';
      title.textContent = note.title || 'Sem título';

      const date = document.createElement('div');
      date.className = 'note-item-date';
      date.textContent = formatDate(note.updated_at);

      const actions = document.createElement('div');
      actions.className = 'note-item-actions';

      const saveBtn = document.createElement('button');
      saveBtn.className = 'note-item-action note-item-save';
      saveBtn.type = 'button';
      saveBtn.title = note.file_path
        ? 'Salvar alterações no arquivo .txt'
        : 'Salvar em um arquivo .txt (abre o gerenciador de arquivos)';
      saveBtn.appendChild(createIcon(SAVE_ICON_PATHS));
      saveBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        handleSaveNote(note.id);
      });

      const delBtn = document.createElement('button');
      delBtn.className = 'note-item-action note-item-delete';
      delBtn.type = 'button';
      delBtn.title = 'Remover do app (não apaga nenhum arquivo do seu PC)';
      delBtn.appendChild(createIcon(DELETE_ICON_PATHS));
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        handleDeleteClick(note.id, note.title, note.file_path);
      });

      actions.appendChild(saveBtn);
      actions.appendChild(delBtn);

      item.appendChild(title);
      item.appendChild(date);
      item.appendChild(actions);

      item.addEventListener('click', () => selectNote(note.id));

      el.notesList.appendChild(item);
    }
  }

  // ---------- Note editing ----------

  async function selectNote(id) {
    // Garante que a edição pendente da nota que está saindo de foco seja
    // gravada antes de trocar — senão ela se perde (ver flushPendingSave).
    await flushPendingSave();

    const note = await api.notes.get(id);
    if (!note) return;
    state.currentNote = note;
    el.titleInput.value = note.title || '';
    el.contentArea.value = note.content || '';
    updateWordCount();
    updateDatesLabel(note);
    renderNotesList(id);
  }

  // Guarda o que falta salvar com os valores capturados NA HORA da digitação
  // (não lidos de novo quando o timer dispara): se o usuário trocar de nota
  // ou fechar o app antes dos 500ms, ainda sabemos exatamente o que e de
  // qual nota salvar, em vez de acabar gravando os dados da nota errada.
  let pendingSave = null;
  let saveTimer = null;

  async function flushPendingSave() {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    if (!pendingSave) return;
    const { id, title, content } = pendingSave;
    pendingSave = null;

    const updated = await api.notes.update(id, title, content);
    // A nota pode ter sido excluída enquanto esse salvamento estava pendente
    // (ver performDelete) — nesse caso updated vem nulo, e não há mais nada
    // pra atualizar na tela.
    if (!updated) return;

    if (state.currentNote && state.currentNote.id === updated.id) {
      state.currentNote = updated;
      updateDatesLabel(updated);
    }
    const metaIndex = state.notes.findIndex((n) => n.id === updated.id);
    if (metaIndex >= 0) {
      state.notes[metaIndex].title = updated.title;
      state.notes[metaIndex].updated_at = updated.updated_at;
    }
    flashSaveIndicator('Salvo');
    renderNotesList(state.currentNote ? state.currentNote.id : updated.id);
  }

  // Exposto pro processo principal chamar (via executeJavaScript) antes de
  // deixar a janela fechar de verdade — ver o handler de 'close' em main.js.
  window.__flushPendingSave = flushPendingSave;

  function handleEditorChange() {
    if (!state.currentNote) return;
    flashSaveIndicator('Salvando…');
    pendingSave = {
      id: state.currentNote.id,
      title: el.titleInput.value,
      content: el.contentArea.value,
    };
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flushPendingSave, 500);
  }

  el.titleInput.addEventListener('input', handleEditorChange);

  el.contentArea.addEventListener('input', () => {
    updateWordCount();
    handleEditorChange();
  });

  el.contentArea.addEventListener('beforeinput', (e) => {
    if (e.inputType && e.inputType.startsWith('insert')) {
      soundEngine.trigger();
    }
  });

  el.contentArea.addEventListener('keydown', (e) => {
    // Backspace/Delete não disparam 'beforeinput' com inputType "insert*",
    // por isso são tratados aqui separadamente.
    if (e.key === 'Backspace' || e.key === 'Delete') {
      soundEngine.trigger();
    }
  });

  // ---------- New / delete ----------

  el.btnNewNote.addEventListener('click', async () => {
    const note = await api.notes.create({ title: 'Nova anotação', content: '' });
    await refreshNotesList(note.id);
    await selectNote(note.id);
    el.titleInput.focus();
    el.titleInput.select();
  });

  let pendingDeleteId = null;

  function confirmDeleteNote(id, title) {
    pendingDeleteId = id;
    el.confirmMessage.textContent = `Remover "${title || 'Sem título'}" do app? Esta anotação ainda não tem uma cópia em arquivo no seu PC, então essa ação não pode ser desfeita.`;
    el.confirmOverlay.classList.remove('hidden');
  }

  el.confirmCancel.addEventListener('click', () => {
    pendingDeleteId = null;
    el.confirmOverlay.classList.add('hidden');
  });

  el.confirmOk.addEventListener('click', async () => {
    if (!pendingDeleteId) return;
    const id = pendingDeleteId;
    pendingDeleteId = null;
    el.confirmOverlay.classList.add('hidden');
    await performDelete(id);
  });

  async function performDelete(id) {
    // Se tinha uma edição dessa nota ainda esperando o debounce de 500ms,
    // descarta — não faz sentido salvar conteúdo numa nota que vai ser
    // excluída, e sem isso o flushPendingSave quebrava tentando atualizar
    // uma nota que não existe mais.
    if (pendingSave && pendingSave.id === id) {
      clearTimeout(saveTimer);
      saveTimer = null;
      pendingSave = null;
    }

    const deletingCurrent = state.currentNote && state.currentNote.id === id;
    await api.notes.delete(id);

    await refreshNotesList(deletingCurrent ? null : state.currentNote?.id);

    if (deletingCurrent) {
      if (state.notes.length > 0) {
        await selectNote(state.notes[0].id);
      } else {
        await createEmptyFirstNote();
      }
    }
  }

  // Exclusão em 1 clique só quando a anotação já tem uma cópia em arquivo
  // (importada ou salva antes) — sem backup em disco, pede confirmação.
  function handleDeleteClick(id, title, filePath) {
    if (filePath) {
      performDelete(id);
    } else {
      confirmDeleteNote(id, title);
    }
  }

  async function createEmptyFirstNote() {
    const note = await api.notes.create({ title: 'Nova anotação', content: '' });
    await refreshNotesList(note.id);
    await selectNote(note.id);
  }

  // ---------- Importar / Salvar ----------

  el.btnImport.addEventListener('click', async () => {
    try {
      const note = await api.notes.importTxt();
      if (!note) return;
      await refreshNotesList(note.id);
      await selectNote(note.id);
    } catch (err) {
      console.error('Falha ao importar arquivo .txt:', err);
      showErrorMessage('Não foi possível importar esse arquivo. Verifique se ele não está aberto em outro programa ou bloqueado, e tente novamente.');
    }
  });

  // "Salvar": se a anotação já está ligada a um arquivo .txt, grava direto
  // nele; senão abre o gerenciador de arquivos e passa a ligar a ele.
  async function handleSaveNote(id) {
    try {
      const result = await api.notes.saveToFile(id);
      if (!result || !result.saved) return;

      const activeId = state.currentNote ? state.currentNote.id : null;
      if (state.currentNote && state.currentNote.id === id) {
        state.currentNote.file_path = result.filePath;
      }
      await refreshNotesList(activeId);
    } catch (err) {
      console.error('Falha ao salvar anotação em arquivo:', err);
      showErrorMessage('Não foi possível salvar essa anotação no arquivo. Verifique se o local ainda existe e se você tem permissão de escrita, e tente novamente.');
    }
  }

  // ---------- Barra lateral removível ----------

  el.btnToggleSidebar.addEventListener('click', () => {
    document.getElementById('app').classList.toggle('sidebar-collapsed');
  });

  // ---------- Settings ----------

  function setActiveSoundPill(profile) {
    const pills = el.soundProfileRow.querySelectorAll('.sound-pill');
    for (const pill of pills) {
      pill.classList.toggle('active', pill.dataset.profile === profile);
    }
  }

  function applySettingsToUI() {
    const enabled = state.settings.soundEnabled !== 'false';
    const profile = state.settings.soundProfile || 'velvet';
    const volume = parseFloat(state.settings.volume ?? '0.5');

    el.settingSoundEnabled.checked = enabled;
    el.settingVolume.value = String(volume);
    setActiveSoundPill(profile);

    soundEngine.setEnabled(enabled);
    soundEngine.setProfile(profile);
    soundEngine.setVolume(volume);
  }

  async function persistSetting(key, value) {
    state.settings[key] = String(value);
    await api.settings.set(key, value);
  }

  el.settingSoundEnabled.addEventListener('change', async (e) => {
    await persistSetting('soundEnabled', e.target.checked ? 'true' : 'false');
    applySettingsToUI();
  });

  el.soundProfileRow.addEventListener('click', async (e) => {
    const pill = e.target.closest('.sound-pill');
    if (!pill || pill === el.btnAddSound) return;
    await persistSetting('soundProfile', pill.dataset.profile);
    applySettingsToUI();
  });

  el.settingVolume.addEventListener('input', async (e) => {
    await persistSetting('volume', e.target.value);
    soundEngine.setVolume(parseFloat(e.target.value));
  });

  el.btnSettings.addEventListener('click', () => {
    el.settingsOverlay.classList.remove('hidden');
  });

  el.btnCloseSettings.addEventListener('click', () => {
    el.settingsOverlay.classList.add('hidden');
  });

  el.settingsOverlay.addEventListener('click', (e) => {
    if (e.target === el.settingsOverlay) el.settingsOverlay.classList.add('hidden');
  });

  el.btnCloseWelcome.addEventListener('click', async () => {
    el.welcomeOverlay.classList.add('hidden');
    if (el.welcomeDontShow.checked) {
      await persistSetting('hideWelcome', 'true');
    }
  });

  el.btnOpenDataFolder.addEventListener('click', () => {
    api.app.openDataFolder();
  });

  // ---------- Cores (aceita hex, rgb()/rgba() ou nome de cor CSS) ----------

  function isValidCssColor(value) {
    return !!value && CSS.supports('color', value.trim());
  }

  function colorToComponents(cssColor) {
    const probe = document.createElement('div');
    probe.style.display = 'none';
    probe.style.color = cssColor;
    document.body.appendChild(probe);
    const computed = getComputedStyle(probe).color;
    document.body.removeChild(probe);
    const match = computed.match(/[\d.]+/g);
    if (!match) return null;
    const [r, g, b] = match.map(Number);
    return { r, g, b };
  }

  function colorToHex(cssColor) {
    const c = colorToComponents(cssColor);
    if (!c) return '#000000';
    return '#' + [c.r, c.g, c.b].map((n) => Math.round(n).toString(16).padStart(2, '0')).join('');
  }

  function colorWithOpacity(cssColor, opacityPercent) {
    const c = colorToComponents(cssColor);
    if (!c) return cssColor;
    const alpha = Math.max(0, Math.min(100, Number(opacityPercent))) / 100;
    return `rgba(${c.r}, ${c.g}, ${c.b}, ${alpha})`;
  }

  // ---------- Tema (cores, opacidade da linha, tamanho da fonte) ----------

  function applyTheme() {
    const t = state.theme;
    const root = document.documentElement.style;

    root.setProperty('--bg', t.themeBg);
    root.setProperty('--bg-overlay-color', colorWithOpacity(t.themeBg, t.themeBgOverlayOpacity));
    root.setProperty('--notebook-line-color', colorWithOpacity(t.themeLine, t.themeLineOpacity));
    root.setProperty('--text-primary', t.themeText);
    root.setProperty('--accent', t.themeAccent);
    root.setProperty('--editor-font-size', `${t.themeFontSize}px`);

    el.themeBgColor.value = colorToHex(t.themeBg);
    el.themeBgText.value = t.themeBg;
    el.themeBgOverlayOpacity.value = t.themeBgOverlayOpacity;
    el.themeLineColor.value = colorToHex(t.themeLine);
    el.themeLineText.value = t.themeLine;
    el.themeLineOpacity.value = t.themeLineOpacity;
    el.themeTextColor.value = colorToHex(t.themeText);
    el.themeTextText.value = t.themeText;
    el.themeAccentColor.value = colorToHex(t.themeAccent);
    el.themeAccentText.value = t.themeAccent;
    el.themeFontSize.value = t.themeFontSize;
  }

  async function setThemeValue(key, value) {
    state.theme[key] = value;
    await persistSetting(key, value);
    applyTheme();
  }

  el.themeBgColor.addEventListener('input', (e) => setThemeValue('themeBg', e.target.value));
  el.themeBgText.addEventListener('input', (e) => {
    if (isValidCssColor(e.target.value)) setThemeValue('themeBg', e.target.value.trim());
  });

  el.themeBgOverlayOpacity.addEventListener('input', (e) => setThemeValue('themeBgOverlayOpacity', e.target.value));

  el.themeLineColor.addEventListener('input', (e) => setThemeValue('themeLine', e.target.value));
  el.themeLineText.addEventListener('input', (e) => {
    if (isValidCssColor(e.target.value)) setThemeValue('themeLine', e.target.value.trim());
  });

  el.themeLineOpacity.addEventListener('input', (e) => setThemeValue('themeLineOpacity', e.target.value));

  el.themeTextColor.addEventListener('input', (e) => setThemeValue('themeText', e.target.value));
  el.themeTextText.addEventListener('input', (e) => {
    if (isValidCssColor(e.target.value)) setThemeValue('themeText', e.target.value.trim());
  });

  el.themeAccentColor.addEventListener('input', (e) => setThemeValue('themeAccent', e.target.value));
  el.themeAccentText.addEventListener('input', (e) => {
    if (isValidCssColor(e.target.value)) setThemeValue('themeAccent', e.target.value.trim());
  });

  el.themeFontSize.addEventListener('input', (e) => setThemeValue('themeFontSize', e.target.value));

  el.btnResetTheme.addEventListener('click', async () => {
    for (const [key, value] of Object.entries(DEFAULT_THEME)) {
      state.theme[key] = value;
      await persistSetting(key, value);
    }
    applyTheme();
  });

  // ---------- Fonte personalizada ----------

  function applyCustomFont(family, url) {
    const safeFamily = String(family || '').replace(/["\\]/g, '');
    let styleEl = document.getElementById('custom-font-style');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'custom-font-style';
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `@font-face { font-family: "${safeFamily}"; src: url("${url}"); }`;
    document.documentElement.style.setProperty('--font-write', `"${safeFamily}", Georgia, serif`);
  }

  function resetCustomFont() {
    const styleEl = document.getElementById('custom-font-style');
    if (styleEl) styleEl.textContent = '';
    document.documentElement.style.setProperty('--font-write', "'Georgia', 'Cambria', serif");
    el.fontStatus.textContent = 'Padrão';
  }

  el.btnPickFont.addEventListener('click', async () => {
    try {
      const result = await api.customization.pickFont();
      if (!result) return;
      applyCustomFont(result.family, result.url);
      el.fontStatus.textContent = result.fileName;
    } catch (err) {
      console.error('Falha ao definir fonte personalizada:', err);
      showErrorMessage('Não foi possível usar essa fonte. Verifique se o arquivo ainda existe e tente novamente.');
    }
  });

  el.btnResetFont.addEventListener('click', async () => {
    await api.customization.resetFont();
    resetCustomFont();
  });

  // ---------- Imagem de fundo personalizada ----------

  function applyBackgroundImage(url) {
    if (url) {
      document.body.style.setProperty('--custom-bg-image', `url("${url}")`);
      document.body.classList.add('has-bg-image');
    } else {
      document.body.style.removeProperty('--custom-bg-image');
      document.body.classList.remove('has-bg-image');
    }
  }

  el.btnPickBackground.addEventListener('click', async () => {
    try {
      const result = await api.customization.pickBackground();
      if (!result) return;
      applyBackgroundImage(result.url);
      el.backgroundStatus.textContent = result.fileName;
    } catch (err) {
      console.error('Falha ao definir imagem de fundo:', err);
      showErrorMessage('Não foi possível usar essa imagem. Verifique se o arquivo ainda existe e tente novamente.');
    }
  });

  el.btnResetBackground.addEventListener('click', async () => {
    await api.customization.resetBackground();
    applyBackgroundImage(null);
    el.backgroundStatus.textContent = 'Nenhuma';
  });

  // ---------- Som de digitação personalizado (um único slot) ----------

  function showCustomSoundPill(name) {
    el.soundPillCustom.textContent = name;
    el.soundPillCustom.hidden = false;
  }

  el.btnAddSound.addEventListener('click', async (e) => {
    e.stopPropagation();
    try {
      const result = await api.customization.pickCustomSound();
      if (!result) return;

      showCustomSoundPill(result.name);
      await soundEngine.loadCustomSound(result.url);

      await persistSetting('soundProfile', 'custom');
      applySettingsToUI();
    } catch (err) {
      console.error('Falha ao definir áudio de digitação personalizado:', err);
      showErrorMessage('Não foi possível usar esse áudio. Verifique se o arquivo ainda existe e tente novamente.');
    }
  });

  // ---------- Init ----------

  async function init() {
    try {
      state.settings = await api.settings.getAll();

      state.theme = {
        themeBg: state.settings.themeBg || DEFAULT_THEME.themeBg,
        themeLine: state.settings.themeLine || DEFAULT_THEME.themeLine,
        themeLineOpacity: state.settings.themeLineOpacity || DEFAULT_THEME.themeLineOpacity,
        themeBgOverlayOpacity: state.settings.themeBgOverlayOpacity || DEFAULT_THEME.themeBgOverlayOpacity,
        themeText: state.settings.themeText || DEFAULT_THEME.themeText,
        themeAccent: state.settings.themeAccent || DEFAULT_THEME.themeAccent,
        themeFontSize: state.settings.themeFontSize || DEFAULT_THEME.themeFontSize,
      };
      applyTheme();

      // O botão do áudio personalizado precisa existir (e estar carregado)
      // antes de applySettingsToUI() tentar selecioná-lo como perfil ativo.
      if (state.settings.customSoundFile) {
        const url = await api.customization.resolveUrl('sound', state.settings.customSoundFile);
        if (url) {
          showCustomSoundPill(state.settings.customSoundName || 'Personalizado');
          await soundEngine.loadCustomSound(url);
        }
      }

      applySettingsToUI();

      if (state.settings.customFontFile) {
        const url = await api.customization.resolveUrl('font', state.settings.customFontFile);
        if (url) {
          applyCustomFont(state.settings.customFontFamily, url);
          el.fontStatus.textContent = state.settings.customFontFile;
        }
      }

      if (state.settings.backgroundImageFile) {
        const url = await api.customization.resolveUrl('background', state.settings.backgroundImageFile);
        if (url) {
          applyBackgroundImage(url);
          el.backgroundStatus.textContent = state.settings.backgroundImageFile;
        }
      }

      const version = await api.app.getVersion();
      el.appVersion.textContent = version;

      if (state.settings.hideWelcome !== 'true') {
        el.welcomeOverlay.classList.remove('hidden');
      }

      state.notes = await api.notes.list();
      if (state.notes.length === 0) {
        await createEmptyFirstNote();
      } else {
        renderNotesList(state.notes[0].id);
        await selectNote(state.notes[0].id);
      }
    } catch (err) {
      console.error('Falha ao iniciar o Who Notes:', err);
    }
  }

  init();
})();
