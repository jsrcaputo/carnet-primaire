    const quickObsUiState = {
      optionsOpen: false,
      rosterOpen: false,
      sidePanelManual: null
    };

    function getNormalizedSessionExcludedCriteria(session) {
      if (!session || !Array.isArray(session.excludedCriteriaIds)) return [];
      if (typeof normalizeExcludedCriteriaIds === 'function') {
        return normalizeExcludedCriteriaIds(session.excludedCriteriaIds);
      }
      const seen = new Set();
      return session.excludedCriteriaIds
        .map(id => String(id || '').trim())
        .filter(id => id && !seen.has(id) && (seen.add(id), true));
    }

    function getEffectiveExcludedCriteriaSet(allScoredCriteria, excludedIds) {
      const scored = Array.isArray(allScoredCriteria) ? allScoredCriteria : [];
      if (scored.length <= 1 || !Array.isArray(excludedIds) || !excludedIds.length) return new Set();
      const validIds = new Set(scored.map(criterion => criterion.id));
      const excluded = new Set(excludedIds.filter(id => validIds.has(id)));
      return excluded.size < scored.length ? excluded : new Set();
    }

    function scaleLocalCriteriaWeights(criteriaList, baseWeightsMap = {}) {
      if (typeof scaleCriteriaWeightsTo100 === 'function') {
        return scaleCriteriaWeightsTo100(criteriaList, baseWeightsMap);
      }
      const list = Array.isArray(criteriaList) ? criteriaList : [];
      if (!list.length) return {};
      const raw = list.map(crit => {
        const w = Number(baseWeightsMap && baseWeightsMap[crit.id] !== undefined ? baseWeightsMap[crit.id] : 0);
        return Number.isFinite(w) && w > 0 ? w : 0;
      });
      const sum = raw.reduce((acc, w) => acc + w, 0);
      const source = sum > 0 ? raw : list.map(() => 1);
      const sourceSum = source.reduce((acc, w) => acc + w, 0);
      const exact = source.map(w => (w / sourceSum) * 100);
      const floors = exact.map(v => Math.floor(v));
      const rem = 100 - floors.reduce((acc, v) => acc + v, 0);
      const order = exact
        .map((v, idx) => ({ idx, frac: v - floors[idx], orig: source[idx] }))
        .sort((a, b) => (b.frac - a.frac) || (b.orig - a.orig) || (a.idx - b.idx));
      for (let i = 0; i < rem; i++) floors[order[i % list.length].idx] += 1;
      const out = {};
      list.forEach((crit, idx) => { out[crit.id] = floors[idx]; });
      return out;
    }

    function rebalanceSessionWeightsForExclusions(session, sub, cycle, allScoredCriteria) {
      if (!session || !sub || !Array.isArray(allScoredCriteria) || !allScoredCriteria.length) return;
      const excludedSet = getEffectiveExcludedCriteriaSet(allScoredCriteria, session.excludedCriteriaIds);
      const officialDefaults = getEffectiveCriteriaWeights(sub.id, cycle, allScoredCriteria, null);
      const savedPerso = session.usingPersoPreset && typeof getCustomWeightedPreset === 'function'
        ? getCustomWeightedPreset(sub.id, cycle, allScoredCriteria)
        : null;
      const activeCriteria = allScoredCriteria.filter(crit => !excludedSet.has(crit.id));
      const useSavedBase = Boolean(
        savedPerso && activeCriteria.every(crit => Number(savedPerso[crit.id] || 0) > 0)
      );
      const baseline = useSavedBase ? savedPerso : officialDefaults;
      if (!excludedSet.size) {
        session.criteriaWeights = { ...baseline };
        return;
      }
      const scaledActive = scaleLocalCriteriaWeights(activeCriteria, baseline);
      const nextWeights = {};
      allScoredCriteria.forEach(crit => {
        nextWeights[crit.id] = excludedSet.has(crit.id) ? 0 : (scaledActive[crit.id] ?? 0);
      });
      session.criteriaWeights = nextWeights;
    }

    function resetQuickObsUiDisclosures({ openOptions = false } = {}) {
      quickObsUiState.optionsOpen = Boolean(openOptions);
      quickObsUiState.rosterOpen = typeof prefs !== 'undefined' && prefs && prefs.obsStudentListMode === 'grid';
      quickObsUiState.sidePanelManual = null;
    }

    function getQuickObsNavigableStudents() {
      const sub = getCurrentSubjectConfig();
      if (!sub) return [];
      const termData = getActiveTermData();
      const subData = termData && termData.subjectData ? termData.subjectData[sub.id] : null;
      if (!subData || !subData.currentObsSession) return appState.students || [];
      if (sub.isIlss) return appState.students || [];
      return (appState.students || []).filter(student => isAssignmentForStudent(subData.currentObsSession, student));
    }

    function stepQuickObsStudent(delta) {
      const list = getQuickObsNavigableStudents();
      if (!list.length) return;
      const idx = list.findIndex(student => student.id === appState.selectedStudentId);
      const nextIdx = idx < 0
        ? (delta >= 0 ? 0 : list.length - 1)
        : (idx + delta + list.length) % list.length;
      appState.selectedStudentId = list[nextIdx].id;
      if (typeof ilssEditorStudentId !== 'undefined') ilssEditorStudentId = appState.selectedStudentId;
      quickObsUiState.sidePanelManual = null;
      renderQuickObsView();
    }

    function syncQuickObsRosterAndOptionsUi({ showOptions = true, optionsSummary = '' } = {}) {
      const optBtn = document.getElementById('btnQoToggleOptions');
      const optDrawer = document.getElementById('qoOptionsDrawer');
      const optSummary = document.getElementById('qoOptionsActiveSummary');
      if (optBtn) {
        optBtn.classList.toggle('hidden', !showOptions);
        optBtn.setAttribute('aria-expanded', String(Boolean(showOptions && quickObsUiState.optionsOpen)));
      }
      if (optDrawer) {
        optDrawer.classList.toggle('hidden', !showOptions || !quickObsUiState.optionsOpen);
      }
      if (optSummary && optionsSummary) optSummary.textContent = optionsSummary;

      const viewMode = (typeof prefs !== 'undefined' && prefs && prefs.obsStudentListMode) || 'single';
      const showAllGrid = viewMode === 'grid';
      const showQuickTable = viewMode === 'table';
      const isRosterVisible = showAllGrid || (!showQuickTable && Boolean(quickObsUiState.rosterOpen));
      const rosterBtn = document.getElementById('btnQoToggleRoster');
      const rosterBox = document.getElementById('qoStudentBox');
      if (rosterBtn) {
        rosterBtn.classList.toggle('hidden', showAllGrid || showQuickTable);
        rosterBtn.setAttribute('aria-expanded', String(isRosterVisible));
      }
      if (rosterBox) rosterBox.classList.toggle('hidden', !isRosterVisible);
      const quickMatrixWrap = document.getElementById('qoQuickMatrixWrap');
      const singleRubricWrap = document.getElementById('qoSingleRubricWrap');
      if (quickMatrixWrap) quickMatrixWrap.classList.toggle('hidden', !showQuickTable);
      if (singleRubricWrap) singleRubricWrap.classList.toggle('hidden', showQuickTable);
      if (typeof document !== 'undefined' && document.querySelectorAll) {
        document.querySelectorAll('[data-qo-student-view]').forEach(btn => {
          const btnMode = btn.getAttribute('data-qo-student-view');
          const isActive = (showQuickTable && btnMode === 'table')
            || (showAllGrid && btnMode === 'grid')
            || (!showAllGrid && !showQuickTable && btnMode === 'single');
          btn.classList.toggle('is-active', isActive);
          btn.setAttribute('aria-pressed', String(isActive));
        });
      }
    }

    function syncQuickObsSidePanelUi({ hasContent = false, summaryText = '', forceOpen = false, isIlss = false } = {}) {
      const toggleBtn = document.getElementById('btnQoToggleSidePanel');
      const body = document.getElementById('qoSidePanelBody');
      const optionalHint = document.getElementById('qoSideOptionalHint');
      const summaryPill = document.getElementById('qoSideSummaryPill');
      const isOpen = forceOpen
        ? (quickObsUiState.sidePanelManual === null ? true : quickObsUiState.sidePanelManual)
        : (quickObsUiState.sidePanelManual !== null ? quickObsUiState.sidePanelManual : hasContent);
      if (toggleBtn) toggleBtn.setAttribute('aria-expanded', String(Boolean(isOpen)));
      if (body) body.classList.toggle('hidden', !isOpen);
      if (optionalHint) optionalHint.classList.toggle('hidden', Boolean(isIlss || hasContent));
      if (summaryPill) {
        summaryPill.textContent = summaryText || '';
        summaryPill.classList.toggle('hidden', !summaryText);
      }
    }

    function formatQuickObsResultPill(res, isPresco, isAdjusted = false) {
      if (isPresco && typeof getPreschoolConstatFromCodeOrPct === 'function') {
        const constat = res.prescoConstat || getPreschoolConstatFromCodeOrPct(res.code || res.pct);
        if (constat) {
          return {
            text: `${constat.short}${isAdjusted ? '*' : ''}`,
            full: constat.label,
            cls: `ps-constat-pill ${constat.tone}`
          };
        }
      }
      return {
        text: `${res.code} (${res.pct}%)${isAdjusted ? '*' : ''}`,
        full: `${res.code} (${res.pct}%)`,
        cls: getBadgeColorClasses(res.code)
      };
    }

    function syncQuickObsStudentNavBar({ student, students, evaluatedCount, partialCount = 0, statusHtml = '', metaText = '', isEditingLive = false, isPresco = false }) {
      const total = students.length;
      const idx = student ? students.findIndex(item => item.id === student.id) : -1;
      const nameEl = document.getElementById('qoNavStudentName');
      const metaEl = document.getElementById('qoNavStudentMeta');
      const statusEl = document.getElementById('qoNavStudentStatus');
      const counterEl = document.getElementById('qoEvaluatedCounter');
      const progressEl = document.getElementById('qoProgressFill');
      const prevBtn = document.getElementById('btnQoPrevStudent');
      const nextBtn = document.getElementById('btnQoNextStudent');
      const saveLbl = document.getElementById('btnCommitTopLabel');
      const liveBadge = document.getElementById('qoLiveSyncBadge');
      if (nameEl) nameEl.textContent = student ? student.name : (total ? (isPresco ? 'Choisir un enfant' : 'Choisir un élève') : 'Aucun élève');
      if (metaEl) {
        const posStr = idx >= 0 && total > 0 ? `${idx + 1}/${total}` : '';
        metaEl.textContent = [posStr, metaText].filter(Boolean).join(' · ');
      }
      if (statusEl) {
        if (statusHtml) {
          statusEl.innerHTML = statusHtml;
          statusEl.classList.remove('hidden');
        } else {
          statusEl.innerHTML = '';
          statusEl.classList.add('hidden');
        }
      }
      if (counterEl) {
        const progressLabel = isPresco ? 'Élèves observés' : 'Élèves cotés';
        counterEl.textContent = `${progressLabel} : ${evaluatedCount} sur ${total}${partialCount ? ` · ${partialCount} en cours` : ''}`;
      }
      if (progressEl) {
        progressEl.style.width = total > 0 ? `${Math.round((evaluatedCount / total) * 100)}%` : '0%';
      }
      if (prevBtn) prevBtn.disabled = total <= 1;
      if (nextBtn) nextBtn.disabled = total <= 1;
      if (liveBadge) liveBadge.classList.toggle('hidden', !isEditingLive);
      if (saveLbl) {
        saveLbl.textContent = isEditingLive
          ? (evaluatedCount > 0 ? `Terminer (${evaluatedCount}/${total})` : 'Terminer')
          : (evaluatedCount > 0 ? `Enregistrer au carnet (${evaluatedCount}/${total})` : 'Enregistrer au carnet');
      }
    }

    function renderQuickObsView() {
      const sub = getCurrentSubjectConfig();
      if (sub && sub.isIlss) {
        renderIlssObservationWorkspace(sub);
        return;
      }
      if (typeof restoreRegularObservationChrome === 'function') restoreRegularObservationChrome();
      const termData = getActiveTermData();
      const subData = termData.subjectData[sub.id];
      const session = subData.currentObsSession;
      const presentLevels = getPresentStudentLevels();
      const isMulti = presentLevels.length > 1;
      if (Array.isArray(session.targetLevels)) {
        session.targetLevels = session.targetLevels.filter(l => presentLevels.includes(l));
      } else {
        session.targetLevels = [];
      }

      const qoTargetBox = document.getElementById('qoTargetLevelsBox');
      if (qoTargetBox) {
        qoTargetBox.classList.toggle('hidden', !isMulti);
        qoTargetBox.innerHTML = '';
        if (isMulti) {
          const wrap = document.createElement('div');
          wrap.className = 'qo-target-wrap inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-slate-200 bg-white shadow-2xs flex-wrap';
          const lbl = document.createElement('span');
          lbl.className = 'text-[11px] font-bold text-slate-700 mr-1';
          lbl.textContent = 'Niveaux visés :';
          wrap.appendChild(lbl);

          const isAll = !Array.isArray(session.targetLevels) || session.targetLevels.length === 0;
          const applyTargetLevels = (nextLevels) => {
            session.targetLevels = nextLevels;
            if (appState.selectedStudentId) {
              const curSt = appState.students.find(s => s.id === appState.selectedStudentId);
              if (curSt && !isAssignmentForStudent(session, curSt)) {
                appState.selectedStudentId = null;
              }
            }
            scheduleAppStateSave();
            renderQuickObsView();
          };

          const allBtn = document.createElement('button');
          allBtn.type = 'button';
          allBtn.setAttribute('aria-pressed', String(isAll));
          allBtn.className = `qo-target-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-bold transition cursor-pointer ${
            isAll
              ? 'is-active bg-indigo-600 border-indigo-600 text-white shadow-2xs'
              : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
          }`;
          allBtn.textContent = 'Tous';
          allBtn.addEventListener('click', () => applyTargetLevels([]));
          wrap.appendChild(allBtn);

          presentLevels.forEach(lvl => {
            const isSelected = !isAll && session.targetLevels.includes(lvl);
            const lvlBtn = document.createElement('button');
            lvlBtn.type = 'button';
            lvlBtn.setAttribute('aria-pressed', String(isSelected));
            lvlBtn.className = `qo-target-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-bold transition cursor-pointer ${
              isSelected
                ? 'is-active bg-indigo-600 border-indigo-600 text-white shadow-2xs'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
            }`;
            lvlBtn.textContent = GRADE_LEVEL_LABELS[lvl] || lvl;
            lvlBtn.addEventListener('click', () => {
              // Switcher directement au niveau cliqué (ex. 5e -> 6e passe bien à 6e, jamais à « Tous »)
              if (isSelected && session.targetLevels.length === 1) {
                applyTargetLevels([]);
              } else {
                applyTargetLevels([lvl]);
              }
            });
            wrap.appendChild(lvlBtn);
          });
          qoTargetBox.appendChild(wrap);
        }
      }

      const targetedStudents = appState.students.filter(student => isAssignmentForStudent(session, student));
      let st = appState.students.find(s => s.id === appState.selectedStudentId) || null;
      if (st && !isAssignmentForStudent(session, st)) {
        appState.selectedStudentId = null;
        st = null;
      }
      if (!st && targetedStudents.length > 0) {
        appState.selectedStudentId = targetedStudents[0].id;
        st = targetedStudents[0];
      }
      const draft = st ? session.studentDrafts[st.id] : null;
      const isPresco = Boolean(sub && sub.prescoOnly);
      if (st && draft) {
        if (!Array.isArray(draft.excludedCriteriaIds)) draft.excludedCriteriaIds = [];
        draft.gradeLevel = getObservationDraftGradeLevel(draft, st, session);
        // Rétrocompatibilité préscolaire : convertir les anciens choix "B" vers "A" (Se développe très bien)
        if (isPresco && Array.isArray(draft.checked)) {
          draft.checked = [...new Set(draft.checked.map(k => {
            const parts = k.split('_');
            if (parts[parts.length - 2] === 'B') {
              parts[parts.length - 2] = 'A';
              return parts.join('_');
            }
            return k;
          }))];
        }
      }
      const cycle = st && draft ? getStudentCycle(draft.gradeLevel) : null;
      const criteria = st && draft ? getObservationCriteria(sub, draft.gradeLevel, session) : [];
      document.getElementById('prescoRubricNotice').classList.toggle('hidden', !isPresco);
      document.getElementById('firstCycleExplorationNotice').classList.toggle('hidden',
        cycle !== 1 || !['sciences_global', 'univers_social'].includes(sub.id));

      // Sélecteur de format d'outil (Modes 1, 2 et 3)
      const canUseWeighted = isWeightedRubricAvailableForSubject(sub);
      const effectiveObsMode = isPresco ? 'portrait' : getEffectiveSessionObsMode(session, sub);
      session.obsMode = effectiveObsMode;

      const repStudent = st || targetedStudents.find(s => getStudentCycle(getEffectiveGradeLevel(s, sub))) || targetedStudents[0] || null;
      const repGradeLevel = st && draft && draft.gradeLevel
        ? draft.gradeLevel
        : repStudent
          ? getEffectiveGradeLevel(repStudent, sub)
          : '4';
      const repCycle = getStudentCycle(repGradeLevel) || 2;
      const repCriteria = criteria.length ? criteria : getObservationCriteria(sub, repGradeLevel, session);
      const repScoredCriteria = getScoredObservableCriteria(repCriteria);
      session.excludedCriteriaIds = getNormalizedSessionExcludedCriteria(session);
      const activeCustomRubric = effectiveObsMode === 'custom'
        ? normalizeCustomRubric(session.customRubric, true)
        : null;
      const activeWeightsMap = effectiveObsMode === 'custom' && activeCustomRubric
        ? Object.fromEntries(activeCustomRubric.criteria.map(criterion => [criterion.id, criterion.weight]))
        : canUseWeighted
          ? getEffectiveCriteriaWeights(sub.id, repCycle, repScoredCriteria, session.criteriaWeights)
          : {};
      if (effectiveObsMode === 'weighted' && !session.criteriaWeights) {
        if (getEffectiveExcludedCriteriaSet(repScoredCriteria, session.excludedCriteriaIds).size > 0) {
          rebalanceSessionWeightsForExclusions(session, sub, repCycle, repScoredCriteria);
        } else {
          session.criteriaWeights = { ...activeWeightsMap };
        }
      }

      const toolModeBar = document.getElementById('qoToolModeBar');
      const modeSegment = document.getElementById('qoModeSegment');
      const modeSubtitle = document.getElementById('qoModeSubtitle');
      const inspirationCaption = document.getElementById('qoInspirationCaption');
      if (toolModeBar) toolModeBar.classList.toggle('hidden', isPresco);
      if (modeSegment && !isPresco) {
        modeSegment.innerHTML = '';
        const modeOptions = [
          {
            id: 'portrait',
            label: 'Grille d’appréciation',
            hint: 'Portrait global par tendance centrale (A à E) sur les critères du cycle'
          },
          ...(canUseWeighted ? [{
            id: 'weighted',
            label: 'Grille pondérée',
            hint: sub.id === 'fra_ecriture' && repCycle === 1
              ? 'Pondération analytique locale par critère (/100) pour le 1er cycle'
              : 'Pondération analytique par critère (/100) selon les barèmes ministériels'
          }] : [])
        ];
        modeOptions.forEach(opt => {
          const isAct = effectiveObsMode === opt.id;
          const mBtn = document.createElement('button');
          mBtn.type = 'button';
          mBtn.setAttribute('aria-pressed', String(isAct));
          mBtn.title = opt.hint;
          mBtn.className = isAct
            ? 'is-active px-2.5 py-1 rounded-md text-xs font-bold bg-indigo-600 text-white shadow-2xs transition cursor-pointer'
            : 'qo-mode-choice px-2.5 py-1 rounded-md text-xs font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer';
          mBtn.textContent = opt.label;
          mBtn.addEventListener('click', () => {
            if (session.obsMode === opt.id) return;
            session.obsMode = opt.id;
            session.selectedCustomRubricId = null;
            if (opt.id === 'weighted') quickObsUiState.optionsOpen = true;
            if (opt.id === 'weighted') {
              if (getEffectiveExcludedCriteriaSet(repScoredCriteria, session.excludedCriteriaIds).size > 0) {
                rebalanceSessionWeightsForExclusions(session, sub, repCycle, repScoredCriteria);
              } else if (!session.criteriaWeights) {
                session.criteriaWeights = getEffectiveCriteriaWeights(sub.id, repCycle, repScoredCriteria, null);
                session.usingPersoPreset = false;
              }
            }
            scheduleAppStateSave();
            renderQuickObsView();
          });
          modeSegment.appendChild(mBtn);
        });
        const personalRubrics = Array.isArray(subData.customRubrics) ? subData.customRubrics : [];
        personalRubrics.forEach(item => {
          const isActive = effectiveObsMode === 'custom' && session.selectedCustomRubricId === item.id;
          const wrap = document.createElement('div');
          wrap.className = 'qo-personal-rubric-wrap';
          const selectButton = document.createElement('button');
          selectButton.type = 'button';
          selectButton.className = `qo-mode-choice qo-personal-rubric-button${isActive ? ' is-active' : ''}`;
          selectButton.setAttribute('aria-pressed', String(isActive));
          selectButton.setAttribute('aria-label', `Sélectionner la grille personnelle ${item.title}`);
          selectButton.title = item.title;
          selectButton.textContent = item.title;
          selectButton.addEventListener('click', () => {
            session.obsMode = 'custom';
            session.selectedCustomRubricId = item.id;
            session.customRubric = cloneCustomRubric(item.customRubric);
            session.criteriaWeights = null;
            session.excludedCriteriaIds = [];
            session.studentDrafts = session.studentDrafts || {};
            Object.values(session.studentDrafts).forEach(draft => {
              const validLevelKeys = new Set(item.customRubric.levels.map(level => level.key));
              draft.checked = (draft.checked || []).filter(key => {
                const parts = key.split('_');
                const family = parts[parts.length - 2];
                const criterionId = parts.slice(0, -2).join('_');
                return validLevelKeys.has(family) && item.customRubric.criteria.some(criterion => criterion.id === criterionId);
              });
              draft.overrideCode = null;
            });
            scheduleAppStateSave();
            renderQuickObsView();
          });
          const editButton = document.createElement('button');
          editButton.type = 'button';
          editButton.className = 'qo-personal-rubric-edit';
          editButton.setAttribute('aria-label', `Modifier la grille personnelle ${item.title}`);
          editButton.title = `Modifier « ${item.title} »`;
          editButton.textContent = '✎';
          editButton.addEventListener('click', () => openCustomRubricEditor(editButton, item.id));
          wrap.append(selectButton, editButton);
          modeSegment.appendChild(wrap);
        });
        const customAction = document.createElement('button');
        customAction.type = 'button';
        customAction.id = 'btnOpenCustomRubric';
        customAction.className = 'qo-custom-rubric-action';
        customAction.setAttribute('aria-label', 'Créer une grille personnelle');
        customAction.textContent = '+ Créer une grille';
        customAction.addEventListener('click', () => openCustomRubricEditor(customAction));
        modeSegment.appendChild(customAction);
      }
      if (modeSubtitle) {
        modeSubtitle.textContent = effectiveObsMode === 'custom'
          ? `${activeCustomRubric ? activeCustomRubric.title : 'Grille personnelle'} · pondération et descripteurs personnalisés.`
          : '';
        modeSubtitle.classList.toggle('hidden', !modeSubtitle.textContent);
      }
      if (inspirationCaption) {
        inspirationCaption.textContent = isPresco
          ? 'Grille qualitative inspirée du Programme-cycle de l’éducation préscolaire (4 constats MEQ, sans pourcentage).'
          : effectiveObsMode === 'weighted'
            ? (sub.id === 'fra_ecriture' && repCycle === 1
              ? 'Grille analytique locale pondérée pour les critères d’écriture du 1er cycle.'
              : 'Grille analytique pondérée selon les barèmes ministériels pour cette compétence.')
            : effectiveObsMode === 'custom'
              ? 'Grille personnelle enregistrée dans cette trace et dans le carnet.'
              : 'Grille locale inspirée des cadres MEQ conçue pour évaluer les apprentissages selon les attentes et le contexte.';
      }
      renderObservationMatrixHeader(effectiveObsMode, activeCustomRubric, sub);

      // Bandeau de configuration des pondérations MEQ & Variante personnelle (Mode 2 uniquement)
      const weightPresetBar = document.getElementById('qoWeightPresetBar');
      if (weightPresetBar) {
        const showWeightBar = effectiveObsMode === 'weighted' && canUseWeighted && repScoredCriteria.length > 0;
        weightPresetBar.classList.toggle('hidden', !showWeightBar);
        weightPresetBar.innerHTML = '';
        if (showWeightBar) {
          const presets = getOfficialWeightPresets(sub.id, repCycle, repScoredCriteria);
          const savedPerso = typeof getCustomWeightedPreset === 'function'
            ? getCustomWeightedPreset(sub.id, repCycle, repScoredCriteria)
            : null;
          const matchingOfficial = presets.find(preset => repScoredCriteria.every(c =>
            Math.abs(Number(activeWeightsMap[c.id] || 0) - Number(preset.weights[c.id] || 0)) < 0.05
          ));
          const isPersoActive = Boolean(session.usingPersoPreset) || !matchingOfficial;

          const topRow = document.createElement('div');
          topRow.className = 'flex flex-wrap items-center justify-between gap-2';

          const presetLeft = document.createElement('div');
          presetLeft.className = 'flex flex-wrap items-center gap-1.5';
          const presetTitle = document.createElement('span');
          presetTitle.className = 'text-[11px] font-bold uppercase tracking-wider text-slate-700 mr-1';
          presetTitle.textContent = 'Barèmes :';
          presetLeft.appendChild(presetTitle);

          presets.forEach(preset => {
            const isMatchingPreset = !isPersoActive && matchingOfficial && matchingOfficial.id === preset.id;
            const pBtn = document.createElement('button');
            pBtn.type = 'button';
            pBtn.setAttribute('aria-pressed', String(isMatchingPreset));
            pBtn.title = preset.hint || preset.label;
            pBtn.className = isMatchingPreset
              ? 'is-active px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-600 text-white shadow-2xs cursor-pointer transition'
              : 'px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 cursor-pointer transition';
            pBtn.textContent = preset.label;
            pBtn.addEventListener('click', () => {
              session.usingPersoPreset = false;
              session.excludedCriteriaIds = [];
              session.criteriaWeights = { ...preset.weights };
              scheduleAppStateSave();
              renderQuickObsView();
            });
            presetLeft.appendChild(pBtn);
          });

          const persoBtn = document.createElement('button');
          persoBtn.type = 'button';
          persoBtn.id = 'btnQoPersoPreset';
          persoBtn.setAttribute('aria-pressed', String(isPersoActive));
          const persoNumbers = savedPerso
            ? ` (${repScoredCriteria.map(c => savedPerso[c.id]).join(' / ')})`
            : '';
          persoBtn.textContent = `Variante personnelle${persoNumbers}`;
          persoBtn.title = savedPerso
            ? 'Appliquer votre variante personnelle sauvegardée ou ajuster vos pourcentages'
            : 'Entrer vos propres pourcentages pour cette compétence';
          persoBtn.className = isPersoActive
            ? 'is-active px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-600 text-white shadow-2xs cursor-pointer transition'
            : 'px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 cursor-pointer transition';
          persoBtn.addEventListener('click', () => {
            session.usingPersoPreset = true;
            if (savedPerso) {
              session.criteriaWeights = { ...savedPerso };
              const zeroIds = repScoredCriteria.filter(c => Number(savedPerso[c.id] || 0) === 0).map(c => c.id);
              session.excludedCriteriaIds = zeroIds.length < repScoredCriteria.length ? zeroIds : [];
            } else {
              session.criteriaWeights = { ...activeWeightsMap };
            }
            scheduleAppStateSave();
            renderQuickObsView();
            if (!savedPerso) {
              const firstInp = weightPresetBar.querySelector('input[data-qo-crit-weight]');
              if (firstInp) {
                firstInp.focus();
                firstInp.select();
              }
            }
          });
          presetLeft.appendChild(persoBtn);
          topRow.appendChild(presetLeft);

          const totalWeightVal = Math.round(repScoredCriteria.reduce((acc, c) => acc + Number(activeWeightsMap[c.id] || 0), 0));
          const isTotal100 = totalWeightVal === 100;
          const totalWrap = document.createElement('div');
          totalWrap.className = 'flex items-center gap-2';
          const totalBadge = document.createElement('span');
          totalBadge.id = 'qoWeightTotalBadge';
          totalBadge.className = isTotal100
            ? 'qo-weight-total is-ok is-valid px-2 py-0.5 rounded-md text-[11px] font-extrabold border'
            : 'qo-weight-total is-warn is-invalid px-2 py-0.5 rounded-md text-[11px] font-extrabold border';
          totalBadge.textContent = `Total : ${totalWeightVal} %`;
          totalWrap.appendChild(totalBadge);
          if (!isTotal100 && presets.length > 0) {
            const resetBtn = document.createElement('button');
            resetBtn.type = 'button';
            resetBtn.className = 'text-[11px] font-bold text-indigo-700 hover:underline cursor-pointer';
            resetBtn.textContent = 'Rétablir 100 % (MEQ)';
            resetBtn.addEventListener('click', () => {
              session.usingPersoPreset = false;
              session.excludedCriteriaIds = [];
              session.criteriaWeights = { ...presets[0].weights };
              scheduleAppStateSave();
              renderQuickObsView();
            });
            totalWrap.appendChild(resetBtn);
          }
          topRow.appendChild(totalWrap);
          weightPresetBar.appendChild(topRow);

          // Deuxième ligne : saisie personnelle des pourcentages + icône de sauvegarde
          const critRow = document.createElement('div');
          critRow.className = 'flex flex-wrap items-center gap-2 pt-1.5 border-t border-slate-200/80';
          const inputRefs = [];
          const readLiveWeights = () => {
            const nextMap = {};
            let sum = 0;
            inputRefs.forEach(({ crit, inp }) => {
              const rawNum = Number(String(inp.value || '').replace(',', '.'));
              const val = Number.isFinite(rawNum) && rawNum >= 0 && rawNum <= 100
                ? Math.round(rawNum)
                : Math.round(Number(activeWeightsMap[crit.id] || 0));
              nextMap[crit.id] = val;
              sum += val;
            });
            return { nextMap, sum: Math.round(sum) };
          };

          repScoredCriteria.forEach(crit => {
            const shortCritTitle = crit.title.replace(/^\d+\.\s*/, '').split('(')[0].trim();
            const itemWrap = document.createElement('label');
            itemWrap.className = 'qo-crit-weight-item inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-700';
            const spanLbl = document.createElement('span');
            spanLbl.className = 'truncate max-w-[165px]';
            spanLbl.textContent = shortCritTitle;
            spanLbl.title = crit.title;
            const inp = document.createElement('input');
            inp.type = 'number';
            inp.min = '0';
            inp.max = '100';
            inp.step = '1';
            inp.setAttribute('data-qo-crit-weight', crit.id);
            inp.value = String(Math.round(Number(activeWeightsMap[crit.id] ?? 0)));
            inp.className = 'w-12 px-1 py-0.5 text-center rounded border border-slate-300 text-[11px] font-extrabold text-slate-900 focus:outline-none focus:ring-1 focus:ring-indigo-500';
            inp.addEventListener('input', () => {
              const { sum } = readLiveWeights();
              const okNow = sum === 100;
              totalBadge.textContent = `Total : ${sum} %`;
              totalBadge.className = okNow
                ? 'qo-weight-total is-ok is-valid px-2 py-0.5 rounded-md text-[11px] font-extrabold border'
                : 'qo-weight-total is-warn is-invalid px-2 py-0.5 rounded-md text-[11px] font-extrabold border';
            });
            inp.addEventListener('change', () => {
              const num = Number(String(inp.value || '').replace(',', '.'));
              if (!Number.isFinite(num) || num < 0 || num > 100) {
                inp.value = String(Math.round(Number(activeWeightsMap[crit.id] ?? 0)));
                return;
              }
              const rounded = Math.round(num);
              session.usingPersoPreset = true;
              session.criteriaWeights = { ...activeWeightsMap, [crit.id]: rounded };
              const currentExcluded = getNormalizedSessionExcludedCriteria(session);
              if (rounded > 0) {
                session.excludedCriteriaIds = currentExcluded.filter(id => id !== crit.id);
              } else if (rounded === 0 && !currentExcluded.includes(crit.id)) {
                const candidate = [...currentExcluded, crit.id];
                if (getEffectiveExcludedCriteriaSet(repScoredCriteria, candidate).has(crit.id)) {
                  session.excludedCriteriaIds = candidate;
                }
              }
              scheduleAppStateSave();
              renderQuickObsView();
            });
            const pctSign = document.createElement('span');
            pctSign.className = 'text-[10px] font-bold text-slate-500';
            pctSign.textContent = '%';
            itemWrap.append(spanLbl, inp, pctSign);
            critRow.appendChild(itemWrap);
            inputRefs.push({ crit, inp });
          });

          const savePersoBtn = document.createElement('button');
          savePersoBtn.type = 'button';
          savePersoBtn.id = 'btnQoSavePersoPreset';
          savePersoBtn.title = 'Sauvegarder ces pourcentages dans « Variante personnelle »';
          savePersoBtn.setAttribute('aria-label', 'Sauvegarder ma variante personnelle');
          savePersoBtn.className = 'qo-save-perso-btn inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-300 bg-white hover:bg-indigo-50 text-slate-700 cursor-pointer transition';
          savePersoBtn.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>';
          savePersoBtn.addEventListener('click', () => {
            const { nextMap, sum } = readLiveWeights();
            if (sum !== 100) {
              showToast(`Le total actuel est de ${sum} %. Ajustez vos pourcentages pour atteindre 100 % avant de sauvegarder.`);
              return;
            }
            session.usingPersoPreset = true;
            session.criteriaWeights = { ...nextMap };
            if (typeof saveCustomWeightedPreset === 'function') {
              saveCustomWeightedPreset(sub.id, repCycle, nextMap, repScoredCriteria);
            }
            showToast('Variante personnelle sauvegardée !');
            scheduleAppStateSave();
            renderQuickObsView();
          });
          critRow.appendChild(savePersoBtn);

          weightPresetBar.appendChild(critRow);
        }
      }

      const subjectBadgeText = isPresco
        ? `${sub.partLabel || sub.shortName} • Étape ${appState.activeTerm}`
        : `${sub.fullName} • Étape ${appState.activeTerm}`;
      document.getElementById('qoSubjectBadge').textContent = subjectBadgeText;
      const isModSub = st ? isSubjectModifiedForStudent(st, sub) : false;
      const studentCycleText = isPresco
        ? 'Préscolaire'
        : `${GRADE_LEVEL_LABELS[draft.gradeLevel] || 'niveau à choisir'}${cycle ? ` (${CYCLE_LABELS[cycle]})` : ''}`;
      document.getElementById('sgCurrentStudentName').textContent = st
        ? `${st.name} — ${studentCycleText}${isModSub ? ` [Bulletin modifié · inscrit en ${GRADE_LEVEL_LABELS[st.gradeLevel] || '—'}]` : ''}`
        : 'Sélectionner un nom';
      document.getElementById('qoBottomStudentName').textContent = st ? st.name : 'Sélectionner un nom';
      const editingAsg = session.editingAssignmentId ? subData.assignments.find(a => a.id === session.editingAssignmentId) : null;
      const isEditingLive = Boolean(editingAsg);
      const topCommitLbl = document.getElementById('btnCommitTopLabel');
      if (topCommitLbl) topCommitLbl.textContent = isEditingLive ? 'Terminer' : 'Enregistrer au carnet';
      const liveSyncBadge = document.getElementById('qoLiveSyncBadge');
      if (liveSyncBadge) liveSyncBadge.classList.toggle('hidden', !isEditingLive);

      const titleInput = document.getElementById('qoSessionTitleInput');
      if (titleInput && document.activeElement !== titleInput) {
        titleInput.value = session.title || '';
      }

      const linkBox = document.getElementById('qoLinkedPartsBox');
      const linkList = document.getElementById('qoLinkedParts');
      const siblings = sub.group && !(editingAsg && editingAsg.linkId)
        ? getVisibleSubjectsForContext(SUBJECTS_CONFIG).filter(s => s.group === sub.group && s.id !== sub.id) : [];
      linkBox.classList.toggle('hidden', !siblings.length);
      linkList.innerHTML = '';
      session.linkTargets = (session.linkTargets || []).filter(id => siblings.some(s => s.id === id));
      siblings.forEach(s => {
        const label = document.createElement('label');
        label.className = 'inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer';
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = session.linkTargets.includes(s.id);
        cb.addEventListener('change', () => {
          session.linkTargets = cb.checked ? [...session.linkTargets, s.id] : session.linkTargets.filter(id => id !== s.id);
          const nextLinked = session.linkTargets.filter(id => siblings.some(item => item.id === id)).length;
          const optSummary = document.getElementById('qoOptionsActiveSummary');
          if (optSummary) {
            const baseMode = effectiveObsMode === 'weighted'
              ? 'Grille pondérée'
              : effectiveObsMode === 'custom'
                ? (activeCustomRubric ? activeCustomRubric.title : 'Grille personnelle')
                : 'Grille d’appréciation';
            optSummary.textContent = nextLinked > 0 ? `${baseMode} · +${nextLinked} comp.` : baseMode;
          }
          scheduleAppStateSave();
        });
        label.append(cb, document.createTextNode(getSubjectContextDisplay(s).partLabel));
        linkList.appendChild(label);
      });
      document.getElementById('qoLinkedHint').textContent = isPresco
        ? 'L’activité est liée dans les autres domaines sans copier le constat : chaque domaine reste « À observer » avec ses propres observables.'
        : sub.singleResult
          ? 'Résultat unique au bulletin : cette évaluation compte une seule fois (pondération fixée ici).'
          : 'La cote est copiée dans l’autre compétence (pondération indépendante).';

      const optionsModeLabel = effectiveObsMode === 'weighted'
        ? 'Grille pondérée'
        : effectiveObsMode === 'custom'
          ? (activeCustomRubric ? activeCustomRubric.title : 'Grille personnelle')
          : 'Grille d’appréciation';
      const linkedCount = (session.linkTargets || []).filter(id => siblings.some(s => s.id === id)).length;
      const optionsSummaryLabel = linkedCount > 0
        ? `${optionsModeLabel} · +${linkedCount} comp.`
        : optionsModeLabel;
      syncQuickObsRosterAndOptionsUi({ showOptions: true, optionsSummary: optionsSummaryLabel });

      let evaluatedCount = 0;
      let partialCount = 0;
      let feedbackCount = 0;
      targetedStudents.forEach(student => {
        const d = session.studentDrafts[student.id];
        const stuLvl = getObservationDraftGradeLevel(d, student, session);
        const studentCriteria = getObservationCriteria(sub, stuLvl, session);
        const r = computeObservableResult(d.checked, d.overrideCode, studentCriteria, d.notEvaluated, buildStudentObsOptions(session, sub, stuLvl, d));
        if (r.hasFinalGrade || r.isNotEvaluated) evaluatedCount++;
        else if (r.hasData) partialCount++;
        else if (r.hasEvidence || hasObservationFeedback(d)) feedbackCount++;
      });

      // 1. Roster Drawer Student Pills
      const stuGrid = document.getElementById('qoStudentGrid');
      stuGrid.innerHTML = '';
      targetedStudents.forEach(student => {
        const d = session.studentDrafts[student.id];
        const stuLvl = getObservationDraftGradeLevel(d, student, session);
        const studentCriteria = getObservationCriteria(sub, stuLvl, session);
        const stuRes = computeObservableResult(d.checked, d.overrideCode, studentCriteria, d.notEvaluated, buildStudentObsOptions(session, sub, stuLvl, d));
        const isSel = Boolean(st && student.id === st.id);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute('aria-pressed', String(isSel));
        btn.className = `qo-student-btn w-full flex items-center justify-between gap-1 truncate${isSel ? ' is-selected' : ''}`;
        const shortLvl = isMulti && student.gradeLevel ? ` <span class="opacity-70 text-[10px]">(${escapeHtml(formatShortLevelTag(student.gradeLevel))})</span>` : '';
        const stuScoredCount = Number.isFinite(stuRes.requiredCriteriaCount)
          ? stuRes.requiredCriteriaCount
          : getScoredObservableCriteria(studentCriteria).length;
        const pillData = stuRes.hasFinalGrade ? formatQuickObsResultPill(stuRes, isPresco, Boolean(d.overrideCode)) : null;
        btn.innerHTML = `
          <span class="qo-student-name truncate">${escapeHtml(student.name)}${shortLvl}</span>
          ${stuRes.isNotEvaluated
            ? `<span class="qo-student-status px-1.5 py-0.2 rounded text-[10px] bg-slate-200 text-slate-600 font-bold">${isPresco ? 'Non obs.' : 'N/A'}</span>`
            : stuRes.hasFinalGrade
            ? `<span class="qo-student-status px-1.5 py-0.2 rounded border text-[10px] font-extrabold ${pillData.cls}" title="${escapeHtml(pillData.full)}">${escapeHtml(pillData.text)}</span>`
            : stuRes.hasData
              ? `<span class="qo-student-status px-1.5 py-0.2 rounded text-[10px] bg-amber-100 text-amber-900 font-bold">${stuRes.total}/${stuScoredCount}</span>`
            : stuRes.hasEvidence || hasObservationFeedback(d)
              ? `<span class="qo-student-status px-1.5 py-0.2 rounded text-[10px] bg-indigo-100 text-indigo-800 font-bold">Obs.</span>`
              : `<span class="qo-student-status px-1.5 py-0.2 rounded text-[10px] bg-slate-200 text-slate-500 font-bold">-</span>`
          }
        `;
        btn.addEventListener('click', () => {
          appState.selectedStudentId = student.id;
          const keepGridOpen = typeof prefs !== 'undefined' && prefs && prefs.obsStudentListMode === 'grid';
          if (!keepGridOpen) quickObsUiState.rosterOpen = false;
          quickObsUiState.sidePanelManual = null;
          renderQuickObsView();
        });
        stuGrid.appendChild(btn);
      });

      // #18 : Vue « Tableau rapide » (élèves × critères) pour saisie rapide en classe
      const quickMatrixWrapEl = document.getElementById('qoQuickMatrixWrap');
      const quickMatrixMode = typeof prefs !== 'undefined' && prefs && prefs.obsStudentListMode === 'table';
      if (quickMatrixWrapEl) {
        quickMatrixWrapEl.replaceChildren();
        if (quickMatrixMode) {
          const globalExclMatrix = getEffectiveExcludedCriteriaSet(repScoredCriteria, session.excludedCriteriaIds);
          const matrixCriteria = repScoredCriteria.filter(c => !globalExclMatrix.has(c.id));
          const matrixLevels = isPresco && typeof PRESCHOOL_CONSTAT_SCALE !== 'undefined'
            ? PRESCHOOL_CONSTAT_SCALE.map(c => ({ key: c.key, short: c.rank === 4 ? 'TB' : c.rank === 3 ? 'Ad' : c.rank === 2 ? 'CD' : 'DI', label: c.label, tone: c.tone }))
            : activeCustomRubric
              ? activeCustomRubric.levels.map(l => ({ key: l.key, short: l.key, label: `${l.name} (${l.percent} %)` }))
              : ['A', 'B', 'C', 'D', 'E'].map(k => ({ key: k, short: k, label: `Niveau ${k}` }));
          const infoBar = document.createElement('div');
          infoBar.className = 'qo-matrix-intro';
          infoBar.innerHTML = isPresco
            ? '<strong>Tableau rapide (4 constats MEQ)</strong> · <span><b>TB</b> Très bien · <b>Ad</b> Adéquat · <b>CD</b> Certaines difficultés · <b>DI</b> Difficultés importantes</span>'
            : '<strong>Tableau rapide (élèves × critères)</strong> · <span>Cliquez une cote pour évaluer rapidement ; cliquez un nom pour ouvrir les descripteurs détaillés.</span>';
          quickMatrixWrapEl.appendChild(infoBar);

          if (!targetedStudents.length || !matrixCriteria.length) {
            const emptyP = document.createElement('p');
            emptyP.className = 'p-4 text-center text-xs text-slate-500';
            emptyP.textContent = !targetedStudents.length
              ? 'Aucun élève dans ce filtre de niveaux.'
              : 'Aucun critère disponible pour cette vue.';
            quickMatrixWrapEl.appendChild(emptyP);
          } else {
            const scrollDiv = document.createElement('div');
            scrollDiv.className = 'overflow-x-auto';
            const tbl = document.createElement('table');
            tbl.className = 'qo-quick-matrix-table w-full text-left border-collapse text-xs';
            const thead = document.createElement('thead');
            const htr = document.createElement('tr');
            const thStu = document.createElement('th');
            thStu.textContent = isPresco ? 'Enfant' : 'Élève';
            htr.appendChild(thStu);
            matrixCriteria.forEach(c => {
              const th = document.createElement('th');
              th.textContent = c.title.replace(/^\d+\.\s*/, '').split('(')[0].trim();
              th.title = c.title;
              htr.appendChild(th);
            });
            const thRes = document.createElement('th');
            thRes.className = 'text-center';
            thRes.textContent = isPresco ? 'Constat' : 'Résultat';
            htr.appendChild(thRes);
            thead.appendChild(htr);
            tbl.appendChild(thead);

            const mtbody = document.createElement('tbody');
            targetedStudents.forEach(student => {
              const d = session.studentDrafts[student.id];
              if (!d) return;
              const stuLvl = getObservationDraftGradeLevel(d, student, session);
              const stuCritList = getObservationCriteria(sub, stuLvl, session);
              const stuRes = computeObservableResult(d.checked, d.overrideCode, stuCritList, d.notEvaluated, buildStudentObsOptions(session, sub, stuLvl, d));
              const tr = document.createElement('tr');
              if (st && st.id === student.id) tr.classList.add('is-selected-row');

              const tdName = document.createElement('td');
              tdName.className = 'qo-qm-name';
              const nameBtn = document.createElement('button');
              nameBtn.type = 'button';
              nameBtn.className = 'qo-qm-student-btn';
              nameBtn.textContent = student.name;
              nameBtn.title = `Ouvrir la grille détaillée de ${student.name}`;
              nameBtn.addEventListener('click', () => {
                appState.selectedStudentId = student.id;
                if (typeof prefs !== 'undefined' && prefs) {
                  prefs.obsStudentListMode = 'single';
                  if (typeof savePrefs === 'function') savePrefs();
                }
                renderQuickObsView();
              });
              tdName.appendChild(nameBtn);
              if (isMulti && student.gradeLevel) {
                const lvlTag = document.createElement('span');
                lvlTag.className = 'qo-qm-lvl';
                lvlTag.textContent = formatShortLevelTag(student.gradeLevel);
                tdName.appendChild(lvlTag);
              }
              tr.appendChild(tdName);

              const stuExclIds = new Set(Array.isArray(d.excludedCriteriaIds) ? d.excludedCriteriaIds : []);
              matrixCriteria.forEach((mc, cIdx) => {
                const td = document.createElement('td');
                td.className = 'qo-qm-cell';
                // Associer le critère correspondant de l'élève (par id ou par index si cycles différents en multi-niveau)
                const matchedCrit = stuCritList.find(sc => sc.id === mc.id) || getScoredObservableCriteria(stuCritList)[cIdx] || null;
                if (!matchedCrit || stuExclIds.has(matchedCrit.id)) {
                  td.innerHTML = '<span class="text-[10px] text-slate-400">Non obs.</span>';
                  tr.appendChild(td);
                  return;
                }
                const btnGroup = document.createElement('div');
                btnGroup.className = 'qo-qm-btns';
                matrixLevels.forEach(lvlOpt => {
                  const key = `${matchedCrit.id}_${lvlOpt.key}_0`;
                  const isActive = (d.checked || []).some(k => k.startsWith(`${matchedCrit.id}_${lvlOpt.key}_`));
                  const b = document.createElement('button');
                  b.type = 'button';
                  b.dataset.qmStudent = student.id;
                  b.dataset.qmCrit = matchedCrit.id;
                  b.dataset.qmLevel = lvlOpt.key;
                  b.setAttribute('aria-pressed', String(isActive));
                  b.className = `qo-qm-btn${isActive ? ` is-active stmt-checked-${lvlOpt.key}` : ''}`;
                  b.textContent = lvlOpt.short;
                  b.title = `${student.name} · ${matchedCrit.title} → ${lvlOpt.label}`;
                  b.addEventListener('click', () => {
                    d.notEvaluated = false;
                    d.checked = toggleSingleChoiceInRow(d.checked || [], matchedCrit.id, key);
                    d.overrideCode = null;
                    appState.selectedStudentId = student.id;
                    scheduleAppStateSave();
                    renderQuickObsView();
                  });
                  btnGroup.appendChild(b);
                });
                td.appendChild(btnGroup);
                tr.appendChild(td);
              });

              const tdRes = document.createElement('td');
              tdRes.className = 'qo-qm-res text-center';
              if (stuRes.isNotEvaluated) {
                tdRes.innerHTML = `<span class="px-1.5 py-0.5 rounded text-[10px] bg-slate-200 text-slate-600 font-bold">${isPresco ? 'Non obs.' : 'N/A'}</span>`;
              } else if (stuRes.hasFinalGrade) {
                const p = formatQuickObsResultPill(stuRes, isPresco, Boolean(d.overrideCode));
                tdRes.innerHTML = `<span class="px-1.5 py-0.5 rounded border text-[10px] font-extrabold ${p.cls}" title="${escapeHtml(p.full)}">${escapeHtml(p.text)}</span>`;
              } else if (stuRes.hasData) {
                const p = formatQuickObsResultPill(stuRes, isPresco, false);
                tdRes.innerHTML = `<span class="px-1.5 py-0.5 rounded border text-[10px] font-bold ${p.cls}">${stuRes.total}/${matrixCriteria.length}</span>`;
              } else {
                tdRes.innerHTML = `<span class="text-[11px] text-slate-400">${isPresco ? 'À observer' : 'À évaluer'}</span>`;
              }
              tr.appendChild(tdRes);
              mtbody.appendChild(tr);
            });
            tbl.appendChild(mtbody);
            scrollDiv.appendChild(tbl);
            quickMatrixWrapEl.appendChild(scrollDiv);
          }
        }
      }

      const liveBadgeEmpty = document.getElementById('qoSideLiveBadge');
      const resetOverrideBtnEmpty = document.getElementById('btnQoResetOverride');
      const clearStudentBtn = document.getElementById('btnClearCurrentStudentObs');
      if (liveBadgeEmpty) {
        liveBadgeEmpty.classList.add('hidden');
        liveBadgeEmpty.textContent = '';
      }
      if (resetOverrideBtnEmpty) resetOverrideBtnEmpty.classList.add('hidden');

      if (!st) {
        syncQuickObsStudentNavBar({
          student: null,
          students: targetedStudents,
          evaluatedCount,
          partialCount,
          statusHtml: '',
          metaText: '',
          isEditingLive,
          isPresco
        });
        if (clearStudentBtn) clearStudentBtn.classList.add('hidden');
        document.getElementById('sgMajorityExplanation').textContent = targetedStudents.length
          ? 'Choisissez un élève dans la barre ci-dessus pour commencer.'
          : 'Aucun élève ne correspond aux niveaux sélectionnés.';
        document.getElementById('sgMatrixBody').innerHTML =
          `<tr><td colspan="${(activeCustomRubric ? activeCustomRubric.levels.length : (isPresco ? 4 : 5)) + 1}" class="p-6 text-center text-sm font-semibold text-slate-600 bg-slate-50">${targetedStudents.length ? 'Choisissez un élève pour afficher sa grille d’évaluation.' : 'Aucun élève dans ce filtre de niveaux.'}</td></tr>`;
        const selCountElEmpty = document.getElementById('qoSelectedTagsCount');
        if (selCountElEmpty) selCountElEmpty.textContent = '0 sélectionné(s)';
        const catTabsEmpty = document.getElementById('qoCategoryTabs');
        if (catTabsEmpty) catTabsEmpty.innerHTML = '';
        document.getElementById('qoQuickTags').innerHTML =
          '<div class="text-xs text-slate-500">Aucun élève sélectionné.</div>';
        document.getElementById('qoActiveStudentTagsStrip').innerHTML = '';
        document.getElementById('qoPreviousWritten').classList.add('hidden');
        ['qoCommentInput', 'qoStrengthsInput', 'qoChallengesInput'].forEach(id => {
          const input = document.getElementById(id);
          input.value = '';
          input.disabled = true;
        });
        syncQuickObsSidePanelUi({ hasContent: false, summaryText: '', forceOpen: false, isIlss: false });
        return;
      }

      if (clearStudentBtn) {
        clearStudentBtn.classList.remove('hidden');
        clearStudentBtn.textContent = draft && draft.notEvaluated
          ? (isPresco ? 'Retirer « Non observé »' : 'Retirer « Non évalué »')
          : (isPresco ? 'Marquer absent ou non observé' : 'Marquer absent ou non évalué');
      }

      // 2. Compute the current student's live mark from the selected rubric statements (with per-student exclusions)
      const studentObsOptions = buildStudentObsOptions(session, sub, draft.gradeLevel, draft);
      const res = computeObservableResult(draft.checked, draft.overrideCode, criteria, draft.notEvaluated, studentObsOptions);
      const allScoredCriteria = getScoredObservableCriteria(criteria);
      const globalExcludedSet = getEffectiveExcludedCriteriaSet(allScoredCriteria, session.excludedCriteriaIds);
      const studentOnlyExcludedRaw = Array.isArray(draft.excludedCriteriaIds)
        ? draft.excludedCriteriaIds.filter(id => !globalExcludedSet.has(id))
        : [];
      const studentExcludedSet = getEffectiveExcludedCriteriaSet(allScoredCriteria, [...globalExcludedSet, ...studentOnlyExcludedRaw]);
      const studentOnlyExcludedSet = new Set([...studentExcludedSet].filter(id => !globalExcludedSet.has(id)));
      const activeScoredCriteria = allScoredCriteria.filter(c => !studentExcludedSet.has(c.id));
      const scoredCriteriaCount = Number.isFinite(res.requiredCriteriaCount)
        ? res.requiredCriteriaCount
        : activeScoredCriteria.length;
      const studentWeightsMap = (() => {
        if (effectiveObsMode === 'custom' && activeCustomRubric) {
          const base = Object.fromEntries(activeCustomRubric.criteria.map(criterion => [criterion.id, criterion.weight]));
          if (!studentExcludedSet.size) return base;
          const scaled = scaleLocalCriteriaWeights(activeScoredCriteria, base);
          return Object.fromEntries(activeCustomRubric.criteria.map(criterion => [
            criterion.id,
            studentExcludedSet.has(criterion.id) ? 0 : (scaled[criterion.id] ?? 0)
          ]));
        }
        if (effectiveObsMode === 'weighted') {
          const raw = getEffectiveCriteriaWeights(sub.id, cycle || 2, allScoredCriteria, session.criteriaWeights);
          if (!studentExcludedSet.size) return raw;
          const activeSum = activeScoredCriteria.reduce((sum, crit) => sum + Number(raw[crit.id] || 0), 0);
          const allActivePositive = activeScoredCriteria.every(crit => Number(raw[crit.id] || 0) > 0);
          if (Math.abs(activeSum - 100) < 0.05 && allActivePositive) {
            return Object.fromEntries(allScoredCriteria.map(crit => [
              crit.id,
              studentExcludedSet.has(crit.id) ? 0 : Number(raw[crit.id] || 0)
            ]));
          }
          const scaled = scaleLocalCriteriaWeights(activeScoredCriteria, raw);
          return Object.fromEntries(allScoredCriteria.map(crit => [
            crit.id,
            studentExcludedSet.has(crit.id) ? 0 : (scaled[crit.id] ?? 0)
          ]));
        }
        return {};
      })();
      const expEl = document.getElementById('sgMajorityExplanation');

      const resPill = res.hasData ? formatQuickObsResultPill(res, isPresco, Boolean(draft.overrideCode)) : null;
      const navStatusHtml = res.isNotEvaluated
        ? `<span class="px-2 py-0.5 rounded-md border text-[11px] font-extrabold bg-slate-100 text-slate-600 border-slate-200">${isPresco ? 'Non observé' : 'Non évalué'}</span>`
        : res.hasFinalGrade
          ? `<span class="px-2 py-0.5 rounded-md border text-[11px] font-extrabold ${resPill.cls}" title="${escapeHtml(resPill.full)}">${escapeHtml(resPill.text)}</span>`
          : res.hasData
            ? `<span class="px-2 py-0.5 rounded-md border text-[11px] font-extrabold ${resPill.cls}">${res.total}/${scoredCriteriaCount} · ${escapeHtml(resPill.text)}</span>`
            : '';
      const navMetaText = isPresco
        ? 'Préscolaire'
        : [
            GRADE_LEVEL_LABELS[draft.gradeLevel] || '',
            cycle ? CYCLE_LABELS[cycle] : '',
            isModSub ? 'Bulletin modifié' : ''
          ].filter(Boolean).join(' · ');
      syncQuickObsStudentNavBar({
        student: st,
        students: targetedStudents,
        evaluatedCount,
        partialCount,
        statusHtml: navStatusHtml,
        metaText: navMetaText,
        isEditingLive,
        isPresco
      });

      if (liveBadgeEmpty) {
        if (res.isNotEvaluated) {
          liveBadgeEmpty.className = 'shrink-0 px-2 py-0.5 rounded-md border text-[11px] font-extrabold whitespace-nowrap bg-slate-100 text-slate-600 border-slate-200';
          liveBadgeEmpty.textContent = isPresco ? 'Non observé' : 'N/A';
        } else if (res.hasFinalGrade) {
          liveBadgeEmpty.className = `shrink-0 px-2 py-0.5 rounded-md border text-[11px] font-extrabold whitespace-nowrap ${resPill.cls}`;
          liveBadgeEmpty.textContent = resPill.text;
        } else if (res.hasData) {
          liveBadgeEmpty.className = `shrink-0 px-2 py-0.5 rounded-md border text-[11px] font-extrabold whitespace-nowrap ${resPill.cls}`;
          liveBadgeEmpty.textContent = `${res.total}/${scoredCriteriaCount} · ${resPill.text}`;
        } else {
          liveBadgeEmpty.classList.add('hidden');
          liveBadgeEmpty.textContent = '';
        }
      }
      if (resetOverrideBtnEmpty) {
        resetOverrideBtnEmpty.classList.toggle('hidden', !res.isOverride);
        resetOverrideBtnEmpty.onclick = () => {
          draft.overrideCode = null;
          scheduleAppStateSave();
          renderQuickObsView();
        };
      }

      // #6c : Bannière de bascule vers la grille du cycle modifié si l'élève MOD. a changé de cycle depuis la création de la trace
      const modSwitchEl = document.getElementById('qoModCycleSwitchBanner');
      const currentEffectiveLevel = getEffectiveGradeLevel(st, sub);
      const currentEffectiveCycle = getStudentCycle(currentEffectiveLevel);
      const hasModCycleMismatch = Boolean(
        !isPresco &&
        isModSub &&
        currentEffectiveLevel &&
        draft.gradeLevel &&
        currentEffectiveLevel !== draft.gradeLevel
      );
      if (modSwitchEl) {
        modSwitchEl.classList.toggle('hidden', !hasModCycleMismatch);
        modSwitchEl.replaceChildren();
        if (hasModCycleMismatch) {
          const msg = document.createElement('span');
          msg.textContent = `Bulletin modifié actif (${GRADE_LEVEL_LABELS[currentEffectiveLevel]}${currentEffectiveCycle ? ` — ${CYCLE_LABELS[currentEffectiveCycle]}` : ''}). Cette trace utilise encore la grille de ${GRADE_LEVEL_LABELS[draft.gradeLevel] || draft.gradeLevel}.`;
          const switchBtn = document.createElement('button');
          switchBtn.type = 'button';
          switchBtn.className = 'qo-mod-switch-btn';
          switchBtn.textContent = `Utiliser la grille du cycle modifié (${GRADE_LEVEL_LABELS[currentEffectiveLevel]})`;
          switchBtn.addEventListener('click', () => {
            const oldCycle = getStudentCycle(draft.gradeLevel);
            draft.gradeLevel = currentEffectiveLevel;
            if (oldCycle !== currentEffectiveCycle) {
              draft.checked = [];
              draft.overrideCode = null;
              draft.excludedCriteriaIds = [];
            }
            scheduleAppStateSave();
            renderQuickObsView();
            if (typeof showToast === 'function') {
              showToast(`Grille basculée vers ${GRADE_LEVEL_LABELS[currentEffectiveLevel]} pour ${st.name}.`);
            }
          });
          modSwitchEl.append(msg, switchBtn);
        }
      }

      if (res.isNotEvaluated) {
        expEl.textContent = isPresco
          ? 'Non observé pour cette activité. Vous pouvez cocher un constat dès que vous observez l’enfant.'
          : 'N/A — élève non évalué pour cette trace. Vous pouvez encore sélectionner des critères.';
      } else if (res.hasData) {
        if (isPresco) {
          expEl.innerHTML = `
            <strong>${res.total} / ${scoredCriteriaCount} composante${res.total > 1 ? 's' : ''} observée${res.total > 1 ? 's' : ''}</strong>
            → ${res.hasFinalGrade ? 'Constat suggéré :' : 'Tendance provisoire :'}
            <span class="px-2 py-0.5 rounded border ${resPill.cls} font-extrabold">${escapeHtml(resPill.full)}</span>
          `;
        } else {
          const weightedSummaryHtml = (['weighted', 'custom'].includes(effectiveObsMode) && res.isWeighted && res.rawWeightedPct !== null)
            ? `<span class="mr-1.5 text-indigo-300">Score analytique${res.isComplete ? '' : ' provisoire'} : <strong>${formatScoreNumber(res.earnedPointsTotal)} / ${formatScoreNumber(res.evaluatedWeightSum)} pts</strong> ·</span>`
            : '';
          expEl.innerHTML = `
            ${weightedSummaryHtml}<strong>${res.total} / ${scoredCriteriaCount} critère(s) coté(s)</strong>
            → ${res.hasFinalGrade ? 'Cote finale :' : 'Cote provisoire :'}
            <span class="px-2 py-0.5 rounded border ${getBadgeColorClasses(res.code)} font-extrabold">${res.code} (${res.pct}%)${draft.overrideCode ? '*' : ''}</span>
            ${draft.overrideCode ? '<span class="adj-star">* note ajustée manuellement</span>' : ''}
          `;
        }
      } else {
        expEl.textContent = res.hasEvidence
          ? 'Observation consignée pour rétroaction; elle ne contribue pas à la cote.'
          : cycle && !criteria.length
            ? CYCLE_RUBRIC_UNAVAILABLE_MESSAGES[sub.id] || 'Aucun critère n’est disponible pour ce niveau.'
            : cycle
              ? ''
              : 'Choisissez le niveau de cet élève dans sa fiche avant de remplir sa grille.';
      }

      // 3A. Render cycle-adapted rubric table (Modes 1 & 2, ou 4 constats au préscolaire)
      const activeLevels = renderObservationMatrixHeader(effectiveObsMode, activeCustomRubric, sub);
      const tbody = document.getElementById('sgMatrixBody');
      tbody.innerHTML = '';
      if (!criteria.length) {
        const tr = document.createElement('tr');
        const td = document.createElement('td');
        td.colSpan = isPresco ? 5 : 6;
        td.className = 'qo-unavailable-cell p-6 text-center text-sm text-amber-900 bg-amber-50';
        td.textContent = cycle
          ? CYCLE_RUBRIC_UNAVAILABLE_MESSAGES[sub.id] || 'Aucun critère n’est disponible pour ce niveau.'
          : 'Choisissez le niveau de cet élève dans la liste d’élèves pour afficher ses repères de cycle.';
        tr.appendChild(td);
        tbody.appendChild(tr);
      }

      const activeStudentFirstName = (st.firstName || String(st.name || '').split(/\s+/)[0] || 'cet élève').trim();
      const globalActiveCount = allScoredCriteria.filter(c => !globalExcludedSet.has(c.id)).length;
      criteria.forEach(crit => {
        const isGlobalExcluded = !crit.formativeOnly && allScoredCriteria.length > 1 && globalExcludedSet.has(crit.id);
        const isStudentOnlyExcluded = !crit.formativeOnly && !isGlobalExcluded && allScoredCriteria.length > 1 && studentOnlyExcludedSet.has(crit.id);
        const isExcluded = isGlobalExcluded || isStudentOnlyExcluded;
        const isLastGlobalActive = !crit.formativeOnly && !isGlobalExcluded && globalActiveCount <= 1;
        const isLastStudentActive = !crit.formativeOnly && !isExcluded && activeScoredCriteria.length <= 1;
        const tr = document.createElement('tr');
        tr.className = crit.formativeOnly
          ? 'qo-formative-row border-b border-amber-200 bg-amber-50/40 align-top'
          : isGlobalExcluded
            ? 'qo-excluded-row border-b border-slate-200 align-top'
            : isStudentOnlyExcluded
              ? 'qo-excluded-row qo-student-excluded-row border-b border-slate-200 align-top'
              : 'border-b border-slate-200 align-top';

        const tdTitle = document.createElement('td');
        tdTitle.className = crit.formativeOnly
          ? 'qo-formative-title p-2 font-bold text-amber-950 bg-amber-50/90 border border-amber-200 break-words'
          : 'qo-crit-title p-2 font-bold text-slate-900 bg-slate-50 border border-slate-200 break-words';
        const titleText = document.createElement('div');
        const isLocalFormative = LOCAL_FORMATIVE_CRITERIA.has(crit.id);
        const cleanCriterionTitle = crit.title.replace(/^\d+\.\s*/, '');
        titleText.textContent = isLocalFormative ? cleanCriterionTitle.replace(/\s*\(\*\)/, '') : cleanCriterionTitle;
        tdTitle.appendChild(titleText);

        const badgeWrap = document.createElement('div');
        badgeWrap.className = 'mt-1 flex flex-wrap items-center gap-1.5';
        if (crit.formativeOnly) {
          const roleBadge = document.createElement('span');
          roleBadge.className = 'qo-badge-formative inline-block max-w-full px-1.5 py-0.5 rounded text-[9px] leading-tight font-bold bg-amber-100 text-amber-900 border border-amber-300';
          roleBadge.textContent = isLocalFormative ? 'Repère local • Non coté' : 'Formatif • Non coté';
          badgeWrap.appendChild(roleBadge);
        } else if (allScoredCriteria.length > 1) {
          const switchBtn = document.createElement('button');
          switchBtn.type = 'button';
          switchBtn.setAttribute('role', 'switch');
          switchBtn.setAttribute('aria-checked', String(!isGlobalExcluded));
          switchBtn.dataset.critToggle = crit.id;
          switchBtn.className = `qo-crit-switch no-print${isGlobalExcluded ? ' is-excluded' : ''}${isLastGlobalActive ? ' is-last-active' : ''}`;
          switchBtn.setAttribute('aria-label', `${titleText.textContent} (groupe) : ${isGlobalExcluded ? 'non évalué' : 'évalué'}`);
          switchBtn.title = isGlobalExcluded
            ? 'Inclure ce critère pour tout le groupe'
            : isLastGlobalActive
              ? 'Au moins un critère doit rester évalué pour le groupe'
              : 'Réglage pour tout le groupe : désactiver ce critère pour toute la classe';
          switchBtn.innerHTML = `<span class="qo-crit-switch-track" aria-hidden="true"><span class="qo-crit-switch-thumb"></span></span><span class="qo-crit-switch-label">${isGlobalExcluded ? 'non évalué' : 'évalué'}</span><span class="qo-crit-scope-tag" aria-hidden="true">groupe</span>`;
          switchBtn.addEventListener('click', () => {
            const hadFocus = document.activeElement === switchBtn;
            if (!isGlobalExcluded && globalActiveCount <= 1) {
              if (typeof showToast === 'function') showToast('Au moins un critère doit rester évalué.');
              return;
            }
            const nextExcluded = getNormalizedSessionExcludedCriteria(session).filter(id => id !== crit.id);
            if (!isGlobalExcluded) nextExcluded.push(crit.id);
            session.excludedCriteriaIds = nextExcluded;
            if (effectiveObsMode === 'weighted') {
              rebalanceSessionWeightsForExclusions(session, sub, cycle || repCycle || 2, allScoredCriteria);
            }
            scheduleAppStateSave();
            renderQuickObsView();
            if (hadFocus && typeof tbody.querySelector === 'function') {
              const nextBtn = tbody.querySelector(`[data-crit-toggle="${crit.id}"]`);
              if (nextBtn && typeof nextBtn.focus === 'function') nextBtn.focus({ preventScroll: true });
            }
          });
          badgeWrap.appendChild(switchBtn);

          // Bascule individuelle par élève (sans affecter le reste de la classe)
          if (!isGlobalExcluded) {
            const stuSkipBtn = document.createElement('button');
            stuSkipBtn.type = 'button';
            stuSkipBtn.dataset.studentCritToggle = crit.id;
            stuSkipBtn.setAttribute('aria-pressed', String(isStudentOnlyExcluded));
            stuSkipBtn.className = `qo-student-crit-btn no-print${isStudentOnlyExcluded ? ' is-active' : ''}`;
            stuSkipBtn.title = isStudentOnlyExcluded
              ? `Réactiver ce critère uniquement pour ${st.name}`
              : isLastStudentActive
                ? `Au moins un critère doit rester actif pour ${st.name}`
                : `${isPresco ? 'Non observé' : 'Non évalué'} uniquement pour ${st.name} (le reste du groupe conserve ce critère)`;
            stuSkipBtn.textContent = isStudentOnlyExcluded
              ? `${isPresco ? 'Non observé' : 'Non évalué'} (${activeStudentFirstName})`
              : `${isPresco ? 'Non obs.' : 'Exclure'} · ${activeStudentFirstName}`;
            stuSkipBtn.addEventListener('click', () => {
              if (!isStudentOnlyExcluded && isLastStudentActive) {
                if (typeof showToast === 'function') showToast(`Au moins un critère doit rester actif pour ${st.name}.`);
                return;
              }
              const currentStuExcluded = Array.isArray(draft.excludedCriteriaIds) ? draft.excludedCriteriaIds.slice() : [];
              if (isStudentOnlyExcluded) {
                draft.excludedCriteriaIds = currentStuExcluded.filter(id => id !== crit.id);
              } else {
                draft.excludedCriteriaIds = [...new Set([...currentStuExcluded, crit.id])];
              }
              scheduleAppStateSave();
              renderQuickObsView();
            });
            badgeWrap.appendChild(stuSkipBtn);
          }
        } else {
          const roleBadge = document.createElement('span');
          roleBadge.className = 'qo-badge-scored inline-block max-w-full px-1.5 py-0.5 rounded text-[9px] leading-tight font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200';
          roleBadge.textContent = isPresco ? 'Composante observée' : 'Critère coté';
          badgeWrap.appendChild(roleBadge);
        }

        const critWeight = (!crit.formativeOnly && !isExcluded && ['weighted', 'custom'].includes(effectiveObsMode))
          ? Number(studentWeightsMap[crit.id] ?? 0)
          : null;
        if (!isExcluded && critWeight !== null && critWeight > 0) {
          const wBadge = document.createElement('span');
          wBadge.className = 'qo-weight-badge inline-block px-1.5 py-0.5 rounded text-[9px] leading-tight font-extrabold';
          const earnedPts = (res.earnedPointsMap && res.earnedPointsMap[crit.id] !== undefined)
            ? `${res.earnedPointsMap[crit.id]} / ${critWeight} pts`
            : `Pond. ${critWeight} %`;
          wBadge.textContent = earnedPts;
          badgeWrap.appendChild(wBadge);
        }
        tdTitle.appendChild(badgeWrap);
        tr.appendChild(tdTitle);

        activeLevels.forEach(level => {
          const fam = level.key;
          const td = document.createElement('td');
          td.className = 'p-1.5 border border-slate-200 space-y-1';
          const statements = crit.cells[fam] || [];
          const levelPercentages = effectiveObsMode === 'custom' && activeCustomRubric
            ? Object.fromEntries(activeCustomRubric.levels.map(item => [item.key, item.percent]))
            : WEIGHTED_RUBRIC_FAMILY_PERCENTAGES;
          const cellPts = (!isExcluded && critWeight !== null && critWeight > 0)
            ? Math.round(critWeight * levelPercentages[fam] / 100)
            : null;
          statements.forEach((stmtText, idx) => {
            const key = `${crit.id}_${fam}_${idx}`;
            const isChecked = !isExcluded && draft.checked.includes(key);
            const itemBtn = document.createElement('button');
            itemBtn.type = 'button';
            itemBtn.dataset.rubricKey = key;
            itemBtn.disabled = isExcluded;
            if (isExcluded) itemBtn.tabIndex = -1;
            itemBtn.setAttribute('aria-pressed', String(isChecked));
            itemBtn.className = `rubric-stmt-btn${cellPts !== null ? ' is-weighted' : ''} p-1.5 rounded-lg border text-[11px] leading-snug transition cursor-pointer ${
              isChecked
                ? `stmt-checked-${fam}`
                : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
            }`;
            if (cellPts !== null) {
              itemBtn.innerHTML = `
                <span class="flex items-center justify-between gap-1.5 w-full">
                  <span aria-hidden="true" class="rubric-stmt-check w-3.5 h-3.5 rounded-full flex-shrink-0 flex items-center justify-center border ${
                    isChecked ? 'bg-slate-900 text-white border-slate-900' : 'border-slate-300 bg-white'
                  } text-[9px] font-bold">${isChecked ? '✓' : ''}</span>
                  <span class="text-[9.5px] font-extrabold ${isChecked ? 'opacity-95' : 'text-slate-500'} shrink-0 tabular-nums leading-none">${cellPts} pts</span>
                </span>
                <span class="rubric-stmt-text w-full">${escapeHtml(stmtText)}</span>
              `;
            } else {
              itemBtn.innerHTML = `
                <span aria-hidden="true" class="rubric-stmt-check mt-0.5 w-3.5 h-3.5 rounded-full flex-shrink-0 flex items-center justify-center border ${
                  isChecked ? 'bg-slate-900 text-white border-slate-900' : 'border-slate-300 bg-white'
                } text-[9px] font-bold">${isChecked ? '✓' : ''}</span>
                <span class="rubric-stmt-text flex-1">${escapeHtml(stmtText)}</span>
              `;
            }
            itemBtn.addEventListener('click', () => {
              if (isExcluded) return;
              const hadFocus = document.activeElement === itemBtn;
              draft.notEvaluated = false;
              draft.checked = toggleSingleChoiceInRow(draft.checked, crit.id, key);
              draft.overrideCode = null;
              scheduleAppStateSave();
              renderQuickObsView();
              if (hadFocus) restoreRubricFocus(tbody, key);
            });
            td.appendChild(itemBtn);
          });
          tr.appendChild(td);
        });

        tbody.appendChild(tr);
      });

      const categories = getObservationAreasForSubject(sub);
      const domainCategory = categories.find(c => c.id === sub.id);
      if ((domainCategory && appState.tagCategorySubjectId !== sub.id) || !categories.some(c => c.id === appState.activeTagCategoryId)) {
        appState.activeTagCategoryId = (domainCategory || categories[0]).id;
      }
      appState.tagCategorySubjectId = sub.id;
      const activeCat = categories.find(c => c.id === appState.activeTagCategoryId) || categories[0];

      const catTabsEl = document.getElementById('qoCategoryTabs');
      if (catTabsEl) {
        catTabsEl.innerHTML = '';
        categories.forEach(cat => {
          const countInCat = cat.items.flat().filter(t => draft.tags.includes(t)).length;
          const isAct = cat.id === activeCat.id;
          const cBtn = document.createElement('button');
          cBtn.type = 'button';
          cBtn.title = cat.label;
          cBtn.className = `qo-category${isAct ? ' is-active' : ''}`;
          cBtn.setAttribute('aria-pressed', String(isAct));
          cBtn.innerHTML = `
            <span>${escapeHtml(cat.label)}</span>
            ${countInCat > 0 ? `<span class="qo-category-count">${countInCat}</span>` : ''}
          `;
          cBtn.addEventListener('click', () => {
            appState.activeTagCategoryId = cat.id;
            renderQuickObsView();
          });
          catTabsEl.appendChild(cBtn);
        });
      }

      const selCountEl = document.getElementById('qoSelectedTagsCount');
      const groups = groupObservationTags(draft.tags);
      if (selCountEl) selCountEl.textContent = `${groups.strengths.length} force(s) · ${groups.challenges.length} défi(s)`;

      const tagsContainer = document.getElementById('qoQuickTags');
      tagsContainer.innerHTML = '';
      ['Forces', 'Défis'].forEach((heading, side) => {
        const fieldset = document.createElement('fieldset');
        fieldset.className = 'qo-choice-column';
        const legend = document.createElement('legend');
        legend.textContent = heading;
        fieldset.appendChild(legend);
        activeCat.items.forEach(pair => {
          const tag = pair[side];
          const isChecked = draft.tags.includes(tag);
          const label = document.createElement('label');
          label.className = `qo-choice${isChecked ? ' is-selected' : ''}`;
          const checkbox = document.createElement('input');
          checkbox.type = 'checkbox';
          checkbox.checked = isChecked;
          checkbox.addEventListener('change', () => {
            if (checkbox.checked) {
              draft.tags = draft.tags.filter(value => value !== pair[1 - side]);
              draft.tags.push(tag);
            }
            else draft.tags = draft.tags.filter(value => value !== tag);
            draft.notEvaluated = false;
            scheduleAppStateSave();
            renderQuickObsView();
            const replacement = [...document.querySelectorAll('#qoQuickTags input')].find(input => input.dataset.tag === tag);
            if (replacement) replacement.focus({ preventScroll: true });
          });
          checkbox.dataset.tag = tag;
          label.append(checkbox, document.createTextNode(tag));
          fieldset.appendChild(label);
        });
        tagsContainer.appendChild(fieldset);
      });

      const activeStrip = document.getElementById('qoActiveStudentTagsStrip');
      activeStrip.innerHTML = '';
      [['Forces', groups.strengths], ['Défis', groups.challenges], ['Observations précédentes', groups.previous]].forEach(([heading, tags]) => {
        if (!tags.length) return;
        const section = document.createElement('div');
        const title = document.createElement('strong');
        title.textContent = `${heading} : `;
        section.appendChild(title);
        tags.forEach(tag => {
          const chip = document.createElement('span');
          chip.className = 'qo-selected-chip';
          chip.textContent = tag;
          const remove = document.createElement('button');
          remove.type = 'button';
          remove.textContent = '×';
          remove.setAttribute('aria-label', `Retirer : ${tag}`);
          remove.addEventListener('click', () => {
            draft.tags = draft.tags.filter(value => value !== tag);
            scheduleAppStateSave();
            renderQuickObsView();
          });
          chip.appendChild(remove);
          section.appendChild(chip);
        });
        activeStrip.appendChild(section);
      });

      const previousWritten = document.getElementById('qoPreviousWritten');
      previousWritten.classList.toggle('hidden', !(draft.strengths || draft.challenges) &&
        !previousWritten.contains(document.activeElement));
      [['qoCommentInput', 'comment'], ['qoStrengthsInput', 'strengths'], ['qoChallengesInput', 'challenges']].forEach(([id, field]) => {
        const input = document.getElementById(id);
        input.disabled = false;
        if (document.activeElement !== input) input.value = draft[field] || '';
      });

      const hasNoteText = Boolean(
        (typeof draft.comment === 'string' && draft.comment.trim()) ||
        (typeof draft.strengths === 'string' && draft.strengths.trim()) ||
        (typeof draft.challenges === 'string' && draft.challenges.trim())
      );
      const summaryParts = [];
      if (groups.strengths.length) summaryParts.push(`${groups.strengths.length} force${groups.strengths.length > 1 ? 's' : ''}`);
      if (groups.challenges.length) summaryParts.push(`${groups.challenges.length} défi${groups.challenges.length > 1 ? 's' : ''}`);
      if (groups.previous.length) summaryParts.push(`${groups.previous.length} obs.`);
      if (hasNoteText) summaryParts.push('Note');
      syncQuickObsSidePanelUi({
        hasContent: hasObservationFeedback(draft),
        summaryText: summaryParts.join(' · '),
        forceOpen: false,
        isIlss: false
      });

    }

    function hasObservationFeedback(draft) {
      const hasText = value => typeof value === 'string' && value.trim();
      return Boolean(hasText(draft.comment) || hasText(draft.strengths) ||
        hasText(draft.challenges) || (Array.isArray(draft.tags) && draft.tags.length));
    }

    function buildAutoObservationTitle() {
      try {
        const formatted = new Date().toLocaleDateString('fr-CA', { day: 'numeric', month: 'short' });
        return formatted ? `Évaluation du ${formatted}` : 'Évaluation observable';
      } catch (_) {
        return `Évaluation du ${new Date().toISOString().slice(0, 10)}`;
      }
    }

    function sessionHasAnyObservationData(session, sub) {
      if (!session || !sub) return false;
      const targetedStudents = (appState.students || []).filter(st => isAssignmentForStudent(session, st));
      return targetedStudents.some(st => {
        const d = session.studentDrafts && session.studentDrafts[st.id];
        if (!d) return false;
        const stuLvl = getObservationDraftGradeLevel(d, st, session);
        const criteria = getObservationCriteria(sub, stuLvl, session);
        const r = computeObservableResult(d.checked, d.overrideCode, criteria, d.notEvaluated, buildStudentObsOptions(session, sub, stuLvl, d));
        return r.hasEvidence || hasObservationFeedback(d);
      });
    }

    function applyObservationSessionToGradebook(options = {}) {
      const { liveSync = false, allowAutoTitle = false, navigateAfter = true, silent = false } = options;
      const sub = getCurrentSubjectConfig();
      if (!sub) return false;
      if (sub.isIlss) {
        return typeof commitIlssObservationSession === 'function'
          ? commitIlssObservationSession(sub, options)
          : false;
      }
      const termData = getActiveTermData();
      const subData = termData.subjectData[sub.id];
      const session = subData && subData.currentObsSession;
      if (!session) return false;

      const existingAsg = session.editingAssignmentId
        ? subData.assignments.find(a => a.id === session.editingAssignmentId)
        : null;
      const isEditing = Boolean(session.editingAssignmentId);
      if (liveSync && !existingAsg) return false;

      const titleInput = document.getElementById('qoSessionTitleInput');
      let enteredTitle = String(session.title || (titleInput ? titleInput.value : '')).trim();
      if (!enteredTitle) {
        if (liveSync && existingAsg) {
          enteredTitle = String(existingAsg.title || '').trim() || buildAutoObservationTitle();
        } else if (allowAutoTitle) {
          enteredTitle = buildAutoObservationTitle();
          session.title = enteredTitle;
          if (titleInput && document.activeElement !== titleInput) titleInput.value = enteredTitle;
        } else {
          if (!silent) {
            showToast('Veuillez donner un nom à cette trace observable avant de l’enregistrer');
            if (titleInput) titleInput.focus();
          }
          return false;
        }
      }

      const targetedStudents = appState.students.filter(st => isAssignmentForStudent(session, st));
      const effectiveObsMode = getEffectiveSessionObsMode(session, sub);
      if (effectiveObsMode === 'custom' && !normalizeCustomRubric(session.customRubric, true)) {
        if (!silent) showToast('Complétez la grille personnelle avant de l’enregistrer.');
        return false;
      }
      if (effectiveObsMode === 'weighted') {
        const weights = session.criteriaWeights && typeof session.criteriaWeights === 'object'
          ? Object.values(session.criteriaWeights).map(Number)
          : [];
        const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
        if (!weights.length || weights.some(weight => !Number.isFinite(weight) || weight < 0) ||
            Math.abs(totalWeight - 100) > 0.0001) {
          if (!silent) showToast(`Le total des pondérations doit être exactement de 100 % (actuellement ${formatScoreNumber(totalWeight)} %).`);
          return false;
        }
      }
      const savedCriteriaWeights = (effectiveObsMode === 'weighted' && session.criteriaWeights && typeof session.criteriaWeights === 'object')
        ? { ...session.criteriaWeights }
        : null;
      const savedExcludedCriteriaIds = getNormalizedSessionExcludedCriteria(session);
      const savedCustomRubric = effectiveObsMode === 'custom'
        ? cloneCustomRubric(normalizeCustomRubric(session.customRubric, true))
        : null;

      let draftsWithData = 0;
      targetedStudents.forEach(st => {
        const d = session.studentDrafts[st.id];
        if (!d) return;
        const stuLvl = getObservationDraftGradeLevel(d, st, session);
        const criteria = getObservationCriteria(sub, stuLvl, session);
        const r = computeObservableResult(d.checked, d.overrideCode, criteria, d.notEvaluated, buildStudentObsOptions(session, sub, stuLvl, d));
        if (r.hasEvidence || hasObservationFeedback(d)) draftsWithData++;
      });

      if (!liveSync && !existingAsg && draftsWithData === 0) {
        if (!silent) showToast('Ajoutez au moins un critère ou une observation.');
        return false;
      }

      const todayStr = new Date().toISOString().slice(0, 10);
      let targetAsgId = session.editingAssignmentId;
      const actTitle = enteredTitle;
      const targetLevels = getAssignmentTargetLevels(session);

      if (isEditing) {
        if (existingAsg) {
          existingAsg.title = actTitle;
          existingAsg.obsMode = effectiveObsMode;
          if (savedCriteriaWeights) existingAsg.criteriaWeights = { ...savedCriteriaWeights };
          else delete existingAsg.criteriaWeights;
          if (savedExcludedCriteriaIds.length) existingAsg.excludedCriteriaIds = savedExcludedCriteriaIds.slice();
          else delete existingAsg.excludedCriteriaIds;
          if (savedCustomRubric) existingAsg.customRubric = cloneCustomRubric(savedCustomRubric);
          else delete existingAsg.customRubric;
          const prevTargetsKey = getAssignmentTargetLevels(existingAsg).join(',');
          if (targetLevels.length) existingAsg.targetLevels = targetLevels.slice();
          else delete existingAsg.targetLevels;
          if (prevTargetsKey !== targetLevels.join(',')) {
            rebalanceWeightsTo100(subData);
          }
        } else {
          targetAsgId = 'obs_asg_' + Date.now();
          const newEntry = {
            id: targetAsgId,
            title: actTitle,
            date: todayStr,
            weight: 100,
            isObservation: true,
            rubricVersion: session.rubricVersion,
            obsMode: effectiveObsMode
          };
          if (savedCriteriaWeights) newEntry.criteriaWeights = { ...savedCriteriaWeights };
          if (savedExcludedCriteriaIds.length) newEntry.excludedCriteriaIds = savedExcludedCriteriaIds.slice();
          if (savedCustomRubric) newEntry.customRubric = cloneCustomRubric(savedCustomRubric);
          if (targetLevels.length) newEntry.targetLevels = targetLevels.slice();
          subData.assignments.push(newEntry);
          rebalanceWeightsTo100(subData, { preferredAssignment: newEntry });
        }
      } else {
        targetAsgId = 'obs_asg_' + Date.now();
        const newEntry = {
          id: targetAsgId,
          title: actTitle,
          date: todayStr,
          weight: 100,
          isObservation: true,
          rubricVersion: session.rubricVersion,
          obsMode: effectiveObsMode
        };
        if (savedCriteriaWeights) newEntry.criteriaWeights = { ...savedCriteriaWeights };
        if (savedExcludedCriteriaIds.length) newEntry.excludedCriteriaIds = savedExcludedCriteriaIds.slice();
        if (savedCustomRubric) newEntry.customRubric = cloneCustomRubric(savedCustomRubric);
        if (targetLevels.length) newEntry.targetLevels = targetLevels.slice();
        subData.assignments.push(newEntry);
        rebalanceWeightsTo100(subData, { preferredAssignment: newEntry });
      }

      const origAsg = subData.assignments.find(a => a.id === targetAsgId);
      appState.students.forEach(st => {
        const rec = subData.studentRecords[st.id];
        if (!rec) return;
        rec.scoreMeta = rec.scoreMeta || {};
        const prevFlags = getCellFlags(rec, targetAsgId);
        if (origAsg && !isAssignmentForStudent(origAsg, st)) {
          delete rec.scores[targetAsgId];
          if (prevFlags.length) rec.scoreMeta[targetAsgId] = { flags: prevFlags };
          else delete rec.scoreMeta[targetAsgId];
          termData.observations = termData.observations.filter(o => !(o.asgId === targetAsgId && o.studentId === st.id));
          return;
        }
        const d = session.studentDrafts[st.id];
        if (!d) return;
        const gradeLevel = getObservationDraftGradeLevel(d, st, session);
        d.gradeLevel = gradeLevel;
        const criteria = getObservationCriteria(sub, gradeLevel, session);
        const r = computeObservableResult(d.checked, d.overrideCode, criteria, d.notEvaluated, buildStudentObsOptions(session, sub, gradeLevel, d));

        if (rec.scoreMeta[targetAsgId] && rec.scoreMeta[targetAsgId].linkedCopy &&
            !r.hasEvidence && !hasObservationFeedback(d) && !d.notEvaluated) return;

        if (r.hasEvidence || hasObservationFeedback(d)) {
          const stuOnlyExcluded = Array.isArray(d.excludedCriteriaIds)
            ? d.excludedCriteriaIds.filter(id => !savedExcludedCriteriaIds.includes(id))
            : [];
          const studentExcludedSet = getEffectiveExcludedCriteriaSet(
            getScoredObservableCriteria(criteria),
            [...savedExcludedCriteriaIds, ...stuOnlyExcluded]
          );
          const persistedChecked = studentExcludedSet.size
            ? d.checked.filter(key => {
                const parts = key.split('_');
                const criterionId = parts.slice(0, -2).join('_');
                return !studentExcludedSet.has(criterionId);
              })
            : d.checked.slice();
          if (r.hasFinalGrade) rec.scores[targetAsgId] = r.pct;
          else if (r.isNotEvaluated) rec.scores[targetAsgId] = '-';
          else delete rec.scores[targetAsgId];
          rec.scoreMeta[targetAsgId] = {
            checked: persistedChecked,
            overrideCode: d.overrideCode,
            code: r.hasFinalGrade ? r.code : null,
            pct: r.hasFinalGrade ? r.pct : null,
            tags: d.tags.slice(),
            comment: d.comment,
            strengths: d.strengths || '',
            challenges: d.challenges || '',
            gradeLevel,
            isComplete: r.isComplete,
            notEvaluated: r.isNotEvaluated,
            obsMode: effectiveObsMode
          };
          if (savedCriteriaWeights) rec.scoreMeta[targetAsgId].criteriaWeights = { ...savedCriteriaWeights };
          if (studentExcludedSet.size) rec.scoreMeta[targetAsgId].excludedCriteriaIds = [...studentExcludedSet];
          const cleanStuOnly = stuOnlyExcluded.filter(id => studentExcludedSet.has(id));
          if (cleanStuOnly.length) rec.scoreMeta[targetAsgId].studentExcludedCriteriaIds = cleanStuOnly;
          if (savedCustomRubric) rec.scoreMeta[targetAsgId].customRubric = cloneCustomRubric(savedCustomRubric);
          if (prevFlags.length) rec.scoreMeta[targetAsgId].flags = prevFlags;
          const prevObs = termData.observations.find(o => o.asgId === targetAsgId && o.studentId === st.id);
          const obsDate = (prevObs && prevObs.date) || (origAsg && origAsg.date) || todayStr;
          const obsId = (prevObs && prevObs.id) || `obs_${targetAsgId}_${st.id}`;
          termData.observations = termData.observations.filter(o => !(o.asgId === targetAsgId && o.studentId === st.id));
          termData.observations.push({
            id: obsId,
            asgId: targetAsgId,
            studentId: st.id,
            subjectId: sub.id,
            date: obsDate,
            traceType: 'Trace observable',
            activity: actTitle,
            gradeCode: r.isNotEvaluated
              ? (sub.prescoOnly ? 'Non observé' : 'N/A')
              : r.hasFinalGrade
                ? (sub.prescoOnly && r.prescoConstat ? r.prescoConstat.short : r.code)
                : r.hasData ? 'En cours' : 'Rétroaction',
            tags: d.tags.slice(),
            comment: d.comment,
            strengths: d.strengths || '',
            challenges: d.challenges || ''
          });
        } else {
          // #1 : Laisser la cellule vierge (« À évaluer » / « À observer ») plutôt que « Exempté » par défaut !
          delete rec.scores[targetAsgId];
          if (prevFlags.length) rec.scoreMeta[targetAsgId] = { flags: prevFlags };
          else delete rec.scoreMeta[targetAsgId];
          termData.observations = termData.observations.filter(o => !(o.asgId === targetAsgId && o.studentId === st.id));
        }
      });

      let traceLinkId = origAsg && origAsg.linkId;
      const newLinkTargets = isEditing ? [] : (session.linkTargets || []);
      if (origAsg && !traceLinkId && newLinkTargets.length) {
        traceLinkId = 'lnk_' + Date.now();
        origAsg.linkId = traceLinkId;
        origAsg.linkOrigin = true;
      }
      if (origAsg && traceLinkId) {
        newLinkTargets.forEach(subId => {
          const sd = termData.subjectData[subId];
          if (!sd) return;
          const linkedSubObj = SUBJECTS_CONFIG.find(s => s.id === subId);
          const linkedMode = (effectiveObsMode === 'weighted' && !isWeightedRubricAvailableForSubject(linkedSubObj))
            ? 'portrait'
            : effectiveObsMode;
          const linkedAsg = { id: `obs_asg_${Date.now()}_${subId}`, title: actTitle, date: todayStr, weight: 100, isObservation: true, rubricVersion: session.rubricVersion, obsMode: linkedMode, linkId: traceLinkId, linkOrigin: false };
          if (savedCustomRubric && linkedMode === 'custom') linkedAsg.customRubric = cloneCustomRubric(savedCustomRubric);
          if (targetLevels.length) linkedAsg.targetLevels = targetLevels.slice();
          sd.assignments.push(linkedAsg);
          rebalanceWeightsTo100(sd, { preferredAssignment: linkedAsg });
        });
        if (typeof getLinkedAssignments === 'function') {
          getLinkedAssignments(origAsg).forEach(({ sub: otherSubObj, subData: otherData, asg: other }) => {
            other.title = actTitle;
            other.obsMode = (effectiveObsMode === 'weighted' && !isWeightedRubricAvailableForSubject(otherSubObj))
              ? 'portrait'
              : effectiveObsMode;
            if (savedCustomRubric && other.obsMode === 'custom') {
              other.customRubric = cloneCustomRubric(savedCustomRubric);
            } else {
              delete other.customRubric;
            }
            const linkedStudentForMeta = appState.students.find(st => isAssignmentForStudent(other, st));
            const linkedLevelForMeta = linkedStudentForMeta ? getEffectiveGradeLevel(linkedStudentForMeta, otherSubObj) : (targetLevels[0] || '');
            const linkedScoredCriteriaForMeta = getScoredObservableCriteria(getObservationCriteria(otherSubObj, linkedLevelForMeta, session));
            const linkedExcludedSet = getEffectiveExcludedCriteriaSet(linkedScoredCriteriaForMeta, savedExcludedCriteriaIds);
            if (linkedExcludedSet.size) other.excludedCriteriaIds = [...linkedExcludedSet];
            else delete other.excludedCriteriaIds;
            if (other.obsMode === 'weighted' && session.criteriaWeights && typeof session.criteriaWeights === 'object') {
              const linkedCycle = getStudentCycle(linkedLevelForMeta) || 2;
              const linkedDefaults = getEffectiveCriteriaWeights(otherSubObj.id, linkedCycle, linkedScoredCriteriaForMeta, null);
              other.criteriaWeights = { ...linkedDefaults };
              Object.keys(linkedDefaults).forEach(criterionId => {
                if (session.criteriaWeights[criterionId] !== undefined) {
                  other.criteriaWeights[criterionId] = Number(session.criteriaWeights[criterionId]);
                }
              });
            } else {
              delete other.criteriaWeights;
            }
            const prevOtherTargets = getAssignmentTargetLevels(other).join(',');
            if (targetLevels.length) other.targetLevels = targetLevels.slice();
            else delete other.targetLevels;
            if (prevOtherTargets !== targetLevels.join(',')) rebalanceWeightsTo100(otherData);
            // #18 : Au préscolaire, lier l'activité dans les autres domaines SANS copier mécaniquement le constat
            if (sub.prescoOnly || (otherSubObj && otherSubObj.prescoOnly)) {
              return;
            }
            appState.students.forEach(st => {
              const src = subData.studentRecords[st.id];
              const dst = otherData.studentRecords[st.id];
              if (!src || !dst) return;
              dst.scoreMeta = dst.scoreMeta || {};
              const srcMeta = src.scoreMeta && src.scoreMeta[targetAsgId];
              const dstMeta = dst.scoreMeta[other.id];
              const dstScore = dst.scores[other.id];
              if (srcMeta && srcMeta.linkedCopy) return;
              if (dstMeta && !dstMeta.linkedCopy &&
                  ((Array.isArray(dstMeta.checked) && dstMeta.checked.length) || dstMeta.overrideCode ||
                   dstMeta.comment || dstMeta.strengths || dstMeta.challenges ||
                   (Array.isArray(dstMeta.tags) && dstMeta.tags.length) || dstMeta.notEvaluated)) return;
              if ((!dstMeta || !dstMeta.linkedCopy) && dstScore !== undefined && dstScore !== '' && dstScore !== '-') return;
              const dstFlags = getCellFlags(dst, other.id);
              dst.scores[other.id] = src.scores[targetAsgId];
              if (srcMeta) {
                dst.scoreMeta[other.id] = { ...srcMeta, linkedCopy: true };
                if (other.criteriaWeights) {
                  dst.scoreMeta[other.id].criteriaWeights = { ...other.criteriaWeights };
                } else {
                  delete dst.scoreMeta[other.id].criteriaWeights;
                }
                if (other.excludedCriteriaIds && other.excludedCriteriaIds.length) {
                  dst.scoreMeta[other.id].excludedCriteriaIds = other.excludedCriteriaIds.slice();
                } else {
                  delete dst.scoreMeta[other.id].excludedCriteriaIds;
                }
                if (dstFlags.length) dst.scoreMeta[other.id].flags = dstFlags;
                else delete dst.scoreMeta[other.id].flags;
              } else if (dstFlags.length) dst.scoreMeta[other.id] = { flags: dstFlags };
              else delete dst.scoreMeta[other.id];
            });
          });
        }
      }

      if (liveSync || !navigateAfter) {
        session.editingAssignmentId = targetAsgId;
        session.linkTargets = [];
        session.savedDraftSnapshot = getCurrentObservationSessionSnapshot(session);
        if (typeof observationDraftBaseline !== 'undefined') {
          observationDraftBaseline = session.savedDraftSnapshot;
        }
        if (!liveSync) {
          if (!silent) showToast(`« ${actTitle} » enregistrée au carnet.`);
          if (appState.activeView === 'viewQuickObs') renderQuickObsView();
        }
        return true;
      }

      subData.currentObsSession = createBlankObsSession(appState.students);
      subData.currentObsSession.savedDraftSnapshot = getCurrentObservationSessionSnapshot(subData.currentObsSession);
      if (typeof observationDraftBaseline !== 'undefined') {
        observationDraftBaseline = subData.currentObsSession.savedDraftSnapshot;
      }
      notifyUpdate(isEditing ? `Trace observable « ${actTitle} » à jour dans le carnet.` : `Trace observable « ${actTitle} » ajoutée au carnet !`);
      appState.activeView = 'viewGradebook';
      renderAll();
      return true;
    }

    function syncLiveObservationEdits() {
      if (!appState || appState.activeView !== 'viewQuickObs') return false;
      const sub = typeof getCurrentSubjectConfig === 'function' ? getCurrentSubjectConfig() : null;
      if (!sub) return false;
      if (sub.isIlss) {
        return typeof syncIlssObservationSessionLive === 'function' ? syncIlssObservationSessionLive(sub) : false;
      }
      const termData = typeof getActiveTermData === 'function' ? getActiveTermData() : null;
      const subData = termData && termData.subjectData ? termData.subjectData[sub.id] : null;
      const session = subData && subData.currentObsSession;
      if (!session || !session.editingAssignmentId) return false;
      const snap = getCurrentObservationSessionSnapshot(session);
      if (session.savedDraftSnapshot && snap === session.savedDraftSnapshot) return false;
      return applyObservationSessionToGradebook({ liveSync: true, navigateAfter: false, silent: true });
    }

    function ensureActiveObservationCommittedBeforeFileSave() {
      if (!appState || appState.activeView !== 'viewQuickObs') return true;
      const sub = typeof getCurrentSubjectConfig === 'function' ? getCurrentSubjectConfig() : null;
      if (!sub) return true;
      if (sub.isIlss) {
        return typeof ensureIlssObservationCommittedBeforeFileSave === 'function'
          ? ensureIlssObservationCommittedBeforeFileSave(sub)
          : true;
      }
      const termData = typeof getActiveTermData === 'function' ? getActiveTermData() : null;
      const subData = termData && termData.subjectData ? termData.subjectData[sub.id] : null;
      const session = subData && subData.currentObsSession;
      if (!session) return true;
      if (session.editingAssignmentId) {
        return applyObservationSessionToGradebook({ liveSync: true, navigateAfter: false, silent: false });
      }
      if (!sessionHasAnyObservationData(session, sub)) return true;
      return applyObservationSessionToGradebook({ liveSync: false, allowAutoTitle: true, navigateAfter: false, silent: false });
    }

    function commitObservationSessionToGradebook(options = {}) {
      const opts = options && typeof options === 'object' && !('preventDefault' in options) ? options : {};
      return applyObservationSessionToGradebook({
        liveSync: false,
        allowAutoTitle: Boolean(opts.allowAutoTitle),
        navigateAfter: opts.navigateAfter !== false,
        silent: Boolean(opts.silent)
      });
    }

    // -------------------------------------------------------------------------
    // VIEW 4: LISTE D'ÉLÈVES & ADAPTATIONS À LA PIÈCE
    // -------------------------------------------------------------------------
