    (function initializeThemeHint() {
      window.isReducedMotionEnabled = function isReducedMotionEnabled() {
        return false;
      };
      try {
        const raw = localStorage.getItem('carnet_notes_prefs_2026_v1');
        const prefs = raw ? JSON.parse(raw) : null;
        const root = document.documentElement;
        root.setAttribute('data-palette', 'ocean');
        root.classList.remove('theme-dark', 'reduce-motion');
        if (prefs && ['xs', 'sm', 'lg', 'xl'].indexOf(prefs.textSize) !== -1) {
          root.classList.add(`ts-${prefs.textSize}`);
        }
      } catch (error) {
        console.warn('Impossible de lire les préférences initiales.', error);
      }

      // Réactivité immédiate sur l'écran d'accueil pendant le chargement des scripts différés.
      window.__carnetReady = false;
      window.__carnetPendingClickId = null;
      window.__carnetPendingImportFile = null;

      const setEarlyUpdatesOpen = open => {
        const toggle = document.getElementById('homeUpdatesToggle');
        const panel = document.getElementById('homeUpdatesPanel');
        const card = document.getElementById('homeUpdatesCard');
        if (!toggle || !panel) return;
        toggle.setAttribute('aria-expanded', String(!!open));
        panel.setAttribute('aria-hidden', String(!open));
        if ('inert' in panel) panel.inert = !open;
        panel.classList.toggle('is-open', !!open);
        if (card) card.classList.toggle('is-open', !!open);
      };

      const setEarlyDemoOpen = open => {
        const toggle = document.getElementById('homeDemoToggle');
        const panel = document.getElementById('homeDemoPanel');
        if (!toggle || !panel) return;
        toggle.setAttribute('aria-expanded', String(!!open));
        panel.setAttribute('aria-hidden', String(!open));
        if ('inert' in panel) panel.inert = !open;
        panel.classList.toggle('is-open', !!open);
        panel.style.height = open ? 'auto' : '0px';
      };

      const openEarlyPrivacy = () => {
        const dialog = document.getElementById('privacyPolicyDialog');
        if (!dialog || typeof dialog.showModal !== 'function') return;
        const frame = dialog.querySelector('iframe');
        if (frame && !frame.getAttribute('src') && frame.dataset && frame.dataset.src) {
          frame.src = frame.dataset.src;
        }
        if (!dialog.open) dialog.showModal();
      };

      const handleEarlyClick = event => {
        if (window.__carnetReady) {
          cleanupEarlyListeners();
          return;
        }
        const target = event.target instanceof Element ? event.target : null;
        if (!target) return;

        if (target.id === 'homeUpdatesPanel') {
          setEarlyUpdatesOpen(false);
          return;
        }
        const btn = target.closest('button');
        if (!btn) return;

        if (btn.id === 'homeUpdatesToggle') {
          const open = btn.getAttribute('aria-expanded') !== 'true';
          if (open) setEarlyDemoOpen(false);
          setEarlyUpdatesOpen(open);
          return;
        }
        if (btn.id === 'homeUpdatesClose') {
          setEarlyUpdatesOpen(false);
          return;
        }
        if (btn.id === 'homeDemoToggle') {
          const open = btn.getAttribute('aria-expanded') !== 'true';
          if (open) setEarlyUpdatesOpen(false);
          setEarlyDemoOpen(open);
          return;
        }
        if (btn.id === 'homeBtnPrivacy' || btn.id === 'btnPrivacyPolicy') {
          openEarlyPrivacy();
          return;
        }
        if (btn.id === 'btnClosePrivacyPolicy') {
          const dialog = document.getElementById('privacyPolicyDialog');
          if (dialog && dialog.open) dialog.close();
          return;
        }
        if (btn.id === 'homeLoadBtn') {
          const input = document.getElementById('inputImportJSON');
          if (input) {
            input.click();
            return;
          }
        }
        if (['homeCreateBtn', 'homeDemoLaunch', 'homeBtnErikaGuide'].includes(btn.id)) {
          document.querySelectorAll('.is-boot-pending').forEach(el => {
            el.classList.remove('is-boot-pending');
            el.removeAttribute('aria-busy');
          });
          window.__carnetPendingClickId = btn.id;
          btn.classList.add('is-boot-pending');
          btn.setAttribute('aria-busy', 'true');
        }
      };

      const handleEarlyChange = event => {
        if (window.__carnetReady) {
          cleanupEarlyListeners();
          return;
        }
        const input = event.target;
        if (input && input.id === 'inputImportJSON' && input.files && input.files[0]) {
          window.__carnetPendingImportFile = input.files[0];
        }
      };

      const handleEarlyKeydown = event => {
        if (window.__carnetReady) {
          cleanupEarlyListeners();
          return;
        }
        if (event.key === 'Escape') {
          setEarlyUpdatesOpen(false);
        }
      };

      const cleanupEarlyListeners = () => {
        document.removeEventListener('click', handleEarlyClick, true);
        document.removeEventListener('change', handleEarlyChange, true);
        document.removeEventListener('keydown', handleEarlyKeydown, true);
      };

      window.__carnetCleanupEarlyBoot = cleanupEarlyListeners;
      if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
        document.addEventListener('click', handleEarlyClick, true);
        document.addEventListener('change', handleEarlyChange, true);
        document.addEventListener('keydown', handleEarlyKeydown, true);
      }
    }());
