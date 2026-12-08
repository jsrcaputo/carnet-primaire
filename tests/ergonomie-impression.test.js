const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');

function makeMockElement(tagName = 'div', id = '') {
  const attrs = {};
  const listeners = {};
  const classes = new Set();
  const el = {
    tagName: tagName.toUpperCase(),
    id,
    className: '',
    textContent: '',
    _innerHTML: '',
    value: '',
    title: '',
    disabled: false,
    checked: false,
    type: '',
    dataset: {},
    style: {
      props: {},
      setProperty(k, v) { this.props[k] = v; },
      removeProperty(k) { delete this.props[k]; }
    },
    children: [],
    parentElement: null,
    get innerHTML() { return this._innerHTML; },
    set innerHTML(val) { this._innerHTML = String(val); this.children = []; },
    classList: {
      add: (...tokens) => tokens.forEach(t => classes.add(t)),
      remove: (...tokens) => tokens.forEach(t => classes.delete(t)),
      toggle: (t, force) => {
        const next = force === undefined ? !classes.has(t) : Boolean(force);
        if (next) classes.add(t); else classes.delete(t);
        return next;
      },
      contains: t => classes.has(t)
    },
    setAttribute(k, v) { attrs[k] = String(v); },
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    dispatchEvent(type) { (listeners[type] || []).forEach(fn => fn({ target: el, preventDefault() {}, stopPropagation() {} })); },
    click() { if (!el.disabled) el.dispatchEvent('click'); },
    appendChild(child) {
      if (child && typeof child === 'object') {
        child.parentElement = el;
        el.children.push(child);
      }
      return child;
    },
    append(...nodes) { nodes.forEach(n => el.appendChild(n)); },
    replaceChildren(...nodes) { el.children = []; nodes.forEach(n => el.appendChild(n)); },
    before(node) { el._before = node; },
    remove() { el._removed = true; },
    contains(node) { return node === el || el.children.some(c => c === node || (typeof c.contains === 'function' && c.contains(node))); },
    querySelector(sel) {
      if (sel === 'table') return makeMockElement('table');
      return null;
    },
    querySelectorAll() { return []; },
    _attrs: attrs,
    _listeners: listeners
  };
  return el;
}

test('ILSS observable : boutons Nature de la trace (triangulation) et Palier de la tâche fonctionnent et restent actifs', () => {
  const byId = new Map();
  const getEl = id => {
    if (!byId.has(id)) byId.set(id, makeMockElement('div', id));
    return byId.get(id);
  };
  ['qoSelectedTagsCount', 'qoQuickTags', 'qoActiveStudentTagsStrip', 'qoCommentInput'].forEach(getEl);
  const sidePanelObs = makeMockElement('div');
  const sideKicker = makeMockElement('div');
  const obsSource = makeMockElement('p');
  let resultBoxRef = null;
  sidePanelObs.before = node => {
    resultBoxRef = node;
    byId.set(node.id, node);
  };

  let savedCount = 0;
  let renderCount = 0;
  const ctx = vm.createContext({
    console,
    appState: {
      activeGroupId: 'g1',
      activeTerm: '1',
      groups: [{ id: 'g1', level: 'accueil' }],
      students: [{ id: 's1', name: 'Amine', gradeLevel: '4' }]
    },
    ALL_SUBJECTS_CONFIG: [],
    ILSS_PALIERS: { oral: ['P1', 'P2', 'P3', 'P4', 'P5'] },
    ILSS_COTES: [['A', 'Dépasse'], ['B', 'Satisfait'], ['C', 'Minimal'], ['D', 'En deçà']],
    ILSS_OBSERVATION_PAIRS: { oral: [['Écoute active', 'Besoin de rappel']] },
    ILSS_PROGRAM_URL: 'https://example.test/ilss',
    escapeHtml: v => String(v ?? ''),
    getBadgeColorClasses: c => `grade-badge-${c}`,
    scheduleAppStateSave: () => { savedCount += 1; },
    renderQuickObsView: () => { renderCount += 1; },
    document: {
      createElement: tag => makeMockElement(tag),
      createTextNode: text => ({ textContent: text }),
      getElementById: id => byId.get(id) || null,
      querySelector: sel => {
        if (sel === '#qoSidePanel .qo-side-kicker') return sideKicker;
        if (sel === '#qoSidePanel .qo-observation-source') return obsSource;
        if (sel === '#qoSidePanel .qo-observations') return sidePanelObs;
        return null;
      },
      querySelectorAll: () => []
    }
  });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'accueil.js'), 'utf8'), ctx);

  const subject = { id: 'ilss_oral', isIlss: true, ilssCompetency: 'oral' };
  const session = {
    isIlss: true,
    evidenceType: 'observation',
    studentDrafts: {
      s1: { criteria: { ilss_oral_comprehension: '2' }, ilssPalier: '', ilssCote: '', quickComments: [], comment: '' }
    }
  };

  // 1) Sans élève sélectionné : Nature de la trace doit quand même être cliquable (non désactivée)
  ctx.renderIlssObservationSidePanel(subject, session, null);
  assert.ok(resultBoxRef, 'qoIlssResultBox doit être inséré');
  const natureRowNoStu = resultBoxRef.children[0].children[1];
  const convBtnNoStu = natureRowNoStu.children.find(b => b.textContent === 'Conversation');
  assert.equal(convBtnNoStu.disabled, false, 'Nature de la trace doit rester active même sans élève');
  convBtnNoStu.click();
  assert.equal(session.evidenceType, 'conversation');
  assert.equal(savedCount, 1);
  assert.equal(renderCount, 1);

  // 2) Avec un élève sélectionné : Nature de la trace et Palier de la tâche mettent à jour l'état et aria-pressed
  ctx.renderIlssObservationSidePanel(subject, session, ctx.appState.students[0]);
  const natureRow = resultBoxRef.children[0].children[1];
  const convBtn = natureRow.children.find(b => b.textContent === 'Conversation');
  assert.equal(convBtn.getAttribute('aria-pressed'), 'true');
  assert.match(convBtn.className, /\bis-active\b/);

  const palierRow = resultBoxRef.children[1].children[1];
  const p3Btn = palierRow.children.find(b => b.textContent === 'P3');
  assert.equal(p3Btn.disabled, false);
  p3Btn.click();
  assert.equal(session.studentDrafts.s1.ilssPalier, '3');

  // Re-render vérifie que P3 est surligné et qu'un second clic revient en mode Auto ('')
  ctx.renderIlssObservationSidePanel(subject, session, ctx.appState.students[0]);
  const palierRow2 = resultBoxRef.children[1].children[1];
  const p3Btn2 = palierRow2.children.find(b => b.textContent === 'P3');
  assert.equal(p3Btn2.getAttribute('aria-pressed'), 'true');
  assert.match(p3Btn2.className, /\bis-active\b/);
  p3Btn2.click();
  assert.equal(session.studentDrafts.s1.ilssPalier, '');
});

test('Carnet de notes : colonnes Jugement professionnel (barèmes) et Moy. Travaux inversées', () => {
  const elements = new Map();
  const getEl = id => {
    if (!elements.has(id)) elements.set(id, makeMockElement('div', id));
    return elements.get(id);
  };
  const students = [{ id: 's1', name: 'Léo', gradeLevel: '4' }];
  const maths = { id: 'math_resoudre', group: 'maths', fullName: 'Mathématique' };
  const ctx = vm.createContext({
    console,
    appState: {
      activeGroupId: 'g1',
      activeTerm: '1',
      activeSubjectId: 'math_resoudre',
      groups: [{ id: 'g1', level: '4' }],
      students,
      terms: {
        1: {
          subjectData: {
            math_resoudre: {
              assignments: [],
              studentRecords: { s1: { scores: {}, scoreMeta: {}, finalJudgmentOverride: '', comment: '' } }
            }
          }
        }
      }
    },
    prefs: { coloredColumns: false },
    BAREME_ECOLE_ROWS: [{ id: 'r1' }],
    GRADE_LEVEL_LABELS: { '4': '4e année' },
    CYCLE_LABELS: { 2: '2e cycle' },
    SUBJECTS_CONFIG: [maths],
    subjectIcons: {},
    gbFilter: '',
    gbSort: { key: '' },
    weightMode: false,
    weightScope: '',
    weightLevel: '',
    unlockedWeights: new Set(),
    pendingWeightFocusSelector: null,
    escapeHtml: v => String(v ?? ''),
    getCurrentSubjectConfig: () => maths,
    getActiveTermData: () => ctx.appState.terms[1],
    getSubjectContextDisplay: sub => sub,
    getPresentStudentLevels: () => ['4'],
    ensureValidGbLevelFilter: () => 'ALL',
    isAccueilGroup: () => false,
    getGradebookStudents: () => students,
    getStudentCycle: () => 2,
    getEffectiveGradeLevel: st => st.gradeLevel,
    isSubjectModifiedForStudent: () => false,
    isWeightSumValid100: () => true,
    updateWeightIndicatorsUI() {},
    hasActiveGroup: () => true,
    openGradebookSortBar() {},
    computeStudentSubjectSummary: () => ({
      assignmentsAvg: 84,
      finalPct: 84,
      finalLetter: 'B+',
      autoCombinedPct: 84,
      baremeRes: { hasFinalGrade: true, hasData: true, code: 'B', pct: 80, total: 1 }
    }),
    renderAssignmentAverage: s => `${s.assignmentsAvg} %`,
    getBadgeColorClasses: () => 'grade-badge-B',
    updateGradebookRowSummaryOnly() {},
    updateGradebookTopScroll() {},
    setIlssGradebookChrome() {},
    document: {
      createElement: tag => makeMockElement(tag),
      getElementById: id => getEl(id)
    }
  });

  vm.runInContext(fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'ui-carnet-evaluations.js'), 'utf8'), ctx);
  ctx.renderGradebookView();

  const headerClasses = elements.get('gradebookHeaderRow').children.map(th => th.className);
  const baremeHeadIdx = headerClasses.findIndex(c => c.includes('gb-col-bareme'));
  const avgHeadIdx = headerClasses.findIndex(c => c.includes('gb-col-avg'));
  const finalHeadIdx = headerClasses.findIndex(c => c.includes('gb-col-final'));
  assert.ok(baremeHeadIdx > 0 && avgHeadIdx > 0 && finalHeadIdx > 0);
  assert.equal(baremeHeadIdx + 1, avgHeadIdx, 'Jugement professionnel (barèmes) doit précéder Moy. Travaux');
  assert.equal(avgHeadIdx + 1, finalHeadIdx, 'Moy. Travaux doit précéder Note finale');

  const rowCells = elements.get('gradebookBody').children[0].children.map(td => td.className);
  const baremeCellIdx = rowCells.findIndex(c => c.includes('gb-col-bareme'));
  const avgCellIdx = rowCells.findIndex(c => c.includes('gb-col-avg'));
  assert.equal(baremeCellIdx, baremeHeadIdx);
  assert.equal(avgCellIdx, avgHeadIdx);

  // Vérification CSS impression : masque .gb-col-bareme et .gb-col-comment (pas :nth-last-child(3))
  const foncCss = fs.readFileSync(path.join(ROOT, 'carnet-test', 'css', 'fonctionnalites.css'), 'utf8');
  assert.match(foncCss, /#gradebookHeaderRow th\.gb-col-bareme/);
  assert.doesNotMatch(foncCss, /#gradebookHeaderRow th:nth-last-child\(3\)/);
});

