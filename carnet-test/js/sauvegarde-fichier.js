    const MAX_ENCRYPTED_JSON_IMPORT_BYTES = Math.ceil((MAX_JSON_IMPORT_BYTES + 16) / 3) * 4 + 1024;

    function validateClearBackupSize(text, saving = false) {
      if (new Blob([text]).size > MAX_JSON_IMPORT_BYTES) {
        throw new Error(saving
          ? 'Le carnet dépasse 25 Mio de JSON. Le fichier lié reste intact. Utilisez Options → Télécharger une copie JSON pour créer une copie de récupération hors limite.'
          : 'Ce fichier dépasse la limite de chargement de 25 Mio de JSON. Conservez-le : une réduction ou une répartition technique de sa copie est nécessaire pour le charger.');
      }
    }

    async function downloadBackup(encryption = activeBackupEncryption) {
      try {
        const snapshot = getBackupSnapshot();
        const cleartext = serializeBackup();
        const oversized = new Blob([cleartext]).size > MAX_JSON_IMPORT_BYTES;
        const payload = encryption ? await encryptBackup(cleartext, encryption) : cleartext;
        const data = new Blob([payload], { type: 'application/json;charset=utf-8' });
        const fileName = `Carnet_de_notes_2026_2027_${new Date().toISOString().slice(0, 10)}${oversized ? '_RECUPERATION_HORS_LIMITE' : ''}.json`;
        downloadBlob(data, fileName);
        if (oversized) {
          setFileSyncStatus('error', 'Copie de récupération téléchargée : hors limite de chargement');
          showToast(`Copie de récupération${encryption ? ' chiffrée' : ''} téléchargée. Elle conserve tout le carnet, mais ne sera pas chargeable tant que ses données JSON dépassent 25 Mio. Le fichier lié reste intact.`);
          return;
        }
        carnetIsSaved = true;
        if (!activeFileHandle) {
          lastSavedFileSnapshot = snapshot;
          setFileSyncStatus('unlinked', `Copie enregistrée : ${fileName}`);
        }
        showToast(`Copie${encryption ? ' chiffrée' : ''} enregistrée : ${fileName} (dans Téléchargements — rouvrez ce fichier la prochaine fois).`);
      } catch (error) {
        console.error('Échec de la création de la sauvegarde JSON.', error);
        showToast(error instanceof Error ? error.message : 'Impossible de créer la copie JSON.');
      }
    }

    async function downloadEncryptedBackup() {
      try {
        if (!window.crypto || !window.crypto.subtle) throw new Error('Le chiffrement nécessite un contexte sécurisé (HTTPS ou fichier local).');
        const password = await requestBackupPassword(true);
        if (password === null) return;
        const salt = crypto.getRandomValues(new Uint8Array(16));
        const key = await deriveBackupKey(password, salt);
        await downloadBackup({ key, salt });
      } catch (error) {
        console.error('Impossible de chiffrer la sauvegarde.', error);
        showToast(error instanceof Error ? error.message : 'Impossible de chiffrer la sauvegarde.');
      }
    }

    async function saveEncryptedJsonFileSmart() {
      if (fileOperation) return;
      if (activeFileHandle && activeBackupEncryption) {
        if (fileWriteBlocked) {
          showToast('Sauvegarde interrompue. Téléchargez une copie, puis rechargez le fichier.');
          return;
        }
        if (!activeFileWritable) {
          try {
            activeFileWritable = await activeFileHandle.requestPermission({ mode: 'readwrite' }) === 'granted';
          } catch (error) {
            console.error('Impossible de demander l’autorisation d’écriture.', error);
          }
          if (!activeFileWritable) {
            setFileSyncStatus('error', 'Autorisation d’écriture requise');
            showToast('Autorisation d’écriture refusée. Téléchargez une copie chiffrée.');
            return;
          }
        }
        const saved = await queueLinkedFileSave(true);
        if (saved) showToast('Carnet chiffré enregistré dans le fichier lié.');
        return;
      }
      if (typeof window.showSaveFilePicker !== 'function') {
        await downloadEncryptedBackup();
        return;
      }
      let encryption = null;
      try {
        const password = await requestBackupPassword(true);
        if (password === null) return;
        const salt = crypto.getRandomValues(new Uint8Array(16));
        const key = await deriveBackupKey(password, salt);
        encryption = { key, salt };
        fileOperation = true;
        const handle = await window.showSaveFilePicker({
          suggestedName: `Carnet_de_notes_2026_2027_${new Date().toISOString().slice(0, 10)}_chiffre.json`,
          types: [{ description: 'Sauvegarde du carnet chiffrée (.json)', accept: { 'application/json': ['.json'] } }]
        });
        const existingText = await (await handle.getFile()).text();
        if (existingText && !window.confirm(`Le fichier « ${handle.name} » contient déjà des données. Le remplacer par ce carnet chiffré ?`)) return;
        activeFileHandle = handle;
        carnetIsSaved = true;
        activeFileWritable = true;
        linkedFileText = existingText;
        activeBackupEncryption = encryption;
        fileWriteBlocked = false;
        fileOperation = false;
        const saved = await queueLinkedFileSave(true);
        if (saved) showToast('Fichier chiffré lié : les modifications seront enregistrées automatiquement.');
      } catch (error) {
        if (error.name === 'AbortError') return;
        if (['NotAllowedError', 'SecurityError', 'NotSupportedError', 'TypeError'].includes(error.name)) {
          if (encryption) await downloadBackup(encryption);
          else await downloadEncryptedBackup();
          return;
        }
        console.error('Impossible de lier la sauvegarde chiffrée.', error);
        showToast('Impossible de lier le fichier chiffré. Une copie téléchargée peut être utilisée.');
      } finally {
        fileOperation = false;
      }
    }

    function queueLinkedFileSave(force = false) {
      if (!activeFileHandle || !activeFileWritable || fileWriteBlocked || fileOperation) return Promise.resolve(false);
      if (activeFileWrite) return activeFileWrite;
      const handle = activeFileHandle;
      activeFileWrite = (async () => {
        let first = force;
        while (handle === activeFileHandle && !fileWriteBlocked &&
               (first || getBackupSnapshot() !== lastSavedFileSnapshot)) {
          first = false;
          const snapshot = getBackupSnapshot();
          setFileSyncStatus('saving', 'Enregistrement en cours…');
          try {
            const cleartext = serializeBackup();
            validateClearBackupSize(cleartext, true);
            const payload = activeBackupEncryption ? await encryptBackup(cleartext, activeBackupEncryption) : cleartext;
            const currentText = await (await handle.getFile()).text();
            if (currentText !== linkedFileText) {
              fileWriteBlocked = true;
              setFileSyncStatus('error', 'Fichier modifié ailleurs : sauvegarde interrompue');
              showToast('Le fichier a changé ailleurs. Téléchargez une copie avant de le recharger.');
              return false;
            }
            const writable = await handle.createWritable();
            try {
              await writable.write(payload);
              await writable.close();
            } catch (error) {
              if (typeof writable.abort === 'function') await writable.abort().catch(abortError => console.error('Impossible d’annuler l’écriture.', abortError));
              throw error;
            }
            linkedFileText = payload;
            lastSavedFileSnapshot = snapshot;
          } catch (error) {
            console.error('Échec de la sauvegarde directe.', error);
            fileWriteBlocked = true;
            setFileSyncStatus('error', 'Sauvegarde interrompue : téléchargez une copie');
            showToast(error instanceof Error ? error.message : 'Sauvegarde directe impossible. Téléchargez une copie JSON.');
            return false;
          }
        }
        if (handle === activeFileHandle) setFileSyncStatus('saved', `Fichier lié${activeBackupEncryption ? ' chiffré' : ''} : ${handle.name}`);
        return true;
      })().finally(() => { activeFileWrite = null; });
      return activeFileWrite;
    }

    async function saveJsonFileSmart() {
      if (fileOperation) return;
      if (activeFileHandle) {
        if (fileWriteBlocked) {
          showToast('Sauvegarde interrompue. Téléchargez une copie, puis rechargez ou déliez le fichier.');
          return;
        }
        if (!activeFileWritable) {
          try {
            activeFileWritable = await activeFileHandle.requestPermission({ mode: 'readwrite' }) === 'granted';
          } catch (error) {
            console.error('Impossible de demander l’autorisation d’écriture.', error);
          }
          if (!activeFileWritable) {
            setFileSyncStatus('error', 'Autorisation d’écriture requise');
            showToast('Autorisation d’écriture refusée. Téléchargez une copie JSON.');
            return;
          }
        }
        const saved = await queueLinkedFileSave(true);
        if (saved) showToast('Carnet enregistré dans le fichier lié.');
        return;
      }
      if (typeof window.showSaveFilePicker !== 'function') {
        await downloadBackup();
        return;
      }
      fileOperation = true;
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName: `Carnet_de_notes_2026_2027_${new Date().toISOString().slice(0, 10)}.json`,
          types: [{ description: 'Sauvegarde du carnet (.json)', accept: { 'application/json': ['.json'] } }]
        });
        const existingText = await (await handle.getFile()).text();
        if (existingText && !window.confirm(`Le fichier « ${handle.name} » contient déjà des données. Le remplacer par ce carnet ?`)) return;
        activeFileHandle = handle;
        carnetIsSaved = true;
        activeFileWritable = true;
        linkedFileText = existingText;
        fileWriteBlocked = false;
        fileOperation = false;
        const saved = await queueLinkedFileSave(true);
        if (saved) showToast('Fichier lié : les modifications seront enregistrées automatiquement.');
      } catch (error) {
        if (error.name === 'AbortError') return;
        if (['NotAllowedError', 'SecurityError', 'NotSupportedError', 'TypeError'].includes(error.name)) {
          await downloadBackup(null);
          return;
        }
        console.error('Impossible de lier le fichier JSON.', error);
        setFileSyncStatus('error', 'Fichier non lié');
        showToast('Impossible de lier le fichier. Téléchargez une copie JSON.');
      } finally {
        fileOperation = false;
        if (activeFileHandle && !fileWriteBlocked && getBackupSnapshot() !== lastSavedFileSnapshot) scheduleAppStateSave();
      }
    }

    function parseBackup(text) {
      const fileData = JSON.parse(text);
      const importedPrefs = readDisplayPreferences(fileData && fileData.displayPreferences);
      const rawPresets = fileData && fileData.customWeightedPresets;
      let importedPresets;
      if (rawPresets !== undefined) {
        const presetEntries = isRecord(rawPresets) ? Object.entries(rawPresets) : null;
        if (!presetEntries || presetEntries.length > 200) {
          throw new Error('Les pondérations personnalisées de ce fichier sont invalides.');
        }
        const cleanPresets = {};
        presetEntries.forEach(([presetKey, weights]) => {
          if (!isSafeImportedId(presetKey) || !isRecord(weights)) {
            throw new Error('Les pondérations personnalisées de ce fichier sont invalides.');
          }
          const critEntries = Object.entries(weights);
          if (critEntries.length > 50) {
            throw new Error('Les pondérations personnalisées de ce fichier sont invalides.');
          }
          const cleanWeights = {};
          critEntries.forEach(([critKey, weight]) => {
            if (!isSafeImportedId(critKey) || typeof weight !== 'number' || !Number.isFinite(weight) || weight < 0 || weight > 100) {
              throw new Error('Les pondérations personnalisées de ce fichier sont invalides.');
            }
            cleanWeights[critKey] = weight;
          });
          cleanPresets[presetKey] = cleanWeights;
        });
        importedPresets = cleanPresets;
      }
      if (fileData && typeof fileData === 'object') {
        delete fileData.displayPreferences;
        delete fileData.customWeightedPresets;
      }
      const previousSubjects = SUBJECTS_CONFIG.slice();
      try {
        const importedState = normalizeImportedState(fileData);
        importedState.groups.forEach(updateExampleGroupName);
        return { importedState, importedPrefs, importedPresets };
      } finally {
        SUBJECTS_CONFIG.length = 0;
        SUBJECTS_CONFIG.push(...previousSubjects);
      }
    }

    function restoreCustomWeightedPresets(presets) {
      if (presets === undefined) return;
      try {
        window.localStorage.setItem(CUSTOM_RUBRICS_STORAGE_KEY, JSON.stringify(presets));
      } catch (error) {
        console.error('Impossible de restaurer les pondérations personnalisées.', error);
        throw new Error('Impossible de restaurer les pondérations personnalisées dans ce navigateur.');
      }
    }

    async function loadBackupFile(file, handle, expectedSnapshot, writable = false) {
      try {
        if (!file || !Number.isFinite(file.size) || file.size > MAX_ENCRYPTED_JSON_IMPORT_BYTES) {
          throw new Error('Le fichier dépasse la taille maximale autorisée (25 Mo de JSON, environ 34 Mo après chiffrement).');
        }
        const text = await file.text();
        const decrypted = await decryptBackup(text);
        if (!decrypted) return false;
        validateClearBackupSize(decrypted.text);
        const { importedState, importedPrefs, importedPresets } = parseBackup(decrypted.text);
        if (activeFileWrite) await activeFileWrite;
        if (activeFileHandle && getBackupSnapshot() !== lastSavedFileSnapshot) {
          if (fileWriteBlocked || !activeFileWritable) {
            showToast('Modifications non enregistrées. Sauvegardez une copie et déliez le fichier avant de charger.');
            return false;
          }
          fileOperation = false;
          const saving = queueLinkedFileSave();
          fileOperation = true;
          if (!await saving) return false;
        }
        if (getBackupSnapshot() !== expectedSnapshot) {
          showToast('Le carnet a changé pendant le chargement. Réessayez.');
          return false;
        }
        if (autosaveTimer) {
          clearTimeout(autosaveTimer);
          autosaveTimer = null;
        }
        restoreCustomWeightedPresets(importedPresets);
        landingPortalRequested = false;
        appState = importedState;
        const importedRealGroups = Array.isArray(appState.groups)
          ? appState.groups.filter(group => group && !group.placeholder)
          : [];
        if (importedRealGroups.length > 1) {
          appState.activeView = 'viewHome';
        }
        applyActiveSubjects(appState);
        gbFilter = '';
        document.getElementById('headerStudentSearch').value = '';
        document.getElementById('studentSearchMessage').textContent = '';
        unlockedWeights.clear();
        weightMode = false;
        weightLevel = '';
        weightScope = '';
        Object.assign(prefs, importedPrefs);
        carnetIsSaved = true;
        applyPrefs();
        observationDraftBaseline = null;
        if (appState.activeView === 'viewQuickObs') {
          const loadedTerm = appState.terms && appState.terms[appState.activeTerm];
          const loadedSub = loadedTerm && loadedTerm.subjectData ? loadedTerm.subjectData[appState.activeSubjectId] : null;
          if (loadedSub && loadedSub.currentObsSession && loadedSub.currentObsSession.savedDraftSnapshot) {
            observationDraftBaseline = loadedSub.currentObsSession.savedDraftSnapshot;
          }
        }
        history.undo = [];
        history.redo = [];
        history.last = getEditableStateSnapshot();
        initialEditableSnapshot = getEditableStateSnapshot();
        updateHistoryButtons();
        renderAll();
        activeFileHandle = handle;
        activeFileWritable = !!handle && writable;
        activeBackupEncryption = decrypted.encryption;
        linkedFileText = handle ? text : null;
        fileWriteBlocked = false;
        lastSavedFileSnapshot = getBackupSnapshot();
        setFileSyncStatus(handle ? (writable ? 'saved' : 'pending') : 'unlinked', handle ? (writable ? `Fichier lié${activeBackupEncryption ? ' chiffré' : ''} : ${handle.name}` : 'Lecture seule : cliquez sur Sauvegarder') : 'Aucun fichier lié');
        notifyUpdate(handle ? (writable ? 'Fichier chargé et lié pour la sauvegarde automatique.' : 'Fichier chargé. Cliquez sur Sauvegarder pour autoriser l’écriture.') : 'Fichier chargé. Sauvegardez une copie après vos modifications.');
        return true;
      } catch (error) {
        console.error('Impossible de charger la sauvegarde JSON.', error);
        showToast(error instanceof SyntaxError ? 'Ce fichier JSON est invalide.' : (error instanceof Error ? error.message : 'Impossible de lire ce fichier JSON.'));
        return false;
      }
    }

    async function chooseBackupFile() {
      const expectedSnapshot = getBackupSnapshot();
      if (typeof window.showOpenFilePicker !== 'function') {
        pendingImportSnapshot = expectedSnapshot;
        document.getElementById('inputImportJSON').click();
        return;
      }
      fileOperation = true;
      let loaded = false;
      try {
        const [handle] = await window.showOpenFilePicker({
          types: [{ description: 'Sauvegarde du carnet (.json)', accept: { 'application/json': ['.json'] } }],
          multiple: false
        });
        if (activeFileWrite) await activeFileWrite;
        const writable = typeof handle.queryPermission !== 'function' || await handle.queryPermission({ mode: 'readwrite' }) === 'granted';
        loaded = await loadBackupFile(await handle.getFile(), handle, expectedSnapshot, writable);
      } catch (error) {
        if (error.name === 'AbortError') return;
        if (['NotAllowedError', 'SecurityError', 'NotSupportedError', 'TypeError'].includes(error.name)) {
          pendingImportSnapshot = expectedSnapshot;
          document.getElementById('inputImportJSON').click();
          return;
        }
        console.error('Impossible d’ouvrir le fichier JSON.', error);
        showToast('Impossible d’ouvrir le fichier JSON.');
      } finally {
        fileOperation = false;
        if (activeFileHandle && !fileWriteBlocked && getBackupSnapshot() !== lastSavedFileSnapshot) scheduleAppStateSave();
      }
    }

    function openJsonFileSmart() {
      requestObservationDraftExit(() => {
        if (getEditableStateSnapshot() !== initialEditableSnapshot) {
          document.getElementById('backupLoadDialog').showModal();
        } else {
          chooseBackupFile();
        }
      });
    }

    async function loadDroppedJsonFile(dataTransfer) {
      if (fileOperation || !dataTransfer) return;
      let handle = null;
      let file = null;
      const items = dataTransfer.items ? [...dataTransfer.items] : [];
      for (const item of items) {
        if (item.kind !== 'file') continue;
        if (typeof item.getAsFileSystemHandle === 'function') {
          try {
            const candidate = await item.getAsFileSystemHandle();
            if (candidate && candidate.kind === 'file') {
              handle = candidate;
              file = await handle.getFile();
              break;
            }
          } catch (_) {
            handle = null;
          }
        }
        if (!file && typeof item.getAsFile === 'function') {
          file = item.getAsFile();
          if (file) break;
        }
      }
      if (!file && dataTransfer.files && dataTransfer.files[0]) {
        file = dataTransfer.files[0];
      }
      if (!file) return;
      if (!/\.json$/i.test(file.name) && file.type !== 'application/json') {
        showToast('Déposez un fichier de sauvegarde au format .json.');
        return;
      }
      requestObservationDraftExit(async () => {
        if (getEditableStateSnapshot() !== initialEditableSnapshot &&
            !window.confirm('Le fichier déposé remplacera le carnet actuellement affiché. Continuer ?')) {
          return;
        }
        const expectedSnapshot = getBackupSnapshot();
        fileOperation = true;
        try {
          let writable = false;
          if (handle) {
            writable = typeof handle.queryPermission !== 'function' ||
              await handle.queryPermission({ mode: 'readwrite' }) === 'granted';
          }
          await loadBackupFile(file, handle, expectedSnapshot, writable);
        } finally {
          fileOperation = false;
          if (activeFileHandle && !fileWriteBlocked && getBackupSnapshot() !== lastSavedFileSnapshot) {
            scheduleAppStateSave();
          }
        }
      });
    }

    // =========================================================================
    // 3. CALCULATION HELPERS (WEIGHTED ASSIGNMENTS + MAJORITY RUBRICS)
    // =========================================================================
