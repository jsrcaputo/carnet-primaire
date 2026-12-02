const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

test('Conformité sécurité : CSP stricte, zéro page brouillon exposée et fichiers standards présents', () => {
  const pages = [
    'index.html',
    'politique-confidentialite.html',
    'securite.html',
    'mentions-legales.html'
  ];

  for (const page of pages) {
    const html = fs.readFileSync(path.join(ROOT, page), 'utf8');
    assert.match(html, /<meta[^>]+name="referrer"[^>]+content="no-referrer"/, `${page} doit imposer referrer="no-referrer"`);
    assert.match(html, /connect-src 'none'/, `${page} doit bloquer toute requête sortante (connect-src 'none')`);
    assert.match(html, /object-src 'none'/, `${page} doit bloquer les plugins/objets (object-src 'none')`);
    assert.match(html, /form-action 'none'/, `${page} doit bloquer les soumissions HTTP (form-action 'none')`);
  }

  // Page de maquette interne retirée des dépôts publiés
  assert.equal(fs.existsSync(path.join(ROOT, 'logos-propositions.html')), false, 'logos-propositions.html ne doit plus être publié');

  // Fichiers standards de sécurité (GitHub & RFC 9116)
  const securityMd = fs.readFileSync(path.join(ROOT, 'SECURITY.md'), 'utf8');
  assert.match(securityMd, /support@carnetdenotes\.ca/);
  assert.match(securityMd, /v2026\.12/);

  const securityTxt = fs.readFileSync(path.join(ROOT, '.well-known', 'security.txt'), 'utf8');
  assert.match(securityTxt, /^Contact:\s*mailto:support@carnetdenotes\.ca$/m);
  assert.match(securityTxt, /^Policy:\s*https:\/\/carnetdenotes\.ca\/securite\.html$/m);
  assert.match(securityTxt, /^Expires:\s*\d{4}-\d{2}-\d{2}T/m);

  const pagesConfig = fs.readFileSync(path.join(ROOT, '_config.yml'), 'utf8');
  assert.match(pagesConfig, /\.well-known/, '_config.yml doit inclure .well-known pour GitHub Pages');
});

test('Conformité documentaire : cohérence README, liens croisés et Excel en écriture seule', () => {
  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const privacyHtml = fs.readFileSync(path.join(ROOT, 'politique-confidentialite.html'), 'utf8');
  const securityHtml = fs.readFileSync(path.join(ROOT, 'securite.html'), 'utf8');
  const legalHtml = fs.readFileSync(path.join(ROOT, 'mentions-legales.html'), 'utf8');
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');

  // Liens découvrables entre accueil et pages de conformité
  assert.match(indexHtml, /href="securite\.html"/);
  assert.match(privacyHtml, /href="securite\.html"/);
  assert.match(privacyHtml, /href="mentions-legales\.html"/);
  assert.match(securityHtml, /href="politique-confidentialite\.html"/);
  assert.match(securityHtml, /href="mentions-legales\.html"/);
  assert.match(legalHtml, /href="politique-confidentialite\.html"/);
  assert.match(legalHtml, /href="securite\.html"/);

  // Informations clés de conformité et neutralité (aucune mention de CSS)
  assert.match(privacyHtml, /Loi 25/);
  assert.match(privacyHtml, /LPRPDE/);
  assert.match(privacyHtml, /GitHub Pages/);
  assert.match(securityHtml, /XLSX\.read/);
  assert.match(securityHtml, /SSO/);
  assert.match(legalHtml, /organisations éducatives/i);

  for (const [name, content] of [
    ['politique-confidentialite.html', privacyHtml],
    ['securite.html', securityHtml],
    ['mentions-legales.html', legalHtml]
  ]) {
    assert.doesNotMatch(content, /centres? de services scolaires?|\(CSS\)|\bdu CSS\b|\bCSSMB\b/i, `${name} ne doit contenir aucune mention d’un CSS`);
  }

  // Aucune contradiction héritée dans README.md
  assert.doesNotMatch(readme, /bibliothèque chargée sur Internet/i);
  assert.doesNotMatch(readme, /connexion Internet est nécessaire pour charger/i);

  // Garantie technique : aucune lecture de fichier Excel externe (XLSX.read) dans les scripts JS
  const jsDir = path.join(ROOT, 'carnet-test', 'js');
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : (entry.name.endsWith('.js') ? [full] : []);
  });
  for (const file of walk(jsDir)) {
    const src = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(src, /\bXLSX\.read(?:File)?\s*\(/, `${path.basename(file)} ne doit jamais appeler XLSX.read`);
  }
});

