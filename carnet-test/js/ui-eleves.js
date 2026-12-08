    function getDisciplines() {
      const seen = new Map();
      ALL_SUBJECTS_CONFIG.forEach(s => {
        if (s.hiddenFromGroupSelector) return;
        const key = s.group || s.id;
        if (!seen.has(key)) {
          seen.set(key, {
            key,
            label: s.prescoOnly ? 'Préscolaire (5 domaines)' : (s.tabLabel || s.groupLabel || s.shortName),
            ids: []
          });
        }
        seen.get(key).ids.push(s.id);
      });
      return [...seen.values()];
    }

    let groupModalMode = { type: 'new', id: null, role: 'titulaire' };
    const SPECIALIST_DISCIPLINE_KEYS = new Set(['education_physique', 'anglais', 'musique', 'art_dram', 'art_plast', 'danse']);
    const TITULAIRE_DISCIPLINE_ORDER = ['presco', 'francais', 'maths', 'ccq_global', 'art_plast', 'sciences', 'social', 'anglais', 'education_physique', 'musique', 'art_dram', 'danse'];

    function parseGroupLevelSelectValue(rawVal) {
      if (rawVal === 'P4') return { level: 'P', prescoVariant: '4ans' };
      if (rawVal === 'P5') return { level: 'P', prescoVariant: '5ans' };
      if (rawVal === 'PM') return { level: 'P', prescoVariant: 'multi' };
      if (rawVal === 'P') return { level: 'P', prescoVariant: '' };
      return { level: rawVal, prescoVariant: '' };
    }

    function formatGroupLevelSelectValue(group) {
      if (!group) return '__choose__';
      if (group.level === 'P') {
        if (group.prescoVariant === '4ans') return 'P4';
        if (group.prescoVariant === '5ans') return 'P5';
        if (group.prescoVariant === 'multi') return 'PM';
        return 'P5';
      }
      return group.level || '';
    }

    function getDefaultTitulaireDisciplineKeys(level, multiLevels = []) {
      if (level === 'P') return new Set(['presco']);
      if (level === 'accueil') return new Set(['maths']);
      if (level === '1' || level === '2') {
        return new Set(['francais', 'maths', 'ccq_global', 'art_plast']);
      }
      if (['3', '4', '5', '6'].includes(level)) {
        return new Set(['francais', 'maths', 'ccq_global', 'sciences', 'social', 'art_plast']);
      }
      if (level === '') {
        const hasUpper = !multiLevels.length || multiLevels.some(l => ['3', '4', '5', '6'].includes(l));
        const keys = new Set(['francais', 'maths', 'ccq_global', 'art_plast']);
        if (hasUpper) {
          keys.add('sciences');
          keys.add('social');
        }
        if (multiLevels.includes('P')) keys.add('presco');
        return keys;
      }
      return new Set();
    }

    function getOrderedDisciplinesForRole(role, rawLevel, multiLevels = []) {
      const { level } = parseGroupLevelSelectValue(rawLevel);
      const disciplines = getDisciplines().filter(d => {
        if (role === 'specialiste') {
          if (level === 'P') return d.key === 'presco' || SPECIALIST_DISCIPLINE_KEYS.has(d.key);
          if (['1', '2', '3', '4', '5', '6', 'accueil'].includes(level)) return d.key !== 'presco';
          return true;
        }
        if (level === 'P') return d.key === 'presco';
        if (['1', '2', '3', '4', '5', '6', 'accueil'].includes(level)) return d.key !== 'presco';
        if (level === '' && !multiLevels.includes('P')) return d.key !== 'presco';
        return true;
      });
      const orderMap = new Map(TITULAIRE_DISCIPLINE_ORDER.map((key, idx) => [key, idx]));
      return [...disciplines].sort((a, b) => {
        if (level === 'P') {
          if (a.key === 'presco' && b.key !== 'presco') return -1;
          if (b.key === 'presco' && a.key !== 'presco') return 1;
        }
        if (role === 'specialiste') {
          const aSpec = SPECIALIST_DISCIPLINE_KEYS.has(a.key) ? 0 : 1;
          const bSpec = SPECIALIST_DISCIPLINE_KEYS.has(b.key) ? 0 : 1;
          if (aSpec !== bSpec) return aSpec - bSpec;
        }
        const aIdx = orderMap.has(a.key) ? orderMap.get(a.key) : 99;
        const bIdx = orderMap.has(b.key) ? orderMap.get(b.key) : 99;
        if (aIdx !== bIdx) return aIdx - bIdx;
        return a.label.localeCompare(b.label, 'fr');
      });
    }

    function openGroupModal(type, groupId, options = {}) {
      const modal = document.getElementById('modalGroup');
      const group = type === 'edit' ? appState.groups.find(g => g.id === groupId) : null;
      const existingChosen = new Set(type === 'edit' && group ? group.subjectIds : []);
      const specialistProfile = appState.specialistProfile && appState.specialistProfile.active ? appState.specialistProfile : null;
      const editingSpecialistProfile = Boolean(options && options.editSpecialistProfile);
      const inferredRole = editingSpecialistProfile
        ? 'specialiste'
        : group && group.role
          ? group.role
          : (type === 'new' && specialistProfile)
            ? 'specialiste'
            : (type === 'edit' && group && group.subjectIds.length > 0 && group.subjectIds.every(id => {
              const cfg = ALL_SUBJECTS_CONFIG.find(s => s.id === id);
              return cfg && SPECIALIST_DISCIPLINE_KEYS.has(cfg.group || cfg.id);
            }) ? 'specialiste' : 'titulaire');
      groupModalMode = { type, id: groupId || null, role: inferredRole, editSpecialistProfile: editingSpecialistProfile };

      const nameRow = document.getElementById('groupNameRow');
      const levelRow = document.getElementById('groupLevelRow');
      const saveBtn = document.getElementById('btnGroupSave');
      const titleEl = document.getElementById('groupModalTitle');
      const nameInput = document.getElementById('groupNameInput');
      const lvlSel = document.getElementById('groupLevelSelect');
      nameInput.value = group ? group.name : '';
      lvlSel.value = type === 'edit' && group ? formatGroupLevelSelectValue(group) : '__choose__';

      const list = document.getElementById('groupSubjectList');
      const roleSegment = document.getElementById('groupRoleSegment');
      const hintEl = document.getElementById('groupSubjectsHint');
      const syncStudentsBox = document.getElementById('groupSyncStudentsLevelBox');
      const syncStudentsCheck = document.getElementById('groupSyncStudentsLevelCheck');
      const syncStudentsLabel = document.getElementById('groupSyncStudentsLevelLabel');
      const multiLevelsBox = document.getElementById('groupMultiLevelsRow');
      const multiLevelsList = document.getElementById('groupMultiLevelsList');

      let selectedMultiLevels = (type === 'edit' && group && Array.isArray(group.multiLevels))
        ? group.multiLevels.slice()
        : [];
      let userEditedSubjects = type === 'edit';

      const isSpecialistSubjectOnlyStep = () => (
        groupModalMode.editSpecialistProfile ||
        (groupModalMode.type === 'new' && !hasActiveGroup() && groupModalMode.role === 'specialiste' && !specialistProfile)
      );

      const getCheckedDisciplineKeys = () => {
        const keys = new Set();
        list.querySelectorAll('input[data-discipline]').forEach(cb => {
          if (cb.checked) keys.add(cb.getAttribute('data-discipline'));
        });
        return keys;
      };

      const renderMultiLevelPills = () => {
        if (!multiLevelsBox || !multiLevelsList) return;
        const { level } = parseGroupLevelSelectValue(lvlSel.value);
        const showMultiPicker = !isSpecialistSubjectOnlyStep() && level === '';
        multiLevelsBox.classList.toggle('hidden', !showMultiPicker);
        if (!showMultiPicker) return;
        multiLevelsList.innerHTML = '';
        ['1', '2', '3', '4', '5', '6', 'P'].forEach(lvl => {
          const isOn = selectedMultiLevels.includes(lvl);
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.dataset.multiLevel = lvl;
          btn.setAttribute('aria-pressed', String(isOn));
          btn.className = `group-multi-lvl-pill${isOn ? ' is-active' : ''}`;
          btn.textContent = lvl === 'P' ? 'Présco' : `${lvl}${lvl === '1' ? 're' : 'e'}`;
          btn.addEventListener('click', () => {
            if (selectedMultiLevels.includes(lvl)) {
              selectedMultiLevels = selectedMultiLevels.filter(x => x !== lvl);
            } else {
              selectedMultiLevels = [...selectedMultiLevels, lvl];
            }
            renderMultiLevelPills();
            const nextChecked = (groupModalMode.role === 'titulaire' && type === 'new' && !userEditedSubjects)
              ? getDefaultTitulaireDisciplineKeys('', selectedMultiLevels)
              : getCheckedDisciplineKeys();
            renderDisciplineCheckboxes(nextChecked);
            syncLevel();
          });
          multiLevelsList.appendChild(btn);
        });
      };

      const renderDisciplineCheckboxes = checkedKeys => {
        const ordered = getOrderedDisciplinesForRole(groupModalMode.role, lvlSel.value, selectedMultiLevels);
        list.innerHTML = ordered.map(d => `
          <label class="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
            <input type="checkbox" data-discipline="${d.key}" ${checkedKeys.has(d.key) ? 'checked' : ''} class="h-3.5 w-3.5" aria-label="${escapeHtml(d.label)}">
            <span>${escapeHtml(d.label)}</span>
          </label>`).join('');
        list.querySelectorAll('input[data-discipline]').forEach(cb => {
          cb.addEventListener('change', () => { userEditedSubjects = true; });
        });
      };

      const initialKeys = new Set();
      if (type === 'edit' && group) {
        getDisciplines().forEach(d => {
          if (d.ids.every(id => existingChosen.has(id))) initialKeys.add(d.key);
        });
      } else if (type === 'new' && specialistProfile && Array.isArray(specialistProfile.disciplineKeys)) {
        specialistProfile.disciplineKeys.forEach(k => initialKeys.add(k));
      } else if (editingSpecialistProfile && specialistProfile && Array.isArray(specialistProfile.disciplineKeys)) {
        specialistProfile.disciplineKeys.forEach(k => initialKeys.add(k));
      }
      renderDisciplineCheckboxes(initialKeys);

      const syncRoleButtons = () => {
        const subjectOnly = isSpecialistSubjectOnlyStep();
        const { level } = parseGroupLevelSelectValue(lvlSel.value);
        if (roleSegment) {
          roleSegment.querySelectorAll('[data-group-role]').forEach(btn => {
            const active = btn.getAttribute('data-group-role') === groupModalMode.role;
            btn.setAttribute('aria-pressed', String(active));
            btn.classList.toggle('is-active', active);
          });
        }
        if (nameRow) nameRow.classList.toggle('hidden', subjectOnly);
        if (levelRow) levelRow.classList.toggle('hidden', subjectOnly);
        if (nameInput) nameInput.required = !subjectOnly;
        if (titleEl) {
          titleEl.textContent = subjectOnly
            ? 'Votre spécialité'
            : type === 'edit'
              ? 'Modifier le groupe'
              : (!hasActiveGroup() ? 'Créer votre premier groupe' : 'Nouveau groupe');
        }
        if (saveBtn) {
          saveBtn.textContent = subjectOnly ? 'Enregistrer et ouvrir le tableau de bord' : 'Enregistrer';
        }
        if (hintEl) {
          hintEl.textContent = subjectOnly
            ? 'Sélectionnez la ou les matières que vous enseignez : vous créerez ensuite vos groupes depuis le tableau de bord.'
            : groupModalMode.role === 'specialiste'
              ? 'Votre matière de spécialité est pré-sélectionnée (modifiable au besoin).'
              : level === 'P'
                ? 'Les 5 domaines du Programme-cycle de l’éducation préscolaire sont prêts.'
                : level !== '__choose__' && type === 'new'
                  ? 'Matières usuelles pré-cochées pour ce niveau (modifiables en un clic).'
                  : 'Choisissez d’abord le niveau du groupe pour pré-sélectionner les matières usuelles.';
        }
      };

      const syncStudentsLevelOption = () => {
        if (!syncStudentsBox || !syncStudentsCheck || !syncStudentsLabel) return;
        const { level } = parseGroupLevelSelectValue(lvlSel.value);
        const existingStudents = type === 'edit' && group
          ? (group.id === appState.activeGroupId ? appState.students : ((appState.groupStore[group.id] || {}).students || []))
          : [];
        const canSync = type === 'edit' && group && level !== group.level && level !== 'accueil' && Boolean(GRADE_LEVEL_LABELS[level]) && existingStudents.length > 0;
        syncStudentsBox.classList.toggle('hidden', !canSync);
        if (canSync) {
          syncStudentsCheck.checked = true;
          syncStudentsLabel.textContent = `Mettre aussi à jour le niveau des ${existingStudents.length} élève${existingStudents.length > 1 ? 's' : ''} existant${existingStudents.length > 1 ? 's' : ''}`;
        }
      };

      const syncLevel = () => {
        const parsedLvl = isSpecialistSubjectOnlyStep() ? { level: '' } : parseGroupLevelSelectValue(lvlSel.value);
        const level = parsedLvl.level;
        const isAccueil = level === 'accueil';
        list.querySelectorAll('input[data-discipline]').forEach(cb => {
          const k = cb.getAttribute('data-discipline');
          if (isAccueil && k === 'francais') {
            cb.checked = false;
            cb.disabled = true;
          } else if (isAccueil && k === 'maths') {
            cb.checked = true;
            cb.disabled = true;
          } else {
            cb.disabled = false;
          }
        });
        const frenchLabel = list.querySelector('[data-discipline="francais"] + span');
        if (frenchLabel) {
          frenchLabel.textContent = isAccueil ? 'Français (ILSS inclus en accueil)' : 'Français';
        }
        const mathLabel = list.querySelector('[data-discipline="maths"] + span');
        if (mathLabel) {
          const mathDisc = getDisciplines().find(d => d.key === 'maths');
          const baseMathLabel = mathDisc ? mathDisc.label : 'Mathématique';
          mathLabel.textContent = isAccueil ? `${baseMathLabel} (incluse en accueil)` : baseMathLabel;
        }
        let accueilHint = document.getElementById('groupAccueilHint');
        if (!accueilHint) {
          accueilHint = document.createElement('p');
          accueilHint.id = 'groupAccueilHint';
          accueilHint.className = 'mt-1.5 text-[11px] text-slate-600 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 hidden';
          accueilHint.textContent = 'En classe d’accueil, les 3 compétences ILSS (Oral, Lecture, Écriture) et Mathématique sont incluses automatiquement.';
          list.after(accueilHint);
        }
        accueilHint.classList.toggle('hidden', !isAccueil);
        renderMultiLevelPills();
        syncRoleButtons();
        syncStudentsLevelOption();
      };

      if (roleSegment) {
        roleSegment.querySelectorAll('[data-group-role]').forEach(btn => {
          btn.onclick = () => {
            const nextRole = btn.getAttribute('data-group-role') || 'titulaire';
            if (nextRole === groupModalMode.role) return;
            groupModalMode.role = nextRole;
            const { level } = parseGroupLevelSelectValue(lvlSel.value);
            let nextChecked = getCheckedDisciplineKeys();
            if (type === 'new' && nextRole === 'titulaire' && !userEditedSubjects && level !== '__choose__') {
              nextChecked = getDefaultTitulaireDisciplineKeys(level, selectedMultiLevels);
            } else if (type === 'new' && nextRole === 'specialiste' && !userEditedSubjects) {
              nextChecked = specialistProfile && Array.isArray(specialistProfile.disciplineKeys)
                ? new Set(specialistProfile.disciplineKeys)
                : new Set();
            }
            renderDisciplineCheckboxes(nextChecked);
            syncLevel();
          };
        });
      }

      lvlSel.onchange = () => {
        const { level } = parseGroupLevelSelectValue(lvlSel.value);
        let nextChecked;
        if (groupModalMode.role === 'titulaire' && type === 'new') {
          userEditedSubjects = false;
          nextChecked = getDefaultTitulaireDisciplineKeys(level, selectedMultiLevels);
        } else {
          nextChecked = getCheckedDisciplineKeys();
          if (level === 'P' && !nextChecked.size) nextChecked.add('presco');
        }
        renderDisciplineCheckboxes(nextChecked);
        syncLevel();
      };
      syncLevel();

      // Afficher "Reprendre la liste d'élèves de..." uniquement si un autre groupe possède déjà des élèves en mémoire
      const groupsWithStudents = appState.groups.filter(g => {
        if (!g || g.placeholder) return false;
        const studentsList = g.id === appState.activeGroupId
          ? (appState.students || [])
          : ((appState.groupStore && appState.groupStore[g.id] && appState.groupStore[g.id].students) || []);
        return studentsList.length > 0;
      });
      const copyBox = document.getElementById('groupCopyBox');
      const copySel = document.getElementById('groupCopySelect');
      copyBox.classList.toggle('hidden', type !== 'new' || isSpecialistSubjectOnlyStep() || groupsWithStudents.length === 0);
      copySel.replaceChildren();
      const emptyCopyOption = document.createElement('option');
      emptyCopyOption.value = '';
      emptyCopyOption.textContent = 'Aucune (liste vide)';
      copySel.appendChild(emptyCopyOption);
      groupsWithStudents.forEach(g => {
        const option = document.createElement('option');
        option.value = g.id;
        option.textContent = g.name;
        copySel.appendChild(option);
      });
      copySel.value = '';
      const old = document.getElementById('btnGroupDelete');
      if (old) old.remove();
      if (type === 'edit' && appState.groups.length > 1) {
        const del = document.createElement('button');
        del.id = 'btnGroupDelete';
        del.type = 'button';
        del.className = 'mr-auto px-3 py-2 rounded-lg text-xs font-semibold bg-rose-100 hover:bg-rose-200 text-rose-900 border border-rose-200 cursor-pointer';
        del.textContent = 'Supprimer le groupe';
        let armed = false;
        del.addEventListener('click', () => {
          if (!armed) {
            armed = true;
            del.textContent = 'Confirmer la suppression (annulable avec Ctrl+Z)';
            return;
          }
          closeGroupModal();
          deleteGroup(groupId);
        });
        document.getElementById('btnGroupCancel').parentElement.prepend(del);
      }
      modal.classList.remove('hidden');
      modal.classList.add('flex');
      if (!isSpecialistSubjectOnlyStep()) nameInput.focus();
    }

    function closeGroupModal() {
      const modal = document.getElementById('modalGroup');
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }

    function saveGroupModal() {
      const specialistProfile = appState.specialistProfile && appState.specialistProfile.active ? appState.specialistProfile : null;
      const isSpecialistSubjectOnly = Boolean(
        groupModalMode.editSpecialistProfile ||
        (groupModalMode.type === 'new' && !hasActiveGroup() && groupModalMode.role === 'specialiste' && !specialistProfile)
      );
      const checkedKeys = [];
      const ids = [];
      document.querySelectorAll('#groupSubjectList input[data-discipline]').forEach(cb => {
        if (!cb.checked) return;
        const key = cb.getAttribute('data-discipline');
        checkedKeys.push(key);
        const d = getDisciplines().find(x => x.key === key);
        if (d) ids.push(...d.ids);
      });
      if (isSpecialistSubjectOnly) {
        if (!ids.length) {
          showToast('Sélectionnez au moins une matière enseignée.');
          return;
        }
        appState.specialistProfile = {
          active: true,
          disciplineKeys: checkedKeys.slice(),
          subjectIds: ids.slice()
        };
        closeGroupModal();
        if (typeof landingPortalRequested !== 'undefined') landingPortalRequested = false;
        appState.activeView = 'viewHome';
        notifyUpdate('Spécialité enregistrée — créez maintenant vos groupes depuis le tableau de bord.');
        renderAll();
        return;
      }
      const name = document.getElementById('groupNameInput').value.trim();
      if (!name) { showToast('Donnez un nom au groupe.'); return; }
      const rawLevelVal = document.getElementById('groupLevelSelect').value;
      if (rawLevelVal === '__choose__') {
        showToast('Choisissez d’abord le niveau du groupe.');
        document.getElementById('groupLevelSelect').focus();
        return;
      }
      const { level, prescoVariant } = parseGroupLevelSelectValue(rawLevelVal);
      const multiLevels = level === ''
        ? [...document.querySelectorAll('#groupMultiLevelsList [data-multi-level][aria-pressed="true"]')].map(btn => btn.getAttribute('data-multi-level'))
        : [];
      if (level === 'accueil') {
        const mathIds = getDisciplines().find(item => item.key === 'maths');
        if (mathIds) mathIds.ids.forEach(id => { if (!ids.includes(id)) ids.push(id); });
        ids.push(...ALL_SUBJECTS_CONFIG.filter(subject => subject.isIlss).map(subject => subject.id));
        const regularFrenchIds = new Set(ALL_SUBJECTS_CONFIG.filter(subject => subject.group === 'francais').map(subject => subject.id));
        for (let index = ids.length - 1; index >= 0; index--) {
          if (regularFrenchIds.has(ids[index])) ids.splice(index, 1);
        }
      }
      if (!ids.length) { showToast('Cochez au moins une matière enseignée à ce groupe.'); return; }
      const shouldSyncStudentsLevel = document.getElementById('groupSyncStudentsLevelCheck')?.checked !== false;
      closeGroupModal();
      if (groupModalMode.type === 'new') {
        const shouldOpenStudents = !hasActiveGroup() || appState.activeView === 'viewHome';
        if (shouldOpenStudents) appState.activeView = 'viewStudents';
        createGroup(name, ids, document.getElementById('groupCopySelect').value || null, level, { prescoVariant, multiLevels });
        const created = appState.groups.find(g => g.id === appState.activeGroupId);
        if (created) created.role = groupModalMode.role;
        applyPrefs();
      } else {
        const g = appState.groups.find(x => x.id === groupModalMode.id);
        if (!g) return;
        g.name = name;
        g.subjectIds = ids;
        g.role = groupModalMode.role;
        if (prescoVariant) g.prescoVariant = prescoVariant;
        else delete g.prescoVariant;
        if (level === '' && multiLevels.length) g.multiLevels = multiLevels.slice();
        else delete g.multiLevels;
        if (level !== g.level) {
          g.level = level;
          if (shouldSyncStudentsLevel && level !== 'accueil' && GRADE_LEVEL_LABELS[level]) {
            const list = g.id === appState.activeGroupId ? appState.students : ((appState.groupStore[g.id] || {}).students || []);
            list.forEach(s => { s.gradeLevel = level; });
          }
        }
        if (g.id === appState.activeGroupId) {
          applyActiveSubjects(appState);
          if (!SUBJECTS_CONFIG.some(s => s.id === appState.activeSubjectId)) appState.activeSubjectId = SUBJECTS_CONFIG[0]?.id || '';
        }
        notifyUpdate('Groupe modifié');
        renderAll();
      }
    }

    function renderGroupBar() {
      const bar = document.getElementById('groupBar');
      const sel = document.getElementById('headerGroupSelect');
      const activeGroup = appState.groups.find(g => g.id === appState.activeGroupId) || {};
      const activeIsPlaceholder = !!activeGroup.placeholder;
      const managedGroups = appState.groups.filter(g => !g.placeholder);
      const heading = document.getElementById('studentPageHeading');
      if (heading) {
        heading.textContent = managedGroups.length > 1 ? 'Listes d’élèves' : 'Liste d’élèves';
      }
      const groupLabel = () => 'Groupe';
      const activeGroupLabel = document.getElementById('sidebarActiveGroup');
      if (activeGroupLabel) activeGroupLabel.textContent = activeIsPlaceholder ? '' : (activeGroup.name || '');
      if (sel) {
        const choices = appState.groups.filter(g => !g.placeholder);
        const needsChoice = activeIsPlaceholder && choices.length > 0;
        const showSelect = choices.length > 0;
        document.getElementById('sidebarGroupLabel').textContent = groupLabel(choices.length);
        const single = document.getElementById('sidebarSingleGroup');
        const hasChoice = choices.length > 0;
        single.classList.toggle('hidden', showSelect);
        single.textContent = hasChoice ? choices[0].name : 'Créer un groupe';
        single.title = hasChoice ? choices[0].name : 'Créer un nouveau groupe';
        single.classList.toggle('is-create-trigger', !hasChoice);
        single.onclick = !hasChoice ? () => openGroupModal('new') : null;
        document.querySelector('.test-group-actions').classList.toggle('hidden', showSelect);
        sel.classList.toggle('hidden', !showSelect);
        sel.replaceChildren();
        if (needsChoice) {
          const placeholder = document.createElement('option');
          placeholder.value = '';
          placeholder.textContent = 'Choisir un groupe…';
          placeholder.disabled = true;
          sel.appendChild(placeholder);
        }
        choices.forEach(g => {
          const option = document.createElement('option');
          option.value = g.id;
          option.textContent = g.name;
          sel.appendChild(option);
        });
        const addGroup = document.createElement('optgroup');
        addGroup.label = 'Ajouter';
        const addOption = document.createElement('option');
        addOption.textContent = 'Nouveau groupe';
        addOption.dataset.action = 'new';
        addGroup.appendChild(addOption);
        sel.appendChild(addGroup);
        sel.value = needsChoice ? '' : appState.activeGroupId;
      }
      if (!bar) return;
      bar.innerHTML = `<span class="text-[11px] font-bold uppercase tracking-wide text-slate-500 mr-1">${groupLabel(managedGroups.length)}</span>`;
      managedGroups.forEach(g => {
        const active = g.id === appState.activeGroupId;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = active
          ? 'px-2.5 py-1 rounded-lg text-xs font-bold bg-indigo-600 text-white cursor-pointer inline-flex items-center gap-1.5'
          : 'px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer';
        b.setAttribute('aria-pressed', String(active));
        b.textContent = g.name;
        b.title = active ? 'Groupe actif' : 'Passer à ce groupe';
        b.addEventListener('click', () => {
          if (!active) switchGroup(g.id);
        });
        bar.appendChild(b);
      });
      if (hasActiveGroup() && activeGroup && activeGroup.id) {
        const editGroupBtn = document.createElement('button');
        editGroupBtn.id = 'btnEditActiveGroup';
        editGroupBtn.type = 'button';
        editGroupBtn.className = 'student-edit-group-btn px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1';
        editGroupBtn.innerHTML = '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg><span>Modifier le groupe</span>';
        editGroupBtn.title = 'Modifier le nom, le niveau ou les matières de ce groupe';
        editGroupBtn.addEventListener('click', () => openGroupModal('edit', activeGroup.id));
        bar.appendChild(editGroupBtn);
      }
      const addStudent = document.createElement('button');
      addStudent.id = 'btnOpenAddStudent';
      addStudent.type = 'button';
      addStudent.className = 'px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer';
      addStudent.textContent = '＋ Ajouter un élève';
      addStudent.disabled = !hasActiveGroup();
      addStudent.title = addStudent.disabled ? 'Créez d’abord un groupe' : 'Ajouter un ou plusieurs élèves';
      addStudent.addEventListener('click', () => {
        if (typeof openAddStudentDialog === 'function') openAddStudentDialog('single');
        else {
          document.getElementById('addStudentForm').reset();
          document.getElementById('addStudentDialog').showModal();
        }
      });
      bar.appendChild(addStudent);
    }

    function setAddStudentDialogTab(mode = 'single') {
      const isBulk = mode === 'bulk';
      const singleTab = document.getElementById('tabAddStudentSingle');
      const bulkTab = document.getElementById('tabAddStudentBulk');
      const singlePanel = document.getElementById('addStudentSinglePanel');
      const bulkPanel = document.getElementById('addStudentBulkPanel');
      const nameInput = document.getElementById('newStudentName');
      const bulkInput = document.getElementById('bulkStudentsInput');
      if (singleTab) {
        singleTab.setAttribute('aria-selected', String(!isBulk));
        singleTab.classList.toggle('is-active', !isBulk);
      }
      if (bulkTab) {
        bulkTab.setAttribute('aria-selected', String(isBulk));
        bulkTab.classList.toggle('is-active', isBulk);
      }
      if (singlePanel) singlePanel.classList.toggle('hidden', isBulk);
      if (bulkPanel) bulkPanel.classList.toggle('hidden', !isBulk);
      if (nameInput) nameInput.required = !isBulk;
      if (isBulk && bulkInput) bulkInput.focus();
      else if (!isBulk && nameInput) nameInput.focus();
    }

    function openAddStudentDialog(mode = 'single') {
      const form = document.getElementById('addStudentForm');
      const dialog = document.getElementById('addStudentDialog');
      if (!form || !dialog) return;
      form.reset();
      const activeGroup = appState.groups.find(g => g.id === appState.activeGroupId) || {};
      const groupLevel = activeGroup.level || '';
      const needsGradeChoice = !GRADE_LEVEL_LABELS[groupLevel];
      const singleGradeRow = document.getElementById('newStudentGradeRow');
      const bulkGradeRow = document.getElementById('bulkStudentsGradeRow');
      const singleGradeSel = document.getElementById('newStudentGrade');
      const bulkGradeSel = document.getElementById('bulkStudentsGrade');
      if (singleGradeRow) singleGradeRow.classList.toggle('hidden', !needsGradeChoice);
      if (bulkGradeRow) bulkGradeRow.classList.toggle('hidden', !needsGradeChoice);
      const multiLevels = Array.isArray(activeGroup.multiLevels) ? activeGroup.multiLevels : [];
      const defaultMultiGrade = needsGradeChoice && multiLevels.length === 1 ? multiLevels[0] : '';
      if (singleGradeSel) singleGradeSel.value = needsGradeChoice ? defaultMultiGrade : groupLevel;
      if (bulkGradeSel) bulkGradeSel.value = needsGradeChoice ? defaultMultiGrade : groupLevel;
      const bulkHintEl = document.getElementById('bulkStudentsLevelHint');
      if (bulkHintEl) {
        bulkHintEl.classList.toggle('hidden', !needsGradeChoice);
      }
      const countEl = document.getElementById('bulkStudentsCount');
      if (countEl) countEl.textContent = '0 élève prêt à ajouter';
      dialog.showModal();
      setAddStudentDialogTab(mode);
    }

    function renderStudentsView() {
      renderGroupBar();
      const hasGroup = hasActiveGroup();
      if (!hasGroup) document.getElementById('viewStudents').classList.remove('hidden');
      const notice = document.getElementById('noGroupNotice');
      notice.classList.toggle('hidden', hasGroup);
      const activeGroup = appState.groups.find(g => g.id === appState.activeGroupId);
      const headingEl = document.getElementById('studentPageHeading');
      if (headingEl) {
        const rawGroupName = activeGroup && activeGroup.name ? String(activeGroup.name).trim() : '';
        const formattedGroup = rawGroupName
          ? (/^(?:groupe|démo|classe)\b/i.test(rawGroupName) ? rawGroupName : `Groupe ${rawGroupName}`)
          : '';
        headingEl.textContent = hasGroup && formattedGroup
          ? `Liste d’élèves — ${formattedGroup}`
          : 'Liste d’élèves';
      }
      notice.textContent = appState.students.length
        ? `Créez un groupe avant d’ajouter des élèves. Les élèves déjà présents seront conservés dans « ${activeGroup ? activeGroup.name : 'Mon groupe'} ».`
        : 'Pour ajouter des élèves, créez d’abord un groupe depuis « Groupe » dans le menu à gauche.';
      document.getElementById('studentListTools').hidden = !hasGroup || appState.students.length === 0;
      const listEl = document.getElementById('studentManagerList');
      if (!listEl) return;
      listEl.innerHTML = '';

      const statsSummaryEl = document.getElementById('studentStatsSummary');
      if (statsSummaryEl) {
        const missingLevelCount = hasGroup && appState.students.length > 0
          ? appState.students.filter(s => !s.gradeLevel).length
          : 0;
        if (missingLevelCount > 0) {
          statsSummaryEl.innerHTML = `<span class="student-missing-lvl-chip">${missingLevelCount} niveau${missingLevelCount > 1 ? 'x' : ''} à choisir</span>`;
          statsSummaryEl.classList.remove('hidden');
        } else {
          statsSummaryEl.innerHTML = '';
          statsSummaryEl.classList.add('hidden');
        }
      }
      const sortGradeBtn = document.getElementById('btnSortGrade');
      if (sortGradeBtn) {
        const presentLevels = typeof getPresentStudentLevels === 'function' ? getPresentStudentLevels() : [];
        const hasMissing = appState.students.some(s => !s.gradeLevel);
        sortGradeBtn.classList.toggle('hidden', presentLevels.length <= 1 && !hasMissing);
      }

      if (hasGroup && appState.students.length === 0) {
        const emptyCard = document.createElement('div');
        emptyCard.className = 'students-empty-card';
        emptyCard.innerHTML = `
          <div class="students-empty-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-5.5 6-5.5 1.4 0 2.6.4 3.6 1.2M18 13v7m-3.5-3.5h7"/></svg>
          </div>
          <h3>Aucun élève dans « ${escapeHtml(activeGroup ? activeGroup.name : 'ce groupe')} »</h3>
          <p>Ajoutez vos élèves un à la fois ou collez directement votre liste de classe en une étape.</p>
          <div class="students-empty-actions">
            <button type="button" id="btnStudentsEmptyAddOne" class="students-empty-btn-primary">＋ Ajouter un élève</button>
            <button type="button" id="btnStudentsEmptyAddBulk" class="students-empty-btn-secondary">Coller une liste d’élèves</button>
          </div>
        `;
        listEl.appendChild(emptyCard);
        emptyCard.querySelector('#btnStudentsEmptyAddOne')?.addEventListener('click', () => openAddStudentDialog('single'));
        emptyCard.querySelector('#btnStudentsEmptyAddBulk')?.addEventListener('click', () => openAddStudentDialog('bulk'));
        return;
      }

      const studentUiState = renderStudentsView._state || (renderStudentsView._state = {
        modStudentId: null,
        editingNameId: null,
        confirmRemoveId: null,
        expandedModGroups: {},
        outsideBound: false
      });
      const cleanupEmptyModifiedBulletin = studentId => {
        if (!studentId) return;
        const target = appState.students.find(s => s.id === studentId);
        if (!target || !Array.isArray(target.adaptations)) return;
        if (!target.adaptations.includes('Bulletin modifié')) return;
        const hasAny = target.modifiedExpectations && Object.keys(target.modifiedExpectations).length > 0;
        if (!hasAny) {
          target.adaptations = target.adaptations.filter(item => item !== 'Bulletin modifié');
          scheduleAppStateSave();
        }
      };
      if (!studentUiState.outsideBound) {
        studentUiState.outsideBound = true;
        document.addEventListener('keydown', (e) => {
          if (e.key === 'Escape') {
            let changed = false;
            if (studentUiState.modStudentId) {
              cleanupEmptyModifiedBulletin(studentUiState.modStudentId);
              studentUiState.modStudentId = null;
              changed = true;
            }
            if (studentUiState.editingNameId) {
              studentUiState.editingNameId = null;
              changed = true;
            }
            if (studentUiState.confirmRemoveId) {
              studentUiState.confirmRemoveId = null;
              changed = true;
            }
            if (changed) renderStudentsView();
          }
        });
      }

      const isFiltering = Boolean(String(stFilter || '').trim());
      const matchedStudents = appState.students.filter(st => !isFiltering || studentMatches(st, stFilter));
      if (isFiltering && matchedStudents.length === 0) {
        const noMatch = document.createElement('div');
        noMatch.className = 'students-search-empty';
        noMatch.innerHTML = `
          <p>Aucun élève ne correspond à « <strong>${escapeHtml(stFilter)}</strong> ».</p>
          <button type="button" class="students-empty-btn-secondary">Effacer la recherche</button>
        `;
        noMatch.querySelector('button')?.addEventListener('click', () => {
          stFilter = '';
          const searchIn = document.getElementById('studentSearch');
          if (searchIn) searchIn.value = '';
          renderStudentsView();
        });
        listEl.appendChild(noMatch);
        return;
      }

      const activeGroupObj = appState.groups.find(g => g.id === appState.activeGroupId) || {};
      const activeGroupLevel = activeGroupObj.level || '';
      const activeGroupPrescoVariant = activeGroupObj.prescoVariant || '';
      const isSingleLevelGroup = Boolean(GRADE_LEVEL_LABELS[activeGroupLevel]);
      const isMultiLevelGroup = !isSingleLevelGroup && activeGroupLevel !== 'accueil';
      const configuredMultiLevels = Array.isArray(activeGroupObj.multiLevels) && activeGroupObj.multiLevels.length > 0
        ? activeGroupObj.multiLevels.slice()
        : [];
      const presentMultiLevels = typeof getPresentStudentLevels === 'function' ? getPresentStudentLevels() : [];
      const quickMultiLevels = (() => {
        if (!isMultiLevelGroup) return [];
        const base = configuredMultiLevels.length > 0
          ? [...new Set([...configuredMultiLevels, ...presentMultiLevels])]
          : (presentMultiLevels.length >= 2 ? presentMultiLevels : ['1', '2', '3', '4', '5', '6']);
        const order = { P: 0, '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6 };
        return base.filter(l => GRADE_LEVEL_LABELS[l]).sort((a, b) => (order[a] ?? 9) - (order[b] ?? 9));
      })();

      matchedStudents.forEach(st => {
        if (!Array.isArray(st.adaptations)) st.adaptations = [];
        const isPrescoStudent = st.gradeLevel === 'P' || activeGroupLevel === 'P';
        const row = document.createElement('div');
        row.dataset.studentId = st.id;
        row.className = 'student-manager-row py-2.5 px-2.5';
        if (!isFiltering) {
          row.addEventListener('dragover', event => {
            event.preventDefault();
            event.dataTransfer.dropEffect = 'move';
            row.classList.add('ring-2', 'ring-indigo-400');
          });
          row.addEventListener('dragleave', () => {
            row.classList.remove('ring-2', 'ring-indigo-400');
          });
          row.addEventListener('drop', event => {
            event.preventDefault();
            const draggedId = event.dataTransfer.getData('text/plain');
            const fromIndex = appState.students.findIndex(student => student.id === draggedId);
            const targetIndex = appState.students.findIndex(student => student.id === st.id);
            if (fromIndex < 0 || targetIndex < 0 || fromIndex === targetIndex) return;

            const [draggedStudent] = appState.students.splice(fromIndex, 1);
            const adjustedTargetIndex = appState.students.findIndex(student => student.id === st.id);
            const dropAfterTarget = event.clientY > row.getBoundingClientRect().top + row.offsetHeight / 2;
            appState.students.splice(adjustedTargetIndex + (dropAfterTarget ? 1 : 0), 0, draggedStudent);
            notifyUpdate('Ordre des élèves mis à jour');
            renderAll();
          });
        }

        const left = document.createElement('div');
        left.className = 'student-row-body space-y-1.5 flex-1 min-w-0';
        const profileRow = document.createElement('div');
        profileRow.className = 'student-row-grid';

        // Colonne 1 : poignée + nom
        const nameCol = document.createElement('div');
        nameCol.className = 'student-col-name flex items-center gap-2 min-w-0';
        const dragHandle = document.createElement('span');
        dragHandle.className = `student-drag-handle text-slate-400 font-bold select-none ${isFiltering ? 'opacity-30 cursor-not-allowed' : 'cursor-grab'}`;
        dragHandle.draggable = !isFiltering;
        dragHandle.textContent = '⠿';
        dragHandle.title = isFiltering ? 'Effacez la recherche pour réorganiser l’ordre' : 'Glisser pour réorganiser les élèves';
        dragHandle.setAttribute('aria-hidden', 'true');
        if (!isFiltering) {
          dragHandle.addEventListener('dragstart', event => {
            event.dataTransfer.setData('text/plain', st.id);
            event.dataTransfer.effectAllowed = 'move';
            dragHandle.style.cursor = 'grabbing';
            row.classList.add('opacity-50');
          });
          dragHandle.addEventListener('dragend', () => {
            dragHandle.style.cursor = '';
            row.classList.remove('opacity-50');
            listEl.querySelectorAll('[data-student-id]').forEach(item => item.classList.remove('ring-2', 'ring-indigo-400'));
          });
        }
        nameCol.appendChild(dragHandle);

        // Lecture d'abord : nom cliquable en texte propre, édition inline à la demande
        if (studentUiState.editingNameId === st.id) {
          const editWrap = document.createElement('div');
          editWrap.className = 'student-name-editor inline-flex flex-wrap items-center gap-1.5';
          const firstNameInput = document.createElement('input');
          const lastNameInput = document.createElement('input');
          firstNameInput.value = typeof st.firstName === 'string' ? st.firstName : st.name;
          lastNameInput.value = typeof st.lastName === 'string' ? st.lastName : '';
          const commitNameEdit = () => {
            const first = firstNameInput.value.trim();
            if (!first) {
              showToast('Le prénom de l’élève ne peut pas être vide.');
              firstNameInput.focus();
              return;
            }
            st.firstName = first;
            st.lastName = lastNameInput.value.trim();
            st.name = [st.firstName, st.lastName].filter(Boolean).join(' ');
            studentUiState.editingNameId = null;
            notifyUpdate(`Nom mis à jour : ${st.name}`);
            renderAll();
          };
          [firstNameInput, lastNameInput].forEach((input, index) => {
            input.type = 'text';
            input.autocomplete = 'off';
            input.spellcheck = false;
            input.placeholder = index ? 'Initiale ou nom' : 'Prénom';
            input.setAttribute('aria-label', index ? 'Initiale ou nom de l’élève' : 'Prénom de l’élève');
            input.className = 'student-name-field px-2.5 py-1 rounded-lg border border-slate-300 text-sm font-bold';
            input.addEventListener('keydown', (e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitNameEdit();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                studentUiState.editingNameId = null;
                renderStudentsView();
              }
            });
            editWrap.appendChild(input);
          });
          const saveNameBtn = document.createElement('button');
          saveNameBtn.type = 'button';
          saveNameBtn.className = 'student-name-save-btn';
          saveNameBtn.textContent = 'OK';
          saveNameBtn.addEventListener('click', commitNameEdit);
          editWrap.appendChild(saveNameBtn);
          nameCol.appendChild(editWrap);
          setTimeout(() => { firstNameInput.focus(); firstNameInput.select(); }, 0);
        } else {
          const nameDisplay = document.createElement('button');
          nameDisplay.type = 'button';
          nameDisplay.className = 'student-name-display';
          nameDisplay.title = 'Cliquer pour renommer cet élève';
          nameDisplay.setAttribute('aria-label', `Renommer ${st.name}`);
          nameDisplay.innerHTML = `<span class="student-name-text">${escapeHtml(st.name)}</span><svg class="student-name-edit-ico no-print" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`;
          nameDisplay.addEventListener('click', () => {
            studentUiState.editingNameId = st.id;
            renderStudentsView();
          });
          nameCol.appendChild(nameDisplay);
        }
        profileRow.appendChild(nameCol);

        // Colonne 2 : Niveau scolaire (#10 sans doublon Préscolaire • Préscolaire, #13 sans select redondant + pilules 1-clic en multi-niveau)
        const levelCol = document.createElement('div');
        levelCol.className = 'student-col-level flex items-center gap-1.5 flex-wrap';
        const cycle = getStudentCycle(st.gradeLevel);
        if (isSingleLevelGroup && st.gradeLevel === activeGroupLevel) {
          const lvlBadge = document.createElement('span');
          lvlBadge.className = 'student-fixed-level-chip';
          if (st.gradeLevel === 'P') {
            const prescoLbl = (typeof PRESCHOOL_VARIANT_LABELS !== 'undefined' && activeGroupPrescoVariant && PRESCHOOL_VARIANT_LABELS[activeGroupPrescoVariant])
              ? PRESCHOOL_VARIANT_LABELS[activeGroupPrescoVariant]
              : 'Préscolaire';
            lvlBadge.textContent = prescoLbl;
          } else {
            lvlBadge.textContent = `${GRADE_LEVEL_LABELS[st.gradeLevel]}${cycle ? ` · ${CYCLE_LABELS[cycle]}` : ''}`;
          }
          levelCol.appendChild(lvlBadge);
        } else if (isMultiLevelGroup && quickMultiLevels.length > 0) {
          const pillsWrap = document.createElement('div');
          pillsWrap.className = 'student-level-pills';
          pillsWrap.setAttribute('role', 'group');
          pillsWrap.setAttribute('aria-label', `Niveau scolaire de ${st.name}`);
          quickMultiLevels.forEach(lvl => {
            const isSel = st.gradeLevel === lvl;
            const pBtn = document.createElement('button');
            pBtn.type = 'button';
            pBtn.dataset.studentLevelPill = lvl;
            pBtn.setAttribute('aria-pressed', String(isSel));
            pBtn.className = `student-level-pill${isSel ? ' is-active' : ''}${!st.gradeLevel ? ' is-unset' : ''}`;
            pBtn.textContent = lvl === 'P' ? 'Présco' : formatShortLevelTag(lvl);
            pBtn.title = GRADE_LEVEL_LABELS[lvl] || lvl;
            pBtn.addEventListener('click', () => {
              if (st.gradeLevel === lvl) return;
              st.gradeLevel = lvl;
              const nextCycle = getStudentCycle(st.gradeLevel);
              notifyUpdate(nextCycle ? `Niveau défini : ${GRADE_LEVEL_LABELS[lvl]} (${CYCLE_LABELS[nextCycle]})` : 'Niveau mis à jour');
              renderAll();
            });
            pillsWrap.appendChild(pBtn);
          });
          levelCol.appendChild(pillsWrap);
          if (cycle && cycle !== 'P') {
            const cycleLabel = document.createElement('span');
            cycleLabel.className = 'text-[11px] text-slate-500 whitespace-nowrap';
            cycleLabel.textContent = CYCLE_LABELS[cycle];
            levelCol.appendChild(cycleLabel);
          }
        } else {
          const gradeSelect = document.createElement('select');
          gradeSelect.setAttribute('aria-label', `Niveau scolaire de ${st.name}`);
          gradeSelect.className = `px-2 py-1 rounded-lg border text-xs font-semibold bg-white ${!st.gradeLevel ? 'border-amber-400 text-amber-900 bg-amber-50' : 'border-slate-300 text-slate-700'}`;
          const unsetOption = document.createElement('option');
          unsetOption.value = '';
          unsetOption.textContent = 'Choisir le niveau';
          gradeSelect.appendChild(unsetOption);
          Object.entries(GRADE_LEVEL_LABELS).sort((a, b) => (a[0] === 'P' ? -1 : b[0] === 'P' ? 1 : 0)).forEach(([level, label]) => {
            if (activeGroupLevel === 'P' && level !== 'P' && level !== '1' && level !== st.gradeLevel) return;
            if (activeGroupLevel === 'accueil' && level === 'P' && level !== st.gradeLevel) return;
            const option = document.createElement('option');
            option.value = level;
            option.textContent = label;
            gradeSelect.appendChild(option);
          });
          gradeSelect.value = st.gradeLevel || '';
          gradeSelect.addEventListener('change', () => {
            st.gradeLevel = gradeSelect.value;
            const nextCycle = getStudentCycle(st.gradeLevel);
            notifyUpdate(nextCycle ? `Grilles adaptées au ${CYCLE_LABELS[nextCycle]}` : 'Niveau non défini');
            renderAll();
          });
          levelCol.appendChild(gradeSelect);
          if (cycle && cycle !== 'P') {
            const cycleLabel = document.createElement('span');
            cycleLabel.className = 'text-[11px] text-slate-500 whitespace-nowrap';
            cycleLabel.textContent = CYCLE_LABELS[cycle];
            levelCol.appendChild(cycleLabel);
          }
        }
        profileRow.appendChild(levelCol);

        // Colonne 3 : Pronom mémorisé sur la fiche élève (#11)
        const pronCol = document.createElement('div');
        pronCol.className = 'student-col-pronoun no-print';
        const pronGroup = document.createElement('div');
        pronGroup.className = 'student-pronoun-pills';
        pronGroup.setAttribute('role', 'group');
        pronGroup.setAttribute('aria-label', `Pronom pour les commentaires de ${st.name}`);
        const currentPronKey = (st.pronoun === 'elle' || st.pronoun === 'prenom_elle')
          ? 'elle'
          : (st.pronoun === 'iel' || st.pronoun === 'prenom_iel')
            ? 'iel'
            : 'il';
        [
          { key: 'il', label: 'Il', val: 'prenom' },
          { key: 'elle', label: 'Elle', val: 'prenom_elle' },
          { key: 'iel', label: 'Iel', val: 'prenom_iel' }
        ].forEach(opt => {
          const isAct = currentPronKey === opt.key;
          const pBtn = document.createElement('button');
          pBtn.type = 'button';
          pBtn.dataset.studentPronoun = opt.key;
          pBtn.setAttribute('aria-pressed', String(isAct));
          pBtn.className = `student-pronoun-pill${isAct ? ' is-active' : ''}`;
          pBtn.textContent = opt.label;
          pBtn.title = `Accorder les commentaires avec « ${opt.label.toLowerCase()} » pour ${st.name}`;
          pBtn.addEventListener('click', () => {
            st.pronoun = opt.val;
            scheduleAppStateSave();
            renderStudentsView();
          });
          pronGroup.appendChild(pBtn);
        });
        pronCol.appendChild(pronGroup);
        profileRow.appendChild(pronCol);

        // Colonne 4 : PI / Modif. (primaire) ou PI / Suivi (préscolaire #17)
        const adaptSummary = getStudentAdaptationSummary(st);
        const hasPia = Boolean(adaptSummary.hasPia);
        const hasModifiedBulletin = !isPrescoStudent && st.adaptations.includes('Bulletin modifié');
        const modCount = adaptSummary.modifiedItems.length;
        const prescoFollowupList = isPrescoStudent
          ? adaptSummary.adaptations.filter(a => a !== 'Plan d’intervention')
          : [];
        const isPiModOpen = studentUiState.modStudentId === st.id;

        const piCol = document.createElement('div');
        piCol.className = 'student-col-pimod no-print';
        const piModBtn = document.createElement('button');
        piModBtn.type = 'button';
        piModBtn.dataset.studentPimodId = st.id;
        piModBtn.className = `student-pimod-btn no-print${hasModifiedBulletin ? ' has-modified' : (hasPia || prescoFollowupList.length > 0) ? ' has-active' : ' is-empty'}`;
        piModBtn.setAttribute('aria-expanded', String(isPiModOpen));
        piModBtn.setAttribute('aria-controls', `student-pimod-${st.id}`);
        piModBtn.title = isPrescoStudent
          ? 'Plan d’intervention ou suivis professionnels (orthophonie, TES, ergothérapie…)'
          : 'Plan d’intervention ou bulletin modifié';
        const piModParts = [];
        if (hasPia) piModParts.push('PI');
        if (isPrescoStudent) {
          if (prescoFollowupList.length === 1) piModParts.push(prescoFollowupList[0]);
          else if (prescoFollowupList.length > 1) piModParts.push(`Suivis (${prescoFollowupList.length})`);
        } else if (hasModifiedBulletin) {
          piModParts.push(modCount > 0 ? `Modif. (${modCount})` : 'Modif.');
        }
        const emptyPiLabel = isPrescoStudent ? 'PI / Suivi' : 'PI / Modif.';
        piModBtn.innerHTML = `<span>${piModParts.length ? escapeHtml(piModParts.join(' · ')) : emptyPiLabel}</span><span class="student-pimod-caret" aria-hidden="true">${isPiModOpen ? '▴' : '▾'}</span>`;
        piModBtn.addEventListener('click', () => {
          if (isPiModOpen) {
            cleanupEmptyModifiedBulletin(st.id);
            studentUiState.modStudentId = null;
          } else {
            if (studentUiState.modStudentId && studentUiState.modStudentId !== st.id) {
              cleanupEmptyModifiedBulletin(studentUiState.modStudentId);
            }
            studentUiState.modStudentId = st.id;
          }
          renderStudentsView();
          [...document.querySelectorAll('[data-student-pimod-id]')]
            .find(btn => btn.dataset.studentPimodId === st.id)
            ?.focus({ preventScroll: true });
        });
        piCol.appendChild(piModBtn);
        profileRow.appendChild(piCol);

        // Colonne 5 : Retirer (aligné à droite dans la même grille)
        const actionsCol = document.createElement('div');
        actionsCol.className = 'student-col-actions no-print';
        if (studentUiState.confirmRemoveId === st.id) {
          const confirmWrap = document.createElement('div');
          confirmWrap.className = 'student-remove-confirm';
          confirmWrap.innerHTML = `<span class="text-xs font-semibold text-rose-900">Retirer ${escapeHtml(st.name)} ?</span>`;
          const cancelBtn = document.createElement('button');
          cancelBtn.type = 'button';
          cancelBtn.className = 'student-remove-cancel';
          cancelBtn.textContent = 'Annuler';
          cancelBtn.addEventListener('click', () => {
            studentUiState.confirmRemoveId = null;
            renderStudentsView();
          });
          const okBtn = document.createElement('button');
          okBtn.type = 'button';
          okBtn.className = 'student-remove-ok';
          okBtn.textContent = 'Confirmer';
          okBtn.addEventListener('click', () => {
            studentUiState.confirmRemoveId = null;
            appState.students = appState.students.filter(s => s.id !== st.id);
            if (appState.selectedStudentId === st.id) {
              appState.selectedStudentId = null;
            }
            Object.values(appState.terms).forEach(term => {
              SUBJECTS_CONFIG.forEach(sub => {
                const subData = term.subjectData[sub.id];
                delete subData.studentRecords[st.id];
                if (subData.currentObsSession) delete subData.currentObsSession.studentDrafts[st.id];
              });
              term.observations = term.observations.filter(observation => observation.studentId !== st.id);
            });
            notifyUpdate(`${st.name} retiré(e) — utilisez Annuler (Ctrl+Z) au besoin`);
            renderAll();
          });
          confirmWrap.append(cancelBtn, okBtn);
          actionsCol.appendChild(confirmWrap);
        } else {
          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'student-remove px-1.5 py-0.5 text-xs font-medium cursor-pointer';
          delBtn.textContent = 'Retirer';
          delBtn.setAttribute('aria-label', `Retirer ${st.name}`);
          delBtn.addEventListener('click', () => {
            studentUiState.confirmRemoveId = st.id;
            renderStudentsView();
          });
          actionsCol.appendChild(delBtn);
        }
        profileRow.appendChild(actionsCol);
        left.appendChild(profileRow);

        // Bandeau compact si suivis préscolaires actifs et panneau refermé (#17)
        if (isPrescoStudent && prescoFollowupList.length > 0 && !isPiModOpen) {
          const compactStrip = document.createElement('button');
          compactStrip.type = 'button';
          compactStrip.className = 'mod-summary-strip';
          compactStrip.title = 'Cliquer pour ajuster le PI ou les suivis';
          compactStrip.innerHTML = `${prescoFollowupList.map(item =>
            `<span class="mod-summary-chip"><strong>${escapeHtml(item)}</strong></span>`
          ).join('')}<span class="mod-summary-edit">Modifier</span>`;
          compactStrip.addEventListener('click', () => {
            studentUiState.modStudentId = st.id;
            renderStudentsView();
          });
          left.appendChild(compactStrip);
        }

        // Bandeau compact si bulletin modifié actif et panneau refermé
        if (hasModifiedBulletin && !isPiModOpen) {
          st.modifiedExpectations = (st.modifiedExpectations && typeof st.modifiedExpectations === 'object') ? st.modifiedExpectations : {};
          const modSummaryList = getStudentModifiedSummaryList(st);
          const compactStrip = document.createElement('button');
          compactStrip.type = 'button';
          compactStrip.id = `modified-expectations-${st.id}`;
          compactStrip.className = 'mod-summary-strip';
          compactStrip.title = 'Cliquer pour choisir ou modifier les matières';
          if (modSummaryList.length) {
            compactStrip.innerHTML = `${modSummaryList.map(item =>
              `<span class="mod-summary-chip"><strong>${escapeHtml(item.label)}</strong> → ${escapeHtml(item.levelLabel)}</span>`
            ).join('')}<span class="mod-summary-edit">Modifier</span>`;
          } else {
            compactStrip.innerHTML = '<span class="mod-summary-placeholder">Aucune matière sélectionnée — cliquer pour préciser</span>';
          }
          compactStrip.addEventListener('click', () => {
            studentUiState.modStudentId = st.id;
            renderStudentsView();
          });
          left.appendChild(compactStrip);
        }

        // Panneau unifié PI / Bulletin modifié (ou PI / Suivi au préscolaire #17) + aide informative
        if (isPiModOpen) {
          const piModPanel = document.createElement('div');
          piModPanel.id = `student-pimod-${st.id}`;
          piModPanel.className = `student-pimod-panel no-print${hasModifiedBulletin ? ' has-mod-grid' : ''}`;

          const topBar = document.createElement('div');
          topBar.className = 'student-pimod-top';

          const togglesWrap = document.createElement('div');
          togglesWrap.className = 'student-pimod-toggles';

          const piaLabel = document.createElement('label');
          piaLabel.className = `student-pimod-check${hasPia ? ' is-on' : ''}`;
          const piaCb = document.createElement('input');
          piaCb.type = 'checkbox';
          piaCb.checked = hasPia;
          piaCb.addEventListener('change', () => {
            const normalized = (st.adaptations || []).map(normalizeAdaptationLabel);
            if (piaCb.checked) {
              st.adaptations = [...new Set([...normalized, 'Plan d’intervention'])];
              notifyUpdate(`Plan d’intervention activé pour ${st.name}`);
            } else {
              st.adaptations = normalized.filter(item => item !== 'Plan d’intervention');
              notifyUpdate(`Plan d’intervention retiré pour ${st.name}`);
            }
            renderAll();
          });
          const piaTxt = document.createElement('span');
          piaTxt.textContent = 'Plan d’intervention (PI)';
          piaLabel.append(piaCb, piaTxt);
          togglesWrap.appendChild(piaLabel);

          if (!isPrescoStudent) {
            const modLabel = document.createElement('label');
            modLabel.className = `student-pimod-check is-mod${hasModifiedBulletin ? ' is-on' : ''}`;
            const modCb = document.createElement('input');
            modCb.type = 'checkbox';
            modCb.checked = hasModifiedBulletin;
            modCb.addEventListener('change', () => {
              if (modCb.checked) {
                if (!st.adaptations.includes('Bulletin modifié')) st.adaptations.push('Bulletin modifié');
                notifyUpdate(`Bulletin modifié activé pour ${st.name} — choisissez les matières ci-dessous`);
              } else {
                st.adaptations = st.adaptations.filter(a => a !== 'Bulletin modifié');
                st.modifiedExpectations = {};
                notifyUpdate(`Bulletin modifié retiré pour ${st.name}`);
              }
              renderAll();
            });
            const modTxt = document.createElement('span');
            modTxt.textContent = 'Bulletin modifié';
            modLabel.append(modCb, modTxt);
            togglesWrap.appendChild(modLabel);
          }

          const rightActions = document.createElement('div');
          rightActions.className = 'student-pimod-actions';

          const infoBtn = document.createElement('button');
          infoBtn.type = 'button';
          infoBtn.className = 'student-pimod-info-btn';
          infoBtn.title = isPrescoStudent
            ? 'Comprendre le plan d’intervention et les suivis au préscolaire'
            : 'Comprendre la différence entre PI, adaptation et bulletin modifié';
          infoBtn.textContent = 'En savoir plus';
          infoBtn.addEventListener('click', () => {
            const helpDlg = document.getElementById('studentDiffHelpDialog');
            if (helpDlg) {
              const primBody = document.getElementById('studentDiffHelpPrimary');
              const prescoBody = document.getElementById('studentDiffHelpPresco');
              const titleEl = document.getElementById('studentDiffHelpTitle');
              if (primBody) primBody.classList.toggle('hidden', isPrescoStudent);
              if (prescoBody) prescoBody.classList.toggle('hidden', !isPrescoStudent);
              if (titleEl) {
                titleEl.textContent = isPrescoStudent
                  ? 'Plan d’intervention (PI) et suivis au préscolaire'
                  : 'Plan d’intervention, adaptation ou bulletin modifié ?';
              }
              helpDlg.showModal();
            }
          });

          const closePiModBtn = document.createElement('button');
          closePiModBtn.type = 'button';
          closePiModBtn.className = 'mod-panel-close';
          closePiModBtn.textContent = 'Fermer';
          closePiModBtn.addEventListener('click', () => {
            cleanupEmptyModifiedBulletin(st.id);
            studentUiState.modStudentId = null;
            renderAll();
          });

          rightActions.append(infoBtn, closePiModBtn);
          topBar.append(togglesWrap, rightActions);
          piModPanel.appendChild(topBar);

          // #17 : Suivis professionnels préscolaires (Orthophonie, TES, Psychoéducation, Ergothérapie + note courte)
          if (isPrescoStudent) {
            const supportBox = document.createElement('div');
            supportBox.className = 'presco-support-panel';
            const supportTitle = document.createElement('div');
            supportTitle.className = 'presco-support-title';
            supportTitle.textContent = 'Suivis professionnels et soutien (optionnel)';
            supportBox.appendChild(supportTitle);

            const presetsWrap = document.createElement('div');
            presetsWrap.className = 'presco-support-presets';
            const presets = typeof PRESCHOOL_SUPPORT_PRESETS !== 'undefined'
              ? PRESCHOOL_SUPPORT_PRESETS
              : ['Orthophonie', 'TES', 'Psychoéducation', 'Ergothérapie'];
            presets.forEach(label => {
              const isChecked = (st.adaptations || []).includes(label);
              const lbl = document.createElement('label');
              lbl.className = `student-pimod-check${isChecked ? ' is-on' : ''}`;
              const cb = document.createElement('input');
              cb.type = 'checkbox';
              cb.checked = isChecked;
              cb.addEventListener('change', () => {
                if (cb.checked) {
                  st.adaptations = [...new Set([...(st.adaptations || []), label])];
                  notifyUpdate(`Suivi « ${label} » ajouté pour ${st.name}`);
                } else {
                  st.adaptations = (st.adaptations || []).filter(item => item !== label);
                  notifyUpdate(`Suivi « ${label} » retiré pour ${st.name}`);
                }
                renderAll();
              });
              const span = document.createElement('span');
              span.textContent = label;
              lbl.append(cb, span);
              presetsWrap.appendChild(lbl);
            });
            supportBox.appendChild(presetsWrap);

            const noteWrap = document.createElement('div');
            noteWrap.className = 'presco-support-note-row';
            const noteInput = document.createElement('input');
            noteInput.type = 'text';
            noteInput.className = 'presco-support-note-input';
            noteInput.placeholder = 'Autre précision de suivi (ex. pictogrammes, période d’accueil)…';
            noteInput.setAttribute('aria-label', `Précision de suivi pour ${st.name}`);
            noteInput.value = st.customAdapt || '';
            noteInput.addEventListener('change', () => {
              st.customAdapt = noteInput.value.trim();
              scheduleAppStateSave();
            });
            noteWrap.appendChild(noteInput);
            supportBox.appendChild(noteWrap);
            piModPanel.appendChild(supportBox);
          }

          left.appendChild(piModPanel);

          if (hasModifiedBulletin) {
            st.modifiedExpectations = (st.modifiedExpectations && typeof st.modifiedExpectations === 'object') ? st.modifiedExpectations : {};
            const modPanel = document.createElement('div');
            modPanel.id = `modified-expectations-${st.id}`;
            modPanel.className = 'mod-panel';

            const panelHead = document.createElement('div');
            panelHead.className = 'mod-panel-head';

            const headCopy = document.createElement('div');
            headCopy.className = 'mod-panel-copy';
            const headTitle = document.createElement('strong');
            headTitle.textContent = 'Attentes modifiées par matière';
            const headSub = document.createElement('span');
            headSub.textContent = st.gradeLevel
              ? `Les grilles d’observation et la synthèse des matières choisies s’ajusteront au niveau sélectionné (niveau régulier : ${GRADE_LEVEL_LABELS[st.gradeLevel]}).`
              : 'Choisissez d’abord le niveau régulier de l’élève ci-dessus, puis le niveau visé pour les matières modifiées.';
            headCopy.append(headTitle, headSub);

            panelHead.append(headCopy);
            modPanel.appendChild(panelHead);

            const modGrid = document.createElement('div');
            modGrid.className = 'mod-subject-grid';

            const groupedDisciplines = [];
            const groupMap = new Map();
            getVisibleSubjectsForContext(SUBJECTS_CONFIG).forEach(s => {
              if (s.prescoOnly || s.isIlss) return;
              const groupKey = s.group || s.id;
              if (!groupMap.has(groupKey)) {
                const entry = {
                  groupKey,
                  label: s.groupLabel || s.tabLabel || s.bulletinLabel || s.shortName,
                  singleResult: Boolean(s.group && s.singleResult),
                  items: []
                };
                groupMap.set(groupKey, entry);
                groupedDisciplines.push(entry);
              }
              const entry = groupMap.get(groupKey);
              if (entry.singleResult) {
                if (!entry.items.length) entry.items.push({ key: s.group, label: entry.label });
              } else {
                entry.items.push({ key: s.id, label: getSubjectContextDisplay(s).partLabel || s.shortName });
              }
            });

            const makeLevelSelect = (currentVal, ariaLabel, includeMixed = false) => {
              const sel = document.createElement('select');
              sel.className = 'mod-subject-select';
              sel.setAttribute('aria-label', ariaLabel);
              if (includeMixed) {
                const optMix = document.createElement('option');
                optMix.value = '__mixed__';
                optMix.textContent = 'Par compétence…';
                optMix.disabled = true;
                sel.appendChild(optMix);
              }
              const optReg = document.createElement('option');
              optReg.value = '';
              optReg.textContent = 'Régulier';
              sel.appendChild(optReg);
              ['1', '2', '3', '4', '5', '6'].forEach(lvl => {
                if (lvl === String(st.gradeLevel)) return;
                const opt = document.createElement('option');
                opt.value = lvl;
                opt.textContent = GRADE_LEVEL_LABELS[lvl];
                sel.appendChild(opt);
              });
              sel.value = currentVal;
              return sel;
            };

            groupedDisciplines.forEach(group => {
              if (group.items.length === 1) {
                const target = group.items[0];
                const itemWrap = document.createElement('label');
                itemWrap.className = 'mod-subject-row';
                const lbl = document.createElement('span');
                lbl.className = 'mod-subject-label';
                lbl.textContent = target.label;
                const currentVal = st.modifiedExpectations[target.key] && st.modifiedExpectations[target.key] !== String(st.gradeLevel)
                  ? String(st.modifiedExpectations[target.key])
                  : '';
                const sel = makeLevelSelect(currentVal, `${target.label} (${st.name})`);
                if (currentVal) itemWrap.classList.add('is-modified');
                sel.addEventListener('change', () => {
                  if (!sel.value || sel.value === String(st.gradeLevel)) {
                    delete st.modifiedExpectations[target.key];
                  } else {
                    st.modifiedExpectations[target.key] = sel.value;
                  }
                  studentUiState.modStudentId = st.id;
                  notifyUpdate(`Attentes mises à jour pour ${st.name} (${target.label})`);
                  renderAll();
                });
                itemWrap.append(lbl, sel);
                modGrid.appendChild(itemWrap);
              } else {
                const vals = group.items.map(it => (st.modifiedExpectations[it.key] && st.modifiedExpectations[it.key] !== String(st.gradeLevel)) ? String(st.modifiedExpectations[it.key]) : '');
                const allSame = vals.every(v => v === vals[0]);
                const anyModified = vals.some(Boolean);
                const expandKey = `${st.id}:${group.groupKey}`;
                const isExpanded = Boolean(studentUiState.expandedModGroups[expandKey] || !allSame);

                const groupCard = document.createElement('div');
                groupCard.className = `mod-discipline-card${anyModified ? ' is-modified' : ''}`;
                const topRow = document.createElement('div');
                topRow.className = 'mod-discipline-head';
                const lbl = document.createElement('span');
                lbl.className = 'mod-subject-label';
                lbl.textContent = group.label;
                const groupSel = makeLevelSelect(allSame ? vals[0] : '__mixed__', `Toute la discipline ${group.label} (${st.name})`, !allSame);
                groupSel.addEventListener('change', () => {
                  if (groupSel.value === '__mixed__') return;
                  group.items.forEach(it => {
                    if (!groupSel.value || groupSel.value === String(st.gradeLevel)) {
                      delete st.modifiedExpectations[it.key];
                    } else {
                      st.modifiedExpectations[it.key] = groupSel.value;
                    }
                  });
                  studentUiState.modStudentId = st.id;
                  notifyUpdate(`Attentes mises à jour pour ${st.name} (${group.label})`);
                  renderAll();
                });
                const detailBtn = document.createElement('button');
                detailBtn.type = 'button';
                detailBtn.className = 'mod-discipline-detail-btn';
                detailBtn.textContent = isExpanded ? 'Masquer détails ▴' : 'Par compétence ▾';
                detailBtn.addEventListener('click', () => {
                  studentUiState.expandedModGroups[expandKey] = !isExpanded;
                  renderStudentsView();
                });
                topRow.append(lbl, groupSel);
                groupCard.append(topRow, detailBtn);

                if (isExpanded) {
                  const subList = document.createElement('div');
                  subList.className = 'mod-discipline-sublist';
                  group.items.forEach(it => {
                    const subRow = document.createElement('label');
                    subRow.className = 'mod-subject-subrow';
                    const subLbl = document.createElement('span');
                    subLbl.className = 'mod-subject-label';
                    subLbl.textContent = it.label;
                    const cur = st.modifiedExpectations[it.key] && st.modifiedExpectations[it.key] !== String(st.gradeLevel) ? String(st.modifiedExpectations[it.key]) : '';
                    const subSel = makeLevelSelect(cur, `${group.label} — ${it.label}`);
                    if (cur) subRow.classList.add('is-modified');
                    subSel.addEventListener('change', () => {
                      if (!subSel.value || subSel.value === String(st.gradeLevel)) delete st.modifiedExpectations[it.key];
                      else st.modifiedExpectations[it.key] = subSel.value;
                      studentUiState.modStudentId = st.id;
                      notifyUpdate(`Attentes mises à jour pour ${st.name} (${it.label})`);
                      renderAll();
                    });
                    subRow.append(subLbl, subSel);
                    subList.appendChild(subRow);
                  });
                  groupCard.appendChild(subList);
                }
                modGrid.appendChild(groupCard);
              }
            });

            modPanel.appendChild(modGrid);
            piModPanel.appendChild(modPanel);
          }
        }

        row.appendChild(left);
        listEl.appendChild(row);
      });
    }


    // -------------------------------------------------------------------------
    // VIEW 5: Bulletin global
    // -------------------------------------------------------------------------
