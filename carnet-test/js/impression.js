    function triggerPrintAfterPaint() {
      window.requestAnimationFrame(() => window.setTimeout(() => window.print(), 0));
    }

    function removePrintArtifacts(ids = []) {
      ids.forEach(id => document.getElementById(id)?.remove());
      const printMeta = document.getElementById('printMeta');
      if (printMeta) printMeta.textContent = '';
    }

    function getPrintMonthKey(dateStr) {
      if (typeof dateStr !== 'string') return '';
      const trimmed = dateStr.trim();
      const match = /^(\d{4}-\d{2})(?:-\d{2})?$/.exec(trimmed);
      return match ? match[1] : '';
    }

    function formatPrintMonthLabel(monthKey) {
      if (!monthKey || !/^\d{4}-\d{2}$/.test(monthKey)) return monthKey || '';
      try {
        const raw = new Date(`${monthKey}-15T12:00:00`).toLocaleDateString('fr-CA', { month: 'long', year: 'numeric' });
        return raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : monthKey;
      } catch (_) {
        return monthKey;
      }
    }

    function formatPrintShortDate(dateStr) {
      if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr).trim())) return '';
      try {
        return new Date(`${String(dateStr).trim()}T12:00:00`).toLocaleDateString('fr-CA', { day: 'numeric', month: 'short' });
      } catch (_) {
        return String(dateStr);
      }
    }

    function collectPrintMonthCounts(items) {
      const counts = new Map();
      (items || []).forEach(item => {
        const key = getPrintMonthKey(typeof item === 'string' ? item : item && item.date);
        if (!key) return;
        counts.set(key, (counts.get(key) || 0) + 1);
      });
      return [...counts.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([monthKey, count]) => ({
          monthKey,
          count,
          label: formatPrintMonthLabel(monthKey)
        }));
    }

    function computeStudentMonthlySubjectResult(entries, student, subject) {
      let weightedSum = 0;
      let totalWeight = 0;
      let evalCount = 0;
      const stuLvl = student && student.gradeLevel ? String(student.gradeLevel) : '';
      (entries || []).forEach(({ termId, assignment }) => {
        if (!assignment || (student && !isAssignmentForStudent(assignment, student))) return;
        const termData = appState.terms && appState.terms[termId];
        const sd = termData && termData.subjectData && termData.subjectData[subject.id];
        const rec = sd && sd.studentRecords && sd.studentRecords[student.id];
        if (!rec) return;
        const raw = rec.scores && rec.scores[assignment.id] !== undefined ? String(rec.scores[assignment.id]).trim() : '';
        const upper = raw.toUpperCase();
        const meta = rec.scoreMeta && rec.scoreMeta[assignment.id] ? rec.scoreMeta[assignment.id] : null;
        const hasTraceFeedback = Boolean(assignment.isObservation && meta &&
          (hasObservationFeedback(meta) || (Array.isArray(meta.checked) && meta.checked.length)));
        const hasNotEval = Boolean((meta && meta.notEvaluated) || (upper === '-' && !hasTraceFeedback));
        if (raw || hasNotEval || hasTraceFeedback) evalCount += 1;
        if (raw === '' || upper === '-' || upper === 'N/A' || upper === 'NR' ||
            upper === 'JUST' || upper === 'JUS' || upper === 'REP') return;
        const numVal = Number(raw.replace(',', '.'));
        const outOf = getAssignmentOutOf(assignment);
        const wRaw = getAssignmentWeightForLevel(assignment, stuLvl, subject, termData);
        const w = (!isNaN(Number(wRaw)) && Number(wRaw) > 0) ? Number(wRaw) : 1;
        if (Number.isFinite(numVal) && numVal >= 0 && numVal <= outOf) {
          weightedSum += (numVal / outOf * 100) * w;
          totalWeight += w;
        }
      });
      return {
        avgPct: totalWeight > 0 ? Math.round(weightedSum / totalWeight) : null,
        evalCount
      };
    }

    function computeStudentMonthlyPooledResult(parts, student, monthKey) {
      let sum = 0;
      let wTot = 0;
      let evalCount = 0;
      const seenLinks = new Set();
      const stuLvl = student && student.gradeLevel ? String(student.gradeLevel) : '';
      ['1', '2', '3'].forEach(termId => {
        const termData = appState.terms && appState.terms[termId];
        if (!termData || !termData.subjectData) return;
        parts.forEach(sub => {
          const sd = termData.subjectData[sub.id];
          const rec = sd && sd.studentRecords && sd.studentRecords[student.id];
          if (!sd || !rec) return;
          (sd.assignments || []).forEach(asg => {
            if (getPrintMonthKey(asg.date) !== monthKey) return;
            if (student && !isAssignmentForStudent(asg, student)) return;
            if (asg.linkId) {
              const linkKey = `${termId}:${asg.linkId}`;
              if (asg.linkOrigin === false || seenLinks.has(linkKey)) return;
              seenLinks.add(linkKey);
            }
            const raw = rec.scores && rec.scores[asg.id] !== undefined ? String(rec.scores[asg.id]).trim() : '';
            const upper = raw.toUpperCase();
            const meta = rec.scoreMeta && rec.scoreMeta[asg.id] ? rec.scoreMeta[asg.id] : null;
            const hasTraceFeedback = Boolean(asg.isObservation && meta &&
              (hasObservationFeedback(meta) || (Array.isArray(meta.checked) && meta.checked.length)));
            const hasNotEval = Boolean((meta && meta.notEvaluated) || (upper === '-' && !hasTraceFeedback));
            if (raw || hasNotEval || hasTraceFeedback) evalCount += 1;
            if (raw === '' || upper === '-' || upper === 'N/A' || upper === 'NR' ||
                upper === 'JUST' || upper === 'JUS' || upper === 'REP') return;
            const numVal = Number(raw.replace(',', '.'));
            const outOf = getAssignmentOutOf(asg);
            const wRaw = getAssignmentWeightForLevel(asg, stuLvl, sub, termData);
            const w = (!isNaN(Number(wRaw)) && Number(wRaw) > 0) ? Number(wRaw) : 1;
            if (Number.isFinite(numVal) && numVal >= 0 && numVal <= outOf) {
              sum += (numVal / outOf * 100) * w;
              wTot += w;
            }
          });
        });
      });
      return {
        avgPct: wTot > 0 ? Math.round(sum / wTot) : null,
        evalCount
      };
    }

    function computeStudentMonthlyIlssResult(subject, entries, student) {
      const results = (entries || []).map(({ termId, assignment }) =>
        typeof getIlssAssignmentResult === 'function'
          ? getIlssAssignmentResult(subject, termId, assignment, student)
          : { palier: '', cote: '', meta: null }
      );
      const evalCount = results.filter(res => {
        const meta = res && res.meta;
        const hasNotes = Boolean(meta && ((meta.quickComments && meta.quickComments.length) || String(meta.comment || '').trim()));
        return Boolean(res && (res.palier || res.cote || hasNotes));
      }).length;
      if (typeof medianQualitative !== 'function') return { palier: '', cote: '', evalCount };
      const palier = medianQualitative(results.map(item => item.palier), value => Number(value));
      const coteRanks = { D: 1, C: 2, B: 3, A: 4 };
      const coteRank = Number(medianQualitative(
        results.filter(item => item.cote && (!palier || !item.palier || item.palier === palier)).map(item => item.cote),
        value => coteRanks[value]
      ));
      const cote = Object.keys(coteRanks).find(key => coteRanks[key] === coteRank) || '';
      return { palier, cote, evalCount };
    }

    function printCompetencySheet(student, term) {
      const picks = getCompetencyPicks(student, term);
      const blocks = getCompetencyTabs().flatMap(tab => tab.scales.map(scale => ({ scale, tabId: tab.id }))).map(({ scale, tabId }) => {
        const result = computeCompetencyResult(scale, picks[scale.id]);
        if (!result) return '';
        const meqPrint = getMeqFinal(student, term, scale, tabId, picks[scale.id]);
        const meqPrintHtml = meqPrint && meqPrint.level ? ` <span style="font-weight:600;font-size:.85em">· Échelle MEQ ${meqPrint.level}/5 — ${escapeHtml(MEQ5_LEVELS[meqPrint.level].label)}</span>` : '';
        const model = getCompetencyScaleModel(scale);
        const chosen = [];
        model.levels.forEach(level => level.sentences.forEach(sentence => {
          if (Number(picks[scale.id][sentence.row]) === level.n) chosen.push({ n: level.n, text: sentence.text });
        }));
        return `
          <section class="cps-block">
            <div class="cps-head"><h3>${escapeHtml(scale.chip)}</h3><strong>${result.level} / ${scale.max}${meqPrintHtml}</strong></div>
            <p>${chosen.map(c => `<mark title="Échelon ${c.n}">${escapeHtml(c.text)} <sup>${c.n}</sup></mark>`).join(' ')}</p>
            <p style="margin-top:6px;font-style:italic"><strong>Commentaire :</strong> ${escapeHtml(getCompetencyComment(student, term, scale, picks[scale.id]).text)}</p>
          </section>`;
      }).filter(Boolean);
      if (!blocks.length) {
        showToast('Aucun niveau de compétence à imprimer.');
        return;
      }
      let sheet = document.getElementById('compPrintSheet');
      if (!sheet) {
        sheet = document.createElement('div');
        sheet.id = 'compPrintSheet';
        document.body.appendChild(sheet);
      }
      const cycle = getStudentCycle(student.gradeLevel);
      sheet.innerHTML = `
        <h1>Niveaux de compétence</h1>
        <div class="cps-meta"><strong>${escapeHtml(student.name)}</strong>${cycle && cycle !== 'P' ? ` · ${escapeHtml(GRADE_LEVEL_LABELS[student.gradeLevel])} (${escapeHtml(CYCLE_LABELS[cycle])})` : (student.gradeLevel === 'P' ? ' · Préscolaire' : '')} · 2026-2027</div>
        ${blocks.join('')}
        <p class="cps-note">Les phrases surlignées proviennent des <em>Échelles des niveaux de compétence — Enseignement primaire</em> (© Gouvernement du Québec — Ministère de l’Éducation); l’exposant indique l’échelon. Ces repères soutiennent le jugement professionnel sans constituer une cote ministérielle.</p>`;
      document.body.classList.add('print-comp');
      const cleanup = () => {
        document.body.classList.remove('print-comp');
        window.removeEventListener('afterprint', cleanup);
        removePrintArtifacts(['compPrintSheet']);
      };
      window.addEventListener('afterprint', cleanup);
      triggerPrintAfterPaint();
    }

    function printStudentList() {
      let sheet = document.getElementById('studentPrintSheet');
      if (!sheet) {
        sheet = document.createElement('div');
        sheet.id = 'studentPrintSheet';
        document.body.appendChild(sheet);
      }
      const group = appState.groups.find(g => g.id === appState.activeGroupId);
      const students = appState.students;
      const extraCols = 14;
      // Hauteur des rangées ajustée pour tenir sur une page portrait (≈ 297 − 24 mm de marges − titre et en-tête)
      const rowMm = Math.max(5, Math.min(9, Math.floor(215 / Math.max(students.length, 1) * 10) / 10));
      const rows = students.map(st => {
        const level = GRADE_LEVEL_LABELS[st.gradeLevel] || '';
        return `<tr style="height:${rowMm}mm"><td class="sps-name">${escapeHtml(st.name)}${level ? `<small>${escapeHtml(level)}</small>` : ''}</td>${'<td></td>'.repeat(extraCols)}</tr>`;
      }).join('');
      sheet.innerHTML = `
        <h1>${escapeHtml(group && !group.placeholder ? group.name : '')}</h1>
        <table>
          <thead><tr><th class="sps-name"></th>${'<th></th>'.repeat(extraCols)}</tr></thead>
          <tbody>${rows}</tbody>
        </table>`;
      document.body.classList.add('print-students');
      const cleanup = () => {
        document.body.classList.remove('print-students');
        window.removeEventListener('afterprint', cleanup);
        removePrintArtifacts(['studentPrintSheet']);
      };
      window.addEventListener('afterprint', cleanup);
      triggerPrintAfterPaint();
    }

    function printStudentIndividualSheet(student, selectedOptions = null, printNow = true) {
      const st = student || appState.students.find(s => s.id === appState.selectedStudentId) || null;
      if (!st) {
        showToast('Sélectionnez d’abord un élève à imprimer.');
        return;
      }

      const group = appState.groups.find(g => g.id === appState.activeGroupId);
      const options = {
        overall: true,
        summary: true,
        comment: true,
        supports: true,
        competencies: true,
        pending: true,
        details: true,
        month: '',
        ...(selectedOptions || {})
      };
      const rawPeriod = String(options.month || '').trim();
      const termMatch = /^term:([123])$/.exec(rawPeriod);
      const selectedTerm = termMatch ? termMatch[1] : '';
      const selectedMonth = selectedTerm ? '' : getPrintMonthKey(rawPeriod);
      const monthLabel = selectedMonth ? formatPrintMonthLabel(selectedMonth) : '';
      const periodLabel = selectedTerm ? `Étape ${selectedTerm}` : monthLabel;
      const activeTermsList = selectedTerm ? [selectedTerm] : ['1', '2', '3'];
      const groupName = group && !group.placeholder ? group.name : '';
      const studentCycle = getStudentCycle(st.gradeLevel);
      const levelLabel = GRADE_LEVEL_LABELS[st.gradeLevel] || '';
      const cycleLabel = studentCycle ? CYCLE_LABELS[studentCycle] : '';
      const weightMode = 'official';

      const subjectRows = [];
      const subjectDetails = [];
      const tagFrequency = {};
      const flagFrequency = {};
      const pendingStatuses = [];

      SUBJECTS_CONFIG.forEach(sub => {
        if (sub.isIlss) return;
        if (!isSubjectApplicableForStudent(sub, st)) return;
        sub = getSubjectDisplayConfig(sub, getEffectiveGradeLevel(st, sub) || st.gradeLevel);
        const t1 = (selectedMonth || (selectedTerm && selectedTerm !== '1')) ? null : computeStudentSubjectSummary('1', sub.id, st.id).finalPct;
        const t2 = (selectedMonth || (selectedTerm && selectedTerm !== '2')) ? null : computeStudentSubjectSummary('2', sub.id, st.id).finalPct;
        const t3 = (selectedMonth || (selectedTerm && selectedTerm !== '3')) ? null : computeStudentSubjectSummary('3', sub.id, st.id).finalPct;
        const annualAvg = selectedMonth ? null : (selectedTerm ? ({ '1': t1, '2': t2, '3': t3 }[selectedTerm]) : computeWeightedAnnualAverage(t1, t2, t3, weightMode));
        const validTerms = [t1, t2, t3].filter(v => v !== null);
        const delta = validTerms.length >= 2 ? validTerms[validTerms.length - 1] - validTerms[0] : null;
        const isMod = isSubjectModifiedForStudent(st, sub);
        const effLevel = getEffectiveGradeLevel(st, sub);

        const evalItems = [];
        const monthlyEntries = [];
        activeTermsList.forEach(tKey => {
          const sd = appState.terms[tKey].subjectData[sub.id];
          if (!sd) return;
          const rec = sd.studentRecords[st.id];
          if (!rec) return;

          sd.assignments.forEach(asg => {
            if (selectedMonth && getPrintMonthKey(asg.date) !== selectedMonth) return;
            if (!isAssignmentForStudent(asg, st)) return;
            if (selectedMonth) monthlyEntries.push({ termId: tKey, assignment: asg });
            const raw = rec.scores[asg.id] !== undefined ? String(rec.scores[asg.id]).trim() : '';
            const upper = raw.toUpperCase();
            const meta = rec.scoreMeta && rec.scoreMeta[asg.id] ? rec.scoreMeta[asg.id] : null;
            if (asg.isObservation && meta && meta.linkedCopy) return;

            const flags = getCellFlags(rec, asg.id);
            flags.forEach(fl => {
              if (VALID_CELL_FLAG_CODES.has(fl)) flagFrequency[fl] = (flagFrequency[fl] || 0) + 1;
            });
            if (meta && Array.isArray(meta.tags)) {
              meta.tags.forEach(tg => { tagFrequency[tg] = (tagFrequency[tg] || 0) + 1; });
            }

            const hasTraceFeedback = Boolean(asg.isObservation && meta &&
              (hasObservationFeedback(meta) || (Array.isArray(meta.checked) && meta.checked.length)));
            const hasNotEval = Boolean((meta && meta.notEvaluated) || (upper === '-' && !hasTraceFeedback));
            if (!raw && !hasNotEval && !hasTraceFeedback) return;

            const studentWeight = getAssignmentWeightForLevel(asg, st.gradeLevel, sub, appState.terms[tKey]);
            let resultDisplay = '';
            let statusClass = '';

            if (upper === 'NR') {
              resultDisplay = 'NR (Non remis)';
              statusClass = 'sis-badge-nr';
              pendingStatuses.push({ term: tKey, subject: sub.shortName, title: asg.title, status: 'NR — Non remis' });
            } else if (upper === 'JUST' || upper === 'JUS') {
              resultDisplay = 'JUST (Justifié)';
              statusClass = 'sis-badge-just';
              pendingStatuses.push({ term: tKey, subject: sub.shortName, title: asg.title, status: 'JUST — Justifié' });
            } else if (upper === 'REP') {
              resultDisplay = 'REP (En reprise)';
              statusClass = 'sis-badge-rep';
              pendingStatuses.push({ term: tKey, subject: sub.shortName, title: asg.title, status: 'REP — En reprise' });
            } else if (hasNotEval) {
              resultDisplay = 'Exempté (-)';
              statusClass = 'sis-badge-na';
            } else if (asg.isObservation) {
              if ((upper === '-' || raw === '') && hasTraceFeedback) {
                resultDisplay = 'En cours / rétroaction';
              } else {
                const num = Number(raw);
                const code = (meta && meta.code) ? meta.code : (Number.isFinite(num) ? pctToClosestGradeCode(num) : '');
                resultDisplay = Number.isFinite(num) ? `${code} (${Math.round(num)} %)` : raw;
              }
            } else {
              const outOf = getAssignmentOutOf(asg);
              const num = Number(raw.replace(',', '.'));
              if (Number.isFinite(num)) {
                const pct = outOf > 0 ? Math.round((num / outOf) * 100) : Math.round(num);
                resultDisplay = outOf !== 100 ? `${formatScoreNumber(num)}/${formatScoreNumber(outOf)} (${pct} %)` : `${pct} %`;
              } else {
                resultDisplay = raw;
              }
            }

            evalItems.push({
              term: tKey,
              date: asg.date || '',
              title: asg.title,
              isObs: Boolean(asg.isObservation),
              weight: studentWeight,
              resultDisplay,
              statusClass,
              flags
            });
          });

        });

        const monthSummary = selectedMonth
          ? computeStudentMonthlySubjectResult(monthlyEntries, st, sub)
          : { avgPct: null, evalCount: 0 };

        subjectRows.push({
          sub,
          t1, t2, t3,
          annualAvg,
          annualCode: pctToClosestGradeCode(annualAvg),
          monthAvg: monthSummary.avgPct,
          monthCode: pctToClosestGradeCode(monthSummary.avgPct),
          monthEvalCount: monthSummary.evalCount,
          delta,
          isModified: isMod,
          effectiveLevel: effLevel
        });

        if (evalItems.length > 0) {
          subjectDetails.push({
            sub,
            isModified: isMod,
            effectiveLevel: effLevel,
            items: evalItems
          });
        }
      });

      // Merge social & sciences for bulletin summary rows
      [...new Set(SUBJECTS_CONFIG.filter(item => item.singleResult && item.group).map(item => item.group))].forEach(groupKey => {
        const parts = subjectRows.filter(r => r.sub.group === groupKey);
        if (!parts.length) return;
        const mean = vals => {
          const ok = vals.filter(v => v !== null);
          return ok.length ? Math.round(ok.reduce((a, b) => a + b, 0) / ok.length) : null;
        };
        const pooled = tk => computePooledGroupPct(tk, parts.map(r => r.sub), st.id, mean(parts.map(r => r['t' + tk])));
        const t1 = (selectedMonth || (selectedTerm && selectedTerm !== '1')) ? null : pooled('1');
        const t2 = (selectedMonth || (selectedTerm && selectedTerm !== '2')) ? null : pooled('2');
        const t3 = (selectedMonth || (selectedTerm && selectedTerm !== '3')) ? null : pooled('3');
        const terms = [t1, t2, t3].filter(v => v !== null);
        const annualAvg = selectedMonth ? null : (selectedTerm ? ({ '1': t1, '2': t2, '3': t3 }[selectedTerm]) : computeWeightedAnnualAverage(t1, t2, t3, weightMode));
        const monthlyPooled = selectedMonth
          ? computeStudentMonthlyPooledResult(parts.map(r => r.sub), st, selectedMonth)
          : { avgPct: null, evalCount: 0 };
        const mergedSub = { ...parts[0].sub, id: groupKey, shortName: parts[0].sub.bulletinLabel };
        const merged = {
          sub: mergedSub,
          t1, t2, t3, annualAvg,
          annualCode: pctToClosestGradeCode(annualAvg),
          monthAvg: monthlyPooled.avgPct,
          monthCode: pctToClosestGradeCode(monthlyPooled.avgPct),
          monthEvalCount: monthlyPooled.evalCount,
          delta: terms.length >= 2 ? terms[terms.length - 1] - terms[0] : null,
          isModified: isSubjectModifiedForStudent(st, mergedSub),
          effectiveLevel: getEffectiveGradeLevel(st, mergedSub)
        };
        const firstIdx = subjectRows.indexOf(parts[0]);
        subjectRows.splice(firstIdx, 0, merged);
        parts.forEach(r => subjectRows.splice(subjectRows.indexOf(r), 1));
      });

      const activeSummaryRows = selectedMonth
        ? subjectRows.filter(r => r.monthAvg !== null || r.monthEvalCount > 0)
        : subjectRows.filter(r => r.t1 !== null || r.t2 !== null || r.t3 !== null || r.annualAvg !== null);
      const rowsToRender = selectedMonth
        ? activeSummaryRows
        : (activeSummaryRows.length > 0 ? activeSummaryRows : subjectRows);
      const populatedSubjects = subjectRows.filter(r => (selectedMonth ? r.monthAvg : r.annualAvg) !== null);
      const overallAnnualAvg = selectedMonth
        ? computeDisciplineAverageForSummary(subjectRows, 'monthAvg')
        : computeDisciplineAverageForSummary(subjectRows);
      const overallProvisional = selectedMonth
        ? false
        : (populatedSubjects.length < subjectRows.length ||
          populatedSubjects.some(r => getAnnualResultInfo(r.t1, r.t2, r.t3).provisional));

      const adaptationSummary = typeof getStudentAdaptationSummary === 'function'
        ? getStudentAdaptationSummary(st)
        : { adaptations: Array.isArray(st.adaptations) ? st.adaptations.filter(Boolean) : [], hasModifiedBulletin: false, modifiedItems: [] };
      const adaptationsList = adaptationSummary.adaptations.slice();
      const modifiedItems = typeof getStudentModifiedSummaryList === 'function'
        ? getStudentModifiedSummaryList(st)
        : (adaptationSummary.modifiedItems || []);
      if (adaptationSummary.hasModifiedBulletin || modifiedItems.length) {
        adaptationsList.push(modifiedItems.length
          ? `Bulletin modifié — ${modifiedItems.map(item => `${item.label} (${item.levelLabel})`).join(', ')}`
          : 'Bulletin modifié');
      }
      const ilssDetails = [];
      const ilssMonthlySummaryRows = [];
      if (typeof isAccueilGroup === 'function' && isAccueilGroup() && typeof getIlssAssignments === 'function') {
        SUBJECTS_CONFIG.filter(sub => sub.isIlss).forEach(sub => {
          const evalItems = [];
          const monthEntries = [];
          ['1', '2', '3'].forEach(tKey => {
            getIlssAssignments(sub, tKey).forEach(asg => {
              if (selectedMonth && getPrintMonthKey(asg.date) !== selectedMonth) return;
              if (selectedMonth) monthEntries.push({ termId: tKey, assignment: asg });
              const res = typeof getIlssAssignmentResult === 'function'
                ? getIlssAssignmentResult(sub, tKey, asg, st)
                : { palier: '', cote: '', meta: null };
              const meta = res.meta || {};
              const hasNotes = Boolean((meta.quickComments && meta.quickComments.length) || String(meta.comment || '').trim());
              if (!res.palier && !res.cote && !hasNotes) return;
              if (Array.isArray(meta.quickComments)) {
                meta.quickComments.forEach(tg => { tagFrequency[tg] = (tagFrequency[tg] || 0) + 1; });
              }
              const resultDisplay = typeof accueilLabel === 'function' ? accueilLabel(res) : 'Observé';
              evalItems.push({
                term: tKey,
                date: asg.date || '',
                title: asg.title || 'Évaluation ILSS',
                isObs: Boolean(asg.isObservation),
                resultDisplay
              });
            });
          });
          if (selectedMonth) {
            const monthlyRes = computeStudentMonthlyIlssResult(sub, monthEntries, st);
            if (monthlyRes.evalCount > 0 || monthlyRes.palier || monthlyRes.cote) {
              ilssMonthlySummaryRows.push({ sub, ...monthlyRes });
            }
          }
          if (evalItems.length) {
            ilssDetails.push({ sub, items: evalItems });
          }
        });
      }

      const flagsEntries = Object.entries(flagFrequency).sort((a, b) => b[1] - a[1]);
      const tagsEntries = Object.entries(tagFrequency).sort((a, b) => b[1] - a[1]);

      const fmtCell = val => val !== null ? `<strong>${val} %</strong> <span class="sis-subcode">(${escapeHtml(pctToClosestGradeCode(val))})</span>` : '<span class="sis-empty">—</span>';

      const summaryTableHtml = selectedMonth
        ? (rowsToRender.length > 0 ? `
          <table class="sis-summary-table">
            <thead>
              <tr>
                <th>Matière / Compétence</th>
                <th class="sis-num">Évaluations (${escapeHtml(monthLabel)})</th>
                <th class="sis-num">Résultat du mois</th>
              </tr>
            </thead>
            <tbody>
              ${rowsToRender.map(r => {
                const modBadge = r.isModified
                  ? ` <span class="sis-mod-pill">MOD. · ${escapeHtml(GRADE_LEVEL_LABELS[r.effectiveLevel] || '')}</span>`
                  : '';
                return `
                  <tr>
                    <td>${escapeHtml(r.sub.shortName)}${r.sub.officialWeight !== null ? ` <small>— ${r.sub.officialWeight} % · Bulletin : ${escapeHtml(r.sub.bulletinName || r.sub.shortName)}</small>` : ''}${modBadge}</td>
                    <td class="sis-num">${r.monthEvalCount}</td>
                    <td class="sis-num sis-annual">${fmtCell(r.monthAvg)}</td>
                  </tr>`;
              }).join('')}
            </tbody>
          </table>
        ` : `<p class="sis-empty">Aucune évaluation chiffrée consignée pour ${escapeHtml(monthLabel)}.</p>`)
        : selectedTerm ? `
          <table class="sis-summary-table">
            <thead>
              <tr>
                <th>Matière / Compétence</th>
                <th class="sis-num">Résultat — Étape ${escapeHtml(selectedTerm)}</th>
              </tr>
            </thead>
            <tbody>
              ${rowsToRender.map(r => {
                const modBadge = r.isModified
                  ? ` <span class="sis-mod-pill">MOD. · ${escapeHtml(GRADE_LEVEL_LABELS[r.effectiveLevel] || '')}</span>`
                  : '';
                const termVal = r[`t${selectedTerm}`];
                return `
                  <tr>
                    <td>${escapeHtml(r.sub.shortName)}${r.sub.officialWeight !== null ? ` <small>— ${r.sub.officialWeight} % · Bulletin : ${escapeHtml(r.sub.bulletinName || r.sub.shortName)}</small>` : ''}${modBadge}</td>
                    <td class="sis-num sis-annual">${fmtCell(termVal)}</td>
                  </tr>`;
              }).join('')}
            </tbody>
          </table>
        `
        : `
          <table class="sis-summary-table">
            <thead>
              <tr>
                <th>Matière / Compétence</th>
                <th class="sis-num">Étape 1 (20 %)</th>
                <th class="sis-num">Étape 2 (20 %)</th>
                <th class="sis-num">Étape 3 (60 %)</th>
                <th class="sis-num">Sommaire annuel</th>
                <th class="sis-num">Progression</th>
              </tr>
            </thead>
            <tbody>
              ${rowsToRender.map(r => {
                const modBadge = r.isModified
                  ? ` <span class="sis-mod-pill">MOD. · ${escapeHtml(GRADE_LEVEL_LABELS[r.effectiveLevel] || '')}</span>`
                  : '';
                const deltaStr = r.delta === null
                  ? '—'
                  : (r.delta > 0 ? `+${r.delta} %` : `${r.delta} %`);
                return `
                  <tr>
                    <td>${escapeHtml(r.sub.shortName)}${r.sub.officialWeight !== null ? ` <small>— ${r.sub.officialWeight} % · Bulletin : ${escapeHtml(r.sub.bulletinName || r.sub.shortName)}</small>` : ''}${modBadge}</td>
                    <td class="sis-num">${fmtCell(r.t1)}</td>
                    <td class="sis-num">${fmtCell(r.t2)}</td>
                    <td class="sis-num">${fmtCell(r.t3)}</td>
                    <td class="sis-num sis-annual">${fmtCell(r.annualAvg)}${getAnnualResultInfo(r.t1, r.t2, r.t3).provisional ? `<br><small>Provisoire · ${getAnnualResultInfo(r.t1, r.t2, r.t3).weight} % des poids prévus</small>` : ''}</td>
                    <td class="sis-num">${escapeHtml(deltaStr)}</td>
                  </tr>`;
              }).join('')}
            </tbody>
          </table>
        `;

      const detailsHtml = subjectDetails.length > 0 ? `
        <div class="sis-section-title">Détail des évaluations et traces consignées${selectedMonth ? ` · ${escapeHtml(monthLabel)}` : ''}</div>
        <div class="sis-details-grid">
          ${subjectDetails.map(block => {
            const modTag = block.isModified ? ` <span class="sis-mod-pill">MOD. ${escapeHtml(GRADE_LEVEL_LABELS[block.effectiveLevel] || '')}</span>` : '';
            return `
              <div class="sis-subject-card">
                <div class="sis-subject-card-head">${escapeHtml(block.sub.shortName)}${modTag}</div>
                <table class="sis-eval-table">
                  <tbody>
                    ${block.items.map(it => {
                      const flagsHtml = it.flags.length
                        ? ` <span class="sis-flags">[${it.flags.map(escapeHtml).join(', ')}]</span>`
                        : '';
                      const dateShort = selectedMonth && it.date ? formatPrintShortDate(it.date) : '';
                      const termCell = dateShort ? dateShort : `Ét. ${it.term}`;
                      return `
                        <tr>
                          <td class="sis-eval-term">${escapeHtml(termCell)}</td>
                          <td class="sis-eval-title">${escapeHtml(it.title)}${it.isObs ? ' <span class="sis-obs-tag">Trace</span>' : ''}${flagsHtml}</td>
                          <td class="sis-eval-weight">Pond. ${escapeHtml(String(Math.round(it.weight * 10) / 10))}%</td>
                          <td class="sis-eval-res ${it.statusClass}">${escapeHtml(it.resultDisplay)}</td>
                        </tr>`;
                    }).join('')}
                  </tbody>
                </table>
              </div>`;
          }).join('')}
        </div>
      ` : '';

      const pendingHtml = pendingStatuses.length > 0 ? `
        <div class="sis-alert-box">
          <strong>Travaux en suivi (exclus temporairement de la moyenne) :</strong>
          ${pendingStatuses.map(p => `<span class="sis-pending-item">Ét. ${escapeHtml(p.term)} · ${escapeHtml(p.subject)} — ${escapeHtml(p.title)} (${escapeHtml(p.status)})</span>`).join(' • ')}
        </div>
      ` : '';

      const preschoolPrintHtml = st.gradeLevel === 'P' ? (() => {
        const labels = {
          4: 'Se développe très bien',
          3: 'Se développe adéquatement',
          2: 'Se développe avec certaines difficultés',
          1: 'Se développe avec des difficultés importantes',
          0: 'À observer'
        };
        const rankForCode = pct => pct === null ? 0 : ({ A: 4, B: 4, C: 3, D: 2, E: 1 }[String(pctToClosestGradeCode(pct)).charAt(0)] || 0);
        const cards = subjectRows.filter(row => row.sub.group === 'presco').map(row => {
          const observations = [];
          const strengthTags = new Set();
          const challengeTags = new Set();
          ['1', '2', '3'].forEach(term => {
            const sd = appState.terms[term].subjectData[row.sub.id];
            if (!sd) return;
            const rec = sd.studentRecords[st.id];
            if (!rec) return;
            if (!selectedMonth && rec.comment && rec.comment.trim()) observations.push(`Ét. ${term} — ${rec.comment.trim()}`);
            sd.assignments.forEach(asg => {
              if (selectedMonth && getPrintMonthKey(asg.date) !== selectedMonth) return;
              if (!isAssignmentForStudent(asg, st)) return;
              const meta = rec.scoreMeta && rec.scoreMeta[asg.id];
              if (!meta) return;
              if (Array.isArray(meta.tags) && typeof groupObservationTags === 'function') {
                const groups = groupObservationTags(meta.tags);
                groups.strengths.forEach(tag => strengthTags.add(tag));
                groups.challenges.forEach(tag => challengeTags.add(tag));
              }
              const text = [meta.comment, meta.strengths && `Forces : ${meta.strengths}`, meta.challenges && `Défis : ${meta.challenges}`]
                .filter(Boolean).join(' · ');
              const prefix = selectedMonth && asg.date ? formatPrintShortDate(asg.date) : `Ét. ${term}`;
              if (text) observations.push(`${prefix} — ${asg.title} : ${text}`);
            });
          });
          if (selectedMonth && row.monthAvg === null && !observations.length && !strengthTags.size && !challengeTags.size) {
            return '';
          }
          const steps = selectedMonth
            ? (() => {
                const rank = rankForCode(row.monthAvg);
                return `<span class="sis-ps-step sis-ps-${rank}">${escapeHtml(monthLabel)}<strong>${rank ? escapeHtml(labels[rank]) : 'Observé'}</strong></span>`;
              })()
            : [row.t1, row.t2, row.t3].map((pct, index) => {
                const rank = rankForCode(pct);
                return `<span class="sis-ps-step sis-ps-${rank}">Ét. ${index + 1}<strong>${rank ? escapeHtml(labels[rank]) : '—'}</strong></span>`;
              }).join('');
          const descriptor = (row.sub.shortName || '').replace(`${row.sub.partLabel || ''} — `, '');
          return `
            <article class="sis-ps-domain">
              <div class="sis-ps-domain-head">
                <strong>${escapeHtml(row.sub.partLabel || row.sub.shortName)}</strong>
                ${descriptor && descriptor !== row.sub.partLabel ? `<span>${escapeHtml(descriptor)}</span>` : ''}
              </div>
              <div class="sis-ps-steps">${steps}</div>
              ${strengthTags.size ? `<p><strong>Forces observées :</strong> ${[...strengthTags].map(escapeHtml).join(', ')}</p>` : ''}
              ${challengeTags.size ? `<p><strong>Défis à soutenir :</strong> ${[...challengeTags].map(escapeHtml).join(', ')}</p>` : ''}
              ${observations.length ? `<p><strong>Observations consignées :</strong> ${observations.slice(-3).map(escapeHtml).join(' • ')}</p>` : ''}
            </article>`;
        }).filter(Boolean);
        return cards.length
          ? `<div class="sis-ps-list">${cards.join('')}</div>`
          : `<p class="sis-empty">Aucune observation consignée pour ${escapeHtml(monthLabel)}.</p>`;
      })() : '';

      const supportsHtml = (adaptationsList.length > 0 || flagsEntries.length > 0 || tagsEntries.length > 0) ? `
        <div class="sis-supports-row">
          ${adaptationsList.length > 0 ? `<div><strong>Profil & adaptations :</strong> ${adaptationsList.map(escapeHtml).join(', ')}</div>` : ''}
          ${flagsEntries.length > 0 ? `<div><strong>Mesures d’appui utilisées :</strong> ${flagsEntries.map(([code, count]) => {
            const def = CELL_FLAGS.find(f => f.code === code);
            return `${escapeHtml(def ? def.label : code)} (${count}×)`;
          }).join(' · ')}</div>` : ''}
          ${tagsEntries.length > 0 ? `<div><strong>Observations fréquentes :</strong> ${tagsEntries.slice(0, 6).map(([t, c]) => `${escapeHtml(t)} (${c}×)`).join(' · ')}</div>` : ''}
        </div>
      ` : '';

      const ilssMonthlySummaryHtml = selectedMonth
        ? (ilssMonthlySummaryRows.length > 0 ? `
          <div class="sis-section-title">ILSS (Français) · repères pour ${escapeHtml(monthLabel)}</div>
          <table class="sis-summary-table">
            <thead>
              <tr>
                <th>Compétence ILSS</th>
                <th class="sis-num">Évaluations</th>
                <th class="sis-num">Repère du mois</th>
              </tr>
            </thead>
            <tbody>
              ${ilssMonthlySummaryRows.map(row => `
                <tr>
                  <td>${escapeHtml(row.sub.shortName)}</td>
                  <td class="sis-num">${row.evalCount}</td>
                  <td class="sis-num sis-annual">${escapeHtml(typeof accueilLabel === 'function' ? accueilLabel(row) : 'Observé')}</td>
                </tr>`).join('')}
            </tbody>
          </table>` : `<div class="sis-section-title">ILSS (Français) · ${escapeHtml(monthLabel)}</div><p class="sis-empty">Aucune évaluation ILSS consignée pour ${escapeHtml(monthLabel)}.</p>`)
        : '';

      const ilssDetailsHtml = ilssDetails.length > 0 ? `
        <div class="sis-section-title">Détail des évaluations et traces ILSS${selectedMonth ? ` · ${escapeHtml(monthLabel)}` : ''}</div>
        <div class="sis-details-grid">
          ${ilssDetails.map(block => `
            <div class="sis-subject-card">
              <div class="sis-subject-card-head">${escapeHtml(block.sub.shortName)}</div>
              <table class="sis-eval-table">
                <tbody>
                  ${block.items.map(it => {
                    const dateShort = selectedMonth && it.date ? formatPrintShortDate(it.date) : '';
                    return `
                    <tr>
                      <td class="sis-eval-term">${escapeHtml(dateShort || `Ét. ${it.term}`)}</td>
                      <td class="sis-eval-title">${escapeHtml(it.title)}${it.isObs ? ' <span class="sis-obs-tag">Trace</span>' : ''}</td>
                      <td class="sis-eval-res">${escapeHtml(it.resultDisplay)}</td>
                    </tr>`;
                  }).join('')}
                </tbody>
              </table>
            </div>`).join('')}
        </div>
      ` : '';

      const generalCommentText = typeof st.reportComment === 'string' ? st.reportComment.trim() : '';
      const generalCommentHtml = (options.comment !== false && generalCommentText) ? `
        <div class="sis-comment-box">
          <div class="sis-section-title">Commentaire général</div>
          <p class="sis-comment-body">${escapeHtml(generalCommentText)}</p>
        </div>
      ` : '';

      const competencySummaryPrintHtml = (options.competencies !== false && st.gradeLevel !== 'P' && !(typeof isAccueilGroup === 'function' && isAccueilGroup()) && typeof getCompetencyTabs === 'function' && typeof getAnnualCompetencyPicks === 'function' && typeof computeCompetencyResult === 'function') ? (() => {
        const picks = getAnnualCompetencyPicks(st);
        const rows = getCompetencyTabs()
          .filter(tab => !tab.disabled)
          .flatMap(tab => tab.scales.map(scale => {
            const res = computeCompetencyResult(scale, picks[scale.id]);
            if (!res) return '';
            const meq = typeof getMeqFinal === 'function' ? getMeqFinal(st, 'annual', scale, tab.id, picks[scale.id]) : null;
            const meqLabel = meq && meq.level && typeof MEQ5_LEVELS !== 'undefined' && MEQ5_LEVELS[meq.level]
              ? `MEQ ${meq.level}/5 — ${MEQ5_LEVELS[meq.level].label}`
              : `Échelon ${res.level}/${scale.max}`;
            return `<tr><td>${escapeHtml(scale.chip || scale.label)}</td><td class="sis-num"><strong>${escapeHtml(meqLabel)}</strong> <small>(${res.level}/${scale.max})</small></td></tr>`;
          }))
          .filter(Boolean);
        if (!rows.length) return '';
        return `
          <div class="sis-section-title">Niveaux de compétence établis</div>
          <table class="sis-summary-table">
            <thead><tr><th>Compétence</th><th class="sis-num">Repère établi</th></tr></thead>
            <tbody>${rows.join('')}</tbody>
          </table>`;
      })() : '';

      const todayStr = new Date().toLocaleDateString('fr-CA', { year: 'numeric', month: 'short', day: 'numeric' });
      const isAccueil = typeof isAccueilGroup === 'function' && isAccueilGroup();
      const eyebrowText = selectedMonth
        ? `Fiche synthèse mensuelle de l’élève · ${monthLabel}`
        : selectedTerm
          ? `Fiche synthèse de l’élève · Étape ${selectedTerm} · 2026-2027`
          : 'Fiche synthèse individuelle de l’élève · Année scolaire 2026-2027';
      const sheetHtml = `
        <header class="sis-header">
          <div>
            <div class="sis-eyebrow">${escapeHtml(eyebrowText)}</div>
            <h1 class="sis-student-name">${escapeHtml(st.name)}</h1>
            <div class="sis-meta-line">
              ${groupName ? `<span><strong>Groupe :</strong> ${escapeHtml(groupName)}</span> · ` : ''}
              ${levelLabel ? `<span><strong>Niveau :</strong> ${escapeHtml(levelLabel)}${cycleLabel ? ` (${escapeHtml(cycleLabel)})` : ''}</span> · ` : ''}
              ${periodLabel ? `<span><strong>Période :</strong> ${escapeHtml(periodLabel)}</span> · ` : ''}
              <span><strong>Date :</strong> ${escapeHtml(todayStr)}</span>
            </div>
          </div>
          ${!options.overall || st.gradeLevel === 'P' || isAccueil || !subjectRows.length ? '' : `<div class="sis-overall-box">
            <div class="sis-overall-label">${selectedMonth ? `Moyenne · ${escapeHtml(monthLabel)}` : selectedTerm ? `Moyenne · Étape ${escapeHtml(selectedTerm)}` : 'Moyenne indicative'}${!selectedTerm && overallProvisional ? ' · provisoire' : ''}</div>
            <div class="sis-overall-val">${overallAnnualAvg !== null ? `${overallAnnualAvg} % (${escapeHtml(pctToClosestGradeCode(overallAnnualAvg))})` : '—'}</div>
          </div>`}
        </header>
        ${options.supports ? supportsHtml : ''}
        ${options.pending ? pendingHtml : ''}
        ${st.gradeLevel === 'P'
          ? (options.summary ? `<div class="sis-section-title">Portrait du développement par domaine${periodLabel ? ` · ${escapeHtml(periodLabel)}` : ''}</div><p>Portrait qualitatif à interpréter selon le jugement professionnel; il ne constitue pas un bulletin officiel.</p>${preschoolPrintHtml}` : '')
          : (options.summary && subjectRows.length ? `<div class="sis-section-title">Portrait des résultats par matière${periodLabel ? ` · ${escapeHtml(periodLabel)}` : ''}</div>${selectedMonth ? `<p>Résultats calculés uniquement à partir des évaluations datées de ${escapeHtml(monthLabel)}.</p>` : selectedTerm ? `<p>Résultats consignés pour l’étape ${escapeHtml(selectedTerm)}.</p>` : '<p>Les résultats provisoires utilisent seulement les étapes disponibles, dont les poids sont réajustés proportionnellement.</p>'}${summaryTableHtml}` : '')}
        ${options.summary && isAccueil ? (selectedMonth ? ilssMonthlySummaryHtml : getAccueilSummaryHtml(st)) : ''}
        ${generalCommentHtml}
        ${competencySummaryPrintHtml}
        ${options.details ? `${ilssDetailsHtml}${detailsHtml}` : ''}
      `;

      if (!printNow) return sheetHtml;
      let sheet = document.getElementById('studentIndividualPrintSheet');
      if (!sheet) {
        sheet = document.createElement('div');
        sheet.id = 'studentIndividualPrintSheet';
        document.body.appendChild(sheet);
      }
      sheet.innerHTML = `<section class="sis-print-page">${sheetHtml}</section>`;
      document.body.classList.add('print-student-sheet');
      const cleanup = () => {
        document.body.classList.remove('print-student-sheet');
        window.removeEventListener('afterprint', cleanup);
        removePrintArtifacts(['studentIndividualPrintSheet']);
      };
      window.addEventListener('afterprint', cleanup);
      triggerPrintAfterPaint();
    }

    // =========================================================================
    // 6. FULLSCREEN & GOOGLE SITES POP-OUT HANDLERS
    // =========================================================================

    const PRINT_MENU_ICONS = {
      observable: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h2m2 0h4M8 16h2m2 0h4"/><path d="m9.5 11.5 1 1 2-2"/></svg>',
      rubric: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 4v16M3 9h18M3 14h18"/><path d="m11 11 2 2 3-4"/></svg>',
      gradebook: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 4v16M8 9h13M8 14h13"/></svg>',
      students: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="7" r="3"/><path d="M2.5 20c0-4 2.2-6 5.5-6s5.5 2 5.5 6M16 8h6M19 5v6"/></svg>',
      summary: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="M6.5 16c.5-2 4.5-2 5 0M14 8h3M14 12h3M14 16h3"/></svg>'
    };

    function getActiveObservableAssignments() {
      const term = typeof getActiveTermData === 'function' ? getActiveTermData() : null;
      const subject = typeof getCurrentSubjectConfig === 'function' ? getCurrentSubjectConfig() : null;
      const subjectData = term && subject && term.subjectData ? term.subjectData[subject.id] : null;
      const saved = subjectData
        ? (subjectData.assignments || []).filter(assignment => assignment.isObservation)
        : [];
      if (appState.activeView !== 'viewQuickObs' || !subjectData || !subjectData.currentObsSession) return saved;
      const current = subjectData.currentObsSession;
      if (current.editingAssignmentId) return saved.map(assignment => assignment.id === current.editingAssignmentId
        ? {
            ...assignment,
            title: current.title || assignment.title,
            date: current.date || assignment.date,
            obsMode: current.obsMode || assignment.obsMode,
            criteriaWeights: current.criteriaWeights || assignment.criteriaWeights,
            excludedCriteriaIds: Array.isArray(current.excludedCriteriaIds) ? current.excludedCriteriaIds.slice() : assignment.excludedCriteriaIds,
            customRubric: current.customRubric || assignment.customRubric,
            targetLevels: Array.isArray(current.targetLevels) ? current.targetLevels : assignment.targetLevels,
            isActiveEdit: true
          }
        : assignment);
      const hasDraftData = Object.values(current.studentDrafts || {}).some(draft => Boolean(
        (Array.isArray(draft.checked) && draft.checked.length) ||
        (draft.criteria && Object.keys(draft.criteria).length) ||
        draft.ilssPalier || draft.ilssCote ||
        (Array.isArray(draft.quickComments) && draft.quickComments.length) ||
        (typeof draft.comment === 'string' && draft.comment.trim()) ||
        (typeof draft.strengths === 'string' && draft.strengths.trim()) ||
        (typeof draft.challenges === 'string' && draft.challenges.trim())
      ));
      if (!hasDraftData && !current.title) return saved;
      return [{
        ...current,
        id: '__current_observable__',
        title: current.title || 'Trace observable en cours',
        date: new Date().toISOString().slice(0, 10),
        isObservation: true,
        isCurrentDraft: true
      }, ...saved];
    }

    function closePrintMenu() {
      const menu = document.getElementById('printMenu');
      const button = document.getElementById('btnPrintView');
      if (menu) menu.classList.add('hidden');
      if (button) button.setAttribute('aria-expanded', 'false');
    }

    function showPrintMenuWarning(message, detail) {
      const menu = document.getElementById('printMenu');
      if (!menu) return;
      menu.querySelector('.print-menu-warning')?.remove();
      const warning = document.createElement('div');
      warning.className = 'print-menu-warning';
      warning.setAttribute('role', 'alert');
      warning.innerHTML = `
        <span class="print-menu-warning-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4m0 4h.01"/><path d="M10.3 3.9 1.9 18.5A1.7 1.7 0 0 0 3.4 21h17.2a1.7 1.7 0 0 0 1.5-2.5L13.7 3.9a1.95 1.95 0 0 0-3.4 0Z"/></svg>
        </span>
        <span><strong>${escapeHtml(message)}</strong><small>${escapeHtml(detail)}</small></span>`;
      const heading = menu.querySelector('.print-menu-heading');
      heading.after(warning);
      window.setTimeout(() => warning.classList.add('is-leaving'), 3800);
      window.setTimeout(() => warning.remove(), 4200);
    }

    function hasActiveMatter() {
      return ['viewGradebook', 'viewBareme', 'viewQuickObs'].includes(appState.activeView) &&
        hasActiveGroup() &&
        getCurrentSubjectConfig() &&
        Boolean(appState.terms[appState.activeTerm] &&
          appState.terms[appState.activeTerm].subjectData[appState.activeSubjectId]);
    }

    function printUsingClasses(classes, meta = '') {
      const printMeta = document.getElementById('printMeta');
      if (printMeta) printMeta.textContent = meta;
      document.body.classList.add(...classes);
      const cleanup = () => {
        document.body.classList.remove(...classes);
        window.removeEventListener('afterprint', cleanup);
        if (printMeta) printMeta.textContent = '';
      };
      window.addEventListener('afterprint', cleanup);
      triggerPrintAfterPaint();
    }

    function printCurrentGradebook() {
      const proceed = () => {
        const group = appState.groups.find(g => g.id === appState.activeGroupId);
        const sub = getCurrentSubjectConfig();
        const meta = [group && !group.placeholder ? group.name : '', `Étape ${appState.activeTerm}`, sub && sub.shortName]
          .filter(Boolean).join(' · ');
        if (typeof renderGradebookView === 'function') renderGradebookView();
        printUsingClasses(['print-gradebook'], meta);
      };
      if (appState.activeView === 'viewGradebook') proceed();
      else navigateToView('viewGradebook', () => window.setTimeout(proceed, 0));
    }

    function printCurrentBareme() {
      if (!appState.students.length) {
        showToast('Ajoutez d’abord un élève pour imprimer sa grille de jugement professionnel.');
        return;
      }
      const selectedStudentId = appState.students.some(st => st.id === appState.selectedStudentId)
        ? appState.selectedStudentId
        : appState.students[0].id;
      const proceed = () => {
        appState.selectedStudentId = selectedStudentId;
        const group = appState.groups.find(g => g.id === appState.activeGroupId);
        const student = appState.students.find(st => st.id === appState.selectedStudentId);
        const sub = getCurrentSubjectConfig();
        const meta = [group && !group.placeholder ? group.name : '', `Étape ${appState.activeTerm}`, student ? student.name : '', sub && sub.shortName]
          .filter(Boolean).join(' · ');
        if (typeof renderBaremeView === 'function') renderBaremeView();
        printUsingClasses(['print-bareme'], meta);
      };
      if (appState.activeView === 'viewBareme') proceed();
      else navigateToView('viewBareme', () => {
        appState.selectedStudentId = selectedStudentId;
        window.setTimeout(proceed, 0);
      });
    }

    function buildPrintMenuButton(item) {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('role', 'menuitem');
      if (item.contextual) button.classList.add('is-contextual');
      if (item.disabled) button.disabled = true;
      button.innerHTML = `
        <span class="print-menu-icon">${PRINT_MENU_ICONS[item.icon]}</span>
        <span class="print-menu-copy"><strong>${escapeHtml(item.label)}</strong><small>${escapeHtml(item.description)}</small></span>`;
      if (!item.disabled) button.addEventListener('click', event => {
        if (item.requiresActiveMatter && !hasActiveMatter()) {
          showPrintMenuWarning('Aucune matière active', 'Ouvrez une matière ou une compétence dans la navigation, puis réessayez.');
          return;
        }
        closePrintMenu();
        item.action(event);
      });
      return button;
    }

    function getSelectedObservablePrintSubject() {
      const sel = typeof document !== 'undefined' ? document.getElementById('observablePrintSubject') : null;
      if (sel && sel.value) {
        const found = SUBJECTS_CONFIG.find(s => s.id === sel.value);
        if (found) return found;
      }
      return typeof getCurrentSubjectConfig === 'function' ? getCurrentSubjectConfig() : (SUBJECTS_CONFIG[0] || null);
    }

    function getSelectedGradebookPrintSubject() {
      const sel = typeof document !== 'undefined' ? document.getElementById('gradebookPrintSubject') : null;
      if (sel && sel.value) {
        const found = SUBJECTS_CONFIG.find(s => s.id === sel.value);
        if (found) return found;
      }
      return typeof getCurrentSubjectConfig === 'function' ? getCurrentSubjectConfig() : (SUBJECTS_CONFIG[0] || null);
    }

    function getObservableEntriesForPrint({ monthKey = '', allSubjects = false, subject = null } = {}) {
      const normalizedMonth = getPrintMonthKey(monthKey);
      const activeSub = subject || getSelectedObservablePrintSubject();
      const currentSub = typeof getCurrentSubjectConfig === 'function' ? getCurrentSubjectConfig() : null;
      if (!normalizedMonth) {
        if (!activeSub) return [];
        const isCurrentContext = currentSub && activeSub.id === currentSub.id;
        if (isCurrentContext) {
          return getActiveObservableAssignments().map(assignment => ({
            subject: activeSub,
            termId: String(appState.activeTerm),
            assignment
          }));
        }
        const termId = String(appState.activeTerm);
        const sd = appState.terms && appState.terms[termId] && appState.terms[termId].subjectData && appState.terms[termId].subjectData[activeSub.id];
        return sd && Array.isArray(sd.assignments)
          ? sd.assignments.filter(a => a.isObservation).map(assignment => ({ subject: activeSub, termId, assignment }))
          : [];
      }
      const subjects = allSubjects
        ? (typeof getVisibleSubjectsForContext === 'function' ? getVisibleSubjectsForContext(SUBJECTS_CONFIG) : SUBJECTS_CONFIG)
        : (activeSub ? [activeSub] : []);
      const entries = [];
      const seenLinks = new Set();
      ['1', '2', '3'].forEach(termId => {
        const termData = appState.terms && appState.terms[termId];
        if (!termData || !termData.subjectData) return;
        subjects.forEach(subItem => {
          const sd = termData.subjectData[subItem.id];
          if (!sd) return;
          const isActiveDraftContext = appState.activeView === 'viewQuickObs' &&
            String(appState.activeTerm) === termId &&
            currentSub && currentSub.id === subItem.id;
          const list = isActiveDraftContext
            ? getActiveObservableAssignments()
            : (sd.assignments || []).filter(assignment => assignment.isObservation);
          list.forEach(assignment => {
            if (getPrintMonthKey(assignment.date) !== normalizedMonth) return;
            if (allSubjects && assignment.linkId) {
              const linkKey = `${termId}:${assignment.linkId}`;
              if (assignment.linkOrigin === false || seenLinks.has(linkKey)) return;
              seenLinks.add(linkKey);
            }
            entries.push({ subject: subItem, termId, assignment });
          });
        });
      });
      entries.sort((a, b) => {
        const dateCmp = String(a.assignment.date || '').localeCompare(String(b.assignment.date || ''));
        if (dateCmp !== 0) return dateCmp;
        return String(a.subject.shortName || '').localeCompare(String(b.subject.shortName || ''), 'fr');
      });
      return entries;
    }

    function getObservablePrintMonthCounts(allSubjects = false, subject = null) {
      const activeSub = subject || getSelectedObservablePrintSubject();
      const currentSub = typeof getCurrentSubjectConfig === 'function' ? getCurrentSubjectConfig() : null;
      const subjects = allSubjects
        ? (typeof getVisibleSubjectsForContext === 'function' ? getVisibleSubjectsForContext(SUBJECTS_CONFIG) : SUBJECTS_CONFIG)
        : (activeSub ? [activeSub] : []);
      const datedItems = [];
      const seenLinks = new Set();
      ['1', '2', '3'].forEach(termId => {
        const termData = appState.terms && appState.terms[termId];
        if (!termData || !termData.subjectData) return;
        subjects.forEach(subItem => {
          const sd = termData.subjectData[subItem.id];
          if (!sd) return;
          const isActiveDraftContext = appState.activeView === 'viewQuickObs' &&
            String(appState.activeTerm) === termId &&
            currentSub && currentSub.id === subItem.id;
          const list = isActiveDraftContext
            ? getActiveObservableAssignments()
            : (sd.assignments || []).filter(assignment => assignment.isObservation);
          list.forEach(assignment => {
            if (allSubjects && assignment.linkId) {
              const linkKey = `${termId}:${assignment.linkId}`;
              if (assignment.linkOrigin === false || seenLinks.has(linkKey)) return;
              seenLinks.add(linkKey);
            }
            if (getPrintMonthKey(assignment.date)) datedItems.push(assignment);
          });
        });
      });
      return collectPrintMonthCounts(datedItems);
    }

    function hasAnyObservableAssignmentsInGroup() {
      if (getActiveObservableAssignments().length > 0) return true;
      if (!appState.terms) return false;
      const subjects = typeof getVisibleSubjectsForContext === 'function'
        ? getVisibleSubjectsForContext(SUBJECTS_CONFIG)
        : SUBJECTS_CONFIG;
      return ['1', '2', '3'].some(termId => {
        const termData = appState.terms[termId];
        if (!termData || !termData.subjectData) return false;
        return subjects.some(sub => {
          const sd = termData.subjectData[sub.id];
          return Boolean(sd && Array.isArray(sd.assignments) && sd.assignments.some(item => item.isObservation));
        });
      });
    }

    function hasAnyObservableAssignmentsForActiveSubject() {
      if (getActiveObservableAssignments().length > 0) return true;
      const activeSub = typeof getCurrentSubjectConfig === 'function' ? getCurrentSubjectConfig() : null;
      if (!activeSub || !appState.terms) return false;
      return ['1', '2', '3'].some(termId => {
        const sd = appState.terms[termId] && appState.terms[termId].subjectData && appState.terms[termId].subjectData[activeSub.id];
        return Boolean(sd && Array.isArray(sd.assignments) && sd.assignments.some(item => item.isObservation));
      });
    }

    function getGradebookEntriesForPrint(subject, monthKey = '') {
      if (!subject || !appState.terms) return [];
      const normalizedMonth = getPrintMonthKey(monthKey);
      const filterAssignment = asg => subject.isIlss ? Boolean(asg && asg.isIlssAssessment) : Boolean(asg);
      if (!normalizedMonth) {
        const termId = String(appState.activeTerm);
        const sd = appState.terms[termId] && appState.terms[termId].subjectData && appState.terms[termId].subjectData[subject.id];
        return sd && Array.isArray(sd.assignments)
          ? sd.assignments.filter(filterAssignment).map(assignment => ({ termId, assignment }))
          : [];
      }
      const entries = [];
      ['1', '2', '3'].forEach(termId => {
        const sd = appState.terms[termId] && appState.terms[termId].subjectData && appState.terms[termId].subjectData[subject.id];
        if (!sd || !Array.isArray(sd.assignments)) return;
        sd.assignments.filter(filterAssignment).forEach(assignment => {
          if (getPrintMonthKey(assignment.date) === normalizedMonth) {
            entries.push({ termId, assignment });
          }
        });
      });
      entries.sort((a, b) => String(a.assignment.date || '').localeCompare(String(b.assignment.date || '')));
      return entries;
    }

    function getGradebookPrintMonthCounts(subject) {
      if (!subject || !appState.terms) return [];
      const filterAssignment = asg => subject.isIlss ? Boolean(asg && asg.isIlssAssessment) : Boolean(asg);
      const dated = [];
      ['1', '2', '3'].forEach(termId => {
        const sd = appState.terms[termId] && appState.terms[termId].subjectData && appState.terms[termId].subjectData[subject.id];
        if (!sd || !Array.isArray(sd.assignments)) return;
        sd.assignments.filter(filterAssignment).forEach(asg => {
          if (getPrintMonthKey(asg.date)) dated.push(asg);
        });
      });
      return collectPrintMonthCounts(dated);
    }

    function getSummaryPrintMonthCounts() {
      if (!appState.terms) return [];
      const subjects = typeof getVisibleSubjectsForContext === 'function'
        ? getVisibleSubjectsForContext(SUBJECTS_CONFIG)
        : SUBJECTS_CONFIG;
      const dated = [];
      const seenLinks = new Set();
      ['1', '2', '3'].forEach(termId => {
        const termData = appState.terms[termId];
        if (!termData || !termData.subjectData) return;
        subjects.forEach(subject => {
          const sd = termData.subjectData[subject.id];
          if (!sd || !Array.isArray(sd.assignments)) return;
          sd.assignments.forEach(asg => {
            if (subject.isIlss && !asg.isIlssAssessment) return;
            if (asg.linkId) {
              const linkKey = `${termId}:${asg.linkId}`;
              if (asg.linkOrigin === false || seenLinks.has(linkKey)) return;
              seenLinks.add(linkKey);
            }
            if (getPrintMonthKey(asg.date)) dated.push(asg);
          });
        });
      });
      return collectPrintMonthCounts(dated);
    }

    function renderPrintMenu() {
      const menu = document.getElementById('printMenu');
      if (!menu) return;
      const hasObservables = hasAnyObservableAssignmentsInGroup();
      const hasStudents = appState.students.length > 0;
      const hasGroup = typeof hasActiveGroup === 'function' && hasActiveGroup();
      const activeView = appState.activeView;
      const isAccueil = typeof isAccueilGroup === 'function' && isAccueilGroup();
      const activeGroupObj = appState.groups.find(g => g.id === appState.activeGroupId);
      const isPrescoGroup = activeGroupObj && activeGroupObj.level === 'P';
      const activeStudent = appState.students.find(s => s.id === appState.selectedStudentId) || appState.students[0] || null;
      const hasAnyCompLevels = Boolean(
        activeStudent && !isAccueil && !isPrescoGroup &&
        typeof getCompetencyTabs === 'function' && typeof getAnnualCompetencyPicks === 'function' && typeof computeCompetencyResult === 'function' &&
        getCompetencyTabs().some(tab => !tab.disabled && tab.scales.some(scale => Boolean(computeCompetencyResult(scale, getAnnualCompetencyPicks(activeStudent)[scale.id]))))
      );

      menu.innerHTML = '<div class="print-menu-heading">Que souhaitez-vous imprimer ?</div>';
      const appendGroupTitle = title => {
        const el = document.createElement('div');
        el.className = 'print-menu-group-label';
        el.textContent = title;
        menu.appendChild(el);
      };

      appendGroupTitle('Pour les parents et bilans');
      [
        {
          icon: 'summary',
          label: 'Synthèse individuelle',
          description: hasStudents
            ? 'Rencontre de parents, étape, mois ou bilan annuel.'
            : 'Ajoutez d’abord un élève.',
          contextual: activeView === 'viewGlobalReport',
          disabled: !hasStudents,
          action: () => openSummaryPrintDialog(activeView === 'viewGlobalReport' ? appState.selectedStudentId : null)
        },
        ...(!isAccueil && !isPrescoGroup ? [{
          icon: 'rubric',
          label: 'Niveaux de compétence',
          description: hasAnyCompLevels
            ? `Échelles MEQ établies pour ${activeStudent.name}.`
            : 'Complétez d’abord une échelle dans la Synthèse.',
          contextual: false,
          disabled: !hasStudents || !hasAnyCompLevels,
          action: () => {
            const target = appState.students.find(s => s.id === appState.selectedStudentId) || appState.students[0];
            if (target) printCompetencySheet(target, 'annual');
          }
        }] : [])
      ].forEach(item => menu.appendChild(buildPrintMenuButton(item)));

      appendGroupTitle('Pour la classe et la correction');
      [
        {
          icon: 'gradebook',
          label: isPrescoGroup ? 'Portrait de domaine' : 'Carnet de matière',
          description: hasGroup
            ? (isPrescoGroup ? 'Choisir le domaine de développement, l’étape ou un mois précis.' : 'Choisir la matière, l’étape ou un mois précis.')
            : 'Créez d’abord un groupe.',
          contextual: activeView === 'viewGradebook',
          disabled: !hasGroup || !hasStudents,
          action: openGradebookPrintDialog
        },
        {
          icon: 'observable',
          label: isPrescoGroup ? 'Grilles d’observation' : 'Évaluations observables',
          description: hasObservables
            ? (isPrescoGroup ? 'Par domaine, activité ou mois, remplie ou vierge.' : 'Par matière, évaluation ou mois, remplie ou vierge.')
            : hasStudents
              ? 'Aucune grille enregistrée dans ce groupe.'
              : 'Ajoutez d’abord un élève et une grille.',
          contextual: activeView === 'viewQuickObs' || (hasObservables && activeView === 'viewGradebook'),
          disabled: !hasStudents || !hasObservables,
          action: openObservablePrintDialog
        },
        ...(!isPrescoGroup ? [{
          icon: 'rubric',
          label: 'Jugement professionnel',
          description: hasStudents
            ? 'Barème et repères : matière, compétence et élèves au choix.'
            : 'Ajoutez d’abord un élève.',
          contextual: activeView === 'viewBareme',
          disabled: !hasStudents,
          action: openBaremePrintDialog
        }] : []),
        {
          icon: 'students',
          label: 'Liste des élèves',
          description: 'Feuille de suivi en portrait à lignes ajustées.',
          contextual: activeView === 'viewStudents',
          disabled: !hasStudents,
          action: printStudentList
        }
      ].forEach(item => menu.appendChild(buildPrintMenuButton(item)));
    }

    // #14 : Raccourcis de sélection par niveau (ex. 3e / 4e) dans les modales d'impression multi-niveaux
    function renderPrintLevelShortcuts(hostId, containerId, students, toggleBtnId, onUpdate) {
      const host = document.getElementById(hostId);
      const container = document.getElementById(containerId);
      if (!host || !container) return;
      host.replaceChildren();
      const levels = [...new Set((students || []).map(s => String(s.gradeLevel || '')).filter(l => GRADE_LEVEL_LABELS[l]))];
      const order = { P: 0, '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6 };
      levels.sort((a, b) => (order[a] ?? 9) - (order[b] ?? 9));
      if (levels.length <= 1) return;
      levels.forEach(lvl => {
        const count = students.filter(s => String(s.gradeLevel || '') === lvl).length;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.dataset.printLevelPick = lvl;
        btn.className = 'print-lvl-shortcut-btn';
        btn.textContent = `${formatShortLevelTag(lvl)} (${count})`;
        btn.title = `Sélectionner uniquement les élèves de ${GRADE_LEVEL_LABELS[lvl]}`;
        btn.addEventListener('click', () => {
          const lvlIds = new Set(students.filter(s => String(s.gradeLevel || '') === lvl).map(s => s.id));
          const inputs = [...container.querySelectorAll('input[type="checkbox"]')];
          inputs.forEach(inp => { inp.checked = lvlIds.has(inp.value); });
          const toggleBtn = document.getElementById(toggleBtnId);
          if (toggleBtn) {
            toggleBtn.textContent = inputs.some(i => !i.checked) ? `Toute la classe (${inputs.length})` : 'Tout désélectionner';
          }
          if (typeof onUpdate === 'function') onUpdate();
        });
        host.appendChild(btn);
      });
    }

    // #15 : Modale d'aperçu avant impression avec estimation du nombre de pages
    let activePrintPreviewConfirm = null;
    function openPrintPreviewDialog({ title, metaText, html, orientation = 'portrait', onConfirmPrint }) {
      const dialog = document.getElementById('printPreviewDialog');
      const titleEl = document.getElementById('printPreviewTitle');
      const metaEl = document.getElementById('printPreviewMeta');
      const bodyEl = document.getElementById('printPreviewBody');
      if (!dialog || !bodyEl) return;
      if (titleEl) titleEl.textContent = title || 'Aperçu avant impression';
      if (metaEl) metaEl.textContent = metaText || '';
      bodyEl.className = `print-preview-body ${orientation === 'landscape' ? 'is-landscape' : 'is-portrait'}`;
      bodyEl.innerHTML = html || '';
      activePrintPreviewConfirm = typeof onConfirmPrint === 'function' ? onConfirmPrint : null;
      dialog.showModal();
      bodyEl.scrollTop = 0;
    }

    function getSelectedObservablePrintEntries() {
      const monthKey = document.getElementById('observablePrintMonth')?.value || '';
      const allSubjects = Boolean(monthKey && document.getElementById('observablePrintAllSubjects')?.checked);
      const entries = getObservableEntriesForPrint({ monthKey, allSubjects });
      const chosen = document.getElementById('observablePrintAssignment')?.value || '';
      if (monthKey && chosen === '__all_month__') return entries;
      const found = entries.find(entry => `${entry.termId}::${entry.subject.id}::${entry.assignment.id}` === chosen || entry.assignment.id === chosen);
      return found ? [found] : [];
    }

    function updateObservablePrintSummary() {
      const summary = document.getElementById('observablePrintSummary');
      if (!summary) return;
      const studentIds = new Set([...document.querySelectorAll('#observablePrintStudents input:checked')].map(input => input.value));
      const students = appState.students.filter(st => studentIds.has(st.id));
      const entries = getSelectedObservablePrintEntries();
      const monthKey = document.getElementById('observablePrintMonth')?.value || '';
      if (!students.length) {
        summary.textContent = 'Sélectionnez au moins un élève';
        return;
      }
      let pages = 0;
      students.forEach(student => {
        entries.forEach(entry => {
          if (isSubjectApplicableForStudent(entry.subject, student) && isAssignmentForStudent(entry.assignment, student)) {
            pages += 1;
          }
        });
      });
      const monthSuffix = monthKey ? ` · ${formatPrintMonthLabel(monthKey)}` : '';
      summary.textContent = pages
        ? `${pages} grille${pages > 1 ? 's' : ''} · Paysage (${pages} page${pages > 1 ? 's' : ''})${monthSuffix}`
        : 'Aucune grille applicable pour cette sélection';
    }

    function updateGradebookPrintSummary() {
      const summary = document.getElementById('gradebookPrintSummary');
      if (!summary) return;
      const subject = getSelectedGradebookPrintSubject();
      const monthKey = document.getElementById('gradebookPrintMonth')?.value || '';
      const studentsCount = document.querySelectorAll('#gradebookPrintStudents input:checked').length;
      const entries = getGradebookEntriesForPrint(subject, monthKey);
      if (!studentsCount) {
        summary.textContent = 'Sélectionnez au moins un élève';
        return;
      }
      const periodText = monthKey ? formatPrintMonthLabel(monthKey) : `Étape ${appState.activeTerm}`;
      summary.textContent = `${studentsCount} élève${studentsCount > 1 ? 's' : ''} · ${entries.length} éval${entries.length > 1 ? 's' : ''} · Paysage · ${periodText}`;
    }

    function estimateSummaryPagesPerStudent(options) {
      const opt = options || {};
      let score = 0;
      if (opt.overall) score += 0.15;
      if (opt.summary) score += 0.45;
      if (opt.comment) score += 0.25;
      if (opt.supports) score += 0.2;
      if (opt.pending) score += 0.15;
      if (opt.competencies) score += 0.45;
      if (opt.details) score += 0.6;
      return score > 1.35 ? 2 : 1;
    }

    function updateSummaryPrintSummary() {
      const students = document.querySelectorAll('#summaryPrintStudents input:checked').length;
      const options = {};
      document.querySelectorAll('#summaryPrintOptions input[type="checkbox"]').forEach(input => {
        options[input.value] = input.checked;
      });
      const optionsCount = Object.values(options).filter(Boolean).length;
      const rawPeriod = document.getElementById('summaryPrintMonth')?.value || '';
      const summary = document.getElementById('summaryPrintSummary');
      if (!summary) return;
      const termMatch = /^term:([123])$/.exec(rawPeriod);
      const periodSuffix = termMatch
        ? ` · Étape ${termMatch[1]}`
        : (rawPeriod ? ` · ${formatPrintMonthLabel(rawPeriod)}` : ' · Année');
      const perStudent = estimateSummaryPagesPerStudent(options);
      const estPages = students * perStudent;
      summary.textContent = students
        ? `${students} fiche${students > 1 ? 's' : ''} · ~${perStudent} p./élève (~${estPages} page${estPages > 1 ? 's' : ''}) · ${optionsCount} section${optionsCount > 1 ? 's' : ''}${periodSuffix}`
        : 'Sélectionnez au moins un élève';
    }

    function updateBaremePrintSummary() {
      const count = document.querySelectorAll('#baremePrintStudents input:checked').length;
      const summary = document.getElementById('baremePrintSummary');
      if (summary) summary.textContent = count
        ? `${count} grille${count > 1 ? 's' : ''} · Paysage (${count} page${count > 1 ? 's' : ''})`
        : 'Sélectionnez au moins un élève';
    }

    function populateGradebookPrintMonths(subject) {
      const monthSelect = document.getElementById('gradebookPrintMonth');
      if (!monthSelect || !subject) return;
      const months = getGradebookPrintMonthCounts(subject);
      monthSelect.innerHTML = '';
      const allOpt = document.createElement('option');
      allOpt.value = '';
      allOpt.textContent = `Toute l’étape active (Étape ${appState.activeTerm})`;
      monthSelect.appendChild(allOpt);
      months.forEach(({ monthKey, label, count }) => {
        const opt = document.createElement('option');
        opt.value = monthKey;
        opt.textContent = `${label} (${count} évaluation${count > 1 ? 's' : ''})`;
        monthSelect.appendChild(opt);
      });
      monthSelect.value = '';
    }

    function openGradebookPrintDialog() {
      const dialog = document.getElementById('gradebookPrintDialog');
      const subjectSelect = document.getElementById('gradebookPrintSubject');
      const monthSelect = document.getElementById('gradebookPrintMonth');
      const printableSubjects = typeof getVisibleSubjectsForContext === 'function'
        ? getVisibleSubjectsForContext(SUBJECTS_CONFIG)
        : SUBJECTS_CONFIG;
      if (!dialog || !monthSelect || !printableSubjects.length) {
        printCurrentGradebook();
        return;
      }
      if (!appState.students.length) {
        showToast('Ajoutez d’abord un élève pour imprimer le carnet.');
        return;
      }
      if (subjectSelect) {
        subjectSelect.innerHTML = '';
        printableSubjects.forEach(sub => {
          const display = getSubjectContextDisplay(sub);
          const opt = document.createElement('option');
          opt.value = sub.id;
          opt.textContent = display.partLabel
            ? `${display.groupLabel || display.shortName} — ${display.partLabel}`
            : (display.fullName || display.shortName);
          subjectSelect.appendChild(opt);
        });
        subjectSelect.value = printableSubjects.some(s => s.id === appState.activeSubjectId)
          ? appState.activeSubjectId
          : printableSubjects[0].id;
      }
      const subject = getSelectedGradebookPrintSubject();
      populateGradebookPrintMonths(subject);
      const studentsContainer = document.getElementById('gradebookPrintStudents');
      if (studentsContainer) studentsContainer.innerHTML = '';
      renderGradebookPrintStudents();
      dialog.showModal();
    }

    function renderGradebookPrintStudents() {
      const subject = getSelectedGradebookPrintSubject();
      const monthKey = document.getElementById('gradebookPrintMonth')?.value || '';
      const container = document.getElementById('gradebookPrintStudents');
      const hint = document.getElementById('gradebookPrintMonthHint');
      if (!subject || !container) return;
      const entries = getGradebookEntriesForPrint(subject, monthKey);
      const display = getSubjectContextDisplay(subject);
      if (hint) {
        hint.textContent = monthKey
          ? `${display.shortName || subject.shortName} · ${formatPrintMonthLabel(monthKey)} · ${entries.length} évaluation${entries.length > 1 ? 's' : ''} (moyenne calculée pour ce mois uniquement).`
          : `${display.shortName || subject.shortName} · Étape ${appState.activeTerm} · ${entries.length} évaluation${entries.length > 1 ? 's' : ''}.`;
      }
      const prevChecked = new Set([...container.querySelectorAll('input:checked')].map(input => input.value));
      const hadExisting = container.children.length > 0;
      const applicableStudents = appState.students.filter(st => isSubjectApplicableForStudent(subject, st));
      const list = applicableStudents.length ? applicableStudents : appState.students;
      const showLvlTags = typeof getPresentStudentLevels === 'function' && getPresentStudentLevels().length > 1;
      container.innerHTML = '';
      list.forEach(student => {
        const isChecked = hadExisting ? prevChecked.has(student.id) : true;
        const label = document.createElement('label');
        label.className = 'print-student-choice';
        const lvlBadge = showLvlTags && student.gradeLevel ? `<em class="print-stu-lvl">${escapeHtml(formatShortLevelTag(student.gradeLevel))}</em>` : '';
        label.innerHTML = `<input type="checkbox" value="${escapeHtml(student.id)}"${isChecked ? ' checked' : ''}><span>${escapeHtml(student.name)}${lvlBadge}</span>`;
        label.querySelector('input').addEventListener('change', updateGradebookPrintSummary);
        container.appendChild(label);
      });
      renderPrintLevelShortcuts('gradebookPrintLevelShortcuts', 'gradebookPrintStudents', list, 'btnToggleGradebookStudents', updateGradebookPrintSummary);
      const currentBtn = document.getElementById('btnGradebookCurrentStudent');
      if (currentBtn) {
        const hasCurrent = list.some(student => student.id === appState.selectedStudentId);
        currentBtn.disabled = !hasCurrent;
        currentBtn.title = hasCurrent ? 'Ne garder que l’élève sélectionné' : 'Aucun élève sélectionné';
      }
      const toggle = document.getElementById('btnToggleGradebookStudents');
      if (toggle) {
        const inputs = [...container.querySelectorAll('input')];
        toggle.textContent = inputs.some(input => !input.checked) ? 'Tout sélectionner' : 'Tout désélectionner';
      }
      updateGradebookPrintSummary();
    }

    function renderGradebookPrintSheetHtml(subject, students, monthKey = '') {
      const normalizedMonth = getPrintMonthKey(monthKey);
      const monthLabel = normalizedMonth ? formatPrintMonthLabel(normalizedMonth) : '';
      const entries = getGradebookEntriesForPrint(subject, normalizedMonth);
      const group = appState.groups.find(item => item.id === appState.activeGroupId);
      const groupName = group && !group.placeholder ? group.name : '';
      const displaySub = getSubjectContextDisplay(subject);
      const titleText = displaySub.officialWeightLabel
        ? `${displaySub.fullName || subject.fullName} — ${displaySub.officialWeightLabel}`
        : (displaySub.fullName || subject.fullName || subject.shortName);
      const todayStr = new Date().toLocaleDateString('fr-CA', { year: 'numeric', month: 'short', day: 'numeric' });
      const distinctTerms = new Set(entries.map(entry => entry.termId));
      const showTermTag = normalizedMonth && (distinctTerms.size > 1 || (distinctTerms.size === 1 && !distinctTerms.has(String(appState.activeTerm))));

      const asgHeadersHtml = entries.map(({ termId, assignment }) => {
        const dateShort = formatPrintShortDate(assignment.date);
        let subMeta = '';
        if (subject.isIlss) {
          const evLbl = typeof ILSS_EVIDENCE_LABELS !== 'undefined' ? ILSS_EVIDENCE_LABELS[assignment.evidenceType] : '';
          subMeta = [
            assignment.isObservation ? (evLbl ? `Obs. · ${evLbl}` : 'Observable') : (evLbl || 'Éval.'),
            dateShort,
            showTermTag ? `Ét. ${termId}` : ''
          ].filter(Boolean).join(' · ');
        } else {
          const outOf = !assignment.isObservation ? getAssignmentOutOf(assignment) : 100;
          const weightVal = Math.round(Number(getAssignmentWeightForLevel(assignment, '', subject, appState.terms[termId])) || 0);
          subMeta = [
            dateShort,
            outOf !== 100 ? `/${formatScoreNumber(outOf)}` : '',
            !normalizedMonth ? `${weightVal} %` : '',
            showTermTag ? `Ét. ${termId}` : ''
          ].filter(Boolean).join(' · ');
        }
        return `<th>${escapeHtml(assignment.title || 'Évaluation sans titre')}${subMeta ? `<small>${escapeHtml(subMeta)}</small>` : ''}</th>`;
      }).join('');

      const summaryHeadersHtml = subject.isIlss
        ? `<th>${normalizedMonth ? 'Repère du mois' : 'Jugement d’étape'}</th>`
        : normalizedMonth
          ? `<th>Moy. du mois</th><th>Cote</th>`
          : `<th>Moy. Travaux</th><th>Note finale</th>`;

      const rowsHtml = students.map(student => {
        const levelText = GRADE_LEVEL_LABELS[student.gradeLevel] || '';
        const cellsHtml = entries.map(({ termId, assignment }) => {
          const termData = appState.terms[termId];
          const sd = termData && termData.subjectData && termData.subjectData[subject.id];
          const rec = sd && sd.studentRecords && sd.studentRecords[student.id];
          if (!rec) return '<td>—</td>';
          if (subject.isIlss) {
            const res = typeof getIlssAssignmentResult === 'function'
              ? getIlssAssignmentResult(subject, termId, assignment, student)
              : { palier: '', cote: '' };
            const label = typeof formatIlssResult === 'function' ? formatIlssResult(res) : '';
            return `<td>${escapeHtml(label || '—')}</td>`;
          }
          if (!isAssignmentForStudent(assignment, student)) {
            return `<td><span style="color:#94a3b8">—</span></td>`;
          }
          const raw = rec.scores && rec.scores[assignment.id] !== undefined ? String(rec.scores[assignment.id]).trim() : '';
          const upper = raw.toUpperCase();
          const meta = rec.scoreMeta && rec.scoreMeta[assignment.id] ? rec.scoreMeta[assignment.id] : null;
          const flags = getCellFlags(rec, assignment.id);
          const flagsHtml = flags.length ? `<span class="gb-print-flags">[${flags.map(escapeHtml).join(', ')}]</span>` : '';
          let valText = '—';
          if (upper === 'NR' || upper === 'JUST' || upper === 'JUS' || upper === 'REP') {
            valText = upper === 'JUS' ? 'JUST' : upper;
          } else if (upper === '-' || (meta && meta.notEvaluated)) {
            valText = 'N/A';
          } else if (raw !== '') {
            const num = Number(raw.replace(',', '.'));
            if (assignment.isObservation && Number.isFinite(num)) {
              const code = (meta && meta.code) ? meta.code : pctToClosestGradeCode(num);
              valText = `${code} (${Math.round(num)} %)`;
            } else if (Number.isFinite(num)) {
              const outOf = getAssignmentOutOf(assignment);
              const pct = outOf > 0 ? Math.round((num / outOf) * 100) : Math.round(num);
              valText = outOf !== 100 ? `${formatScoreNumber(num)}/${formatScoreNumber(outOf)} (${pct} %)` : `${pct} %`;
            } else {
              valText = raw;
            }
          }
          return `<td>${escapeHtml(valText)}${flagsHtml}</td>`;
        }).join('');

        let summaryCellsHtml = '';
        if (subject.isIlss) {
          const finalRes = normalizedMonth
            ? computeStudentMonthlyIlssResult(subject, entries, student)
            : (typeof getIlssFinalJudgment === 'function' ? getIlssFinalJudgment(subject, appState.activeTerm, student) : { palier: '', cote: '' });
          const finalLbl = typeof formatIlssResult === 'function' ? formatIlssResult(finalRes) : '';
          summaryCellsHtml = `<td class="gb-print-summary-col">${escapeHtml(finalLbl || '—')}</td>`;
        } else if (normalizedMonth) {
          const mRes = computeStudentMonthlySubjectResult(entries, student, subject);
          const mCode = mRes.avgPct !== null ? pctToClosestGradeCode(mRes.avgPct) : '—';
          summaryCellsHtml = `
            <td class="gb-print-summary-col">${mRes.avgPct !== null ? `${mRes.avgPct} %` : '—'}</td>
            <td class="gb-print-summary-col">${escapeHtml(mCode)}</td>`;
        } else {
          const sum = computeStudentSubjectSummary(appState.activeTerm, subject.id, student.id);
          const recNow = appState.terms[appState.activeTerm]?.subjectData?.[subject.id]?.studentRecords?.[student.id];
          const avgText = sum.assignmentsAvg !== null ? `${sum.assignmentsAvg} %` : '—';
          const finalText = sum.finalPct !== null
            ? `${sum.finalLetter} (${sum.finalPct} %)${recNow && recNow.finalJudgmentOverride !== '' ? '*' : ''}`
            : '—';
          summaryCellsHtml = `
            <td class="gb-print-summary-col">${escapeHtml(avgText)}</td>
            <td class="gb-print-summary-col">${escapeHtml(finalText)}</td>`;
        }

        return `
          <tr>
            <td><strong>${escapeHtml(student.name)}</strong>${levelText ? `<small>${escapeHtml(levelText)}</small>` : ''}</td>
            ${cellsHtml}
            ${summaryCellsHtml}
          </tr>`;
      }).join('');

      return `
        <article class="gb-print-page">
          <header class="gb-print-head">
            <div>
              <h1>${escapeHtml(titleText)}</h1>
              <p>${[groupName, `${students.length} élève${students.length > 1 ? 's' : ''}`, `Imprimé le ${todayStr}`].filter(Boolean).join(' · ')}</p>
            </div>
            <div class="gb-print-period">${escapeHtml(normalizedMonth ? `Mois : ${monthLabel}` : `Étape ${appState.activeTerm}`)}</div>
          </header>
          ${entries.length === 0
            ? `<p style="font-size:10px;color:#475569;margin:8px 0;">Aucune évaluation consignée pour cette période.</p>`
            : `<table class="gb-print-table">
                <thead>
                  <tr>
                    <th>Élève</th>
                    ${asgHeadersHtml}
                    ${summaryHeadersHtml}
                  </tr>
                </thead>
                <tbody>${rowsHtml}</tbody>
              </table>`}
          <div class="gb-print-foot">${normalizedMonth ? `Carnet de matière filtré pour ${escapeHtml(monthLabel)} uniquement.` : `Carnet de matière — Étape ${escapeHtml(appState.activeTerm)}.`}</div>
        </article>`;
    }

    function buildGradebookPrintPayload() {
      const subject = getSelectedGradebookPrintSubject();
      const monthKey = document.getElementById('gradebookPrintMonth')?.value || '';
      const studentIds = [...document.querySelectorAll('#gradebookPrintStudents input:checked')].map(input => input.value);
      const students = appState.students.filter(student => studentIds.includes(student.id));
      if (!subject || !students.length) {
        showToast('Sélectionnez au moins un élève à imprimer.');
        return null;
      }
      if (monthKey && getGradebookEntriesForPrint(subject, monthKey).length === 0) {
        showToast('Aucune évaluation consignée dans cette matière pour le mois sélectionné.');
        return null;
      }
      return {
        subject,
        students,
        monthKey,
        html: renderGradebookPrintSheetHtml(subject, students, monthKey)
      };
    }

    function executeGradebookPrint(payload) {
      if (!payload) return;
      let sheet = document.getElementById('gradebookPrintSheet');
      if (!sheet) {
        sheet = document.createElement('div');
        sheet.id = 'gradebookPrintSheet';
        document.body.appendChild(sheet);
      }
      sheet.innerHTML = payload.html;
      document.getElementById('gradebookPrintDialog')?.close();
      document.body.classList.add('print-gradebook-sheet');
      const cleanup = () => {
        document.body.classList.remove('print-gradebook-sheet');
        window.removeEventListener('afterprint', cleanup);
        removePrintArtifacts(['gradebookPrintSheet']);
      };
      window.addEventListener('afterprint', cleanup);
      triggerPrintAfterPaint();
    }

    function printGradebookBatch(event) {
      event.preventDefault();
      const payload = buildGradebookPrintPayload();
      if (payload) executeGradebookPrint(payload);
    }

    function openBaremePrintDialog() {
      const dialog = document.getElementById('baremePrintDialog');
      const select = document.getElementById('baremePrintSubject');
      if (!dialog || !select || !SUBJECTS_CONFIG.length || !appState.students.length) {
        showToast('Ajoutez d’abord un élève pour imprimer une grille de jugement professionnel.');
        return;
      }
      select.innerHTML = '';
      const printableSubjects = getVisibleSubjectsForContext(SUBJECTS_CONFIG).filter(subject => !subject.isIlss);
      if (!printableSubjects.length) {
        showToast('Les compétences ILSS utilisent les paliers qualitatifs, sans barème chiffré.');
        return;
      }
      printableSubjects.forEach(subject => {
        const display = getSubjectContextDisplay(subject);
        const option = document.createElement('option');
        option.value = subject.id;
        option.textContent = display.partLabel
          ? `${display.groupLabel || display.shortName} — ${display.partLabel}${display.officialWeightLabel ? ` — ${display.officialWeightLabel}` : ''}`
          : (display.fullName || display.shortName);
        select.appendChild(option);
      });
      select.value = printableSubjects.some(subject => subject.id === appState.activeSubjectId)
        ? appState.activeSubjectId
        : printableSubjects[0].id;
      renderBaremePrintStudents();
      dialog.showModal();
      revealBaremePrintFormat();
    }

    function revealBaremePrintFormat() {
      const box = document.getElementById('baremePrintFormatBox');
      if (!box) return;
      box.classList.remove('is-visible');
      void box.offsetWidth;
      window.setTimeout(() => box.classList.add('is-visible'), 20);
    }

    function renderBaremePrintStudents() {
      const container = document.getElementById('baremePrintStudents');
      const hint = document.getElementById('baremePrintSubjectHint');
      if (!container || !hint) return;
      const subject = SUBJECTS_CONFIG.find(item => item.id === document.getElementById('baremePrintSubject').value);
      if (!subject) return;
      const display = getSubjectContextDisplay(subject);
      hint.textContent = `${display.fullName || display.shortName}${display.officialWeightLabel ? ` — ${display.officialWeightLabel}` : ''} · Étape ${appState.activeTerm} · ${appState.students.length} élève${appState.students.length > 1 ? 's' : ''}`;
      const singleByDefault = appState.activeView === 'viewBareme' && appState.students.some(st => st.id === appState.selectedStudentId);
      container.innerHTML = '';
      appState.students.forEach(student => {
        const isChecked = singleByDefault ? student.id === appState.selectedStudentId : true;
        const label = document.createElement('label');
        label.className = 'print-student-choice';
        label.innerHTML = `<input type="checkbox" value="${escapeHtml(student.id)}"${isChecked ? ' checked' : ''}><span>${escapeHtml(student.name)}</span>`;
        label.querySelector('input').addEventListener('change', updateBaremePrintSummary);
        container.appendChild(label);
      });
      const currentBaremeBtn = document.getElementById('btnBaremeCurrentStudent');
      if (currentBaremeBtn) {
        const hasCurrent = appState.students.some(st => st.id === appState.selectedStudentId);
        currentBaremeBtn.disabled = !hasCurrent;
      }
      const toggleBaremeBtn = document.getElementById('btnToggleBaremeStudents');
      if (toggleBaremeBtn) {
        toggleBaremeBtn.textContent = singleByDefault ? `Toute la classe (${appState.students.length})` : 'Tout désélectionner';
      }
      updateBaremePrintSummary();
    }

    function renderBaremePrintPage(subject, student, blank = false) {
      subject = getSubjectDisplayConfig(subject, getEffectiveGradeLevel(student, subject) || student.gradeLevel);
      const subjectData = appState.terms[appState.activeTerm].subjectData[subject.id];
      const rec = subjectData && subjectData.studentRecords[student.id];
      if (!rec) return '';
      const checked = blank ? [] : (Array.isArray(rec.baremeChecked) ? rec.baremeChecked : []);
      const result = computeMajorityFromChecked(checked, rec.baremeOverrideCode, BAREME_ECOLE_ROWS.length);
      const group = appState.groups.find(item => item.id === appState.activeGroupId);
      const rows = BAREME_ECOLE_ROWS.map(row => {
        const cells = ['A', 'B', 'C', 'D', 'E'].map(family => {
          const statements = (row.cells[family] || []).map((text, index) => {
            const selected = checked.includes(`${row.id}_${family}_${index}`);
            return `<div class="observable-print-statement${selected ? ' is-selected' : ''}"><span class="observable-print-check"></span><span>${escapeHtml(text)}</span></div>`;
          }).join('');
          return `<td>${statements}</td>`;
        }).join('');
        const subHtml = row.subtitle ? `<div class="observable-print-sub">${escapeHtml(row.subtitle)}</div>` : '';
        return `<tr><th scope="row">${escapeHtml(row.title.replace(/ & /g, ' et '))}${subHtml}</th>${cells}</tr>`;
      }).join('');
      const resultText = blank
        ? 'Vierge avec nom'
        : result.hasData
          ? `${result.code} · ${result.pct} %${result.hasFinalGrade ? '' : ' (provisoire)'}`
          : 'À compléter';
      return `
        <article class="observable-print-page">
          <header class="observable-print-head">
            <div>
              <h1>${escapeHtml(student.name)}</h1>
              <p><strong>Jugement professionnel — Barème et repères</strong> · ${escapeHtml(subject.fullName || subject.shortName)}${subject.officialWeightLabel ? ` — ${escapeHtml(subject.officialWeightLabel)}` : ''}</p>
              <p>${escapeHtml(group && !group.placeholder ? group.name : '')} · Étape ${escapeHtml(appState.activeTerm)} · ${escapeHtml(new Date().toLocaleDateString('fr-CA'))}</p>
            </div>
            <div class="observable-print-result"><strong>${escapeHtml(resultText)}</strong>${!blank && rec.baremeOverrideCode ? '<p>Note ajustée manuellement</p>' : ''}</div>
          </header>
          <table class="observable-print-table">
            <thead><tr><th>Critère</th><th>Niveau A</th><th>Niveau B</th><th>Niveau C</th><th>Niveau D</th><th>Niveau E</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
          <div class="observable-print-foot">Jugement professionnel — Barème et repères</div>
        </article>`;
    }

    function printBaremeBatch(event) {
      event.preventDefault();
      const subject = SUBJECTS_CONFIG.find(item => item.id === document.getElementById('baremePrintSubject').value);
      const studentIds = [...document.querySelectorAll('#baremePrintStudents input:checked')].map(input => input.value);
      const students = appState.students.filter(student => studentIds.includes(student.id));
      if (!subject || !students.length) {
        showToast('Sélectionnez au moins un élève à imprimer.');
        return;
      }
      let sheet = document.getElementById('baremeBatchPrintSheet');
      if (!sheet) {
        sheet = document.createElement('div');
        sheet.id = 'baremeBatchPrintSheet';
        document.body.appendChild(sheet);
      }
      const blank = document.querySelector('input[name="baremePrintFormat"]:checked').value === 'blank';
      sheet.innerHTML = students.map(student => renderBaremePrintPage(subject, student, blank)).join('');
      if (!sheet.innerHTML) {
        showToast('Aucune grille de repères n’est disponible pour cette sélection.');
        return;
      }
      document.getElementById('baremePrintDialog').close();
      document.body.classList.add('print-bareme-batch');
      const cleanup = () => {
        document.body.classList.remove('print-bareme-batch');
        window.removeEventListener('afterprint', cleanup);
        removePrintArtifacts(['baremeBatchPrintSheet']);
      };
      window.addEventListener('afterprint', cleanup);
      triggerPrintAfterPaint();
    }

    function applySummaryPrintPreset(presetName) {
      const isParents = presetName === 'parents';
      const setOpt = (val, checked) => {
        const input = document.querySelector(`#summaryPrintOptions input[value="${val}"]`);
        if (input && !input.closest('label')?.classList.contains('hidden')) input.checked = checked;
      };
      if (isParents) {
        setOpt('overall', true);
        setOpt('summary', true);
        setOpt('comment', true);
        setOpt('supports', true);
        setOpt('competencies', false);
        setOpt('pending', true);
        setOpt('details', false);
      } else {
        ['overall', 'summary', 'comment', 'supports', 'competencies', 'pending', 'details'].forEach(v => setOpt(v, true));
      }
      document.getElementById('btnSummaryPresetParents')?.classList.toggle('is-active', isParents);
      document.getElementById('btnSummaryPresetFull')?.classList.toggle('is-active', !isParents);
      updateSummaryPrintSummary();
    }

    function openSummaryPrintDialog(preselectStudentId = null) {
      const dialog = document.getElementById('summaryPrintDialog');
      const container = document.getElementById('summaryPrintStudents');
      const monthSelect = document.getElementById('summaryPrintMonth');
      const monthHint = document.getElementById('summaryPrintMonthHint');
      if (!dialog || !container || !appState.students.length) {
        showToast('Ajoutez d’abord un élève à la synthèse.');
        return;
      }
      const isAccueil = typeof isAccueilGroup === 'function' && isAccueilGroup();
      const activeGroupObj = appState.groups.find(g => g.id === appState.activeGroupId);
      const isPrescoGroup = activeGroupObj && activeGroupObj.level === 'P';
      const overallOptLabel = document.querySelector('#summaryPrintOptions [data-summary-opt="overall"]');
      if (overallOptLabel) {
        const hideOverall = isAccueil || isPrescoGroup;
        overallOptLabel.classList.toggle('hidden', hideOverall);
        const cb = overallOptLabel.querySelector('input');
        if (cb && hideOverall) cb.checked = false;
      }
      const compOptLabel = document.querySelector('#summaryPrintOptions [data-summary-opt="competencies"]');
      if (compOptLabel) {
        const hideComp = isAccueil || isPrescoGroup;
        compOptLabel.classList.toggle('hidden', hideComp);
        const cb = compOptLabel.querySelector('input');
        if (cb && hideComp) cb.checked = false;
      }

      if (monthSelect) {
        const months = getSummaryPrintMonthCounts();
        monthSelect.innerHTML = '';
        const allOpt = document.createElement('option');
        allOpt.value = '';
        allOpt.textContent = 'Toute l’année (3 étapes)';
        monthSelect.appendChild(allOpt);
        const termGroup = document.createElement('optgroup');
        termGroup.label = 'Une seule étape (bulletins / rencontres)';
        ['1', '2', '3'].forEach(t => {
          const opt = document.createElement('option');
          opt.value = `term:${t}`;
          opt.textContent = `Étape ${t} seulement`;
          termGroup.appendChild(opt);
        });
        monthSelect.appendChild(termGroup);
        if (months.length) {
          const monthGroup = document.createElement('optgroup');
          monthGroup.label = 'Un mois précis';
          months.forEach(({ monthKey, label, count }) => {
            const opt = document.createElement('option');
            opt.value = monthKey;
            opt.textContent = `${label} (${count} évaluation${count > 1 ? 's' : ''})`;
            monthGroup.appendChild(opt);
          });
          monthSelect.appendChild(monthGroup);
        }
        monthSelect.value = '';
        if (monthHint) {
          monthHint.textContent = 'Choisissez l’année complète, une seule étape ou un mois précis.';
        }
      }
      const inferredStudentId = typeof preselectStudentId === 'string'
        ? preselectStudentId
        : (appState.activeView === 'viewGlobalReport' ? appState.selectedStudentId : null);
      const targetStudentId = inferredStudentId && appState.students.some(st => st.id === inferredStudentId)
        ? inferredStudentId
        : null;
      const ordered = typeof getGlobalReportOrderedStudents === 'function' ? getGlobalReportOrderedStudents() : appState.students;
      const showLvlTags = typeof getPresentStudentLevels === 'function' && getPresentStudentLevels().length > 1;
      container.innerHTML = '';
      ordered.forEach(student => {
        const checked = targetStudentId ? student.id === targetStudentId : true;
        const label = document.createElement('label');
        label.className = 'print-student-choice';
        const lvlBadge = showLvlTags && student.gradeLevel ? `<em class="print-stu-lvl">${escapeHtml(formatShortLevelTag(student.gradeLevel))}</em>` : '';
        label.innerHTML = `<input type="checkbox" value="${escapeHtml(student.id)}"${checked ? ' checked' : ''}><span>${escapeHtml(student.name)}${lvlBadge}</span>`;
        label.querySelector('input').addEventListener('change', updateSummaryPrintSummary);
        container.appendChild(label);
      });
      renderPrintLevelShortcuts('summaryPrintLevelShortcuts', 'summaryPrintStudents', ordered, 'btnToggleSummaryStudents', updateSummaryPrintSummary);
      const currentOnlyButton = document.getElementById('btnSummaryCurrentStudent');
      if (currentOnlyButton) {
        currentOnlyButton.disabled = !appState.students.some(student => student.id === appState.selectedStudentId);
        currentOnlyButton.title = currentOnlyButton.disabled ? 'Aucun élève affiché dans la synthèse' : 'Ne garder que l’élève affiché dans la synthèse';
      }
      document.getElementById('btnToggleSummaryStudents').textContent = targetStudentId
        ? `Toute la classe (${ordered.length})`
        : 'Tout désélectionner';
      updateSummaryPrintSummary();
      dialog.showModal();
    }

    function buildSummaryPrintPayload() {
      const studentIds = [...document.querySelectorAll('#summaryPrintStudents input:checked')].map(input => input.value);
      const students = appState.students.filter(student => studentIds.includes(student.id));
      if (!students.length) {
        showToast('Sélectionnez au moins un élève à imprimer.');
        return null;
      }
      const options = {};
      document.querySelectorAll('#summaryPrintOptions input[type="checkbox"]').forEach(input => {
        options[input.value] = input.checked;
      });
      if (!Object.values(options).some(Boolean)) {
        showToast('Cochez au moins une section à imprimer.');
        return null;
      }
      options.month = document.getElementById('summaryPrintMonth')?.value || '';
      const html = students.map(student =>
        `<section class="sis-print-page">${printStudentIndividualSheet(student, options, false)}</section>`
      ).join('');
      const perStudent = estimateSummaryPagesPerStudent(options);
      return {
        students,
        options,
        perStudent,
        estPages: students.length * perStudent,
        html
      };
    }

    function executeSummaryPrint(payload) {
      if (!payload) return;
      let sheet = document.getElementById('studentIndividualPrintSheet');
      if (!sheet) {
        sheet = document.createElement('div');
        sheet.id = 'studentIndividualPrintSheet';
        document.body.appendChild(sheet);
      }
      sheet.innerHTML = payload.html;
      document.getElementById('summaryPrintDialog')?.close();
      document.body.classList.add('print-student-sheet');
      const cleanup = () => {
        document.body.classList.remove('print-student-sheet');
        window.removeEventListener('afterprint', cleanup);
        removePrintArtifacts(['studentIndividualPrintSheet']);
      };
      window.addEventListener('afterprint', cleanup);
      triggerPrintAfterPaint();
    }

    function printSummaryBatch(event) {
      event.preventDefault();
      const payload = buildSummaryPrintPayload();
      if (payload) executeSummaryPrint(payload);
    }

    function populateObservablePrintMonths(preserveMonth = '') {
      const monthSelect = document.getElementById('observablePrintMonth');
      const allSubjectsCb = document.getElementById('observablePrintAllSubjects');
      if (!monthSelect) return;
      const allSubjects = Boolean(allSubjectsCb && allSubjectsCb.checked);
      const months = getObservablePrintMonthCounts(allSubjects);
      monthSelect.innerHTML = '';
      const allOpt = document.createElement('option');
      allOpt.value = '';
      allOpt.textContent = `Toutes les dates (Étape ${appState.activeTerm})`;
      monthSelect.appendChild(allOpt);
      months.forEach(({ monthKey, label, count }) => {
        const opt = document.createElement('option');
        opt.value = monthKey;
        opt.textContent = `${label} (${count} grille${count > 1 ? 's' : ''})`;
        monthSelect.appendChild(opt);
      });
      if (preserveMonth && months.some(m => m.monthKey === preserveMonth)) {
        monthSelect.value = preserveMonth;
      } else {
        monthSelect.value = '';
      }
    }

    function renderObservablePrintAssignmentOptions() {
      const select = document.getElementById('observablePrintAssignment');
      const monthSelect = document.getElementById('observablePrintMonth');
      const allSubjectsWrap = document.getElementById('observablePrintAllSubjectsWrap');
      const allSubjectsCb = document.getElementById('observablePrintAllSubjects');
      const monthHint = document.getElementById('observablePrintMonthHint');
      if (!select) return;
      const monthKey = monthSelect ? monthSelect.value : '';
      if (allSubjectsWrap) allSubjectsWrap.classList.toggle('hidden', !monthKey);
      if (!monthKey && allSubjectsCb) allSubjectsCb.checked = false;
      const allSubjects = Boolean(monthKey && allSubjectsCb && allSubjectsCb.checked);
      const entries = getObservableEntriesForPrint({ monthKey, allSubjects });
      if (monthHint) {
        monthHint.textContent = monthKey
          ? `${formatPrintMonthLabel(monthKey)} · ${entries.length} évaluation${entries.length > 1 ? 's' : ''} observable${entries.length > 1 ? 's' : ''} trouvée${entries.length > 1 ? 's' : ''}${allSubjects ? ' (toutes les matières)' : ''}.`
          : 'Sélectionnez un mois pour imprimer uniquement les évaluations observables de ce mois.';
      }
      select.innerHTML = '';
      if (monthKey && entries.length > 0) {
        const allMonthOpt = document.createElement('option');
        allMonthOpt.value = '__all_month__';
        allMonthOpt.textContent = `Toutes les évaluations observables de ${formatPrintMonthLabel(monthKey)} (${entries.length})`;
        select.appendChild(allMonthOpt);
      }
      const ordered = monthKey
        ? entries
        : entries.slice().sort((a, b) => String(b.assignment.date || '').localeCompare(String(a.assignment.date || '')));
      ordered.forEach(entry => {
        const option = document.createElement('option');
        option.value = `${entry.termId}::${entry.subject.id}::${entry.assignment.id}`;
        const date = entry.assignment.date
          ? new Date(`${entry.assignment.date}T12:00:00`).toLocaleDateString('fr-CA', { day: 'numeric', month: 'short', year: 'numeric' })
          : '';
        const prefix = allSubjects ? `${entry.subject.shortName} · ` : '';
        option.textContent = `${prefix}${[entry.assignment.title || 'Évaluation sans titre', date].filter(Boolean).join(' · ')}`;
        select.appendChild(option);
      });
      if (monthKey && entries.length > 0) {
        select.value = '__all_month__';
      } else if (!monthKey) {
        const activeTerm = getActiveTermData();
        const activeSub = getCurrentSubjectConfig();
        const activeSession = activeTerm && activeSub && activeTerm.subjectData[activeSub.id]?.currentObsSession;
        const currentEntry = entries.find(entry => entry.assignment.isCurrentDraft);
        const editEntry = activeSession && activeSession.editingAssignmentId
          ? entries.find(entry => entry.assignment.id === activeSession.editingAssignmentId)
          : null;
        if (activeSession && !activeSession.editingAssignmentId && currentEntry) {
          select.value = `${currentEntry.termId}::${currentEntry.subject.id}::${currentEntry.assignment.id}`;
        } else if (editEntry) {
          select.value = `${editEntry.termId}::${editEntry.subject.id}::${editEntry.assignment.id}`;
        }
      }
      renderObservablePrintStudents();
    }

    function renderObservablePrintStudents() {
      const entries = getSelectedObservablePrintEntries();
      const container = document.getElementById('observablePrintStudents');
      const hint = document.getElementById('observablePrintAssignmentHint');
      if (!container || !hint) return;
      if (!entries.length) {
        hint.textContent = 'Aucune évaluation observable pour cette période.';
        container.innerHTML = '';
        updateObservablePrintSummary();
        return;
      }
      const targetedStudents = appState.students.filter(student =>
        entries.some(entry => isSubjectApplicableForStudent(entry.subject, student) && isAssignmentForStudent(entry.assignment, student))
      );
      if (entries.length === 1) {
        const { subject, assignment } = entries[0];
        let targetLabel = assignment.isCurrentDraft
          ? (assignment.targetLevels && assignment.targetLevels.length ? formatAssignmentTargetBadge(assignment) : 'Tous les niveaux')
          : (formatAssignmentTargetBadge(assignment) || 'Tous les niveaux');
        if (targetLabel === 'Tous') targetLabel = 'Tous les niveaux';
        hint.textContent = `${subject.shortName} · ${targetLabel} · ${targetedStudents.length} élève${targetedStudents.length > 1 ? 's' : ''} concerné${targetedStudents.length > 1 ? 's' : ''}`;
      } else {
        hint.textContent = `${entries.length} évaluations observables · ${targetedStudents.length} élève${targetedStudents.length > 1 ? 's' : ''} concerné${targetedStudents.length > 1 ? 's' : ''}`;
      }
      const prevChecked = new Set([...container.querySelectorAll('input:checked')].map(input => input.value));
      const hadExisting = container.children.length > 0;
      const showLvlTags = typeof getPresentStudentLevels === 'function' && getPresentStudentLevels().length > 1;
      container.innerHTML = '';
      targetedStudents.forEach(student => {
        const isChecked = hadExisting ? prevChecked.has(student.id) : true;
        const label = document.createElement('label');
        label.className = 'print-student-choice';
        const lvlBadge = showLvlTags && student.gradeLevel ? `<em class="print-stu-lvl">${escapeHtml(formatShortLevelTag(student.gradeLevel))}</em>` : '';
        label.innerHTML = `<input type="checkbox" value="${escapeHtml(student.id)}"${isChecked ? ' checked' : ''}><span>${escapeHtml(student.name)}${lvlBadge}</span>`;
        label.querySelector('input').addEventListener('change', updateObservablePrintSummary);
        container.appendChild(label);
      });
      renderPrintLevelShortcuts('observablePrintLevelShortcuts', 'observablePrintStudents', targetedStudents, 'btnToggleObservableStudents', updateObservablePrintSummary);
      const currentBtn = document.getElementById('btnObservableCurrentStudent');
      if (currentBtn) {
        const hasCurrent = targetedStudents.some(student => student.id === appState.selectedStudentId);
        currentBtn.disabled = !hasCurrent;
        currentBtn.title = hasCurrent ? 'Ne garder que l’élève sélectionné' : 'Aucun élève sélectionné';
      }
      const toggle = document.getElementById('btnToggleObservableStudents');
      if (toggle) {
        const inputs = [...container.querySelectorAll('input')];
        toggle.textContent = inputs.some(input => !input.checked) ? 'Tout sélectionner' : 'Tout désélectionner';
      }
      updateObservablePrintSummary();
    }

    function openObservablePrintDialog() {
      const dialog = document.getElementById('observablePrintDialog');
      const select = document.getElementById('observablePrintAssignment');
      const subjectSelect = document.getElementById('observablePrintSubject');
      if (!dialog || !select || !hasAnyObservableAssignmentsInGroup()) {
        showToast('Aucune évaluation avec grille n’est enregistrée dans ce groupe.');
        return;
      }
      if (subjectSelect) {
        const visibleSubs = typeof getVisibleSubjectsForContext === 'function'
          ? getVisibleSubjectsForContext(SUBJECTS_CONFIG)
          : SUBJECTS_CONFIG;
        const subsWithObs = visibleSubs.filter(sub =>
          ['1', '2', '3'].some(t => {
            const sd = appState.terms?.[t]?.subjectData?.[sub.id];
            return Boolean(sd && Array.isArray(sd.assignments) && sd.assignments.some(a => a.isObservation));
          }) || (appState.activeView === 'viewQuickObs' && sub.id === appState.activeSubjectId && getActiveObservableAssignments().length > 0)
        );
        const listSubs = subsWithObs.length ? subsWithObs : visibleSubs;
        subjectSelect.innerHTML = '';
        listSubs.forEach(sub => {
          const display = getSubjectContextDisplay(sub);
          const opt = document.createElement('option');
          opt.value = sub.id;
          opt.textContent = display.partLabel
            ? `${display.groupLabel || display.shortName} — ${display.partLabel}`
            : (display.fullName || display.shortName);
          subjectSelect.appendChild(opt);
        });
        subjectSelect.value = listSubs.some(s => s.id === appState.activeSubjectId)
          ? appState.activeSubjectId
          : listSubs[0].id;
      }
      const allSubjectsCb = document.getElementById('observablePrintAllSubjects');
      if (allSubjectsCb) allSubjectsCb.checked = false;
      const studentsContainer = document.getElementById('observablePrintStudents');
      if (studentsContainer) studentsContainer.innerHTML = '';
      populateObservablePrintMonths('');
      if (!getObservableEntriesForPrint({ monthKey: '', allSubjects: false }).length) {
        const monthSelect = document.getElementById('observablePrintMonth');
        if (monthSelect && monthSelect.options.length > 1) {
          monthSelect.selectedIndex = monthSelect.options.length - 1;
        }
      }
      renderObservablePrintAssignmentOptions();
      dialog.showModal();
    }

    function getObservablePrintNotes(meta, blank) {
      if (blank || !meta) return { feedback: '', observations: '' };
      const groups = groupObservationTags(Array.isArray(meta.tags) ? meta.tags : []);
      const observations = [
        groups.strengths.length ? `Forces : ${groups.strengths.join(', ')}` : '',
        groups.challenges.length ? `Défis : ${groups.challenges.join(', ')}` : '',
        groups.previous.length ? `Observations précédentes : ${groups.previous.join(', ')}` : ''
      ].filter(Boolean).join(' · ');
      return {
        feedback: [meta.comment, meta.strengths && `Forces : ${meta.strengths}`, meta.challenges && `Défis : ${meta.challenges}`]
          .filter(Boolean).join(' · '),
        observations
      };
    }

    function renderObservablePrintPage(subject, assignment, student, blank, termId = appState.activeTerm) {
      const effectiveTermId = String(termId || appState.activeTerm);
      if (subject && subject.isIlss && typeof renderIlssObservablePrintPage === 'function') {
        return renderIlssObservablePrintPage(subject, assignment, student, blank, effectiveTermId);
      }
      const termData = (appState.terms && appState.terms[effectiveTermId]) || getActiveTermData();
      const rec = termData.subjectData[subject.id].studentRecords[student.id] || { scores: {}, scoreMeta: {} };
      const session = termData.subjectData[subject.id].currentObsSession;
      const meta = assignment.isCurrentDraft
        ? (session && session.studentDrafts[student.id]) || {}
        : assignment.isActiveEdit
          ? (session && session.studentDrafts[student.id]) || (rec.scoreMeta && rec.scoreMeta[assignment.id]) || {}
          : (rec.scoreMeta && rec.scoreMeta[assignment.id] ? rec.scoreMeta[assignment.id] : {});
      const gradeLevel = meta.gradeLevel && GRADE_LEVEL_LABELS[meta.gradeLevel]
        ? meta.gradeLevel
        : getEffectiveGradeLevel(student, subject);
      const displaySubject = getSubjectDisplayConfig(subject, gradeLevel);
      const criteria = getObservationCriteria(subject, gradeLevel, assignment);
      const scoredCriteria = getScoredObservableCriteria(criteria);
      const rawExcludedIds = (meta && Array.isArray(meta.excludedCriteriaIds))
        ? meta.excludedCriteriaIds
        : (Array.isArray(assignment.excludedCriteriaIds) ? assignment.excludedCriteriaIds : []);
      const activeScoredCriteria = typeof getActiveScoredObservableCriteria === 'function'
        ? getActiveScoredObservableCriteria(criteria, rawExcludedIds)
        : scoredCriteria;
      const activeScoredIds = new Set(activeScoredCriteria.map(criterion => criterion.id));
      const excludedIdsSet = new Set(
        scoredCriteria.filter(criterion => !activeScoredIds.has(criterion.id)).map(criterion => criterion.id)
      );
      const printableCriteria = excludedIdsSet.size
        ? criteria.filter(criterion => !excludedIdsSet.has(criterion.id))
        : criteria;
      const customRubric = assignment.obsMode === 'custom'
        ? normalizeCustomRubric(assignment.customRubric || meta.customRubric)
        : null;
      const isPrescoSubject = Boolean(subject && subject.prescoOnly);
      const obsOptions = {
        obsMode: assignment.obsMode === 'weighted' || assignment.obsMode === 'custom' ? assignment.obsMode : 'portrait',
        criteriaWeights: assignment.criteriaWeights || (meta && meta.criteriaWeights) || null,
        excludedCriteriaIds: [...excludedIdsSet],
        customRubric,
        subjectId: subject.id,
        isPresco: isPrescoSubject,
        cycle: getStudentCycle(gradeLevel) || 2
      };
      const weights = (() => {
        if (obsOptions.obsMode === 'custom' && customRubric) {
          const base = Object.fromEntries(customRubric.criteria.map(criterion => [criterion.id, criterion.weight]));
          return excludedIdsSet.size && typeof scaleCriteriaWeightsTo100 === 'function'
            ? scaleCriteriaWeightsTo100(activeScoredCriteria, base)
            : base;
        }
        if (obsOptions.obsMode === 'weighted') {
          const rawW = getEffectiveCriteriaWeights(subject.id, obsOptions.cycle, scoredCriteria, obsOptions.criteriaWeights);
          if (!excludedIdsSet.size) return rawW;
          const activeSum = activeScoredCriteria.reduce((sum, crit) => sum + Number(rawW[crit.id] || 0), 0);
          const allActivePos = activeScoredCriteria.every(crit => Number(rawW[crit.id] || 0) > 0);
          if (Math.abs(activeSum - 100) < 0.05 && allActivePos) return rawW;
          return typeof scaleCriteriaWeightsTo100 === 'function'
            ? scaleCriteriaWeightsTo100(activeScoredCriteria, rawW)
            : rawW;
        }
        return {};
      })();
      const checked = blank ? [] : (Array.isArray(meta.checked) ? meta.checked : []);
      const result = blank
        ? null
        : computeObservableResult(checked, meta.overrideCode || null, criteria, meta.notEvaluated === true, obsOptions);
      const notes = getObservablePrintNotes(meta, blank);
      const group = appState.groups.find(item => item.id === appState.activeGroupId);
      const prescoResultConstat = isPrescoSubject && result && result.hasData && typeof getPreschoolConstatFromCodeOrPct === 'function'
        ? (result.prescoConstat || getPreschoolConstatFromCodeOrPct(result.code || result.pct))
        : null;
      const resultText = blank
        ? 'Grille vierge'
        : result && result.isNotEvaluated
          ? (isPrescoSubject ? 'Non observé' : 'N/A')
          : result && result.hasData
            ? (prescoResultConstat
              ? `${prescoResultConstat.label}${result.isComplete ? '' : ' (provisoire)'}`
              : `${result.code} · ${result.pct} %${result.isComplete ? '' : ' (provisoire)'}`)
            : (isPrescoSubject ? 'À observer' : 'À compléter');
      const printLevels = customRubric
        ? customRubric.levels
        : isPrescoSubject && typeof PRESCHOOL_CONSTAT_SCALE !== 'undefined'
          ? PRESCHOOL_CONSTAT_SCALE.map(c => ({ key: c.key, name: c.label }))
          : [
              { key: 'A', name: 'Niveau A' }, { key: 'B', name: 'Niveau B' }, { key: 'C', name: 'Niveau C' },
              { key: 'D', name: 'Niveau D' }, { key: 'E', name: 'Niveau E' }
            ];
      const rows = printableCriteria.map(criterion => {
        const title = criterion.title.replace(/^\d+\.\s*/, '');
        const weight = weights[criterion.id] ? ` · Pond. ${weights[criterion.id]} %` : '';
        const cells = printLevels.map(({ key: family }) => {
          const statements = (criterion.cells[family] || []).map((text, index) => {
            const key = `${criterion.id}_${family}_${index}`;
            const legacyBKey = isPrescoSubject && family === 'A' ? `${criterion.id}_B_${index}` : '';
            const selected = !blank && (checked.includes(key) || (legacyBKey && checked.includes(legacyBKey)));
            return `<div class="observable-print-statement${selected ? ' is-selected' : ''}"><span class="observable-print-check"></span><span>${escapeHtml(text)}</span></div>`;
          }).join('');
          return `<td>${statements}</td>`;
        }).join('');
        return `<tr><th scope="row">${escapeHtml(title)}${weight ? `<span class="observable-print-weight">${escapeHtml(weight)}</span>` : ''}</th>${cells}</tr>`;
      }).join('');
      const date = assignment.date
        ? new Date(`${assignment.date}T12:00:00`).toLocaleDateString('fr-CA', { day: 'numeric', month: 'long', year: 'numeric' })
        : new Date().toLocaleDateString('fr-CA');
      return `
        <article class="observable-print-page">
          <header class="observable-print-head">
            <div>
              <h1>${escapeHtml(student.name)}</h1>
              <p><strong>${escapeHtml(assignment.title || 'Évaluation observable')}</strong> · ${escapeHtml(displaySubject.fullName || displaySubject.shortName)}${displaySubject.officialWeightLabel ? ` — ${escapeHtml(displaySubject.officialWeightLabel)}` : ''}${displaySubject.bulletinName ? ` · Bulletin : ${escapeHtml(displaySubject.bulletinName)}` : ''}</p>
              <p>${escapeHtml(group && !group.placeholder ? group.name : '')} · ${escapeHtml(GRADE_LEVEL_LABELS[gradeLevel] || '')} · Étape ${escapeHtml(effectiveTermId)} · ${escapeHtml(date)}</p>
            </div>
            <div class="observable-print-result"><strong>${escapeHtml(resultText)}</strong></div>
          </header>
          <table class="observable-print-table">
            <thead><tr><th>${isPrescoSubject ? 'Composante observée' : 'Critère observé'}</th>${printLevels.map(level => `<th>${escapeHtml(level.name)}${customRubric ? ` · ${formatScoreNumber(level.percent)} %` : ''}</th>`).join('')}</tr></thead>
            <tbody>${rows}</tbody>
          </table>
          <div class="observable-print-notes">
            <div class="observable-print-note"><strong>Observations</strong>${escapeHtml(notes.observations || ' ')}</div>
            <div class="observable-print-note"><strong>Commentaires / rétroaction</strong>${escapeHtml(notes.feedback || ' ')}</div>
          </div>
          <div class="observable-print-foot">${escapeHtml(customRubric ? `${customRubric.title} · Grille personnelle` : obsOptions.obsMode === 'weighted' ? 'Pondérations personnalisées conservées' : 'Grille adaptée au cycle de l’élève · Grille d’appréciation')}</div>
        </article>`;
    }

    function buildObservablePrintPayload() {
      const entries = getSelectedObservablePrintEntries();
      const studentIds = [...document.querySelectorAll('#observablePrintStudents input:checked')].map(input => input.value);
      const students = appState.students.filter(student => studentIds.includes(student.id));
      if (!entries.length || !students.length) {
        showToast('Sélectionnez au moins un élève et une évaluation à imprimer.');
        return null;
      }
      const blank = document.querySelector('input[name="observablePrintFormat"]:checked').value === 'blank';
      const pagesHtml = [];
      students.forEach(student => {
        entries.forEach(entry => {
          if (!isSubjectApplicableForStudent(entry.subject, student) || !isAssignmentForStudent(entry.assignment, student)) return;
          pagesHtml.push(renderObservablePrintPage(entry.subject, entry.assignment, student, blank, entry.termId));
        });
      });
      if (!pagesHtml.length) {
        showToast('Aucune grille observable applicable pour cette sélection.');
        return null;
      }
      return {
        pagesCount: pagesHtml.length,
        studentsCount: students.length,
        html: pagesHtml.join('')
      };
    }

    function executeObservablePrint(payload) {
      if (!payload) return;
      let sheet = document.getElementById('observablePrintSheet');
      if (!sheet) {
        sheet = document.createElement('div');
        sheet.id = 'observablePrintSheet';
        document.body.appendChild(sheet);
      }
      sheet.innerHTML = payload.html;
      document.getElementById('observablePrintDialog')?.close();
      document.body.classList.add('print-observable-batch');
      const cleanup = () => {
        document.body.classList.remove('print-observable-batch');
        window.removeEventListener('afterprint', cleanup);
        removePrintArtifacts(['observablePrintSheet']);
      };
      window.addEventListener('afterprint', cleanup);
      triggerPrintAfterPaint();
    }

    function printObservableAssignmentBatch(event) {
      event.preventDefault();
      const payload = buildObservablePrintPayload();
      if (payload) executeObservablePrint(payload);
    }

    function setupPrintCenter() {
      const button = document.getElementById('btnPrintView');
      const menu = document.getElementById('printMenu');
      const dialog = document.getElementById('observablePrintDialog');
      if (!button || !menu || !dialog) return;
      button.addEventListener('click', event => {
        event.stopPropagation();
        const opening = menu.classList.contains('hidden');
        renderPrintMenu();
        menu.classList.toggle('hidden', !opening);
        button.setAttribute('aria-expanded', String(opening));
        if (opening) {
          const first = menu.querySelector('button:not(:disabled)');
          if (first) first.focus();
        }
      });
      menu.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;
        closePrintMenu();
        button.focus();
      });
      document.addEventListener('click', event => {
        if (!menu.contains(event.target) && !button.contains(event.target)) closePrintMenu();
      });
      document.getElementById('observablePrintSubject')?.addEventListener('change', () => {
        populateObservablePrintMonths('');
        renderObservablePrintAssignmentOptions();
      });
      document.getElementById('observablePrintMonth')?.addEventListener('change', renderObservablePrintAssignmentOptions);
      document.getElementById('observablePrintAllSubjects')?.addEventListener('change', () => {
        const currentMonth = document.getElementById('observablePrintMonth')?.value || '';
        populateObservablePrintMonths(currentMonth);
        renderObservablePrintAssignmentOptions();
      });
      document.getElementById('observablePrintAssignment').addEventListener('change', renderObservablePrintStudents);
      document.getElementById('btnObservableCurrentStudent')?.addEventListener('click', () => {
        const inputs = [...document.querySelectorAll('#observablePrintStudents input')];
        const selectedId = appState.selectedStudentId;
        inputs.forEach(input => { input.checked = input.value === selectedId; });
        document.getElementById('btnToggleObservableStudents').textContent = inputs.some(input => !input.checked)
          ? 'Tout sélectionner'
          : 'Tout désélectionner';
        updateObservablePrintSummary();
      });
      document.getElementById('btnToggleObservableStudents').addEventListener('click', () => {
        const inputs = [...document.querySelectorAll('#observablePrintStudents input')];
        const shouldCheck = inputs.some(input => !input.checked);
        inputs.forEach(input => { input.checked = shouldCheck; });
        document.getElementById('btnToggleObservableStudents').textContent = shouldCheck
          ? 'Tout désélectionner'
          : 'Tout sélectionner';
        updateObservablePrintSummary();
      });
      ['btnCloseObservablePrint', 'btnCancelObservablePrint'].forEach(id => {
        document.getElementById(id).addEventListener('click', () => dialog.close());
      });
      document.getElementById('observablePrintForm').addEventListener('submit', printObservableAssignmentBatch);
      document.getElementById('btnPreviewObservablePrint')?.addEventListener('click', () => {
        const payload = buildObservablePrintPayload();
        if (!payload) return;
        openPrintPreviewDialog({
          title: 'Aperçu — Grilles observables',
          metaText: `${payload.pagesCount} page${payload.pagesCount > 1 ? 's' : ''} (1 page par grille · Paysage)`,
          orientation: 'landscape',
          html: payload.html,
          onConfirmPrint: () => executeObservablePrint(payload)
        });
      });

      const gradebookDialog = document.getElementById('gradebookPrintDialog');
      if (gradebookDialog) {
        ['btnCloseGradebookPrint', 'btnCancelGradebookPrint'].forEach(id => {
          document.getElementById(id)?.addEventListener('click', () => gradebookDialog.close());
        });
        document.getElementById('gradebookPrintSubject')?.addEventListener('change', () => {
          populateGradebookPrintMonths(getSelectedGradebookPrintSubject());
          renderGradebookPrintStudents();
        });
        document.getElementById('gradebookPrintMonth')?.addEventListener('change', renderGradebookPrintStudents);
        document.getElementById('btnGradebookCurrentStudent')?.addEventListener('click', () => {
          const inputs = [...document.querySelectorAll('#gradebookPrintStudents input')];
          const selectedId = appState.selectedStudentId;
          inputs.forEach(input => { input.checked = input.value === selectedId; });
          document.getElementById('btnToggleGradebookStudents').textContent = inputs.some(input => !input.checked)
            ? 'Tout sélectionner'
            : 'Tout désélectionner';
          updateGradebookPrintSummary();
        });
        document.getElementById('btnToggleGradebookStudents')?.addEventListener('click', () => {
          const inputs = [...document.querySelectorAll('#gradebookPrintStudents input')];
          const shouldCheck = inputs.some(input => !input.checked);
          inputs.forEach(input => { input.checked = shouldCheck; });
          document.getElementById('btnToggleGradebookStudents').textContent = shouldCheck
            ? 'Tout désélectionner'
            : 'Tout sélectionner';
          updateGradebookPrintSummary();
        });
        document.getElementById('gradebookPrintForm')?.addEventListener('submit', printGradebookBatch);
        document.getElementById('btnPreviewGradebookPrint')?.addEventListener('click', () => {
          const payload = buildGradebookPrintPayload();
          if (!payload) return;
          openPrintPreviewDialog({
            title: `Aperçu — ${payload.subject.shortName}`,
            metaText: `${payload.students.length} élève${payload.students.length > 1 ? 's' : ''} · Format paysage`,
            orientation: 'landscape',
            html: payload.html,
            onConfirmPrint: () => executeGradebookPrint(payload)
          });
        });
      }

      const summaryDialog = document.getElementById('summaryPrintDialog');
      ['btnCloseSummaryPrint', 'btnCancelSummaryPrint'].forEach(id => {
        document.getElementById(id).addEventListener('click', () => summaryDialog.close());
      });
      document.getElementById('summaryPrintMonth')?.addEventListener('change', () => {
        const rawPeriod = document.getElementById('summaryPrintMonth').value;
        const hint = document.getElementById('summaryPrintMonthHint');
        const termMatch = /^term:([123])$/.exec(rawPeriod);
        if (hint) {
          hint.textContent = termMatch
            ? `Seuls les résultats et travaux de l’étape ${termMatch[1]} seront inclus.`
            : rawPeriod
              ? `Seules les évaluations, observations et moyennes de ${formatPrintMonthLabel(rawPeriod)} seront incluses.`
              : 'Choisissez l’année complète, une seule étape ou un mois précis.';
        }
        updateSummaryPrintSummary();
      });
      document.getElementById('btnToggleSummaryStudents').addEventListener('click', () => {
        const inputs = [...document.querySelectorAll('#summaryPrintStudents input')];
        const shouldCheck = inputs.some(input => !input.checked);
        inputs.forEach(input => { input.checked = shouldCheck; });
        document.getElementById('btnToggleSummaryStudents').textContent = shouldCheck
          ? 'Tout désélectionner'
          : `Toute la classe (${inputs.length})`;
        updateSummaryPrintSummary();
      });
      document.getElementById('btnSummaryCurrentStudent').addEventListener('click', () => {
        const inputs = [...document.querySelectorAll('#summaryPrintStudents input')];
        const selectedId = appState.selectedStudentId;
        inputs.forEach(input => { input.checked = input.value === selectedId; });
        document.getElementById('btnToggleSummaryStudents').textContent = inputs.some(input => !input.checked)
          ? `Toute la classe (${inputs.length})`
          : 'Tout désélectionner';
        updateSummaryPrintSummary();
      });
      document.getElementById('summaryPrintOptions').addEventListener('change', () => {
        document.getElementById('btnSummaryPresetParents')?.classList.remove('is-active');
        document.getElementById('btnSummaryPresetFull')?.classList.remove('is-active');
        updateSummaryPrintSummary();
      });
      document.getElementById('summaryPrintForm').addEventListener('submit', printSummaryBatch);
      document.getElementById('btnPreviewSummaryPrint')?.addEventListener('click', () => {
        const payload = buildSummaryPrintPayload();
        if (!payload) return;
        openPrintPreviewDialog({
          title: 'Aperçu — Synthèses individuelles',
          metaText: `${payload.students.length} élève${payload.students.length > 1 ? 's' : ''} · ~${payload.perStudent} page${payload.perStudent > 1 ? 's' : ''} par élève (~${payload.estPages} page${payload.estPages > 1 ? 's' : ''} au total · Portrait)`,
          orientation: 'portrait',
          html: payload.html,
          onConfirmPrint: () => executeSummaryPrint(payload)
        });
      });

      const previewDialog = document.getElementById('printPreviewDialog');
      if (previewDialog) {
        const closePreview = () => {
          previewDialog.close();
          const body = document.getElementById('printPreviewBody');
          if (body) body.innerHTML = '';
        };
        document.getElementById('btnClosePrintPreview')?.addEventListener('click', closePreview);
        document.getElementById('btnBackFromPrintPreview')?.addEventListener('click', closePreview);
        document.getElementById('btnConfirmPrintPreview')?.addEventListener('click', () => {
          const fn = activePrintPreviewConfirm;
          closePreview();
          if (typeof fn === 'function') fn();
        });
        previewDialog.addEventListener('keydown', event => {
          if (event.key === 'Escape') {
            event.preventDefault();
            closePreview();
          }
        });
      }
      const baremeDialog = document.getElementById('baremePrintDialog');
      ['btnCloseBaremePrint', 'btnCancelBaremePrint'].forEach(id => {
        document.getElementById(id).addEventListener('click', () => baremeDialog.close());
      });
      document.getElementById('baremePrintSubject').addEventListener('change', () => {
        renderBaremePrintStudents();
        revealBaremePrintFormat();
      });
      document.getElementById('btnBaremeCurrentStudent')?.addEventListener('click', () => {
        const inputs = [...document.querySelectorAll('#baremePrintStudents input')];
        const selectedId = appState.selectedStudentId;
        inputs.forEach(input => { input.checked = input.value === selectedId; });
        document.getElementById('btnToggleBaremeStudents').textContent = inputs.some(input => !input.checked)
          ? `Toute la classe (${inputs.length})`
          : 'Tout désélectionner';
        updateBaremePrintSummary();
      });
      document.getElementById('btnToggleBaremeStudents').addEventListener('click', () => {
        const inputs = [...document.querySelectorAll('#baremePrintStudents input')];
        const shouldCheck = inputs.some(input => !input.checked);
        inputs.forEach(input => { input.checked = shouldCheck; });
        document.getElementById('btnToggleBaremeStudents').textContent = shouldCheck
          ? 'Tout désélectionner'
          : `Toute la classe (${inputs.length})`;
        updateBaremePrintSummary();
      });
      document.getElementById('baremePrintForm').addEventListener('submit', printBaremeBatch);
    }