test('Évals observables : largeur réduite, boutons actifs surlignés et retrait de "(X % des critères cotés)"', () => {
  const obsJs = fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'ui-observations.js'), 'utf8');
  assert.doesNotMatch(obsJs, /des critères cotés/);
  assert.match(obsJs, /label\.className = `qo-choice\$\{isChecked \? ' is-selected' : ''\}`/);

  const testCss = fs.readFileSync(path.join(ROOT, 'carnet-test', 'css', 'test.css'), 'utf8');
  assert.match(testCss, /html\.design-studio #viewQuickObs:not\(\.hidden\)\s*\{\s*width:\s*100%;\s*max-width:\s*1120px;/);
  assert.match(testCss, /#qoWeightPresetBar button:where\(:not\(\.qo-save-perso-btn\)\)/);
  assert.match(testCss, /#qoIlssResultBox \.qo-category\[aria-pressed="true"\]\)\s*\):not\(\.hidden\)/);
  assert.match(testCss, /#viewQuickObs #qoQuickTags \.qo-choice:is\(\.is-selected, :has\(input:checked\)\)/);
});

test('Impression mensuelle : filtre un mois uniquement pour observables, carnet de matière et synthèse', () => {
  const mathC1 = { id: 'math_c1', shortName: 'Math C1', fullName: 'Mathématique — C1', group: 'maths', officialWeight: 30, bulletinName: 'Résoudre' };
  const fraC1 = { id: 'fra_c1', shortName: 'Français C1', fullName: 'Français — Lecture', group: 'francais', officialWeight: 40, bulletinName: 'Lire' };
  const students = [
    { id: 's1', name: 'Camille Tremblay', gradeLevel: '4', adaptations: [] },
    { id: 's2', name: 'Noah Gagnon', gradeLevel: '4', adaptations: [] }
  ];

  const makeCtx = () => {
    const ctx = vm.createContext({
      console,
      Date,
      Math,
      Number,
      String,
      Array,
      Object,
      Set,
      Map,
      RegExp,
      OWN: Object.prototype.hasOwnProperty,
      GRADE_LEVEL_LABELS: { '4': '4e année' },
      CYCLE_LABELS: { 2: '2e cycle' },
      BAREME_ECOLE_ROWS: [],
      GRADE_MAP: {},
      FAMILY_DEFAULT_CODE: { A: 'A', B: 'B', C: 'C', D: 'D', E: 'E' },
      GRADE_SCALE: [
        { code: 'A+', pct: 100, family: 'A' },
        { code: 'A', pct: 95, family: 'A' },
        { code: 'A-', pct: 90, family: 'A' },
        { code: 'B+', pct: 85, family: 'B' },
        { code: 'B', pct: 80, family: 'B' },
        { code: 'B-', pct: 75, family: 'B' },
        { code: 'C+', pct: 70, family: 'C' },
        { code: 'C', pct: 65, family: 'C' },
        { code: 'C-', pct: 60, family: 'C' },
        { code: 'D', pct: 50, family: 'D' },
        { code: 'E', pct: 40, family: 'E' }
      ],
      OFFICIAL_TERM_WEIGHTS: { '1': 20, '2': 20, '3': 60 },
      CELL_FLAGS: [],
      VALID_CELL_FLAG_CODES: new Set(),
      SUBJECTS_CONFIG: [mathC1, fraC1],
      ALL_SUBJECTS_CONFIG: [mathC1, fraC1],
      appState: {
        activeGroupId: 'g1',
        activeTerm: '1',
        activeSubjectId: 'math_c1',
        activeView: 'viewGradebook',
        selectedStudentId: 's1',
        groups: [{ id: 'g1', name: '401', level: '4' }],
        students,
        terms: {
          '1': {
            subjectData: {
              math_c1: {
                assignments: [
                  { id: 'a_oct', title: 'Problème octobre', date: '2026-10-14', weight: 50, outOf: 100, isObservation: false },
                  { id: 'a_nov_obs', title: 'Trace fractions', date: '2026-11-12', weight: 50, outOf: 100, isObservation: true }
                ],
                studentRecords: {
                  s1: {
                    scores: { a_oct: '60', a_nov_obs: '90' },
                    scoreMeta: { a_nov_obs: { code: 'A-', pct: 90, checked: ['c1_A_0'], tags: ['Autonome'] } },
                    finalJudgmentOverride: ''
                  },
                  s2: {
                    scores: { a_oct: '70', a_nov_obs: '80' },
                    scoreMeta: { a_nov_obs: { code: 'B', pct: 80, checked: ['c1_B_0'] } },
                    finalJudgmentOverride: ''
                  }
                }
              },
              fra_c1: {
                assignments: [
                  { id: 'f_nov_obs', title: 'Lecture guidée nov.', date: '2026-11-20', weight: 100, outOf: 100, isObservation: true }
                ],
                studentRecords: {
                  s1: { scores: { f_nov_obs: '80' }, scoreMeta: { f_nov_obs: { code: 'B', pct: 80, checked: ['c1_B_0'] } }, finalJudgmentOverride: '' },
                  s2: { scores: { f_nov_obs: '75' }, scoreMeta: {}, finalJudgmentOverride: '' }
                }
              }
            }
          },
          '2': { subjectData: { math_c1: { assignments: [], studentRecords: { s1: { scores: {}, scoreMeta: {} }, s2: { scores: {}, scoreMeta: {} } } }, fra_c1: { assignments: [], studentRecords: { s1: { scores: {}, scoreMeta: {} }, s2: { scores: {}, scoreMeta: {} } } } } },
          '3': { subjectData: { math_c1: { assignments: [], studentRecords: { s1: { scores: {}, scoreMeta: {} }, s2: { scores: {}, scoreMeta: {} } } }, fra_c1: { assignments: [], studentRecords: { s1: { scores: {}, scoreMeta: {} }, s2: { scores: {}, scoreMeta: {} } } } } }
        }
      },
      isSubjectApplicableForStudent: () => true,
      isAssignmentForStudent: () => true,
      isSubjectModifiedForStudent: () => false,
      getEffectiveGradeLevel: st => st.gradeLevel,
      getSubjectDisplayConfig: sub => sub,
      getSubjectContextDisplay: sub => sub,
      getVisibleSubjectsForContext: list => list,
      getCurrentSubjectConfig: () => mathC1,
      getActiveTermData: () => ctx.appState.terms['1'],
      getAssignmentWeightForLevel: asg => asg.weight || 100,
      hasObservationFeedback: () => false,
      isAccueilGroup: () => false,
      getStudentAdaptationSummary: () => ({ adaptations: [], hasModifiedBulletin: false, modifiedItems: [] }),
      getStudentModifiedSummaryList: () => []
    });
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'calculs.js'), 'utf8'), ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'impression.js'), 'utf8'), ctx);
    return ctx;
  };

  const ctx = makeCtx();

  // 1) Évaluations observables par mois (matière active vs toutes les matières)
  const novObsMath = ctx.getObservableEntriesForPrint({ monthKey: '2026-11', allSubjects: false });
  assert.equal(novObsMath.length, 1);
  assert.equal(novObsMath[0].assignment.id, 'a_nov_obs');

  const novObsAll = ctx.getObservableEntriesForPrint({ monthKey: '2026-11', allSubjects: true });
  assert.equal(novObsAll.length, 2);
  assert.deepEqual(Array.from(novObsAll.map(e => e.assignment.id)).sort(), ['a_nov_obs', 'f_nov_obs']);

  const octObs = ctx.getObservableEntriesForPrint({ monthKey: '2026-10', allSubjects: true });
  assert.equal(octObs.length, 0);

  // 2) Carnet de matière pour un seul élève et un mois précis (novembre uniquement -> 90 %, pas 75 %)
  const gbHtml = ctx.renderGradebookPrintSheetHtml(mathC1, [students[0]], '2026-11');
  assert.match(gbHtml, /Camille Tremblay/);
  assert.doesNotMatch(gbHtml, /Noah Gagnon/);
  assert.match(gbHtml, /Trace fractions/);
  assert.doesNotMatch(gbHtml, /Problème octobre/);
  assert.match(gbHtml, /Moy\. du mois/);
  assert.match(gbHtml, /90 %/);

  // 3) Synthèse individuelle pour un seul élève et un mois précis (novembre -> Math 90 %, Français 80 %, Moy 85 %)
  const summaryNovHtml = ctx.printStudentIndividualSheet(students[0], {
    overall: true,
    summary: true,
    supports: true,
    pending: true,
    details: true,
    month: '2026-11'
  }, false);
  assert.match(summaryNovHtml, /Fiche synthèse mensuelle/);
  assert.match(summaryNovHtml, /Trace fractions/);
  assert.match(summaryNovHtml, /Lecture guidée nov\./);
  assert.doesNotMatch(summaryNovHtml, /Problème octobre/);
  assert.match(summaryNovHtml, /90 %/);
  assert.match(summaryNovHtml, /80 %/);
  assert.match(summaryNovHtml, /85 %/);

  // 4) Synthèse annuelle (sans mois) conserve bien octobre ET novembre
  const summaryAllHtml = ctx.printStudentIndividualSheet(students[0], {
    overall: true,
    summary: true,
    supports: true,
    pending: true,
    details: true,
    month: ''
  }, false);
  assert.match(summaryAllHtml, /Fiche synthèse individuelle/);
  assert.match(summaryAllHtml, /Problème octobre/);
  assert.match(summaryAllHtml, /Trace fractions/);

  // 5) Carnet ILSS filtré pour un mois uniquement
  const ilssSub = { id: 'ilss_oral', isIlss: true, ilssCompetency: 'oral', shortName: 'ILSS • Oral', fullName: 'ILSS — Communiquer oralement' };
  ctx.SUBJECTS_CONFIG.push(ilssSub);
  ctx.ALL_SUBJECTS_CONFIG.push(ilssSub);
  ctx.appState.terms['1'].subjectData.ilss_oral = {
    assignments: [
      { id: 'ilss_oct', title: 'Causerie oct.', date: '2026-10-10', isIlssAssessment: true, isObservation: true, evidenceType: 'conversation' },
      { id: 'ilss_nov', title: 'Jeu de rôle nov.', date: '2026-11-18', isIlssAssessment: true, isObservation: true, evidenceType: 'observation' }
    ],
    studentRecords: {
      s1: {
        scores: {},
        scoreMeta: {
          ilss_oct: { ilssPalier: '2', ilssCote: 'C', criteria: {}, quickComments: [] },
          ilss_nov: { ilssPalier: '3', ilssCote: 'B', criteria: {}, quickComments: [] }
        }
      },
      s2: { scores: {}, scoreMeta: {} }
    }
  };
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'accueil.js'), 'utf8'), ctx);
  const ilssGbHtml = ctx.renderGradebookPrintSheetHtml(ilssSub, [students[0]], '2026-11');
  assert.match(ilssGbHtml, /Jeu de rôle nov\./);
  assert.doesNotMatch(ilssGbHtml, /Causerie oct\./);
  assert.match(ilssGbHtml, /Repère du mois/);
  assert.match(ilssGbHtml, /P3 · B/);
});

