/*
 * ============================================================================
 * CHANGE LOG (Max 5 entries — newest on top, oldest removed when > 5)
 * v2.17.1 | December 9, 2026, 04:08 PM | [Fix] Replaced illustrative QR graphic in tutorial-1-access.jpg with a real scannable QR code for https://rstfsox.vercel.app and cache-busted its URL to ?v=2.17.1.
 * v2.17.0 | December 9, 2026, 03:45 PM | [New Feature] Created dual-mode App Tutorial & Interactive Walk-Along engine (2-button welcome picker, 6-panel device-aware comic reader, non-blocking live spotlight walk-along with real button/input interaction, repeat confirmation, deactivation toggle, and Tutorial-First startup/login sequencing).
 * ============================================================================
 */
(function () {
  'use strict';

  function initTutorial() {
    const app = window.RSTFApp;
    if (!app) return;

    const state = app.getState();
    const KEYS = app.STORAGE_KEYS;

    const pickerOverlay = document.getElementById('tutorial-picker-overlay');
    const comicOverlay = document.getElementById('tutorial-comic-overlay');
    const walkthroughOverlay = document.getElementById('walkthrough-overlay');
    const spotlightEl = document.getElementById('walkthrough-spotlight');
    const walkthroughCard = document.getElementById('walkthrough-card');

    if (!pickerOverlay || !comicOverlay || !walkthroughOverlay || !walkthroughCard) return;

    let currentComicIndex = 0;
    let currentStepIndex = 0;
    let walkthroughActive = false;
    let pendingDailyComicAfterClose = false;
    let sessionTutorialHandled = false;
    let swipeStartX = 0;
    let swipeStartY = 0;
    let walkthroughObserver = null;
    let walkthroughRepositionTimer = null;

    function isMobileMode() {
      return window.innerWidth < 768;
    }

    function isDisabled() {
      return Boolean(app.safeLoad(KEYS.TUTORIAL_DISABLED, false));
    }

    function syncDisableCheckboxes() {
      const disabled = isDisabled();
      ['chk-tutorial-disable-picker', 'chk-tutorial-disable-comic', 'chk-tutorial-disable-walkthrough'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.checked = disabled;
      });
      const autoToggle = document.getElementById('profile-tutorial-autotoggle');
      if (autoToggle) autoToggle.checked = !disabled;
    }

    function setDisabled(val) {
      app.safeSave(KEYS.TUTORIAL_DISABLED, Boolean(val));
      syncDisableCheckboxes();
    }

    function bindDisableCheckbox(id, invert) {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('change', () => {
        const nextDisabled = invert ? !el.checked : el.checked;
        setDisabled(nextDisabled);
        app.showToast(nextDisabled
          ? 'Auto-tutorials turned off. You can reopen them anytime from the menu.'
          : 'Auto-tutorials turned on for startup & sign-in.');
      });
    }

    bindDisableCheckbox('chk-tutorial-disable-picker', false);
    bindDisableCheckbox('chk-tutorial-disable-comic', false);
    bindDisableCheckbox('chk-tutorial-disable-walkthrough', false);
    bindDisableCheckbox('profile-tutorial-autotoggle', true);
    syncDisableCheckboxes();

    function anyTutorialOpen() {
      return !pickerOverlay.classList.contains('hidden') ||
        !comicOverlay.classList.contains('hidden') ||
        !walkthroughOverlay.classList.contains('hidden');
    }

    function finishTutorialFlow() {
      pickerOverlay.classList.add('hidden');
      comicOverlay.classList.add('hidden');
      stopWalkthroughOverlayOnly();
      if (pendingDailyComicAfterClose) {
        pendingDailyComicAfterClose = false;
        setTimeout(() => {
          if (typeof app.openDailyComicIfDue === 'function') {
            app.openDailyComicIfDue();
          }
        }, 180);
      }
    }

    function openWelcomePicker() {
      syncDisableCheckboxes();
      comicOverlay.classList.add('hidden');
      stopWalkthroughOverlayOnly();
      pickerOverlay.classList.remove('hidden');
    }

    // ========================================================================
    // PART 1: SINGLE-PANEL TUTORIAL COMIC READER
    // ========================================================================
    function getComicPanels() {
      const mobile = isMobileMode();
      return [
        {
          src: './tutorial/tutorial-1-access.jpg?v=2.17.1',
          title: 'Step 1: Opening the App',
          caption: 'Open your browser and type rstfsox.vercel.app, or point your phone camera at the official 2026 RSTF QR Code.'
        },
        {
          src: './tutorial/tutorial-2-register.jpg',
          title: 'Step 2: Register & Sign In',
          caption: 'Tap the top-right Profile icon, switch to Register, fill in your details, and confirm to unlock your Profile ID, QR Check-In, and Exhibit Heart Voting.'
        },
        mobile ? {
          src: './tutorial/tutorial-3-nav-mobile.jpg',
          title: 'Step 3: Navigating on Mobile',
          caption: 'Tap the top-left ☰ Menu button to open every app section, or use the quick Bottom Tabs (Home, Events, Chats, Info).'
        } : {
          src: './tutorial/tutorial-3-nav-desktop.jpg',
          title: 'Step 3: Navigating on Desktop',
          caption: 'Use the Left Sidebar to jump between sections, type in the top Search Bar anytime, and use the top-right buttons for Public Chat and Profile.'
        },
        {
          src: './tutorial/tutorial-4-exhibits.jpg',
          title: 'Step 4: Exploring & Rating Exhibits',
          caption: 'Browse science project cards, tap Details to read more, and tap 1 to 5 Hearts (♥) to rate your favorites (sign in first to vote).'
        },
        {
          src: './tutorial/tutorial-5-chat.jpg',
          title: 'Step 5: Public Chat & @Myna AI',
          caption: 'Open RSTF Public Chat to join #General, #Help, #Exhibits, or #Notices, cheer for your division, and type @Myna to ask our AI guide anything.'
        },
        {
          src: './tutorial/tutorial-6-schedule.jpg',
          title: 'Step 6: Schedule & Announcements',
          caption: 'Check the top Announcement bar, tap the Bell (🔔) icon, watch the Automatic Schedule Tracker, and star (★) sessions on Event Schedule to save them.'
        }
      ];
    }

    function renderComicPanel() {
      const panels = getComicPanels();
      if (currentComicIndex < 0) currentComicIndex = 0;
      if (currentComicIndex >= panels.length) currentComicIndex = panels.length - 1;
      const panel = panels[currentComicIndex];

      const badge = document.getElementById('tutorial-comic-step-badge');
      const titleEl = document.getElementById('tutorial-comic-title');
      const imgEl = document.getElementById('tutorial-comic-img');
      const capEl = document.getElementById('tutorial-comic-caption');
      const dotsEl = document.getElementById('tutorial-comic-dots');
      const prevBtn = document.getElementById('btn-tutorial-comic-prev');
      const nextBtn = document.getElementById('btn-tutorial-comic-next');
      const finishBtn = document.getElementById('btn-tutorial-comic-finish');

      if (badge) badge.textContent = `Panel ${currentComicIndex + 1} of ${panels.length}`;
      if (titleEl) titleEl.textContent = panel.title;
      if (imgEl) {
        imgEl.classList.remove('zoomed');
        imgEl.src = panel.src;
        imgEl.alt = `${panel.title} — Tutorial Comic Panel`;
      }
      if (capEl) capEl.textContent = panel.caption;

      if (dotsEl) {
        dotsEl.innerHTML = panels.map((_, idx) => (
          `<button type="button" class="tutorial-dot${idx === currentComicIndex ? ' active' : ''}" data-tutorial-dot="${idx}" aria-label="Go to panel ${idx + 1}"></button>`
        )).join('');
      }

      if (prevBtn) prevBtn.disabled = currentComicIndex === 0;
      const isLast = currentComicIndex === panels.length - 1;
      if (nextBtn) {
        nextBtn.textContent = isLast ? 'Start Walk-Along →' : 'Next →';
      }
      if (finishBtn) {
        finishBtn.classList.toggle('hidden', !isLast);
      }
    }

    function openComicTutorial(startIndex = 0) {
      syncDisableCheckboxes();
      pickerOverlay.classList.add('hidden');
      stopWalkthroughOverlayOnly();
      currentComicIndex = startIndex;
      renderComicPanel();
      comicOverlay.classList.remove('hidden');
    }

    document.getElementById('btn-pick-comic-tutorial')?.addEventListener('click', () => {
      openComicTutorial(0);
    });

    document.getElementById('btn-pick-walkthrough')?.addEventListener('click', () => {
      startWalkthrough();
    });

    document.getElementById('btn-skip-tutorial-picker')?.addEventListener('click', () => {
      finishTutorialFlow();
    });

    document.getElementById('btn-close-tutorial-comic')?.addEventListener('click', () => {
      finishTutorialFlow();
    });

    document.getElementById('btn-tutorial-comic-finish')?.addEventListener('click', () => {
      finishTutorialFlow();
    });

    document.getElementById('btn-comic-switch-walkthrough')?.addEventListener('click', () => {
      startWalkthrough();
    });

    document.getElementById('btn-tutorial-comic-prev')?.addEventListener('click', () => {
      if (currentComicIndex > 0) {
        currentComicIndex -= 1;
        renderComicPanel();
      }
    });

    document.getElementById('btn-tutorial-comic-next')?.addEventListener('click', () => {
      const panels = getComicPanels();
      if (currentComicIndex < panels.length - 1) {
        currentComicIndex += 1;
        renderComicPanel();
      } else {
        startWalkthrough();
      }
    });

    document.getElementById('tutorial-comic-dots')?.addEventListener('click', (e) => {
      const dot = e.target.closest('[data-tutorial-dot]');
      if (!dot) return;
      const idx = Number(dot.dataset.tutorialDot);
      if (Number.isInteger(idx)) {
        currentComicIndex = idx;
        renderComicPanel();
      }
    });

    document.getElementById('tutorial-comic-img')?.addEventListener('click', (e) => {
      e.currentTarget.classList.toggle('zoomed');
    });

    const comicStage = document.getElementById('tutorial-comic-stage');
    comicStage?.addEventListener('touchstart', (e) => {
      if (!e.touches || !e.touches.length) return;
      swipeStartX = e.touches[0].clientX;
      swipeStartY = e.touches[0].clientY;
    }, { passive: true });

    comicStage?.addEventListener('touchend', (e) => {
      if (!e.changedTouches || !e.changedTouches.length) return;
      const dx = e.changedTouches[0].clientX - swipeStartX;
      const dy = e.changedTouches[0].clientY - swipeStartY;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        const panels = getComicPanels();
        if (dx < 0 && currentComicIndex < panels.length - 1) {
          currentComicIndex += 1;
          renderComicPanel();
        } else if (dx > 0 && currentComicIndex > 0) {
          currentComicIndex -= 1;
          renderComicPanel();
        }
      }
    }, { passive: true });

    // ========================================================================
    // PART 2: INTERACTIVE WALK-ALONG GUIDE (DESKTOP & MOBILE ADAPTIVE)
    // ========================================================================
    function setChatPracticePreview(enabled) {
      const form = document.getElementById('chat-form');
      const authGate = document.getElementById('chat-auth-gate');
      const chatInput = document.getElementById('chat-input');
      const mentionPopover = document.getElementById('chat-mention-popover');
      const chatPaused = state.settings && (state.settings.chatEnabled === false || String(state.settings.chatEnabled).toLowerCase() === 'false');
      if (enabled) {
        if (!chatPaused && form) {
          form.classList.remove('hidden');
          if (authGate) authGate.classList.add('hidden');
        }
      } else {
        mentionPopover?.classList.add('hidden');
        if (chatInput && (!app.isLoggedInUser || !app.isLoggedInUser())) {
          chatInput.value = '';
        }
        if (typeof app.syncProfileUI === 'function') {
          app.syncProfileUI();
        }
      }
    }

    function closeTransientUi() {
      setChatPracticePreview(false);
      app.closeModal('modal-profile');
      app.closeModal('modal-auth');
      app.closeModal('modal-detail');
      document.getElementById('notifications-popover')?.classList.add('hidden');
      if (app.closeMobileDrawer) app.closeMobileDrawer();
      if (app.closeOrToggleChatPanel) app.closeOrToggleChatPanel(true);
    }

    function isAnyInteractiveModalOpen() {
      return Boolean(document.querySelector('.modal:not(.hidden)'));
    }

    function buildWalkthroughSteps() {
      const mobile = isMobileMode();
      const steps = [
        {
          id: 'welcome',
          myna: './mascot/Myna_Waving_Hand.webp',
          title: 'Welcome! Let’s Walk Through Together',
          body: 'Hi! I’m Myna. You can actually tap glowing buttons and type into boxes during this guide—or just press "Next Step" anytime. Remember, you can always reach this app at rstfsox.vercel.app or by scanning our QR code.',
          target: null,
          interactiveTip: null,
          onEnter: () => {
            closeTransientUi();
            app.navigateTo('home', { skipHash: true });
          }
        },
        {
          id: 'account',
          myna: './mascot/Myna_Help.webp',
          title: 'Register, Sign In & Profile ID',
          body: 'Tap the Profile button at the top-right to open your Account window. New visitors can choose the Register tab (Name, Email, Password, Role, Division, School), while returning users can Sign In to unlock Public Chat, QR Check-In, and Exhibit Heart Ratings.',
          target: '#btn-profile',
          interactiveTip: {
            label: 'Try it now: tap the glowing Profile icon or click below to open the Account window.',
            actionText: 'Open Profile / Register Window',
            onAction: () => app.openProfileModal()
          },
          onEnter: () => {
            app.closeModal('modal-detail');
            if (app.closeMobileDrawer) app.closeMobileDrawer();
            if (app.closeOrToggleChatPanel) app.closeOrToggleChatPanel(true);
            app.navigateTo('home', { skipHash: true });
          }
        }
      ];

      if (mobile) {
        steps.push(
          {
            id: 'mobile-hamburger',
            myna: './mascot/Myna_Main_Page.webp',
            title: 'Open the Hamburger Menu (☰)',
            body: 'On a phone, tap the ☰ Menu button in the top-left corner to slide open the full menu. Give it a tap now (or press Next Step and I will open it for you)!',
            target: '#btn-menu',
            interactiveTip: {
              label: 'Tap the glowing ☰ button above to slide out the menu.',
              actionText: 'Open ☰ Menu for Me',
              onAction: () => {
                if (app.openMobileDrawer) app.openMobileDrawer();
                setTimeout(positionWalkthrough, 240);
              }
            },
            onEnter: () => {
              closeTransientUi();
              app.navigateTo('home', { skipHash: true });
            }
          },
          {
            id: 'mobile-drawer',
            myna: './mascot/Myna_Help.webp',
            title: 'Explore All Menu Sections',
            body: 'Here is the full slide-out menu! From here you can open Home, Event Schedule, Fair Info & Exhibits, Maps & Navigation, Merch, Comics, Venue Check-In, Public Chat, and this Tutorial anytime.',
            target: '#app-sidebar',
            interactiveTip: null,
            onEnter: () => {
              app.closeModal('modal-profile');
              app.closeModal('modal-auth');
              if (app.openMobileDrawer) app.openMobileDrawer();
            }
          },
          {
            id: 'mobile-bottom-nav',
            myna: './mascot/Myna_Happy.webp',
            title: 'Quick Bottom Navigation Tabs',
            body: 'At the bottom of your screen, these four quick tabs let you jump straight to Home, Events, Chats, or Info with a single tap.',
            target: '#bottom-nav',
            interactiveTip: null,
            onEnter: () => {
              closeTransientUi();
              app.navigateTo('home', { skipHash: true });
            }
          }
        );
      } else {
        steps.push(
          {
            id: 'desktop-sidebar',
            myna: './mascot/Myna_Main_Page.webp',
            title: 'Your Left Navigation Sidebar',
            body: 'On desktop, the full navigation menu stays visible on the left! Click any item here to switch between Home, Event Schedule, Fair Info & Exhibits, Maps & Navigation, Merch, Comic Strip, and Public Chat.',
            target: '#app-sidebar',
            interactiveTip: null,
            onEnter: () => {
              closeTransientUi();
              app.navigateTo('home', { skipHash: true });
            }
          },
          {
            id: 'desktop-search',
            myna: './mascot/Myna_Help.webp',
            title: 'Try the Top Search Bar',
            body: 'Looking for a specific exhibit, venue hall, or schedule item? Click the Search bar at the top and try typing a word like "Day 1" or "robot"!',
            target: '.search-pill',
            interactiveTip: {
              label: 'You can click the search box and type right now, or test it with one click:',
              actionText: 'Try Searching "Day 1"',
              onAction: () => {
                const inp = document.getElementById('global-search');
                if (inp) {
                  inp.focus();
                  inp.value = 'Day 1';
                  inp.dispatchEvent(new Event('input', { bubbles: true }));
                }
              }
            },
            onEnter: () => {
              closeTransientUi();
              app.navigateTo('home', { skipHash: true });
            }
          }
        );
      }

      steps.push(
        {
          id: 'announcements',
          myna: './mascot/Myna_Waving_Hand.webp',
          title: 'Stay Updated with Announcements',
          body: 'Tap the Bell (🔔) icon anytime to read Official Advisories from the organizers. Live announcements also appear in the banner right below the top bar so you never miss important updates.',
          target: '#btn-notifications',
          interactiveTip: {
            label: 'Tap the glowing Bell (🔔) icon above to peek at Official Advisories.',
            actionText: 'Open Notifications',
            onAction: () => {
              document.getElementById('btn-notifications')?.click();
              setTimeout(positionWalkthrough, 120);
            }
          },
          onEnter: () => {
            closeTransientUi();
            const searchInp = document.getElementById('global-search');
            if (searchInp && searchInp.value) {
              searchInp.value = '';
              searchInp.dispatchEvent(new Event('input', { bubbles: true }));
            }
            app.navigateTo('home', { skipHash: true });
          }
        },
        {
          id: 'schedule',
          myna: './mascot/Myna_Happy.webp',
          title: 'Event Schedule & Saved Sessions',
          body: 'Welcome to the Event Schedule! You can filter by Day 1 or Day 2, tap any ★ Save button to build your personal itinerary, or check the Automatic Schedule Tracker on the Home screen to see what is happening right now.',
          target: '#view-events .filter-bar',
          interactiveTip: {
            label: 'Try tapping a Day 1 or Day 2 filter chip right above!',
            actionText: null
          },
          onEnter: () => {
            closeTransientUi();
            app.navigateTo('events', { skipHash: true });
          }
        },
        {
          id: 'exhibits',
          myna: './mascot/Myna_playing_with_friend.webp',
          title: 'Browse & Rate Exhibits with Hearts (♥)',
          body: 'Here are the student science Exhibits! Tap "Details" on any project to read its summary, and tap 1 to 5 Hearts (♥) to vote for your favorites. Remember: signing into an account is required before voting.',
          target: () => document.querySelector('#exhibits-grid .exhibit-card') || document.getElementById('exhibits-grid'),
          interactiveTip: {
            label: 'Try tapping Details or tapping the Hearts (♥) on the highlighted project card.',
            actionText: null
          },
          onEnter: () => {
            closeTransientUi();
            app.navigateTo('info', { skipHash: true });
            if (app.activateInfoTab) app.activateInfoTab('exhibits', { skipScroll: true });
          }
        },
        {
          id: 'chat',
          myna: './mascot/Myna_Chat.webp',
          title: 'Public Chat & Tagging @Myna AI',
          body: 'Here is RSTF Public Chat! Switch channels (#General, #Help, #Exhibits, #Notices) at the top, cheer for your division, or click the message box below and type "@Myna" to ask me a question!',
          target: () => {
            const form = document.getElementById('chat-form');
            if (form && !form.classList.contains('hidden')) return form;
            return document.getElementById('chat-panel');
          },
          interactiveTip: {
            label: 'Try clicking the message box and typing "@Myna", or test it below:',
            actionText: 'Try Typing "@Myna" in Chat',
            onAction: (e) => {
              if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
              setChatPracticePreview(true);
              const chatInput = document.getElementById('chat-input');
              if (chatInput) {
                chatInput.focus();
                chatInput.value = '@Myna';
                try { chatInput.setSelectionRange(5, 5); } catch (_) {}
                chatInput.dispatchEvent(new Event('input', { bubbles: true }));
              }
              setTimeout(positionWalkthrough, 60);
            }
          },
          onEnter: () => {
            app.closeModal('modal-profile');
            app.closeModal('modal-auth');
            app.closeModal('modal-detail');
            if (app.closeMobileDrawer) app.closeMobileDrawer();
            app.openChatPanel();
            setChatPracticePreview(true);
          }
        },
        {
          id: 'confirm',
          isConfirm: true,
          myna: './mascot/Myna_winner.webp',
          title: 'Great Job! Need Another Walkthrough?',
          body: 'You’ve explored how to register, navigate, check schedules & announcements, rate exhibits with hearts, and chat with @Myna! Would you like to go through the tour one more time, or are you ready to use the app?',
          target: null,
          interactiveTip: null,
          onEnter: () => {
            closeTransientUi();
            app.navigateTo('home', { skipHash: true });
          }
        }
      );

      return steps;
    }

    function resolveTargetEl(step) {
      if (!step || !step.target) return null;
      const el = typeof step.target === 'function' ? step.target() : document.querySelector(step.target);
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return null;
      return el;
    }

    function positionWalkthrough() {
      if (!walkthroughActive || walkthroughOverlay.classList.contains('hidden')) return;
      const steps = buildWalkthroughSteps();
      const step = steps[Math.min(currentStepIndex, steps.length - 1)];
      if (!step) return;

      const modalOpen = isAnyInteractiveModalOpen();
      const targetEl = (!modalOpen) ? resolveTargetEl(step) : null;

      walkthroughCard.classList.remove('centered', 'docked-bottom', 'floating');

      if (!targetEl) {
        spotlightEl?.classList.add('hidden');
        if (modalOpen) {
          walkthroughCard.classList.add('docked-bottom');
          walkthroughCard.style.top = '';
          walkthroughCard.style.left = '';
          walkthroughCard.style.bottom = '';
        } else {
          walkthroughCard.classList.add('centered');
          walkthroughCard.style.top = '';
          walkthroughCard.style.left = '';
          walkthroughCard.style.bottom = '';
        }
        return;
      }

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const rect = targetEl.getBoundingClientRect();
      const pad = 6;
      const sTop = Math.max(4, rect.top - pad);
      const sLeft = Math.max(4, rect.left - pad);
      const sWidth = Math.min(vw - sLeft - 4, rect.width + pad * 2);
      const sHeight = Math.min(vh - sTop - 4, rect.height + pad * 2);

      if (spotlightEl) {
        spotlightEl.classList.remove('hidden');
        spotlightEl.style.top = `${Math.round(sTop)}px`;
        spotlightEl.style.left = `${Math.round(sLeft)}px`;
        spotlightEl.style.width = `${Math.round(Math.max(24, sWidth))}px`;
        spotlightEl.style.height = `${Math.round(Math.max(24, sHeight))}px`;
      }

      // Position card cleanly without overlapping the highlighted element
      walkthroughCard.classList.add('floating');
      const cardRect = walkthroughCard.getBoundingClientRect();
      const cardW = cardRect.width || Math.min(410, vw - 24);
      const cardH = cardRect.height || 240;
      const margin = 12;

      const spaceBelow = vh - (sTop + sHeight) - margin;
      const spaceAbove = sTop - margin;
      const spaceRight = vw - (sLeft + sWidth) - margin;
      const spaceLeft = sLeft - margin;

      let topPos;
      let leftPos;

      if (!isMobileMode() && sWidth < vw * 0.55 && spaceRight >= cardW + 8) {
        // Place beside sidebar/left element on desktop
        leftPos = Math.min(vw - cardW - margin, sLeft + sWidth + 14);
        topPos = Math.max(margin, Math.min(vh - cardH - margin, sTop + 16));
      } else if (!isMobileMode() && sWidth < vw * 0.55 && spaceLeft >= cardW + 8) {
        // Place beside right-hand chat/header elements on desktop so popovers stay clear
        leftPos = Math.max(margin, sLeft - cardW - 14);
        topPos = Math.max(margin, Math.min(vh - cardH - margin, sTop - 40));
      } else if (spaceBelow >= cardH) {
        topPos = sTop + sHeight + 12;
        leftPos = Math.max(margin, Math.min(vw - cardW - margin, sLeft + (sWidth - cardW) / 2));
      } else if (spaceAbove >= cardH) {
        topPos = sTop - cardH - 12;
        leftPos = Math.max(margin, Math.min(vw - cardW - margin, sLeft + (sWidth - cardW) / 2));
      } else if (spaceBelow >= spaceAbove) {
        topPos = Math.max(margin, vh - cardH - margin);
        leftPos = Math.max(margin, Math.min(vw - cardW - margin, (vw - cardW) / 2));
      } else {
        topPos = margin;
        leftPos = Math.max(margin, Math.min(vw - cardW - margin, (vw - cardW) / 2));
      }

      walkthroughCard.style.top = `${Math.round(topPos)}px`;
      walkthroughCard.style.left = `${Math.round(leftPos)}px`;
      walkthroughCard.style.bottom = 'auto';
    }

    function renderWalkthroughStep(scrollTarget = true) {
      const steps = buildWalkthroughSteps();
      if (currentStepIndex < 0) currentStepIndex = 0;
      if (currentStepIndex >= steps.length) currentStepIndex = steps.length - 1;
      const step = steps[currentStepIndex];

      if (typeof step.onEnter === 'function') {
        step.onEnter();
      }

      const mynaImg = document.getElementById('walkthrough-myna-img');
      const stepPill = document.getElementById('walkthrough-step-pill');
      const devPill = document.getElementById('walkthrough-device-pill');
      const titleEl = document.getElementById('walkthrough-title');
      const bodyEl = document.getElementById('walkthrough-body');
      const tipBox = document.getElementById('walkthrough-interactive-tip');
      const stepActions = document.getElementById('walkthrough-step-actions');
      const confirmActions = document.getElementById('walkthrough-confirm-actions');
      const prevBtn = document.getElementById('btn-walkthrough-prev');
      const nextBtn = document.getElementById('btn-walkthrough-next');

      if (mynaImg && step.myna) mynaImg.src = step.myna;
      if (stepPill) stepPill.textContent = `Step ${currentStepIndex + 1} of ${steps.length}`;
      if (devPill) devPill.textContent = isMobileMode() ? 'Mobile Guide' : 'Desktop Guide';
      if (titleEl) titleEl.textContent = step.title;
      if (bodyEl) bodyEl.textContent = step.body;

      if (tipBox) {
        tipBox.innerHTML = '';
        if (step.interactiveTip) {
          tipBox.classList.remove('hidden');
          const p = document.createElement('span');
          p.textContent = step.interactiveTip.label;
          tipBox.appendChild(p);
          if (step.interactiveTip.actionText && typeof step.interactiveTip.onAction === 'function') {
            const actionBtn = document.createElement('button');
            actionBtn.type = 'button';
            actionBtn.className = 'walkthrough-try-btn';
            actionBtn.textContent = step.interactiveTip.actionText;
            actionBtn.addEventListener('click', (e) => step.interactiveTip.onAction(e));
            tipBox.appendChild(actionBtn);
          }
        } else {
          tipBox.classList.add('hidden');
        }
      }

      const isConfirm = Boolean(step.isConfirm);
      stepActions?.classList.toggle('hidden', isConfirm);
      confirmActions?.classList.toggle('hidden', !isConfirm);
      if (prevBtn) prevBtn.disabled = currentStepIndex === 0;
      if (nextBtn) {
        nextBtn.textContent = currentStepIndex === steps.length - 2 ? 'Finish Tour →' : 'Next Step →';
      }

      syncDisableCheckboxes();

      setTimeout(() => {
        const el = resolveTargetEl(step);
        if (scrollTarget && el && typeof el.scrollIntoView === 'function') {
          try {
            el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
          } catch (_) {}
        }
        positionWalkthrough();
        clearTimeout(walkthroughRepositionTimer);
        walkthroughRepositionTimer = setTimeout(positionWalkthrough, 320);
      }, 90);
    }

    function stopWalkthroughOverlayOnly() {
      if (walkthroughActive) {
        setChatPracticePreview(false);
      }
      walkthroughActive = false;
      walkthroughOverlay.classList.add('hidden');
      spotlightEl?.classList.add('hidden');
      if (walkthroughObserver) {
        walkthroughObserver.disconnect();
        walkthroughObserver = null;
      }
      clearTimeout(walkthroughRepositionTimer);
    }

    function startWalkthrough() {
      syncDisableCheckboxes();
      pickerOverlay.classList.add('hidden');
      comicOverlay.classList.add('hidden');
      walkthroughActive = true;
      currentStepIndex = 0;
      walkthroughOverlay.classList.remove('hidden');

      if (!walkthroughObserver && typeof MutationObserver === 'function') {
        walkthroughObserver = new MutationObserver(() => {
          if (walkthroughActive) {
            clearTimeout(walkthroughRepositionTimer);
            walkthroughRepositionTimer = setTimeout(positionWalkthrough, 60);
          }
        });
        walkthroughObserver.observe(document.body, {
          attributes: true,
          subtree: true,
          attributeFilter: ['class']
        });
      }

      renderWalkthroughStep(true);
    }

    document.getElementById('btn-walkthrough-prev')?.addEventListener('click', () => {
      if (currentStepIndex > 0) {
        currentStepIndex -= 1;
        renderWalkthroughStep(true);
      }
    });

    document.getElementById('btn-walkthrough-next')?.addEventListener('click', () => {
      const steps = buildWalkthroughSteps();
      if (currentStepIndex < steps.length - 1) {
        currentStepIndex += 1;
        renderWalkthroughStep(true);
      }
    });

    document.getElementById('btn-walkthrough-exit')?.addEventListener('click', () => {
      closeTransientUi();
      finishTutorialFlow();
    });

    document.getElementById('btn-walkthrough-repeat')?.addEventListener('click', () => {
      startWalkthrough();
    });

    document.getElementById('btn-walkthrough-done')?.addEventListener('click', () => {
      closeTransientUi();
      finishTutorialFlow();
    });

    document.getElementById('btn-walkthrough-comic')?.addEventListener('click', () => {
      closeTransientUi();
      openComicTutorial(0);
    });

    // Advance automatically when tapping specific live triggers during Mobile Hamburger / Notifications step
    document.getElementById('btn-menu')?.addEventListener('click', () => {
      if (!walkthroughActive) return;
      const steps = buildWalkthroughSteps();
      const cur = steps[currentStepIndex];
      if (cur && cur.id === 'mobile-hamburger') {
        setTimeout(() => {
          if (walkthroughActive && document.getElementById('app-sidebar')?.classList.contains('open')) {
            currentStepIndex += 1;
            renderWalkthroughStep(true);
          }
        }, 260);
      }
    });

    // Reposition spotlight cleanly on viewport changes & scrolling
    window.addEventListener('resize', () => {
      if (!comicOverlay.classList.contains('hidden')) {
        renderComicPanel();
      }
      if (walkthroughActive) {
        positionWalkthrough();
      }
    });

    document.getElementById('main-content')?.addEventListener('scroll', () => {
      if (walkthroughActive) positionWalkthrough();
    }, { passive: true });

    document.addEventListener('keydown', (e) => {
      if (!comicOverlay.classList.contains('hidden')) {
        const panels = getComicPanels();
        if (e.key === 'ArrowRight' && currentComicIndex < panels.length - 1) {
          currentComicIndex += 1;
          renderComicPanel();
        } else if (e.key === 'ArrowLeft' && currentComicIndex > 0) {
          currentComicIndex -= 1;
          renderComicPanel();
        } else if (e.key === 'Escape') {
          finishTutorialFlow();
        }
      } else if (!pickerOverlay.classList.contains('hidden') && e.key === 'Escape') {
        finishTutorialFlow();
      } else if (walkthroughActive && e.key === 'Escape') {
        closeTransientUi();
        finishTutorialFlow();
      }
    });

    // Manual entry points (Sidebar & Profile modal)
    document.getElementById('btn-sidebar-tutorial')?.addEventListener('click', () => {
      if (app.closeMobileDrawer) app.closeMobileDrawer();
      pendingDailyComicAfterClose = false;
      openWelcomePicker();
    });

    document.getElementById('btn-profile-open-comic')?.addEventListener('click', () => {
      app.closeModal('modal-profile');
      pendingDailyComicAfterClose = false;
      openComicTutorial(0);
    });

    document.getElementById('btn-profile-open-walkthrough')?.addEventListener('click', () => {
      app.closeModal('modal-profile');
      pendingDailyComicAfterClose = false;
      startWalkthrough();
    });

    // ========================================================================
    // PART 3: STARTUP & LOGIN SEQUENCING
    // ========================================================================
    function runStartupSequence() {
      if (state.settings && state.settings.appActive === false) return;
      if (isDisabled()) {
        if (typeof app.openDailyComicIfDue === 'function') {
          app.openDailyComicIfDue();
        }
        return;
      }
      const everShown = Boolean(app.safeLoad(KEYS.TUTORIAL_EVER_SHOWN, false));
      if (!everShown) {
        // First access ever: Tutorial first; RSTF/NSTF comic is deferred until next access.
        app.safeSave(KEYS.TUTORIAL_EVER_SHOWN, true);
        pendingDailyComicAfterClose = false;
      } else {
        // Subsequent access: Tutorial first, then once-daily RSTF/NSTF comic right after.
        pendingDailyComicAfterClose = true;
      }
      sessionTutorialHandled = true;
      openWelcomePicker();
    }

    function onUserLogin() {
      syncDisableCheckboxes();
      if (state.settings && state.settings.appActive === false) return;
      if (isDisabled() || sessionTutorialHandled || anyTutorialOpen()) return;
      const everShown = Boolean(app.safeLoad(KEYS.TUTORIAL_EVER_SHOWN, false));
      if (!everShown) {
        app.safeSave(KEYS.TUTORIAL_EVER_SHOWN, true);
        pendingDailyComicAfterClose = false;
      } else {
        pendingDailyComicAfterClose = true;
      }
      sessionTutorialHandled = true;
      openWelcomePicker();
    }

    function onUserLogout() {
      sessionTutorialHandled = false;
    }

    window.RSTFTutorial = {
      runStartupSequence,
      onUserLogin,
      onUserLogout,
      openWelcomePicker: () => {
        pendingDailyComicAfterClose = false;
        openWelcomePicker();
      },
      openComicTutorial: (idx = 0) => {
        pendingDailyComicAfterClose = false;
        openComicTutorial(idx);
      },
      startWalkthrough: () => {
        pendingDailyComicAfterClose = false;
        startWalkthrough();
      },
      isDisabled,
      setDisabled
    };

    runStartupSequence();
  }

  if (window.RSTFApp && window.RSTFApp.onReady) {
    window.RSTFApp.onReady(initTutorial);
  } else {
    document.addEventListener('DOMContentLoaded', initTutorial);
  }
})();
