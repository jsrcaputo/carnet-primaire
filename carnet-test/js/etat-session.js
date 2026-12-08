    function updateHistoryButtons() {
      const u = document.getElementById('btnUndo');
      const r = document.getElementById('btnRedo');
      if (u) u.disabled = history.undo.length === 0;
      if (r) r.disabled = history.redo.length === 0;
    }
    const MAX_HISTORY_BYTES = 32 * 1024 * 1024;
    function trimHistory() {
      let bytes = [...history.undo, ...history.redo].reduce((sum, snap) => sum + snap.length * 2, 0);
      // Un très grand carnet garde au moins une action annulable.
      while (history.undo.length + history.redo.length > 60 ||
             (bytes > MAX_HISTORY_BYTES && history.undo.length + history.redo.length > 1)) {
        const stack = history.undo.length ? history.undo : history.redo;
        bytes -= stack.shift().length * 2;
      }
    }
    function recordHistory() {
      const snap = getEditableStateSnapshot();
      if (history.last === null) { history.last = snap; return; }
      if (snap === history.last) return;
      history.undo.push(history.last);
      history.redo = [];
      trimHistory();
      history.last = snap;
      updateHistoryButtons();
    }
    function applyHistorySnapshot(snap) {
      const data = JSON.parse(snap);
      if (data.groups) {
        appState.groups = data.groups;
        appState.activeGroupId = data.activeGroupId;
        appState.groupStore = data.groupStore || {};
        applyActiveSubjects(appState);
        if (!SUBJECTS_CONFIG.some(s => s.id === appState.activeSubjectId)) appState.activeSubjectId = SUBJECTS_CONFIG[0]?.id || '';
      }
      appState.students = data.students;
      appState.terms = data.terms;
      if (data.tagCategories !== undefined) appState.tagCategories = data.tagCategories;
      history.last = snap;
      renderAll();
      updateHistoryButtons();
      scheduleAppStateSave();
    }
    function flushPendingSave() {
      if (autosaveTimer) {
        clearTimeout(autosaveTimer);
        autosaveTimer = null;
        recordHistory();
      }
    }
    function undoAction() {
      flushPendingSave();
      if (!history.undo.length) { showToast('Rien à annuler'); return; }
      history.redo.push(getEditableStateSnapshot());
      const snap = history.undo.pop();
      trimHistory();
      applyHistorySnapshot(snap);
      showToast('Action annulée');
    }
    function redoAction() {
      flushPendingSave();
      if (!history.redo.length) { showToast('Rien à rétablir'); return; }
      history.undo.push(getEditableStateSnapshot());
      const snap = history.redo.pop();
      trimHistory();
      applyHistorySnapshot(snap);
      showToast('Action rétablie');
    }

    // ---- Préférences d'affichage ----
    const CUSTOM_RUBRICS_STORAGE_KEY = 'carnet_notes_custom_rubrics_v1';
    function loadAllCustomWeightedPresets() {
      try {
        const parsed = JSON.parse(window.localStorage.getItem(CUSTOM_RUBRICS_STORAGE_KEY) || '{}');
        return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
      } catch (_) {
        return {};
      }
    }
    function getCustomWeightedPreset(subjectId, cycle, scoredCriteria = []) {
      const all = loadAllCustomWeightedPresets();
      const key = `${subjectId}__c${cycle}`;
      const saved = all[key];
      if (!saved || typeof saved !== 'object' || Array.isArray(saved) || !scoredCriteria.length) return null;
      const valid = scoredCriteria.every(c => Number.isFinite(Number(saved[c.id])) && Number(saved[c.id]) >= 0);
      if (!valid) return null;
      const out = {};
      scoredCriteria.forEach(c => { out[c.id] = Math.round(Number(saved[c.id])); });
      return out;
    }
    function saveCustomWeightedPreset(subjectId, cycle, weightsMap, scoredCriteria = []) {
      if (!subjectId || !weightsMap || !scoredCriteria.length) return false;
      const clean = {};
      scoredCriteria.forEach(c => {
        clean[c.id] = Math.round(Math.max(0, Number(weightsMap[c.id] || 0)));
      });
      const all = loadAllCustomWeightedPresets();
      all[`${subjectId}__c${cycle}`] = clean;
      try {
        window.localStorage.setItem(CUSTOM_RUBRICS_STORAGE_KEY, JSON.stringify(all));
        return true;
      } catch (_) {
        return false;
      }
    }

    const DEFAULT_ACCENT_COLOR = '#1d4ed8';
    const LEGACY_PALETTE_COLORS = {
      ocean: '#1d4ed8',
      foret: '#276749',
      boreal: '#4338ca',
      terracotta: '#b04332',
      prune: '#6b2f7a',
      ambre: '#a64d09',
      graphite: '#334155',
      azur: '#0369a1'
    };
    const VALID_PALETTES = ['ocean', 'foret', 'boreal', 'terracotta', 'prune', 'ambre', 'graphite'];
    const isValidHexColor = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value.trim());
    const normalizeAccentHex = (color, fallbackPalette) => {
      if (isValidHexColor(color)) return color.trim().toLowerCase();
      if (fallbackPalette && LEGACY_PALETTE_COLORS[fallbackPalette]) return LEGACY_PALETTE_COLORS[fallbackPalette];
      return DEFAULT_ACCENT_COLOR;
    };
    function hexToHsl(hex) {
      const clean = normalizeAccentHex(hex).slice(1);
      const r = parseInt(clean.slice(0, 2), 16) / 255;
      const g = parseInt(clean.slice(2, 4), 16) / 255;
      const b = parseInt(clean.slice(4, 6), 16) / 255;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      let h = 0;
      let s = 0;
      const l = (max + min) / 2;
      if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
        else if (max === g) h = ((b - r) / d + 2) / 6;
        else h = ((r - g) / d + 4) / 6;
      }
      return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
    }
    function hslToHex(h, s, l) {
      const hh = ((h % 360) + 360) % 360;
      const ss = Math.max(0, Math.min(100, s)) / 100;
      const ll = Math.max(0, Math.min(100, l)) / 100;
      const c = (1 - Math.abs(2 * ll - 1)) * ss;
      const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
      const m = ll - c / 2;
      let r = 0, g = 0, b = 0;
      if (hh < 60) { r = c; g = x; }
      else if (hh < 120) { r = x; g = c; }
      else if (hh < 180) { g = c; b = x; }
      else if (hh < 240) { g = x; b = c; }
      else if (hh < 300) { r = x; b = c; }
      else { r = c; b = x; }
      const toHex = n => Math.round((n + m) * 255).toString(16).padStart(2, '0');
      return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
    }
    function applyAccentColorVariables(root, hex, isDark) {
      const clamp = (val, min, max) => Math.max(min, Math.min(max, val));
      const { h, s, l } = hexToHsl(hex);
      const isNeutral = s < 10;
      const sBrand = isNeutral ? s : clamp(s, 42, 78);
      const sMist = isNeutral ? Math.min(s, 12) : clamp(s + 8, 48, 86);
      const compHue = (h + 26) % 360;
      if (isDark) {
        const darkBrandL = (h >= 42 && h <= 165) ? 44 : 52;
        const brand = hslToHex(h, isNeutral ? Math.min(s, 14) : clamp(sBrand, 48, 78), darkBrandL);
        const brandDeep = hslToHex(h, isNeutral ? Math.min(s, 14) : clamp(sBrand + 6, 52, 88), 80);
        const brandSoft = hslToHex(h, isNeutral ? Math.min(s, 12) : clamp(Math.round(sBrand * 0.52), 20, 46), 21);
        const accent = hslToHex(compHue, isNeutral ? Math.min(s, 12) : clamp(sBrand, 48, 82), 60);
        const mistA = hslToHex(h, sMist, 54);
        const mistB = hslToHex(compHue, isNeutral ? Math.min(s, 10) : clamp(sMist - 6, 44, 80), 58);
        root.style.setProperty('--brand', brand);
        root.style.setProperty('--brand-deep', brandDeep);
        root.style.setProperty('--brand-soft', brandSoft);
        root.style.setProperty('--accent', accent);
        root.style.setProperty('--mist-a', mistA);
        root.style.setProperty('--mist-b', mistB);
        root.style.setProperty('--studio-accent', brand);
        root.style.setProperty('--studio-accent-deep', brandDeep);
        root.style.setProperty('--studio-accent-soft', brandSoft);
        ['--paper', '--studio-bg', '--sidebar-bg-top', '--sidebar-bg-bottom', '--sidebar-border', '--sidebar-brand-border', '--studio-shadow-sm', '--studio-shadow-md']
          .forEach(prop => root.style.removeProperty(prop));
        return;
      }
      // Thème clair : texte neutre net, surfaces propres légèrement vivifiées, accent franc et dégradés équilibrés
      const lightBrandL = (h >= 42 && h <= 165) ? clamp(l, 32, 41) : clamp(l, 36, 47);
      const brand = hslToHex(h, sBrand, lightBrandL);
      const brandDeep = hslToHex(h, isNeutral ? s : clamp(sBrand + 6, 44, 82), clamp(lightBrandL - 13, 21, 30));
      const brandSoft = hslToHex(h, isNeutral ? Math.min(s, 12) : clamp(sBrand + 6, 48, 86), 93);
      const accent = hslToHex(compHue, isNeutral ? s : clamp(sBrand, 42, 78), 44);
      const mistA = hslToHex(h, sMist, 58);
      const mistB = hslToHex(compHue, isNeutral ? Math.min(s, 10) : clamp(sMist - 6, 42, 78), 64);
      const bgSat = isNeutral ? Math.min(s, 8) : Math.min(26, Math.round(sBrand * 0.34));
      const sideTopSat = isNeutral ? Math.min(s, 8) : Math.min(34, Math.round(sBrand * 0.44));
      const sideBotSat = isNeutral ? Math.min(s, 10) : Math.min(38, Math.round(sBrand * 0.5));
      const borderSat = isNeutral ? Math.min(s, 10) : Math.min(24, Math.round(sBrand * 0.32));
      const bgHex = hslToHex(h, bgSat, 95.5);
      const sideTopHex = hslToHex(h, sideTopSat, 97.4);
      const sideBotHex = hslToHex(h, sideBotSat, 94.6);
      const sideBorderHex = hslToHex(h, borderSat, 86.5);
      root.style.setProperty('--brand', brand);
      root.style.setProperty('--brand-deep', brandDeep);
      root.style.setProperty('--brand-soft', brandSoft);
      root.style.setProperty('--accent', accent);
      root.style.setProperty('--mist-a', mistA);
      root.style.setProperty('--mist-b', mistB);
      root.style.setProperty('--studio-accent', brand);
      root.style.setProperty('--studio-accent-deep', brandDeep);
      root.style.setProperty('--studio-accent-soft', brandSoft);
      root.style.setProperty('--paper', bgHex);
      root.style.setProperty('--studio-bg', bgHex);
      root.style.setProperty('--sidebar-bg-top', sideTopHex);
      root.style.setProperty('--sidebar-bg-bottom', sideBotHex);
      root.style.setProperty('--sidebar-border', sideBorderHex);
      root.style.setProperty('--sidebar-brand-border', sideBorderHex);
      root.style.setProperty('--studio-shadow-sm', `0 2px 8px -2px color-mix(in srgb, ${brand} 9%, rgba(15, 23, 42, .05)), 0 1px 2px rgba(15, 23, 42, .04)`);
      root.style.setProperty('--studio-shadow-md', `0 14px 32px -12px color-mix(in srgb, ${brand} 14%, rgba(15, 23, 42, .08)), 0 4px 12px -4px rgba(15, 23, 42, .05)`);
    }
    const PERSONAL_DEVICE_DRAFT_KEY = 'carnet_notes_personal_draft_v1';
    const prefs = {
      theme: 'light',
      palette: 'ocean',
      accentColor: DEFAULT_ACCENT_COLOR,
      perTermAccent: false,
      accentColorsByTerm: {},
      textSize: 'md',
      backupReminder: true,
      coloredColumns: false,
      animations: true,
      summaryStudentListMode: 'auto',
      summaryStudentSort: 'lastName',
      obsStudentListMode: 'single',
      sidebarCollapsed: false,
      includeModifiedInAverage: false,
      personalDeviceDraft: false
    };
    try {
      const savedPrefs = JSON.parse(window.localStorage.getItem('carnet_notes_prefs_2026_v1') || 'null');
      if (savedPrefs && typeof savedPrefs === 'object') {
        if (isValidHexColor(savedPrefs.accentColor)) prefs.accentColor = savedPrefs.accentColor.toLowerCase();
        else if (savedPrefs.palette && LEGACY_PALETTE_COLORS[savedPrefs.palette]) prefs.accentColor = LEGACY_PALETTE_COLORS[savedPrefs.palette];
        if (typeof savedPrefs.perTermAccent === 'boolean') prefs.perTermAccent = savedPrefs.perTermAccent;
        if (savedPrefs.accentColorsByTerm && typeof savedPrefs.accentColorsByTerm === 'object') {
          ['1', '2', '3'].forEach(tKey => {
            if (isValidHexColor(savedPrefs.accentColorsByTerm[tKey])) {
              prefs.accentColorsByTerm[tKey] = savedPrefs.accentColorsByTerm[tKey].toLowerCase();
            }
          });
        }
        if (['xs', 'sm', 'md', 'lg', 'xl'].includes(savedPrefs.textSize)) prefs.textSize = savedPrefs.textSize;
        if (typeof savedPrefs.backupReminder === 'boolean') prefs.backupReminder = savedPrefs.backupReminder;
        if (typeof savedPrefs.coloredColumns === 'boolean') prefs.coloredColumns = savedPrefs.coloredColumns;
        if (['select', 'grid', 'auto'].includes(savedPrefs.summaryStudentListMode)) prefs.summaryStudentListMode = savedPrefs.summaryStudentListMode;
        if (['firstName', 'lastName'].includes(savedPrefs.summaryStudentSort)) prefs.summaryStudentSort = savedPrefs.summaryStudentSort;
        if (['single', 'grid', 'table'].includes(savedPrefs.obsStudentListMode)) prefs.obsStudentListMode = savedPrefs.obsStudentListMode;
        if (typeof savedPrefs.sidebarCollapsed === 'boolean') prefs.sidebarCollapsed = savedPrefs.sidebarCollapsed;
        if (typeof savedPrefs.includeModifiedInAverage === 'boolean') prefs.includeModifiedInAverage = savedPrefs.includeModifiedInAverage;
        if (typeof savedPrefs.personalDeviceDraft === 'boolean') prefs.personalDeviceDraft = savedPrefs.personalDeviceDraft;
      }
    } catch (_) {}
    function clearPersonalDeviceDraft() {
      try { window.localStorage.removeItem(PERSONAL_DEVICE_DRAFT_KEY); } catch (_) {}
      updatePersonalDraftBannerUI();
    }
    function hasPersonalDeviceDraft() {
      try { return Boolean(window.localStorage.getItem(PERSONAL_DEVICE_DRAFT_KEY)); } catch (_) { return false; }
    }
    function savePersonalDeviceDraftIfEnabled() {
      if (!prefs.personalDeviceDraft) return;
      if (typeof hasActiveGroup !== 'function' || !hasActiveGroup()) return;
      if (typeof serializeBackup !== 'function') return;
      try {
        const activeGroup = appState && Array.isArray(appState.groups)
          ? appState.groups.find(g => g.id === appState.activeGroupId)
          : null;
        if (activeGroup && typeof isExampleGroup === 'function' && isExampleGroup(activeGroup) && appState.groups.filter(g => !g.placeholder).length <= 1) {
          return;
        }
        const payload = serializeBackup();
        if (payload && payload.length < 4.5 * 1024 * 1024) {
          window.localStorage.setItem(PERSONAL_DEVICE_DRAFT_KEY, payload);
        }
      } catch (_) {}
      updatePersonalDraftBannerUI();
    }
    function updatePersonalDraftBannerUI() {
      const hasDraft = Boolean(prefs.personalDeviceDraft && hasPersonalDeviceDraft());
      const banner = document.getElementById('homePersonalDraftNotice');
      if (banner) banner.classList.toggle('hidden', !hasDraft);
      const clearBtn = document.getElementById('btnClearPersonalDraft');
      if (clearBtn) clearBtn.hidden = !hasPersonalDeviceDraft();
      const hint = document.getElementById('spPersonalDraftHint');
      if (hint) {
        hint.textContent = prefs.personalDeviceDraft
          ? 'Brouillon de secours conservé dans ce navigateur (appareil personnel).'
          : 'Mode poste partagé — aucune donnée d’élève n’est conservée à la fermeture.';
      }
    }
    function getActiveTermKeyForPrefs() {
      try {
        const t = typeof appState !== 'undefined' && appState && appState.activeTerm ? String(appState.activeTerm) : '1';
        return ['1', '2', '3'].includes(t) ? t : '1';
      } catch (_) {
        return '1';
      }
    }
    function getEffectiveAccentColor() {
      const termKey = getActiveTermKeyForPrefs();
      if (prefs.perTermAccent && prefs.accentColorsByTerm && isValidHexColor(prefs.accentColorsByTerm[termKey])) {
        return prefs.accentColorsByTerm[termKey].toLowerCase();
      }
      return normalizeAccentHex(prefs.accentColor, prefs.palette);
    }
    function setEffectiveAccentColor(hex) {
      const clean = normalizeAccentHex(hex, prefs.palette);
      if (prefs.perTermAccent) {
        prefs.accentColorsByTerm = (prefs.accentColorsByTerm && typeof prefs.accentColorsByTerm === 'object') ? prefs.accentColorsByTerm : {};
        prefs.accentColorsByTerm[getActiveTermKeyForPrefs()] = clean;
      } else {
        prefs.accentColor = clean;
      }
    }
    const SUBJECT_STUDIO_ACCENTS = {
      maths: '#1d4ed8',
      francais: '#8f3f2b',
      ccq: '#6d3b8e',
      sciences: '#16697a',
      social: '#9a5b13',
      education_physique: '#15803d',
      anglais: '#2563eb',
      arts: '#9e2a5b',
      ilss: '#0f766e'
    };
    let lastSavedFileSnapshot = null;
    let initialEditableSnapshot = null;
    function applyPrefs() {
      const root = document.documentElement;
      root.classList.add('design-studio');
      prefs.accentColor = normalizeAccentHex(prefs.accentColor, prefs.palette);
      const activeColor = getEffectiveAccentColor();
      const termKey = getActiveTermKeyForPrefs();
      prefs.palette = 'ocean';
      root.setAttribute('data-palette', 'ocean');
      const isDark = prefs.theme === 'dark';
      root.classList.toggle('theme-dark', isDark);
      try {
        const privRoot = document.querySelector('#privacyPolicyDialog iframe')?.contentDocument?.documentElement;
        if (privRoot) {
          privRoot.classList.toggle('theme-dark', isDark);
          privRoot.classList.toggle('theme-light', !isDark);
        }
      } catch {}
      applyAccentColorVariables(root, activeColor, isDark);
      const perTermHint = document.getElementById('spPerTermAccentHint');
      if (perTermHint) {
        perTermHint.textContent = prefs.perTermAccent
          ? `Palette appliquée à l’étape ${termKey} seulement`
          : 'Palette appliquée à tout le carnet';
      }
      prefs.animations = true;
      root.classList.remove('reduce-motion');
      if (document.body) document.body.classList.remove('reduce-motion');
      ['xs', 'sm', 'lg', 'xl'].forEach(size => root.classList.toggle('ts-' + size, prefs.textSize === size));
      const textSizeLabels = ['Très petit', 'Petit', 'Normal', 'Grand', 'Très grand'];
      const sizeIndex = Math.max(0, ['xs', 'sm', 'md', 'lg', 'xl'].indexOf(prefs.textSize));
      const sizeSlider = document.getElementById('spTextSize');
      const sizeValue = document.getElementById('spTextSizeValue');
      if (sizeSlider && sizeValue) {
        sizeSlider.value = String(sizeIndex);
        sizeSlider.setAttribute('aria-valuetext', textSizeLabels[sizeIndex] || 'Normal');
        sizeValue.textContent = textSizeLabels[sizeIndex] || 'Normal';
      }
      document.querySelectorAll('#settingsPanel .sp-seg').forEach(seg => {
        const key = seg.getAttribute('data-pref');
        if (key && prefs[key] !== undefined) {
          seg.querySelectorAll('button').forEach(b => b.classList.toggle('is-on', b.getAttribute('data-val') === prefs[key]));
        }
      });
      const colorInput = document.getElementById('spAccentColor');
      const colorResetBtn = document.getElementById('btnResetAccentColor');
      if (colorInput && colorInput.value.toLowerCase() !== activeColor) colorInput.value = activeColor;
      if (colorResetBtn) colorResetBtn.disabled = activeColor === DEFAULT_ACCENT_COLOR;
      let matchedPreset = false;
      document.querySelectorAll('#spAccentSwatches [data-accent-preset]').forEach(btn => {
        const isMatch = (btn.getAttribute('data-accent-preset') || '').toLowerCase() === activeColor;
        if (isMatch) matchedPreset = true;
        btn.classList.toggle('is-active', isMatch);
        btn.setAttribute('aria-pressed', String(isMatch));
      });
      const customWrap = document.querySelector('#spAccentSwatches .sp-accent-custom-btn');
      if (customWrap) {
        customWrap.classList.toggle('is-active', !matchedPreset);
        customWrap.style.setProperty('--custom-sw', activeColor);
      }
      document.querySelectorAll('#settingsPanel [data-pref-check]').forEach(cb => {
        cb.checked = !!prefs[cb.getAttribute('data-pref-check')];
      });
      document.querySelectorAll('[data-gr-student-view]').forEach(btn => {
        const isActive = btn.getAttribute('data-gr-student-view') === prefs.summaryStudentListMode;
        btn.classList.toggle('is-active', isActive);
        btn.setAttribute('aria-pressed', String(isActive));
      });
      document.querySelectorAll('[data-gr-student-sort]').forEach(btn => {
        const isActive = btn.getAttribute('data-gr-student-sort') === prefs.summaryStudentSort;
        btn.classList.toggle('is-active', isActive);
        btn.setAttribute('aria-pressed', String(isActive));
      });
      document.querySelectorAll('[data-qo-student-view]').forEach(btn => {
        const isActive = btn.getAttribute('data-qo-student-view') === (prefs.obsStudentListMode || 'single');
        btn.classList.toggle('is-active', isActive);
        btn.setAttribute('aria-pressed', String(isActive));
      });
      root.classList.toggle('sidebar-collapsed', Boolean(prefs.sidebarCollapsed));
      const collapseBtn = document.getElementById('btnToggleSidebarCollapse');
      if (collapseBtn) {
        const collapsed = Boolean(prefs.sidebarCollapsed);
        collapseBtn.setAttribute('aria-pressed', String(collapsed));
        collapseBtn.setAttribute('aria-label', collapsed ? 'Afficher le menu latéral' : 'Replier le menu latéral');
        collapseBtn.title = collapsed ? 'Afficher le menu latéral' : 'Replier le menu latéral pour gagner de la largeur';
      }
      if (!prefs.personalDeviceDraft) {
        try { window.localStorage.removeItem(PERSONAL_DEVICE_DRAFT_KEY); } catch (_) {}
      }
      updatePersonalDraftBannerUI();
      try {
        window.localStorage.setItem('carnet_notes_prefs_2026_v1', JSON.stringify(prefs));
      } catch (_) {}
    }

    function getEditableStateSnapshot() {
      return JSON.stringify({
        groups: appState.groups,
        activeGroupId: appState.activeGroupId,
        groupStore: appState.groupStore,
        students: appState.students,
        terms: appState.terms,
        tagCategories: appState.tagCategories
      });
    }

    function getBackupSnapshot() {
      return JSON.stringify({ carnet: getEditableStateSnapshot(), annualWeightMode: appState.annualWeightMode, displayPreferences: prefs, customWeightedPresets: loadAllCustomWeightedPresets() });
    }

    function readDisplayPreferences(value) {
      if (value === undefined) return { ...prefs };
      if (!value || typeof value !== 'object' || Array.isArray(value) ||
          !['light', 'dark'].includes(value.theme) ||
          !['xs', 'sm', 'md', 'lg', 'xl'].includes(value.textSize) ||
          typeof value.backupReminder !== 'boolean') {
        throw new Error('Les paramètres d’affichage de ce fichier sont invalides.');
      }
      const accentColor = normalizeAccentHex(value.accentColor, value.palette);
      return {
        theme: value.theme,
        palette: 'ocean',
        accentColor,
        textSize: value.textSize,
        backupReminder: value.backupReminder,
        coloredColumns: typeof value.coloredColumns === 'boolean' ? value.coloredColumns : false,
        animations: true,
        summaryStudentListMode: ['select', 'grid'].includes(value.summaryStudentListMode)
          ? value.summaryStudentListMode
          : (prefs.summaryStudentListMode || 'grid'),
        summaryStudentSort: ['firstName', 'lastName'].includes(value.summaryStudentSort)
          ? value.summaryStudentSort
          : (prefs.summaryStudentSort || 'lastName'),
        obsStudentListMode: ['single', 'grid', 'table'].includes(value.obsStudentListMode)
          ? value.obsStudentListMode
          : (prefs.obsStudentListMode || 'single'),
        sidebarCollapsed: typeof value.sidebarCollapsed === 'boolean' ? value.sidebarCollapsed : Boolean(prefs.sidebarCollapsed),
        includeModifiedInAverage: typeof value.includeModifiedInAverage === 'boolean' ? value.includeModifiedInAverage : Boolean(prefs.includeModifiedInAverage),
        personalDeviceDraft: Boolean(prefs.personalDeviceDraft)
      };
    }

    function getCurrentObservationSessionSnapshot(sessionOverride) {
      let session = sessionOverride;
      if (!session) {
        const activeTerm = appState.terms && appState.terms[appState.activeTerm];
        const subjectData = activeTerm && activeTerm.subjectData
          ? activeTerm.subjectData[appState.activeSubjectId]
          : null;
        session = subjectData && subjectData.currentObsSession;
      }
      if (!session) return 'null';
      const snapshot = JSON.parse(JSON.stringify(session));
      delete snapshot.savedDraftSnapshot;
      return JSON.stringify(snapshot);
    }

    function hasUncommittedObservationDraft() {
      if (appState.activeView !== 'viewQuickObs') return false;
      const activeTerm = appState.terms && appState.terms[appState.activeTerm];
      const subjectData = activeTerm && activeTerm.subjectData
        ? activeTerm.subjectData[appState.activeSubjectId]
        : null;
      const session = subjectData && subjectData.currentObsSession;
      if (!session) return false;
      const savedBaseline = session.savedDraftSnapshot || observationDraftBaseline;
      return savedBaseline !== null && getCurrentObservationSessionSnapshot(session) !== savedBaseline;
    }

    let pendingObservationExit = null;
    let pendingObservationStay = null;
    let modalUnsavedOpenedAt = 0;

    function closeObservationWarning(action) {
      const continueEditing = action === true || action === 'stay';
      if (continueEditing && Date.now() - modalUnsavedOpenedAt < 120) {
        return;
      }
      if (action === 'commit') {
        if (typeof commitObservationSessionToGradebook === 'function') {
          const committed = commitObservationSessionToGradebook({ allowAutoTitle: true, navigateAfter: false });
          if (!committed) return;
        }
      }
      const modal = document.getElementById('modalUnsavedObservation');
      if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
      }
      const pendingAction = pendingObservationExit;
      const stayAction = pendingObservationStay;
      pendingObservationExit = null;
      pendingObservationStay = null;
      if (continueEditing) {
        if (stayAction) stayAction();
        if (appState.activeView === 'viewQuickObs') renderQuickObsView();
      } else if (pendingAction) {
        pendingAction();
      }
    }

    function requestObservationDraftExit(continueAction, stayAction = null) {
      if (!hasUncommittedObservationDraft()) {
        continueAction();
        return true;
      }
      pendingObservationExit = continueAction;
      pendingObservationStay = stayAction;
      modalUnsavedOpenedAt = Date.now();
      const modal = document.getElementById('modalUnsavedObservation');
      modal.classList.remove('hidden');
      modal.classList.add('flex');
      window.setTimeout(() => {
        const stayBtn = document.getElementById('btnStayOnObservation');
        if (stayBtn && !modal.classList.contains('hidden')) stayBtn.focus();
      }, 60);
      return false;
    }

    let gradebookTransitionTimer = null;
    let activeCarnetTransition = null;

    const APP_NAVIGATION_STATE_KEY = 'carnetNotesNavigation';
    const APP_NAVIGATION_VIEWS = new Set([
      'viewHome',
      'viewGradebook',
      'viewBareme',
      'viewQuickObs',
      'viewStudents',
      'viewGlobalReport'
    ]);
    let appNavigationHistoryInitialized = false;
    let appNavigationHistoryIndex = 0;

    function writeAppNavigationHistory(method, route) {
      const currentState = window.history.state;
      const state = currentState && typeof currentState === 'object' ? currentState : {};
      window.history[method](
        { ...state, [APP_NAVIGATION_STATE_KEY]: route },
        '',
        window.location.href
      );
    }

    function syncAppNavigationHistory() {
      if (!window.history || typeof window.history.replaceState !== 'function') return;
      const view = APP_NAVIGATION_VIEWS.has(appState.activeView) ? appState.activeView : 'viewHome';
      const landingPortal = Boolean(landingPortalRequested);
      const currentState = window.history.state;
      const currentRoute = currentState && currentState[APP_NAVIGATION_STATE_KEY];

      if (!appNavigationHistoryInitialized) {
        appNavigationHistoryIndex = currentRoute && Number.isSafeInteger(currentRoute.index)
          ? currentRoute.index
          : 0;
        writeAppNavigationHistory('replaceState', {
          view,
          landingPortal,
          index: appNavigationHistoryIndex
        });
        appNavigationHistoryInitialized = true;
        window.addEventListener('popstate', handleAppNavigationPopState);
        return;
      }

      if (currentRoute && currentRoute.view === view && currentRoute.landingPortal === landingPortal) {
        appNavigationHistoryIndex = Number.isSafeInteger(currentRoute.index)
          ? currentRoute.index
          : appNavigationHistoryIndex;
        return;
      }

      appNavigationHistoryIndex += 1;
      writeAppNavigationHistory('pushState', {
        view,
        landingPortal,
        index: appNavigationHistoryIndex
      });
    }

    function handleAppNavigationPopState(event) {
      const route = event.state && event.state[APP_NAVIGATION_STATE_KEY];
      if (!route || !APP_NAVIGATION_VIEWS.has(route.view) || !Number.isSafeInteger(route.index)) return;

      const previousIndex = appNavigationHistoryIndex;
      appNavigationHistoryIndex = route.index;
      if (route.view === appState.activeView && route.landingPortal === Boolean(landingPortalRequested)) return;

      navigateToView(route.view, () => {
        landingPortalRequested = Boolean(route.landingPortal);
      }, {
        onStay: () => {
          appNavigationHistoryIndex = previousIndex;
          window.history.go(previousIndex - route.index);
        }
      });
    }

    function renderWithCarnetMerge(render, enabled = true) {
      const reducedMotion = typeof isReducedMotionEnabled === 'function' && isReducedMotionEnabled();
      if (!enabled || reducedMotion || activeCarnetTransition) {
        render();
        return;
      }
      if (document.startViewTransition) {
        try {
          activeCarnetTransition = document.startViewTransition(render);
          activeCarnetTransition.ready.catch(() => {});
          activeCarnetTransition.finished.catch(() => {}).finally(() => { activeCarnetTransition = null; });
        } catch {
          activeCarnetTransition = null;
          render();
        }
        return;
      }
      render();
      const workspace = document.getElementById('appWorkspace');
      if (!workspace) return;
      clearTimeout(gradebookTransitionTimer);
      workspace.classList.remove('is-carnet-merging');
      void workspace.offsetWidth;
      workspace.classList.add('is-carnet-merging');
      gradebookTransitionTimer = window.setTimeout(() => workspace.classList.remove('is-carnet-merging'), 170);
    }

    function navigateToView(viewId, updateState, options = {}) {
      const continueNavigation = () => {
        if (appState.activeView === 'viewQuickObs' && viewId !== 'viewQuickObs') {
          const activeTerm = appState.terms && appState.terms[appState.activeTerm];
          const subData = activeTerm && activeTerm.subjectData ? activeTerm.subjectData[appState.activeSubjectId] : null;
          const session = subData && subData.currentObsSession;
          if (session && session.editingAssignmentId && !hasUncommittedObservationDraft() && typeof createBlankObsSession === 'function') {
            subData.currentObsSession = createBlankObsSession(appState.students);
            subData.currentObsSession.savedDraftSnapshot = getCurrentObservationSessionSnapshot(subData.currentObsSession);
            observationDraftBaseline = subData.currentObsSession.savedDraftSnapshot;
          }
        }
        const changedView = appState.activeView !== viewId;
        const previousSubjectId = appState.activeSubjectId;
        const previousTerm = appState.activeTerm;
        const flashStudentId = options.flashStudentId || (
          appState.activeView === 'viewGlobalReport' && viewId === 'viewGradebook' && appState.selectedStudentId
            ? appState.selectedStudentId
            : null
        );
        if (viewId === 'viewGlobalReport' && appState.activeView !== 'viewGlobalReport') {
          competencyPanelOpen = false;
        }
        appState.selectedStudentId = null;
        if (updateState) updateState();
        const changedSubject = viewId === 'viewGradebook'
          && previousSubjectId !== appState.activeSubjectId;
        const changedTerm = viewId === 'viewGradebook'
          && previousTerm !== appState.activeTerm;
        if (viewId === 'viewStudents' || viewId === 'viewGlobalReport' || viewId === 'viewHome') expandedSubjectGroup = null;
        appState.activeView = viewId;
        renderWithCarnetMerge(renderAll, changedSubject || changedTerm);
        if (flashStudentId && viewId === 'viewGradebook') {
          window.setTimeout(() => {
            if (typeof flashGradebookStudentRow === 'function') flashGradebookStudentRow(flashStudentId);
          }, 50);
        } else if (!options.skipScrollTop && (changedView || updateState)) {
          const reducedMotion = isReducedMotionEnabled();
          window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
        }
      };
      return requestObservationDraftExit(continueNavigation, options.onStay || null);
    }

    function notifyUpdate(toastMsg) {
      if (toastMsg) {
        showToast(toastMsg);
      }
      scheduleAppStateSave();
    }

    let toastTimer = null;
    let toastHideTimer = null;
    function showToast(msg) {
      const toast = document.getElementById('toastNotification');
      const msgEl = document.getElementById('toastMessage');
      if (!toast || !msgEl) return;
      msgEl.textContent = msg;
      if (toastTimer) clearTimeout(toastTimer);
      if (toastHideTimer) clearTimeout(toastHideTimer);
      toast.classList.remove('toast-leaving', 'toast-entering');
      toast.classList.remove('hidden');
      toast.classList.add('flex');
      void toast.offsetWidth;
      toast.classList.add('toast-entering');
      toastTimer = setTimeout(() => {
        toast.classList.remove('toast-entering');
        toast.classList.add('toast-leaving');
        toastHideTimer = setTimeout(() => {
          toast.classList.add('hidden');
          toast.classList.remove('flex', 'toast-leaving');
        }, 160);
      }, 2400);
    }

    let autosaveTimer = null;

    function setupLegacyModalAccessibility() {
      const modalSelector = '#modalAddAssignment, #modalTargetLevels, #modalGroup, #modalDeleteLinked, #modalCommentBank, #modalUnsavedObservation';
      const openers = new WeakMap();
      const getVisibleModal = () => [...document.querySelectorAll(modalSelector)]
        .find(modal => !modal.classList.contains('hidden'));
      const getFocusable = modal => [...modal.querySelectorAll(
        'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
      )].filter(element => element.getClientRects().length);
      document.querySelectorAll(modalSelector).forEach(modal => {
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
      });
      const observer = new MutationObserver(records => {
        records.forEach(record => {
          const modal = record.target;
          if (!(modal instanceof HTMLElement)) return;
          if (!modal.classList.contains('hidden')) {
            if (!openers.has(modal)) openers.set(modal, document.activeElement);
            window.setTimeout(() => {
              const controls = getFocusable(modal);
              if (controls.length && !modal.contains(document.activeElement)) controls[0].focus();
            }, 60);
          } else {
            const opener = openers.get(modal);
            openers.delete(modal);
            if (opener && opener.isConnected) opener.focus({ preventScroll: true });
          }
        });
      });
      document.querySelectorAll(modalSelector).forEach(modal => {
        observer.observe(modal, { attributes: true, attributeFilter: ['class'] });
      });
      document.addEventListener('keydown', event => {
        const modal = getVisibleModal();
        if (!modal) return;
        if (event.key === 'Escape') {
          event.preventDefault();
          const closeButton = modal.querySelector(
            '#btnCloseModalAssignment, #btnCancelModalAssignment, #btnCloseModalTargetLevels, #btnGroupClose, #btnGroupCancel, #btnDelLinkedClose, #btnDelLinkedCancel, #btnCbClose, #btnCbCancel, #btnStayOnObservation'
          );
          if (closeButton) closeButton.click();
          return;
        }
        if (event.key !== 'Tab') return;
        const controls = getFocusable(modal);
        if (!controls.length) return;
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      });
    }

    function scheduleAppStateSave() {
      if (typeof syncLiveObservationEdits === 'function') {
        syncLiveObservationEdits();
      }
      if (autosaveTimer) clearTimeout(autosaveTimer);
      if (typeof updateCloseCarnetButton === 'function') updateCloseCarnetButton();
      const hasPendingObs = typeof hasUncommittedObservationDraft === 'function' && hasUncommittedObservationDraft();
      if (activeFileHandle && (getBackupSnapshot() !== lastSavedFileSnapshot || hasPendingObs) && !fileWriteBlocked) {
        setFileSyncStatus('pending', activeFileWritable ? 'Modifications en attente' : 'Lecture seule : cliquez sur Sauvegarder pour autoriser l’écriture');
      } else if (hasPendingObs && !activeFileHandle) {
        setFileSyncStatus('pending', 'Évaluation en cours : cliquez sur Sauvegarder pour tout enregistrer');
      }
      autosaveTimer = setTimeout(() => {
        autosaveTimer = null;
        recordHistory();
        if (typeof updateUnlinkedSaveStatus === 'function') {
          updateUnlinkedSaveStatus();
        }
        if (typeof savePersonalDeviceDraftIfEnabled === 'function') {
          savePersonalDeviceDraftIfEnabled();
        }
        if (!fileOperation && activeFileHandle && activeFileWritable && !fileWriteBlocked && getBackupSnapshot() !== lastSavedFileSnapshot) {
          queueLinkedFileSave();
        }
      }, 350);
    }