test('Évaluation observable allégée : auto-sélection 1er élève, navigation Précédent/Suivant, options et observations repliables', () => {
  const byId = new Map();
  const getEl = id => {
    if (!byId.has(id)) byId.set(id, makeMockElement('div', id));
    return byId.get(id);
  };
  [
    'qoTargetLevelsBox', 'prescoRubricNotice', 'firstCycleExplorationNotice',
    'qoToolModeBar', 'qoModeSegment', 'qoModeSubtitle', 'qoInspirationCaption',
    'qoWeightPresetBar', 'qoSubjectBadge', 'sgCurrentStudentName', 'qoBottomStudentName',
    'btnCommitTopLabel', 'qoSessionTitleInput', 'qoLinkedPartsBox', 'qoLinkedParts',
    'qoLinkedHint', 'qoStudentGrid', 'qoSideLiveBadge', 'btnQoResetOverride',
    'btnClearCurrentStudentObs', 'sgMajorityExplanation', 'sgMatrixBody',
    'qoSelectedTagsCount', 'qoCategoryTabs', 'qoQuickTags', 'qoActiveStudentTagsStrip',
    'qoPreviousWritten', 'qoCommentInput', 'qoStrengthsInput', 'qoChallengesInput',
    'btnQoToggleOptions', 'qoOptionsDrawer', 'qoOptionsActiveSummary',
    'btnQoToggleRoster', 'qoStudentBox', 'qoNavStudentName', 'qoNavStudentMeta',
    'qoNavStudentStatus', 'qoEvaluatedCounter', 'qoProgressFill',
    'btnQoPrevStudent', 'btnQoNextStudent', 'btnQoToggleSidePanel',
    'qoSidePanelBody', 'qoSideOptionalHint', 'qoSideSummaryPill'
  ].forEach(getEl);

  const students = [
    { id: 's1', name: 'Octave Chaussette', gradeLevel: '4' },
    { id: 's2', name: 'Germaine Trombone', gradeLevel: '4' }
  ];
  const mathC2 = { id: 'math_c2', fullName: 'Mathématiques — C2', group: 'maths', singleResult: false };
  const session = {
    title: 'Atelier fractions',
    obsMode: 'portrait',
    targetLevels: [],
    linkTargets: [],
    studentDrafts: {
      s1: { checked: [], overrideCode: null, tags: [], comment: '', strengths: '', challenges: '', gradeLevel: '4', notEvaluated: false },
      s2: { checked: ['c1_A_0'], overrideCode: null, tags: ['Autonome'], comment: 'Très engagée', strengths: '', challenges: '', gradeLevel: '4', notEvaluated: false }
    }
  };
  const ctx = vm.createContext({
    console,
    appState: {
      activeGroupId: 'g1',
      activeTerm: '3',
      activeSubjectId: 'math_c2',
      selectedStudentId: null,
      activeTagCategoryId: 'cat1',
      tagCategorySubjectId: 'math_c2',
      students,
      terms: {
        3: {
          subjectData: {
            math_c2: { currentObsSession: session, assignments: [], customRubrics: [] }
          }
        }
      }
    },
    SUBJECTS_CONFIG: [mathC2],
    GRADE_LEVEL_LABELS: { '4': '4e année' },
    CYCLE_LABELS: { 2: '2e cycle' },
    LOCAL_FORMATIVE_CRITERIA: new Set(),
    WEIGHTED_RUBRIC_FAMILY_PERCENTAGES: { A: 100, B: 80, C: 60, D: 40, E: 20 },
    CYCLE_RUBRIC_UNAVAILABLE_MESSAGES: {},
    escapeHtml: v => String(v ?? ''),
    getCurrentSubjectConfig: () => mathC2,
    getActiveTermData: () => ctx.appState.terms[3],
    getPresentStudentLevels: () => ['4'],
    isAssignmentForStudent: () => true,
    getObservationDraftGradeLevel: (d, st) => st.gradeLevel,
    getStudentCycle: () => 2,
    getObservationCriteria: () => [{ id: 'c1', title: '1. Compréhension', cells: { A: ['Excellent'], B: ['Bien'], C: ['Moyen'], D: ['Faible'], E: ['Très faible'] } }],
    getScoredObservableCriteria: list => list,
    isWeightedRubricAvailableForSubject: () => true,
    getEffectiveSessionObsMode: s => s.obsMode || 'portrait',
    getEffectiveGradeLevel: st => st.gradeLevel,
    getEffectiveCriteriaWeights: () => ({ c1: 100 }),
    getOfficialWeightPresets: () => [],
    isSubjectModifiedForStudent: () => false,
    getVisibleSubjectsForContext: list => list,
    getSubjectContextDisplay: sub => ({ partLabel: 'C2' }),
    buildStudentObsOptions: () => ({ obsMode: 'portrait' }),
    computeObservableResult: checked => checked.length
      ? { hasFinalGrade: true, hasData: true, hasEvidence: true, isNotEvaluated: false, isComplete: true, isOverride: false, code: 'A', pct: 95, total: 1 }
      : { hasFinalGrade: false, hasData: false, hasEvidence: false, isNotEvaluated: false, isComplete: false, isOverride: false, code: null, pct: null, total: 0 },
    getBadgeColorClasses: () => 'grade-badge-A',
    renderObservationMatrixHeader: () => [{ key: 'A' }, { key: 'B' }, { key: 'C' }, { key: 'D' }, { key: 'E' }],
    getObservationAreasForSubject: () => [{ id: 'cat1', label: 'Méthodes', items: [['Autonome', 'Besoin de soutien']] }],
    groupObservationTags: tags => ({ strengths: tags.filter(t => t === 'Autonome'), challenges: [], previous: [] }),
    scheduleAppStateSave() {},
    document: {
      activeElement: null,
      createElement: tag => makeMockElement(tag),
      createTextNode: text => ({ textContent: text }),
      getElementById: id => byId.get(id) || null,
      querySelectorAll: () => []
    }
  });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'ui-observations.js'), 'utf8'), ctx);

  // 1) Auto-sélectionne le 1er élève, types de grilles affichés directement, liste repliée, Observations repliées (car vide pour Octave)
  ctx.renderQuickObsView();
  assert.equal(ctx.appState.selectedStudentId, 's1');
  assert.equal(byId.get('qoNavStudentName').textContent, 'Octave Chaussette');
  assert.equal(byId.get('qoOptionsDrawer').classList.contains('hidden'), false);
  assert.equal(byId.get('qoStudentBox').classList.contains('hidden'), true);
  assert.equal(byId.get('qoSidePanelBody').classList.contains('hidden'), true);
  assert.equal(byId.get('btnCommitTopLabel').textContent, 'Enregistrer au carnet (1/2)');
  assert.equal(byId.get('btnClearCurrentStudentObs').textContent, 'Absent / Non évalué');

  // 2) Navigation vers l'élève suivant (Germaine) : ouvre Observations automatiquement car elle a des forces + note
  ctx.stepQuickObsStudent(1);
  assert.equal(ctx.appState.selectedStudentId, 's2');
  assert.equal(byId.get('qoNavStudentName').textContent, 'Germaine Trombone');
  assert.equal(byId.get('qoSidePanelBody').classList.contains('hidden'), false);
  assert.match(byId.get('qoSideSummaryPill').textContent, /1 force · Note/);
});

