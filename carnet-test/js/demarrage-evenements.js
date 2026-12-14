    window.addEventListener('DOMContentLoaded', () => {
      const topScroll = document.getElementById('gradebookTopScroll');
      const gradebookScroll = document.getElementById('gradebookScrollContainer');
      if (topScroll && gradebookScroll) {
        topScroll.addEventListener('scroll', () => {
          if (gradebookScrollAnim) return;
          if (Math.abs(gradebookScroll.scrollLeft - topScroll.scrollLeft) > 0.5) gradebookScroll.scrollLeft = topScroll.scrollLeft;
        });
        gradebookScroll.addEventListener('scroll', updateGradebookTopScroll, { passive: true });
        const bindGradebookArrowRepeat = (buttonId, direction) => {
          const button = document.getElementById(buttonId);
          if (!button) return;
          let repeatDelay = 0;
          let repeatInterval = 0;
          const stop = () => {
            window.clearTimeout(repeatDelay);
            window.clearInterval(repeatInterval);
            repeatDelay = 0;
            repeatInterval = 0;
          };
          button.addEventListener('pointerdown', event => {
            if (event.pointerType === 'mouse' && event.button !== 0) return;
            event.preventRepeat = true;
            button.setPointerCapture?.(event.pointerId);
            scrollGradebookByColumn(direction);
            repeatDelay = window.setTimeout(() => {
              repeatInterval = window.setInterval(() => scrollGradebookByColumn(direction), 160);
            }, 260);
          });
          button.addEventListener('click', event => {
            if (event.detail === 0) scrollGradebookByColumn(direction);
          });
          button.addEventListener('pointerup', stop);
          button.addEventListener('pointercancel', stop);
          button.addEventListener('pointerleave', stop);
        };
        bindGradebookArrowRepeat('gbScrollPrev', -1);
        bindGradebookArrowRepeat('gbScrollNext', 1);
        let arrowFrame = 0;
        window.addEventListener('scroll', () => {
          if (appState.activeView !== 'viewGradebook' || arrowFrame) return;
          arrowFrame = requestAnimationFrame(() => { arrowFrame = 0; positionGradebookArrows(); });
        }, { passive: true });
        if (window.ResizeObserver) {
          const observer = new ResizeObserver(updateGradebookTopScroll);
          observer.observe(gradebookScroll);
          observer.observe(gradebookScroll.querySelector('table'));
        }
        window.addEventListener('resize', updateGradebookTopScroll);

        // Glisser-déplacer libre dans les zones neutres du carnet (façon écran tactile, 2 axes).
        const INTERACTIVE_PAN_SELECTOR = 'input, textarea, select, button, a, label, [contenteditable], .cell-flag-chip, .column-color-popover, .grade-picker, .flag-picker, .mouse-bar';
        let panState = null;
        let suppressPanClick = false;
        const stopGradebookPan = () => {
          if (!panState) return;
          const wasDragging = panState.dragging;
          panState = null;
          document.documentElement.classList.remove('is-gb-panning');
          window.removeEventListener('mousemove', handleGradebookPanMove);
          window.removeEventListener('mouseup', stopGradebookPan);
          window.removeEventListener('blur', stopGradebookPan);
          if (wasDragging) {
            suppressPanClick = true;
            window.setTimeout(() => { suppressPanClick = false; }, 0);
          }
        };
        const handleGradebookPanMove = event => {
          if (!panState) return;
          if (!(event.buttons & 1)) { stopGradebookPan(); return; }
          const dx = event.clientX - panState.startX;
          const dy = event.clientY - panState.startY;
          if (!panState.dragging) {
            if (Math.hypot(dx, dy) < 5) return;
            panState.dragging = true;
            if (typeof gradebookScrollAnim !== 'undefined' && gradebookScrollAnim) {
              cancelAnimationFrame(gradebookScrollAnim.frame);
              gradebookScrollAnim = null;
            }
            document.documentElement.classList.add('is-gb-panning');
          }
          event.preventDefault();
          gradebookScroll.scrollLeft = panState.startScrollLeft - dx;
          window.scrollTo(window.scrollX, Math.max(0, panState.startScrollY - dy));
        };
        gradebookScroll.addEventListener('mousedown', event => {
          if (event.button !== 0 || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
          if (event.target && event.target.closest(INTERACTIVE_PAN_SELECTOR)) return;
          panState = {
            startX: event.clientX,
            startY: event.clientY,
            startScrollLeft: gradebookScroll.scrollLeft,
            startScrollY: window.scrollY,
            dragging: false
          };
          window.addEventListener('mousemove', handleGradebookPanMove, { passive: false });
          window.addEventListener('mouseup', stopGradebookPan);
          window.addEventListener('blur', stopGradebookPan);
        });
        gradebookScroll.addEventListener('click', event => {
          if (!suppressPanClick) return;
          event.preventDefault();
          event.stopPropagation();
          suppressPanClick = false;
        }, true);
      }
      const homePortal = document.getElementById('homePortal');
      const homeDropZone = document.getElementById('homeDropZone');
      const homeDropHint = document.getElementById('homeDropHint');
      const defaultDropHintText = homeDropHint ? homeDropHint.textContent : '';
      let dropZoneDragDepth = 0;

      const setDropHighlight = active => {
        if (homeDropZone) homeDropZone.classList.toggle('is-dragover', active);
        if (homeDropHint) {
          homeDropHint.textContent = active
            ? 'Relâchez le fichier pour charger votre carnet.'
            : defaultDropHintText;
        }
      };

      const bindClick = (id, handler) => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('click', handler);
      };

      bindClick('homeLoadBtn', openJsonFileSmart);
      bindClick('homeCreateBtn', () => openGroupModal('new'));
      bindClick('btnSidebarDashboard', openHomeDashboard);
      bindClick('btnSidebarBrandHome', openHomeDashboard);
      bindClick('btnSidebarWelcomePortal', returnToLandingPortal);
      bindClick('homeBtnReturnDashboard', openHomeDashboard);
      bindClick('homeBtnErikaGuide', () => {
        if (typeof window !== 'undefined' && window.ErikaTour) {
          window.ErikaTour.start('homePortal');
        }
      });
      bindClick('btnErikaGuide', () => {
        if (typeof window !== 'undefined' && window.ErikaTour) {
          const started = window.ErikaTour.start(window.ErikaTour.getCurrentEnv());
          if (!started && typeof showToast === 'function') {
            showToast('Aucun repère particulier à afficher ici.');
          }
        }
      });
      bindClick('dashBtnAddStudents', () => navigateToView('viewStudents'));
      document.querySelectorAll('[data-dash-tab]').forEach(button => {
        button.addEventListener('click', () => {
          if (typeof setDashboardTab === 'function') setDashboardTab(button.dataset.dashTab);
        });
      });
      document.querySelectorAll('[data-dash-followup-mode]').forEach(button => {
        button.addEventListener('click', () => {
          if (typeof setDashboardFollowupMode === 'function') setDashboardFollowupMode(button.dataset.dashFollowupMode);
        });
      });
      document.querySelectorAll('[data-dash-term]').forEach(button => {
        button.setAttribute('aria-pressed', String(button.dataset.dashTerm === String(appState.activeTerm)));
        button.addEventListener('click', () => {
          appState.activeTerm = button.dataset.dashTerm;
          competencyTermSelected = null;
          document.querySelectorAll('[data-dash-term]').forEach(other =>
            other.setAttribute('aria-pressed', String(other.dataset.dashTerm === appState.activeTerm)));
          if (typeof applyPrefs === 'function' && typeof prefs !== 'undefined' && prefs.perTermAccent) applyPrefs();
          renderTermSwitcher();
          renderHomeDashboard();
        });
      });
      const openPrivacyPolicyModal = () => {
        const dialog = document.getElementById('privacyPolicyDialog');
        if (!dialog) return;
        const frame = dialog.querySelector('iframe');
        if (frame && !frame.getAttribute('src') && frame.dataset && frame.dataset.src) {
          frame.src = frame.dataset.src;
        }
        if (!dialog.open) dialog.showModal();
      };
      bindClick('homeBtnPrivacy', openPrivacyPolicyModal);
      bindClick('homeBtnDownloadLegacy', () => document.getElementById('btnDownloadLegacyBrowser')?.click());
      bindClick('homeBtnDeleteLegacy', () => document.getElementById('btnDeleteLegacyBrowser')?.click());

      bindClick('homeDemoToggle', event => {
        const expanded = event.currentTarget.getAttribute('aria-expanded') === 'true';
        if (!expanded) setDemoPanelOpen('homeUpdatesToggle', 'homeUpdatesPanel', false);
        setDemoPanelOpen('homeDemoToggle', 'homeDemoPanel', !expanded);
      });
      const closeHomeUpdatesSheet = (restoreFocus = true) => {
        const toggle = document.getElementById('homeUpdatesToggle');
        if (!toggle || toggle.getAttribute('aria-expanded') !== 'true') return;
        setDemoPanelOpen('homeUpdatesToggle', 'homeUpdatesPanel', false);
        if (restoreFocus && typeof toggle.focus === 'function') {
          toggle.focus({ preventScroll: true });
        }
      };
      bindClick('homeUpdatesToggle', event => {
        const expanded = event.currentTarget.getAttribute('aria-expanded') === 'true';
        if (!expanded) setDemoPanelOpen('homeDemoToggle', 'homeDemoPanel', false);
        setDemoPanelOpen('homeUpdatesToggle', 'homeUpdatesPanel', !expanded);
      });
      bindClick('homeUpdatesClose', () => closeHomeUpdatesSheet(true));
      document.getElementById('homeUpdatesPanel')?.addEventListener('click', event => {
        if (event.target === event.currentTarget) closeHomeUpdatesSheet(true);
      });
      document.addEventListener('keydown', event => {
        if (event.key === 'Escape') closeHomeUpdatesSheet(true);
      });
      bindClick('homeDemoLaunch', () => {
        const checked = document.querySelector('#homeDemoChoices input[type="radio"]:checked');
        if (!checked) {
          showToast('Choisissez d’abord une classe de démonstration.');
          return;
        }
        launchDemoOption(checked.value);
      });

      if (homePortal) {
        homePortal.addEventListener('dragover', event => {
          event.preventDefault();
        });
        homePortal.addEventListener('drop', event => {
          event.preventDefault();
          event.stopPropagation();
          dropZoneDragDepth = 0;
          setDropHighlight(false);
        });
      }
      if (homeDropZone) {
        homeDropZone.addEventListener('dragenter', event => {
          event.preventDefault();
          dropZoneDragDepth += 1;
          setDropHighlight(true);
        });
        homeDropZone.addEventListener('dragover', event => {
          event.preventDefault();
          if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
        });
        homeDropZone.addEventListener('dragleave', event => {
          event.preventDefault();
          dropZoneDragDepth = Math.max(0, dropZoneDragDepth - 1);
          if (dropZoneDragDepth === 0) setDropHighlight(false);
        });
        homeDropZone.addEventListener('drop', event => {
          event.preventDefault();
          event.stopPropagation();
          dropZoneDragDepth = 0;
          setDropHighlight(false);
          loadDroppedJsonFile(event.dataTransfer);
        });
      }
      window.addEventListener('dragover', event => {
        if (!hasActiveGroup()) event.preventDefault();
      });
      window.addEventListener('drop', event => {
        if (!hasActiveGroup()) {
          event.preventDefault();
          dropZoneDragDepth = 0;
          setDropHighlight(false);
        }
      });

      document.getElementById('inputImportJSON').addEventListener('cancel', () => {
        pendingImportSnapshot = null;
      });
      document.getElementById('btnCommitAndLeaveObservation')?.addEventListener('click', () => closeObservationWarning('commit'));
      document.getElementById('btnStayOnObservation').addEventListener('click', () => closeObservationWarning(true));
      document.getElementById('btnLeaveObservation').addEventListener('click', () => closeObservationWarning(false));
      document.getElementById('modalUnsavedObservation').addEventListener('click', event => {
        if (event.target.id === 'modalUnsavedObservation') closeObservationWarning(true);
      });
      document.addEventListener('keydown', event => {
        const modal = document.getElementById('modalUnsavedObservation');
        if (event.key === 'Escape' && modal && !modal.classList.contains('hidden')) {
          closeObservationWarning(true);
        }
      });

      // Term Switcher (Étape 1, 2, 3) & Bulletin global button
      let viewBeforeGlobalReport = 'viewGradebook';
      document.querySelectorAll('.term-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const nextTerm = btn.getAttribute('data-term');
          const nextView = appState.activeView === 'viewGlobalReport'
            ? viewBeforeGlobalReport
            : appState.activeView;
          navigateToView(nextView, () => {
            appState.activeTerm = nextTerm;
            competencyTermSelected = null;
          });
        });
      });

      document.getElementById('btnNavGlobalReport').addEventListener('click', () => {
        navigateToView('viewGlobalReport', () => {
          if (appState.activeView !== 'viewGlobalReport') {
            viewBeforeGlobalReport = appState.activeView === 'viewStudents' ? 'viewStudents' : 'viewGradebook';
          }
        });
      });

      const btnOffWeight = document.getElementById('btnAnnualWeightOfficial');
      if (btnOffWeight) {
        btnOffWeight.addEventListener('click', () => {
          appState.annualWeightMode = 'official';
          notifyUpdate('Pondération officielle MEQ : 20 % · 20 % · 60 %');
          renderGlobalReportView();
        });
      }

      const cycleGlobalStudent = (step) => {
        const orderedStudents = typeof getGlobalReportOrderedStudents === 'function'
          ? getGlobalReportOrderedStudents()
          : appState.students;
        if (!orderedStudents.length) return;
        const idx = orderedStudents.findIndex(s => s.id === appState.selectedStudentId);
        const nextIdx = idx < 0
          ? 0
          : (idx + step + orderedStudents.length) % orderedStudents.length;
        appState.selectedStudentId = orderedStudents[nextIdx].id;
        renderGlobalReportView();
      };
      const btnPrevStu = document.getElementById('btnGrPrevStudent');
      const btnNextStu = document.getElementById('btnGrNextStudent');
      if (btnPrevStu) btnPrevStu.addEventListener('click', () => cycleGlobalStudent(-1));
      if (btnNextStu) btnNextStu.addEventListener('click', () => cycleGlobalStudent(1));
      const grSearchInput = document.getElementById('grStudentSearch');
      if (grSearchInput) {
        grSearchInput.addEventListener('input', () => {
          if (typeof renderGrStudentSelectorOnly === 'function') renderGrStudentSelectorOnly();
          else renderGlobalReportView();
        });
        grSearchInput.addEventListener('keydown', event => {
          if (event.key === 'Escape' && grSearchInput.value) {
            grSearchInput.value = '';
            if (typeof renderGrStudentSelectorOnly === 'function') renderGrStudentSelectorOnly();
          }
        });
      }
      document.addEventListener('keydown', event => {
        if (appState.activeView !== 'viewGlobalReport' || !event.altKey || event.ctrlKey || event.metaKey) return;
        const t = event.target;
        if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
        if (event.key === 'ArrowLeft') {
          event.preventDefault();
          cycleGlobalStudent(-1);
        } else if (event.key === 'ArrowRight') {
          event.preventDefault();
          cycleGlobalStudent(1);
        }
      });
      document.querySelectorAll('[data-gr-student-view]').forEach(button => {
        button.addEventListener('click', () => {
          prefs.summaryStudentListMode = button.getAttribute('data-gr-student-view');
          applyPrefs();
          renderGlobalReportView();
        });
      });
      document.querySelectorAll('[data-qo-student-view]').forEach(button => {
        button.addEventListener('click', () => {
          const rawMode = button.getAttribute('data-qo-student-view');
          const nextMode = rawMode === 'grid' || rawMode === 'table' ? rawMode : 'single';
          prefs.obsStudentListMode = nextMode;
          if (typeof quickObsUiState !== 'undefined') {
            quickObsUiState.rosterOpen = nextMode === 'grid';
          }
          applyPrefs();
          renderQuickObsView();
        });
      });
      document.querySelectorAll('[data-gr-student-sort]').forEach(button => {
        button.addEventListener('click', () => {
          prefs.summaryStudentSort = button.getAttribute('data-gr-student-sort') === 'firstName' ? 'firstName' : 'lastName';
          applyPrefs();
          renderGlobalReportView();
        });
      });

      // Banque & Assistant de commentaires (Modale)
      const modalCb = document.getElementById('modalCommentBank');
      if (modalCb) {
        const applyCbPronounMode = (nextMode) => {
          const sel = document.getElementById('cbPronounSelect');
          const prevMode = sel ? sel.value : 'prenom';
          if (sel) sel.value = nextMode;
          if (typeof syncCommentBankPronounControls === 'function') syncCommentBankPronounControls(nextMode);
          if (activeCommentBankContext) {
            const st = appState.students.find(s => s.id === activeCommentBankContext.studentId);
            if (st) st.pronoun = nextMode;
          }
          if (typeof convertCommentBankTextForPronoun === 'function') {
            convertCommentBankTextForPronoun(prevMode, nextMode);
          }
          renderCommentBankPhrases();
        };
        const computeCbPronounMode = (genderOverride, useNameOverride) => {
          const sel = document.getElementById('cbPronounSelect');
          const cur = sel ? sel.value : 'prenom';
          const gender = genderOverride !== undefined
            ? genderOverride
            : ((cur === 'elle' || cur === 'prenom_elle') ? 'elle' : (cur === 'iel' || cur === 'prenom_iel') ? 'iel' : 'il');
          const useName = useNameOverride !== undefined
            ? Boolean(useNameOverride)
            : (cur === 'prenom' || cur === 'prenom_elle' || cur === 'prenom_iel');
          if (useName) return gender === 'elle' ? 'prenom_elle' : gender === 'iel' ? 'prenom_iel' : 'prenom';
          return gender === 'elle' ? 'elle' : gender === 'iel' ? 'iel' : 'il';
        };
        const showCbInlineConfirm = (message, actions) => {
          const bar = document.getElementById('cbInlineConfirmBar');
          if (!bar) return false;
          bar.replaceChildren();
          const msgSpan = document.createElement('span');
          msgSpan.className = 'cb-inline-confirm-msg';
          msgSpan.textContent = message;
          const btnGroup = document.createElement('div');
          btnGroup.className = 'cb-inline-confirm-actions';
          actions.forEach(action => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `cb-inline-btn${action.tone ? ` is-${action.tone}` : ''}`;
            btn.textContent = action.label;
            btn.addEventListener('click', () => {
              if (typeof hideCommentBankConfirmBar === 'function') hideCommentBankConfirmBar();
              if (typeof action.onClick === 'function') action.onClick();
            });
            btnGroup.appendChild(btn);
          });
          bar.append(msgSpan, btnGroup);
          bar.classList.remove('hidden');
          return true;
        };
        document.getElementById('btnCbClose').addEventListener('click', closeCommentBankModal);
        document.getElementById('btnCbCancel').addEventListener('click', closeCommentBankModal);
        modalCb.addEventListener('click', (ev) => {
          if (ev.target === modalCb) closeCommentBankModal();
        });
        modalCb.querySelectorAll('[data-cb-gender]').forEach(btn => {
          btn.addEventListener('click', () => {
            applyCbPronounMode(computeCbPronounMode(btn.getAttribute('data-cb-gender'), undefined));
          });
        });
        document.getElementById('cbUseFirstName')?.addEventListener('change', (ev) => {
          applyCbPronounMode(computeCbPronounMode(undefined, ev.target.checked));
        });
        document.getElementById('cbPronounSelect').addEventListener('change', (ev) => {
          applyCbPronounMode(ev.target.value);
        });
        document.getElementById('btnCbAutoSynthesize').addEventListener('click', () => {
          if (!activeCommentBankContext) return;
          const mode = document.getElementById('cbPronounSelect').value;
          const synth = synthesizeStudentSubjectComment(
            activeCommentBankContext.termId,
            activeCommentBankContext.subjectId,
            activeCommentBankContext.studentId,
            mode
          );
          if (!synth) {
            showToast('Aucune trace qualitative exploitable pour proposer une ébauche. Cochez des formulations selon vos observations.');
            return;
          }
          const area = document.getElementById('cbTextarea');
          const applySynth = (append) => {
            area.value = append && area.value.trim() ? `${area.value.trim()} ${synth}` : synth;
            updateCommentBankCharCount();
            renderCommentBankPhrases();
            area.focus();
          };
          if (area.value.trim()) {
            showCbInlineConfirm('Le commentaire contient déjà du texte :', [
              { label: 'Remplacer', tone: 'primary', onClick: () => applySynth(false) },
              { label: 'Ajouter à la suite', onClick: () => applySynth(true) },
              { label: 'Annuler' }
            ]);
            return;
          }
          applySynth(false);
        });
        document.getElementById('cbTextarea').addEventListener('input', () => {
          if (typeof hideCommentBankConfirmBar === 'function') hideCommentBankConfirmBar();
          updateCommentBankCharCount();
          renderCommentBankPhrases();
        });
        document.getElementById('btnCbClear').addEventListener('click', () => {
          const area = document.getElementById('cbTextarea');
          if (!area.value.trim()) return;
          showCbInlineConfirm('Effacer tout le commentaire rédigé ?', [
            {
              label: 'Effacer',
              tone: 'danger',
              onClick: () => {
                area.value = '';
                updateCommentBankCharCount();
                renderCommentBankPhrases();
                area.focus();
              }
            },
            { label: 'Annuler' }
          ]);
        });
        document.getElementById('btnCbCopy').addEventListener('click', () => {
          const area = document.getElementById('cbTextarea');
          const done = () => showToast('Commentaire copié dans le presse-papiers');
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(area.value).then(done, () => { area.select(); document.execCommand('copy'); done(); });
          } else {
            area.select();
            document.execCommand('copy');
            done();
          }
        });
        document.getElementById('btnCbSave').addEventListener('click', () => {
          if (!activeCommentBankContext) return;
          const { termId, subjectId, studentId } = activeCommentBankContext;
          const sub = SUBJECTS_CONFIG.find(s => s.id === subjectId);
          const commentText = document.getElementById('cbTextarea').value.trim();
          if (sub && sub.isIlss && typeof getIlssJudgmentRecord === 'function') {
            const st = appState.students.find(s => s.id === studentId);
            if (st) getIlssJudgmentRecord(st, termId, sub.ilssCompetency).comment = commentText;
          } else {
            const rec = appState.terms[termId].subjectData[subjectId].studentRecords[studentId];
            if (rec) rec.comment = commentText;
          }
          closeCommentBankModal();
          notifyUpdate('Commentaire appliqué au carnet');
          renderGradebookView();
          scheduleAppStateSave();
        });
      }

      // Fullscreen
      document.getElementById('btnFullscreen').addEventListener('click', toggleFullscreenOrPopout);
      document.addEventListener('fullscreenchange', () => {
        const lbl = document.getElementById('fullscreenBtnLabel');
        const button = document.getElementById('btnFullscreen');
        if (lbl) {
          lbl.textContent = document.fullscreenElement ? 'Quitter plein écran' : 'Plein écran';
        }
        if (button) {
          button.setAttribute('aria-label', document.fullscreenElement ? 'Quitter le plein écran' : 'Passer en plein écran');
          button.title = document.fullscreenElement ? 'Quitter le plein écran' : 'Basculer en plein écran';
        }
      });

      // Top bar "Élèves" button (toggles the student manager or returns to the gradebook)
      document.getElementById('btnNavStudentsTop').addEventListener('click', () => {
        const canReturn = hasActiveGroup() && appState.students.length > 0;
        navigateToView(appState.activeView === 'viewStudents' && canReturn ? 'viewGradebook' : 'viewStudents');
      });
      const sidebarGroupButton = document.getElementById('btnSidebarGroupMenu');
      const sidebarGroupMenu = document.getElementById('sidebarGroupMenu');
      const closeSidebarGroupMenu = () => {
        sidebarGroupMenu.classList.add('hidden');
        sidebarGroupButton.setAttribute('aria-expanded', 'false');
      };
      sidebarGroupButton.addEventListener('click', () => {
        const open = sidebarGroupMenu.classList.toggle('hidden') === false;
        sidebarGroupButton.setAttribute('aria-expanded', String(open));
      });
      const startNewGroup = () => {
        closeSidebarGroupMenu();
        requestObservationDraftExit(() => {
          appState.activeView = 'viewStudents';
          expandedSubjectGroup = null;
          renderAll();
          openGroupModal('new');
        });
      };
      document.getElementById('btnSidebarNewGroup').addEventListener('click', startNewGroup);
      const groupChoiceButton = document.getElementById('btnSidebarGroupChoice');
      const groupChoiceMenu = document.getElementById('sidebarChoiceMenu');
      if (groupChoiceButton && groupChoiceMenu) {
        const closeGroupChoice = () => {
          groupChoiceMenu.classList.add('hidden');
          groupChoiceButton.setAttribute('aria-expanded', 'false');
        };
        groupChoiceButton.addEventListener('click', () => {
          if (!groupChoiceMenu.classList.contains('hidden')) { closeGroupChoice(); return; }
          groupChoiceMenu.replaceChildren();
          const choices = [...document.querySelectorAll('#headerGroupSelect option')].filter(option => !option.disabled && !option.dataset.action);
          choices.forEach(option => {
            const button = document.createElement('button');
            button.type = 'button';
            button.setAttribute('role', 'menuitemradio');
            button.setAttribute('aria-checked', String(option.value === appState.activeGroupId));
            button.textContent = option.textContent;
            button.addEventListener('click', () => {
              closeGroupChoice();
              groupChoiceButton.focus();
              requestObservationDraftExit(() => switchGroup(option.value));
            });
            groupChoiceMenu.appendChild(button);
          });
          const addAction = (label, action) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.setAttribute('role', 'menuitem');
            button.textContent = label;
            button.addEventListener('click', () => { closeGroupChoice(); action(); });
            groupChoiceMenu.appendChild(button);
          };
          if (hasActiveGroup()) {
            const sep = document.createElement('div');
            sep.className = 'sidebar-choice-sep';
            sep.setAttribute('role', 'separator');
            groupChoiceMenu.appendChild(sep);
            addAction('Modifier ce groupe', () => openGroupModal('edit', appState.activeGroupId));
          }
          addAction('＋ Nouveau groupe', startNewGroup);
          groupChoiceMenu.classList.remove('hidden');
          groupChoiceButton.setAttribute('aria-expanded', 'true');
          const rect = groupChoiceButton.getBoundingClientRect();
          const width = groupChoiceMenu.offsetWidth;
          const height = groupChoiceMenu.offsetHeight;
          const rightFits = rect.right + width + 8 <= window.innerWidth;
          const leftFits = rect.left - width - 8 >= 0;
          const left = rightFits ? rect.right + 8 : leftFits ? rect.left - width - 8 : Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
          const preferredTop = rightFits || leftFits ? rect.top : rect.bottom + 8;
          const top = Math.max(8, Math.min(preferredTop, window.innerHeight - height - 8));
          Object.assign(groupChoiceMenu.style, { left: `${left}px`, top: `${top}px` });
          groupChoiceMenu.querySelector('button').focus();
        });
        document.addEventListener('click', event => {
          if (!groupChoiceMenu.contains(event.target) && !groupChoiceButton.contains(event.target)) closeGroupChoice();
        });
        document.addEventListener('keydown', event => {
          if (event.key === 'Escape' && !groupChoiceMenu.classList.contains('hidden')) {
            closeGroupChoice();
            groupChoiceButton.focus();
          } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key) && groupChoiceMenu.contains(document.activeElement)) {
            event.preventDefault();
            const items = [...groupChoiceMenu.querySelectorAll('button')];
            const index = items.indexOf(document.activeElement);
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
              : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
            items[next].focus();
          }
        });
        window.addEventListener('resize', closeGroupChoice);
      }
      document.addEventListener('click', event => {
        if (!sidebarGroupMenu.contains(event.target) && !sidebarGroupButton.contains(event.target)) closeSidebarGroupMenu();
      });
      document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !sidebarGroupMenu.classList.contains('hidden')) {
          closeSidebarGroupMenu();
          sidebarGroupButton.focus();
        }
      });
      const studentSearchPopover = document.getElementById('studentSearchPopover');
      const btnStudentSearch = document.getElementById('btnStudentSearch');
      const headerStudentSearch = document.getElementById('headerStudentSearch');
      const studentSearchDropdown = document.getElementById('studentSearchDropdown');
      const studentSearchMessage = document.getElementById('studentSearchMessage');
      let studentJumpResults = [];
      let studentJumpActiveIndex = -1;
      let suppressNextSearchFocusOpen = false;
      let ignoreNextSlashTarget = null;
      let ignoreNextSlashUntil = 0;

      function attachSlashShortcutGuard(el) {
        if (!el) return;
        el.addEventListener('beforeinput', event => {
          if (ignoreNextSlashTarget === el && Date.now() <= ignoreNextSlashUntil && event.data === '/') {
            event.preventDefault();
            ignoreNextSlashTarget = null;
          }
        });
        el.addEventListener('input', () => {
          if (ignoreNextSlashTarget === el && Date.now() <= ignoreNextSlashUntil && el.value.endsWith('/')) {
            el.value = el.value.slice(0, -1);
            ignoreNextSlashTarget = null;
          }
        });
      }
      attachSlashShortcutGuard(headerStudentSearch);
      attachSlashShortcutGuard(document.getElementById('studentSearch'));

      function collectAllStudentsForJump() {
        const entries = [];
        appState.groups.forEach(group => {
          if (!group || group.placeholder) return;
          const isActiveGroup = group.id === appState.activeGroupId;
          const students = isActiveGroup
            ? (appState.students || [])
            : ((appState.groupStore[group.id] && appState.groupStore[group.id].students) || []);
          students.forEach(st => {
            if (!st || !st.id) return;
            entries.push({
              studentId: st.id,
              name: st.name || '',
              groupId: group.id,
              groupName: group.name || '',
              isActiveGroup
            });
          });
        });
        return entries;
      }

      function filterStudentsForJump(query) {
        const normQuery = normText(query).trim();
        const tokens = normQuery ? normQuery.split(/\s+/).filter(Boolean) : [];
        const all = collectAllStudentsForJump();

        const scored = [];
        all.forEach(entry => {
          const normName = normText(entry.name);
          const normGroup = normText(entry.groupName);
          const combined = `${normName} ${normGroup}`.trim();
          if (tokens.length && !tokens.every(tok => combined.includes(tok))) return;

          let rank = 3;
          if (!normQuery) {
            rank = 0;
          } else if (normName.startsWith(normQuery)) {
            rank = 0;
          } else if (normName.split(/\s+/).some(part => part.startsWith(normQuery))) {
            rank = 1;
          } else if (tokens.every(tok => normName.includes(tok))) {
            rank = 2;
          }
          scored.push({ entry, rank });
        });

        scored.sort((a, b) => {
          if (a.rank !== b.rank) return a.rank - b.rank;
          if (a.entry.isActiveGroup !== b.entry.isActiveGroup) return a.entry.isActiveGroup ? -1 : 1;
          const byName = a.entry.name.localeCompare(b.entry.name, 'fr', { sensitivity: 'base' });
          if (byName !== 0) return byName;
          return a.entry.groupName.localeCompare(b.entry.groupName, 'fr', { sensitivity: 'base' });
        });

        return scored.slice(0, tokens.length ? 30 : 20).map(item => item.entry);
      }

      function updateStudentJumpActiveOption() {
        if (!studentSearchDropdown) return;
        const buttons = [...studentSearchDropdown.querySelectorAll('.student-search-option')];
        buttons.forEach((btn, idx) => {
          const isActive = idx === studentJumpActiveIndex;
          btn.classList.toggle('is-active', isActive);
          btn.setAttribute('aria-selected', String(isActive));
        });
        if (studentJumpActiveIndex >= 0 && buttons[studentJumpActiveIndex]) {
          headerStudentSearch.setAttribute('aria-activedescendant', buttons[studentJumpActiveIndex].id);
          buttons[studentJumpActiveIndex].scrollIntoView({ block: 'nearest' });
        } else {
          headerStudentSearch.removeAttribute('aria-activedescendant');
        }
      }

      function closeStudentJumpDropdown() {
        if (!studentSearchDropdown) return;
        studentSearchDropdown.classList.add('hidden');
        headerStudentSearch.setAttribute('aria-expanded', 'false');
        headerStudentSearch.removeAttribute('aria-activedescendant');
        studentJumpActiveIndex = -1;
      }

      function jumpToStudentReport(entry) {
        if (!entry || !entry.studentId) return;
        closeStudentJumpDropdown();
        requestObservationDraftExit(() => {
          gbFilter = '';
          headerStudentSearch.value = '';
          studentSearchMessage.textContent = '';
          headerStudentSearch.blur();
          if (entry.groupId !== appState.activeGroupId) {
            switchGroup(entry.groupId);
          }
          competencyPanelOpen = false;
          expandedSubjectGroup = null;
          appState.activeView = 'viewGlobalReport';
          appState.selectedStudentId = entry.studentId;
          renderAll();
          const reducedMotion = isReducedMotionEnabled();
          window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
        });
      }

      function renderStudentJumpDropdown(query) {
        if (!studentSearchDropdown) return;
        const hasAnyStudent = collectAllStudentsForJump().length > 0;
        studentJumpResults = filterStudentsForJump(query);
        studentSearchDropdown.innerHTML = '';
        studentSearchMessage.textContent = '';

        if (!studentJumpResults.length) {
          const empty = document.createElement('div');
          empty.className = 'student-search-empty';
          empty.textContent = hasAnyStudent
            ? 'Aucun élève trouvé dans vos groupes.'
            : 'Aucun élève dans vos groupes.';
          studentSearchDropdown.appendChild(empty);
          studentJumpActiveIndex = -1;
        } else {
          studentJumpResults.forEach((entry, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.role = 'option';
            btn.id = `studentSearchOpt_${idx}`;
            btn.className = 'student-search-option';
            btn.setAttribute('aria-selected', 'false');

            const nameSpan = document.createElement('span');
            nameSpan.className = 'student-search-name';
            nameSpan.textContent = entry.name;

            const groupSpan = document.createElement('span');
            groupSpan.className = 'student-search-group';
            groupSpan.textContent = entry.groupName;

            const destSpan = document.createElement('span');
            destSpan.className = 'student-search-dest';
            destSpan.textContent = '→ Synthèse';

            const rightWrap = document.createElement('span');
            rightWrap.className = 'student-search-meta';
            rightWrap.append(groupSpan, destSpan);

            btn.append(nameSpan, rightWrap);
            btn.addEventListener('mousedown', event => {
              event.preventDefault();
            });
            btn.addEventListener('click', () => {
              jumpToStudentReport(entry);
            });
            studentSearchDropdown.appendChild(btn);
          });
          studentJumpActiveIndex = 0;
        }

        studentSearchDropdown.classList.remove('hidden');
        headerStudentSearch.setAttribute('aria-expanded', 'true');
        updateStudentJumpActiveOption();
      }

      headerStudentSearch.addEventListener('focus', () => {
        if (suppressNextSearchFocusOpen) return;
        renderStudentJumpDropdown(headerStudentSearch.value);
      });
      headerStudentSearch.addEventListener('input', () => {
        renderStudentJumpDropdown(headerStudentSearch.value);
      });
      headerStudentSearch.addEventListener('keydown', event => {
        const isOpen = studentSearchDropdown && !studentSearchDropdown.classList.contains('hidden');
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          if (!isOpen) {
            renderStudentJumpDropdown(headerStudentSearch.value);
            return;
          }
          if (studentJumpResults.length) {
            studentJumpActiveIndex = (studentJumpActiveIndex + 1) % studentJumpResults.length;
            updateStudentJumpActiveOption();
          }
        } else if (event.key === 'ArrowUp') {
          event.preventDefault();
          if (!isOpen) {
            renderStudentJumpDropdown(headerStudentSearch.value);
            return;
          }
          if (studentJumpResults.length) {
            studentJumpActiveIndex = (studentJumpActiveIndex - 1 + studentJumpResults.length) % studentJumpResults.length;
            updateStudentJumpActiveOption();
          }
        } else if (event.key === 'Enter') {
          event.preventDefault();
          event.stopPropagation();
          event.stopImmediatePropagation();
          if (!isOpen && headerStudentSearch.value.trim()) {
            renderStudentJumpDropdown(headerStudentSearch.value);
          }
          const chosen = studentJumpResults.length
            ? studentJumpResults[studentJumpActiveIndex >= 0 ? studentJumpActiveIndex : 0]
            : null;
          if (chosen) {
            suppressNextSearchFocusOpen = true;
            closeStudentJumpDropdown();
            headerStudentSearch.blur();
            window.setTimeout(() => {
              suppressNextSearchFocusOpen = false;
              jumpToStudentReport(chosen);
            }, 0);
          }
        } else if (event.key === 'Escape') {
          if (isOpen) {
            event.preventDefault();
            closeStudentJumpDropdown();
          }
        } else if (event.key === 'Tab') {
          closeStudentJumpDropdown();
        }
      });
      document.addEventListener('click', event => {
        if (studentSearchPopover && !studentSearchPopover.contains(event.target)) {
          closeStudentJumpDropdown();
        }
      });
      if (btnStudentSearch) {
        btnStudentSearch.addEventListener('click', () => {
          const isOpen = studentSearchDropdown && !studentSearchDropdown.classList.contains('hidden');
          if (isOpen && headerStudentSearch.value.trim() && studentJumpResults.length) {
            const chosen = studentJumpResults[studentJumpActiveIndex >= 0 ? studentJumpActiveIndex : 0];
            if (chosen) {
              jumpToStudentReport(chosen);
              return;
            }
          }
          headerStudentSearch.focus({ preventScroll: true });
          renderStudentJumpDropdown(headerStudentSearch.value);
        });
      }
      document.getElementById('btnClearStudentFilter').addEventListener('click', () => {
        gbFilter = '';
        headerStudentSearch.value = '';
        studentSearchMessage.textContent = '';
        renderGradebookView();
        headerStudentSearch.focus({ preventScroll: true });
      });
      document.getElementById('btnOpenStudentsFromEmpty').addEventListener('click', () => {
        if (!hasActiveGroup()) {
          startNewGroup();
        } else if (navigateToView('viewStudents')) {
          document.getElementById('btnOpenAddStudent').click();
        }
      });

      document.getElementById('btnBackToGradebookFromBareme').addEventListener('click', () => {
        navigateToView('viewGradebook');
      });

      // Back to Gradebook button inside Visual Trace panel
      document.getElementById('btnBackToGradebookFromTrace').addEventListener('click', () => {
        navigateToView('viewGradebook');
      });

      const newEvaluationButton = document.getElementById('btnNewEvaluation');
      const newEvaluationChoices = document.getElementById('newEvaluationChoices');
      const closeEvaluationChoices = () => hideNewEvalChoicesPopover();
      newEvaluationButton.addEventListener('click', () => {
        const isOpen = !newEvaluationChoices.classList.contains('hidden') && !newEvaluationChoices.classList.contains('is-closing');
        if (isOpen) {
          closeEvaluationChoices();
          return;
        }
        newEvaluationChoices.classList.remove('is-closing', 'hidden');
        newEvaluationButton.setAttribute('aria-expanded', 'true');
      });
      newEvaluationChoices.addEventListener('click', event => {
        if (event.target.closest('button')) closeEvaluationChoices();
      });
      document.addEventListener('click', event => {
        if (!newEvaluationButton.contains(event.target) && !newEvaluationChoices.contains(event.target)) closeEvaluationChoices();
      });
      document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !newEvaluationChoices.classList.contains('hidden')) {
          closeEvaluationChoices();
          newEvaluationButton.focus();
        }
      });

      document.getElementById('btnAddVisualTraceFromGb').addEventListener('click', () => {
        const currentSub = getCurrentSubjectConfig();
        if (currentSub && currentSub.isIlss) {
          startIlssObservationSession(currentSub);
          return;
        }
        startNewVisualTraceSession();
      });

      // #12 : Prise de note d'observation rapide (3 clics : élève(s) + domaine + Force/Défi + note datée)
      const quickNoteDialog = document.getElementById('quickNoteDialog');
      const openQuickNoteDialog = () => {
        if (!quickNoteDialog) return;
        if (!hasActiveGroup() || !appState.students.length) {
          showToast('Ajoutez d’abord au moins un élève pour consigner une note rapide.');
          return;
        }
        hideNewEvalChoicesPopover();
        const studentsWrap = document.getElementById('quickNoteStudents');
        const subjectSel = document.getElementById('quickNoteSubject');
        const dateIn = document.getElementById('quickNoteDate');
        const textIn = document.getElementById('quickNoteText');
        const visibleSubs = typeof getVisibleSubjectsForContext === 'function'
          ? getVisibleSubjectsForContext(SUBJECTS_CONFIG)
          : SUBJECTS_CONFIG;
        if (subjectSel) {
          subjectSel.replaceChildren();
          visibleSubs.forEach(s => {
            const display = typeof getSubjectContextDisplay === 'function' ? getSubjectContextDisplay(s) : s;
            const opt = document.createElement('option');
            opt.value = s.id;
            opt.textContent = s.prescoOnly
              ? (s.partLabel || s.shortName)
              : (display.partLabel ? `${display.groupLabel || display.shortName} — ${display.partLabel}` : (display.fullName || display.shortName));
            subjectSel.appendChild(opt);
          });
          if (visibleSubs.some(s => s.id === appState.activeSubjectId)) {
            subjectSel.value = appState.activeSubjectId;
          }
        }
        if (studentsWrap) {
          studentsWrap.replaceChildren();
          const defaultStuId = appState.selectedStudentId && appState.students.some(s => s.id === appState.selectedStudentId)
            ? appState.selectedStudentId
            : (appState.students.length === 1 ? appState.students[0].id : null);
          appState.students.forEach(st => {
            const label = document.createElement('label');
            label.className = 'qn-student-chip';
            const cb = document.createElement('input');
            cb.type = 'checkbox';
            cb.value = st.id;
            cb.checked = st.id === defaultStuId;
            const span = document.createElement('span');
            span.textContent = st.name;
            label.append(cb, span);
            studentsWrap.appendChild(label);
          });
        }
        if (dateIn) dateIn.value = new Date().toISOString().slice(0, 10);
        if (textIn) textIn.value = '';
        quickNoteDialog.querySelectorAll('input[name="quickNoteCat"]').forEach(r => {
          r.checked = r.value === 'observation';
        });
        quickNoteDialog.showModal();
        setTimeout(() => textIn?.focus(), 40);
      };
      document.getElementById('btnQuickNoteFromGb')?.addEventListener('click', openQuickNoteDialog);
      document.getElementById('btnDashQuickNote')?.addEventListener('click', openQuickNoteDialog);
      if (quickNoteDialog) {
        document.getElementById('btnCloseQuickNote')?.addEventListener('click', () => quickNoteDialog.close());
        document.getElementById('btnCancelQuickNote')?.addEventListener('click', () => quickNoteDialog.close());
        document.getElementById('btnQuickNoteSelectAll')?.addEventListener('click', () => {
          const inputs = [...quickNoteDialog.querySelectorAll('#quickNoteStudents input[type="checkbox"]')];
          const shouldCheck = inputs.some(i => !i.checked);
          inputs.forEach(i => { i.checked = shouldCheck; });
        });
        document.getElementById('quickNoteForm')?.addEventListener('submit', event => {
          event.preventDefault();
          const stuIds = [...quickNoteDialog.querySelectorAll('#quickNoteStudents input[type="checkbox"]:checked')].map(i => i.value);
          if (!stuIds.length) {
            showToast('Sélectionnez au moins un élève.');
            return;
          }
          const subjectId = document.getElementById('quickNoteSubject')?.value || appState.activeSubjectId;
          const dateVal = document.getElementById('quickNoteDate')?.value || new Date().toISOString().slice(0, 10);
          const category = quickNoteDialog.querySelector('input[name="quickNoteCat"]:checked')?.value || 'observation';
          const textVal = String(document.getElementById('quickNoteText')?.value || '').trim();
          if (!textVal) {
            showToast('Écrivez une courte note d’observation.');
            document.getElementById('quickNoteText')?.focus();
            return;
          }
          const termData = getActiveTermData();
          if (!Array.isArray(termData.observations)) termData.observations = [];
          const subObj = SUBJECTS_CONFIG.find(s => s.id === subjectId);
          const stamp = Date.now();
          stuIds.forEach((stuId, idx) => {
            termData.observations.push({
              id: `qn_${stamp}_${idx}_${stuId}`,
              studentId: stuId,
              subjectId,
              date: dateVal,
              traceType: 'Note rapide',
              category,
              activity: `Note rapide (${dateVal})`,
              comment: textVal,
              tags: []
            });
          });
          quickNoteDialog.close();
          const subName = subObj ? (subObj.partLabel || subObj.shortName) : '';
          notifyUpdate(`Note rapide ajoutée pour ${stuIds.length} élève${stuIds.length > 1 ? 's' : ''}${subName ? ` (${subName})` : ''}`);
          renderAll();
        });
      }

      // Mode pondération : conserve les cadenas fixés en quittant et propose un bouton Terminer explicite
      const closeWeightMode = () => {
        const controls = document.getElementById('weightControls');
        weightMode = false;
        weightLevel = '';
        document.getElementById('btnWeightMode').setAttribute('aria-expanded', 'false');
        controls.classList.add('is-closing');
        window.setTimeout(() => {
          controls.classList.remove('is-closing');
          controls.classList.add('hidden');
          if (appState.activeView === 'viewGradebook') renderGradebookView();
        }, 190);
      };
      document.getElementById('btnWeightMode').addEventListener('click', () => {
        weightMode = !weightMode;
        if (!weightMode) {
          closeWeightMode();
        } else {
          renderGradebookView();
        }
      });
      document.getElementById('btnFinishWeightMode')?.addEventListener('click', () => {
        if (weightMode) closeWeightMode();
      });
      document.getElementById('btnResetEqualWeights').addEventListener('click', () => {
        const termData = getActiveTermData();
        const subData = termData.subjectData[appState.activeSubjectId];
        subData.equalWeights = true;
        recalculateEqualWeights(subData);
        unlockedWeights.clear();
        weightLevel = '';
        notifyUpdate('Pondération répartie en parts égales (100 %)');
        renderAll();
      });
      const btnUnlockAll = document.getElementById('btnUnlockAllWeights');
      if (btnUnlockAll) {
        btnUnlockAll.addEventListener('click', () => {
          unlockedWeights.clear();
          notifyUpdate('Toutes les pondérations sont maintenant libres');
          renderGradebookView();
        });
      }

      // Add Assignment Modal (Requires explicit custom name!)
      const modalAsg = document.getElementById('modalAddAssignment');
      let modalEditingAssignmentId = null;
      // En ILSS, une évaluation déjà réalisée se consigne en palier/cote : pas de barème, de niveaux ciblés ni de compétences liées.
      const applyIlssAssignmentModalMode = (evidenceType = 'production') => {
        const current = getCurrentSubjectConfig();
        const isIlss = Boolean(current && current.isIlss);
        const isPresco = Boolean(current && current.prescoOnly);
        document.getElementById('asgOutOfBox').classList.toggle('hidden', isIlss || isPresco);
        const weightBox = document.getElementById('asgWeightBox');
        if (weightBox) weightBox.classList.toggle('hidden', isIlss || isPresco);
        const evidenceBox = document.getElementById('asgIlssEvidenceBox');
        if (evidenceBox) evidenceBox.classList.toggle('hidden', !isIlss);
        const prescoBox = document.getElementById('asgPrescoQuickBox');
        if (prescoBox) prescoBox.classList.toggle('hidden', !isPresco);
        const titleInput = document.getElementById('inputAssignmentTitle');
        if (titleInput) {
          if (isIlss) {
            const placeholders = {
              oral: 'Ex. : Causerie, jeu de rôle, écoute d’une histoire...',
              lecture: 'Ex. : Lecture guidée, compréhension d’un album...',
              ecriture: 'Ex. : Court récit, message, fiche d’information...'
            };
            titleInput.placeholder = placeholders[current.ilssCompetency] || 'Ex. : Activité ou tâche observée...';
          } else if (isPresco) {
            titleInput.placeholder = 'Ex. : Causerie du matin, Atelier découpage, Jeu libre…';
          } else {
            titleInput.placeholder = 'Ex. : Situation-problème : Le jardin, Dictée #1…';
          }
        }
        if (isPresco) {
          document.getElementById('asgTargetLevelsBox')?.classList.add('hidden');
          modalAddAsgTargetLevels = [];
        }
        if (!isIlss) return;
        const chosenRadio = document.querySelector(`input[name="asgIlssEvidence"][value="${evidenceType || 'production'}"]`)
          || document.querySelector('input[name="asgIlssEvidence"][value="production"]');
        if (chosenRadio) chosenRadio.checked = true;
        document.getElementById('asgTargetLevelsBox')?.classList.add('hidden');
        document.getElementById('asgLinkedPartsBox').classList.add('hidden');
        modalAddAsgTargetLevels = [];
      };
      const syncModalAssignmentWeightField = (editingAsg = null) => {
        const weightIn = document.getElementById('inputAssignmentWeight');
        const weightHint = document.getElementById('asgWeightHint');
        if (!weightIn || !weightHint) return;
        const subData = getActiveTermData().subjectData[appState.activeSubjectId];
        const existingCount = subData && Array.isArray(subData.assignments) ? subData.assignments.length : 0;
        if (editingAsg) {
          const filterLvl = isMultiLevelGroup() && gbLevelFilter !== 'ALL' ? gbLevelFilter : '';
          const curW = Math.round(getAssignmentWeightForLevel(editingAsg, filterLvl));
          weightIn.value = String(curW);
          weightIn.placeholder = String(curW);
          weightHint.textContent = existingCount <= 1
            ? 'Seule évaluation de l’étape (100 %).'
            : 'Si modifié, les autres évaluations non figées s’ajusteront automatiquement à 100 %.';
          return;
        }
        weightIn.value = '';
        if (existingCount === 0) {
          weightIn.placeholder = '100';
          weightHint.textContent = 'Première évaluation de l’étape : elle vaudra automatiquement 100 %.';
        } else {
          const suggested = Math.round(100 / (existingCount + 1));
          weightIn.placeholder = `Auto (${suggested} %)`;
          weightHint.textContent = 'Vide = rééquilibrage automatique à 100 %, ou entrez un % précis (les autres s’ajusteront au prorata).';
        }
      };
      const renderModalAddAsgTargetLevels = () => {
        const box = document.getElementById('asgTargetLevelsBox');
        const list = document.getElementById('asgTargetLevelsList');
        if (!box || !list) return;
        const presentLevels = getPresentStudentLevels();
        const isMulti = presentLevels.length > 1;
        box.classList.toggle('hidden', !isMulti);
        list.innerHTML = '';
        if (!isMulti) {
          modalAddAsgTargetLevels = [];
          return;
        }
        modalAddAsgTargetLevels = modalAddAsgTargetLevels.filter(l => presentLevels.includes(l));
        const isAll = modalAddAsgTargetLevels.length === 0;

        const allLbl = document.createElement('label');
        allLbl.className = `cursor-pointer inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition shadow-2xs ${isAll ? 'bg-indigo-50 border-indigo-300 text-indigo-900 ring-1 ring-indigo-300' : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'}`;
        allLbl.innerHTML = `<input type="checkbox" class="rounded accent-indigo-600 w-4 h-4 cursor-pointer" ${isAll ? 'checked' : ''}><span>Tout le groupe (tous les niveaux)</span>`;
        allLbl.querySelector('input').addEventListener('change', () => {
          modalAddAsgTargetLevels = [];
          renderModalAddAsgTargetLevels();
        });
        list.appendChild(allLbl);

        presentLevels.forEach(lvl => {
          const isChecked = !isAll && modalAddAsgTargetLevels.includes(lvl);
          const count = appState.students.filter(s => String(s.gradeLevel) === lvl).length;
          const lvlLbl = document.createElement('label');
          lvlLbl.className = `cursor-pointer inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition shadow-2xs ${isChecked ? 'bg-indigo-50 border-indigo-300 text-indigo-900 ring-1 ring-indigo-300' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'}`;
          lvlLbl.innerHTML = `<input type="checkbox" value="${lvl}" class="rounded accent-indigo-600 w-4 h-4 cursor-pointer" ${isChecked ? 'checked' : ''}><span>${escapeHtml(GRADE_LEVEL_LABELS[lvl] || lvl)} <span class="font-normal text-slate-500 text-[11px]">(${count} élève${count > 1 ? 's' : ''})</span></span>`;
          lvlLbl.querySelector('input').addEventListener('change', (e) => {
            if (isAll) modalAddAsgTargetLevels = [];
            if (e.target.checked) {
              if (!isAll && presentLevels.length === 2 && modalAddAsgTargetLevels.length === 1) modalAddAsgTargetLevels = [lvl];
              else if (!modalAddAsgTargetLevels.includes(lvl)) modalAddAsgTargetLevels.push(lvl);
            } else {
              if (modalAddAsgTargetLevels.length === 1) {
                showToast('Choisissez au moins un niveau ou tout le groupe.');
                renderModalAddAsgTargetLevels();
                return;
              }
              modalAddAsgTargetLevels = modalAddAsgTargetLevels.filter(x => x !== lvl);
            }
            renderModalAddAsgTargetLevels();
          });
          list.appendChild(lvlLbl);
        });
      };

      document.querySelectorAll('[data-outof-preset]').forEach(btn => {
        btn.addEventListener('click', () => {
          const outOfIn = document.getElementById('inputAssignmentOutOf');
          if (!outOfIn) return;
          outOfIn.value = btn.getAttribute('data-outof-preset') || '100';
          document.querySelectorAll('[data-outof-preset]').forEach(other => {
            other.classList.toggle('is-active', other === btn);
          });
        });
      });
      document.getElementById('inputAssignmentOutOf')?.addEventListener('input', e => {
        const val = String(e.target.value || '').trim();
        document.querySelectorAll('[data-outof-preset]').forEach(btn => {
          btn.classList.toggle('is-active', btn.getAttribute('data-outof-preset') === val);
        });
      });

      document.getElementById('btnOpenAddAssignment').addEventListener('click', () => {
        hideNewEvalChoicesPopover();
        modalEditingAssignmentId = null;
        const curSubOpen = getCurrentSubjectConfig();
        const isPrescoOpen = Boolean(curSubOpen && curSubOpen.prescoOnly);
        document.getElementById('modalAddAssignmentTitle').textContent = isPrescoOpen ? 'Nouveau constat rapide' : 'Ajout d’une évaluation';
        document.getElementById('btnConfirmAddAssignment').textContent = isPrescoOpen ? 'Ajouter cette observation' : 'Ajouter au carnet';
        const titleIn = document.getElementById('inputAssignmentTitle');
        titleIn.value = '';
        document.getElementById('inputAssignmentOutOf').value = '100';
        document.querySelectorAll('[data-outof-preset]').forEach(btn => {
          btn.classList.toggle('is-active', btn.getAttribute('data-outof-preset') === '100');
        });
        const advDetails = document.getElementById('asgAdvancedOptions');
        if (advDetails) advDetails.open = false;
        modalAddAsgTargetLevels = (isMultiLevelGroup() && gbLevelFilter !== 'ALL') ? [gbLevelFilter] : [];
        renderModalAddAsgTargetLevels();
        const linkBox = document.getElementById('asgLinkedPartsBox');
        const linkList = document.getElementById('asgLinkedParts');
        linkList.innerHTML = '';
        const current = getCurrentSubjectConfig();
        const isPrescoNew = Boolean(current && current.prescoOnly);
        const siblings = current.group && !isPrescoNew ? getVisibleSubjectsForContext(SUBJECTS_CONFIG).filter(s => s.group === current.group && s.id !== current.id) : [];
        linkBox.classList.toggle('hidden', !siblings.length);
        siblings.forEach(s => {
          const label = document.createElement('label');
          label.className = 'inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer';
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.value = s.id;
          label.append(cb, document.createTextNode(getSubjectContextDisplay(s).partLabel));
          linkList.appendChild(label);
        });
        document.getElementById('inputAssignmentDate').value = new Date().toISOString().slice(0, 10);
        syncModalAssignmentWeightField(null);
        applyIlssAssignmentModalMode('production');
        modalAsg.classList.remove('hidden');
        modalAsg.classList.add('flex');
        setTimeout(() => titleIn.focus(), 50);
      });

      window.openAssignmentForEditing = asgId => {
        const termData = getActiveTermData();
        const subData = termData.subjectData[appState.activeSubjectId];
        const assignment = subData && (subData.assignments || []).find(item => item.id === asgId && !item.isObservation);
        if (!assignment) return;
        modalEditingAssignmentId = assignment.id;
        document.getElementById('modalAddAssignmentTitle').textContent = 'Modifier l’évaluation';
        document.getElementById('btnConfirmAddAssignment').textContent = 'Enregistrer les modifications';
        document.getElementById('inputAssignmentTitle').value = assignment.title || '';
        const outOfVal = String(getAssignmentOutOf(assignment));
        document.getElementById('inputAssignmentOutOf').value = outOfVal;
        document.querySelectorAll('[data-outof-preset]').forEach(btn => {
          btn.classList.toggle('is-active', btn.getAttribute('data-outof-preset') === outOfVal);
        });
        const advDetails = document.getElementById('asgAdvancedOptions');
        if (advDetails) advDetails.open = true;
        document.getElementById('inputAssignmentDate').value = assignment.date || new Date().toISOString().slice(0, 10);
        modalAddAsgTargetLevels = getAssignmentTargetLevels(assignment).slice();
        renderModalAddAsgTargetLevels();

        const linkBox = document.getElementById('asgLinkedPartsBox');
        const linkList = document.getElementById('asgLinkedParts');
        linkList.innerHTML = '';
        const current = getCurrentSubjectConfig();
        const isPrescoNew = Boolean(current && current.prescoOnly);
        const siblings = current.group && !isPrescoNew ? getVisibleSubjectsForContext(SUBJECTS_CONFIG).filter(s => s.group === current.group && s.id !== current.id) : [];
        linkBox.classList.toggle('hidden', !assignment.linkId || !siblings.length);
        siblings.forEach(subject => {
          const linked = assignment.linkId
            ? getLinkedAssignments(assignment).some(link => link.sub.id === subject.id)
            : false;
          const label = document.createElement('label');
          label.className = 'inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer';
          const checkbox = document.createElement('input');
          checkbox.type = 'checkbox';
          checkbox.value = subject.id;
          checkbox.checked = linked;
          label.append(checkbox, document.createTextNode(getSubjectContextDisplay(subject).partLabel));
          linkList.appendChild(label);
        });
        syncModalAssignmentWeightField(assignment);
        applyIlssAssignmentModalMode(assignment.evidenceType || 'production');
        modalAsg.classList.remove('hidden');
        modalAsg.classList.add('flex');
        setTimeout(() => document.getElementById('inputAssignmentTitle').focus(), 50);
      };

      const closeAsgModal = () => {
        modalAsg.classList.add('hidden');
        modalAsg.classList.remove('flex');
        modalEditingAssignmentId = null;
        document.getElementById('modalAddAssignmentTitle').textContent = 'Ajout d’une évaluation';
        newEvaluationButton.focus();
      };
      document.getElementById('btnCloseModalAssignment').addEventListener('click', closeAsgModal);
      document.getElementById('btnCancelModalAssignment').addEventListener('click', closeAsgModal);
      modalAsg.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
          event.preventDefault();
          closeAsgModal();
          return;
        }
        if (event.key !== 'Tab') return;
        const controls = [...modalAsg.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)')]
          .filter(control => control.getClientRects().length);
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      });

      ['inputAssignmentTitle', 'inputAssignmentOutOf', 'inputAssignmentWeight', 'inputAssignmentDate'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
          el.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              document.getElementById('btnConfirmAddAssignment').click();
            }
          });
        }
      });

      document.getElementById('btnConfirmAddAssignment').addEventListener('click', () => {
        const titleIn = document.getElementById('inputAssignmentTitle');
        const title = titleIn.value.trim();
        if (!title) {
          showToast('Veuillez entrer le nom du travail avant de l’ajouter');
          titleIn.focus();
          return;
        }
        const date = document.getElementById('inputAssignmentDate').value;
        const activeSub = getCurrentSubjectConfig();
        if (activeSub && activeSub.prescoOnly) {
          const termData = getActiveTermData();
          const subData = termData.subjectData[activeSub.id];
          if (modalEditingAssignmentId) {
            const assignment = subData && (subData.assignments || []).find(item => item.id === modalEditingAssignmentId);
            if (assignment) {
              assignment.title = title;
              assignment.date = date;
              assignment.isPrescoQuick = true;
            }
            closeAsgModal();
            notifyUpdate(`Observation « ${title} » modifiée`);
            renderAll();
            return;
          }
          const entry = {
            id: `asg_${Date.now()}_${activeSub.id}`,
            title,
            date,
            weight: 100,
            outOf: 100,
            isObservation: false,
            isPrescoQuick: true
          };
          subData.assignments.push(entry);
          rebalanceWeightsTo100(subData, { preferredAssignment: entry });
          closeAsgModal();
          notifyUpdate(`Constat rapide « ${title} » ajouté — cliquez sur une case pour choisir un constat MEQ.`);
          renderAll();
          return;
        }
        if (activeSub && activeSub.isIlss) {
          const subData = getActiveTermData().subjectData[activeSub.id];
          const evidenceRadio = document.querySelector('input[name="asgIlssEvidence"]:checked');
          const evidenceType = evidenceRadio ? evidenceRadio.value : 'production';
          if (modalEditingAssignmentId) {
            const assignment = subData.assignments.find(item => item.id === modalEditingAssignmentId);
            if (assignment) Object.assign(assignment, { title, date, evidenceType });
            closeAsgModal();
            notifyUpdate(`Évaluation "${title}" modifiée`);
            renderAll();
            return;
          }
          const id = `ilss_asg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
          subData.assignments.push({ id, title, date, isIlssAssessment: true, isObservation: false, targetLevels: [], evidenceType });
          appState.students.forEach(student => {
            const record = subData.studentRecords[student.id];
            if (record) record.scoreMeta[id] = { ilssPalier: '', ilssCote: '', comment: '', quickComments: [], criteria: {} };
          });
          closeAsgModal();
          notifyUpdate(`Travail "${title}" ajouté au carnet`);
          renderAll();
          return;
        }
        const outOfRaw = Number(String(document.getElementById('inputAssignmentOutOf').value).replace(',', '.'));
        if (!Number.isFinite(outOfRaw) || outOfRaw <= 0) {
          showToast('Le dénominateur (note sur…) doit être un nombre positif, par exemple 40.');
          document.getElementById('inputAssignmentOutOf').focus();
          return;
        }
        const weightInputEl = document.getElementById('inputAssignmentWeight');
        const weightRawStr = weightInputEl ? String(weightInputEl.value || '').trim().replace(',', '.') : '';
        let desiredWeight = null;
        if (weightRawStr !== '' && !(activeSub && activeSub.prescoOnly)) {
          const parsedWeight = Number(weightRawStr);
          if (!Number.isFinite(parsedWeight) || parsedWeight < 0 || parsedWeight > 100) {
            showToast('La pondération doit être un nombre entre 0 et 100 %.');
            if (weightInputEl) weightInputEl.focus();
            return;
          }
          desiredWeight = Math.round(parsedWeight);
        }
        if (modalEditingAssignmentId) {
          const termData = getActiveTermData();
          const subData = termData.subjectData[appState.activeSubjectId];
          const assignment = subData && (subData.assignments || []).find(item => item.id === modalEditingAssignmentId);
          if (!assignment) {
            closeAsgModal();
            showToast('Cette évaluation n’existe plus.');
            return;
          }
          const prevTargetsKey = getAssignmentTargetLevels(assignment).join(',');
          const prevWeight = Math.round(getAssignmentWeightForLevel(assignment, isMultiLevelGroup() && gbLevelFilter !== 'ALL' ? gbLevelFilter : ''));
          const targetLevels = (isMultiLevelGroup() && modalAddAsgTargetLevels.length > 0)
            ? modalAddAsgTargetLevels.slice()
            : [];
          const linkedEntries = assignment.linkId
            ? Object.values(termData.subjectData).flatMap(data =>
                (data.assignments || []).filter(item => item.linkId === assignment.linkId).map(item => ({ subData: data, item })))
            : [{ subData, item: assignment }];
          linkedEntries.forEach(({ item }) => {
            item.title = title;
            item.date = date;
            item.outOf = outOfRaw;
            if (targetLevels.length) item.targetLevels = targetLevels.slice();
            else delete item.targetLevels;
          });
          const targetsChanged = prevTargetsKey !== targetLevels.join(',');
          const weightChanged = desiredWeight !== null && desiredWeight !== prevWeight;
          if (targetsChanged || weightChanged) {
            linkedEntries.forEach(({ subData: sd, item }) => {
              rebalanceWeightsTo100(sd, {
                preferredAssignment: item,
                desiredWeight: item === assignment && weightChanged ? desiredWeight : null
              });
            });
          }
          closeAsgModal();
          notifyUpdate(`Évaluation "${title}" modifiée`);
          renderAll();
          return;
        }
        const termData = getActiveTermData();
        const linkedIds = [...document.querySelectorAll('#asgLinkedParts input:checked')].map(cb => cb.value);
        const targetIds = [appState.activeSubjectId, ...linkedIds];
        const linkId = targetIds.length > 1 ? 'lnk_' + Date.now() : undefined;
        const stamp = Date.now();
        const targetLevels = (isMultiLevelGroup() && modalAddAsgTargetLevels.length > 0)
          ? modalAddAsgTargetLevels.slice()
          : [];
        let blockedByLocks = false;
        targetIds.forEach(subId => {
          const subData = termData.subjectData[subId];
          const entry = {
            id: `asg_${stamp}_${subId}`,
            title,
            date,
            weight: 100,
            outOf: outOfRaw,
            isObservation: false
          };
          if (targetLevels.length) entry.targetLevels = targetLevels.slice();
          if (linkId) { entry.linkId = linkId; entry.linkOrigin = subId === appState.activeSubjectId; }
          subData.assignments.push(entry);
          const reb = rebalanceWeightsTo100(subData, {
            preferredAssignment: entry,
            desiredWeight: subId === appState.activeSubjectId ? desiredWeight : null
          });
          if (reb && reb.blockedByLocks) blockedByLocks = true;
        });
        closeAsgModal();
        const lvlSuffix = targetLevels.length ? ` (${formatShortLevelTag(targetLevels[0])})` : '';
        notifyUpdate(blockedByLocks
          ? `Travail « ${title} » ajouté (colonnes figées : cliquez sur « Rééquilibrer à 100 % » si besoin)`
          : targetIds.length > 1
            ? `Évaluation "${title}"${lvlSuffix} ajoutée à ${targetIds.length} compétences`
            : `Travail "${title}"${lvlSuffix} ajouté au carnet`);
        renderAll();
      });

      // Reset buttons for Barème & Visual Trace Session
      document.getElementById('btnClearStudentBareme').addEventListener('click', () => {
        if (!appState.selectedStudentId) {
          showToast('Sélectionner un nom d’abord');
          return;
        }
        const termData = getActiveTermData();
        const rec = termData.subjectData[appState.activeSubjectId].studentRecords[appState.selectedStudentId];
        if (!rec) return;
        const btn = document.getElementById('btnClearStudentBareme');
        const hasAny = (rec.baremeChecked && rec.baremeChecked.length > 0) || Boolean(rec.baremeOverrideCode);
        if (!hasAny) {
          showToast('Aucun repère à réinitialiser pour cet élève.');
          return;
        }
        if (btn && btn.dataset.confirm !== 'yes') {
          btn.dataset.confirm = 'yes';
          btn.textContent = 'Cliquer encore pour confirmer';
          setTimeout(() => {
            if (btn.isConnected && btn.dataset.confirm === 'yes') {
              delete btn.dataset.confirm;
              btn.textContent = 'Réinitialiser l’élève';
            }
          }, 4000);
          return;
        }
        if (btn) {
          delete btn.dataset.confirm;
          btn.textContent = 'Réinitialiser l’élève';
        }
        rec.baremeChecked = [];
        rec.baremeOverrideCode = null;
        notifyUpdate('Repères de jugement réinitialisés (annulable avec Ctrl+Z)');
        renderAll();
      });

      document.getElementById('btnClearCurrentStudentObs').addEventListener('click', () => {
        if (!appState.selectedStudentId) {
          showToast('Sélectionner un nom d’abord');
          return;
        }
        const termData = getActiveTermData();
        const session = termData.subjectData[appState.activeSubjectId].currentObsSession;
        if (session.isIlss) {
          clearIlssObservationDraft(session.studentDrafts[appState.selectedStudentId]);
          notifyUpdate('Grille de l’élève effacée pour cette trace');
          renderQuickObsView();
          return;
        }
        const existingDraft = session.studentDrafts[appState.selectedStudentId];
        if (existingDraft && existingDraft.notEvaluated) {
          existingDraft.notEvaluated = false;
          notifyUpdate('Statut « Non évalué » retiré');
          renderQuickObsView();
          return;
        }
        session.studentDrafts[appState.selectedStudentId] = {
          checked: [],
          overrideCode: null,
          tags: [],
          comment: '',
          strengths: '',
          challenges: '',
          notEvaluated: true
        };
        notifyUpdate('Élève marqué absent / non évalué pour cette activité');
        renderQuickObsView();
      });

      document.getElementById('btnQoPrevStudent')?.addEventListener('click', () => {
        if (typeof stepQuickObsStudent === 'function') stepQuickObsStudent(-1);
      });
      document.getElementById('btnQoNextStudent')?.addEventListener('click', () => {
        if (typeof stepQuickObsStudent === 'function') stepQuickObsStudent(1);
      });
      document.getElementById('btnQoToggleRoster')?.addEventListener('click', () => {
        if (typeof quickObsUiState === 'undefined') return;
        quickObsUiState.rosterOpen = !quickObsUiState.rosterOpen;
        renderQuickObsView();
      });
      document.getElementById('btnQoToggleOptions')?.addEventListener('click', () => {
        if (typeof quickObsUiState === 'undefined') return;
        quickObsUiState.optionsOpen = !quickObsUiState.optionsOpen;
        renderQuickObsView();
      });
      document.getElementById('btnQoToggleSidePanel')?.addEventListener('click', () => {
        if (typeof quickObsUiState === 'undefined') return;
        const body = document.getElementById('qoSidePanelBody');
        const currentlyOpen = Boolean(body && !body.classList.contains('hidden'));
        quickObsUiState.sidePanelManual = !currentlyOpen;
        renderQuickObsView();
      });
      document.addEventListener('keydown', event => {
        if (appState.activeView !== 'viewQuickObs' || !event.altKey || event.ctrlKey || event.metaKey) return;
        const target = event.target;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
        if (event.key === 'ArrowLeft') {
          event.preventDefault();
          if (typeof stepQuickObsStudent === 'function') stepQuickObsStudent(-1);
        } else if (event.key === 'ArrowRight') {
          event.preventDefault();
          if (typeof stepQuickObsStudent === 'function') stepQuickObsStudent(1);
        }
      });

      // Session Title Input & Student Comment Input in Traces observables
      document.getElementById('qoSessionTitleInput').addEventListener('input', (e) => {
        const termData = getActiveTermData();
        termData.subjectData[appState.activeSubjectId].currentObsSession.title = e.target.value;
        scheduleAppStateSave();
      });
      document.getElementById('qoSessionTitleInput').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.target.blur();
        }
      });

      [['qoCommentInput', 'comment'], ['qoStrengthsInput', 'strengths'], ['qoChallengesInput', 'challenges']].forEach(([id, field]) => {
        document.getElementById(id).addEventListener('input', (e) => {
          const termData = getActiveTermData();
          const session = termData.subjectData[appState.activeSubjectId].currentObsSession;
          const draft = session.studentDrafts[appState.selectedStudentId];
          if (draft) {
            draft[field] = e.target.value;
            if (e.target.value.trim()) draft.notEvaluated = false;
            scheduleAppStateSave();
            if (!session.isIlss) {
              renderQuickObsView();
            }
          }
        });
      });

      // Commit Visual Trace Session to Gradebook (Top & Bottom buttons)
      document.getElementById('btnCommitObsSessionToGradebook').addEventListener('click', commitObservationSessionToGradebook);
      document.getElementById('btnCloseCustomRubric').addEventListener('click', closeCustomRubricEditor);
      document.getElementById('btnCancelCustomRubric').addEventListener('click', closeCustomRubricEditor);
      document.getElementById('btnApplyCustomRubric').addEventListener('click', applyCustomRubricEditor);
      document.getElementById('btnDeleteCustomRubric').addEventListener('click', deleteCustomRubricEditorItem);
      document.getElementById('customRubricDialog').addEventListener('cancel', event => {
        event.preventDefault();
        closeCustomRubricEditor();
      });

      setupPrintCenter();
      setupLegacyModalAccessibility();
      // Le pavé numérique saisit des chiffres dans les champs numériques, même sans Verr. Num.
      document.addEventListener('keydown', e => {
        const input = e.target;
        if (!(input instanceof HTMLInputElement) || input.disabled || input.readOnly ||
            e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.isComposing ||
            !(input.type === 'number' || input.inputMode === 'decimal' || input.inputMode === 'numeric')) return;
        const match = /^Numpad([0-9])$/.exec(e.code);
        const value = match ? match[1] : e.code === 'NumpadDecimal' ? '.' : null;
        if (value === null || e.key === value || (e.code === 'NumpadDecimal' && e.key === ',')) return;
        e.preventDefault();
        if (!document.execCommand('insertText', false, value)) {
          showToast('Impossible de saisir ce chiffre. Activez Verr. Num. et réessayez.');
        }
      }, true);

      // Navigation clavier façon tableur dans la grille de notes
      document.getElementById('gradebookBody').addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' || !e.shiftKey || !(e.target instanceof HTMLInputElement)) return;
        const td = e.target.closest('td');
        const row = td && td.parentElement;
        if (!row) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        const column = Array.prototype.indexOf.call(row.children, td);
        let previous = row.previousElementSibling;
        while (previous) {
          const input = previous.children[column] && previous.children[column].querySelector('input');
          if (input) {
            input.focus();
            input.select();
            return;
          }
          previous = previous.previousElementSibling;
        }
      }, true);

      document.getElementById('gradebookBody').addEventListener('keydown', (e) => {
        const inp = e.target;
        if (e.defaultPrevented || !(inp instanceof HTMLInputElement) || e.altKey || e.ctrlKey || e.metaKey) return;
        const td = inp.closest('td');
        const tr = td && td.parentElement;
        if (!tr) return;
        const key = e.key;
        const vertical = key === 'ArrowDown' || key === 'ArrowUp' || key === 'Enter';
        const horizontal = key === 'ArrowLeft' || key === 'ArrowRight';
        if (!vertical && !horizontal) return;
        const focusCell = (cell) => {
          const target = cell && cell.querySelector('input');
          if (!target) return false;
          target.focus();
          if (typeof target.select === 'function') target.select();
          return true;
        };
        if (vertical) {
          e.preventDefault();
          const step = key === 'ArrowUp' || (key === 'Enter' && e.shiftKey) ? -1 : 1;
          const colIdx = Array.prototype.indexOf.call(tr.children, td);
          let row = step === 1 ? tr.nextElementSibling : tr.previousElementSibling;
          while (row) {
            if (focusCell(row.children[colIdx])) return;
            row = step === 1 ? row.nextElementSibling : row.previousElementSibling;
          }
          return;
        }
        const atStart = inp.selectionStart === 0 && inp.selectionEnd === 0;
        const atEnd = inp.selectionStart === inp.value.length && inp.selectionEnd === inp.value.length;
        const allSelected = inp.selectionStart === 0 && inp.selectionEnd === inp.value.length;
        const dir = key === 'ArrowRight' ? 1 : -1;
        if (!(allSelected || (dir === 1 ? atEnd : atStart))) return;
        e.preventDefault();
        let cell = dir === 1 ? td.nextElementSibling : td.previousElementSibling;
        while (cell) {
          if (focusCell(cell)) return;
          cell = dir === 1 ? cell.nextElementSibling : cell.previousElementSibling;
        }
      });



      // Groupes
      const cancelGroupModal = () => {
        closeGroupModal();
      };
      document.getElementById('btnGroupClose').addEventListener('click', cancelGroupModal);
      document.getElementById('btnGroupCancel').addEventListener('click', cancelGroupModal);
      document.getElementById('btnGroupSave').addEventListener('click', saveGroupModal);
      ['groupNameInput', 'groupLevelSelect', 'groupCopySelect'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
          el.addEventListener('keydown', e => {
            if (e.key === 'Enter') {
              e.preventDefault();
              saveGroupModal();
            }
          });
        }
      });
      document.getElementById('headerGroupSelect').addEventListener('change', e => {
        const select = e.target;
        const option = select.selectedOptions[0];
        const groupId = select.value;
        select.value = appState.activeGroupId;
        if (select.selectedIndex < 0) select.value = '';
        if (option && option.dataset.action === 'new') {
          startNewGroup();
        } else {
          requestObservationDraftExit(() => switchGroup(groupId));
        }
      });

      // Add Student (un élève + ajout en lot)
      const createStudentEntry = (firstName, lastName, explicitGradeLevel, suffix = '') => {
        const cleanFirst = String(firstName || '').trim();
        const cleanLast = String(lastName || '').trim();
        const name = [cleanFirst, cleanLast].filter(Boolean).join(' ');
        const newId = 'stu_' + Date.now() + (suffix ? '_' + suffix : '') + '_' + Math.random().toString(36).slice(2, 6);
        const groupLevel = (appState.groups.find(g => g.id === appState.activeGroupId) || {}).level || '';
        const chosenGrade = explicitGradeLevel !== undefined && explicitGradeLevel !== null
          ? String(explicitGradeLevel)
          : '';
        const resolvedGrade = GRADE_LEVEL_LABELS[chosenGrade]
          ? chosenGrade
          : (GRADE_LEVEL_LABELS[groupLevel] ? groupLevel : '');
        appState.students.push({
          id: newId,
          name,
          firstName: cleanFirst,
          lastName: cleanLast,
          gradeLevel: resolvedGrade,
          adaptations: [],
          customAdapt: '',
          competencyLevelsByCycle: {},
          competencyCriterionLevelsByCycle: {},
          competencyEvidenceByCycle: {}
        });
        ['1', '2', '3'].forEach(tKey => {
          ALL_SUBJECTS_CONFIG.forEach(sub => {
            const sd = appState.terms[tKey].subjectData[sub.id];
            sd.studentRecords[newId] = {
              scores: {},
              scoreMeta: {},
              baremeChecked: [],
              baremeOverrideCode: null,
              finalJudgmentOverride: '',
              comment: ''
            };
            if (sd.currentObsSession) {
              sd.currentObsSession.studentDrafts[newId] = {
                checked: [],
                overrideCode: null,
                tags: [],
                comment: '',
                strengths: '',
                challenges: ''
              };
            }
          });
        });
        return name;
      };

      const parseBulkStudentLines = raw => String(raw || '')
        .split(/\r?\n/)
        .map(line => line.replace(/^\s*(?:\d+[\.\)\-]\s*|[\-\•\*]\s*)/, '').trim())
        .filter(Boolean)
        .map(line => {
          let working = line;
          let parsedGrade = '';
          const levelMatch = working.match(/(?:,\s*|\s+[-–—]\s*)(présco(?:laire)?|maternelle|[1-6](?:re|ère|e)?(?:\s+année)?)$/i);
          if (levelMatch) {
            const rawToken = levelMatch[1].trim().toLowerCase();
            parsedGrade = /^(?:présco|maternelle)/i.test(rawToken) ? 'P' : (rawToken.match(/^[1-6]/) ? rawToken.match(/^[1-6]/)[0] : '');
            working = working.slice(0, levelMatch.index).trim();
          }
          let entry;
          if (working.includes(',')) {
            const [last, ...rest] = working.split(',');
            const first = rest.join(' ').trim();
            entry = first ? { firstName: first, lastName: last.trim() } : { firstName: last.trim(), lastName: '' };
          } else {
            const parts = working.split(/\s+/);
            entry = { firstName: parts[0] || '', lastName: parts.slice(1).join(' ') };
          }
          if (parsedGrade) entry.gradeLevel = parsedGrade;
          return entry;
        })
        .filter(item => item.firstName);

      const submitSingleStudent = (keepOpen = false) => {
        if (!hasActiveGroup()) {
          showToast('Créez d’abord un groupe pour ajouter des élèves.');
          return;
        }
        const nameIn = document.getElementById('newStudentName');
        const lastNameIn = document.getElementById('newStudentLastName');
        const gradeSel = document.getElementById('newStudentGrade');
        const firstName = nameIn.value.trim();
        const lastName = lastNameIn.value.trim();
        if (!firstName) {
          showToast('Veuillez entrer le prénom de l’élève.');
          nameIn.focus();
          return;
        }
        const name = createStudentEntry(firstName, lastName, gradeSel ? gradeSel.value : '');
        appState.selectedStudentId = null;
        appState.activeView = 'viewStudents';
        notifyUpdate(`Élève ${name} ajouté(e)`);
        renderAll();
        if (keepOpen) {
          nameIn.value = '';
          lastNameIn.value = '';
          nameIn.focus();
        } else {
          document.getElementById('addStudentDialog').close();
          document.getElementById('btnOpenAddStudent')?.focus();
        }
      };

      document.getElementById('btnCancelAddStudent').addEventListener('click', () => {
        document.getElementById('addStudentDialog').close();
      });
      document.getElementById('btnCancelAddStudentBulk')?.addEventListener('click', () => {
        document.getElementById('addStudentDialog').close();
      });
      document.getElementById('tabAddStudentSingle')?.addEventListener('click', () => {
        if (typeof setAddStudentDialogTab === 'function') setAddStudentDialogTab('single');
      });
      document.getElementById('tabAddStudentBulk')?.addEventListener('click', () => {
        if (typeof setAddStudentDialogTab === 'function') setAddStudentDialogTab('bulk');
      });
      document.getElementById('btnAddStudent')?.addEventListener('click', () => submitSingleStudent(false));
      document.getElementById('addStudentForm').addEventListener('submit', event => {
        event.preventDefault();
        const bulkPanel = document.getElementById('addStudentBulkPanel');
        if (bulkPanel && !bulkPanel.classList.contains('hidden')) {
          document.getElementById('btnAddBulkStudents')?.click();
          return;
        }
        // #13 : Entrée enchaîne « Ajouter et continuer » sans fermer la fenêtre
        submitSingleStudent(true);
      });
      const bulkStudentsInput = document.getElementById('bulkStudentsInput');
      const bulkStudentsCount = document.getElementById('bulkStudentsCount');
      if (bulkStudentsInput && bulkStudentsCount) {
        bulkStudentsInput.addEventListener('input', () => {
          const parsed = parseBulkStudentLines(bulkStudentsInput.value);
          const withLevels = parsed.filter(item => item.gradeLevel).length;
          bulkStudentsCount.textContent = `${parsed.length} élève${parsed.length > 1 ? 's' : ''} prêt${parsed.length > 1 ? 's' : ''} à ajouter${withLevels > 0 ? ` (${withLevels} niveau${withLevels > 1 ? 'x' : ''} détecté${withLevels > 1 ? 's' : ''})` : ''}`;
        });
      }
      document.getElementById('btnAddBulkStudents')?.addEventListener('click', () => {
        if (!hasActiveGroup()) {
          showToast('Créez d’abord un groupe pour ajouter des élèves.');
          return;
        }
        const parsed = parseBulkStudentLines(bulkStudentsInput ? bulkStudentsInput.value : '');
        if (!parsed.length) {
          showToast('Collez ou écrivez au moins un nom d’élève (un par ligne).');
          bulkStudentsInput?.focus();
          return;
        }
        const gradeSel = document.getElementById('bulkStudentsGrade');
        const chosenGrade = gradeSel ? gradeSel.value : '';
        parsed.forEach((entry, idx) => createStudentEntry(entry.firstName, entry.lastName, entry.gradeLevel || chosenGrade, String(idx)));
        appState.selectedStudentId = null;
        appState.activeView = 'viewStudents';
        document.getElementById('addStudentDialog').close();
        notifyUpdate(`${parsed.length} élève${parsed.length > 1 ? 's' : ''} ajouté${parsed.length > 1 ? 's' : ''}`);
        renderAll();
      });

      // Excel Export
      const exportExcelDialog = document.getElementById('exportExcelDialog');
      const closeExportExcel = () => exportExcelDialog.close();
      document.getElementById('btnExportExcel').addEventListener('click', () => exportExcelDialog.showModal());
      document.getElementById('btnCloseExportExcel').addEventListener('click', closeExportExcel);
      document.getElementById('btnExportExcelNormal').addEventListener('click', async () => {
        closeExportExcel();
        try {
          await exportFormattedExcelWorkbook();
        } catch (error) {
          console.error('Échec de la création du classeur Excel.', error);
          showToast('Impossible de créer le fichier Excel. Réessayez ou utilisez la sauvegarde JSON.');
        }
      });
      document.getElementById('btnExportExcelProtected').addEventListener('click', () => {
        closeExportExcel();
        exportEncryptedExcel();
      });
      exportExcelDialog.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
          event.preventDefault();
          closeExportExcel();
        }
      });

      const saveBackupDialog = document.getElementById('saveBackupDialog');
      const closeSaveBackup = () => saveBackupDialog.close();
      document.getElementById('btnExportJSON').addEventListener('click', () => {
        // 0. Intègre automatiquement toute évaluation ouverte au carnet avant d'écrire le fichier
        if (typeof ensureActiveObservationCommittedBeforeFileSave === 'function') {
          if (!ensureActiveObservationCommittedBeforeFileSave()) return;
        }
        // 1. Sauvegarde immédiate en 1 clic si un fichier est déjà lié (même en lecture seule : demande l'autorisation directement)
        if (activeFileHandle && !fileWriteBlocked) {
          if (activeBackupEncryption) saveEncryptedJsonFileSmart();
          else saveJsonFileSmart();
          return;
        }
        const normalTitle = document.querySelector('#btnSaveJSONNormal strong');
        const normalDescription = document.querySelector('#btnSaveJSONNormal span');
        const encryptedTitle = document.querySelector('#btnSaveJSONEncrypted strong');
        const encryptedDescription = document.querySelector('#btnSaveJSONEncrypted span');
        const encryptedDetails = document.getElementById('saveBackupEncryptedDetails');
        if (activeBackupEncryption) {
          normalTitle.textContent = 'Enregistrer une copie sans mot de passe';
          normalDescription.textContent = 'Crée une copie de sauvegarde sans mot de passe. Votre fichier protégé reste inchangé.';
        } else if (activeFileHandle) {
          normalTitle.textContent = 'Enregistrer dans le fichier lié';
          normalDescription.textContent = 'Autorise et enregistre immédiatement les dernières modifications dans votre fichier.';
        } else {
          const supportsPicker = typeof window.showSaveFilePicker === 'function';
          normalTitle.textContent = supportsPicker
            ? 'Enregistrer et lier mon carnet (recommandé)'
            : 'Enregistrer mon carnet';
          normalDescription.textContent = supportsPicker
            ? 'En 1 clic sur Chrome ou Edge, votre fichier reste lié : tous vos changements suivants s’enregistrent automatiquement sans risque de perte.'
            : 'Sauvegarde tous vos groupes dans un fichier sur votre ordinateur. Pensez à recliquer sur Sauvegarder après vos modifications importantes.';
        }
        if (activeBackupEncryption && activeFileHandle) {
          encryptedTitle.textContent = 'Mettre à jour le fichier protégé lié';
          encryptedDescription.textContent = 'Enregistre immédiatement dans le fichier déjà protégé, avec le même mot de passe.';
        } else {
          encryptedTitle.textContent = 'Sauvegarde protégée par mot de passe';
          encryptedDescription.textContent = 'Chiffre votre carnet avec un mot de passe de 12 caractères ou plus. Recommandé sur une clé USB ou un ordinateur partagé.';
        }
        if (encryptedDetails) encryptedDetails.open = Boolean(activeBackupEncryption);
        saveBackupDialog.showModal();
      });
      document.getElementById('btnCloseSaveBackup').addEventListener('click', closeSaveBackup);
      document.getElementById('btnSaveJSONNormal').addEventListener('click', () => {
        closeSaveBackup();
        if (activeBackupEncryption) downloadBackup(null);
        else saveJsonFileSmart();
      });
      document.getElementById('btnSaveJSONEncrypted').addEventListener('click', () => {
        closeSaveBackup();
        saveEncryptedJsonFileSmart();
      });
      saveBackupDialog.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
          event.preventDefault();
          closeSaveBackup();
        }
      });
      document.getElementById('btnOpenJSONDirect').addEventListener('click', openJsonFileSmart);
      const backupLoadDialog = document.getElementById('backupLoadDialog');
      const cancelBackupLoad = () => {
        backupLoadDialog.close();
      };
      document.getElementById('btnCancelBackupLoad').addEventListener('click', cancelBackupLoad);
      backupLoadDialog.addEventListener('cancel', event => {
        event.preventDefault();
        cancelBackupLoad();
      });
      backupLoadDialog.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          cancelBackupLoad();
        }
      });
      document.getElementById('btnConfirmBackupLoad').addEventListener('click', () => {
        backupLoadDialog.close();
        chooseBackupFile();
      });
      document.getElementById('btnDownloadLegacyBrowser').addEventListener('click', () => {
        try {
          const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
          if (!raw) { updateLegacyBrowserBackup(); showToast('Aucune ancienne copie trouvée dans ce navigateur.'); return; }
          downloadBlob(new Blob([raw], { type: 'application/json;charset=utf-8' }), 'ancienne-copie-carnet.json');
          showToast('Ancienne copie téléchargée. Vérifiez-la avant de l’effacer du navigateur.');
        } catch (error) {
          console.error('Impossible de télécharger l’ancienne copie.', error);
          showToast('Impossible de télécharger l’ancienne copie du navigateur.');
        }
      });
      document.getElementById('btnDeleteLegacyBrowser').addEventListener('click', () => {
        if (!window.confirm('Effacer définitivement l’ancienne copie de ce navigateur ? Assurez-vous d’avoir vérifié votre fichier JSON.')) return;
        try {
          window.localStorage.removeItem(LOCAL_STORAGE_KEY);
          updateLegacyBrowserBackup();
          showToast('Ancienne copie effacée de ce navigateur.');
        } catch (error) {
          console.error('Impossible d’effacer l’ancienne copie.', error);
          showToast('Impossible d’effacer l’ancienne copie du navigateur.');
        }
      });
      document.getElementById('btnUnlinkJSON').addEventListener('click', async () => {
        if (fileOperation || !activeFileHandle) return;
        fileOperation = true;
        if (activeFileWrite) await activeFileWrite;
        activeFileHandle = null;
        activeFileWritable = false;
        linkedFileText = null;
        fileWriteBlocked = false;
        fileOperation = false;
        setFileSyncStatus('unlinked', 'Aucun fichier lié');
        showToast(activeBackupEncryption
          ? 'Fichier délié. Les prochaines copies restent chiffrées avec le même mot de passe.'
          : 'Fichier délié. Les modifications ne seront plus enregistrées automatiquement.');
      });

      document.getElementById('inputImportJSON').addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) {
          pendingImportSnapshot = null;
          return;
        }
        e.target.value = '';
        fileOperation = true;
        await loadBackupFile(file, null, pendingImportSnapshot);
        fileOperation = false;
        pendingImportSnapshot = null;
        if (activeFileHandle && !fileWriteBlocked && getBackupSnapshot() !== lastSavedFileSnapshot) scheduleAppStateSave();
      });

      applyPrefs();
      updateLegacyBrowserBackup();
      ['input', 'change', 'drop', 'dragend'].forEach(eventName => {
        document.addEventListener(eventName, scheduleAppStateSave);
      });
      renderAll();
      const initialSnap = getEditableStateSnapshot();
      history.last = initialSnap;
      initialEditableSnapshot = initialSnap;
      lastSavedFileSnapshot = JSON.stringify({
        carnet: initialSnap,
        annualWeightMode: appState.annualWeightMode,
        displayPreferences: prefs,
        customWeightedPresets: loadAllCustomWeightedPresets()
      });
      updateHistoryButtons();
      const earlyPanelOpened =
        document.getElementById('homeUpdatesToggle')?.getAttribute('aria-expanded') === 'true' ||
        document.getElementById('homeDemoToggle')?.getAttribute('aria-expanded') === 'true';
      if (!earlyPanelOpened) resetHomeDemoPanels();

      // Recherche et tri des élèves
      document.getElementById('studentSearch').addEventListener('input', e => {
        stFilter = e.target.value;
        renderStudentsView();
      });
      document.getElementById('studentSearch').addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); }
      });
      let studentSortKey = '';
      let studentSortDirection = 1;
      const sortButtons = { firstName: 'btnSortAZ', lastName: 'btnSortLastName', level: 'btnSortGrade' };
      const compareText = (a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base' });
      const sortStudents = key => {
        studentSortDirection = studentSortKey === key ? -studentSortDirection : 1;
        studentSortKey = key;
        const first = s => s.firstName || s.name || '';
        const last = s => s.lastName || '';
        const level = s => s.gradeLevel === 'P' ? 0 : (Number(s.gradeLevel) || 99);
        appState.students.sort((a, b) => {
          if (key === 'lastName' && (!last(a) || !last(b)) && Boolean(last(a)) !== Boolean(last(b))) return last(a) ? -1 : 1;
          if (key === 'level' && (level(a) === 99 || level(b) === 99) && level(a) !== level(b)) return level(a) === 99 ? 1 : -1;
          const result = key === 'firstName' ? compareText(first(a), first(b)) || compareText(last(a), last(b))
            : key === 'lastName' ? compareText(last(a), last(b)) || compareText(first(a), first(b))
            : level(a) - level(b) || compareText(first(a), first(b)) || compareText(last(a), last(b));
          return result * studentSortDirection;
        });
        Object.entries(sortButtons).forEach(([id, buttonId]) => {
          const button = document.getElementById(buttonId);
          if (!button) return;
          const label = id === 'firstName' ? 'Prénom' : id === 'lastName' ? 'Nom' : 'Niveau';
          const orderText = id === key && studentSortDirection === -1 ? 'Z→A' : 'A→Z';
          button.textContent = `${label} (${orderText})`;
          button.classList.toggle('is-active', id === key);
          button.setAttribute('aria-pressed', String(id === key));
          button.setAttribute('aria-label', `Trier par ${label.toLowerCase()}${id === key ? (studentSortDirection === 1 ? ', ordre croissant' : ', ordre décroissant') : ''}`);
        });
        renderAll();
        showToast('Ordre des élèves mis à jour dans tout le carnet');
      };
      Object.entries(sortButtons).forEach(([key, buttonId]) => {
        document.getElementById(buttonId)?.addEventListener('click', () => sortStudents(key));
      });
      const studentDiffHelpDialog = document.getElementById('studentDiffHelpDialog');
      if (studentDiffHelpDialog) {
        document.getElementById('btnCloseStudentDiffHelp')?.addEventListener('click', () => studentDiffHelpDialog.close());
        document.getElementById('btnDoneStudentDiffHelp')?.addEventListener('click', () => studentDiffHelpDialog.close());
        studentDiffHelpDialog.addEventListener('keydown', event => {
          if (event.key === 'Escape') {
            event.preventDefault();
            studentDiffHelpDialog.close();
          }
        });
      }

      // Annuler / rétablir
      document.getElementById('btnUndo').addEventListener('click', undoAction);
      document.getElementById('btnRedo').addEventListener('click', redoAction);
      document.addEventListener('focusin', e => {
        if (e.target && 'value' in e.target) e.target.__focusValue = e.target.value;
      });
      document.addEventListener('keydown', e => {
        const t = e.target;
        const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
        const mod = e.ctrlKey || e.metaKey;
        const key = e.key.toLowerCase();
        if (mod && key === 's' && !e.altKey) {
          e.preventDefault();
          if (!document.documentElement.classList.contains('no-active-group')) {
            document.getElementById('btnExportJSON')?.click();
          }
          return;
        }
        if (mod && (key === 'z' || key === 'y')) {
          // Dans un champ modifié, Ctrl+Z reste l'annulation native du texte
          if (typing && t.value !== t.__focusValue) return;
          e.preventDefault();
          if (key === 'y' || e.shiftKey) redoAction(); else undoAction();
          return;
        }
        if (mod && key === 'k' && !e.altKey) {
          const modalOpen = Boolean(
            document.querySelector('dialog[open]')
            || (typeof window !== 'undefined' && window.ErikaTour && window.ErikaTour.isOpen())
            || ['modalUnsavedObservation', 'modalAddAssignment', 'modalGroup', 'modalCommentBank']
              .some(id => {
                const el = document.getElementById(id);
                return el && !el.classList.contains('hidden');
              })
          );
          if (modalOpen || document.documentElement.classList.contains('no-active-group')) return;
          const target = appState.activeView === 'viewStudents' ? 'studentSearch' : 'headerStudentSearch';
          const targetEl = document.getElementById(target);
          if (!targetEl) return;
          e.preventDefault();
          targetEl.focus({ preventScroll: true });
          if (typeof targetEl.select === 'function') targetEl.select();
          return;
        }
        // #23 : Cotation clavier discrète (touches 1-5 au primaire, 1-4 au préscolaire) dans la grille d'observation
        if (!mod && !e.altKey && !typing && appState.activeView === 'viewQuickObs' && /^[1-5]$/.test(e.key)) {
          const modalOpen = Boolean(
            document.querySelector('dialog[open]')
            || ['modalUnsavedObservation', 'modalAddAssignment', 'modalGroup', 'modalCommentBank']
              .some(id => {
                const el = document.getElementById(id);
                return el && !el.classList.contains('hidden');
              })
          );
          if (!modalOpen && (!prefs || prefs.obsStudentListMode !== 'table')) {
            const sub = typeof getCurrentSubjectConfig === 'function' ? getCurrentSubjectConfig() : null;
            const isPresco = Boolean(sub && sub.prescoOnly);
            const idx = Number(e.key) - 1;
            const colKeys = isPresco ? ['A', 'C', 'D', 'E'] : ['A', 'B', 'C', 'D', 'E'];
            if (idx >= 0 && idx < colKeys.length) {
              const targetFam = colKeys[idx];
              const tbody = document.getElementById('sgMatrixBody');
              if (tbody) {
                const activeRows = [...tbody.querySelectorAll('tr:not(.qo-excluded-row):not(.qo-formative-row)')];
                const focusedRow = document.activeElement && document.activeElement.closest ? document.activeElement.closest('#sgMatrixBody tr') : null;
                let rowToGrade = focusedRow && activeRows.includes(focusedRow) ? focusedRow : null;
                if (!rowToGrade) {
                  rowToGrade = activeRows.find(r => !r.querySelector('button[aria-pressed="true"]')) || activeRows[0] || null;
                }
                if (rowToGrade) {
                  const btn = rowToGrade.querySelector(`button[data-rubric-key*="_${targetFam}_"]:not(:disabled)`);
                  if (btn) {
                    e.preventDefault();
                    const rowIndex = activeRows.indexOf(rowToGrade);
                    btn.click();
                    window.setTimeout(() => {
                      const nextRows = [...document.querySelectorAll('#sgMatrixBody tr:not(.qo-excluded-row):not(.qo-formative-row)')];
                      const nextRow = nextRows[rowIndex + 1] || nextRows[rowIndex];
                      const nextBtn = nextRow && nextRow.querySelector('button[data-rubric-key]:not(:disabled)');
                      if (nextBtn) nextBtn.focus({ preventScroll: true });
                    }, 0);
                    return;
                  }
                }
              }
            }
          }
        }
        if (e.key === '/' && !mod && !typing) {
          const modalOpen = Boolean(
            document.querySelector('dialog[open]')
            || (typeof window !== 'undefined' && window.ErikaTour && window.ErikaTour.isOpen())
            || ['modalUnsavedObservation', 'modalAddAssignment', 'modalGroup', 'modalCommentBank']
              .some(id => {
                const el = document.getElementById(id);
                return el && !el.classList.contains('hidden');
              })
          );
          if (modalOpen) return;
          if (document.documentElement.classList.contains('no-active-group')) return;
          const target = appState.activeView === 'viewStudents'
            ? 'studentSearch'
            : 'headerStudentSearch';
          const targetEl = document.getElementById(target);
          if (!targetEl) return;
          e.preventDefault();
          ignoreNextSlashTarget = targetEl;
          ignoreNextSlashUntil = Date.now() + 200;
          targetEl.focus({ preventScroll: true });
        }
        if (e.key === 'Escape') {
          closeSettingsPanel();
          if (topbarMoreMenu && !topbarMoreMenu.classList.contains('hidden')) {
            closeTopbarMoreMenu();
            topbarMoreBtn?.focus({ preventScroll: true });
          }
        }
      });

      // #20 : Indicateur de défilement en bas du menu latéral gauche (rend visible les matières sous le pli)
      const sidebarSectionsEl = document.querySelector('.test-sidebar-sections');
      if (sidebarSectionsEl) {
        const updateSidebarScrollCue = () => {
          const hasMore = sidebarSectionsEl.scrollHeight - sidebarSectionsEl.scrollTop - sidebarSectionsEl.clientHeight > 8;
          sidebarSectionsEl.classList.toggle('has-more-below', hasMore);
        };
        sidebarSectionsEl.addEventListener('scroll', updateSidebarScrollCue, { passive: true });
        window.addEventListener('resize', updateSidebarScrollCue);
        if (typeof MutationObserver === 'function') {
          new MutationObserver(updateSidebarScrollCue).observe(sidebarSectionsEl, { childList: true, subtree: true });
        }
        window.setTimeout(updateSidebarScrollCue, 120);
      }

      // Options d'affichage
      const settingsPanel = document.getElementById('settingsPanel');
      const settingsBtn = document.getElementById('btnSettings');
      const topbarMoreBtn = document.getElementById('btnTopbarMore');
      const topbarMoreMenu = document.getElementById('topbarMoreMenu');
      const closeTopbarMoreMenu = () => {
        if (!topbarMoreMenu || !topbarMoreBtn) return;
        topbarMoreMenu.classList.add('hidden');
        topbarMoreBtn.setAttribute('aria-expanded', 'false');
      };
      if (topbarMoreBtn && topbarMoreMenu) {
        topbarMoreBtn.addEventListener('click', e => {
          e.stopPropagation();
          closeSettingsPanel();
          const open = topbarMoreMenu.classList.toggle('hidden') === false;
          topbarMoreBtn.setAttribute('aria-expanded', String(open));
        });
        topbarMoreMenu.addEventListener('click', () => closeTopbarMoreMenu());
      }
      document.getElementById('btnDashSaveNow')?.addEventListener('click', () => {
        document.getElementById('btnExportJSON')?.click();
      });
      document.getElementById('fileSyncStatus')?.addEventListener('click', () => {
        document.getElementById('btnExportJSON')?.click();
      });
      const backupHelpDialog = document.getElementById('backupHelpDialog');
      const openBackupHelp = () => {
        closeSettingsPanel();
        closeTopbarMoreMenu();
        backupHelpDialog.showModal();
      };
      document.getElementById('btnBackupHelp')?.addEventListener('click', openBackupHelp);
      document.getElementById('btnTopbarBackupHelp')?.addEventListener('click', openBackupHelp);
      document.getElementById('btnSettingsBackupHelp')?.addEventListener('click', openBackupHelp);
      document.getElementById('btnClearPersonalDraft')?.addEventListener('click', () => {
        if (typeof clearPersonalDeviceDraft === 'function') clearPersonalDeviceDraft();
        showToast('Brouillon local effacé de ce navigateur.');
      });
      document.getElementById('homeBtnRestorePersonalDraft')?.addEventListener('click', () => {
        try {
          const raw = window.localStorage.getItem(PERSONAL_DEVICE_DRAFT_KEY);
          if (!raw) { updatePersonalDraftBannerUI(); showToast('Aucun brouillon local trouvé.'); return; }
          const { importedState, importedPrefs, importedPresets } = parseBackup(raw);
          restoreCustomWeightedPresets(importedPresets);
          landingPortalRequested = false;
          appState = importedState;
          applyActiveSubjects(appState);
          Object.assign(prefs, importedPrefs, { personalDeviceDraft: true });
          carnetIsSaved = false;
          applyPrefs();
          history.undo = [];
          history.redo = [];
          history.last = getEditableStateSnapshot();
          initialEditableSnapshot = getEditableStateSnapshot();
          lastSavedFileSnapshot = '';
          updateHistoryButtons();
          renderAll();
          setFileSyncStatus('pending', 'Brouillon restauré — pensez à sauvegarder un fichier');
          showToast('Brouillon local restauré. Pensez à enregistrer votre fichier de sauvegarde.');
        } catch (err) {
          console.error('Impossible de restaurer le brouillon local.', err);
          showToast('Impossible de restaurer ce brouillon local.');
        }
      });
      document.getElementById('homeBtnDismissPersonalDraft')?.addEventListener('click', () => {
        if (typeof clearPersonalDeviceDraft === 'function') clearPersonalDeviceDraft();
        showToast('Brouillon local effacé.');
      });
      // #4 : Replier/déplier la barre latérale gauche sur ordinateur + bascule Vue complète / Vue saisie
      document.getElementById('btnToggleSidebarCollapse')?.addEventListener('click', () => {
        prefs.sidebarCollapsed = !prefs.sidebarCollapsed;
        applyPrefs();
        window.setTimeout(() => {
          if (typeof updateGradebookTopScroll === 'function') updateGradebookTopScroll();
        }, 220);
      });
      document.querySelectorAll('[data-gb-density]').forEach(btn => {
        btn.addEventListener('click', () => {
          const next = btn.getAttribute('data-gb-density') === 'grading' ? 'grading' : 'full';
          if (prefs.gradebookDensity === next) return;
          prefs.gradebookDensity = next;
          applyPrefs();
          if (appState.activeView === 'viewGradebook') renderGradebookView();
        });
      });
      document.getElementById('btnSettingsEncryptedBackup')?.addEventListener('click', () => {
        closeSettingsPanel();
        if (typeof ensureActiveObservationCommittedBeforeFileSave === 'function' && !ensureActiveObservationCommittedBeforeFileSave()) return;
        saveEncryptedJsonFileSmart();
      });

      // Tiroir de navigation mobile (<= 900px)
      const mobileSidebarBtn = document.getElementById('btnMobileSidebarToggle');
      const mobileSidebarBackdrop = document.getElementById('sidebarMobileBackdrop');
      const appSidebarEl = document.getElementById('appSidebar');
      const closeMobileSidebar = () => {
        document.body.classList.remove('mobile-sidebar-open');
        if (mobileSidebarBackdrop) mobileSidebarBackdrop.classList.add('hidden');
        if (mobileSidebarBtn) mobileSidebarBtn.setAttribute('aria-expanded', 'false');
      };
      if (mobileSidebarBtn) {
        mobileSidebarBtn.addEventListener('click', e => {
          e.stopPropagation();
          const willOpen = !document.body.classList.contains('mobile-sidebar-open');
          document.body.classList.toggle('mobile-sidebar-open', willOpen);
          if (mobileSidebarBackdrop) mobileSidebarBackdrop.classList.toggle('hidden', !willOpen);
          mobileSidebarBtn.setAttribute('aria-expanded', String(willOpen));
        });
      }
      if (mobileSidebarBackdrop) {
        mobileSidebarBackdrop.addEventListener('click', closeMobileSidebar);
      }
      if (appSidebarEl) {
        appSidebarEl.addEventListener('click', event => {
          if (!document.body.classList.contains('mobile-sidebar-open')) return;
          const btn = event.target.closest('button, a');
          if (!btn) return;
          // Laisser le tiroir ouvert si on déplie seulement un groupe de matières ou le sélecteur de groupe
          if (btn.id === 'btnSidebarGroupChoice' || btn.getAttribute('aria-controls') === 'subjectSubTabsContainer') return;
          closeMobileSidebar();
        });
      }
      document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && document.body.classList.contains('mobile-sidebar-open')) {
          closeMobileSidebar();
        }
      });

      // Aide Paliers & Cotes ILSS dans la barre du carnet
      const ilssLegendBtn = document.getElementById('btnIlssLegendHelp');
      const ilssLegendPopover = document.getElementById('ilssLegendPopover');
      const closeIlssLegend = () => {
        if (!ilssLegendPopover || !ilssLegendBtn) return;
        ilssLegendPopover.classList.add('hidden');
        ilssLegendBtn.setAttribute('aria-expanded', 'false');
      };
      if (ilssLegendBtn && ilssLegendPopover) {
        ilssLegendBtn.addEventListener('click', event => {
          event.stopPropagation();
          const open = ilssLegendPopover.classList.toggle('hidden') === false;
          ilssLegendBtn.setAttribute('aria-expanded', String(open));
        });
        document.addEventListener('click', event => {
          if (!ilssLegendPopover.contains(event.target) && !ilssLegendBtn.contains(event.target)) closeIlssLegend();
        });
        document.addEventListener('keydown', event => {
          if (event.key === 'Escape' && !ilssLegendPopover.classList.contains('hidden')) closeIlssLegend();
        });
      }
      document.getElementById('btnCloseBackupHelp').addEventListener('click', () => backupHelpDialog.close());
      document.getElementById('btnDoneBackupHelp').addEventListener('click', () => backupHelpDialog.close());
      backupHelpDialog.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          backupHelpDialog.close();
        }
      });
      const privacyPolicyDialog = document.getElementById('privacyPolicyDialog');
      const privacyPolicyFrame = privacyPolicyDialog?.querySelector('iframe');
      const syncPrivacyFrameTheme = () => {
        try {
          const privRoot = privacyPolicyFrame?.contentDocument?.documentElement;
          if (privRoot) {
            const isDark = document.documentElement.classList.contains('theme-dark');
            privRoot.classList.toggle('theme-dark', isDark);
            privRoot.classList.toggle('theme-light', !isDark);
          }
        } catch {}
      };
      privacyPolicyFrame?.addEventListener('load', syncPrivacyFrameTheme);
      document.getElementById('btnPrivacyPolicy').addEventListener('click', () => {
        openPrivacyPolicyModal();
        syncPrivacyFrameTheme();
      });
      document.getElementById('homeBtnPrivacy')?.addEventListener('click', syncPrivacyFrameTheme);
      document.getElementById('btnClosePrivacyPolicy').addEventListener('click', () => privacyPolicyDialog.close());
      privacyPolicyDialog.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
          event.preventDefault();
          privacyPolicyDialog.close();
        }
      });
      const referencesDialog = document.getElementById('referencesDialog');
      document.getElementById('btnReferences').addEventListener('click', () => {
        closeSettingsPanel();
        referencesDialog.showModal();
      });
      document.getElementById('btnCloseReferences').addEventListener('click', () => referencesDialog.close());
      window.closeSettingsPanel = () => {
        settingsPanel.classList.add('hidden');
        settingsBtn.setAttribute('aria-expanded', 'false');
      };
      settingsBtn.addEventListener('click', e => {
        e.stopPropagation();
        closeTopbarMoreMenu();
        const open = settingsPanel.classList.toggle('hidden') === false;
        settingsBtn.setAttribute('aria-expanded', String(open));
      });
      document.getElementById('btnFullscreen')?.addEventListener('click', () => closeSettingsPanel());
      document.getElementById('btnCloseCarnet')?.addEventListener('click', () => closeSettingsPanel());
      document.addEventListener('click', e => {
        if (!settingsPanel.contains(e.target) && e.target !== settingsBtn && !settingsBtn.contains(e.target)) closeSettingsPanel();
        if (topbarMoreMenu && topbarMoreBtn && !topbarMoreMenu.contains(e.target) && e.target !== topbarMoreBtn && !topbarMoreBtn.contains(e.target)) closeTopbarMoreMenu();
      });
      document.addEventListener('pointerdown', event => {
        if (event.target.closest('.column-color-trigger, .column-color-popover')) return;
        document.querySelectorAll('.column-color-popover').forEach(popover => popover.classList.add('hidden'));
        document.querySelectorAll('.column-color-trigger').forEach(trigger => trigger.setAttribute('aria-expanded', 'false'));
      });
      settingsPanel.querySelectorAll('.sp-seg button').forEach(b => b.addEventListener('click', () => {
        prefs[b.parentElement.getAttribute('data-pref')] = b.getAttribute('data-val');
        applyPrefs();
      }));
      const textSizeSlider = document.getElementById('spTextSize');
      if (textSizeSlider) {
        textSizeSlider.addEventListener('input', event => {
          prefs.textSize = ['xs', 'sm', 'md', 'lg', 'xl'][Number(event.target.value)];
          applyPrefs();
          scheduleAppStateSave();
        });
      }
      const accentColorInput = document.getElementById('spAccentColor');
      if (accentColorInput) {
        accentColorInput.addEventListener('input', event => {
          setEffectiveAccentColor(event.target.value);
          applyPrefs();
        });
        accentColorInput.addEventListener('change', event => {
          setEffectiveAccentColor(event.target.value);
          applyPrefs();
          scheduleAppStateSave();
        });
      }
      document.querySelectorAll('#spAccentSwatches [data-accent-preset]').forEach(btn => {
        btn.addEventListener('click', () => {
          const hex = btn.getAttribute('data-accent-preset');
          if (!hex) return;
          setEffectiveAccentColor(hex);
          applyPrefs();
          scheduleAppStateSave();
        });
      });
      const resetAccentBtn = document.getElementById('btnResetAccentColor');
      if (resetAccentBtn) {
        resetAccentBtn.addEventListener('click', () => {
          setEffectiveAccentColor(DEFAULT_ACCENT_COLOR);
          applyPrefs();
          scheduleAppStateSave();
        });
      }
      settingsPanel.querySelectorAll('[data-pref-check]').forEach(cb => cb.addEventListener('change', () => {
        const key = cb.getAttribute('data-pref-check');
        prefs[key] = cb.checked;
        if (key === 'perTermAccent' && cb.checked) {
          const termKey = getActiveTermKeyForPrefs();
          prefs.accentColorsByTerm = (prefs.accentColorsByTerm && typeof prefs.accentColorsByTerm === 'object') ? prefs.accentColorsByTerm : {};
          if (!isValidHexColor(prefs.accentColorsByTerm[termKey])) {
            prefs.accentColorsByTerm[termKey] = normalizeAccentHex(prefs.accentColor, prefs.palette);
          }
        }
        applyPrefs();
        scheduleAppStateSave();
        if (key === 'coloredColumns' && appState.activeView === 'viewGradebook') renderGradebookView();
        if (key === 'includeModifiedInAverage') {
          if (appState.activeView === 'viewGradebook') updateGradebookRowSummaryOnly();
          else if (appState.activeView === 'viewHome') renderHomeView();
        }
        if (key === 'personalDeviceDraft') {
          if (cb.checked) {
            if (typeof savePersonalDeviceDraftIfEnabled === 'function') savePersonalDeviceDraftIfEnabled();
            showToast('Mode appareil personnel activé : un brouillon local de secours est conservé.');
          } else {
            if (typeof clearPersonalDeviceDraft === 'function') clearPersonalDeviceDraft();
            showToast('Mode poste partagé rétabli : aucune donnée d’élève conservée dans le navigateur.');
          }
        }
      }));
      window.addEventListener('beforeunload', event => {
        const hasUnlinkedWork = Boolean(!activeFileHandle && !carnetIsSaved && typeof hasActiveGroup === 'function' && hasActiveGroup() && Array.isArray(appState.students) && appState.students.length > 0);
        const needsBackupPrompt = getBackupSnapshot() !== lastSavedFileSnapshot ||
          hasUnlinkedWork ||
          (typeof hasUncommittedObservationDraft === 'function' && hasUncommittedObservationDraft());
        if (needsBackupPrompt) {
          event.preventDefault();
          event.returnValue = '';
        }
      });
      document.getElementById('btnCloseCarnet').addEventListener('click', async () => {
        closeSettingsPanel();
        requestObservationDraftExit(async () => {
          if (activeFileWrite) await activeFileWrite;
          const hasChanges = getBackupSnapshot() !== lastSavedFileSnapshot;
          if (hasChanges && !window.confirm('Ce carnet contient des modifications non sauvegardées. Fermer quand même ?')) return;
          if (!window.confirm('Fermer ce carnet sur ce poste partagé ? Les données affichées dans cet onglet seront effacées.')) return;
          resetCarnetToBlank();
        });
      });

      // Bloc-notes calme au vent : pas de flip sur les spirales, des feuilles variées s'envolent et virevoltent au hasard
      (function initHomeAnimeNotepad() {
        const notepad = document.getElementById('homeAnimeNotepad');
        const leaf1 = document.getElementById('homeNotepadLeaf1');
        const leaf2 = document.getElementById('homeNotepadLeaf2');
        const baseSheet = document.getElementById('homeNotepadBase');
        const castShadow = document.getElementById('homeNotepadCastShadow');
        const flyingLayer = document.getElementById('homeNotepadFlyingLayer');
        if (!notepad || !leaf1 || !leaf2 || !baseSheet || !flyingLayer) return;

        const prefersReduced = () =>
          document.documentElement.classList.contains('reduce-motion') ||
          (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

        const isNotepadVisible = () => {
          if (document.hidden) return false;
          const portal = document.getElementById('homePortal');
          const viewHome = document.getElementById('viewHome');
          return Boolean(portal && !portal.hidden && (!viewHome || !viewHome.classList.contains('hidden')));
        };

        const rand = (min, max) => min + Math.random() * (max - min);
        const pick = list => list[Math.floor(Math.random() * list.length)];
        const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

        const gradePool = [
          { pill: 'A+', cls: 'is-mint' },
          { pill: '95 %', cls: 'is-mint' },
          { pill: 'Très bien', cls: 'is-mint' },
          { pill: 'A', cls: 'is-mint' },
          { pill: '91 %', cls: 'is-mint' },
          { pill: 'A-', cls: 'is-mint' },
          { pill: 'B+', cls: 'is-indigo' },
          { pill: '86 %', cls: 'is-indigo' },
          { pill: 'Adéquat', cls: 'is-sky' },
          { pill: 'B', cls: 'is-indigo' },
          { pill: '82 %', cls: 'is-indigo' },
          { pill: 'B-', cls: 'is-sky' },
          { pill: '78 %', cls: 'is-sky' },
          { pill: 'C+', cls: 'is-amber' },
          { pill: '74 %', cls: 'is-amber' }
        ];
        const lineWidths = ['is-w85', 'is-w80', 'is-w78', 'is-w75', 'is-w70', 'is-w65', 'is-w60', 'is-w55'];
        let lastGradePill = '';

        const buildRandomSheet = () => {
          let chosen = pick(gradePool);
          if (chosen.pill === lastGradePill) {
            chosen = gradePool[(gradePool.indexOf(chosen) + 1 + Math.floor(Math.random() * (gradePool.length - 1))) % gradePool.length];
          }
          lastGradePill = chosen.pill;
          const rows = Array.from({ length: 4 }, (_, idx) => {
            const isDot = idx === 3 ? Math.random() < 0.55 : Math.random() < 0.22;
            return {
              kind: isDot ? 'dot' : 'check',
              cls: isDot ? 'is-sky' : (Math.random() < 0.52 ? 'is-mint' : 'is-indigo'),
              w: pick(lineWidths)
            };
          });
          return { pill: chosen.pill, cls: chosen.cls, rows };
        };

        const renderSheetBodyHtml = tpl => `
          <div class="sheet-header-row">
            <span class="sheet-pill ${tpl.cls}">${tpl.pill}</span>
            <span class="sheet-line is-title"></span>
          </div>
          ${tpl.rows.map(r => r.kind === 'check'
            ? `<div class="sheet-row"><span class="sheet-check ${r.cls}">✓</span><span class="sheet-line ${r.w}"></span></div>`
            : `<div class="sheet-row"><span class="sheet-dot ${r.cls}"></span><span class="sheet-line ${r.w}"></span></div>`
          ).join('')}
        `;

        let stackSheets = [buildRandomSheet(), buildRandomSheet(), buildRandomSheet()];
        const applyStackTemplates = () => {
          const b1 = leaf1.querySelector('.sheet-body');
          const b2 = leaf2.querySelector('.sheet-body');
          const bb = baseSheet.querySelector('.sheet-body');
          if (b1) b1.innerHTML = renderSheetBodyHtml(stackSheets[0]);
          if (b2) b2.innerHTML = renderSheetBodyHtml(stackSheets[1]);
          if (bb) bb.innerHTML = renderSheetBodyHtml(stackSheets[2]);
        };
        const advanceStackTemplates = () => {
          const detachedTpl = stackSheets[0];
          stackSheets = [stackSheets[1], stackSheets[2], buildRandomSheet()];
          applyStackTemplates();
          return detachedTpl;
        };

        // Pages posées calmement (légère brise subtile, aucun flip sur les spirales)
        const pages = [
          { el: leaf1, angle: 2.5, settle: 0 },
          { el: leaf2, angle: 0.8, settle: 0 }
        ];
        const flyers = [];
        let lastDirSector = -1;
        let rafId = null;
        let lastTime = 0;
        let simTime = 0;
        let nextTearAt = 2.4;

        const spawnTornSheet = () => {
          if (prefersReduced() || !isNotepadVisible()) return;
          if (flyers.length >= 3) return;

          // La feuille du dessus se détache réellement et découvre une nouvelle note aléatoire
          const detachedTpl = advanceStackTemplates();
          pages[0].settle = 10;
          pages[1].settle = 4;

          const el = document.createElement('div');
          el.className = 'notepad-flying-sheet';
          el.innerHTML = `
            <div class="sheet-face sheet-face--front">
              <div class="sheet-body" style="padding-top:11px">${renderSheetBodyHtml(detachedTpl)}</div>
              <div class="sheet-curl-shade"></div>
            </div>
            <div class="sheet-face sheet-face--back">
              <div class="sheet-back-lines"></div>
            </div>
          `;
          flyingLayer.appendChild(el);

          // 6 directions aléatoires bien variées (jamais 2 fois la même de suite)
          const sectors = [
            { vx: [110, 165], vy: [-85, -45], spin: 1 },    // haut-droite
            { vx: [135, 190], vy: [-18, 22], spin: 1 },     // glisse vers la droite
            { vx: [-170, -110], vy: [-82, -40], spin: -1 }, // haut-gauche
            { vx: [-185, -125], vy: [-14, 24], spin: -1 },  // glisse vers la gauche
            { vx: [45, 105], vy: [-120, -78], spin: 1 },    // envolée haute droite
            { vx: [-105, -45], vy: [-118, -76], spin: -1 }  // envolée haute gauche
          ];
          let sIdx = Math.floor(Math.random() * sectors.length);
          if (sIdx === lastDirSector) sIdx = (sIdx + 1 + Math.floor(Math.random() * (sectors.length - 1))) % sectors.length;
          lastDirSector = sIdx;
          const sec = sectors[sIdx];

          flyers.push({
            el,
            age: 0,
            life: rand(3.1, 4.1),
            x: 0,
            y: -4,
            vx: rand(sec.vx[0], sec.vx[1]),
            vy: rand(sec.vy[0], sec.vy[1]),
            windAx: rand(sec.vx[0], sec.vx[1]) * 0.2,
            windAy: rand(-10, 18),
            // Virevolte souple dans l'air (balancement + tourbillon doux recto-verso)
            swayFreq: rand(2.4, 3.6),
            swayPhase: rand(0, Math.PI * 2),
            swayAmpX: rand(14, 28),
            swayAmpY: rand(26, 46),
            rotZ: -5,
            rotZRate: sec.spin * rand(28, 52),
            twirlXRate: rand(42, 78) * (Math.random() < 0.5 ? 1 : -1),
            twirlYRate: sec.spin * rand(70, 125),
            twirlPhase: rand(0, Math.PI * 2)
          });
        };

        const tick = now => {
          rafId = null;
          if (prefersReduced() || !isNotepadVisible()) return;
          if (!lastTime) lastTime = now;
          const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
          lastTime = now;
          simTime += dt;

          if (simTime >= nextTearAt) {
            spawnTornSheet();
            nextTearAt = simTime + rand(5.5, 9.5);
          }

          // Légère respiration très subtile des pages posées (sans flip)
          const breeze1 = 2.4 + Math.sin(simTime * 1.25) * 1.4 + Math.sin(simTime * 2.4 + 0.8) * 0.6;
          const breeze2 = 0.8 + Math.sin(simTime * 1.25 - 0.5) * 0.5;
          const restAngles = [Math.max(0.6, breeze1), Math.max(0.2, breeze2)];

          pages.forEach((pg, idx) => {
            pg.settle *= Math.exp(-5.5 * dt);
            const targetAngle = restAngles[idx] + pg.settle;
            pg.angle += (targetAngle - pg.angle) * Math.min(1, dt * 10);
            const zBase = idx === 0 ? 2.4 : 1.1;
            const swayY = -pg.angle * 0.08;
            pg.el.style.transform = `translateZ(${zBase}px) rotateX(${pg.angle.toFixed(2)}deg) rotateY(${swayY.toFixed(2)}deg)`;

            const shade = pg.el.querySelector('.sheet-curl-shade');
            if (shade) {
              shade.style.opacity = (0.16 + clamp(pg.angle / 30, 0, 1) * 0.2).toFixed(2);
            }
          });

          if (castShadow) {
            castShadow.style.opacity = (clamp(pages[0].angle / 40, 0, 1) * 0.16).toFixed(2);
          }

          // Vol en virevolte réaliste des feuilles détachées
          for (let i = flyers.length - 1; i >= 0; i--) {
            const f = flyers[i];
            f.age += dt;
            const progress = f.age / f.life;
            if (progress >= 1) {
              f.el.remove();
              flyers.splice(i, 1);
              continue;
            }
            const drag = Math.exp(-0.46 * dt);
            f.vx = f.vx * drag + f.windAx * dt;
            f.vy = f.vy * drag + f.windAy * dt;

            const wave = Math.sin(f.age * f.swayFreq + f.swayPhase);
            const waveCos = Math.cos(f.age * f.swayFreq + f.swayPhase);

            f.x += (f.vx + waveCos * f.swayAmpX) * dt;
            f.y += (f.vy + wave * f.swayAmpY) * dt;

            const rotZ = f.rotZ + f.rotZRate * f.age + waveCos * 12;
            const rotX = 14 + Math.sin(f.age * 1.9 + f.twirlPhase) * 32 + f.twirlXRate * Math.sin(progress * Math.PI) * 0.45;
            const rotY = f.twirlYRate * f.age + wave * 24;
            const scale = 1 - progress * 0.16;
            const opacity = progress < 0.7
              ? 1
              : Math.max(0, 1 - Math.pow((progress - 0.7) / 0.3, 1.5));

            f.el.style.transform = `translate3d(${f.x.toFixed(1)}px, ${f.y.toFixed(1)}px, 0px) rotateZ(${rotZ.toFixed(1)}deg) rotateX(${rotX.toFixed(1)}deg) rotateY(${rotY.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
            f.el.style.opacity = opacity.toFixed(3);
          }

          rafId = window.requestAnimationFrame(tick);
        };

        const ensureRunning = () => {
          if (rafId || prefersReduced() || !isNotepadVisible()) return;
          lastTime = 0;
          rafId = window.requestAnimationFrame(tick);
        };

        notepad.addEventListener('click', () => {
          if (prefersReduced()) return;
          spawnTornSheet();
          nextTearAt = simTime + rand(5.5, 9.5);
          ensureRunning();
        });
        document.addEventListener('visibilitychange', () => {
          if (!document.hidden) ensureRunning();
        });
        const portalEl = document.getElementById('homePortal');
        if (portalEl && typeof MutationObserver === 'function') {
          new MutationObserver(() => ensureRunning()).observe(portalEl, { attributes: true, attributeFilter: ['hidden'] });
        }
        applyStackTemplates();
        ensureRunning();
      })();

      window.__carnetReady = true;
      if (typeof window.__carnetCleanupEarlyBoot === 'function') {
        window.__carnetCleanupEarlyBoot();
      }
      document.querySelectorAll('.is-boot-pending').forEach(el => {
        el.classList.remove('is-boot-pending');
        el.removeAttribute('aria-busy');
      });
      if (window.__carnetPendingImportFile) {
        const earlyFile = window.__carnetPendingImportFile;
        window.__carnetPendingImportFile = null;
        fileOperation = true;
        Promise.resolve(loadBackupFile(earlyFile, null, null)).finally(() => {
          fileOperation = false;
        });
      } else if (window.__carnetPendingClickId) {
        const pendingId = window.__carnetPendingClickId;
        window.__carnetPendingClickId = null;
        document.getElementById(pendingId)?.click();
      }
    });
