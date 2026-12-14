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

    // #2 : Sélecteur natif des 4 constats MEQ au préscolaire (avec note courte optionnelle)
    function openPreschoolConstatPicker(x, y, { title, currentRank, autoRank, note = '', allowNote = false, onPick }) {
      closeGradePicker();
      closeMouseBar();
      closeCellFlagPicker();
      hideNewEvalChoicesPopover();
      const el = document.createElement('div');
      el.className = 'grade-picker presco-constat-picker';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-label', title || 'Choisir un constat MEQ');

      const head = document.createElement('div');
      head.className = 'grade-picker-head';
      head.textContent = title || 'Choisir un constat (MEQ)';
      el.appendChild(head);

      let noteInput = null;
      if (allowNote) {
        noteInput = document.createElement('textarea');
        noteInput.rows = 2;
        noteInput.className = 'presco-picker-note';
        noteInput.placeholder = 'Note d’observation courte (optionnel)…';
        noteInput.value = note || '';
        el.appendChild(noteInput);
      }

      const list = document.createElement('div');
      list.className = 'presco-constat-picker-list';
      const scale = typeof PRESCHOOL_CONSTAT_SCALE !== 'undefined' ? PRESCHOOL_CONSTAT_SCALE : [];
      scale.forEach(c => {
        const isCurrent = currentRank === c.rank;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `presco-constat-option ps-constat-pill ${c.tone}${isCurrent ? ' is-current' : ''}`;
        btn.setAttribute('aria-pressed', String(isCurrent));
        btn.innerHTML = `<strong>${escapeHtml(c.label)}</strong><small>${escapeHtml(c.sub)}</small>`;
        btn.addEventListener('click', () => {
          const enteredNote = noteInput ? noteInput.value : '';
          closeGradePicker();
          onPick(isCurrent && !allowNote ? null : c, enteredNote);
        });
        list.appendChild(btn);
      });
      el.appendChild(list);

      const footer = document.createElement('div');
      footer.className = 'presco-picker-footer';
      if (allowNote) {
        const saveNoteBtn = document.createElement('button');
        saveNoteBtn.type = 'button';
        saveNoteBtn.className = 'grade-picker-auto';
        saveNoteBtn.textContent = 'Enregistrer la note';
        saveNoteBtn.addEventListener('click', () => {
          const picked = currentRank && typeof PRESCHOOL_CONSTAT_BY_RANK !== 'undefined' ? PRESCHOOL_CONSTAT_BY_RANK[currentRank] : null;
          const enteredNote = noteInput ? noteInput.value : '';
          closeGradePicker();
          onPick(picked, enteredNote);
        });
        footer.appendChild(saveNoteBtn);
      }
      const clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.className = 'grade-picker-auto';
      const autoObj = autoRank && typeof PRESCHOOL_CONSTAT_BY_RANK !== 'undefined' ? PRESCHOOL_CONSTAT_BY_RANK[autoRank] : null;
      clearBtn.textContent = allowNote
        ? 'Effacer le constat'
        : (autoObj ? `Revenir à la tendance (${autoObj.short})` : 'Revenir au calcul automatique');
      clearBtn.addEventListener('click', () => {
        closeGradePicker();
        onPick(null, '');
      });
      footer.appendChild(clearBtn);
      el.appendChild(footer);

      el.style.visibility = 'hidden';
      document.body.appendChild(el);
      const w = el.offsetWidth, h = el.offsetHeight, m = 8;
      let left = x + 10, top = y + 12;
      if (left + w + m > window.innerWidth) left = Math.max(m, x - w - 10);
      if (top + h + m > window.innerHeight) top = Math.max(m, y - h - 12);
      el.style.left = Math.min(Math.max(m, left), Math.max(m, window.innerWidth - w - m)) + 'px';
      el.style.top = Math.min(Math.max(m, top), Math.max(m, window.innerHeight - h - m)) + 'px';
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
    const CUSTOM_PHRASES_STORAGE_KEY = 'carnet_notes_custom_phrases_v1';

    function getCustomCommentPhrases() {
      const fromState = Array.isArray(appState && appState.customCommentPhrases)
        ? appState.customCommentPhrases
        : [];
      let fromLocal = [];
      try {
        const raw = typeof localStorage !== 'undefined' && localStorage.getItem(CUSTOM_PHRASES_STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) fromLocal = parsed;
      } catch (_) {}
      const merged = [...new Set([...fromState, ...fromLocal].map(s => String(s || '').trim()).filter(Boolean))];
      if (appState) appState.customCommentPhrases = merged;
      return merged;
    }

    function saveCustomCommentPhrases(list) {
      const clean = [...new Set((Array.isArray(list) ? list : []).map(s => String(s || '').trim()).filter(Boolean))].slice(0, 60);
      if (appState) appState.customCommentPhrases = clean;
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(CUSTOM_PHRASES_STORAGE_KEY, JSON.stringify(clean));
        }
      } catch (_) {}
      if (typeof scheduleAppStateSave === 'function') scheduleAppStateSave();
      return clean;
    }

    function syncCommentBankPronounControls(mode) {
      const normalized = ['prenom', 'prenom_elle', 'prenom_iel', 'il', 'elle', 'iel'].includes(mode) ? mode : 'prenom';
      const gender = (normalized === 'elle' || normalized === 'prenom_elle')
        ? 'elle'
        : (normalized === 'iel' || normalized === 'prenom_iel')
          ? 'iel'
          : 'il';
      const useName = normalized === 'prenom' || normalized === 'prenom_elle' || normalized === 'prenom_iel';
      const select = document.getElementById('cbPronounSelect');
      if (select && select.value !== normalized) select.value = normalized;
      if (typeof document.querySelectorAll === 'function') {
        document.querySelectorAll('#modalCommentBank [data-cb-gender]').forEach(btn => {
          const active = btn.getAttribute('data-cb-gender') === gender;
          btn.setAttribute('aria-pressed', String(active));
          btn.classList.toggle('is-active', active);
        });
      }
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
      if (!st) return;
      // #11 : mémoriser immédiatement le pronom choisi sur la fiche de l'élève
      st.pronoun = nextMode;
      if (typeof scheduleAppStateSave === 'function') scheduleAppStateSave();
      if (!area || !area.value.trim()) return;
      const firstName = extractStudentFirstName(st);
      const nextPron = (nextMode === 'elle' || nextMode === 'prenom_elle')
        ? 'elle'
        : (nextMode === 'iel' || nextMode === 'prenom_iel')
          ? 'iel'
          : 'il';
      const wantName = nextMode === 'prenom' || nextMode === 'prenom_elle' || nextMode === 'prenom_iel';
      const categories = getCommentBankCategories(st, activeCommentBankContext.subjectId);
      const allRaw = [...categories.flatMap(c => c.phrases), ...getCustomCommentPhrases()];
      let text = area.value;
      let usedFirstName = false;
      allRaw.forEach(raw => {
        const variants = [
          personalizeSingleSentence(raw, firstName, 'il', true),
          personalizeSingleSentence(raw, firstName, 'il', false),
          personalizeSingleSentence(raw, firstName, 'elle', true),
          personalizeSingleSentence(raw, firstName, 'elle', false),
          personalizeSingleSentence(raw, firstName, 'iel', true),
          personalizeSingleSentence(raw, firstName, 'iel', false)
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

    function renderCommentBankStudentTraces(st, sub, tId) {
      const box = document.getElementById('cbStudentTracesBox');
      if (!box) return;
      box.replaceChildren();
      const termData = appState.terms && appState.terms[tId];
      const subData = termData && termData.subjectData && termData.subjectData[sub.id];
      const rec = subData && subData.studentRecords && subData.studentRecords[st.id];
      const strengths = new Set();
      const challenges = new Set();
      const notes = [];

      if (subData && rec) {
        (subData.assignments || []).forEach(asg => {
          const meta = rec.scoreMeta && rec.scoreMeta[asg.id];
          if (!meta) return;
          if (Array.isArray(meta.tags)) {
            const grp = groupObservationTags(meta.tags);
            grp.strengths.forEach(t => strengths.add(t));
            grp.challenges.forEach(t => challenges.add(t));
          }
          if (meta.strengths && meta.strengths.trim()) strengths.add(meta.strengths.trim());
          if (meta.challenges && meta.challenges.trim()) challenges.add(meta.challenges.trim());
          if (meta.comment && meta.comment.trim()) {
            notes.push({ label: asg.title || 'Trace', text: meta.comment.trim() });
          }
        });
      }
      // Notes d'observation rapides (#12) pour cet élève et cette matière/étape
      const quickNotes = (termData && Array.isArray(termData.observations) ? termData.observations : [])
        .filter(o => o && o.studentId === st.id && o.subjectId === sub.id && (!o.asgId || o.traceType === 'Note rapide'));
      quickNotes.forEach(qn => {
        if (qn.comment && qn.comment.trim()) {
          const prefix = qn.category === 'force' ? 'Force · ' : qn.category === 'defi' ? 'À soutenir · ' : '';
          notes.push({ label: `${prefix}${qn.date || 'Note rapide'}`, text: qn.comment.trim() });
        }
      });

      const hasAny = strengths.size > 0 || challenges.size > 0 || notes.length > 0;
      box.classList.toggle('hidden', !hasAny);
      if (!hasAny) return;

      const summary = document.createElement('summary');
      summary.className = 'cb-traces-summary';
      const counts = [];
      if (strengths.size) counts.push(`${strengths.size} force${strengths.size > 1 ? 's' : ''}`);
      if (challenges.size) counts.push(`${challenges.size} défi${challenges.size > 1 ? 's' : ''}`);
      if (notes.length) counts.push(`${notes.length} note${notes.length > 1 ? 's' : ''}`);
      summary.textContent = `Rappel de vos observations de l’étape (${counts.join(' · ')})`;
      box.appendChild(summary);

      const body = document.createElement('div');
      body.className = 'cb-traces-body';
      if (strengths.size) {
        const p = document.createElement('div');
        p.className = 'cb-traces-line';
        p.innerHTML = `<strong class="text-emerald-800">Forces :</strong> ${[...strengths].map(t => `<span class="cb-trace-chip is-strength">${escapeHtml(t)}</span>`).join(' ')}`;
        body.appendChild(p);
      }
      if (challenges.size) {
        const p = document.createElement('div');
        p.className = 'cb-traces-line';
        p.innerHTML = `<strong class="text-amber-800">Défis :</strong> ${[...challenges].map(t => `<span class="cb-trace-chip is-challenge">${escapeHtml(t)}</span>`).join(' ')}`;
        body.appendChild(p);
      }
      if (notes.length) {
        const ul = document.createElement('ul');
        ul.className = 'cb-traces-notes';
        notes.slice(0, 6).forEach(n => {
          const li = document.createElement('li');
          li.innerHTML = `<strong>${escapeHtml(n.label)} :</strong> ${escapeHtml(n.text)}`;
          ul.appendChild(li);
        });
        body.appendChild(ul);
      }
      box.appendChild(body);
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
      const pron = (mode === 'elle' || mode === 'prenom_elle')
        ? 'elle'
        : (mode === 'iel' || mode === 'prenom_iel')
          ? 'iel'
          : 'il';
      const wantsFirstName = mode === 'prenom' || mode === 'prenom_elle' || mode === 'prenom_iel';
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

      // #11 : Onglet "Mes phrases" (phrases favorites personnelles)
      const customPhrases = getCustomCommentPhrases();
      tabGroups.push({
        id: 'custom_favorites',
        label: 'Mes phrases',
        isCustomTab: true,
        columns: [{ id: 'custom_fav', label: 'Mes phrases favorites', phrases: customPhrases }]
      });

      const getPhraseVariants = (raw) => [
        personalizeSingleSentence(raw, firstName, 'il', true),
        personalizeSingleSentence(raw, firstName, 'il', false),
        personalizeSingleSentence(raw, firstName, 'elle', true),
        personalizeSingleSentence(raw, firstName, 'elle', false),
        personalizeSingleSentence(raw, firstName, 'iel', true),
        personalizeSingleSentence(raw, firstName, 'iel', false)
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
          tabBtn.dataset.cbTab = group.id;
          tabBtn.className = `cb-category-tab${isActive ? ' is-active' : ''}`;
          tabBtn.setAttribute('aria-selected', String(isActive));
          const labelSpan = document.createElement('span');
          labelSpan.textContent = group.isCustomTab && customPhrases.length
            ? `${group.label} (${customPhrases.length})`
            : group.label;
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
      const allRawFlat = [...rawCategories.flatMap(c => c.phrases || []), ...customPhrases];

      if (activeGroup && activeGroup.isCustomTab) {
        const customBox = document.createElement('div');
        customBox.className = 'cb-custom-phrase-box';
        const formRow = document.createElement('div');
        formRow.className = 'cb-custom-phrase-form';
        const inp = document.createElement('input');
        inp.type = 'text';
        inp.id = 'cbNewCustomPhraseInput';
        inp.className = 'cb-custom-phrase-input';
        inp.placeholder = 'Ex. : L’élève fait preuve de créativité et de soin dans ses réalisations.';
        inp.setAttribute('aria-label', 'Nouvelle phrase favorite');
        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.id = 'btnCbAddCustomPhrase';
        addBtn.className = 'cb-custom-phrase-add';
        addBtn.textContent = '＋ Ajouter';
        const doAdd = () => {
          const val = inp.value.trim();
          if (!val) {
            if (typeof showToast === 'function') showToast('Écrivez d’abord une phrase favorite.');
            inp.focus();
            return;
          }
          saveCustomCommentPhrases([val, ...getCustomCommentPhrases()]);
          if (typeof showToast === 'function') showToast('Phrase ajoutée à « Mes phrases »');
          renderCommentBankPhrases();
        };
        addBtn.addEventListener('click', doAdd);
        inp.addEventListener('keydown', e => {
          if (e.key === 'Enter') {
            e.preventDefault();
            doAdd();
          }
        });
        formRow.append(inp, addBtn);
        const tip = document.createElement('p');
        tip.className = 'cb-custom-phrase-tip';
        tip.textContent = 'Astuce : utilisez « L’élève » ou « Il » pour que la phrase s’accorde automatiquement au prénom et au pronom (Il / Elle / Iel).';
        customBox.append(formRow, tip);
        listEl.appendChild(customBox);
      }

      visibleColumns.forEach(col => {
        const column = document.createElement('fieldset');
        column.className = 'qo-choice-column';
        const legend = document.createElement('legend');
        legend.textContent = col.label;
        column.appendChild(legend);
        if (activeGroup && activeGroup.isCustomTab && col.phrases.length === 0) {
          const empty = document.createElement('p');
          empty.className = 'text-xs text-slate-500 py-2';
          empty.textContent = 'Aucune phrase enregistrée pour l’instant. Ajoutez vos tournures favorites ci-dessus pour les réutiliser d’un élève à l’autre.';
          column.appendChild(empty);
        }
        col.phrases.forEach((rawPhrase, index) => {
          const previewWithPronoun = personalizeSingleSentence(rawPhrase, firstName, pron, false);
          const previewWithName = personalizeSingleSentence(rawPhrase, firstName, pron, wantsFirstName);
          const matchedNow = findMatchedVariant(currentTextNow, rawPhrase);
          const isAlreadyInText = Boolean(matchedNow);

          const choice = document.createElement('label');
          choice.className = `qo-choice${activeGroup && activeGroup.isCustomTab ? ' is-custom-phrase' : ''}`;
          const checkbox = document.createElement('input');
          checkbox.type = 'checkbox';
          checkbox.id = `cb-${col.id}-${index}`;
          checkbox.checked = isAlreadyInText;
          choice.appendChild(checkbox);
          const textSpan = document.createElement('span');
          textSpan.className = 'flex-1';
          textSpan.textContent = previewWithName;
          choice.appendChild(textSpan);
          if (activeGroup && activeGroup.isCustomTab) {
            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'cb-custom-phrase-del';
            delBtn.textContent = '×';
            delBtn.title = 'Supprimer cette phrase favorite';
            delBtn.setAttribute('aria-label', 'Supprimer cette phrase favorite');
            delBtn.addEventListener('click', e => {
              e.preventDefault();
              e.stopPropagation();
              saveCustomCommentPhrases(getCustomCommentPhrases().filter(p => p !== rawPhrase));
              renderCommentBankPhrases();
            });
            choice.appendChild(delBtn);
          }
          checkbox.addEventListener('change', () => {
            hideCommentBankConfirmBar();
            const scrollTop = listEl.scrollTop;
            const checkboxId = checkbox.id;
            const textNow = area.value.trim();
            const existingMatch = findMatchedVariant(textNow, rawPhrase);
            if (existingMatch) {
              let nextText = textNow.replace(existingMatch, '').replace(/\s{2,}/g, ' ').trim();
              if (nextText && wantsFirstName && !nextText.toLowerCase().includes(firstName.toLowerCase())) {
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
              const useNameNow = wantsFirstName && !alreadyHasFirstName && textNow.length === 0;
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
            ? 'Choisissez les constats selon vos observations, sans conversion de pourcentage. La synthèse reprend les éléments observés, sans porter de constat global; elle reste vide en l’absence de traces qualitatives. Adaptez le choix des défis à l’âge et au cheminement de l’enfant (4 ans ou 5 ans).'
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
      renderCommentBankStudentTraces(st, sub, tId);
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
      const isPresco = Boolean(sub && sub.prescoOnly);
      const includeMod = Boolean(typeof prefs !== 'undefined' && prefs && prefs.includeModifiedInAverage);
      const allFinalPcts = [];
      const pctsByLevel = {};
      let excludedModAll = 0;
      const excludedModByLevel = {};
      const presentLevels = getPresentStudentLevels();
      const isMulti = presentLevels.length > 1;
      const activeLvlFilter = isMulti ? ensureValidGbLevelFilter() : 'ALL';

      appState.students.forEach(st => {
        const summary = computeStudentSubjectSummary(appState.activeTerm, sub.id, st.id);
        const isMod = typeof isSubjectModifiedForStudent === 'function' && isSubjectModifiedForStudent(st, sub);
        if (summary.finalPct !== null) {
          const lvl = String(st.gradeLevel || '');
          if (isMod && !includeMod) {
            excludedModAll += 1;
            if (lvl) excludedModByLevel[lvl] = (excludedModByLevel[lvl] || 0) + 1;
          } else {
            allFinalPcts.push(summary.finalPct);
            if (lvl) {
              if (!pctsByLevel[lvl]) pctsByLevel[lvl] = [];
              pctsByLevel[lvl].push(summary.finalPct);
            }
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
          if (isPresco) {
            const finalConstat = typeof getPreschoolConstatFromCodeOrPct === 'function'
              ? getPreschoolConstatFromCodeOrPct(summary.finalPct)
              : null;
            finalBadge.className = `final-grade-btn final-grade-btn--unified px-2.5 py-1 rounded-lg border text-xs font-extrabold whitespace-nowrap cursor-pointer ${finalConstat ? `ps-constat-pill ${finalConstat.tone}` : 'grade-badge grade-badge-neutral'}`;
            finalBadge.textContent = finalConstat
              ? `${finalConstat.short}${isAdj ? '*' : ''}`
              : 'Choisir';
            finalBadge.title = finalConstat
              ? `${finalConstat.label}${isAdj ? ' (choisi manuellement)' : ' (suggéré selon vos traces)'} — cliquer pour choisir le constat`
              : 'Cliquer pour choisir le constat de l’étape (4 constats MEQ)';
          } else {
            finalBadge.className = `final-grade-btn final-grade-btn--unified px-2 py-1 rounded-lg border text-xs font-extrabold whitespace-nowrap cursor-pointer ${getBadgeColorClasses(summary.finalLetter)}`;
            finalBadge.textContent = summary.finalPct !== null
              ? `${summary.finalLetter} · ${summary.finalPct} %${isAdj ? '*' : ''}`
              : 'Choisir';
            finalBadge.title = isAdj
              ? `Note finale ajustée manuellement${summary.autoCombinedPct !== null ? ` (calcul auto : ${summary.autoCombinedPct} %)` : ''} — cliquer pour modifier`
              : 'Cliquer pour ajuster la note finale';
          }
        }
      });
      const kpiAvg = document.getElementById('kpiClassAverage');
      if (kpiAvg) {
        if (isPresco) {
          kpiAvg.textContent = '—';
          return;
        }
        const avgOf = list => Math.round(list.reduce((a, b) => a + b, 0) / list.length);
        if (isMulti && activeLvlFilter === 'ALL') {
          const perLevelParts = presentLevels
            .filter(lvl => pctsByLevel[lvl] && pctsByLevel[lvl].length > 0)
            .map(lvl => `${formatShortLevelTag(lvl)} : ${avgOf(pctsByLevel[lvl])} %`);
          if (perLevelParts.length > 1) {
            kpiAvg.textContent = `${perLevelParts.join(' · ')}${excludedModAll > 0 ? ` (Excluant ${excludedModAll} mod.)` : ''}`;
            kpiAvg.title = excludedModAll > 0
              ? `Moyennes calculées par niveau scolaire, excluant ${excludedModAll} élève${excludedModAll > 1 ? 's' : ''} en bulletin modifié (modifiable dans Options).`
              : 'Moyennes calculées séparément par niveau scolaire.';
          } else if (allFinalPcts.length > 0) {
            const avg = avgOf(allFinalPcts);
            const singleLvl = presentLevels.find(lvl => pctsByLevel[lvl] && pctsByLevel[lvl].length > 0);
            kpiAvg.textContent = `${singleLvl ? `${formatShortLevelTag(singleLvl)} : ` : ''}${avg} % (${pctToClosestGradeCode(avg)})${excludedModAll > 0 ? ` · Excluant ${excludedModAll} mod.` : ''}`;
            kpiAvg.title = excludedModAll > 0
              ? `Excluant ${excludedModAll} élève${excludedModAll > 1 ? 's' : ''} en bulletin modifié (modifiable dans Options).`
              : '';
          } else {
            kpiAvg.textContent = excludedModAll > 0 ? `— (Excluant ${excludedModAll} mod.)` : '—';
            kpiAvg.title = excludedModAll > 0 ? 'Seuls des élèves en bulletin modifié ont une note pour l’instant.' : '';
          }
        } else {
          const targetList = (isMulti && activeLvlFilter !== 'ALL')
            ? (pctsByLevel[activeLvlFilter] || [])
            : allFinalPcts;
          const modExclCount = (isMulti && activeLvlFilter !== 'ALL')
            ? (excludedModByLevel[activeLvlFilter] || 0)
            : excludedModAll;
          if (targetList.length > 0) {
            const avg = avgOf(targetList);
            kpiAvg.textContent = `${avg} % (${pctToClosestGradeCode(avg)})${isMulti && activeLvlFilter !== 'ALL' ? ` · ${formatShortLevelTag(activeLvlFilter)}` : ''}${modExclCount > 0 ? ` · Excluant ${modExclCount} mod.` : ''}`;
            kpiAvg.title = modExclCount > 0
              ? `Moyenne calculée excluant ${modExclCount} élève${modExclCount > 1 ? 's' : ''} en bulletin modifié (modifiable dans Options).`
              : '';
          } else {
            kpiAvg.textContent = modExclCount > 0 ? `— (Excluant ${modExclCount} mod.)` : '—';
            kpiAvg.title = modExclCount > 0 ? 'Seuls des élèves en bulletin modifié ont une note pour l’instant.' : '';
          }
        }
      }
    }

    // -------------------------------------------------------------------------
    // VIEW 2: BARÈME ÉCOLE (1 SEULE CASE PAR RANGÉE !)
    // -------------------------------------------------------------------------