test('Vague 1 : création de groupe sans pré-cochage automatique (Titulaire et Spécialiste) + import liste rapide', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const uiEleves = fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'ui-eleves.js'), 'utf8');
  const eventsSrc = fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'demarrage-evenements.js'), 'utf8');

  // Rôle Titulaire | Spécialiste dans #modalGroup et aucune matière cochée automatiquement en mode new
  assert.match(html, /data-group-role="titulaire"/);
  assert.match(html, /data-group-role="specialiste"/);
  assert.match(uiEleves, /const initialKeys = new Set\(\);\s*if \(type === 'edit' && group\)/);
  assert.doesNotMatch(uiEleves, /art_plast'\)/);

  // Vérification de parseBulkStudentLines
  const match = eventsSrc.match(/const parseBulkStudentLines = raw => String\(raw \|\| ''\)[\s\S]*?\.filter\(item => item\.firstName\);/);
  assert.ok(match, 'parseBulkStudentLines doit être défini dans demarrage-evenements.js');
  const ctx = vm.createContext({});
  const parseFn = vm.runInContext(`(${match[0].replace(/^const parseBulkStudentLines = /, '').replace(/;\s*$/, '')})`, ctx);
  const parsed = parseFn('Léa B.\n\nTremblay, Noah\nCamille\n  ');
  assert.deepEqual(JSON.parse(JSON.stringify(parsed)), [
    { firstName: 'Léa', lastName: 'B.' },
    { firstName: 'Noah', lastName: 'Tremblay' },
    { firstName: 'Camille', lastName: '' }
  ]);
});

test('Vague 2 : cadenas persistants, REP dans le sélecteur de drapeaux et aucun panneau Adaptations', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const uiEleves = fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'ui-eleves.js'), 'utf8');
  const uiTools = fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'ui-carnet-outils.js'), 'utf8');
  const erikaSrc = fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'tutoriel-erika-etapes.js'), 'utf8');
  const weightsSrc = fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'etat-ponderations.js'), 'utf8');

  // Contrainte ferme : aucun panneau Adaptations sur Élèves ni dans Erika
  assert.doesNotMatch(erikaSrc, /noter des adaptations/i);
  assert.doesNotMatch(uiEleves, /adaptations-panel|openAdaptationsPanel/i);
  assert.match(html, /id="modalDeleteAssignmentConfirm"/);

  // En reprise (REP) disponible dans openCellFlagPicker + séparation Statut vs Conditions
  assert.match(uiTools, /statusItem\('REP', 'En reprise', 'REP'/);
  assert.match(uiTools, /Statut \(exclu de la moyenne\)/);
  assert.match(uiTools, /Conditions et soutien \(sans effet sur la note\)/);

  // Persistance de lockedWeightIds sur subData + rebalance forceAll sans erreur
  const ctx = vm.createContext({
    appState: { activeTerm: '1', activeSubjectId: 'math_c1', students: [{ id: 's1', gradeLevel: '4' }], terms: {} },
    SUBJECTS_CONFIG: [],
    GRADE_LEVEL_LABELS: { '4': '4e année' }
  });
  vm.runInContext(weightsSrc, ctx);
  const subData = { assignments: [{ id: 'asg_1', weight: 40 }, { id: 'asg_2', weight: 60 }] };
  ctx.toggleWeightPin('asg_1', subData);
  assert.deepEqual(Array.from(subData.lockedWeightIds), ['asg_1']);
  assert.equal(ctx.isWeightPinned('asg_1'), true);
  ctx.syncLockedWeightsFromSubData({ assignments: [] });
  assert.equal(ctx.isWeightPinned('asg_1'), false);
  ctx.syncLockedWeightsFromSubData(subData);
  assert.equal(ctx.isWeightPinned('asg_1'), true);
  const reb = ctx.rebalanceWeightsTo100(subData, { forceAll: true });
  assert.equal(reb.ok, true);
  assert.equal(ctx.isWeightPinned('asg_1'), false);
});

test('Vague 3 : impression étape seule (term:1) et commentaire général pour 1re-6e', () => {
  const mathC1 = { id: 'math_c1', shortName: 'Math • C1', fullName: 'Mathématique — C1', group: 'maths', groupLabel: 'Mathématique', officialWeight: 30 };
  const student = { id: 's1', name: 'Léo Gagnon', gradeLevel: '5', reportComment: 'Excellente implication tout au long de l’étape.' };
  const ctx = vm.createContext({
    console,
    SUBJECTS_CONFIG: [mathC1],
    ALL_SUBJECTS_CONFIG: [mathC1],
    GRADE_LEVEL_LABELS: { '5': '5e année' },
    CYCLE_LABELS: { 3: '3e cycle' },
    PRESCHOOL_CONSTAT_LABELS: {},
    BAREME_ECOLE_ROWS: [],
    OFFICIAL_TERM_WEIGHTS: { 1: 0.2, 2: 0.2, 3: 0.6 },
    GRADE_SCALE: [
      { code: 'A+', pct: 100 }, { code: 'A', pct: 95 }, { code: 'A-', pct: 90 },
      { code: 'B+', pct: 85 }, { code: 'B', pct: 80 }, { code: 'B-', pct: 75 },
      { code: 'C+', pct: 70 }, { code: 'C', pct: 65 }, { code: 'C-', pct: 60 },
      { code: 'D+', pct: 55 }, { code: 'D', pct: 50 }, { code: 'E', pct: 45 }
    ],
    escapeHtml: v => String(v ?? ''),
    appState: {
      activeTerm: '1',
      activeGroupId: 'g1',
      activeSubjectId: 'math_c1',
      groups: [{ id: 'g1', name: '5e A', level: '5' }],
      students: [student],
      terms: {
        '1': {
          subjectData: {
            math_c1: {
              assignments: [{ id: 'a1', title: 'Test étape 1', date: '2026-10-12', weight: 100, outOf: 100, isObservation: false }],
              studentRecords: { s1: { scores: { a1: '88' }, scoreMeta: {}, finalJudgmentOverride: '' } }
            }
          }
        },
        '2': {
          subjectData: {
            math_c1: {
              assignments: [{ id: 'a2', title: 'Test étape 2', date: '2027-02-10', weight: 100, outOf: 100, isObservation: false }],
              studentRecords: { s1: { scores: { a2: '94' }, scoreMeta: {}, finalJudgmentOverride: '' } }
            }
          }
        },
        '3': { subjectData: { math_c1: { assignments: [], studentRecords: { s1: { scores: {}, scoreMeta: {} } } } } }
      }
    },
    isSubjectApplicableForStudent: () => true,
    isAssignmentForStudent: () => true,
    isSubjectModifiedForStudent: () => false,
    getEffectiveGradeLevel: st => st.gradeLevel,
    getSubjectDisplayConfig: sub => sub,
    getSubjectContextDisplay: sub => sub,
    getVisibleSubjectsForContext: list => list,
    getCurrentSubjectConfig: () => mathC1,
    getActiveTermData: () => ctx.appState.terms['1'],
    getAssignmentWeightForLevel: asg => asg.weight || 100,
    hasObservationFeedback: () => false,
    isAccueilGroup: () => false,
    getStudentAdaptationSummary: () => ({ adaptations: [], hasModifiedBulletin: false, modifiedItems: [] }),
    getStudentModifiedSummaryList: () => []
  });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'calculs.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'impression.js'), 'utf8'), ctx);

  const term1Html = ctx.printStudentIndividualSheet(student, {
    overall: true,
    summary: true,
    comment: true,
    supports: true,
    competencies: false,
    pending: false,
    details: true,
    month: 'term:1'
  }, false);
  assert.match(term1Html, /Fiche synthèse de l’élève · Étape 1/);
  assert.match(term1Html, /Test étape 1/);
  assert.doesNotMatch(term1Html, /Test étape 2/);
  assert.match(term1Html, /Commentaire général/);
  assert.match(term1Html, /Excellente implication tout au long de l’étape\./);
});

