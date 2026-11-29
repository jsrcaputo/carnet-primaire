    function restoreRubricFocus(tbody, key) {
      const button = Array.from(tbody.querySelectorAll('.rubric-stmt-btn'))
        .find(item => item.dataset.rubricKey === key);
      if (button) button.focus({ preventScroll: true });
    }

    const baremeNavUiState = { rosterOpen: false, wired: false };

    function renderBaremeView() {
      const sub = getCurrentSubjectConfig();
      const termData = getActiveTermData();
      const subData = termData.subjectData[sub.id];
      if (!appState.students.some(s => s.id === appState.selectedStudentId) && appState.students.length > 0) {
        appState.selectedStudentId = appState.students[0].id;
      }
      const st = appState.students.find(s => s.id === appState.selectedStudentId) || null;

      if (!baremeNavUiState.wired) {
        baremeNavUiState.wired = true;
        document.getElementById('btnBaremePrevStudent')?.addEventListener('click', () => {
          const idx = appState.students.findIndex(s => s.id === appState.selectedStudentId);
          if (idx > 0) {
            appState.selectedStudentId = appState.students[idx - 1].id;
            renderBaremeView();
          }
        });
        document.getElementById('btnBaremeNextStudent')?.addEventListener('click', () => {
          const idx = appState.students.findIndex(s => s.id === appState.selectedStudentId);
          if (idx >= 0 && idx < appState.students.length - 1) {
            appState.selectedStudentId = appState.students[idx + 1].id;
            renderBaremeView();
          }
        });
        document.getElementById('btnBaremeToggleRoster')?.addEventListener('click', () => {
          baremeNavUiState.rosterOpen = !baremeNavUiState.rosterOpen;
          renderBaremeView();
        });
      }

      const displaySub = getSubjectContextDisplay(sub);
      document.getElementById('baremeSubjectLabel').textContent =
        `${displaySub.shortName}${displaySub.officialWeightLabel ? ` — ${displaySub.officialWeightLabel}` : ''} (Étape ${appState.activeTerm})`;
      document.getElementById('baremeCurrentStudentName').textContent = st ? st.name : 'Aucun élève';

      let evaluatedCount = 0;
      const pillsContainer = document.getElementById('baremeStudentPills');
      pillsContainer.innerHTML = '';
      appState.students.forEach(student => {
        const stuRec = subData.studentRecords[student.id];
        const stuRes = computeMajorityFromChecked(
          stuRec.baremeChecked,
          stuRec.baremeOverrideCode,
          BAREME_ECOLE_ROWS.length
        );
        if (stuRes.hasFinalGrade || stuRes.hasData) evaluatedCount += 1;
        const isSel = Boolean(st && student.id === st.id);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute('aria-pressed', String(isSel));
        btn.className = isSel
          ? 'px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-900 text-white shadow-xs flex items-center gap-1 cursor-pointer'
          : 'px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center gap-1 cursor-pointer';
        btn.innerHTML = `
          <span>${escapeHtml(student.name)}</span>
          ${stuRes.hasFinalGrade
            ? `<span class="bareme-student-grade px-1.5 py-0.2 rounded border text-[10px] ${getBadgeColorClasses(stuRes.code)}">${stuRes.code}${stuRec.baremeOverrideCode ? '*' : ''}</span>`
            : stuRes.hasData
              ? `<span class="px-1.5 py-0.2 rounded text-[10px] bg-amber-100 text-amber-900">${stuRes.total}/${BAREME_ECOLE_ROWS.length}</span>`
              : ''}
        `;
        btn.addEventListener('click', () => {
          appState.selectedStudentId = student.id;
          baremeNavUiState.rosterOpen = false;
          renderBaremeView();
        });
        pillsContainer.appendChild(btn);
      });

      const activeIdx = st ? appState.students.findIndex(s => s.id === st.id) : -1;
      const prevBtn = document.getElementById('btnBaremePrevStudent');
      const nextBtn = document.getElementById('btnBaremeNextStudent');
      const nameEl = document.getElementById('baremeNavStudentName');
      const metaEl = document.getElementById('baremeNavStudentMeta');
      const statusEl = document.getElementById('baremeNavStudentStatus');
      const counterEl = document.getElementById('baremeEvaluatedCounter');
      const fillEl = document.getElementById('baremeProgressFill');
      const toggleRosterBtn = document.getElementById('btnBaremeToggleRoster');
      const rosterBox = document.getElementById('baremeStudentBox');
      if (prevBtn) prevBtn.disabled = activeIdx <= 0;
      if (nextBtn) nextBtn.disabled = activeIdx < 0 || activeIdx >= appState.students.length - 1;
      if (nameEl) nameEl.textContent = st ? st.name : 'Aucun élève';
      if (metaEl) metaEl.textContent = st ? `Élève ${activeIdx + 1} sur ${appState.students.length}` : '';
      if (counterEl) counterEl.textContent = `${evaluatedCount}/${appState.students.length} évalué(s)`;
      if (fillEl) fillEl.style.width = `${appState.students.length ? Math.round((evaluatedCount / appState.students.length) * 100) : 0}%`;
      if (toggleRosterBtn) toggleRosterBtn.setAttribute('aria-expanded', String(baremeNavUiState.rosterOpen));
      if (rosterBox) rosterBox.classList.toggle('hidden', !baremeNavUiState.rosterOpen);

      if (!st) {
        if (statusEl) statusEl.classList.add('hidden');
        document.getElementById('btnApplyBaremeToFinal')?.classList.add('hidden');
        ['A', 'B', 'C', 'D', 'E'].forEach(fam => {
          const el = document.getElementById(`colCountBareme_${fam}`);
          if (el) el.textContent = '0';
        });
        document.getElementById('baremeMajorityExplanation').textContent = appState.students.length
          ? 'Sélectionnez un élève ci-dessus pour remplir les repères.'
          : 'Ajoutez d’abord un élève dans la liste d’élèves.';
        document.getElementById('baremeFineGradeButtons').innerHTML = '';
        document.getElementById('baremeMatrixBody').innerHTML =
          '<tr><td colspan="6" class="p-6 text-center text-sm font-semibold text-slate-600 bg-slate-50">Ajoutez un élève dans votre groupe pour afficher la grille de repères.</td></tr>';
        return;
      }
      const rec = subData.studentRecords[st.id];
      const res = computeMajorityFromChecked(
        rec.baremeChecked,
        rec.baremeOverrideCode,
        BAREME_ECOLE_ROWS.length
      );
      if (statusEl) {
        if (res.hasFinalGrade) {
          statusEl.classList.remove('hidden');
          statusEl.innerHTML = `<span class="px-1.5 py-0.5 rounded border text-[10.5px] font-bold ${getBadgeColorClasses(res.code)}">${res.code} (${res.pct} %)</span>`;
        } else if (res.hasData) {
          statusEl.classList.remove('hidden');
          statusEl.innerHTML = `<span class="px-1.5 py-0.5 rounded text-[10.5px] font-bold bg-amber-100 text-amber-900">${res.total}/${BAREME_ECOLE_ROWS.length} critères</span>`;
        } else {
          statusEl.classList.add('hidden');
        }
      }
      ['A', 'B', 'C', 'D', 'E'].forEach(fam => {
        const el = document.getElementById(`colCountBareme_${fam}`);
        if (el) el.textContent = `${res.counts[fam]}`;
      });

      const expEl = document.getElementById('baremeMajorityExplanation');
      const applyBtn = document.getElementById('btnApplyBaremeToFinal');
      const stuSummary = typeof computeStudentSubjectSummary === 'function'
        ? computeStudentSubjectSummary(appState.activeTerm, sub.id, st.id)
        : null;
      const avgLabel = stuSummary && stuSummary.assignmentsAvg !== null
        ? `${stuSummary.assignmentsAvg} %`
        : 'aucune moyenne';
      if (!res.hasData) {
        expEl.textContent = `Aucun critère coché · Moyenne des travaux : ${avgLabel}`;
      } else if (!res.hasFinalGrade) {
        expEl.textContent = `Cote provisoire : ${res.code} (${res.pct} %) · ${res.total}/${BAREME_ECOLE_ROWS.length} critères · Moyenne des travaux : ${avgLabel}`;
      } else {
        expEl.textContent = `Cote suggérée par les repères : ${res.code} (${res.pct} %)${rec.baremeOverrideCode ? ' (ajustée)' : ''} · Moyenne des travaux : ${avgLabel}`;
      }
      if (applyBtn) {
        const canApply = Boolean(res.hasData && res.code && Number.isFinite(res.pct));
        applyBtn.classList.toggle('hidden', !canApply);
        if (canApply) {
          const alreadyApplied = rec.finalJudgmentOverride !== '' && Number(rec.finalJudgmentOverride) === Number(res.pct);
          applyBtn.classList.toggle('is-applied', alreadyApplied);
          applyBtn.textContent = alreadyApplied
            ? `✓ ${res.code} (${res.pct} %) appliquée comme note finale`
            : `Appliquer ${res.code} (${res.pct} %) comme note finale`;
          applyBtn.onclick = () => {
            rec.finalJudgmentOverride = res.pct;
            notifyUpdate(`Note finale de ${st.name} définie à ${res.code} (${res.pct} %)`);
            renderBaremeView();
            renderGradebookView();
          };
        }
      }

      const fineBtns = document.getElementById('baremeFineGradeButtons');
      fineBtns.innerHTML = '';
      GRADE_SCALE.forEach(g => {
        const isSelected = res.hasFinalGrade && res.code === g.code;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `px-1.5 py-1 rounded text-[11px] font-semibold border cursor-pointer ${getBadgeColorClasses(g.code)}${isSelected ? ' is-selected' : ''}`;
        b.textContent = `${g.code}`;
        b.title = `${g.code} (${g.pct}%)`;
        b.addEventListener('click', () => {
          if (rec.baremeOverrideCode === g.code) rec.baremeOverrideCode = null;
          else rec.baremeOverrideCode = g.code;
          notifyUpdate(`Jugement professionnel de ${st.name} : ${g.code} (${g.pct}%)`);
          renderBaremeView();
          renderGradebookView();
        });
        fineBtns.appendChild(b);
      });

      const tbody = document.getElementById('baremeMatrixBody');
      tbody.innerHTML = '';

      BAREME_ECOLE_ROWS.forEach(row => {
        const tr = document.createElement('tr');
        tr.className = 'border-b border-slate-200 align-top';

        const tdTitle = document.createElement('td');
        tdTitle.className = 'p-2.5 font-bold text-slate-900 bg-slate-50 border border-slate-200 break-words';
        const titleEl = document.createElement('div');
        titleEl.className = 'bareme-row-title';
        titleEl.textContent = row.title.replace(/ & /g, ' et ');
        tdTitle.appendChild(titleEl);
        if (row.subtitle) {
          const subEl = document.createElement('div');
          subEl.className = 'bareme-row-sub';
          subEl.textContent = row.subtitle;
          tdTitle.appendChild(subEl);
        }
        tr.appendChild(tdTitle);

        ['A', 'B', 'C', 'D', 'E'].forEach(fam => {
          const td = document.createElement('td');
          td.className = 'p-1.5 border border-slate-200 space-y-1';
          const statements = row.cells[fam] || [];
          statements.forEach((stmtText, idx) => {
            const key = `${row.id}_${fam}_${idx}`;
            const isChecked = rec.baremeChecked.includes(key);
            const itemBtn = document.createElement('button');
            itemBtn.type = 'button';
            itemBtn.dataset.rubricKey = key;
            itemBtn.setAttribute('aria-pressed', String(isChecked));
            itemBtn.className = `rubric-stmt-btn p-2.5 rounded-lg border text-[13px] leading-snug transition cursor-pointer ${
              isChecked
                ? `stmt-checked-${fam}`
                : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
            }`;
            itemBtn.innerHTML = `
              <span aria-hidden="true" class="rubric-stmt-check mt-0.5 w-4 h-4 rounded-full flex-shrink-0 flex items-center justify-center border ${
                isChecked ? 'bg-slate-900 text-white border-slate-900' : 'border-slate-300 bg-white'
              } text-[10px] font-bold">${isChecked ? '✓' : ''}</span>
              <span class="rubric-stmt-text">${escapeHtml(stmtText)}</span>
            `;
            itemBtn.addEventListener('click', () => {
              const hadFocus = document.activeElement === itemBtn;
              rec.baremeChecked = toggleSingleChoiceInRow(rec.baremeChecked, row.id, key);
              rec.baremeOverrideCode = null;
              scheduleAppStateSave();
              renderBaremeView();
              renderGradebookView();
              if (hadFocus) restoreRubricFocus(tbody, key);
            });
            td.appendChild(itemBtn);
          });
          tr.appendChild(td);
        });

        tbody.appendChild(tr);
      });
    }

    // -------------------------------------------------------------------------
    // Éditeur de trace observable (Modes 1: Grille d’appréciation, 2: Grille pondérée MEQ)
    // -------------------------------------------------------------------------
