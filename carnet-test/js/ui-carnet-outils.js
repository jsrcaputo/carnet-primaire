    function hideNewEvalChoicesPopover() {
      const choices = document.getElementById('newEvaluationChoices');
      const btn = document.getElementById('btnNewEvaluation');
      if (!choices || choices.classList.contains('hidden') || choices.classList.contains('is-closing')) return;
      if (btn) btn.setAttribute('aria-expanded', 'false');
      if (isReducedMotionEnabled() || !choices.offsetWidth) {
        choices.classList.add('hidden');
        return;
      }
      // Animation inverse : les choix se replient vers le bouton avant d’être masqués.
      choices.classList.add('is-closing');
      const finish = () => {
        choices.removeEventListener('animationend', finish);
        if (!choices.classList.contains('is-closing')) return;
        choices.classList.remove('is-closing');
        choices.classList.add('hidden');
      };
      choices.addEventListener('animationend', finish);
      setTimeout(finish, 400);
    }

    let mouseBarEl = null;
    function closeMouseBar() {
      if (mouseBarEl) { mouseBarEl.remove(); mouseBarEl = null; }
      document.removeEventListener('mousedown', onMouseBarOutside, true);
      document.removeEventListener('keydown', onMouseBarKey, true);
      window.removeEventListener('scroll', closeMouseBar, true);
    }
    function onMouseBarOutside(e) { if (mouseBarEl && !mouseBarEl.contains(e.target)) closeMouseBar(); }
    function onMouseBarKey(e) { if (e.key === 'Escape') closeMouseBar(); }

    // Petite barre d'options près du curseur; se ferme après un choix, un clic à l'extérieur ou Échap.
    function openMouseBar(x, y, options, current) {
      closeMouseBar();
      closeGradePicker();
      closeCellFlagPicker();
      hideNewEvalChoicesPopover();
      const el = document.createElement('div');
      el.className = 'mouse-bar';
      el.setAttribute('role', 'menu');
      options.forEach(option => {
        const b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('role', 'menuitem');
        b.className = option.id && option.id === current ? 'is-current' : '';
        b.textContent = option.label;
        b.addEventListener('click', () => { closeMouseBar(); option.onPick(); });
        el.appendChild(b);
      });
      el.style.visibility = 'hidden';
      document.body.appendChild(el);
      const w = el.offsetWidth, h = el.offsetHeight, m = 8;
      let left = x + 10, top = y + 12;
      if (left + w + m > window.innerWidth) left = Math.max(m, x - w - 10);
      if (top + h + m > window.innerHeight) top = Math.max(m, y - h - 12);
      el.style.left = Math.min(Math.max(m, left), Math.max(m, window.innerWidth - w - m)) + 'px';
      el.style.top = Math.min(Math.max(m, top), Math.max(m, window.innerHeight - h - m)) + 'px';
      el.style.visibility = '';
      mouseBarEl = el;
      document.addEventListener('mousedown', onMouseBarOutside, true);
      document.addEventListener('keydown', onMouseBarKey, true);
      window.addEventListener('scroll', closeMouseBar, true);
      const first = el.querySelector('button');
      if (first) first.focus({ preventScroll: true });
    }

    let gradePickerEl = null;
    function closeGradePicker() {
      if (gradePickerEl) { gradePickerEl.remove(); gradePickerEl = null; }
      document.removeEventListener('mousedown', onGradePickerOutside, true);
      document.removeEventListener('keydown', onGradePickerKey, true);
      window.removeEventListener('scroll', closeGradePicker, true);
    }
    function onGradePickerOutside(e) {
      if (gradePickerEl && !gradePickerEl.contains(e.target)) closeGradePicker();
    }
    function onGradePickerKey(e) { if (e.key === 'Escape') closeGradePicker(); }

    // Bandeau de cotes cliquables près du curseur; se ferme par un clic dedans ou à l'extérieur.
    function openGradePicker(x, y, { current, autoPct, onPick }) {
      closeGradePicker();
      closeMouseBar();
      closeCellFlagPicker();
      hideNewEvalChoicesPopover();
      const el = document.createElement('div');
      el.className = 'grade-picker';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-label', 'Choisir une note finale');
      const head = document.createElement('div');
      head.className = 'grade-picker-head';
      head.textContent = autoPct !== null && autoPct !== undefined
        ? `Moyenne calculée : ${autoPct} % — Choisir une note finale`
        : 'Choisir une note finale';
      el.appendChild(head);
      const grid = document.createElement('div');
      grid.className = 'grade-picker-grid';
      GRADE_SCALE.forEach(g => {
        const isCurrent = current === g.code;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `grade-picker-btn border ${getBadgeColorClasses(g.code)}${isCurrent ? ' is-current' : ''}`;
        b.setAttribute('aria-pressed', String(isCurrent));
        b.textContent = `${g.code} ${g.pct}`;
        b.title = isCurrent
          ? `${g.code} (${g.pct}%) — cliquer à nouveau pour revenir au calcul automatique`
          : `${g.code} (${g.pct}%)`;
        b.addEventListener('click', () => { closeGradePicker(); onPick(isCurrent ? null : g); });
        grid.appendChild(b);
      });
      el.appendChild(grid);
      const auto = document.createElement('button');
      auto.type = 'button';
      auto.className = 'grade-picker-auto';
      auto.textContent = autoPct !== null && autoPct !== undefined
        ? `Revenir au calcul automatique (${autoPct} %)`
        : 'Revenir au calcul automatique';
      auto.title = 'Revenir au calcul automatique';
      auto.addEventListener('click', () => { closeGradePicker(); onPick(null); });
      el.appendChild(auto);
      el.style.visibility = 'hidden';
      document.body.appendChild(el);
      const w = el.offsetWidth, h = el.offsetHeight, m = 8;
      let left = x + 10, top = y + 12;
      if (left + w + m > window.innerWidth) left = Math.max(m, x - w - 10);
      if (top + h + m > window.innerHeight) top = Math.max(m, y - h - 12);
      left = Math.min(Math.max(m, left), Math.max(m, window.innerWidth - w - m));
      el.style.left = left + 'px';
      el.style.top = top + 'px';
      el.style.visibility = '';
      gradePickerEl = el;
      document.addEventListener('mousedown', onGradePickerOutside, true);
      document.addEventListener('keydown', onGradePickerKey, true);
      window.addEventListener('scroll', closeGradePicker, true);
    }

    // Sélecteur sobre et monochrome de marqueurs rapides sur cellule (AIDE, T+, REP, ABS, SUIVI)
    let cellFlagPickerEl = null;
    function closeCellFlagPicker() {
      if (cellFlagPickerEl) { cellFlagPickerEl.remove(); cellFlagPickerEl = null; }
      document.removeEventListener('mousedown', onCellFlagPickerOutside, true);
      document.removeEventListener('keydown', onCellFlagPickerKey, true);
      window.removeEventListener('scroll', closeCellFlagPicker, true);
    }
    function onCellFlagPickerOutside(e) {
      if (cellFlagPickerEl && !cellFlagPickerEl.contains(e.target)) closeCellFlagPicker();
    }
    function onCellFlagPickerKey(e) { if (e.key === 'Escape') closeCellFlagPicker(); }

    function openCellFlagPicker(x, y, { studentName, assignmentTitle, getStatus, onStatusChange, getFlags, onToggle, onClear }) {
      closeCellFlagPicker();
      closeGradePicker();
      closeMouseBar();
      hideNewEvalChoicesPopover();
      const el = document.createElement('div');
      el.className = 'flag-picker no-print';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-label', 'Marqueurs d’adaptation / soutien');

      const makeItem = (label, badge, hint, isOn, onClick) => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = `flag-picker-item${isOn ? ' is-active' : ''}`;
        item.title = hint;
        item.setAttribute('aria-pressed', String(isOn));
        item.innerHTML = `
            <span class="truncate">${escapeHtml(label)}</span>
            <span class="flag-picker-code">${escapeHtml(badge)}</span>
          `;
        item.addEventListener('click', onClick);
        return item;
      };
      const makeHeading = text => {
        const heading = document.createElement('div');
        heading.className = 'flag-picker-group-title';
        heading.textContent = text;
        return heading;
      };

      const renderContent = () => {
        const activeFlags = getFlags();
        const activeStatus = typeof getStatus === 'function' ? getStatus() : '';
        const hasStatus = typeof onStatusChange === 'function';
        el.innerHTML = '';

        const head = document.createElement('div');
        head.className = 'flag-picker-title';
        const titleSpan = document.createElement('span');
        titleSpan.textContent = 'Statut et soutien de la cellule';
        head.appendChild(titleSpan);
        if (activeFlags.length > 0 || (hasStatus && activeStatus)) {
          const clearBtn = document.createElement('button');
          clearBtn.type = 'button';
          clearBtn.className = 'text-[10px] font-semibold text-slate-500 hover:text-slate-800 underline cursor-pointer normal-case tracking-normal';
          clearBtn.textContent = 'Tout effacer';
          clearBtn.addEventListener('click', () => {
            if (activeFlags.length > 0) onClear();
            if (hasStatus && activeStatus) onStatusChange('');
            renderContent();
          });
          head.appendChild(clearBtn);
        }
        el.appendChild(head);

        const list = document.createElement('div');
        list.className = 'flag-picker-list';
        const leftColumn = document.createElement('div');
        const rightColumn = document.createElement('div');
        list.append(leftColumn, rightColumn);
        const isVisibleFlag = flag => !flag.retired || activeFlags.includes(flag.code);
        const flagItem = flag => makeItem(flag.label, flag.badge, flag.hint, activeFlags.includes(flag.code), () => {
          onToggle(flag.code);
          renderContent();
        });

        // Colonne 1 : Statut de la note (exclu de la moyenne)
        if (hasStatus) {
          leftColumn.appendChild(makeHeading('Statut (exclu de la moyenne)'));
          const statusItem = (code, label, badge, hint) => {
            const isSel = activeStatus === code;
            return makeItem(label, badge, hint + (isSel ? ' — cliquer pour retirer' : ''), isSel, () => {
              onStatusChange(code);
              closeCellFlagPicker();
            });
          };
          leftColumn.appendChild(statusItem('NR', 'Non remis', 'NR', 'Travail non remis temporairement (exclu de la moyenne)'));
          leftColumn.appendChild(statusItem('JUST', 'Absence justifiée', 'JUST', 'Absence motivée ou justifiée (exclue de la moyenne)'));
          leftColumn.appendChild(statusItem('REP', 'En reprise', 'REP', 'Évaluation en reprise (exclue de la moyenne jusqu’au résultat)'));
          leftColumn.appendChild(statusItem('-', 'Exempté', '—', 'Non évalué ou dispensé (exclu de la moyenne)'));
          if (activeStatus) {
            const removeStatusBtn = makeItem('Retirer le statut', '✕', 'Revenir à une case normale', false, () => {
              onStatusChange('');
              closeCellFlagPicker();
            });
            leftColumn.appendChild(removeStatusBtn);
          }
        }

        // Colonne 2 : Conditions, soutien et suivi (n'affecte pas le calcul)
        rightColumn.appendChild(makeHeading('Conditions et soutien (sans effet sur la note)'));
        CELL_FLAGS.filter(f => f.group === 'adaptation' && isVisibleFlag(f)).forEach(f => rightColumn.appendChild(flagItem(f)));
        CELL_FLAGS.filter(f => f.group === 'modification' && isVisibleFlag(f)).forEach(f => rightColumn.appendChild(flagItem(f)));
        CELL_FLAGS.filter(f => f.group === 'autre' && isVisibleFlag(f)).forEach(f => rightColumn.appendChild(flagItem(f)));
        el.appendChild(list);
      };

      renderContent();
      el.style.visibility = 'hidden';
      document.body.appendChild(el);
      const w = el.offsetWidth, h = el.offsetHeight, m = 8;
      let left = x, top = y + 6;
      if (left + w + m > window.innerWidth) left = Math.max(m, window.innerWidth - w - m);
      if (top + h + m > window.innerHeight) top = Math.max(m, y - h - 8);
      left = Math.max(m, left);
      el.style.left = left + 'px';
      el.style.top = top + 'px';
      el.style.visibility = '';
      cellFlagPickerEl = el;
      document.addEventListener('mousedown', onCellFlagPickerOutside, true);
      document.addEventListener('keydown', onCellFlagPickerKey, true);
      window.addEventListener('scroll', closeCellFlagPicker, true);
    }

    // Modale Banque & Assistant de commentaires
    let activeCommentBankContext = null;
    let activeCommentBankCategoryId = '';

    function syncCommentBankPronounControls(mode) {
      const normalized = ['prenom', 'prenom_elle', 'il', 'elle'].includes(mode) ? mode : 'prenom';
      const isFem = normalized === 'elle' || normalized === 'prenom_elle';
      const useName = normalized === 'prenom' || normalized === 'prenom_elle';
      const select = document.getElementById('cbPronounSelect');
      if (select && select.value !== normalized) select.value = normalized;
      document.querySelectorAll('#modalCommentBank [data-cb-gender]').forEach(btn => {
        const active = btn.getAttribute('data-cb-gender') === (isFem ? 'elle' : 'il');
        btn.setAttribute('aria-pressed', String(active));
        btn.classList.toggle('is-active', active);
      });
      const firstNameCb = document.getElementById('cbUseFirstName');
      if (firstNameCb) firstNameCb.checked = useName;
    }

    function hideCommentBankConfirmBar() {
      const bar = document.getElementById('cbInlineConfirmBar');
      if (bar) {
        bar.classList.add('hidden');
        bar.replaceChildren();
      }
    }

    function updateCommentBankCharCount() {
      const area = document.getElementById('cbTextarea');
      const countEl = document.getElementById('cbCharCount');
      if (area && countEl) {
        countEl.textContent = `${area.value.length} caract.`;
      }
    }

    function convertCommentBankTextForPronoun(prevMode, nextMode) {
      if (!activeCommentBankContext || prevMode === nextMode) return;
      const st = appState.students.find(s => s.id === activeCommentBankContext.studentId);
      const area = document.getElementById('cbTextarea');
      if (!st || !area || !area.value.trim()) return;
      const firstName = extractStudentFirstName(st);
      const nextFem = nextMode === 'elle' || nextMode === 'prenom_elle';
      const nextPron = nextFem ? 'elle' : 'il';
      const wantName = nextMode === 'prenom' || nextMode === 'prenom_elle';
      const categories = getCommentBankCategories(st, activeCommentBankContext.subjectId);
      let text = area.value;
      let usedFirstName = false;
      categories.flatMap(c => c.phrases).forEach(raw => {
        const variants = [
          personalizeSingleSentence(raw, firstName, 'il', true),
          personalizeSingleSentence(raw, firstName, 'il', false),
          personalizeSingleSentence(raw, firstName, 'elle', true),
          personalizeSingleSentence(raw, firstName, 'elle', false)
        ];
        const matched = variants.find(v => v && text.includes(v));
        if (!matched) return;
        const target = personalizeSingleSentence(raw, firstName, nextPron, wantName && !usedFirstName);
        if (wantName && !usedFirstName && target.includes(firstName)) usedFirstName = true;
        text = text.replace(matched, target);
      });
      area.value = text;
      updateCommentBankCharCount();
    }

    function renderCommentBankPhrases() {
      if (!activeCommentBankContext) return;
      const st = appState.students.find(s => s.id === activeCommentBankContext.studentId);
      if (!st) return;
      const modeSelect = document.getElementById('cbPronounSelect');
      const mode = (modeSelect && modeSelect.value) || st.pronoun || 'prenom';
      const listEl = document.getElementById('cbPhraseList');
      const tabsEl = document.getElementById('cbCategoryTabs');
      const area = document.getElementById('cbTextarea');
      if (!listEl || !area) return;
      listEl.innerHTML = '';
      const firstName = extractStudentFirstName(st);
      const isFem = mode === 'elle' || mode === 'prenom_elle';
      const pron = isFem ? 'elle' : 'il';
      const currentTextNow = area.value.trim();
      const rawCategories = getCommentBankCategories(st, activeCommentBankContext.subjectId);
      const isTransversalPhrase = raw => /^Pour (?:organiser son travail|communiquer|exercer son jugement critique|travailler en équipe)\b/i.test(String(raw || '').trim());
      const forcesCat = rawCategories.find(c => c.id === 'forces');
      const defisCat = rawCategories.find(c => c.id === 'defis');
      const stratCat = rawCategories.find(c => c.id === 'strategies');
      const bilanCat = rawCategories.find(c => c.id === 'bilan');

      const tabGroups = [];
      if (forcesCat || defisCat) {
        const allForces = (forcesCat && Array.isArray(forcesCat.phrases)) ? forcesCat.phrases : [];
        const allDefis = (defisCat && Array.isArray(defisCat.phrases)) ? defisCat.phrases : [];
        const discForces = allForces.filter(p => !isTransversalPhrase(p));
        const discDefis = allDefis.filter(p => !isTransversalPhrase(p));
        const transForces = allForces.filter(isTransversalPhrase);
        const transDefis = allDefis.filter(isTransversalPhrase);

        if ((discForces.length || discDefis.length) && (transForces.length || transDefis.length)) {
          tabGroups.push({
            id: 'discipline',
            label: 'Compétence de la matière',
            columns: [
              { id: 'disc_forces', label: forcesCat ? forcesCat.label.replace(/ & /g, ' et ') : 'Forces', phrases: discForces },
              { id: 'disc_defis', label: defisCat ? defisCat.label.replace(/ & /g, ' et ') : 'Défis', phrases: discDefis }
            ].filter(col => col.phrases.length > 0)
          });
          tabGroups.push({
            id: 'transversal',
            label: 'Compétences transversales',
            columns: [
              { id: 'trans_forces', label: 'Forces', phrases: transForces },
              { id: 'trans_defis', label: 'Défis', phrases: transDefis }
            ].filter(col => col.phrases.length > 0)
          });
        } else {
          tabGroups.push({
            id: 'forces_defis',
            label: 'Forces et défis',
            columns: [
              { id: 'all_forces', label: forcesCat ? forcesCat.label.replace(/ & /g, ' et ') : 'Forces', phrases: allForces },
              { id: 'all_defis', label: defisCat ? defisCat.label.replace(/ & /g, ' et ') : 'Défis', phrases: allDefis }
            ].filter(col => col.phrases.length > 0)
          });
        }
      }
      if ((stratCat && stratCat.phrases.length) || (bilanCat && bilanCat.phrases.length)) {
        tabGroups.push({
          id: 'strategies_bilan',
          label: 'Stratégies et bilan',
          columns: [
            { id: 'strat', label: stratCat ? stratCat.label.replace(/ & /g, ' et ') : 'Stratégies et soutien', phrases: stratCat ? stratCat.phrases : [] },
            { id: 'bilan', label: bilanCat ? bilanCat.label.replace(/ & /g, ' et ') : 'Bilan', phrases: bilanCat ? bilanCat.phrases : [] }
          ].filter(col => col.phrases.length > 0)
        });
      }
      rawCategories.filter(c => !['forces', 'defis', 'strategies', 'bilan'].includes(c.id)).forEach(extra => {
        if (!extra.phrases || !extra.phrases.length) return;
        tabGroups.push({
          id: extra.id,
          label: extra.label.replace(/ & /g, ' et '),
          columns: [{ id: extra.id, label: extra.label.replace(/ & /g, ' et '), phrases: extra.phrases }]
        });
      });

      const getPhraseVariants = (raw) => [
        personalizeSingleSentence(raw, firstName, 'il', true),
        personalizeSingleSentence(raw, firstName, 'il', false),
        personalizeSingleSentence(raw, firstName, 'elle', true),
        personalizeSingleSentence(raw, firstName, 'elle', false)
      ];

      const findMatchedVariant = (text, raw) => {
        if (!text) return null;
        const variants = getPhraseVariants(raw);
        return variants.find(v => v && text.includes(v)) || null;
      };

      if (!tabGroups.some(t => t.id === activeCommentBankCategoryId)) {
        activeCommentBankCategoryId = tabGroups[0] ? tabGroups[0].id : '';
      }

      if (tabsEl) {
        tabsEl.replaceChildren();
        tabsEl.classList.toggle('hidden', tabGroups.length <= 1);
        tabGroups.forEach(group => {
          const allGroupPhrases = group.columns.flatMap(col => col.phrases);
          const pickedCount = allGroupPhrases.filter(raw => Boolean(findMatchedVariant(currentTextNow, raw))).length;
          const isActive = group.id === activeCommentBankCategoryId;
          const tabBtn = document.createElement('button');
          tabBtn.type = 'button';
          tabBtn.role = 'tab';
          tabBtn.className = `cb-category-tab${isActive ? ' is-active' : ''}`;
          tabBtn.setAttribute('aria-selected', String(isActive));
          const labelSpan = document.createElement('span');
          labelSpan.textContent = group.label;
          tabBtn.appendChild(labelSpan);
          if (pickedCount > 0) {
            const countBadge = document.createElement('span');
            countBadge.className = 'cb-category-count';
            countBadge.textContent = String(pickedCount);
            tabBtn.appendChild(countBadge);
          }
          tabBtn.addEventListener('click', () => {
            activeCommentBankCategoryId = group.id;
            renderCommentBankPhrases();
            listEl.scrollTop = 0;
          });
          tabsEl.appendChild(tabBtn);
        });
      }

      const activeGroup = tabGroups.find(t => t.id === activeCommentBankCategoryId) || tabGroups[0];
      const visibleColumns = activeGroup ? activeGroup.columns : [];
      const allRawFlat = rawCategories.flatMap(c => c.phrases || []);

      visibleColumns.forEach(col => {
        const column = document.createElement('fieldset');
        column.className = 'qo-choice-column';
        const legend = document.createElement('legend');
        legend.textContent = col.label;
        column.appendChild(legend);
        col.phrases.forEach((rawPhrase, index) => {
          const previewWithPronoun = personalizeSingleSentence(rawPhrase, firstName, pron, false);
          const previewWithName = personalizeSingleSentence(rawPhrase, firstName, pron, mode === 'prenom' || mode === 'prenom_elle');
          const matchedNow = findMatchedVariant(currentTextNow, rawPhrase);
          const isAlreadyInText = Boolean(matchedNow);

          const choice = document.createElement('label');
          choice.className = 'qo-choice';
          const checkbox = document.createElement('input');
          checkbox.type = 'checkbox';
          checkbox.id = `cb-${col.id}-${index}`;
          checkbox.checked = isAlreadyInText;
          choice.appendChild(checkbox);
          choice.insertAdjacentHTML('beforeend', `
            <span>${escapeHtml(previewWithName)}</span>
          `);
          checkbox.addEventListener('change', () => {
            hideCommentBankConfirmBar();
            const scrollTop = listEl.scrollTop;
            const checkboxId = checkbox.id;
            const textNow = area.value.trim();
            const existingMatch = findMatchedVariant(textNow, rawPhrase);
            if (existingMatch) {
              let nextText = textNow.replace(existingMatch, '').replace(/\s{2,}/g, ' ').trim();
              if (nextText && (mode === 'prenom' || mode === 'prenom_elle') && !nextText.toLowerCase().includes(firstName.toLowerCase())) {
                for (const candidateRaw of allRawFlat) {
                  const pronVar = personalizeSingleSentence(candidateRaw, firstName, pron, false);
                  if (pronVar && nextText.startsWith(pronVar)) {
                    const nameVar = personalizeSingleSentence(candidateRaw, firstName, pron, true);
                    nextText = nameVar + nextText.slice(pronVar.length);
                    break;
                  }
                }
              }
              area.value = nextText;
            } else {
              const alreadyHasFirstName = textNow.length > 0 && textNow.toLowerCase().includes(firstName.toLowerCase());
              const useNameNow = (mode === 'prenom' || mode === 'prenom_elle') && !alreadyHasFirstName && textNow.length === 0;
              const sentenceToInsert = useNameNow ? previewWithName : previewWithPronoun;
              area.value = textNow ? `${textNow} ${sentenceToInsert}` : sentenceToInsert;
            }
            updateCommentBankCharCount();
            renderCommentBankPhrases();
            listEl.scrollTop = scrollTop;
            document.getElementById(checkboxId)?.focus({ preventScroll: true });
          });
          column.appendChild(choice);
        });
        listEl.appendChild(column);
      });
    }

    function openCommentBankModal(studentId, subjectId, termId) {
      const st = appState.students.find(s => s.id === studentId);
      const sub = SUBJECTS_CONFIG.find(s => s.id === subjectId) || getCurrentSubjectConfig();
      if (!st || !sub) return;
      const tId = String(termId || appState.activeTerm);
      const subData = appState.terms[tId].subjectData[sub.id];
      const rec = subData.studentRecords[st.id];
      const isIlss = Boolean(sub.isIlss);
      const sum = isIlss ? null : computeStudentSubjectSummary(tId, sub.id, st.id);
      const ilssFinal = isIlss && typeof getIlssFinalJudgment === 'function'
        ? getIlssFinalJudgment(sub, tId, st)
        : null;

      activeCommentBankContext = { studentId: st.id, subjectId: sub.id, termId: tId };
      const modal = document.getElementById('modalCommentBank');
      const subtitle = document.getElementById('cbModalSubtitle');
      const modeSelect = document.getElementById('cbPronounSelect');
      const area = document.getElementById('cbTextarea');
      if (!modal || !area) return;

      if (subtitle) {
        const preschool = getStudentCycle(st.gradeLevel) === 'P';
        const feedbackOnly = getStudentCycle(st.gradeLevel) === 1 && ['sciences', 'social'].includes(getPrimaryCommentSubjectKey(sub));
        const gradeInfo = isIlss
          ? (typeof accueilLabel === 'function' ? accueilLabel(ilssFinal) : 'Suivi ILSS par palier et cote')
          : preschool ? 'Constat de développement à porter par l’enseignante ou l’enseignant'
          : feedbackOnly ? 'Aucun résultat disciplinaire au 1er cycle'
          : sum.finalPct !== null ? `${sum.finalLetter} (${sum.finalPct} %)` : 'Aucune note finale';
        subtitle.textContent = `${st.name} · ${sub.shortName} · Étape ${tId} · Résultat : ${gradeInfo}`;
      }
      const guidance = document.getElementById('cbBankGuidance');
      if (guidance) {
        guidance.textContent = isIlss
          ? 'Accueil (ILSS) : commentaires qualitatifs selon le palier et les observations, sans conversion en pourcentage.'
          : getStudentCycle(st.gradeLevel) === 'P'
            ? 'Choisissez les constats selon vos observations, sans conversion de pourcentage. La synthèse reprend les éléments observés, sans porter de constat global; elle reste vide en l’absence de traces qualitatives. Pour les enfants de 4 ans, vérifiez les défis dans la source CSSDD (surlignage non repris).'
            : getStudentCycle(st.gradeLevel) === 1 && ['sciences', 'social'].includes(getPrimaryCommentSubjectKey(sub))
              ? 'Aucun résultat disciplinaire en science et technologie ni en univers social au 1er cycle. Seules les observations transversales sont proposées ici; aucune synthèse disciplinaire n’est produite.'
              : 'Formulations locales à adapter aux apprentissages travaillés. Les observations transversales et les éléments de rétroaction (stratégies, validation, retour réflexif) ne constituent pas des résultats distincts et ne modifient pas les notes.';
      }
      const initMode = st.pronoun || 'prenom';
      if (modeSelect) {
        modeSelect.value = initMode;
      }
      syncCommentBankPronounControls(initMode);
      activeCommentBankCategoryId = '';
      hideCommentBankConfirmBar();
      const guidanceDetails = modal.querySelector('.cb-guidance-details');
      if (guidanceDetails) guidanceDetails.open = false;
      area.value = isIlss
        ? (st.ilssByTerm?.[tId]?.judgments?.[sub.ilssCompetency]?.comment || '')
        : ((rec && rec.comment) || '');
      updateCommentBankCharCount();
      renderCommentBankPhrases();

      modal.classList.remove('hidden');
      modal.classList.add('flex');
      document.getElementById('cbPhraseList').scrollTop = 0;
      setTimeout(() => area.focus(), 40);
    }

    function closeCommentBankModal() {
      const modal = document.getElementById('modalCommentBank');
      if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
      }
      activeCommentBankContext = null;
    }

    function updateWeightIndicatorsUI(totalW, valid100, hasWorks, subDataOverride) {
      const warnBanner = document.getElementById('weightWarningBanner');
      const btnWeight = document.getElementById('btnWeightMode');
      const subData = subDataOverride || (getActiveTermData().subjectData[appState.activeSubjectId]);
      const presentLevels = getPresentStudentLevels();
      const isMulti = presentLevels.length > 1;

      if (!hasWorks) {
        if (warnBanner) warnBanner.classList.add('hidden');
        if (btnWeight) btnWeight.classList.remove('is-weight-error');
        return;
      }

      const isEditingCalm = typeof weightMode !== 'undefined' && weightMode;
      if (btnWeight) btnWeight.classList.toggle('is-weight-error', !valid100 && !isEditingCalm);
      if (warnBanner) warnBanner.classList.toggle('is-weight-calm', isEditingCalm);

      const fixBtnHtml = ' <button type="button" class="weight-fix-btn" data-rebalance-100="1">Ajuster à 100 %</button>';
      const bindFixBtn = () => {
        if (!warnBanner) return;
        const fixBtn = warnBanner.querySelector('[data-rebalance-100]');
        if (!fixBtn) return;
        fixBtn.addEventListener('click', () => {
          const targetData = subData || (getActiveTermData().subjectData[appState.activeSubjectId]);
          if (!targetData) return;
          rebalanceWeightsTo100(targetData, { forceAll: true });
          notifyUpdate('Pondérations ajustées automatiquement à 100 %');
          renderAll();
        });
      };

      if (isMulti && subData) {
        const levelBreakdown = presentLevels.map(lvl => {
          const count = subData.assignments.filter(a => isAssignmentForLevel(a, lvl)).length;
          const tot = getTotalAssignmentWeightsForLevel(subData, lvl);
          const ok = count === 0 || Math.abs(tot - 100) <= 0.15;
          return { lvl, label: GRADE_LEVEL_LABELS[lvl], short: formatShortLevelTag(lvl), count, tot, ok };
        });

        if (warnBanner) {
          if (!valid100) {
            warnBanner.classList.remove('hidden');
            warnBanner.innerHTML = `<span>Total actuel : ${levelBreakdown.map(b => `${escapeHtml(b.short)} : <strong>${b.tot} %</strong>${b.ok ? ' ✓' : ''}`).join(' · ')}</span>${fixBtnHtml}`;
            bindFixBtn();
          } else {
            warnBanner.classList.add('hidden');
          }
        }

      } else {
        if (warnBanner) {
          const dispTotal = Math.round(Number(totalW) || 0);
          warnBanner.innerHTML = `<span>Total actuel : <span id="weightTotalVal">${escapeHtml(String(dispTotal))}</span> % / 100 %</span>${fixBtnHtml}`;
          if (!valid100) {
            warnBanner.classList.remove('hidden');
            bindFixBtn();
          } else {
            warnBanner.classList.add('hidden');
          }
        }
      }
    }

    function updateGradebookRowSummaryOnly() {
      const sub = getCurrentSubjectConfig();
      const allFinalPcts = [];
      const pctsByLevel = {};
      const presentLevels = getPresentStudentLevels();
      const isMulti = presentLevels.length > 1;
      const activeLvlFilter = isMulti ? ensureValidGbLevelFilter() : 'ALL';

      appState.students.forEach(st => {
        const summary = computeStudentSubjectSummary(appState.activeTerm, sub.id, st.id);
        if (summary.finalPct !== null) {
          allFinalPcts.push(summary.finalPct);
          const lvl = String(st.gradeLevel || '');
          if (lvl) {
            if (!pctsByLevel[lvl]) pctsByLevel[lvl] = [];
            pctsByLevel[lvl].push(summary.finalPct);
          }
        }
        const avgCell = document.getElementById(`cell_avg_${st.id}`);
        if (avgCell) {
          avgCell.innerHTML = renderAssignmentAverage(summary);
        }
        const finalBadge = document.getElementById(`cell_final_badge_${st.id}`);
        if (finalBadge) {
          const recNow = appState.terms[appState.activeTerm].subjectData[sub.id].studentRecords[st.id];
          const isAdj = recNow && recNow.finalJudgmentOverride !== '';
          finalBadge.className = `final-grade-btn final-grade-btn--unified px-2.5 py-1 rounded-lg border text-xs font-extrabold whitespace-nowrap cursor-pointer ${getBadgeColorClasses(summary.finalLetter)}`;
          finalBadge.textContent = summary.finalPct !== null
            ? `${summary.finalLetter} · ${summary.finalPct} %${isAdj ? '*' : ''}`
            : 'Choisir';
          finalBadge.title = isAdj
            ? `Note finale ajustée manuellement${summary.autoCombinedPct !== null ? ` (calcul auto : ${summary.autoCombinedPct} %)` : ''} — cliquer pour modifier`
            : 'Cliquer pour ajuster la note finale';
        }
      });
      const kpiAvg = document.getElementById('kpiClassAverage');
      if (kpiAvg) {
        const targetList = (isMulti && activeLvlFilter !== 'ALL')
          ? (pctsByLevel[activeLvlFilter] || [])
          : allFinalPcts;
        if (targetList.length > 0) {
          const avg = Math.round(targetList.reduce((a, b) => a + b, 0) / targetList.length);
          kpiAvg.textContent = `${avg}% (${pctToClosestGradeCode(avg)})${isMulti && activeLvlFilter !== 'ALL' ? ` · ${formatShortLevelTag(activeLvlFilter)}` : ''}`;
        } else {
          kpiAvg.textContent = '—';
        }
      }
    }

    // -------------------------------------------------------------------------
    // VIEW 2: BARÈME ÉCOLE (1 SEULE CASE PAR RANGÉE !)
    // -------------------------------------------------------------------------