test('Vague 4 : pastilles sauvegarde colorées, 12 couleurs, jauge de texte élargie et ergonomie ILSS', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const cssFunc = fs.readFileSync(path.join(ROOT, 'carnet-test', 'css', 'fonctionnalites.css'), 'utf8');
  const cssTest = fs.readFileSync(path.join(ROOT, 'carnet-test', 'css', 'test.css'), 'utf8');
  const saveModelSrc = fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'sauvegarde-modele.js'), 'utf8');
  const accueilSrc = fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'accueil.js'), 'utf8');

  // 1) Pastilles 🟢 / 🟠 / 🔴 dans setFileSyncStatus
  const unlinkBtn = makeMockElement('button', 'btnUnlinkJSON');
  const noticeEl = makeMockElement('p', 'backupEncryptionNotice');
  const indicatorEl = makeMockElement('button', 'fileSyncStatus');
  const saveCtx = vm.createContext({
    activeFileHandle: null,
    activeBackupEncryption: null,
    carnetIsSaved: false,
    lastSavedFileSnapshot: 'snap_1',
    getBackupSnapshot: () => 'snap_2',
    document: {
      getElementById: id => ({ btnUnlinkJSON: unlinkBtn, backupEncryptionNotice: noticeEl, fileSyncStatus: indicatorEl })[id] || null
    }
  });
  vm.runInContext(saveModelSrc, saveCtx);

  saveCtx.setFileSyncStatus('pending', 'Modifications non sauvegardées');
  assert.equal(indicatorEl.textContent, 'À sauvegarder');
  assert.equal(indicatorEl.dataset.pillTone, 'warn');
  assert.equal(unlinkBtn.hidden, true);

  saveCtx.activeFileHandle = { name: 'classe.json' };
  saveCtx.setFileSyncStatus('saved', 'Fichier lié : classe.json');
  assert.equal(indicatorEl.textContent, 'Sauvegardé');
  assert.equal(indicatorEl.dataset.pillTone, 'ok');
  assert.equal(unlinkBtn.hidden, false);

  saveCtx.setFileSyncStatus('error', 'Écriture refusée');
  assert.equal(indicatorEl.textContent, 'Sauvegarde requise');
  assert.equal(indicatorEl.dataset.pillTone, 'error');

  // 2) 6 couleurs prédéfinies sur 1 ligne (+ bouton "+"), couleur par étape, jauge de texte élargie
  const themeSwatches = html.match(/data-accent-preset="#[0-9a-f]{6}"/gi) || [];
  assert.equal(themeSwatches.length, 6);
  assert.match(html, /id="spPerTermAccent"/);
  assert.match(cssFunc, /html\.ts-xs\s*\{\s*font-size:\s*13px;\s*--ui-text-scale:\s*0\.84;\s*\}/);
  assert.match(cssFunc, /html\.ts-xl\s*\{\s*font-size:\s*20px;\s*--ui-text-scale:\s*1\.28;\s*\}/);
  assert.match(cssTest, /--ui-text-scale/);

  // 3) ILSS : bouton Enregistrer + Absent/Non évalué, fin du pléonasme et du mot "(médiane)", aide discrète en icône
  assert.match(accueilSrc, /ilss-picker-done-btn/);
  assert.match(accueilSrc, /Absent \/ Non évalué/);
  assert.match(accueilSrc, /Grille d’observation/);
  assert.doesNotMatch(accueilSrc, /\(médiane\)/);
  assert.match(html, /id="btnIlssLegendHelp"[^>]*ilss-legend-icon-btn/);

  // 4) Ajustements demandés : seuils 10/6, PI/Modif unifié, spécialistes, confidentialité, banque 2 colonnes
  const demarrageSrc = fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'demarrage.js'), 'utf8');
  const uiElevesSrc = fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'ui-eleves.js'), 'utf8');
  assert.match(demarrageSrc, /AT_RISK_MIN_OBS = 10;/);
  assert.match(demarrageSrc, /AT_RISK_MIN_CHALLENGES = 6;/);
  assert.match(uiElevesSrc, /student-pimod-btn/);
  assert.doesNotMatch(uiElevesSrc, /student-move-controls/);
  assert.match(uiElevesSrc, /isSpecialistSubjectOnlyStep/);
  assert.match(html, /Pour respecter la confidentialité des élèves, veuillez utiliser des noms fictifs ou anonymisés dans vos listes\./);
  assert.match(html, /id="studentDiffHelpDialog"/);
  assert.match(html, /cb-choices--two-col/);
  assert.doesNotMatch(html, /btnSummaryPresetParents/);
  assert.doesNotMatch(html, /data-outof-preset=/);
});

