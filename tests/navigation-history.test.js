const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function setup() {
  const listeners = {};
  const entries = [{ state: null, url: 'https://example.test/' }];
  let currentIndex = 0;
  const browserHistory = {
    get state() {
      return entries[currentIndex].state;
    },
    replaceState(state, title, url) {
      entries[currentIndex] = { state, url };
    },
    pushState(state, title, url) {
      entries.splice(currentIndex + 1);
      entries.push({ state, url });
      currentIndex += 1;
    },
    go(delta) {
      currentIndex += delta;
      const listener = listeners.popstate;
      if (listener) listener({ state: entries[currentIndex].state });
    }
  };
  const context = vm.createContext({
    appState: {
      activeView: 'viewGradebook',
      activeSubjectId: 'math',
      activeTerm: '1',
      selectedStudentId: null,
      terms: { 1: { subjectData: {} } }
    },
    history: { undo: [], redo: [], last: null },
    landingPortalRequested: false,
    isReducedMotionEnabled: () => true,
    window: {
      history: browserHistory,
      location: { href: 'https://example.test/' },
      addEventListener(name, listener) {
        listeners[name] = listener;
      },
      scrollTo() {}
    }
  });
  const source = fs.readFileSync(
    path.join(__dirname, '..', 'carnet-test', 'js', 'etat-session.js'),
    'utf8'
  );
  vm.runInContext(source, context);
  vm.runInContext('renderAll = syncAppNavigationHistory;', context);
  return { context, entries, browserHistory };
}

test('les boutons précédent/suivant restaurent les vues de l’application', () => {
  const { context, entries, browserHistory } = setup();

  context.syncAppNavigationHistory();
  assert.equal(entries.length, 1);
  assert.equal(browserHistory.state.carnetNotesNavigation.view, 'viewGradebook');

  context.navigateToView('viewStudents');
  assert.equal(entries.length, 2);
  assert.equal(context.appState.activeView, 'viewStudents');
  assert.equal(entries[1].url, entries[0].url);

  browserHistory.go(-1);
  assert.equal(context.appState.activeView, 'viewGradebook');

  browserHistory.go(1);
  assert.equal(context.appState.activeView, 'viewStudents');
  assert.equal(entries.length, 2);
});

test('la navigation conserve l’état d’accueil distinct du tableau de bord', () => {
  const { context, browserHistory } = setup();

  context.syncAppNavigationHistory();
  context.navigateToView('viewHome', () => {
    context.landingPortalRequested = true;
  });

  assert.equal(browserHistory.state.carnetNotesNavigation.view, 'viewHome');
  assert.equal(browserHistory.state.carnetNotesNavigation.landingPortal, true);

  browserHistory.go(-1);
  assert.equal(context.appState.activeView, 'viewGradebook');
  assert.equal(context.landingPortalRequested, false);

  browserHistory.go(1);
  assert.equal(context.appState.activeView, 'viewHome');
  assert.equal(context.landingPortalRequested, true);
});
