    function setFileSyncStatus(status, message) {
      const unlink = document.getElementById('btnUnlinkJSON');
      if (unlink) {
        unlink.disabled = !activeFileHandle;
        unlink.hidden = !activeFileHandle;
        unlink.textContent = activeFileHandle ? 'Délier le fichier' : 'Aucun fichier lié';
      }
      const notice = document.getElementById('backupEncryptionNotice');
      if (notice) notice.textContent = activeBackupEncryption
        ? 'Ce carnet est protégé par mot de passe. Pensez à sauvegarder avant de fermer la page.'
        : 'Vos données restent sur votre appareil : cliquez sur Sauvegarder avant de fermer la page.';
      const indicator = document.getElementById('fileSyncStatus');
      if (indicator) {
        const hasUnsaved = typeof getBackupSnapshot === 'function' && lastSavedFileSnapshot !== null
          ? getBackupSnapshot() !== lastSavedFileSnapshot
          : false;
        const hasPendingObsDraft = typeof hasUncommittedObservationDraft === 'function' && hasUncommittedObservationDraft();
        const isWritableLinked = Boolean(activeFileHandle && typeof activeFileWritable !== 'undefined' && activeFileWritable);
        const isReadOnlyLinked = Boolean(activeFileHandle && typeof activeFileWritable !== 'undefined' && !activeFileWritable);
        let pillTone = 'warn';
        let shortLabel = 'À sauvegarder';
        if (status === 'saving') {
          pillTone = 'saving';
          shortLabel = 'Enregistrement…';
        } else if (status === 'error') {
          pillTone = 'error';
          shortLabel = 'Sauvegarde requise';
        } else if (hasPendingObsDraft) {
          pillTone = 'warn';
          shortLabel = 'À sauvegarder';
        } else if (status === 'saved' || (status === 'unlinked' && carnetIsSaved && !hasUnsaved)) {
          pillTone = 'ok';
          if (isWritableLinked && activeFileHandle.name) {
            const rawName = String(activeFileHandle.name).replace(/\.json$/i, '');
            const compactName = rawName.length > 20 ? `${rawName.slice(0, 18)}…` : rawName;
            shortLabel = `Auto · ${compactName}`;
          } else {
            shortLabel = 'Sauvegardé';
          }
        } else if (isReadOnlyLinked) {
          pillTone = 'warn';
          shortLabel = 'Autoriser la sauvegarde';
        } else {
          pillTone = 'warn';
          shortLabel = 'À sauvegarder';
        }
        indicator.dataset.status = hasPendingObsDraft && status === 'saved' ? 'pending' : status;
        indicator.dataset.pillTone = pillTone;
        indicator.textContent = shortLabel;
        const tooltipBase = hasPendingObsDraft
          ? 'Évaluation ouverte en cours — cliquer pour l’enregistrer au carnet et sauvegarder'
          : (message || shortLabel);
        indicator.title = `${tooltipBase} — cliquer pour sauvegarder (Ctrl+S)`;
      }
      if (typeof updateCloseCarnetButton === 'function') updateCloseCarnetButton();
      if (typeof renderHomeSaveCard === 'function') renderHomeSaveCard();
    }

    function isMeaningfulSubjectData(data) {
      if (!isRecord(data)) return false;
      if (data.equalWeights === false ||
          (Array.isArray(data.assignments) && data.assignments.length > 0) ||
          (Array.isArray(data.customRubrics) && data.customRubrics.length > 0)) return true;
      const records = isRecord(data.studentRecords) ? Object.values(data.studentRecords) : [];
      if (records.some(record => {
        if (!isRecord(record)) return false;
        return Object.keys(isRecord(record.scores) ? record.scores : {}).length > 0 ||
          Object.keys(isRecord(record.scoreMeta) ? record.scoreMeta : {}).length > 0 ||
          (Array.isArray(record.baremeChecked) && record.baremeChecked.length > 0) ||
          Boolean(record.baremeOverrideCode) ||
          Boolean(String(record.finalJudgmentOverride || '').trim()) ||
          Boolean(String(record.comment || '').trim());
      })) return true;
      const session = isRecord(data.currentObsSession) ? data.currentObsSession : null;
      if (!session) return false;
      if (session.editingAssignmentId || String(session.title || '').trim() || session.customRubric ||
          session.selectedCustomRubricId ||
          (session.obsMode && session.obsMode !== 'portrait') ||
          (isRecord(session.criteriaWeights) && Object.keys(session.criteriaWeights).length > 0) ||
          (Array.isArray(session.excludedCriteriaIds) && session.excludedCriteriaIds.length > 0) ||
          (Array.isArray(session.targetLevels) && session.targetLevels.length > 0) ||
          (Array.isArray(session.linkTargets) && session.linkTargets.length > 0)) return true;
      return isRecord(session.studentDrafts) && Object.values(session.studentDrafts).some(draft =>
        isRecord(draft) && (
          (Array.isArray(draft.checked) && draft.checked.length > 0) ||
          (isRecord(draft.criteria) && Object.keys(draft.criteria).length > 0) ||
          draft.ilssPalier ||
          draft.ilssCote ||
          (Array.isArray(draft.quickComments) && draft.quickComments.length > 0) ||
          draft.overrideCode ||
          (Array.isArray(draft.tags) && draft.tags.length > 0) ||
          String(draft.comment || '').trim() ||
          String(draft.strengths || '').trim() ||
          String(draft.challenges || '').trim() ||
          draft.notEvaluated === true
        )
      );
    }

    function compactGroupForBackup(groupData) {
      if (!isRecord(groupData) || !isRecord(groupData.terms)) return groupData;
      const compact = { ...groupData, terms: {} };
      ['1', '2', '3'].forEach(termId => {
        const sourceTerm = groupData.terms[termId];
        if (!isRecord(sourceTerm)) {
          compact.terms[termId] = sourceTerm;
          return;
        }
        const subjectData = {};
        Object.entries(isRecord(sourceTerm.subjectData) ? sourceTerm.subjectData : {}).forEach(([subjectId, data]) => {
          if (isMeaningfulSubjectData(data)) subjectData[subjectId] = data;
        });
        compact.terms[termId] = { ...sourceTerm, subjectData };
      });
      return compact;
    }

    function createCompactBackupState() {
      const compactGroups = {};
      Object.entries(isRecord(appState.groupStore) ? appState.groupStore : {}).forEach(([groupId, data]) => {
        compactGroups[groupId] = compactGroupForBackup(data);
      });
      return {
        ...appState,
        groupStore: compactGroups,
        terms: compactGroupForBackup({ terms: appState.terms }).terms
      };
    }

    function serializeBackup() {
      return JSON.stringify({
        ...createCompactBackupState(),
        displayPreferences: { ...prefs },
        customWeightedPresets: loadAllCustomWeightedPresets()
      }, null, 2);
    }

    function updateUnlinkedSaveStatus() {
      const hasPendingObsDraft = typeof hasUncommittedObservationDraft === 'function' && hasUncommittedObservationDraft();
      if (!activeFileHandle && (getBackupSnapshot() !== lastSavedFileSnapshot || hasPendingObsDraft)) {
        setFileSyncStatus('pending', hasPendingObsDraft ? 'Évaluation en cours à enregistrer' : 'Modifications à sauvegarder');
      }
    }

    function updateLegacyBrowserBackup() {
      try {
        const hasLegacy = !!window.localStorage.getItem(LOCAL_STORAGE_KEY);
        document.getElementById('legacyBrowserBackup').classList.toggle('hidden', !hasLegacy);
        const homeNotice = document.getElementById('homeLegacyBrowserNotice');
        if (homeNotice) homeNotice.classList.toggle('hidden', !hasLegacy);
      } catch (error) {
        console.error('Impossible de vérifier l’ancienne copie du navigateur.', error);
        showToast('Impossible de vérifier si une ancienne copie existe dans ce navigateur.');
      }
    }

    function resetCarnetToBlank() {
      if (autosaveTimer) {
        clearTimeout(autosaveTimer);
        autosaveTimer = null;
      }
      if (typeof closeCommentBankModal === 'function') closeCommentBankModal();
      const customRubricDialog = document.getElementById('customRubricDialog');
      if (customRubricDialog && customRubricDialog.open && typeof closeCustomRubricEditor === 'function') {
        closeCustomRubricEditor();
      }
      if (typeof activeCommentBankContext !== 'undefined') activeCommentBankContext = null;
      if (typeof customRubricEditorDraft !== 'undefined') customRubricEditorDraft = null;
      if (typeof customRubricEditorId !== 'undefined') customRubricEditorId = null;
      if (typeof renderStudentsView === 'function' && renderStudentsView._state) {
        renderStudentsView._state.adaptStudentId = null;
        renderStudentsView._state.modStudentId = null;
      }
      document.querySelectorAll(
        '#compPrintSheet, #studentPrintSheet, #studentIndividualPrintSheet, #baremeBatchPrintSheet, #observablePrintSheet, #gradebookPrintSheet'
      ).forEach(element => element.remove());
      [...document.body.classList].filter(className => className.startsWith('print-'))
        .forEach(className => document.body.classList.remove(className));
      [
        'gradebookHeaderRow', 'gradebookBody', 'grStudentBand', 'grReportContent',
        'baremeStudentPills', 'baremeMatrixBody', 'sgMatrixBody', 'qoStudentGrid',
        'qoActiveStudentTagsStrip', 'cbPhraseList', 'customRubricEditor',
        'observablePrintStudents', 'gradebookPrintStudents', 'summaryPrintStudents', 'baremePrintStudents',
        'studentSearchDropdown'
      ].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.replaceChildren();
      });
      ['baremeCurrentStudentName', 'sgCurrentStudentName', 'sgMajorityExplanation', 'cbModalSubtitle'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.textContent = '';
      });
      ['qoSessionTitleInput', 'qoCommentInput', 'qoStrengthsInput', 'qoChallengesInput', 'cbTextarea'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
      });
      const printMeta = document.getElementById('printMeta');
      if (printMeta) printMeta.textContent = '';
      carnetIsSaved = false;
      activeFileHandle = null;
      activeFileWritable = false;
      activeBackupEncryption = null;
      linkedFileText = null;
      fileWriteBlocked = false;
      if (typeof clearPersonalDeviceDraft === 'function') clearPersonalDeviceDraft();
      appState = createInitialState();
      applyActiveSubjects(appState);
      unlockedWeights.clear();
      weightMode = false;
      weightLevel = '';
      weightScope = '';
      gbFilter = '';
      gbLevelFilter = 'ALL';
      stFilter = '';
      observationDraftBaseline = null;
      pendingObservationExit = null;
      history.undo = [];
      history.redo = [];
      history.last = getEditableStateSnapshot();
      initialEditableSnapshot = getEditableStateSnapshot();
      lastSavedFileSnapshot = getBackupSnapshot();
      updateHistoryButtons();
      setFileSyncStatus('unlinked', 'Aucun fichier lié');
      const headerSearch = document.getElementById('headerStudentSearch');
      const searchDropdown = document.getElementById('studentSearchDropdown');
      const listSearch = document.getElementById('studentSearch');
      const searchMessage = document.getElementById('studentSearchMessage');
      if (headerSearch) {
        headerSearch.value = '';
        headerSearch.setAttribute('aria-expanded', 'false');
        headerSearch.removeAttribute('aria-activedescendant');
      }
      if (searchDropdown) searchDropdown.classList.add('hidden');
      if (listSearch) listSearch.value = '';
      if (searchMessage) searchMessage.textContent = '';
      if (typeof resetHomeDemoPanels === 'function') resetHomeDemoPanels();
      if (typeof window !== 'undefined' && window.ErikaTour) {
        window.ErikaTour.close({ silent: true });
      }
      renderAll();
      showToast('Carnet réinitialisé à neuf.');
    }