test('Correctifs ILSS forces/défis, note chiffrée, affichage tous les élèves et liste d’élèves', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const cssTest = fs.readFileSync(path.join(ROOT, 'carnet-test', 'css', 'test.css'), 'utf8');
  const accueilSrc = fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'accueil.js'), 'utf8');
  const uiElevesSrc = fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'ui-eleves.js'), 'utf8');
  const uiObsSrc = fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'ui-observations.js'), 'utf8');

  // 1) ILSS : changement de catégorie forces/défis fonctionnel dans #qoCategoryTabs
  const byId = new Map();
  ['qoSelectedTagsCount', 'qoCategoryTabs', 'qoQuickTags', 'qoActiveStudentTagsStrip', 'qoCommentInput'].forEach(id => {
    byId.set(id, makeMockElement(id === 'qoCommentInput' ? 'textarea' : 'div', id));
  });
  const sideKicker = makeMockElement('span');
  const sidePanelObs = makeMockElement('div');
  const obsSource = makeMockElement('p');
  sidePanelObs.before = node => { byId.set(node.id, node); };
  const ilssCtx = vm.createContext({
    console,
    appState: {
      activeGroupId: 'g1',
      activeTerm: '1',
      groups: [{ id: 'g1', level: 'accueil' }],
      students: [{ id: 's1', name: 'Amine', gradeLevel: '4' }],
      activeTagCategoryId: 'autonomie',
      tagCategorySubjectId: 'maths_c1'
    },
    ALL_SUBJECTS_CONFIG: [],
    ILSS_PALIERS: { oral: ['P1', 'P2', 'P3', 'P4', 'P5'] },
    ILSS_COTES: [['A', 'Dépasse'], ['B', 'Satisfait'], ['C', 'Minimal'], ['D', 'En deçà']],
    ILSS_OBSERVATION_PAIRS: { oral: [['Prend la parole spontanément', 'Prend peu la parole']] },
    OBSERVATION_AREAS: [
      { id: 'autonomie', label: 'Autonomie', items: [['S’engage rapidement', 'A besoin d’aide pour démarrer']] }
    ],
    ILSS_PROGRAM_URL: 'https://example.test/ilss',
    escapeHtml: v => String(v ?? ''),
    getBadgeColorClasses: c => `grade-badge-${c}`,
    scheduleAppStateSave: () => {},
    renderQuickObsView: () => {
      ilssCtx.renderIlssObservationSidePanel(ilssSubject, ilssSession, ilssCtx.appState.students[0]);
    },
    document: {
      createElement: tag => makeMockElement(tag),
      createTextNode: text => ({ textContent: text }),
      getElementById: id => byId.get(id) || null,
      querySelector: sel => {
        if (sel === '#qoSidePanel .qo-side-kicker') return sideKicker;
        if (sel === '#qoSidePanel .qo-observation-source') return obsSource;
        if (sel === '#qoSidePanel .qo-observations') return sidePanelObs;
        return null;
      },
      querySelectorAll: () => []
    }
  });
  vm.runInContext(accueilSrc, ilssCtx);
  const ilssSubject = { id: 'ilss_oral', isIlss: true, ilssCompetency: 'oral' };
  const ilssSession = {
    isIlss: true,
    evidenceType: 'observation',
    studentDrafts: { s1: { criteria: {}, ilssPalier: '', ilssCote: '', quickComments: [], comment: '' } }
  };
  ilssCtx.renderIlssObservationSidePanel(ilssSubject, ilssSession, ilssCtx.appState.students[0]);
  const tabsEl = byId.get('qoCategoryTabs');
  assert.equal(tabsEl.classList.contains('hidden'), false);
  assert.equal(tabsEl.children.length, 2);
  assert.equal(tabsEl.children[0].getAttribute('aria-pressed'), 'true');
  assert.match(tabsEl.children[0].innerHTML, /Repères ILSS/);
  // Cliquer sur l'onglet Autonomie doit basculer l'onglet actif et mettre à jour #qoQuickTags
  tabsEl.children[1].click();
  assert.equal(ilssCtx.appState.activeTagCategoryId, 'autonomie');
  assert.equal(tabsEl.children[1].getAttribute('aria-pressed'), 'true');
  const tagsEl = byId.get('qoQuickTags');
  const firstForceLabel = tagsEl.children[0].children[1];
  assert.equal(firstForceLabel.children[1].textContent, 'S’engage rapidement');

  // 2) Note chiffrée sans exemples (/20, /100…)
  assert.doesNotMatch(html, /\(\/20,\s*\/100/);
  assert.doesNotMatch(accueilSrc, /\(\/20,\s*\/100/);

  // 3) Mode d'affichage des élèves : libellés intuitifs + grille permanente en mode 'grid'
  assert.match(html, /data-gr-student-view="select"[^>]*>Un élève<\/button>/);
  assert.match(html, /data-gr-student-view="grid"[^>]*>Tous les élèves<\/button>/);
  assert.match(html, /data-qo-student-view="single"[^>]*>Un élève<\/button>/);
  assert.match(html, /data-qo-student-view="grid"[^>]*>Tous les élèves<\/button>/);

  const qoRosterBtn = makeMockElement('button', 'btnQoToggleRoster');
  const qoStudentBox = makeMockElement('div', 'qoStudentBox');
  const qoToggleSingle = makeMockElement('button');
  qoToggleSingle.setAttribute('data-qo-student-view', 'single');
  const qoToggleGrid = makeMockElement('button');
  qoToggleGrid.setAttribute('data-qo-student-view', 'grid');
  const obsCtx = vm.createContext({
    prefs: { obsStudentListMode: 'grid' },
    document: {
      getElementById: id => ({ btnQoToggleRoster: qoRosterBtn, qoStudentBox })[id] || null,
      querySelectorAll: sel => sel === '[data-qo-student-view]' ? [qoToggleSingle, qoToggleGrid] : []
    }
  });
  vm.runInContext(uiObsSrc, obsCtx);
  obsCtx.syncQuickObsRosterAndOptionsUi({ showOptions: false });
  assert.equal(qoStudentBox.classList.contains('hidden'), false, 'En mode Tous les élèves, la grille reste visible');
  assert.equal(qoRosterBtn.classList.contains('hidden'), true, 'Le bouton Changer d’élève est masqué quand la grille est déjà affichée');
  assert.equal(qoToggleGrid.getAttribute('aria-pressed'), 'true');

  // 4 & 5) PI/Modif subtil, panneau ergonomique, En savoir plus, titre avec groupe et sans compteur d'élèves
  assert.match(uiElevesSrc, /' is-empty'/);
  assert.match(uiElevesSrc, /infoBtn\.textContent = 'En savoir plus'/);
  assert.doesNotMatch(uiElevesSrc, /PI, adaptation ou modification \?/);
  assert.match(uiElevesSrc, /Liste d’élèves — \$\{formattedGroup\}/);
  assert.match(cssTest, /\.student-pimod-btn\.is-empty/);
  assert.match(cssTest, /\.student-pimod-panel\s*\{[\s\S]*width:\s*fit-content/);
  assert.match(cssTest, /\.qo-category-tabs\.hidden\s*\{\s*display:\s*none;\s*\}/);
});

test('Page d’accueil : espace visible Mise à jour cliquable/déroulant avec date complète', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const cssTest = fs.readFileSync(path.join(ROOT, 'carnet-test', 'css', 'test.css'), 'utf8');
  const demarrageSrc = fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'demarrage.js'), 'utf8');
  const eventsSrc = fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'demarrage-evenements.js'), 'utf8');

  // Section visible cliquable dans #homePortal avec date complète
  const portalMatch = html.match(/<div id="homePortal"[\s\S]*?<!-- ÉTAT 2/);
  assert.ok(portalMatch, '#homePortal doit être présent dans index.html');
  assert.match(portalMatch[0], /<section id="homeUpdatesCard" class="home-updates-card" aria-labelledby="homeUpdatesTitle">/);
  assert.match(portalMatch[0], /id="homeUpdatesToggle"[^>]*aria-expanded="false"[^>]*aria-controls="homeUpdatesPanel"/);
  assert.match(portalMatch[0], /id="homeUpdatesTitle"[^>]*>Découvrez les derniers changements<\/span>/);
  assert.match(portalMatch[0], /<time class="home-updates-date" datetime="2026-12-08">8 décembre 2026<\/time>/);
  assert.match(portalMatch[0], /id="homeUpdatesPanel" class="home-updates-collapse" aria-hidden="true"/);

  // Format classé par date (plus récent d'abord), court et sans jargon technique
  const updatesBlock = portalMatch[0].match(/<section id="homeUpdatesCard"[\s\S]*?<\/section>/);
  assert.ok(updatesBlock, 'Le bloc #homeUpdatesCard doit être fermé proprement');
  const dateGroups = [...updatesBlock[0].matchAll(/<time class="home-updates-group-date" datetime="(\d{4}-\d{2}-\d{2})">/g)].map(m => m[1]);
  assert.deepEqual(dateGroups, ['2026-12-08', '2026-12-03', '2026-12-02', '2026-11-29'], 'Les modifications doivent être classées par date décroissante');
  const items = updatesBlock[0].match(/<li class="home-updates-item">/g) || [];
  assert.ok(items.length >= 9, 'La section doit présenter les changements du 8 décembre, du 3 décembre, du 2 décembre et du 29 novembre 2026');
  assert.match(updatesBlock[0], /Grilles d’évaluation ciblées/);
  assert.match(updatesBlock[0], /Sauvegarde unifiée et en direct/);
  assert.doesNotMatch(updatesBlock[0], /Nouvelle page d’accueil/);
  assert.doesNotMatch(updatesBlock[0], /\bvague\b|UX\/UI|\bDOM\b|\bJSON\b|\bILSS\b|commentaires en 2 colonnes/i);
  assert.match(portalMatch[0], /id="homeWelcomeTitle">Évaluez, simplement<\/h2>/);
  assert.match(portalMatch[0], /id="homeAnimeNotepad"[^>]*class="[^"]*\bhome-anime-notepad\b[^"]*"/, 'Le bloc-notes animé au vent doit être présent sur la page d’accueil');
  assert.match(portalMatch[0], /id="homeNotepadFlyingLayer"/, 'Le calque des feuilles déchirées au vent doit être présent');
  assert.match(portalMatch[0], /class="brand-eval-emblem"/, 'L’emblème animé d’évaluation doit être présent dans l’en-tête');
  assert.match(eventsSrc, /function initHomeAnimeNotepad\(\)/, 'L’animation des feuilles déchirées aléatoires doit être initialisée');

  // Styles, animation de couleur subtile et comportement de déroulement
  assert.match(cssTest, /@keyframes homeUpdatesColorDrift\s*\{/);
  assert.match(cssTest, /\.home-updates-collapse\.is-open\s*\{/);
  assert.match(cssTest, /html\.reduce-motion \.home-updates-collapse/);
  assert.match(eventsSrc, /bindClick\('homeUpdatesToggle'/);

  const fnMatch = demarrageSrc.match(/function setDemoPanelOpen[\s\S]*?function resetHomeDemoPanels\(\) \{[\s\S]*?\}/);
  assert.ok(fnMatch, 'setDemoPanelOpen et resetHomeDemoPanels doivent être définis dans demarrage.js');
  const toggleBtn = makeMockElement('button', 'homeUpdatesToggle');
  const panel = makeMockElement('div', 'homeUpdatesPanel');
  panel.inert = true;
  const demoToggle = makeMockElement('button', 'homeDemoToggle');
  const demoPanel = makeMockElement('div', 'homeDemoPanel');
  const byId = {
    homeUpdatesToggle: toggleBtn,
    homeUpdatesPanel: panel,
    homeDemoToggle: demoToggle,
    homeDemoPanel: demoPanel
  };
  const ctx = vm.createContext({
    isReducedMotionEnabled: () => true,
    window: { setTimeout: () => 0, clearTimeout: () => {} },
    document: { getElementById: id => byId[id] || null }
  });
  vm.runInContext(fnMatch[0], ctx);

  ctx.setDemoPanelOpen('homeUpdatesToggle', 'homeUpdatesPanel', true);
  assert.equal(toggleBtn.getAttribute('aria-expanded'), 'true');
  assert.equal(panel.getAttribute('aria-hidden'), 'false');
  assert.equal(panel.inert, false);
  assert.equal(panel.classList.contains('is-open'), true);

  ctx.resetHomeDemoPanels();
  assert.equal(toggleBtn.getAttribute('aria-expanded'), 'false');
  assert.equal(panel.getAttribute('aria-hidden'), 'true');
  assert.equal(panel.inert, true);
  assert.equal(panel.classList.contains('is-open'), false);
});

test('Grilles d’évaluation : switch évalué / non évalué permet d’évaluer un seul critère (appréciation, pondérée, perso, sauvegarde et impression)', () => {
  const byId = new Map();
  const getEl = id => {
    if (!byId.has(id)) byId.set(id, makeMockElement('div', id));
    return byId.get(id);
  };
  [
    'qoTargetLevelsBox', 'prescoRubricNotice', 'firstCycleExplorationNotice',
    'qoToolModeBar', 'qoModeSegment', 'qoModeSubtitle', 'qoInspirationCaption',
    'qoWeightPresetBar', 'qoSubjectBadge', 'sgCurrentStudentName', 'qoBottomStudentName',
    'btnCommitTopLabel', 'qoSessionTitleInput', 'qoLinkedPartsBox', 'qoLinkedParts',
    'qoLinkedHint', 'qoStudentGrid', 'qoSideLiveBadge', 'btnQoResetOverride',
    'btnClearCurrentStudentObs', 'sgMajorityExplanation', 'sgMatrixBody', 'sgMatrixHead',
    'qoSelectedTagsCount', 'qoCategoryTabs', 'qoQuickTags', 'qoActiveStudentTagsStrip',
    'qoPreviousWritten', 'qoCommentInput', 'qoStrengthsInput', 'qoChallengesInput',
    'btnQoToggleOptions', 'qoOptionsDrawer', 'qoOptionsActiveSummary',
    'btnQoToggleRoster', 'qoStudentBox', 'qoNavStudentName', 'qoNavStudentMeta',
    'qoNavStudentStatus', 'qoEvaluatedCounter', 'qoProgressFill',
    'btnQoPrevStudent', 'btnQoNextStudent', 'btnQoToggleSidePanel',
    'qoSidePanelBody', 'qoSideOptionalHint', 'qoSideSummaryPill'
  ].forEach(getEl);

  const mathCriteria = [
    { id: 'c1_comp', title: '1. Compréhension', cells: { A: ['A1'], B: ['B1'], C: ['C1'], D: ['D1'], E: ['E1'] } },
    { id: 'c1_mob', title: '2. Mobilisation', cells: { A: ['A2'], B: ['B2'], C: ['C2'], D: ['D2'], E: ['E2'] } },
    { id: 'c1_traces', title: '3. Traces', cells: { A: ['A3'], B: ['B3'], C: ['C3'], D: ['D3'], E: ['E3'] } }
  ];
  const mathC1 = {
    id: 'math_resoudre',
    fullName: 'Mathématiques — Résoudre (C1)',
    shortName: 'Math. C1',
    group: 'maths',
    singleResult: false,
    criteria: mathCriteria
  };
  const students = [
    { id: 's1', name: 'Léo', gradeLevel: '4' },
    { id: 's2', name: 'Mila', gradeLevel: '4' }
  ];
  const toasts = [];
  const ctx = vm.createContext({
    console,
    window: { setTimeout: () => 0, clearTimeout: () => {}, localStorage: { getItem: () => null, setItem: () => {} } },
    ALL_SUBJECTS_CONFIG: [mathC1],
    SUBJECTS_CONFIG: [mathC1],
    CYCLE_RUBRIC_UNAVAILABLE_MESSAGES: {},
    OWN: Object.prototype.hasOwnProperty,
    isRecord: value => value !== null && typeof value === 'object' && !Array.isArray(value),
    isSafeImportedId: id => /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(String(id || '')),
    showToast: msg => toasts.push(msg),
    notifyUpdate: () => {},
    scheduleAppStateSave: () => {},
    renderAll: () => {},
    rebalanceWeightsTo100: () => {},
    getAssignmentTargetLevels: s => (Array.isArray(s && s.targetLevels) ? s.targetLevels : []),
    getCurrentObservationSessionSnapshot: () => '{}',
    getPresentStudentLevels: () => ['4'],
    isAssignmentForStudent: () => true,
    getVisibleSubjectsForContext: list => list,
    getSubjectContextDisplay: sub => ({ partLabel: sub.shortName }),
    getSubjectDisplayConfig: sub => sub,
    getObservationCriteria: (sub, lvl, context) => {
      if (context && context.obsMode === 'custom' && context.customRubric) return context.customRubric.criteria;
      return mathCriteria;
    },
    getCriteriaForGradeLevel: () => mathCriteria,
    toggleSingleChoiceInRow: (arr, prefix, key) => arr.includes(key) ? arr.filter(k => k !== key) : [...arr.filter(k => !k.startsWith(prefix + '_')), key],
    restoreRubricFocus: () => {},
    getActiveTermData: () => ctx.appState.terms['1'],
    document: {
      activeElement: null,
      createElement: tag => makeMockElement(tag),
      createTextNode: text => ({ textContent: text }),
      getElementById: id => byId.get(id) || null,
      querySelectorAll: () => []
    }
  });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'constantes.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'groupes.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'calculs.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'ui-grilles.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'ui-observations.js'), 'utf8'), ctx);

  const session = ctx.createBlankObsSession(students);
  session.title = 'Situation cible';
  ctx.appState = {
    activeGroupId: 'g1',
    groups: [{ id: 'g1', name: '401', subjectIds: ['math_resoudre'] }],
    activeTerm: '1',
    activeSubjectId: 'math_resoudre',
    activeView: 'viewQuickObs',
    selectedStudentId: 's1',
    activeTagCategoryId: 'autonomie',
    tagCategorySubjectId: 'math_resoudre',
    students,
    terms: {
      '1': {
        subjectData: {
          math_resoudre: {
            assignments: [],
            customRubrics: [],
            currentObsSession: session,
            studentRecords: {
              s1: { scores: {}, scoreMeta: {} },
              s2: { scores: {}, scoreMeta: {} }
            }
          }
        },
        observations: []
      }
    }
  };
  ctx.observationDraftBaseline = '{}';

  const findSwitches = () => {
    const out = [];
    const walk = node => {
      if (!node || typeof node !== 'object') return;
      if (node.dataset && node.dataset.critToggle) out.push(node);
      (node.children || []).forEach(walk);
    };
    walk(byId.get('sgMatrixBody'));
    return out;
  };

  // 1) Mode appréciation (portrait) : les 3 critères ont chacun une switch "évalué"
  ctx.renderQuickObsView();
  let switches = findSwitches();
  assert.equal(switches.length, 3);
  switches.forEach(sw => {
    assert.equal(sw.getAttribute('role'), 'switch');
    assert.equal(sw.getAttribute('aria-checked'), 'true');
    assert.match(sw.innerHTML, />évalué<\/span>/);
  });

  // Exclure c1_mob et c1_traces -> ne reste que c1_comp
  switches.find(sw => sw.dataset.critToggle === 'c1_mob').click();
  switches = findSwitches();
  assert.equal(switches.find(sw => sw.dataset.critToggle === 'c1_mob').getAttribute('aria-checked'), 'false');
  assert.match(switches.find(sw => sw.dataset.critToggle === 'c1_mob').innerHTML, />non évalué<\/span>/);

  switches.find(sw => sw.dataset.critToggle === 'c1_traces').click();
  switches = findSwitches();
  assert.deepEqual(JSON.parse(JSON.stringify(session.excludedCriteriaIds)), ['c1_mob', 'c1_traces']);

  // Empêche d'exclure le dernier critère actif
  const lastSwitch = switches.find(sw => sw.dataset.critToggle === 'c1_comp');
  lastSwitch.click();
  assert.equal(session.excludedCriteriaIds.includes('c1_comp'), false);
  assert.ok(toasts.some(t => /Au moins un critère/.test(t)));

  // Les lignes non évaluées ont la classe qo-excluded-row et leurs boutons de descripteurs sont désactivés
  const matrixRows = byId.get('sgMatrixBody').children;
  assert.equal(matrixRows[0].className.includes('qo-excluded-row'), false);
  assert.equal(matrixRows[1].className.includes('qo-excluded-row'), true);
  assert.equal(matrixRows[2].className.includes('qo-excluded-row'), true);
  assert.equal(matrixRows[1].children[1].children[0].disabled, true);

  // Cocher 1 seul critère (c1_comp = B) donne directement une cote finale B (80%)
  session.studentDrafts.s1.checked = ['c1_comp_B_0'];
  const portraitRes = ctx.computeObservableResult(
    session.studentDrafts.s1.checked,
    null,
    mathCriteria,
    false,
    ctx.buildStudentObsOptions(session, mathC1, '4')
  );
  assert.equal(portraitRes.hasFinalGrade, true);
  assert.equal(portraitRes.isComplete, true);
  assert.equal(portraitRes.requiredCriteriaCount, 1);
  assert.equal(portraitRes.code, 'B');
  assert.equal(portraitRes.pct, 80);

  // 2) Mode pondéré : les pondérations se rééquilibrent à 100 / 0 / 0, puis 50 / 50 / 0, puis 40 / 40 / 20
  session.obsMode = 'weighted';
  session.criteriaWeights = null;
  ctx.renderQuickObsView();
  assert.deepEqual(JSON.parse(JSON.stringify(session.criteriaWeights)), { c1_comp: 100, c1_mob: 0, c1_traces: 0 });
  const weightedSingleRes = ctx.computeObservableResult(
    ['c1_comp_B_0'],
    null,
    mathCriteria,
    false,
    ctx.buildStudentObsOptions(session, mathC1, '4')
  );
  assert.equal(weightedSingleRes.hasFinalGrade, true);
  assert.equal(weightedSingleRes.isComplete, true);
  assert.equal(weightedSingleRes.requiredCriteriaCount, 1);
  assert.equal(weightedSingleRes.pct, 80);

  // Même sans excludedCriteriaIds, des poids 100 / 0 / 0 doivent valider 1 seul critère
  const zeroWeightOnlyRes = ctx.computeObservableResult(
    ['c1_comp_A_0'],
    null,
    mathCriteria,
    false,
    { obsMode: 'weighted', criteriaWeights: { c1_comp: 100, c1_mob: 0, c1_traces: 0 }, subjectId: 'math_resoudre', cycle: 2 }
  );
  assert.equal(zeroWeightOnlyRes.hasFinalGrade, true);
  assert.equal(zeroWeightOnlyRes.requiredCriteriaCount, 1);
  assert.equal(zeroWeightOnlyRes.pct, 100);

  // Réactiver c1_mob -> 50 / 50 / 0, puis c1_traces -> 40 / 40 / 20
  findSwitches().find(sw => sw.dataset.critToggle === 'c1_mob').click();
  assert.deepEqual(JSON.parse(JSON.stringify(session.criteriaWeights)), { c1_comp: 50, c1_mob: 50, c1_traces: 0 });
  findSwitches().find(sw => sw.dataset.critToggle === 'c1_traces').click();
  assert.deepEqual(JSON.parse(JSON.stringify(session.criteriaWeights)), { c1_comp: 40, c1_mob: 40, c1_traces: 20 });

  // 3) Mode grille personnelle : exclure 2 critères sur 3 met le critère restant à 100 % sans dérive d'arrondi
  const customRubric = ctx.createDefaultCustomRubric();
  const customSingleRes = ctx.computeObservableResult(
    ['custom_c1_C_0'],
    null,
    customRubric.criteria,
    false,
    { obsMode: 'custom', customRubric, excludedCriteriaIds: ['custom_c2', 'custom_c3'] }
  );
  assert.equal(customSingleRes.hasFinalGrade, true);
  assert.equal(customSingleRes.requiredCriteriaCount, 1);
  assert.equal(customSingleRes.rawWeightedPct, 60);
  assert.equal(customSingleRes.pct, 60);

  // 4) Enregistrement au carnet : enregistre la note (80) et excludedCriteriaIds sur l'évaluation et le scoreMeta
  findSwitches().find(sw => sw.dataset.critToggle === 'c1_mob').click();
  findSwitches().find(sw => sw.dataset.critToggle === 'c1_traces').click();
  session.studentDrafts.s1.checked = ['c1_comp_B_0', 'c1_mob_D_0']; // c1_mob doit être ignoré et filtré
  ctx.commitObservationSessionToGradebook();
  const savedAsg = ctx.appState.terms['1'].subjectData.math_resoudre.assignments[0];
  const savedRec = ctx.appState.terms['1'].subjectData.math_resoudre.studentRecords.s1;
  assert.ok(savedAsg, 'L’évaluation doit être enregistrée');
  assert.deepEqual(JSON.parse(JSON.stringify(savedAsg.excludedCriteriaIds)), ['c1_mob', 'c1_traces']);
  assert.equal(savedRec.scores[savedAsg.id], 80);
  assert.deepEqual(JSON.parse(JSON.stringify(savedRec.scoreMeta[savedAsg.id].checked)), ['c1_comp_B_0']);
  assert.deepEqual(JSON.parse(JSON.stringify(savedRec.scoreMeta[savedAsg.id].excludedCriteriaIds)), ['c1_mob', 'c1_traces']);

  // 5) Impression : n'affiche que le critère évalué (c1_comp) et pas "(provisoire)"
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'impression.js'), 'utf8'), ctx);
  const printHtml = ctx.renderObservablePrintPage(mathC1, savedAsg, students[0], false, '1');
  assert.match(printHtml, /Compréhension/);
  assert.doesNotMatch(printHtml, /Mobilisation/);
  assert.doesNotMatch(printHtml, /Traces/);
  assert.match(printHtml, /B · 80 %/);
  assert.doesNotMatch(printHtml, /provisoire/);
});

