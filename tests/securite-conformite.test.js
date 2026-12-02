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
