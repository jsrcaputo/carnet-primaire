    const OBSERVATION_FAMILY_PERCENTAGES = { A: 95, B: 80, C: 65, D: 50, E: 40 };
    const WEIGHTED_RUBRIC_FAMILY_PERCENTAGES = { A: 100, B: 80, C: 60, D: 40, E: 20 };

    function computeMajorityFromChecked(checkedKeys, overrideCode, requiredCriteriaCount) {
      const counts = { A: 0, B: 0, C: 0, D: 0, E: 0 };
      let total = 0;
      (checkedKeys || []).forEach(k => {
        const parts = k.split('_');
        const fam = parts[parts.length - 2];
        if (OWN.call(counts, fam)) {
          counts[fam]++;
          total++;
        }
      });

      if (overrideCode && GRADE_MAP[overrideCode]) {
        const g = GRADE_MAP[overrideCode];
        return {
          hasData: true,
          code: g.code,
          pct: g.pct,
          family: g.family,
          counts,
          total,
          requiredCriteriaCount: requiredCriteriaCount === undefined ? total : requiredCriteriaCount,
          isOverride: true,
          isComplete: requiredCriteriaCount === undefined || total >= requiredCriteriaCount,
          hasFinalGrade: true
        };
      }

      if (total === 0) {
        return {
          hasData: false,
          code: null,
          pct: null,
          family: null,
          counts,
          total: 0,
          requiredCriteriaCount: requiredCriteriaCount === undefined ? 0 : requiredCriteriaCount,
          isOverride: false,
          isComplete: false,
          hasFinalGrade: false
        };
      }

      const familyWeights = OBSERVATION_FAMILY_PERCENTAGES;
      let maxCount = -1;
      let topFamilies = [];
      ['A', 'B', 'C', 'D', 'E'].forEach(f => {
        if (counts[f] > maxCount) {
          maxCount = counts[f];
          topFamilies = [f];
        } else if (counts[f] === maxCount && maxCount > 0) {
          topFamilies.push(f);
        }
      });

      let weightedSum = 0;
      ['A', 'B', 'C', 'D', 'E'].forEach(f => {
        weightedSum += counts[f] * familyWeights[f];
      });
      const avgPct = weightedSum / total;

      let chosenFamily = topFamilies[0];
      if (topFamilies.length > 1) {
        let bestDiff = 999;
        topFamilies.forEach(f => {
          const d = Math.abs(familyWeights[f] - avgPct);
          if (d < bestDiff) {
            bestDiff = d;
            chosenFamily = f;
          }
        });
      }

      let chosenCode = FAMILY_DEFAULT_CODE[chosenFamily];
      if (chosenFamily === 'A') {
        if (avgPct < 92.5) chosenCode = 'A-';
        else chosenCode = 'A';
      } else if (chosenFamily === 'B') {
        if (avgPct >= 82.5) chosenCode = 'B+';
        else if (avgPct <= 77.5) chosenCode = 'B-';
        else chosenCode = 'B';
      } else if (chosenFamily === 'C') {
        if (avgPct >= 67.5) chosenCode = 'C+';
        else if (avgPct <= 62.5) chosenCode = 'C-';
        else chosenCode = 'C';
      } else if (chosenFamily === 'D') {
        if (avgPct >= 53) chosenCode = 'D+';
        else if (avgPct <= 47.5) chosenCode = 'D-';
        else chosenCode = 'D';
      } else {
        chosenCode = 'E';
      }

      const g = GRADE_MAP[chosenCode];
      return {
        hasData: true,
        code: g.code,
        pct: g.pct,
        family: g.family,
        counts,
        total,
        requiredCriteriaCount: requiredCriteriaCount === undefined ? total : requiredCriteriaCount,
        isOverride: false,
        isComplete: requiredCriteriaCount === undefined || total >= requiredCriteriaCount,
        hasFinalGrade: requiredCriteriaCount === undefined || total >= requiredCriteriaCount
      };
    }

    function normalizeExcludedCriteriaIds(ids) {
      if (!Array.isArray(ids)) return [];
      const seen = new Set();
      const out = [];
      ids.forEach(raw => {
        const id = String(raw || '').trim();
        if (!id || seen.has(id)) return;
        if (typeof isSafeImportedId === 'function' && !isSafeImportedId(id)) return;
        seen.add(id);
        out.push(id);
      });
      return out;
    }

    function scaleCriteriaWeightsTo100(criteriaList, baseWeightsMap = {}) {
      const list = Array.isArray(criteriaList) ? criteriaList : [];
      if (!list.length) return {};
      const rawWeights = list.map(crit => {
        const w = Number(baseWeightsMap && baseWeightsMap[crit.id] !== undefined ? baseWeightsMap[crit.id] : 0);
        return Number.isFinite(w) && w > 0 ? w : 0;
      });
      const sum = rawWeights.reduce((acc, w) => acc + w, 0);
      const source = sum > 0 ? rawWeights : list.map(() => 1);
      const sourceSum = source.reduce((acc, w) => acc + w, 0);
      const exact = source.map(w => (w / sourceSum) * 100);
      const floors = exact.map(v => Math.floor(v));
      const rem = 100 - floors.reduce((acc, v) => acc + v, 0);
      const order = exact
        .map((v, idx) => ({ idx, frac: v - floors[idx], orig: source[idx] }))
        .sort((a, b) => (b.frac - a.frac) || (b.orig - a.orig) || (a.idx - b.idx));
      for (let i = 0; i < rem; i++) {
        floors[order[i % list.length].idx] += 1;
      }
      const out = {};
      list.forEach((crit, idx) => { out[crit.id] = floors[idx]; });
      return out;
    }

    function computeWeightedFromChecked(checkedKeys, overrideCode, scoredCriteria, weightsMap, levelPercentages = null) {
      const counts = { A: 0, B: 0, C: 0, D: 0, E: 0 };
      const pickedByCriterion = {};
      const familyWeights = levelPercentages || WEIGHTED_RUBRIC_FAMILY_PERCENTAGES;
      (checkedKeys || []).forEach(k => {
        const parts = k.split('_');
        const fam = parts[parts.length - 2];
        const critId = parts.slice(0, -2).join('_');
        if (OWN.call(counts, fam)) {
          pickedByCriterion[critId] = fam;
        }
      });

      const activeWeightedCriteria = (scoredCriteria || []).filter(crit => {
        const w = Number(weightsMap && weightsMap[crit.id] !== undefined ? weightsMap[crit.id] : 0);
        return Number.isFinite(w) && w > 0;
      });
      const requiredCriteriaCount = activeWeightedCriteria.length;
      const earnedPointsMap = {};
      let weightedPctSum = 0;
      let evaluatedWeightSum = 0;
      let earnedPointsTotal = 0;
      let totalWeightSum = 0;
      let total = 0;

      activeWeightedCriteria.forEach(crit => {
        const w = Number(weightsMap && weightsMap[crit.id] !== undefined ? weightsMap[crit.id] : 0);
        const safeW = Number.isFinite(w) && w > 0 ? w : 0;
        totalWeightSum += safeW;
        const fam = pickedByCriterion[crit.id];
        if (fam && familyWeights[fam] !== undefined) {
          const points = Math.round(safeW * familyWeights[fam] / 100);
          weightedPctSum += points;
          evaluatedWeightSum += safeW;
          earnedPointsMap[crit.id] = points;
          earnedPointsTotal += points;
          counts[fam]++;
          total++;
        }
      });
      earnedPointsTotal = Math.round(earnedPointsTotal);
      totalWeightSum = Math.round(totalWeightSum);

      if (overrideCode && GRADE_MAP[overrideCode]) {
        const g = GRADE_MAP[overrideCode];
        return {
          hasData: true,
          code: g.code,
          pct: g.pct,
          family: g.family,
          counts,
          total,
          requiredCriteriaCount,
          isOverride: true,
          isComplete: requiredCriteriaCount === 0 || total >= requiredCriteriaCount,
          hasFinalGrade: true,
          isWeighted: true,
          earnedPointsMap,
          earnedPointsTotal,
          totalWeightSum,
          evaluatedWeightSum,
          rawWeightedPct: evaluatedWeightSum > 0 ? Math.round(weightedPctSum / evaluatedWeightSum * 100) : null
        };
      }

      if (total === 0 || evaluatedWeightSum <= 0) {
        return {
          hasData: false,
          code: null,
          pct: null,
          family: null,
          counts,
          total: 0,
          requiredCriteriaCount,
          isOverride: false,
          isComplete: false,
          hasFinalGrade: false,
          isWeighted: true,
          earnedPointsMap,
          earnedPointsTotal: 0,
          totalWeightSum,
          evaluatedWeightSum,
          rawWeightedPct: null
        };
      }

      const avgPct = weightedPctSum / evaluatedWeightSum * 100;
      const closestCode = pctToClosestGradeCode(avgPct);
      const g = GRADE_MAP[closestCode] || GRADE_SCALE[0];

      return {
        hasData: true,
        code: g.code,
        pct: g.pct,
        family: g.family,
        counts,
        total,
        requiredCriteriaCount,
        isOverride: false,
        isComplete: requiredCriteriaCount > 0 && total >= requiredCriteriaCount,
        hasFinalGrade: requiredCriteriaCount > 0 && total >= requiredCriteriaCount,
        isWeighted: true,
        earnedPointsMap,
        earnedPointsTotal,
        totalWeightSum,
        evaluatedWeightSum,
        rawWeightedPct: Math.round(avgPct)
      };
    }

    function getScoredObservableCriteria(criteria) {
      return (criteria || []).filter(criterion => !criterion.formativeOnly);
    }

    function getActiveScoredObservableCriteria(criteria, excludedCriteriaIds = null) {
      const scored = getScoredObservableCriteria(criteria);
      const excluded = new Set(normalizeExcludedCriteriaIds(excludedCriteriaIds));
      if (!excluded.size || scored.length <= 1) return scored;
      const active = scored.filter(criterion => !excluded.has(criterion.id));
      return active.length ? active : scored;
    }

    const LOCAL_FORMATIVE_CRITERIA = new Set([
      'ccq_dialogue', 'sci2_precision', 'sci3_representation',
      'us2_traces', 'ad3_observation', 'ap3_posture', 'ap1_mise'
    ]);

    function computeObservableResult(checkedKeys, overrideCode, criteria, explicitlyNotEvaluated = false, obsOptions = null) {
      const allCriteria = criteria || [];
      const allScoredCriteria = getScoredObservableCriteria(allCriteria);
      const rawExcludedIds = normalizeExcludedCriteriaIds(obsOptions && obsOptions.excludedCriteriaIds);
      const activeScoredCriteria = getActiveScoredObservableCriteria(allCriteria, rawExcludedIds);
      const activeScoredIds = new Set(activeScoredCriteria.map(criterion => criterion.id));
      const effectiveExcludedIds = new Set(
        allScoredCriteria
          .filter(criterion => !activeScoredIds.has(criterion.id))
          .map(criterion => criterion.id)
      );
      const allIds = new Set(allCriteria.map(criterion => criterion.id));
      const selectedIds = new Set();
      const scoredKeys = (checkedKeys || []).filter(key => {
        const parts = key.split('_');
        const family = parts[parts.length - 2];
        const criterionId = parts.slice(0, -2).join('_');
        if (!allIds.has(criterionId) || effectiveExcludedIds.has(criterionId)) return false;
        selectedIds.add(criterionId);
        return activeScoredIds.has(criterionId) && ['A', 'B', 'C', 'D', 'E'].includes(family);
      });

      const customRubric = obsOptions && obsOptions.obsMode === 'custom'
        ? normalizeCustomRubric(obsOptions.customRubric)
        : null;
      const isWeighted = Boolean(
        obsOptions &&
        (obsOptions.obsMode === 'weighted' || obsOptions.obsMode === 'custom') &&
        (obsOptions.obsMode === 'custom' || typeof getEffectiveCriteriaWeights === 'function')
      );

      const isPrescoSubject = Boolean(
        obsOptions && (obsOptions.isPresco || String(obsOptions.subjectId || '').startsWith('presco_'))
      );
      let result;
      if (isPrescoSubject && !customRubric) {
        // Préscolaire : 4 constats MEQ (A/B → 4 Très bien, C → 3 Adéquatement, D → 2 Certaines difficultés, E → 1 Difficultés importantes)
        const prescoScoredKeys = scoredKeys.map(k => {
          const parts = k.split('_');
          if (parts[parts.length - 2] === 'B') {
            parts[parts.length - 2] = 'A';
            return parts.join('_');
          }
          return k;
        });
        result = activeScoredCriteria.length
          ? computeMajorityFromChecked(prescoScoredKeys, overrideCode, activeScoredCriteria.length)
          : computeMajorityFromChecked([], null, 0);
        if (result.hasData && typeof getPreschoolConstatFromCodeOrPct === 'function') {
          const constat = getPreschoolConstatFromCodeOrPct(result.code || result.pct);
          if (constat) {
            result.prescoConstat = constat;
            result.prescoRank = constat.rank;
            result.pct = constat.pct;
            result.code = constat.key;
            result.family = constat.key;
          }
        }
      } else if (isWeighted && activeScoredCriteria.length) {
        let weightsMap;
        if (customRubric) {
          const baseCustomWeights = Object.fromEntries(customRubric.criteria.map(criterion => [criterion.id, criterion.weight]));
          weightsMap = effectiveExcludedIds.size > 0
            ? scaleCriteriaWeightsTo100(activeScoredCriteria, baseCustomWeights)
            : baseCustomWeights;
        } else {
          const rawWeightsMap = getEffectiveCriteriaWeights(
            obsOptions.subjectId || '',
            obsOptions.cycle || 1,
            allScoredCriteria,
            obsOptions.criteriaWeights || null
          );
          if (effectiveExcludedIds.size > 0) {
            const activeSum = activeScoredCriteria.reduce((sum, crit) => sum + Number(rawWeightsMap[crit.id] || 0), 0);
            const hasPositiveOnAllActive = activeScoredCriteria.every(crit => Number(rawWeightsMap[crit.id] || 0) > 0);
            weightsMap = (Math.abs(activeSum - 100) < 0.05 && hasPositiveOnAllActive)
              ? Object.fromEntries(activeScoredCriteria.map(crit => [crit.id, Number(rawWeightsMap[crit.id] || 0)]))
              : scaleCriteriaWeightsTo100(activeScoredCriteria, rawWeightsMap);
          } else {
            weightsMap = rawWeightsMap;
          }
        }
        const levelPercentages = customRubric
          ? Object.fromEntries(customRubric.levels.map(level => [level.key, level.percent]))
          : null;
        result = computeWeightedFromChecked(scoredKeys, overrideCode, activeScoredCriteria, weightsMap, levelPercentages);
      } else {
        result = activeScoredCriteria.length
          ? computeMajorityFromChecked(scoredKeys, overrideCode, activeScoredCriteria.length)
          : computeMajorityFromChecked([], null, 0);
      }
      result.isNotEvaluated = explicitlyNotEvaluated;
      if (explicitlyNotEvaluated) result.isComplete = true;
      result.hasEvidence = explicitlyNotEvaluated || selectedIds.size > 0 || Boolean(activeScoredCriteria.length && GRADE_MAP[overrideCode]);
      return result;
    }

    function computeStudentSubjectSummary(termId, subjectId, studentId) {
      const termData = appState.terms[termId];
      const subData = termData.subjectData[subjectId];
      const subject = ALL_SUBJECTS_CONFIG.find(s => s.id === subjectId);
      const rec = subData.studentRecords[studentId];
      const stObj = (appState.students || []).find(s => s.id === studentId) || null;
      if (!subject || !isSubjectApplicableForStudent(subject, stObj || '')) {
        return {
          assignmentsAvg: null,
          totalWeightUsed: 0,
          weightDetails: [],
          baremeRes: computeMajorityFromChecked([], null, 0),
          autoCombinedPct: null,
          finalPct: null,
          finalLetter: '—'
        };
      }
      const stuLvl = stObj && stObj.gradeLevel ? String(stObj.gradeLevel) : '';

      // 1. Weighted average of /100 assignments & visual traces (filtered by student grade level in multi-level groups)
      let weightedSum = 0;
      let totalWeightUsed = 0;
      const weightDetails = [];
      subData.assignments.forEach(asg => {
        if (stObj && !isAssignmentForStudent(asg, stObj)) {
          return; // Skip evaluations targeted at another grade level!
        }
        const rawVal = rec.scores[asg.id];
        const valUpper = String(rawVal ?? '').trim().toUpperCase();
        const wRaw = getAssignmentWeightForLevel(asg, stuLvl, subject, termData);
        const w = (!isNaN(Number(wRaw)) && Number(wRaw) > 0) ? Number(wRaw) : 0;
        const detail = { title: asg.title, weight: w, status: '' };
        weightDetails.push(detail);
        if (rawVal === undefined || rawVal === null || rawVal === '' ||
            valUpper === '-' || valUpper === 'N/A' || valUpper === 'NR' ||
            valUpper === 'JUST' || valUpper === 'JUS' || valUpper === 'REP') {
          detail.status = ({ '-': 'non évalué', 'N/A': 'non évalué', NR: 'non remis', JUST: 'justifié', JUS: 'justifié', REP: 'en reprise' })[valUpper] || 'sans note';
          return; // Exclu du calcul : non remis, justifié, en reprise ou non évalué
        }
        const numVal = Number(String(rawVal).replace(',', '.'));
        const outOf = getAssignmentOutOf(asg);
        if (Number.isFinite(numVal) && numVal >= 0 && numVal <= outOf && w > 0) {
          weightedSum += (numVal / outOf * 100) * w;
          totalWeightUsed += w;
          detail.status = 'utilisé';
        } else {
          detail.status = w <= 0 ? 'poids nul' : 'note invalide';
        }
      });
      const assignmentsAvg = totalWeightUsed > 0
        ? Math.round(weightedSum / totalWeightUsed)
        : null;

      // 2. Barème École
      const baremeRes = computeMajorityFromChecked(
        rec.baremeChecked,
        rec.baremeOverrideCode,
        BAREME_ECOLE_ROWS.length
      );

      // Le barème soutient le jugement, mais ne modifie pas la moyenne calculée.
      const autoCombinedPct = assignmentsAvg;

      const overridePct = Number(rec.finalJudgmentOverride);
      const finalPct = (rec.finalJudgmentOverride !== '' && Number.isFinite(overridePct) && overridePct >= 0 && overridePct <= 100)
        ? overridePct
        : autoCombinedPct;

      const finalLetter = pctToClosestGradeCode(finalPct);

      return {
        assignmentsAvg,
        totalWeightUsed,
        weightDetails,
        baremeRes,
        autoCombinedPct,
        finalPct,
        finalLetter,
        prescoConstat: (subject && subject.prescoOnly && typeof getPreschoolConstatFromCodeOrPct === 'function')
          ? getPreschoolConstatFromCodeOrPct(finalPct)
          : null
      };
    }

    // Résultats uniques (Sciences, GHEC, EPS) : une évaluation partagée ne compte qu’une fois.
    function computePooledGroupPct(termId, parts, studentId, fallback) {
      let sum = 0, wTot = 0;
      const seen = new Set();
      let hasOverride = false;
      const stObj = (appState.students || []).find(s => s.id === studentId) || null;
      const stuLvl = stObj && stObj.gradeLevel ? String(stObj.gradeLevel) : '';
      parts.forEach(sub => {
        const sd = appState.terms[termId].subjectData[sub.id];
        const rec = sd.studentRecords[studentId];
        if (rec.finalJudgmentOverride !== '' && rec.finalJudgmentOverride !== undefined) hasOverride = true;
        sd.assignments.forEach(asg => {
          if (stObj && !isAssignmentForStudent(asg, stObj)) return;
          const raw = rec.scores[asg.id];
          const valUpper = String(raw ?? '').trim().toUpperCase();
          if (raw === undefined || raw === null || raw === '' ||
              valUpper === '-' || valUpper === 'N/A' || valUpper === 'NR' ||
              valUpper === 'JUST' || valUpper === 'JUS' || valUpper === 'REP') return;
          const v = Number(String(raw).replace(',', '.'));
          const w = Number(getAssignmentWeightForLevel(asg, stuLvl, sub, appState.terms[termId]));
          const outOf = getAssignmentOutOf(asg);
          if (!Number.isFinite(v) || v < 0 || v > outOf || !(w > 0)) return;
          if (asg.linkId) {
            if (asg.linkOrigin === false || seen.has(asg.linkId)) return;
            seen.add(asg.linkId);
          }
          sum += (v / outOf * 100) * w;
          wTot += w;
        });
      });
      if (hasOverride) return fallback;
      return wTot > 0 ? Math.round(sum / wTot) : null;
    }

    function pctToClosestGradeCode(pct) {
      if (pct === null || pct === undefined || isNaN(pct)) return '—';
      let best = GRADE_SCALE[0];
      let minDiff = 999;
      GRADE_SCALE.forEach(g => {
        const d = Math.abs(g.pct - pct);
        if (d < minDiff) {
          minDiff = d;
          best = g;
        }
      });
      return best.code;
    }

    function getBadgeColorClasses(familyOrCode) {
      if (!familyOrCode || familyOrCode === '—' || familyOrCode === '-') return 'grade-badge grade-badge-neutral';
      const fam = familyOrCode.charAt(0);
      if (['A', 'B', 'C', 'D', 'E'].includes(fam)) return `grade-badge grade-badge-${fam}`;
      return 'grade-badge grade-badge-neutral';
    }

    function getAssignmentOutOf(asg) {
      const n = Number(asg && asg.outOf);
      return !asg || asg.isObservation || !Number.isFinite(n) || n <= 0 ? 100 : n;
    }

    function getLinkedAssignments(asg, termData) {
      if (!asg || !asg.linkId) return [];
      termData = termData || getActiveTermData();
      const found = [];
      ALL_SUBJECTS_CONFIG.forEach(s => {
        const sd = termData.subjectData[s.id];
        if (!sd) return;
        sd.assignments.forEach(a => {
          if (a.linkId === asg.linkId && a !== asg) found.push({ sub: s, subData: sd, asg: a });
        });
      });
      return found;
    }

    function syncLinkedScore(asg, studentId, value) {
      getLinkedAssignments(asg).forEach(({ subData, asg: other }) => {
        const rec = subData.studentRecords[studentId];
        if (!rec) return;
        if (value === undefined) delete rec.scores[other.id];
        else rec.scores[other.id] = value;
      });
    }

    function getCellFlags(rec, asgId) {
      if (!rec || !rec.scoreMeta || !rec.scoreMeta[asgId] || !Array.isArray(rec.scoreMeta[asgId].flags)) {
        return [];
      }
      return rec.scoreMeta[asgId].flags.filter(code => VALID_CELL_FLAG_CODES.has(code));
    }

    function setCellFlags(rec, asgId, flagsArray) {
      if (!rec) return;
      rec.scoreMeta = rec.scoreMeta || {};
      const clean = [...new Set((flagsArray || []).filter(code => VALID_CELL_FLAG_CODES.has(code)))];
      if (!rec.scoreMeta[asgId]) {
        if (!clean.length) return;
        rec.scoreMeta[asgId] = { flags: clean };
      } else {
        if (clean.length) {
          rec.scoreMeta[asgId].flags = clean;
        } else {
          delete rec.scoreMeta[asgId].flags;
          if (!Object.keys(rec.scoreMeta[asgId]).length) {
            delete rec.scoreMeta[asgId];
          }
        }
      }
    }

    function syncLinkedFlags(asg, studentId, flagsArray) {
      getLinkedAssignments(asg).forEach(({ subData, asg: other }) => {
        const rec = subData.studentRecords[studentId];
        if (!rec) return;
        setCellFlags(rec, other.id, flagsArray);
      });
    }

    function computeWeightedAnnualAverage(t1, t2, t3, mode) {
      const entries = [
        { val: t1, w: OFFICIAL_TERM_WEIGHTS['1'] },
        { val: t2, w: OFFICIAL_TERM_WEIGHTS['2'] },
        { val: t3, w: OFFICIAL_TERM_WEIGHTS['3'] }
      ].filter(item => item.val !== null && item.val !== undefined && Number.isFinite(Number(item.val)));
      if (!entries.length) return null;
      if (mode === 'equal') {
        const sum = entries.reduce((acc, item) => acc + Number(item.val), 0);
        return Math.round(sum / entries.length);
      }
      const wSum = entries.reduce((acc, item) => acc + item.w, 0);
      const weighted = entries.reduce((acc, item) => acc + Number(item.val) * item.w, 0);
      return wSum > 0 ? Math.round(weighted / wSum) : null;
    }

    function getAnnualResultInfo(t1, t2, t3) {
      const values = [t1, t2, t3];
      const available = values.map((value, i) => value !== null && value !== undefined && Number.isFinite(Number(value)) ? i + 1 : null).filter(Boolean);
      const missing = [1, 2, 3].filter(term => !available.includes(term));
      const weight = available.reduce((sum, term) => sum + OFFICIAL_TERM_WEIGHTS[String(term)], 0);
      return { available, missing, weight, provisional: available.length > 0 && missing.length > 0 };
    }

    function computeDisciplineAverageForSummary(rows, valueKey = 'annualAvg') {
      const weightedGroups = ['anglais', 'musique'];
      const other = rows.filter(row => !weightedGroups.includes(row.sub.group));
      const values = other.map(row => row[valueKey]).filter(value => value !== null && Number.isFinite(Number(value)));
      weightedGroups.forEach(group => {
        const parts = rows.filter(row => row.sub.group === group);
        if (parts.length && parts.every(row => row[valueKey] !== null && Number.isFinite(Number(row[valueKey])) && row.sub.officialWeight !== null)) {
          const weight = parts.reduce((sum, row) => sum + Number(row.sub.officialWeight), 0);
          if (weight === 100) {
            values.push(parts.reduce((sum, row) => sum + Number(row[valueKey]) * Number(row.sub.officialWeight), 0) / weight);
          }
        }
      });
      return values.length ? Math.round(values.reduce((sum, value) => sum + Number(value), 0) / values.length) : null;
    }

    function formatScoreNumber(n) {
      return String(Math.round(n * 100) / 100).replace('.', ',');
    }

    function parsePercentageInput(rawValue, max = 100) {
      const value = String(rawValue ?? '').trim();
      if (value === '') return { valid: true, empty: true, value: '' };
      const upper = value.toUpperCase();
      if (upper === '-' || upper === 'N/A' || upper === 'NA') {
        return { valid: true, empty: false, value: '-' };
      }
      if (upper === 'NR') {
        return { valid: true, empty: false, value: 'NR' };
      }
      if (upper === 'JUST' || upper === 'JUS' || upper === 'JUSTIFIÉ' || upper === 'JUSTIFIE' || upper === 'ABS') {
        return { valid: true, empty: false, value: 'JUST' };
      }
      if (upper === 'REP' || upper === 'REPRISE' || upper === 'EN REPRISE') {
        return { valid: true, empty: false, value: 'REP' };
      }

      const normalized = value.replace(',', '.');
      if (!/^\d+(\.\d+)?$/.test(normalized)) return { valid: false };
      const number = Number(normalized);
      if (!Number.isFinite(number) || number < 0 || number > max) return { valid: false };
      return { valid: true, empty: false, value: String(number) };
    }

    function escapeHtml(value) {
      return String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      })[character]);
    }

    function getCurrentSubjectConfig() {
      return SUBJECTS_CONFIG.find(s => s.id === appState.activeSubjectId) || SUBJECTS_CONFIG[0];
    }

    function getStudentCycle(gradeLevel) {
      if (String(gradeLevel) === 'P') return 'P';
      const level = Number(gradeLevel);
      return Number.isInteger(level) && level >= 1 && level <= 6
        ? Math.ceil(level / 2)
        : null;
    }

    // Bulletin modifié (Modification des attentes du PFEQ par matière ou compétence)
    function getSubjectConfigOrGroupById(subjectOrId) {
      if (!subjectOrId) return null;
      if (typeof subjectOrId === 'object') return subjectOrId;
      return ALL_SUBJECTS_CONFIG.find(s => s.id === subjectOrId)
        || ALL_SUBJECTS_CONFIG.find(s => s.group === subjectOrId)
        || null;
    }

    function getEffectiveGradeLevel(student, subjectOrId) {
      if (!student) return '';
      const baseLevel = GRADE_LEVEL_LABELS[String(student.gradeLevel)] ? String(student.gradeLevel) : '';
      const mods = (student.modifiedExpectations && typeof student.modifiedExpectations === 'object')
        ? student.modifiedExpectations
        : null;
      if (!mods || !subjectOrId) return baseLevel;
      const subObj = getSubjectConfigOrGroupById(subjectOrId);
      const rawId = typeof subjectOrId === 'string' ? subjectOrId : (subObj ? subObj.id : '');
      const grpId = subObj && subObj.group ? subObj.group : '';
      if (rawId && GRADE_LEVEL_LABELS[String(mods[rawId])] && String(mods[rawId]) !== baseLevel) {
        return String(mods[rawId]);
      }
      if (grpId && GRADE_LEVEL_LABELS[String(mods[grpId])] && String(mods[grpId]) !== baseLevel) {
        return String(mods[grpId]);
      }
      return baseLevel;
    }

    function isSubjectModifiedForStudent(student, subjectOrId) {
      if (!student || !subjectOrId) return false;
      const baseLevel = GRADE_LEVEL_LABELS[String(student.gradeLevel)] ? String(student.gradeLevel) : '';
      const effLevel = getEffectiveGradeLevel(student, subjectOrId);
      return Boolean(effLevel && effLevel !== baseLevel);
    }

    function getStudentModifiedSummaryList(student) {
      if (!student || !student.modifiedExpectations || typeof student.modifiedExpectations !== 'object') return [];
      const baseLevel = String(student.gradeLevel || '');
      const items = [];
      const seenKeys = new Set();
      Object.entries(student.modifiedExpectations).forEach(([key, lvl]) => {
        const cleanLvl = String(lvl || '');
        if (!GRADE_LEVEL_LABELS[cleanLvl] || cleanLvl === baseLevel) return;
        if (seenKeys.has(key)) return;
        seenKeys.add(key);
        const sub = ALL_SUBJECTS_CONFIG.find(s => s.id === key);
        const grp = !sub ? ALL_SUBJECTS_CONFIG.find(s => s.group === key) : null;
        const label = sub
          ? sub.shortName
          : grp
          ? (grp.groupLabel || grp.bulletinLabel || key)
          : key;
        items.push({ key, label, level: cleanLvl, levelLabel: GRADE_LEVEL_LABELS[cleanLvl] });
      });
      return items;
    }

    function getObservationDraftGradeLevel(draft, student, session, subjectOrId) {
      const savedGradeLevel = String(draft.gradeLevel || '');
      const subTarget = subjectOrId || appState.activeSubjectId;
      const effectiveLevel = getEffectiveGradeLevel(student, subTarget);
      if (session && session.editingAssignmentId && GRADE_LEVEL_LABELS[savedGradeLevel]) {
        const hasRubricPicks = Array.isArray(draft.checked) && draft.checked.length > 0;
        if (!hasRubricPicks && !draft.overrideCode && GRADE_LEVEL_LABELS[effectiveLevel] && effectiveLevel !== savedGradeLevel) {
          return effectiveLevel;
        }
        return savedGradeLevel;
      }
      return GRADE_LEVEL_LABELS[effectiveLevel] ? effectiveLevel : '';
    }

    function getCompetencyTabs() {
      const data = window.ECHELLES_PRIMAIRE || {};
      const makeScale = (id, tab, chip) => {
        const source = data[id];
        const echelons = source ? source.echelons : [];
        return { id, label: (source && source.titre) || id, tab, chip, echelons, max: echelons.length };
      };
      return [
        { id: 'maths', label: 'Mathématiques', scales: [
          makeScale('math_resoudre', 'Résoudre (C1)', 'Math. · Résoudre'),
          makeScale('math_raisonner', 'Raisonner (C2)', 'Math. · Raisonner')
        ] },
        { id: 'francais', label: 'Français', scales: [
          makeScale('fra_lecture', 'Lecture (C1)', 'Français · Lecture (C1)'),
          makeScale('fra_ecriture', 'Écriture (C2)', 'Français · Écriture (C2)'),
          makeScale('fra_oral', 'Oral (C3)', 'Français · Oral (C3)')
        ] },
        { id: 'ccq_global', label: 'Culture et citoyenneté québécoise', scales: [], disabled: true },
        { id: 'sciences_global', label: 'Science et technologie', scales: [makeScale('sciences_global', 'Science et technologie', 'Science et tech.')] },
        { id: 'univers_social', label: 'Univers social — GHEC', scales: [
          makeScale('us_organisation', 'Organisation', 'GHEC · Organisation'),
          makeScale('us_changement', 'Changement', 'GHEC · Changement'),
          makeScale('us_diversite', 'Diversité', 'GHEC · Diversité')
        ] },
        { id: 'education_physique', label: 'Éducation physique et santé', scales: [], disabled: true },
        { id: 'anglais', label: 'Anglais, langue seconde', scales: [], disabled: true },
        { id: 'art_dram', label: 'Art dramatique', scales: [
          makeScale('art_dram_inventer', 'Inventer', 'Art dram. · Inventer'),
          makeScale('art_dram_interpreter', 'Interpréter', 'Art dram. · Interpréter'),
          makeScale('art_dram_apprecier', 'Apprécier', 'Art dram. · Apprécier')
        ] },
        { id: 'art_plast', label: 'Arts plastiques', scales: [], disabled: true },
        { id: 'musique', label: 'Musique', scales: [], disabled: true },
        { id: 'presco', label: 'Préscolaire', scales: [], disabled: true }
      ].filter(tab => {
        const key = { sciences_global: 'sciences', univers_social: 'social' }[tab.id] || tab.id;
        return SUBJECTS_CONFIG.some(s => (s.group || s.id) === key);
      });
    }

    // Découpe chaque échelon en phrases, puis aligne les phrases « équivalentes » d'un échelon à l'autre
    // (même idée qui progresse : mêmes mots-clés, même position) pour former des lignes de progression.