test('Sauvegarde intuitive : synchronisation en direct des grilles, auto-enregistrement avant sauvegarde fichier, Ctrl+S et pastilles fiables', () => {
  const byId = new Map();
  const getEl = id => {
    if (!byId.has(id)) byId.set(id, makeMockElement('div', id));
    return byId.get(id);
  };
  [
    'qoTargetLevelsBox', 'prescoRubricNotice', 'firstCycleExplorationNotice',
    'qoToolModeBar', 'qoModeSegment', 'qoModeSubtitle', 'qoInspirationCaption',
    'qoWeightPresetBar', 'qoSubjectBadge', 'sgCurrentStudentName', 'qoBottomStudentName',
    'btnCommitTopLabel', 'qoLiveSyncBadge', 'qoSessionTitleInput', 'qoLinkedPartsBox',
    'qoLinkedParts', 'qoLinkedHint', 'qoStudentGrid', 'qoSideLiveBadge',
    'btnQoResetOverride', 'btnClearCurrentStudentObs', 'sgMajorityExplanation',
    'sgMatrixBody', 'sgMatrixHead', 'qoSelectedTagsCount', 'qoCategoryTabs',
    'qoQuickTags', 'qoActiveStudentTagsStrip', 'qoPreviousWritten', 'qoCommentInput',
    'qoStrengthsInput', 'qoChallengesInput', 'btnQoToggleOptions', 'qoOptionsDrawer',
    'qoOptionsActiveSummary', 'btnQoToggleRoster', 'qoStudentBox', 'qoNavStudentName',
    'qoNavStudentMeta', 'qoNavStudentStatus', 'qoEvaluatedCounter', 'qoProgressFill',
    'btnQoPrevStudent', 'btnQoNextStudent', 'btnQoToggleSidePanel', 'qoSidePanelBody',
    'qoSideOptionalHint', 'qoSideSummaryPill'
  ].forEach(getEl);

  const mathCriteria = [
    { id: 'c1_comp', title: '1. Compréhension', cells: { A: ['A1'], B: ['B1'], C: ['C1'], D: ['D1'], E: ['E1'] } }
  ];
  const mathC1 = {
    id: 'math_resoudre',
    fullName: 'Mathématiques — Résoudre (C1)',
    shortName: 'Math. C1',
    group: 'maths',
    singleResult: false,
    criteria: mathCriteria
  };
  const students = [{ id: 's1', name: 'Léo', gradeLevel: '4' }];
  const toasts = [];
  const ctx = vm.createContext({
    console,
    window: { setTimeout: () => 0, clearTimeout: () => {}, localStorage: { getItem: () => null, setItem: () => {} } },
    ALL_SUBJECTS_CONFIG: [mathC1],
    SUBJECTS_CONFIG: [mathC1],
    CYCLE_RUBRIC_UNAVAILABLE_MESSAGES: {},
    OWN: Object.prototype.hasOwnProperty,
    isRecord: value => value !== null && typeof value === 'object' && !Array.isArray(value),
    isSafeImportedId: id => /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(String(id || '')),
    showToast: msg => toasts.push(msg),
    notifyUpdate: () => {},
    scheduleAppStateSave: () => { ctx.syncLiveObservationEdits(); },
    renderAll: () => {},
    rebalanceWeightsTo100: () => {},
    getAssignmentTargetLevels: s => (Array.isArray(s && s.targetLevels) ? s.targetLevels : []),
    getCurrentObservationSessionSnapshot: s => {
      const clone = JSON.parse(JSON.stringify(s || null));
      if (clone && typeof clone === 'object') delete clone.savedDraftSnapshot;
      return JSON.stringify(clone);
    },
    getPresentStudentLevels: () => ['4'],
    isAssignmentForStudent: () => true,
    getVisibleSubjectsForContext: list => list,
    getSubjectContextDisplay: sub => ({ partLabel: sub.shortName }),
    getSubjectDisplayConfig: sub => sub,
    getObservationCriteria: () => mathCriteria,
    getCriteriaForGradeLevel: () => mathCriteria,
    toggleSingleChoiceInRow: (arr, prefix, key) => arr.includes(key) ? arr.filter(k => k !== key) : [...arr.filter(k => !k.startsWith(prefix + '_')), key],
    restoreRubricFocus: () => {},
    getActiveTermData: () => ctx.appState.terms['1'],
    document: {
      activeElement: null,
      createElement: tag => makeMockElement(tag),
      createTextNode: text => ({ textContent: text }),
      getElementById: id => byId.get(id) || null,
      querySelectorAll: () => []
    }
  });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'constantes.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'groupes.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'calculs.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'ui-grilles.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'ui-observations.js'), 'utf8'), ctx);

  // 1) Nouvelle évaluation sans nom + clic sur Sauvegarder tout en haut -> auto-enregistrée au carnet sans perte
  const newSession = ctx.createBlankObsSession(students);
  newSession.studentDrafts.s1.checked = ['c1_comp_B_0'];
  ctx.appState = {
    activeGroupId: 'g1',
    groups: [{ id: 'g1', name: '401', subjectIds: ['math_resoudre'] }],
    activeTerm: '1',
    activeSubjectId: 'math_resoudre',
    activeView: 'viewQuickObs',
    selectedStudentId: 's1',
    activeTagCategoryId: 'autonomie',
    tagCategorySubjectId: 'math_resoudre',
    students,
    terms: {
      '1': {
        subjectData: {
          math_resoudre: {
            assignments: [],
            customRubrics: [],
            currentObsSession: newSession,
            studentRecords: { s1: { scores: {}, scoreMeta: {} } }
          }
        },
        observations: []
      }
    }
  };
  ctx.observationDraftBaseline = '{}';

  const committedBeforeSave = ctx.ensureActiveObservationCommittedBeforeFileSave();
  assert.equal(committedBeforeSave, true);
  const subData = ctx.appState.terms['1'].subjectData.math_resoudre;
  assert.equal(subData.assignments.length, 1, 'La nouvelle évaluation doit être créée au carnet avant la sauvegarde fichier');
  const createdAsg = subData.assignments[0];
  assert.match(createdAsg.title, /^Évaluation/);
  assert.equal(subData.studentRecords.s1.scores[createdAsg.id], 80);
  assert.equal(newSession.editingAssignmentId, createdAsg.id, 'La session passe en mode synchronisation en direct');
  assert.equal(byId.get('qoLiveSyncBadge').classList.contains('hidden'), false);
  assert.match(byId.get('btnCommitTopLabel').textContent, /^Terminer/);

  // 2) Modification d'une évaluation existante -> synchronisée en direct dans le carnet dès le clic
  newSession.title = 'Atelier fractions';
  newSession.studentDrafts.s1.checked = ['c1_comp_A_0'];
  newSession.studentDrafts.s1.comment = 'Très belle démarche autonome.';
  ctx.syncLiveObservationEdits();
  assert.equal(createdAsg.title, 'Atelier fractions');
  assert.equal(subData.studentRecords.s1.scores[createdAsg.id], 95);
  assert.equal(subData.studentRecords.s1.scoreMeta[createdAsg.id].comment, 'Très belle démarche autonome.');

  // 3) Pastille #fileSyncStatus : nom du fichier lié en mode Auto, Lecture seule -> Autoriser la sauvegarde, jamais vert si brouillon ouvert
  const unlinkBtn = makeMockElement('button', 'btnUnlinkJSON');
  const noticeEl = makeMockElement('p', 'backupEncryptionNotice');
  const indicatorEl = makeMockElement('button', 'fileSyncStatus');
  let pendingDraft = false;
  const saveCtx = vm.createContext({
    activeFileHandle: { name: 'MonCarnet2026.json' },
    activeFileWritable: true,
    activeBackupEncryption: null,
    carnetIsSaved: true,
    lastSavedFileSnapshot: 'snap_1',
    getBackupSnapshot: () => 'snap_1',
    hasUncommittedObservationDraft: () => pendingDraft,
    document: {
      getElementById: id => ({ btnUnlinkJSON: unlinkBtn, backupEncryptionNotice: noticeEl, fileSyncStatus: indicatorEl })[id] || null
    }
  });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'sauvegarde-modele.js'), 'utf8'), saveCtx);

  saveCtx.setFileSyncStatus('saved', 'Fichier lié : MonCarnet2026.json');
  assert.equal(indicatorEl.textContent, 'Auto · MonCarnet2026');
  assert.equal(indicatorEl.dataset.pillTone, 'ok');

  pendingDraft = true;
  saveCtx.setFileSyncStatus('saved', 'Fichier lié : MonCarnet2026.json');
  assert.equal(indicatorEl.textContent, 'À sauvegarder');
  assert.equal(indicatorEl.dataset.pillTone, 'warn', 'Ne doit jamais passer au vert si une grille ouverte n’est pas intégrée');

  pendingDraft = false;
  saveCtx.activeFileWritable = false;
  saveCtx.setFileSyncStatus('pending', 'Lecture seule');
  assert.equal(indicatorEl.textContent, 'Autoriser la sauvegarde');
  assert.equal(indicatorEl.dataset.pillTone, 'warn');

  // 4) Raccourci Ctrl+S et sauvegarde directe 1 clic sur fichier lié même en lecture seule
  const eventsSrc = fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'demarrage-evenements.js'), 'utf8');
  assert.match(eventsSrc, /ensureActiveObservationCommittedBeforeFileSave/);
  assert.match(eventsSrc, /if \(activeFileHandle && !fileWriteBlocked\)/);
  assert.match(eventsSrc, /if \(mod && key === 's' && !e\.altKey\)/);
});