test('Conformité droits d’auteur, licences open source, échelles verbatim et banque préscolaire originale', () => {
  const vm = require('node:vm');
  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const legalHtml = fs.readFileSync(path.join(ROOT, 'mentions-legales.html'), 'utf8');
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  const echellesSrc = fs.readFileSync(path.join(ROOT, 'echelles-niveaux.js'), 'utf8');
  const uiBulletin = fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'ui-bulletin.js'), 'utf8');
  const impression = fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'impression.js'), 'utf8');
  const exportExcel = fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'export-excel.js'), 'utf8');
  const licencesTxt = fs.readFileSync(path.join(ROOT, 'licences-tierces.txt'), 'utf8');

  // 1) Mentions légales et licences open source découvrables et complètes
  assert.match(indexHtml, /href="mentions-legales\.html"/);
  assert.match(legalHtml, /href="licences-tierces\.txt"/);
  assert.match(legalHtml, /© Gouvernement du Québec/);
  assert.match(legalHtml, /ni affilié|non-affiliation/i);
  assert.match(licencesTxt, /Apache License[\s\S]*Version 2\.0, January 2004/);
  assert.match(licencesTxt, /MIT LICENSE/);
  for (const pkg of ['SheetJS', 'xlsx-js-style', 'xlsx-populate', 'JSZip', 'Lodash', 'Tailwind CSS']) {
    assert.match(licencesTxt, new RegExp(pkg), `licences-tierces.txt doit créditer ${pkg}`);
  }

  // 2) Maintien intégral du verbatim des échelles (12 compétences, 100 échelons) + attribution © Gouvernement du Québec
  for (const [label, content] of [
    ['echelles-niveaux.js', echellesSrc],
    ['ui-bulletin.js', uiBulletin],
    ['impression.js', impression],
    ['export-excel.js', exportExcel]
  ]) {
    assert.match(content, /© Gouvernement du Québec/, `${label} doit mentionner © Gouvernement du Québec`);
  }
  const scaleCtx = { window: {} };
  vm.runInNewContext(echellesSrc, scaleCtx);
  const scaleKeys = Object.keys(scaleCtx.window.ECHELLES_PRIMAIRE || {});
  assert.equal(scaleKeys.length, 12, 'ECHELLES_PRIMAIRE doit conserver les 12 compétences');
  const totalLevels = scaleKeys.reduce((sum, k) => sum + scaleCtx.window.ECHELLES_PRIMAIRE[k].echelons.length, 0);
  assert.equal(totalLevels, 100, 'ECHELLES_PRIMAIRE doit conserver les 100 échelons verbatim');

  // 3) Zéro mention de CSS dans l’application, les pages HTML et le README
  const forbiddenCssPattern = /centres? de services scolaires?|\(CSS\)|\bdu CSS\b|\bvotre CSS\b|\bCSSMB\b|\bCSSDD\b|\bCSSDM\b|\bCSSPO\b|csaffluents|Orée-du-Parc|cssmbUrl/i;
  for (const [name, content] of [
    ['index.html', indexHtml],
    ['README.md', readme]
  ]) {
    assert.doesNotMatch(content, forbiddenCssPattern, `${name} ne doit contenir aucune mention ni URL de CSS`);
  }
  const jsDir = path.join(ROOT, 'carnet-test', 'js');
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : (entry.name.endsWith('.js') ? [full] : []);
  });
  for (const file of walk(jsDir)) {
    const src = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(src, forbiddenCssPattern, `${path.relative(ROOT, file)} ne doit contenir aucune mention ni URL de CSS`);
  }

  // 4) Banque préscolaire originale : 5 domaines × 12 paires, indices de synthèse valides et personnalisation féminine/masculine propre
  const bankCtx = {
    ALL_SUBJECTS_CONFIG: [
      { id: 'presco_c1', shortName: 'Physique et moteur — Accroître son développement physique et moteur' },
      { id: 'presco_c2', shortName: 'Affectif — Construire sa conscience de soi' },
      { id: 'presco_c3', shortName: 'Social — Vivre des relations harmonieuses avec les autres' },
      { id: 'presco_c4', shortName: 'Langagier — Communiquer à l’oral et à l’écrit' },
      { id: 'presco_c5', shortName: 'Cognitif — Découvrir le monde qui l’entoure' }
    ],
    COMMENT_BANK_CATEGORIES: [],
    getEffectiveGradeLevel: () => 'P',
    getStudentCycle: () => 'P',
    getPrimaryCommentSubjectKey: () => 'autres'
  };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'pedagogie', 'banque-commentaires.js'), 'utf8'), bankCtx);
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'carnet-test', 'js', 'commentaires.js'), 'utf8'), bankCtx);
  const obs = vm.runInContext('PRESCHOOL_COMMENT_OBSERVATIONS', bankCtx);
  const syn = vm.runInContext('PRESCHOOL_SYNTHESIS_OBSERVATIONS', bankCtx);
  for (const domainId of ['presco_c1', 'presco_c2', 'presco_c3', 'presco_c4', 'presco_c5']) {
    assert.equal(obs[domainId].length, 12, `${domainId} doit compter 12 paires originales`);
    assert.equal(syn[domainId].length, 3, `${domainId} doit définir 3 indices de synthèse`);
    for (const idx of syn[domainId]) {
      assert.ok(idx >= 0 && idx < obs[domainId].length, `Indice de synthèse ${idx} hors bornes pour ${domainId}`);
    }
    for (const [prog, defi] of obs[domainId]) {
      assert.match(prog, /^L’élève /, `Progrès doit commencer par "L’élève " : ${prog}`);
      assert.match(defi, /^Il /, `Défi doit commencer par "Il " : ${defi}`);
      const fem = bankCtx.personalizeScaleSentences([prog, defi], { firstName: 'Éva' }, 'prenom_elle');
      assert.match(fem, /^Éva /);
      assert.doesNotMatch(fem, /\b[Ii]l\b/, `Aucun pronom masculin résiduel en mode féminin : ${fem}`);
    }
  }
});

