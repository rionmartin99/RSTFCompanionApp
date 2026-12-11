/*
 * ============================================================================
 * CHANGE LOG (Max 5 entries — newest on top, oldest removed when > 5)
 * v2.17.0 | December 9, 2026, 03:45 PM | [New Feature] Connected account sign-in and sign-out events to window.RSTFTutorial for automatic tutorial launch on login.
 * v2.16.0 | December 8, 2026, 07:21 PM | [New Feature] Enforced registered-account and venue-attendance requirement on Merch ordering with live eligibility banner, guided Sign-In / Venue Check-In prompts, and userId verification on placeMerchOrder.
 * v2.15.5 | December 8, 2026, 01:09 PM | [Fix] Removed win probability percentage display from openRaffleModal() so attendees never see the 10% odds.
 * v2.15.4 | December 8, 2026, 01:08 PM | [Fix] Kept Raffle completely hidden (including hiding the attendance unlock hint and removing localStorage pre-hydration) until live server confirmation of complete Day 1 & Day 2 attendance.
 * v2.15.3 | December 8, 2026, 01:05 PM | [New Feature] Redesigned the Raffle Spin Wheel with a bold comic-book pop-art aesthetic: vibrant comic colors, Ben-Day halftone dots, thick black ink borders, rim rivets, starburst center hub, and bold white-with-black-outline comic lettering.
 * ============================================================================
 */
(function () {
  'use strict';

  function initFeatures() {
    const app = window.RSTFApp;
    if (!app) return;

    const state = app.getState();
    const DATA = app.getData();
    const KEYS = app.STORAGE_KEYS;
    const esc = app.escapeHtml;

    let qrStream = null;
    let qrRaf = null;
    let verifiedRegKey = { key: '', allowedRole: '' };
    let verifiedProfEditKey = { key: '', allowedRole: '' };
    let pendingRegistration = null;
    let myExhibits = [];
    let cart = app.safeLoad(KEYS.CART, []);
    if (!Array.isArray(cart)) cart = [];

    function normalizeRoleLabel(role) {
      const r = String(role || '').trim();
      return r === 'Regional Facilitator' ? 'Regional Technical Working Group' : r;
    }

    function applyAllowedRoleOptions(selectEl, allowedRole) {
      if (!selectEl) return;
      const allRoles = ['Regional Technical Working Group', 'Teacher Staff'];
      const normAllowed = normalizeRoleLabel(allowedRole);
      const filtered = (!normAllowed || normAllowed === 'Any')
        ? allRoles
        : allRoles.filter((r) => r === normAllowed);
      selectEl.innerHTML = filtered.map((r) => `<option value="${esc(r)}">${esc(r)}</option>`).join('');
    }

    async function verifyRoleKeyLocalOrCloud(rawCode) {
      const code = String(rawCode || '').trim().toUpperCase();
      if (!code) return { ok: false, error: 'Please enter the admin-issued access key.' };
      if (!state.apiUrl) {
        return { ok: false, error: 'Role verification service is offline. Ask the RSTF Secretariat to connect the backend URL in data.js.' };
      }
      return await app.postToGas({ action: 'verifyRoleKey', roleKey: code });
    }

    function setKeyStatus(el, msg, isOk) {
      if (!el) return;
      el.textContent = msg || '';
      el.classList.toggle('ok', Boolean(msg && isOk));
      el.classList.toggle('err', Boolean(msg && !isOk));
    }

    function readFileAsBase64(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.onload = () => resolve(String(reader.result || ''));
        reader.readAsDataURL(file);
      });
    }

    let jsQrPromise = null;
    function ensureJsQrLoaded() {
      if (window.jsQR) return Promise.resolve(true);
      if (jsQrPromise) return jsQrPromise;
      jsQrPromise = new Promise((resolve) => {
        const s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js';
        s.async = true;
        s.onload = () => resolve(Boolean(window.jsQR));
        s.onerror = () => resolve(false);
        document.head.appendChild(s);
      });
      return jsQrPromise;
    }

    // ==========================================================================
    // 1. ACCOUNT AUTH, EMAIL VERIFICATION, PROFILE PHOTO & FORGOT PASSWORD
    // ==========================================================================
    function populateDivisionOptions(selectEl, selectedVal) {
      if (!selectEl) return;
      const list = state.unitLogos
        .filter((u) => u.unitType !== 'official' || u.name === 'DepEd Kidapawan City')
        .map((d) => d.name.replace('DepEd ', ''));
      if (selectedVal && !list.includes(selectedVal)) list.unshift(selectedVal);
      selectEl.innerHTML = list.map((clean) => `<option value="${esc(clean)}">${esc(clean)}</option>`).join('');
      if (selectedVal) selectEl.value = selectedVal;
    }

    function populateAuthSelects() {
      populateDivisionOptions(document.getElementById('reg-division'));
      const sqSel = document.getElementById('reg-secret-q');
      if (sqSel) {
        sqSel.innerHTML = (DATA.SECRET_QUESTIONS || []).map((q) => `<option value="${esc(q)}">${esc(q)}</option>`).join('');
      }
    }

    function resetPasswordVisibility(scopeEl) {
      const root = scopeEl || document.getElementById('modal-auth');
      if (!root) return;
      root.querySelectorAll('.pw-toggle-btn').forEach((btn) => {
        const target = document.getElementById(btn.dataset.togglePw || '');
        if (target) target.type = 'password';
        btn.classList.remove('revealed');
        btn.setAttribute('aria-pressed', 'false');
        btn.setAttribute('aria-label', 'Show password');
      });
    }

    function updateRegPasswordMatchHint() {
      const pw = document.getElementById('reg-password')?.value || '';
      const confirm = document.getElementById('reg-password-confirm')?.value || '';
      const hint = document.getElementById('reg-password-match-hint');
      if (!hint) return;
      if (!confirm) {
        hint.classList.add('hidden');
        hint.textContent = '';
        hint.classList.remove('ok', 'err');
        return;
      }
      hint.classList.remove('hidden');
      if (pw === confirm && pw.length >= 6) {
        hint.textContent = 'Passwords match.';
        hint.classList.add('ok');
        hint.classList.remove('err');
      } else if (pw === confirm) {
        hint.textContent = 'Passwords match (minimum 6 characters required).';
        hint.classList.remove('ok', 'err');
      } else {
        hint.textContent = 'Passwords do not match.';
        hint.classList.add('err');
        hint.classList.remove('ok');
      }
    }

    document.getElementById('modal-auth')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-toggle-pw]');
      if (!btn) return;
      const input = document.getElementById(btn.dataset.togglePw || '');
      if (!input) return;
      const isNowVisible = input.type === 'password';
      input.type = isNowVisible ? 'text' : 'password';
      btn.classList.toggle('revealed', isNowVisible);
      btn.setAttribute('aria-pressed', String(isNowVisible));
      btn.setAttribute('aria-label', isNowVisible ? 'Hide password' : 'Show password');
    });

    document.getElementById('reg-password')?.addEventListener('input', updateRegPasswordMatchHint);
    document.getElementById('reg-password-confirm')?.addEventListener('input', updateRegPasswordMatchHint);

    function switchAuthTab(tab) {
      resetPasswordVisibility();
      pendingRegistration = null;
      document.querySelectorAll('[data-auth-tab]').forEach((b) => b.classList.toggle('active', b.dataset.authTab === tab));
      document.getElementById('auth-login-form')?.classList.toggle('hidden', tab !== 'login');
      document.getElementById('auth-register-form')?.classList.toggle('hidden', tab !== 'register');
      document.getElementById('auth-register-review-panel')?.classList.add('hidden');
      document.getElementById('auth-forgot-panel')?.classList.toggle('hidden', tab !== 'forgot');
    }

    function applySignedInUser(user) {
      state.profile = Object.assign({}, state.profile, user, {
        verified: true,
        role: user.badge === 'Other' && user.otherRole ? user.otherRole : (user.badge || 'Guest')
      });
      app.safeSave(KEYS.USER_SESSION, state.profile);
      app.safeSave(KEYS.PROFILE, state.profile);
      app.syncProfileUI();
      app.closeModal('modal-auth');
      app.closeModal('modal-profile');
      if (typeof fetchMyExhibits === 'function') fetchMyExhibits();
      if (typeof fetchMyRaffleStatus === 'function') fetchMyRaffleStatus();
      if (window.RSTFTutorial && typeof window.RSTFTutorial.onUserLogin === 'function') {
        setTimeout(() => window.RSTFTutorial.onUserLogin(), 180);
      }
    }

    function openAuthModal(defaultTab) {
      app.closeModal('modal-profile');
      populateAuthSelects();
      switchAuthTab(defaultTab || 'login');
      app.openModal('modal-auth');
    }

    document.getElementById('btn-open-auth-modal')?.addEventListener('click', () => {
      openAuthModal('login');
    });

    document.getElementById('btn-signout-user')?.addEventListener('click', () => {
      app.safeSave(KEYS.USER_SESSION, null);
      state.profile.id = '';
      state.profile.email = '';
      state.profile.verified = false;
      state.profile.avatarUrl = '';
      state.profile.name = 'Guest Attendee';
      state.profile.badge = 'Guest';
      state.profile.otherRole = '';
      state.profile.role = 'Guest';
      setMyExhibits([]);
      state.raffleStatus = null;
      if (KEYS.RAFFLE_STATUS) app.safeSave(KEYS.RAFFLE_STATUS, null);
      app.safeSave(KEYS.PROFILE, state.profile);
      app.syncProfileUI();
      app.closeModal('modal-profile');
      app.showToast('Signed out. Sign in or register to post in Public Chat.');
      if (window.RSTFTutorial && typeof window.RSTFTutorial.onUserLogout === 'function') {
        window.RSTFTutorial.onUserLogout();
      }
    });

    document.querySelectorAll('[data-auth-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchAuthTab(btn.dataset.authTab));
    });

    document.getElementById('reg-badge')?.addEventListener('change', (e) => {
      const isOther = e.target.value === 'Other';
      const isStudent = e.target.value === 'Student Participant';
      verifiedRegKey = { key: '', allowedRole: '' };
      document.getElementById('reg-student-category-wrap')?.classList.toggle('hidden', !isStudent);
      document.getElementById('reg-other-key-wrap')?.classList.toggle('hidden', !isOther);
      document.getElementById('reg-other-wrap')?.classList.add('hidden');
      const keyInput = document.getElementById('reg-other-key');
      if (keyInput) keyInput.value = '';
      setKeyStatus(document.getElementById('reg-other-key-status'), '', false);
    });

    document.getElementById('reg-other-key')?.addEventListener('input', () => {
      verifiedRegKey = { key: '', allowedRole: '' };
      document.getElementById('reg-other-wrap')?.classList.add('hidden');
      setKeyStatus(document.getElementById('reg-other-key-status'), '', false);
    });

    document.getElementById('btn-verify-role-key')?.addEventListener('click', async () => {
      const btn = document.getElementById('btn-verify-role-key');
      const code = document.getElementById('reg-other-key')?.value.trim();
      const statusEl = document.getElementById('reg-other-key-status');
      const res = await app.withButtonLoading(btn, 'Checking…', () => verifyRoleKeyLocalOrCloud(code, false, ''));
      if (!res || !res.ok) {
        verifiedRegKey = { key: '', allowedRole: '' };
        document.getElementById('reg-other-wrap')?.classList.add('hidden');
        setKeyStatus(statusEl, (res && res.error) || 'Invalid access key.', false);
        app.showToast((res && res.error) || 'Invalid access key.');
        return;
      }
      verifiedRegKey = { key: String(code || '').trim().toUpperCase(), allowedRole: res.allowedRole || 'Any' };
      applyAllowedRoleOptions(document.getElementById('reg-other-role'), verifiedRegKey.allowedRole);
      document.getElementById('reg-other-wrap')?.classList.remove('hidden');
      setKeyStatus(statusEl, `Key confirmed (${verifiedRegKey.allowedRole}). Select your position below.`, true);
      app.showToast('Access key confirmed!');
    });

    // Register Step 1: Validate & show review panel before final submission
    document.getElementById('auth-register-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = e.target.querySelector('button[type="submit"]');
      const name = document.getElementById('reg-name').value.trim();
      const email = document.getElementById('reg-email').value.trim().toLowerCase();
      const password = document.getElementById('reg-password').value;
      const confirmPassword = document.getElementById('reg-password-confirm')?.value || '';
      if (password !== confirmPassword) {
        updateRegPasswordMatchHint();
        app.showToast('Passwords do not match. Please double-check your password.');
        document.getElementById('reg-password-confirm')?.focus();
        return;
      }
      const badge = document.getElementById('reg-badge').value;
      if (badge === 'Other' && !verifiedRegKey.key) {
        app.showToast('Please enter and confirm your admin access key before choosing an Other position.');
        document.getElementById('reg-other-key')?.focus();
        return;
      }
      const otherRole = badge === 'Other' ? document.getElementById('reg-other-role').value : '';
      const studentCategory = badge === 'Student Participant' ? (document.getElementById('reg-student-category')?.value || '') : '';
      const roleKey = badge === 'Other' ? verifiedRegKey.key : '';
      const division = document.getElementById('reg-division').value;
      const school = document.getElementById('reg-school').value.trim();
      const secretQuestion = document.getElementById('reg-secret-q').value;
      const secretAnswer = document.getElementById('reg-secret-a').value.trim();
      const avatarFile = document.getElementById('reg-avatar-file').files?.[0];

      if (!state.apiUrl) {
        app.showToast('Registration service is currently offline. Ask the RSTF Secretariat to connect the backend service.');
        return;
      }

      await app.withButtonLoading(submitBtn, 'Preparing Review…', async () => {
        let avatarBase64 = '';
        let avatarMime = '';
        if (avatarFile) {
          const comp = await app.compressImageFile(avatarFile, 380, 0.78);
          avatarBase64 = comp.dataUrl;
          avatarMime = comp.mimeType;
        }
        pendingRegistration = {
          name, email, password, badge, otherRole, studentCategory, roleKey, division, school,
          secretQuestion, secretAnswer, avatarBase64, avatarMime
        };

        const summaryEl = document.getElementById('reg-review-summary');
        const roleDisplay = badge === 'Other' && otherRole ? `${otherRole} (Verified)` : badge;
        const photoPreviewSrc = avatarBase64 || './LOGO%20(WITH%20SEALS).webp';
        if (summaryEl) {
          summaryEl.innerHTML = `
            <div class="reg-review-photo-row">
              <img src="${esc(photoPreviewSrc)}" alt="Profile preview" class="reg-review-avatar${avatarBase64 ? '' : ' avatar-grayscale'}" />
              <div>
                <div class="reg-review-name">${esc(name)}</div>
                <div class="reg-review-sub">${esc(email)}</div>
              </div>
            </div>
            <div class="reg-review-grid">
              <div class="reg-review-item"><span>Badge / Role</span><strong>${esc(roleDisplay)}</strong></div>
              ${studentCategory ? `<div class="reg-review-item"><span>Student Category</span><strong>${esc(studentCategory)}</strong></div>` : ''}
              <div class="reg-review-item"><span>Schools Division</span><strong>${esc(division)}</strong></div>
              <div class="reg-review-item"><span>School / Office</span><strong>${esc(school)}</strong></div>
              <div class="reg-review-item"><span>Recovery Question</span><strong>${esc(secretQuestion)}</strong></div>
              <div class="reg-review-item"><span>Recovery Answer</span><strong>${esc(secretAnswer)}</strong></div>
              <div class="reg-review-item"><span>Profile Photo</span><strong>${avatarBase64 ? 'Custom photo ready' : 'Default 2026 RSTF logo (changeable anytime)'}</strong></div>
            </div>
          `;
        }
        document.getElementById('auth-register-form')?.classList.add('hidden');
        document.getElementById('auth-register-review-panel')?.classList.remove('hidden');
      });
    });

    // Register Step 2a: Go back to edit before submitting
    document.getElementById('btn-reg-review-back')?.addEventListener('click', () => {
      document.getElementById('auth-register-review-panel')?.classList.add('hidden');
      document.getElementById('auth-register-form')?.classList.remove('hidden');
    });

    // Register Step 2b: Final confirm & submit to Google Sheets
    document.getElementById('btn-reg-review-confirm')?.addEventListener('click', async () => {
      if (!pendingRegistration) {
        document.getElementById('auth-register-review-panel')?.classList.add('hidden');
        document.getElementById('auth-register-form')?.classList.remove('hidden');
        return;
      }
      const confirmBtn = document.getElementById('btn-reg-review-confirm');
      const payload = Object.assign({ action: 'registerUser' }, pendingRegistration);
      await app.withButtonLoading(confirmBtn, 'Creating Account…', async () => {
        const res = await app.postToGas(payload);
        if (!res || !res.ok || !res.user) {
          app.showToast((res && res.error) || 'Could not complete registration right now. Please try again.');
          return;
        }
        pendingRegistration = null;
        verifiedRegKey = { key: '', allowedRole: '' };
        document.getElementById('auth-register-form')?.reset();
        document.getElementById('auth-register-review-panel')?.classList.add('hidden');
        document.getElementById('auth-register-form')?.classList.remove('hidden');
        updateRegPasswordMatchHint();
        applySignedInUser(res.user);
        app.showToast(`Welcome to 2026 RSTF, ${res.user.name}! Your account is ready.`);
      });
    });

    // Login submission
    document.getElementById('auth-login-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = e.target.querySelector('button[type="submit"]');
      const email = document.getElementById('login-email').value.trim().toLowerCase();
      const password = document.getElementById('login-password').value;

      if (!state.apiUrl) {
        app.showToast('Sign-in service is currently offline. Ask the RSTF Secretariat to connect the backend service.');
        return;
      }
      await app.withButtonLoading(submitBtn, 'Signing in…', async () => {
        const res = await app.postToGas({ action: 'loginUser', email, password });
        if (!res || !res.ok || !res.user) {
          app.showToast((res && res.error) || 'Sign in failed.');
          return;
        }
        applySignedInUser(res.user);
        if (res.raffleStatus && typeof applyRaffleStatus === 'function') {
          applyRaffleStatus(res.raffleStatus);
        }
        app.showToast(`Signed in as ${res.user.name}`);
      });
    });

    // Forgot Password -> Secret Question -> Reset
    document.getElementById('btn-fetch-secret-q')?.addEventListener('click', async () => {
      const btn = document.getElementById('btn-fetch-secret-q');
      const email = document.getElementById('forgot-email').value.trim().toLowerCase();
      if (!email) return;
      if (!state.apiUrl) {
        app.showToast('Account recovery is currently offline. Please try again when connected.');
        return;
      }
      await app.withButtonLoading(btn, 'Searching…', async () => {
        const res = await app.postToGas({ action: 'getSecretQuestion', email });
        if (!res || !res.ok) { app.showToast((res && res.error) || 'Email not found'); return; }
        document.getElementById('forgot-question-label').textContent = 'Question: ' + res.secretQuestion;
        document.getElementById('auth-reset-form').classList.remove('hidden');
        app.showToast('Recovery question loaded!');
      });
    });

    document.getElementById('auth-reset-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = e.target.querySelector('button[type="submit"]');
      const email = document.getElementById('forgot-email').value.trim().toLowerCase();
      const secretAnswer = document.getElementById('forgot-answer').value.trim();
      const newPassword = document.getElementById('forgot-new-pw').value;

      if (!state.apiUrl) {
        app.showToast('Account recovery is currently offline. Please try again when connected.');
        return;
      }
      await app.withButtonLoading(submitBtn, 'Updating…', async () => {
        const res = await app.postToGas({ action: 'resetPassword', email, secretAnswer, newPassword });
        if (!res || !res.ok) { app.showToast((res && res.error) || 'Reset failed'); return; }
        app.showToast('Password updated! Please sign in.');
        switchAuthTab('login');
      });
    });

    // Editable Account Details (Max 2 tries after registration; photo remains unlimited)
    function syncProfileEditBadgeFields() {
      const badgeVal = document.getElementById('prof-edit-badge')?.value || 'Guest';
      const isStudent = badgeVal === 'Student Participant';
      const isOther = badgeVal === 'Other';
      const alreadySameOther = state.profile.badge === 'Other' && Boolean(state.profile.otherRole);
      document.getElementById('prof-edit-student-category-wrap')?.classList.toggle('hidden', !isStudent);
      document.getElementById('prof-edit-other-key-wrap')?.classList.toggle('hidden', !isOther || alreadySameOther);
      document.getElementById('prof-edit-other-wrap')?.classList.toggle('hidden', !isOther || (!alreadySameOther && !verifiedProfEditKey.key));
    }

    function syncProfileEditSection() {
      const section = document.getElementById('profile-details-edit-section');
      const form = document.getElementById('profile-details-edit-form');
      const toggleBtn = document.getElementById('btn-toggle-edit-details');
      const pill = document.getElementById('profile-edits-remaining-badge');
      const note = document.getElementById('profile-edits-lock-note');
      if (!section) return;

      const loggedIn = Boolean(state.profile && state.profile.verified && state.profile.email);
      section.classList.toggle('hidden', !loggedIn);
      if (!loggedIn) return;

      const editsUsed = Math.max(0, Number(state.profile.profileEditsUsed) || 0);
      const remaining = Math.max(0, 2 - editsUsed);
      verifiedProfEditKey = { key: '', allowedRole: '' };

      if (pill) {
        pill.textContent = remaining > 0 ? `${remaining} of 2 edits left` : '0 of 2 — Details Locked';
        pill.classList.toggle('locked', remaining === 0);
      }
      if (toggleBtn) {
        toggleBtn.disabled = remaining === 0;
        toggleBtn.classList.toggle('hidden', remaining === 0);
        toggleBtn.textContent = 'Edit Details';
      }
      if (note) {
        note.textContent = remaining > 0
          ? `Made a typo or missed an info? You have ${remaining} ${remaining === 1 ? 'try' : 'tries'} left to edit your account details.`
          : 'You have used all 2 allowed account detail edits. You can still change your profile photo anytime below.';
      }
      if (form) form.classList.add('hidden');

      const nameEl = document.getElementById('prof-edit-name');
      const badgeEl = document.getElementById('prof-edit-badge');
      const catEl = document.getElementById('prof-edit-student-category');
      const divEl = document.getElementById('prof-edit-division');
      const schEl = document.getElementById('prof-edit-school');
      const otherRoleEl = document.getElementById('prof-edit-other-role');
      const keyEl = document.getElementById('prof-edit-other-key');

      if (nameEl) nameEl.value = state.profile.name || '';
      if (badgeEl) badgeEl.value = state.profile.badge || 'Guest';
      if (catEl && state.profile.studentCategory) catEl.value = state.profile.studentCategory;
      populateDivisionOptions(divEl, state.profile.division || '');
      if (schEl) schEl.value = state.profile.school || '';
      if (otherRoleEl && state.profile.otherRole) otherRoleEl.value = normalizeRoleLabel(state.profile.otherRole);
      if (keyEl) keyEl.value = '';
      setKeyStatus(document.getElementById('prof-edit-other-key-status'), '', false);
      syncProfileEditBadgeFields();
    }

    document.getElementById('btn-toggle-edit-details')?.addEventListener('click', () => {
      const form = document.getElementById('profile-details-edit-form');
      if (!form) return;
      const willShow = form.classList.contains('hidden');
      form.classList.toggle('hidden', !willShow);
      const toggleBtn = document.getElementById('btn-toggle-edit-details');
      if (toggleBtn) toggleBtn.textContent = willShow ? 'Hide Editor' : 'Edit Details';
    });

    document.getElementById('btn-cancel-edit-details')?.addEventListener('click', () => {
      syncProfileEditSection();
    });

    document.getElementById('prof-edit-badge')?.addEventListener('change', () => {
      verifiedProfEditKey = { key: '', allowedRole: '' };
      const keyEl = document.getElementById('prof-edit-other-key');
      if (keyEl) keyEl.value = '';
      setKeyStatus(document.getElementById('prof-edit-other-key-status'), '', false);
      syncProfileEditBadgeFields();
    });

    document.getElementById('btn-verify-prof-role-key')?.addEventListener('click', async () => {
      const btn = document.getElementById('btn-verify-prof-role-key');
      const code = document.getElementById('prof-edit-other-key')?.value.trim();
      const statusEl = document.getElementById('prof-edit-other-key-status');
      const res = await app.withButtonLoading(btn, 'Checking…', () => verifyRoleKeyLocalOrCloud(code));
      if (!res || !res.ok) {
        verifiedProfEditKey = { key: '', allowedRole: '' };
        document.getElementById('prof-edit-other-wrap')?.classList.add('hidden');
        setKeyStatus(statusEl, (res && res.error) || 'Invalid access key.', false);
        app.showToast((res && res.error) || 'Invalid access key.');
        return;
      }
      verifiedProfEditKey = { key: String(code || '').trim().toUpperCase(), allowedRole: res.allowedRole || 'Any' };
      applyAllowedRoleOptions(document.getElementById('prof-edit-other-role'), verifiedProfEditKey.allowedRole);
      document.getElementById('prof-edit-other-wrap')?.classList.remove('hidden');
      setKeyStatus(statusEl, `Key confirmed (${verifiedProfEditKey.allowedRole}). Select your position below.`, true);
      app.showToast('Access key confirmed!');
    });

    document.getElementById('profile-details-edit-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!state.profile.verified || !state.profile.email) {
        app.showToast('Please sign in first.');
        return;
      }
      const editsUsed = Math.max(0, Number(state.profile.profileEditsUsed) || 0);
      if (editsUsed >= 2) {
        app.showToast('You have already used all 2 allowed account detail edits.');
        syncProfileEditSection();
        return;
      }
      const name = document.getElementById('prof-edit-name')?.value.trim() || '';
      const badge = document.getElementById('prof-edit-badge')?.value || 'Guest';
      const studentCategory = badge === 'Student Participant' ? (document.getElementById('prof-edit-student-category')?.value || '') : '';
      const otherRole = badge === 'Other' ? (document.getElementById('prof-edit-other-role')?.value || '') : '';
      const division = document.getElementById('prof-edit-division')?.value || state.profile.division || 'Kidapawan City';
      const school = document.getElementById('prof-edit-school')?.value.trim() || '';
      const alreadySameOther = state.profile.badge === 'Other' && normalizeRoleLabel(state.profile.otherRole) === normalizeRoleLabel(otherRole) && Boolean(otherRole);

      if (!name) { app.showToast('Full name is required.'); return; }
      if (badge === 'Other' && !alreadySameOther && !verifiedProfEditKey.key) {
        app.showToast('Please confirm your admin access key before switching to an Other position.');
        return;
      }
      if (!state.apiUrl) {
        app.showToast('Account service is currently offline. Please try again when connected.');
        return;
      }

      const submitBtn = document.getElementById('btn-save-profile-details') || e.target.querySelector('button[type="submit"]');
      await app.withButtonLoading(submitBtn, 'Saving Details…', async () => {
        const res = await app.postToGas({
          action: 'updateUserProfile',
          updateDetails: true,
          email: state.profile.email,
          name,
          badge,
          otherRole,
          studentCategory,
          roleKey: badge === 'Other' && !alreadySameOther ? verifiedProfEditKey.key : '',
          division,
          school
        });
        if (!res || !res.ok || !res.user) {
          app.showToast((res && res.error) || 'Could not update account details.');
          return;
        }
        state.profile = Object.assign({}, state.profile, res.user, {
          role: res.user.badge === 'Other' && res.user.otherRole ? res.user.otherRole : (res.user.badge || 'Guest')
        });
        app.safeSave(KEYS.PROFILE, state.profile);
        app.safeSave(KEYS.USER_SESSION, state.profile);
        app.syncProfileUI();
        app.openProfileModal?.();
        const left = Math.max(0, 2 - (Number(state.profile.profileEditsUsed) || 0));
        app.showToast(`Account details updated! (${left} ${left === 1 ? 'edit' : 'edits'} remaining)`);
      });
    });

    // Update Profile Form (unlimited profile photo upload)
    document.getElementById('profile-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!state.profile.verified || !state.profile.email) {
        app.showToast('Please sign in or register an account first.');
        return;
      }
      const avatarFile = document.getElementById('profile-avatar-upload')?.files?.[0];
      if (!avatarFile) {
        app.showToast('Please select a new profile photo first.');
        return;
      }
      const submitBtn = document.getElementById('btn-save-profile-photo') || e.target.querySelector('button[type="submit"]');
      await app.withButtonLoading(submitBtn, 'Uploading…', async () => {
        const comp = await app.compressImageFile(avatarFile, 380, 0.78);
        const avatarBase64 = comp.dataUrl;
        const avatarMime = comp.mimeType;

        if (state.apiUrl) {
          const res = await app.postToGas({
            action: 'updateUserProfile',
            email: state.profile.email,
            avatarBase64,
            avatarMime
          });
          if (!res || !res.ok) {
            app.showToast((res && res.error) || 'Could not update profile photo.');
            return;
          }
          if (res.user) {
            state.profile = Object.assign({}, state.profile, res.user);
          } else {
            state.profile.avatarUrl = avatarBase64;
          }
        } else {
          state.profile.avatarUrl = avatarBase64;
        }

        app.safeSave(KEYS.PROFILE, state.profile);
        if (state.profile.verified) app.safeSave(KEYS.USER_SESSION, state.profile);
        app.syncProfileUI();
        app.renderAllViews();
        app.closeModal('modal-profile');
        app.showToast('Profile photo updated!');
      });
    });

    // ==========================================================================
    // 2. DAILY VENUE QR ATTENDANCE SCANNER (DAY 1 & DAY 2) & MERCH BOOTH RAFFLE
    // ==========================================================================
    let raffleQrStream = null;
    let raffleQrRaf = null;
    let verifiedRaffleCode = '';
    let wheelRotationRad = 0;
    let wheelSpinning = false;

    const WHEEL_SEGMENTS = [
      { label: 'WIN MERCH!', color: '#facc15', dotColor: '#ea580c', isWin: true },
      { label: 'ZAP! TRY AGAIN', color: '#ef4444', dotColor: '#7f1d1d', isWin: false },
      { label: 'ALMOST!', color: '#06b6d4', dotColor: '#164e63', isWin: false },
      { label: 'WHOOSH!', color: '#9333ea', dotColor: '#4c1d95', isWin: false },
      { label: 'GOOD VIBES!', color: '#2563eb', dotColor: '#1e3a8a', isWin: false },
      { label: 'SO CLOSE!', color: '#f97316', dotColor: '#9a3412', isWin: false },
      { label: 'NEXT TIME!', color: '#ec4899', dotColor: '#831843', isWin: false },
      { label: 'RSTF SPIRIT!', color: '#10b981', dotColor: '#064e3b', isWin: false },
      { label: 'THANK YOU!', color: '#3b82f6', dotColor: '#1e3a8a', isWin: false },
      { label: 'NICE TRY!', color: '#e11d48', dotColor: '#881337', isWin: false }
    ];

    function isAttendanceEnabled() {
      const s = state.settings || {};
      return s.attendanceEnabled !== false && String(s.attendanceEnabled).toLowerCase() !== 'false';
    }

    function isRaffleEnabled() {
      const s = state.settings || {};
      return s.raffleEnabled !== false && String(s.raffleEnabled).toLowerCase() !== 'false';
    }

    function renderAttendanceDailyTracker() {
      const rs = state.raffleStatus || {};
      const days = Array.isArray(rs.attendanceDays) ? rs.attendanceDays : [];
      const hasDay1 = days.includes('day1');
      const hasDay2 = days.includes('day2');

      const d1Pill = document.getElementById('att-day1-pill');
      const d2Pill = document.getElementById('att-day2-pill');
      const d1State = document.getElementById('att-day1-state');
      const d2State = document.getElementById('att-day2-state');
      const hintEl = document.getElementById('attendance-raffle-hint');

      if (d1Pill) {
        d1Pill.classList.toggle('checked', hasDay1);
        const icon = d1Pill.querySelector('.att-day-icon');
        if (icon) icon.textContent = hasDay1 ? '✓' : '○';
      }
      if (d1State) d1State.textContent = hasDay1 ? 'Checked In ✓' : 'Not checked in';

      if (d2Pill) {
        d2Pill.classList.toggle('checked', hasDay2);
        const icon = d2Pill.querySelector('.att-day-icon');
        if (icon) icon.textContent = hasDay2 ? '✓' : '○';
      }
      if (d2State) d2State.textContent = hasDay2 ? 'Checked In ✓' : 'Not checked in';

      if (hintEl) {
        if (isRaffleEnabled() && hasDay1 && hasDay2 && rs.completeAttendance === true && rs.raffleUnlocked === true) {
          hintEl.classList.remove('hidden');
          hintEl.classList.add('unlocked');
          hintEl.textContent = rs.hasSpun
            ? '✓ Complete Day 1 & Day 2 attendance recorded! View your Raffle ticket in the menu.'
            : '🎉 Complete Day 1 & Day 2 attendance! Raffle is now unlocked in the menu!';
        } else {
          hintEl.classList.add('hidden');
          hintEl.classList.remove('unlocked');
          hintEl.textContent = '';
        }
      }
    }

    function applyRaffleStatus(rs) {
      if (!rs || typeof rs !== 'object') return;
      state.raffleStatus = rs;
      if (KEYS.RAFFLE_STATUS && state.profile && state.profile.email) {
        app.safeSave(KEYS.RAFFLE_STATUS, {
          email: String(state.profile.email).toLowerCase(),
          status: rs
        });
      }
      renderAttendanceDailyTracker();
      if (typeof renderMerchView === 'function') renderMerchView();
      if (app.syncProfileUI) app.syncProfileUI();
    }

    async function fetchMyRaffleStatus() {
      const loggedIn = Boolean((state.profile?.verified || state.profile?.loggedIn) && state.profile?.email);
      if (!loggedIn || !state.apiUrl) {
        state.raffleStatus = null;
        renderAttendanceDailyTracker();
        if (typeof renderMerchView === 'function') renderMerchView();
        if (app.syncProfileUI) app.syncProfileUI();
        return null;
      }
      const res = await app.postToGas({
        action: 'getMyRaffleStatus',
        userId: state.profile.id || '',
        email: state.profile.email || ''
      });
      if (res && res.ok && res.raffleStatus) {
        applyRaffleStatus(res.raffleStatus);
        return res.raffleStatus;
      }
      state.raffleStatus = null;
      renderAttendanceDailyTracker();
      if (typeof renderMerchView === 'function') renderMerchView();
      if (app.syncProfileUI) app.syncProfileUI();
      return null;
    }

    function stopQrScanner() {
      if (qrRaf) { cancelAnimationFrame(qrRaf); qrRaf = null; }
      if (qrStream) {
        qrStream.getTracks().forEach((t) => t.stop());
        qrStream = null;
      }
      document.getElementById('qr-video')?.classList.add('hidden');
      document.getElementById('btn-stop-qr')?.classList.add('hidden');
      document.getElementById('btn-start-qr')?.classList.remove('hidden');
    }

    function stopRaffleQrScanner() {
      if (raffleQrRaf) { cancelAnimationFrame(raffleQrRaf); raffleQrRaf = null; }
      if (raffleQrStream) {
        raffleQrStream.getTracks().forEach((t) => t.stop());
        raffleQrStream = null;
      }
      document.getElementById('raffle-qr-video')?.classList.add('hidden');
      document.getElementById('btn-stop-raffle-qr')?.classList.add('hidden');
      document.getElementById('btn-start-raffle-qr')?.classList.remove('hidden');
    }

    function openAttendanceModal() {
      if (!isAttendanceEnabled()) {
        app.showToast('Venue Attendance Check-In is currently disabled by Admin.');
        return;
      }
      const loggedIn = Boolean((state.profile?.verified || state.profile?.loggedIn) && state.profile?.email);
      if (!loggedIn) {
        app.showToast('Please sign in or register an account before using Venue Check-In.');
        return;
      }
      const cntEl = document.getElementById('attendance-total-count');
      if (cntEl) cntEl.textContent = String(state.attendanceCount || 0);
      const compBox = document.getElementById('coach-companions-box');
      if (compBox) {
        const isCoach = state.profile.badge === 'Coach' || state.profile.badge === 'Other';
        compBox.querySelector('label').textContent = isCoach
          ? 'Coach Companion Entry: Type participant names with you (without smartphones)'
          : 'Optional: Accompanying participants without smartphones (for Coaches)';
      }
      renderAttendanceDailyTracker();
      fetchMyRaffleStatus();
      app.openModal('modal-attendance');
    }

    document.getElementById('btn-sidebar-checkin')?.addEventListener('click', openAttendanceModal);
    document.getElementById('btn-header-checkin')?.addEventListener('click', openAttendanceModal);
    document.getElementById('btn-stop-qr')?.addEventListener('click', stopQrScanner);
    document.querySelector('[data-close-modal="modal-attendance"]')?.addEventListener('click', stopQrScanner);

    document.getElementById('btn-start-qr')?.addEventListener('click', async () => {
      const video = document.getElementById('qr-video');
      const canvas = document.getElementById('qr-canvas');
      const status = document.getElementById('qr-scan-status');
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (status) status.textContent = 'Camera API unavailable on this browser/context. Enter the Venue Code below.';
        return;
      }

      try {
        qrStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        video.srcObject = qrStream;
        await video.play();
        video.classList.remove('hidden');
        document.getElementById('btn-stop-qr')?.classList.remove('hidden');
        document.getElementById('btn-start-qr')?.classList.add('hidden');
        if (status) status.textContent = 'Point camera at the Day 1 or Day 2 RSTF Kidapawan Check-In QR poster…';

        const detector = ('BarcodeDetector' in window) ? new window.BarcodeDetector({ formats: ['qr_code'] }) : null;
        if (!detector && !window.jsQR) {
          await ensureJsQrLoaded();
        }
        const ctx = canvas.getContext('2d');

        const scanFrame = async () => {
          if (!qrStream) return;
          if (video.readyState === video.HAVE_ENOUGH_DATA) {
            let detected = '';
            if (detector) {
              try {
                const codes = await detector.detect(video);
                if (codes && codes[0]) detected = codes[0].rawValue;
              } catch (_) {}
            } else if (window.jsQR) {
              canvas.width = video.videoWidth;
              canvas.height = video.videoHeight;
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const codeObj = window.jsQR(imgData.data, imgData.width, imgData.height);
              if (codeObj && codeObj.data) detected = codeObj.data;
            }

            if (detected) {
              document.getElementById('manual-checkin-code').value = detected;
              stopQrScanner();
              if (status) status.textContent = `QR Detected: ${detected}`;
              app.showToast('Venue QR scanned! Confirming check-in…');
              document.getElementById('attendance-checkin-form').requestSubmit();
              return;
            }
          }
          qrRaf = requestAnimationFrame(scanFrame);
        };
        qrRaf = requestAnimationFrame(scanFrame);
      } catch (err) {
        if (status) status.textContent = 'Camera permission denied or unavailable. Use the Venue Check-In Code below.';
      }
    });

    document.getElementById('attendance-checkin-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = e.target.querySelector('button[type="submit"]');
      const venueCode = document.getElementById('manual-checkin-code').value.trim();
      const compRaw = document.getElementById('coach-companions-input').value;
      const companions = compRaw.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean);

      if (!state.apiUrl) {
        app.showToast('Venue check-in service is not connected yet. Ask the RSTF Secretariat to configure apiUrl in data.js.');
        return;
      }

      const wasUnlocked = Boolean(state.raffleStatus && state.raffleStatus.raffleUnlocked);
      await app.withButtonLoading(submitBtn, 'Recording…', async () => {
        const res = await app.postToGas({
          action: 'checkInVenue',
          venueCode,
          userId: state.profile.id,
          email: state.profile.email,
          name: state.profile.name,
          badge: state.profile.badge || state.profile.role,
          division: state.profile.division,
          school: state.profile.school,
          companions
        });
        if (!res || !res.ok) { app.showToast((res && res.error) || 'Check-in failed'); return; }
        state.attendanceCount = res.totalArrivals;
        if (res.chat) app.applyRemoteOrLocalPayload({ chat: res.chat }, false);
        if (res.raffleStatus) applyRaffleStatus(res.raffleStatus);

        const dayLabel = res.dayLabel || (res.attendanceDay === 'day2' ? 'Day 2' : 'Day 1');
        if (!wasUnlocked && res.raffleStatus && res.raffleStatus.raffleUnlocked) {
          app.showToast(`🎉 ${dayLabel} recorded! Complete Attendance achieved — Raffle is now unlocked in the menu!`);
        } else if (res.alreadyCheckedToday && !companions.length) {
          app.showToast(`You are already checked in for ${dayLabel}!`);
        } else {
          app.showToast(`${dayLabel} Venue Check-In recorded! Welcome message posted in Chat.`);
        }
        document.getElementById('coach-companions-input').value = '';
        document.getElementById('sidebar-arrival-badge').textContent = String(state.attendanceCount);
        stopQrScanner();
        app.closeModal('modal-attendance');
      });
    });

    // ==========================================================================
    // 2B. HIDDEN MERCH BOOTH RAFFLE WHEEL (10% SERVER-AUTHORITATIVE WIN CHANCE)
    // ==========================================================================
    function drawRaffleWheel(rotationRad) {
      const canvas = document.getElementById('raffle-wheel-canvas');
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const size = canvas.width;
      const cx = size / 2;
      const cy = size / 2;
      const outerRadius = size / 2 - 4;
      const radius = outerRadius - 12;
      const count = WHEEL_SEGMENTS.length;
      const arc = (Math.PI * 2) / count;

      ctx.clearRect(0, 0, size, size);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rotationRad);

      // Outer comic ink ring + pop yellow bezel
      ctx.beginPath();
      ctx.arc(0, 0, outerRadius, 0, Math.PI * 2);
      ctx.fillStyle = '#000000';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(0, 0, outerRadius - 3.5, 0, Math.PI * 2);
      ctx.fillStyle = '#facc15';
      ctx.fill();

      // Draw each comic slice with Ben-Day halftone dots & thick black ink borders
      for (let i = 0; i < count; i++) {
        const seg = WHEEL_SEGMENTS[i];
        const startAngle = i * arc;
        const endAngle = startAngle + arc;

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, radius, startAngle, endAngle);
        ctx.closePath();
        ctx.fillStyle = seg.color;
        ctx.fill();
        ctx.clip();

        // Ben-Day halftone comic dots along outer half of slice
        ctx.fillStyle = seg.dotColor || 'rgba(0,0,0,0.22)';
        ctx.globalAlpha = seg.isWin ? 0.28 : 0.34;
        const midAngle = startAngle + arc / 2;
        for (let rDot = radius * 0.48; rDot < radius; rDot += 11) {
          const steps = Math.max(2, Math.floor((rDot * arc) / 11));
          for (let s = 0; s <= steps; s++) {
            const a = startAngle + (arc * (s + 0.5)) / (steps + 1);
            const dotSize = seg.isWin ? 2.6 : 2.3;
            ctx.beginPath();
            ctx.arc(Math.cos(a) * rDot, Math.sin(a) * rDot, dotSize, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        // Subtle comic action highlight ray on winning slice
        if (seg.isWin) {
          ctx.globalAlpha = 0.35;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, radius, midAngle - arc * 0.16, midAngle + arc * 0.16);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();

        // Thick black comic ink outline per wedge
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, radius, startAngle, endAngle);
        ctx.closePath();
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = '#000000';
        ctx.stroke();

        // Bold comic slice label (white text + thick black outline + hard ink shadow)
        ctx.save();
        ctx.rotate(startAngle + arc / 2);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.font = seg.isWin ? 'italic 900 13.5px "Outfit", "Arial Black", sans-serif' : 'italic 900 11px "Outfit", "Arial Black", sans-serif';
        const labelText = seg.isWin ? '★ ' + seg.label : seg.label;
        ctx.lineJoin = 'round';
        ctx.lineWidth = 4.5;
        ctx.strokeStyle = '#000000';
        ctx.fillStyle = '#000000';
        ctx.fillText(labelText, radius - 10, 2);
        ctx.strokeText(labelText, radius - 12, 0);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(labelText, radius - 12, 0);
        ctx.restore();
      }

      // Inner ink border around wheel edge
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#000000';
      ctx.stroke();

      // Comic bezel pegs/bulbs around outer yellow ring
      const pegRadius = radius + 6;
      for (let i = 0; i < count * 2; i++) {
        const a = (i * Math.PI * 2) / (count * 2);
        ctx.beginPath();
        ctx.arc(Math.cos(a) * pegRadius, Math.sin(a) * pegRadius, 3, 0, Math.PI * 2);
        ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#ef4444';
        ctx.fill();
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = '#000000';
        ctx.stroke();
      }

      // Comic starburst center hub
      const spikes = 12;
      const hubOuter = 32;
      const hubInner = 23;
      ctx.beginPath();
      for (let i = 0; i < spikes * 2; i++) {
        const rHub = i % 2 === 0 ? hubOuter : hubInner;
        const a = (i * Math.PI) / spikes;
        if (i === 0) ctx.moveTo(Math.cos(a) * rHub, Math.sin(a) * rHub);
        else ctx.lineTo(Math.cos(a) * rHub, Math.sin(a) * rHub);
      }
      ctx.closePath();
      ctx.fillStyle = '#ef4444';
      ctx.fill();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#000000';
      ctx.stroke();

      ctx.font = 'italic 900 12px "Outfit", "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#000000';
      ctx.strokeText('RSTF!', 0, 1);
      ctx.fillStyle = '#ffffff';
      ctx.fillText('RSTF!', 0, 1);

      ctx.restore();
    }

    function showRaffleStage(stageName) {
      document.getElementById('raffle-qr-stage')?.classList.toggle('hidden', stageName !== 'qr');
      document.getElementById('raffle-wheel-stage')?.classList.toggle('hidden', stageName !== 'wheel');
      document.getElementById('raffle-result-stage')?.classList.toggle('hidden', stageName !== 'result');
    }

    function renderRaffleResult(entry) {
      const card = document.getElementById('raffle-result-card');
      const mascot = document.getElementById('raffle-result-mascot');
      const title = document.getElementById('raffle-result-title');
      const desc = document.getElementById('raffle-result-desc');
      const claimBox = document.getElementById('raffle-claim-box');
      const prizeName = document.getElementById('raffle-prize-name');
      const claimCode = document.getElementById('raffle-claim-code');
      const claimStatus = document.getElementById('raffle-claim-status');

      if (!entry) return;
      const won = Boolean(entry.won);
      if (card) card.classList.toggle('is-winner', won);
      if (mascot) mascot.src = won ? './mascot/Myna_winner.webp' : './mascot/Myna_Sad.webp';

      if (won) {
        if (title) title.textContent = '🎉 Congratulations! You Won a Merch Prize!';
        if (desc) desc.textContent = 'Show this winner ticket and Claim Code to the RSTF Merch Booth staff right now to receive your surprise merch prize.';
        if (claimBox) claimBox.classList.remove('hidden');
        if (prizeName) prizeName.textContent = 'Surprise RSTF Merch Prize';
        if (claimCode) claimCode.textContent = entry.claimCode || 'RAF-WINNER';
        if (claimStatus) {
          claimStatus.textContent = entry.claimed
            ? '✓ Claimed at Merch Booth'
            : 'Unclaimed · Present to Merch Booth Staff';
        }
      } else {
        if (title) title.textContent = 'Better Luck Next Time!';
        if (desc) desc.textContent = 'Thank you for completing Day 1 & Day 2 attendance at the 2026 RSTF SOCCSKSARGEN! Enjoy the rest of the fair.';
        if (claimBox) claimBox.classList.add('hidden');
      }
      showRaffleStage('result');
    }

    function animateWheelToSlice(targetSliceIndex, onDone) {
      const count = WHEEL_SEGMENTS.length;
      const arc = (Math.PI * 2) / count;
      // Pointer is at -Math.PI / 2 (12 o'clock). Slice center at rotation R is (targetSliceIndex + 0.5) * arc + R.
      // Add small random jitter within the slice so it feels natural.
      const jitter = (Math.random() - 0.5) * (arc * 0.55);
      const desiredMod = ((-Math.PI / 2) - ((targetSliceIndex + 0.5) * arc) + jitter) % (Math.PI * 2);
      const normDesired = (desiredMod + Math.PI * 2) % (Math.PI * 2);
      const currentMod = ((wheelRotationRad % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const deltaMod = (normDesired - currentMod + Math.PI * 2) % (Math.PI * 2);
      const extraSpins = (5 + Math.floor(Math.random() * 2)) * Math.PI * 2;
      const startRot = wheelRotationRad;
      const targetRot = startRot + extraSpins + deltaMod;
      const durationMs = 4200;
      const startTime = performance.now();

      wheelSpinning = true;
      const step = (now) => {
        const t = Math.min(1, (now - startTime) / durationMs);
        const eased = 1 - Math.pow(1 - t, 3);
        wheelRotationRad = startRot + (targetRot - startRot) * eased;
        drawRaffleWheel(wheelRotationRad);
        if (t < 1) {
          requestAnimationFrame(step);
        } else {
          wheelSpinning = false;
          if (typeof onDone === 'function') onDone();
        }
      };
      requestAnimationFrame(step);
    }

    async function openRaffleModal() {
      if (!isRaffleEnabled()) {
        app.showToast('Merch Booth Raffle is currently disabled by Admin.');
        return;
      }
      const loggedIn = Boolean((state.profile?.verified || state.profile?.loggedIn) && state.profile?.email);
      if (!loggedIn) {
        app.showToast('Please sign in with your registered account first.');
        return;
      }
      // Close mobile sidebar drawer if open
      document.getElementById('app-sidebar')?.classList.remove('open');
      document.getElementById('sidebar-backdrop')?.classList.remove('visible');

      const fresh = await fetchMyRaffleStatus();
      const rs = fresh;
      if (rs && rs.raffleEnabled === false) {
        app.showToast('Merch Booth Raffle is currently disabled by Admin.');
        return;
      }
      const hasBothDays = Boolean(
        rs &&
        rs.completeAttendance === true &&
        Array.isArray(rs.attendanceDays) &&
        rs.attendanceDays.includes('day1') &&
        rs.attendanceDays.includes('day2')
      );
      if (!rs || !hasBothDays || rs.raffleUnlocked !== true) {
        app.showToast('Complete both Day 1 & Day 2 venue attendance to unlock this feature.');
        return;
      }

      const subEl = document.getElementById('raffle-subtitle');
      if (subEl) {
        subEl.textContent = 'Congrats on completing Day 1 & Day 2 attendance! Visit the Merch Booth, scan the official Raffle QR, and spin the wheel for a chance to win a surprise RSTF merch prize.';
      }

      verifiedRaffleCode = '';
      const codeInput = document.getElementById('raffle-code-input');
      if (codeInput) codeInput.value = '';

      if (rs.hasSpun && rs.entry) {
        renderRaffleResult(rs.entry);
      } else {
        showRaffleStage('qr');
        drawRaffleWheel(wheelRotationRad);
      }
      app.openModal('modal-raffle');
    }

    document.getElementById('btn-sidebar-raffle')?.addEventListener('click', openRaffleModal);
    document.getElementById('btn-stop-raffle-qr')?.addEventListener('click', stopRaffleQrScanner);
    document.querySelectorAll('[data-close-modal="modal-raffle"]').forEach((btn) => {
      btn.addEventListener('click', stopRaffleQrScanner);
    });

    document.getElementById('btn-start-raffle-qr')?.addEventListener('click', async () => {
      const video = document.getElementById('raffle-qr-video');
      const canvas = document.getElementById('raffle-qr-canvas');
      const status = document.getElementById('raffle-qr-status');
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (status) status.textContent = 'Camera API unavailable on this browser. Enter the Merch Booth Raffle Code below.';
        return;
      }

      try {
        raffleQrStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        video.srcObject = raffleQrStream;
        await video.play();
        video.classList.remove('hidden');
        document.getElementById('btn-stop-raffle-qr')?.classList.remove('hidden');
        document.getElementById('btn-start-raffle-qr')?.classList.add('hidden');
        if (status) status.textContent = 'Point camera at the Raffle QR poster at the RSTF Merch Booth…';

        const detector = ('BarcodeDetector' in window) ? new window.BarcodeDetector({ formats: ['qr_code'] }) : null;
        if (!detector && !window.jsQR) {
          await ensureJsQrLoaded();
        }
        const ctx = canvas.getContext('2d');

        const scanFrame = async () => {
          if (!raffleQrStream) return;
          if (video.readyState === video.HAVE_ENOUGH_DATA) {
            let detected = '';
            if (detector) {
              try {
                const codes = await detector.detect(video);
                if (codes && codes[0]) detected = codes[0].rawValue;
              } catch (_) {}
            } else if (window.jsQR) {
              canvas.width = video.videoWidth;
              canvas.height = video.videoHeight;
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const codeObj = window.jsQR(imgData.data, imgData.width, imgData.height);
              if (codeObj && codeObj.data) detected = codeObj.data;
            }

            if (detected) {
              document.getElementById('raffle-code-input').value = detected;
              stopRaffleQrScanner();
              if (status) status.textContent = `Raffle QR Detected: ${detected}`;
              app.showToast('Merch Booth Raffle QR scanned! Verifying…');
              document.getElementById('raffle-qr-form').requestSubmit();
              return;
            }
          }
          raffleQrRaf = requestAnimationFrame(scanFrame);
        };
        raffleQrRaf = requestAnimationFrame(scanFrame);
      } catch (err) {
        if (status) status.textContent = 'Camera permission denied or unavailable. Enter the Merch Booth Raffle Code below.';
      }
    });

    document.getElementById('raffle-qr-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = document.getElementById('btn-verify-raffle-qr');
      const raffleCode = document.getElementById('raffle-code-input').value.trim();
      if (!raffleCode) return;
      if (!state.apiUrl) {
        app.showToast('Raffle service is offline. Please try again when connected.');
        return;
      }

      await app.withButtonLoading(submitBtn, 'Verifying…', async () => {
        const res = await app.postToGas({
          action: 'verifyRaffleQr',
          raffleCode,
          userId: state.profile.id,
          email: state.profile.email
        });
        if (!res || !res.ok) {
          app.showToast((res && res.error) || 'Invalid Raffle QR code.');
          return;
        }
        if (res.raffleStatus) applyRaffleStatus(res.raffleStatus);
        if (res.alreadySpun && res.raffleStatus && res.raffleStatus.entry) {
          stopRaffleQrScanner();
          renderRaffleResult(res.raffleStatus.entry);
          return;
        }
        verifiedRaffleCode = raffleCode;
        stopRaffleQrScanner();
        showRaffleStage('wheel');
        drawRaffleWheel(wheelRotationRad);
        const spinBtn = document.getElementById('btn-spin-raffle-wheel');
        if (spinBtn) spinBtn.disabled = false;
        app.showToast('Merch Booth QR verified! Tap Spin the Wheel!');
      });
    });

    document.getElementById('btn-spin-raffle-wheel')?.addEventListener('click', async () => {
      if (wheelSpinning) return;
      const spinBtn = document.getElementById('btn-spin-raffle-wheel');
      const hintEl = document.getElementById('raffle-wheel-hint');
      if (!verifiedRaffleCode) {
        app.showToast('Please scan the Merch Booth Raffle QR first.');
        showRaffleStage('qr');
        return;
      }
      if (spinBtn) spinBtn.disabled = true;
      if (hintEl) hintEl.textContent = 'Spinning the official 2026 RSTF Raffle Wheel…';

      const res = await app.postToGas({
        action: 'spinRaffle',
        raffleCode: verifiedRaffleCode,
        userId: state.profile.id,
        email: state.profile.email,
        name: state.profile.name,
        badge: state.profile.badge || state.profile.role,
        division: state.profile.division,
        school: state.profile.school
      });

      if (!res || !res.ok) {
        if (spinBtn) spinBtn.disabled = false;
        if (hintEl) hintEl.textContent = (res && res.error) || 'Could not complete spin. Please try again.';
        app.showToast((res && res.error) || 'Raffle spin failed.');
        return;
      }

      if (res.alreadySpun && res.entry) {
        if (res.raffleStatus) applyRaffleStatus(res.raffleStatus);
        renderRaffleResult(res.entry);
        return;
      }

      const won = Boolean(res.won || (res.entry && res.entry.won));
      const targetSlice = won ? 0 : (1 + Math.floor(Math.random() * (WHEEL_SEGMENTS.length - 1)));
      animateWheelToSlice(targetSlice, () => {
        if (res.raffleStatus) applyRaffleStatus(res.raffleStatus);
        renderRaffleResult(res.entry || { won });
        app.showToast(won ? '🎉 You won! Show your Claim Code at the Merch Booth to claim your prize!' : 'Thanks for spinning! Enjoy the 2026 RSTF!');
      });
    });

    // ==========================================================================
    // 3. FEATURED EXHIBIT POSTER + APPROVAL WORKFLOW + OWNER-ONLY EDIT + AI SUMMARY
    // ==========================================================================
    function setMyExhibits(list) {
      myExhibits = Array.isArray(list) ? list : [];
      state.myExhibits = myExhibits;
      renderMyExhibitsSection();
      if (app.syncProfileUI) app.syncProfileUI();
    }

    async function fetchMyExhibits() {
      if (!state.apiUrl || !app.canSubmitExhibit()) {
        setMyExhibits([]);
        return;
      }
      const res = await app.postToGas({ action: 'getMyExhibits', email: state.profile.email });
      if (res && res.ok && Array.isArray(res.myExhibits)) {
        setMyExhibits(res.myExhibits);
      }
    }

    function renderMyExhibitsSection() {
      const wrap = document.getElementById('my-exhibits-section');
      if (!wrap) return;
      if (!app.canSubmitExhibit() || !myExhibits.length) {
        wrap.innerHTML = '';
        wrap.classList.add('hidden');
        return;
      }
      wrap.classList.remove('hidden');
      wrap.innerHTML = `
        <div class="my-exhibits-header">
          <div>
            <span class="eyebrow-tag" style="margin:0">My Submitted Entries</span>
            <h3 style="font-size:1rem">Your Exhibits &amp; Admin Approval Status</h3>
          </div>
        </div>
        <div class="my-exhibits-grid">
          ${myExhibits.map((ex) => {
            const st = String(ex.status || 'Pending').trim();
            const stLow = st.toLowerCase();
            const chipClass = stLow === 'approved' ? 'approved' : (stLow === 'rejected' ? 'rejected' : 'pending');
            const chipLabel = stLow === 'approved' ? 'Approved & Live' : (stLow === 'rejected' ? 'Needs Revision / Rejected' : 'Pending Admin Approval');
            return `
              <article class="glass-card exhibit-card">
                ${ex.imageUrl ? `<img src="${esc(app.resolveSafeAssetUrl ? app.resolveSafeAssetUrl(ex.imageUrl, '') : ex.imageUrl)}" alt="${esc(ex.title)}" class="exhibit-photo-thumb" loading="lazy" />` : ''}
                <div class="exhibit-card-head">
                  <span class="booth-pill">${esc(ex.booth)}</span>
                  <span class="status-chip ${chipClass}">${esc(chipLabel)}</span>
                </div>
                <h3>${esc(ex.title)}</h3>
                <p style="font-size:0.74rem;color:var(--accent-blue);font-weight:600">${esc(ex.category)}</p>
                <p>${esc(ex.summary)}</p>
                <div class="exhibit-card-actions">
                  <button type="button" class="btn-amber-sm" data-edit-my-exhibit="${esc(ex.id)}">✎ Edit My Entry</button>
                </div>
              </article>`;
          }).join('')}
        </div>`;
    }

    document.getElementById('my-exhibits-section')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-edit-my-exhibit]');
      if (!btn) return;
      const entry = myExhibits.find((x) => x.id === btn.dataset.editMyExhibit);
      if (entry) openExhibitSubmitModal(entry);
    });

    function openExhibitSubmitModal(editEntry) {
      if (!state.profile.verified || !state.profile.email) {
        app.showToast('Please sign in with a verified Coach or Student Participant account to submit an exhibit.');
        populateAuthSelects();
        switchAuthTab('login');
        app.openModal('modal-auth');
        return;
      }
      if (!app.canSubmitExhibit()) {
        app.showToast('Only Coaches and Student Participants have access to submit an exhibit.');
        return;
      }
      const isEdit = Boolean(editEntry && editEntry.id);
      if (!isEdit && app.hasSubmittedExhibit && app.hasSubmittedExhibit()) {
        const myEmail = String(state.profile.email || '').trim().toLowerCase();
        const existingMine = myExhibits[0]
          || (state.myExhibits && state.myExhibits[0])
          || state.exhibits.find((ex) => String(ex.submittedByEmail || '').trim().toLowerCase() === myEmail);
        if (existingMine) {
          app.showToast('Your account already submitted an exhibit. Opening it to edit (edits require Admin approval).');
          return openExhibitSubmitModal(existingMine);
        }
        app.showToast('Your account has already submitted an exhibit.');
        return;
      }
      const editIdEl = document.getElementById('exhibit-edit-id');
      const hintEl = document.getElementById('exhibit-edit-hint');
      const titleEl = document.getElementById('exhibit-title-input');
      const codeEl = document.getElementById('exhibit-booth-input');
      const sumEl = document.getElementById('exhibit-summary-input');
      const posterEl = document.getElementById('exhibit-poster-input');
      const modalHeading = document.getElementById('modal-submit-exhibit-title');
      const submitBtn = document.getElementById('btn-submit-exhibit-go');

      if (isEdit) {
        if (editIdEl) editIdEl.value = editEntry.id;
        if (titleEl) titleEl.value = editEntry.title || '';
        if (codeEl && editEntry.booth) codeEl.value = editEntry.booth;
        if (sumEl) sumEl.value = editEntry.summary || '';
        if (posterEl) { posterEl.required = false; posterEl.value = ''; }
        if (hintEl) hintEl.classList.remove('hidden');
        if (modalHeading) modalHeading.textContent = 'Edit Your Submitted Exhibit';
        if (submitBtn) submitBtn.textContent = 'Save Changes (Re-Submit for Approval)';
      } else {
        if (editIdEl) editIdEl.value = '';
        if (titleEl) titleEl.value = '';
        if (codeEl) codeEl.selectedIndex = 0;
        if (sumEl) sumEl.value = '';
        if (posterEl) { posterEl.required = true; posterEl.value = ''; }
        if (hintEl) hintEl.classList.add('hidden');
        if (modalHeading) modalHeading.textContent = 'Submit Study Poster & Abstract';
        if (submitBtn) submitBtn.textContent = 'Submit for Approval';
      }
      app.openModal('modal-submit-exhibit');
    }

    async function openExhibitSubmitModalById(exhibitId) {
      if (!app.canSubmitExhibit()) {
        app.showToast('Only Coaches and Student Participants can edit exhibits.');
        return;
      }
      if (!myExhibits.length && state.apiUrl) {
        await fetchMyExhibits();
      }
      const myEmail = String(state.profile.email || '').trim().toLowerCase();
      let entry = myExhibits.find((x) => x.id === exhibitId);
      if (!entry) {
        entry = state.exhibits.find((x) => x.id === exhibitId && String(x.submittedByEmail || '').trim().toLowerCase() === myEmail);
      }
      if (!entry) entry = myExhibits[0] || (state.myExhibits && state.myExhibits[0]);
      if (entry) openExhibitSubmitModal(entry);
      else app.showToast('No submitted exhibit found for your account.');
    }

    document.getElementById('btn-hero-submit-exhibit')?.addEventListener('click', () => openExhibitSubmitModal(null));
    document.getElementById('btn-open-submit-exhibit')?.addEventListener('click', () => openExhibitSubmitModal(null));
    document.getElementById('btn-hero-edit-exhibit')?.addEventListener('click', () => openExhibitSubmitModalById(''));
    document.getElementById('btn-open-edit-exhibit')?.addEventListener('click', () => openExhibitSubmitModalById(''));

    document.getElementById('btn-generate-abstract-ai')?.addEventListener('click', async () => {
      if (!app.canSubmitExhibit()) {
        app.showToast('Only signed-in Coaches and Student Participants can submit an exhibit.');
        app.closeModal('modal-submit-exhibit');
        return;
      }
      if (app.isAiRateLimited && app.isAiRateLimited()) {
        app.showToast(app.friendlyAiError('', true));
        return;
      }
      const pdfFile = document.getElementById('exhibit-pdf-input').files?.[0];
      if (!pdfFile) {
        app.showToast('Attach a PDF abstract document first to generate an AI summary.');
        return;
      }
      if (!state.apiUrl) {
        app.showToast('AI summary is currently unavailable — please enter your study summary below.');
        return;
      }
      const aiBtn = document.getElementById('btn-generate-abstract-ai');
      await app.withButtonLoading(aiBtn, 'Generating…', async () => {
        try {
          const b64 = await readFileAsBase64(pdfFile);
          const res = await app.postToGas({ action: 'summarizeAbstractAI', abstractBase64: b64 });
          if (!res || !res.ok) {
            const isLimit = Boolean(res && (res.rateLimited || /limit|quota|429|breather/i.test(String(res.error || ''))));
            if (isLimit && app.setAiRateLimitCooldown) {
              app.setAiRateLimitCooldown(res.aiCooldownUntil);
            }
            app.showToast(app.friendlyAiError ? app.friendlyAiError(res && res.error, isLimit) : 'AI overview is busy right now. Please write your summary below.');
            return;
          }
          document.getElementById('exhibit-summary-input').value = res.summary;
          app.showToast('AI study overview generated!');
        } catch (_) {
          app.showToast(app.friendlyAiError ? app.friendlyAiError('', false) : 'AI overview is busy right now. Please write your summary below.');
        }
      });
    });

    document.getElementById('submit-exhibit-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!app.canSubmitExhibit()) {
        app.showToast('Only signed-in Coaches and Student Participants can submit an exhibit.');
        app.closeModal('modal-submit-exhibit');
        return;
      }
      if (!state.apiUrl) {
        app.showToast('Exhibit submission backend is not connected yet. Ask the RSTF Secretariat to configure apiUrl in data.js.');
        return;
      }
      const editId = (document.getElementById('exhibit-edit-id')?.value || '').trim();
      const isEdit = Boolean(editId);
      const submitBtn = document.getElementById('btn-submit-exhibit-go') || e.target.querySelector('button[type="submit"]');
      const title = document.getElementById('exhibit-title-input').value.trim();
      const code = document.getElementById('exhibit-booth-input').value.trim();
      const catEntry = (DATA.EXHIBIT_CATEGORY_CODES || []).find((c) => c.code === code);
      const category = catEntry ? catEntry.fullName : code;
      const booth = code;
      const summary = document.getElementById('exhibit-summary-input').value.trim();
      const posterFile = document.getElementById('exhibit-poster-input').files?.[0];
      const pdfFile = document.getElementById('exhibit-pdf-input').files?.[0];

      if (!isEdit && !posterFile) { app.showToast('Please attach a poster photo.'); return; }

      await app.withButtonLoading(submitBtn, isEdit ? 'Saving Changes…' : 'Submitting…', async () => {
        const compressed = posterFile ? await app.compressImageFile(posterFile, 1200, 0.82) : { dataUrl: '', mimeType: '' };
        const pdfB64 = pdfFile ? await readFileAsBase64(pdfFile) : '';
        const venueId = catEntry ? catEntry.venueId : 'stem-pavilion';

        const payload = {
          action: isEdit ? 'editExhibit' : 'submitExhibit',
          submittedByEmail: state.profile.email,
          submittedBy: state.profile.name,
          team: state.profile.school || state.profile.name,
          division: state.profile.division,
          title, category, booth, venueId, summary,
          posterBase64: compressed.dataUrl,
          posterMime: compressed.mimeType,
          abstractBase64: pdfB64,
          abstractFileName: pdfFile ? pdfFile.name : ''
        };
        if (isEdit) payload.id = editId;

        const res = await app.postToGas(payload);
        if (!res || !res.ok) {
          if (res && res.alreadySubmitted && Array.isArray(res.myExhibits)) {
            setMyExhibits(res.myExhibits);
            app.closeModal('modal-submit-exhibit');
          }
          app.showToast((res && res.error) || 'Submission failed');
          return;
        }
        if (Array.isArray(res.exhibits)) state.exhibits = res.exhibits;
        if (Array.isArray(res.myExhibits)) setMyExhibits(res.myExhibits);
        else await fetchMyExhibits();

        app.renderAllViews();
        app.closeModal('modal-submit-exhibit');
        e.target.reset();
        const editInput = document.getElementById('exhibit-edit-id');
        if (editInput) editInput.value = '';
        app.showToast(isEdit
          ? 'Exhibit updated! It will appear publicly once re-approved by the Admin.'
          : 'Exhibit submitted! It will appear in the Main App once approved by the Admin.');
      });
    });

    // ==========================================================================
    // 4. GOOGLE MAPS LIVE + LIVE GPS LOCATOR + 18 KIDAPAWAN ESSENTIAL SPOTS
    // ==========================================================================
    function haversineMeters(lat1, lon1, lat2, lon2) {
      const R = 6371000;
      const toRad = (deg) => (deg * Math.PI) / 180;
      const dLat = toRad(lat2 - lat1);
      const dLon = toRad(lon2 - lon1);
      const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
      return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
    }

    function renderGoogleMapsSpots() {
      const listEl = document.getElementById('gmaps-spots-list');
      const iframe = document.getElementById('gmaps-iframe');
      if (!listEl) return;

      const cat = state.activeSpotCat || 'all';
      const spots = (DATA.KIDAPAWAN_SPOTS || []).filter((s) => cat === 'all' || s.category === cat);

      listEl.innerHTML = spots.map((s) => {
        const distText = state.gpsPos
          ? `${haversineMeters(state.gpsPos.lat, state.gpsPos.lng, s.lat, s.lng)} m away`
          : s.category.toUpperCase();
        const dirUrl = state.gpsPos
          ? `https://www.google.com/maps/dir/?api=1&origin=${state.gpsPos.lat},${state.gpsPos.lng}&destination=${s.lat},${s.lng}`
          : `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`;

        return `
          <div class="spot-card">
            <div class="spot-card-head">
              <strong>${esc(s.name)}</strong>
              <span class="spot-dist">${esc(distText)}</span>
            </div>
            <p>${esc(s.address)} — ${esc(s.description)}</p>
            <div class="spot-card-actions">
              <button type="button" class="btn-ghost-sm" data-center-spot="${esc(s.id)}">Center on Map</button>
              <a href="${dirUrl}" target="_blank" rel="noopener noreferrer" class="tl-locate-btn">Directions ↗</a>
            </div>
          </div>`;
      }).join('');

      const extBtn = document.getElementById('btn-open-gmaps-external');
      if (iframe && state.gpsPos && !iframe.dataset.centeredSpot) {
        iframe.src = `https://www.google.com/maps?q=${state.gpsPos.lat},${state.gpsPos.lng}&z=16&output=embed`;
        if (extBtn) extBtn.href = `https://www.google.com/maps/search/?api=1&query=${state.gpsPos.lat},${state.gpsPos.lng}`;
      } else if (iframe && (!iframe.getAttribute('src') || iframe.getAttribute('src') === 'about:blank')) {
        iframe.src = iframe.dataset.defaultSrc || 'https://www.google.com/maps?q=7.0083,125.0894+(Kidapawan+City+Gymnasium)&z=16&output=embed';
      }
    }

    document.getElementById('gmaps-cat-pills')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-spot-cat]');
      if (!btn) return;
      state.activeSpotCat = btn.dataset.spotCat;
      document.querySelectorAll('[data-spot-cat]').forEach((b) => b.classList.toggle('active', b === btn));
      renderGoogleMapsSpots();
    });

    document.getElementById('gmaps-spots-list')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-center-spot]');
      if (!btn) return;
      focusSpotById(btn.dataset.centerSpot);
    });

    function focusSpotById(spotId) {
      const s = (DATA.KIDAPAWAN_SPOTS || []).find((x) => x.id === spotId);
      const iframe = document.getElementById('gmaps-iframe');
      if (!s || !iframe) return;
      iframe.dataset.centeredSpot = s.id;
      iframe.src = `https://www.google.com/maps?q=${s.lat},${s.lng}+(${encodeURIComponent(s.name)})&z=17&output=embed`;
      const extBtn = document.getElementById('btn-open-gmaps-external');
      if (extBtn) extBtn.href = `https://www.google.com/maps/search/?api=1&query=${s.lat},${s.lng}`;
      if (!state.gpsPos) {
        const pill = document.getElementById('gps-status-pill');
        if (pill) pill.textContent = `Centered on ${s.name}`;
      }
      app.showToast(`Centered Google Map on ${s.name}`);
    }

    document.getElementById('btn-gps-locate')?.addEventListener('click', () => {
      const pill = document.getElementById('gps-status-pill');
      if (!navigator.geolocation) {
        app.showToast('GPS geolocation is not supported on this device.');
        return;
      }
      if (pill) pill.textContent = 'Acquiring live GPS fix…';
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          state.gpsPos = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          if (pill) pill.textContent = `Live GPS: ${state.gpsPos.lat.toFixed(4)}, ${state.gpsPos.lng.toFixed(4)} (±${Math.round(pos.coords.accuracy)}m)`;
          const iframe = document.getElementById('gmaps-iframe');
          if (iframe) {
            delete iframe.dataset.centeredSpot;
            iframe.src = `https://www.google.com/maps?q=${state.gpsPos.lat},${state.gpsPos.lng}&z=16&output=embed`;
          }
          const extBtn = document.getElementById('btn-open-gmaps-external');
          if (extBtn) extBtn.href = `https://www.google.com/maps/search/?api=1&query=${state.gpsPos.lat},${state.gpsPos.lng}`;
          renderGoogleMapsSpots();
          app.showToast('Live GPS location updated!');
        },
        () => {
          if (pill) pill.textContent = 'GPS permission denied · Showing Kidapawan City';
          app.showToast('Allow location access to measure distances from where you are.');
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    });

    // ==========================================================================
    // 5. AUTOMATIC SCHEDULE TRACKER
    // ==========================================================================
    const PH_OFFSET_MS = 8 * 60 * 60 * 1000;
    const SCHEDULE_MONTH_MAP = {
      jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
      jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12
    };

    function parseTimeToMinutes(timeStr) {
      const raw = String(timeStr || '').trim();
      if (!raw) return null;
      const m12 = raw.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
      if (m12) {
        let h = Number(m12[1]);
        const min = Number(m12[2]);
        const ampm = m12[3].toUpperCase();
        if (ampm === 'PM' && h !== 12) h += 12;
        if (ampm === 'AM' && h === 12) h = 0;
        return h * 60 + min;
      }
      const m24 = raw.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
      if (m24) {
        return Number(m24[1]) * 60 + Number(m24[2]);
      }
      return null;
    }

    function parseScheduleDateParts(session) {
      const label = String(session && session.dateLabel || '').trim();
      if (label) {
        const iso = label.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
        if (iso) {
          return { year: Number(iso[1]), month: Number(iso[2]), day: Number(iso[3]) };
        }
        const named = label.match(/([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?/);
        if (named) {
          const month = SCHEDULE_MONTH_MAP[named[1].slice(0, 3).toLowerCase()];
          if (month) {
            return {
              year: named[3] ? Number(named[3]) : 2026,
              month,
              day: Number(named[2])
            };
          }
        }
        const slash = label.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
        if (slash) {
          return { year: Number(slash[3]), month: Number(slash[1]), day: Number(slash[2]) };
        }
      }
      const dayKey = String(session && session.day || '').trim().toLowerCase();
      if (dayKey === 'day0') return { year: 2026, month: 12, day: 11 };
      if (dayKey === 'day1') return { year: 2026, month: 12, day: 12 };
      if (dayKey === 'day2') return { year: 2026, month: 12, day: 13 };
      return null;
    }

    function toPhEpochMs(year, month, day, minsFromMidnight) {
      return Date.UTC(year, month - 1, day, 0, minsFromMidnight || 0, 0, 0) - PH_OFFSET_MS;
    }

    function setTrackerBadge(badgeEl, text, toneClass) {
      if (!badgeEl) return;
      badgeEl.textContent = text;
      badgeEl.classList.remove('chip-emerald', 'chip-amber', 'chip-glass');
      badgeEl.classList.add(toneClass || 'chip-glass');
    }

    function updateAutoScheduleTracker() {
      const titleEl = document.getElementById('auto-sched-title');
      const subEl = document.getElementById('auto-sched-sub');
      const badgeEl = document.getElementById('auto-sched-badge');
      if (!titleEl) return;

      if (!state.schedule.length) {
        titleEl.textContent = 'Official Program Schedule Coming Soon';
        if (subEl) subEl.textContent = 'Live automatic session tracking will activate once the 2026 RSTF Secretariat posts the schedule.';
        setTrackerBadge(badgeEl, 'AWAITING POST', 'chip-glass');
        return;
      }

      const nowMs = Date.now();
      const timedSessions = [];

      state.schedule.forEach((s) => {
        const parts = parseScheduleDateParts(s);
        const startMins = parseTimeToMinutes(s.time);
        if (!parts || startMins === null) return;
        const parsedEnd = parseTimeToMinutes(s.endTime);
        const endMins = (parsedEnd !== null && parsedEnd >= startMins) ? parsedEnd : (startMins + 60);
        const startMs = toPhEpochMs(parts.year, parts.month, parts.day, startMins);
        const endMs = toPhEpochMs(parts.year, parts.month, parts.day, endMins);
        timedSessions.push({ session: s, parts, startMs, endMs });
      });

      timedSessions.sort((a, b) => (a.startMs - b.startMs) || (a.endMs - b.endMs));

      if (!timedSessions.length) {
        const fallback = state.schedule[0];
        titleEl.textContent = `Upcoming: ${fallback.title}`;
        if (subEl) subEl.textContent = `${fallback.dateLabel} · ${fallback.time} at ${fallback.venueName}`;
        setTrackerBadge(badgeEl, 'SCHEDULED', 'chip-glass');
        return;
      }

      let currentItem = null;
      let nextItem = null;

      for (let i = 0; i < timedSessions.length; i += 1) {
        const item = timedSessions[i];
        if (nowMs >= item.startMs && nowMs <= item.endMs) {
          currentItem = item;
          break;
        }
        if (!nextItem && item.startMs > nowMs) {
          nextItem = item;
        }
      }

      if (currentItem) {
        const current = currentItem.session;
        titleEl.textContent = `Ongoing Now: ${current.title}`;
        if (subEl) {
          const timeRange = current.endTime ? `${current.time}–${current.endTime}` : current.time;
          subEl.textContent = `${current.dateLabel} · ${timeRange} at ${current.venueName}`;
        }
        setTrackerBadge(badgeEl, 'HAPPENING NOW', 'chip-emerald');
        return;
      }

      if (nextItem) {
        const next = nextItem.session;
        const diffMs = nextItem.startMs - nowMs;
        const diffMins = Math.max(1, Math.ceil(diffMs / 60000));

        if (diffMins <= 30) {
          titleEl.textContent = `Up Next: ${next.title}`;
          if (subEl) subEl.textContent = `${next.dateLabel} · Starts at ${next.time} (in ${diffMins} min${diffMins === 1 ? '' : 's'}) · ${next.venueName}`;
          setTrackerBadge(badgeEl, 'STARTING SOON', 'chip-amber');
          if (!state.autoAdvisories.some((a) => a.id === next.id)) {
            state.autoAdvisories.unshift({
              id: next.id,
              time: next.time,
              text: `Auto-Reminder: "${next.title}" starts in ${diffMins} mins at ${next.venueName}.`
            });
            state.notifRead = false;
            app.renderNotifications();
          }
        } else if (diffMins < 60) {
          titleEl.textContent = `Up Next: ${next.title}`;
          if (subEl) subEl.textContent = `${next.dateLabel} · Starts at ${next.time} (in ${diffMins} mins) · ${next.venueName}`;
          setTrackerBadge(badgeEl, 'UPCOMING', 'chip-glass');
        } else if (diffMins < 24 * 60) {
          const hrs = Math.floor(diffMins / 60);
          const remMins = diffMins % 60;
          const countdown = remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs} hr${hrs === 1 ? '' : 's'}`;
          titleEl.textContent = `Up Next: ${next.title}`;
          if (subEl) subEl.textContent = `${next.dateLabel} · Starts at ${next.time} (in ${countdown}) · ${next.venueName}`;
          setTrackerBadge(badgeEl, 'UPCOMING', 'chip-glass');
        } else {
          const nowPh = new Date(nowMs + PH_OFFSET_MS);
          const todayMidnightUtc = Date.UTC(nowPh.getUTCFullYear(), nowPh.getUTCMonth(), nowPh.getUTCDate());
          const nextMidnightUtc = Date.UTC(nextItem.parts.year, nextItem.parts.month - 1, nextItem.parts.day);
          const dayDiff = Math.max(1, Math.round((nextMidnightUtc - todayMidnightUtc) / 86400000));
          const dayLabel = dayDiff === 1 ? 'Tomorrow' : `in ${dayDiff} days`;
          const timeRange = next.endTime ? `${next.time}–${next.endTime}` : next.time;
          titleEl.textContent = `Upcoming: ${next.title}`;
          if (subEl) subEl.textContent = `${next.dateLabel} · ${timeRange} (${dayLabel}) · ${next.venueName}`;
          setTrackerBadge(badgeEl, 'SCHEDULED', 'chip-glass');
        }
        return;
      }

      titleEl.textContent = '2026 RSTF Program Concluded';
      if (subEl) subEl.textContent = 'All scheduled sessions for the 2026 Regional Science & Technology Fair have concluded. Thank you for participating!';
      setTrackerBadge(badgeEl, 'COMPLETED', 'chip-glass');
    }

    // ==========================================================================
    // 6. MERCH STORE, CART & GCASH / COD CHECKOUT
    // ==========================================================================
    function updateCartBadges() {
      const totalQty = cart.reduce((sum, item) => sum + (Number(item.qty) || 1), 0);
      const headerCount = document.getElementById('merch-cart-count');
      const sideBadge = document.getElementById('sidebar-cart-badge');
      if (headerCount) headerCount.textContent = String(totalQty);
      if (sideBadge) {
        sideBadge.textContent = String(totalQty);
        sideBadge.classList.toggle('hidden', totalQty === 0);
      }
    }

    function getMerchEligibility() {
      const loggedIn = Boolean((state.profile?.verified || state.profile?.loggedIn) && state.profile?.email);
      const attendanceDays = Array.isArray(state.raffleStatus?.attendanceDays)
        ? state.raffleStatus.attendanceDays
        : [];
      const hasAttendance = loggedIn && attendanceDays.length > 0;
      return {
        loggedIn,
        hasAttendance,
        attendanceDays,
        canOrder: loggedIn && hasAttendance
      };
    }

    async function ensureMerchOrderAccess() {
      let elig = getMerchEligibility();
      if (!elig.loggedIn) {
        app.showToast('Only registered RSTF accounts can order merch. Please sign in or register first.');
        openAuthModal('login');
        return false;
      }
      if (!elig.hasAttendance && state.apiUrl) {
        await fetchMyRaffleStatus();
        elig = getMerchEligibility();
      }
      if (!elig.hasAttendance) {
        if (!isAttendanceEnabled()) {
          app.showToast('Venue attendance check-in is required before ordering merch, and check-in is currently paused by Admin.');
          return false;
        }
        app.showToast('Venue attendance check-in is required before ordering merch. Please check in at the venue first.');
        openAttendanceModal();
        return false;
      }
      return true;
    }

    function renderMerchView() {
      updateCartBadges();
      const grid = document.getElementById('merch-grid');
      if (!grid) return;

      const elig = getMerchEligibility();
      const banner = document.getElementById('merch-eligibility-banner');
      if (banner) {
        banner.classList.remove('hidden', 'unlocked');
        if (!elig.loggedIn) {
          banner.innerHTML = `
            <div class="merch-eligibility-copy">
              <strong>🔒 Registered Attendees Only</strong>
              <span>You can browse official 2026 RSTF merch anytime, but only registered accounts with verified venue attendance can place orders.</span>
            </div>
            <button type="button" class="btn-amber" data-merch-action="auth">Sign In / Register</button>
          `;
        } else if (!elig.hasAttendance) {
          const attOn = isAttendanceEnabled();
          banner.innerHTML = `
            <div class="merch-eligibility-copy">
              <strong>📍 Venue Check-In Required to Order</strong>
              <span>${attOn
                ? 'Your account is signed in, but venue attendance is required before ordering merch. Scan the Venue Check-In QR at the venue to unlock ordering.'
                : 'Your account is signed in, but venue attendance is required before ordering merch. Venue Check-In is currently paused by Admin.'}</span>
            </div>
            ${attOn ? '<button type="button" class="btn-amber" data-merch-action="checkin">Check In at Venue</button>' : ''}
          `;
        } else {
          banner.classList.add('unlocked');
          const daysLabel = elig.attendanceDays.map((d) => (d === 'day2' ? 'Day 2' : 'Day 1')).join(' & ');
          banner.innerHTML = `
            <div class="merch-eligibility-copy">
              <strong>✓ Verified Attendee — Merch Ordering Unlocked</strong>
              <span>Checked in (${esc(daysLabel)}). Add items to your cart and pay via GCash or Cash on Delivery to your billeting quarter.</span>
            </div>
          `;
        }
      }

      const items = state.merchItems.filter((m) => String(m.available).toLowerCase() !== 'false');
      if (!items.length) {
        grid.innerHTML = `<div class="glass-card" style="grid-column:1/-1"><h3>Merch Store Opening Soon</h3></div>`;
        return;
      }

      grid.innerHTML = items.map((m) => {
        const sizes = String(m.sizes || 'Standard').split(',').map((s) => s.trim()).filter(Boolean);
        const rawPhotos = Array.isArray(m.imageUrls) && m.imageUrls.length ? m.imageUrls.slice(0, 3) : (m.imageUrl ? [m.imageUrl] : []);
        const photos = rawPhotos.map((u) => (app.resolveSafeAssetUrl ? app.resolveSafeAssetUrl(u, app.getFallbackLogo()) : u)).filter(Boolean);
        const imgSrc = photos[0] || './LOGO%20(WITH%20SEALS).webp';
        const btnLabel = elig.canOrder
          ? 'Add to Cart'
          : (!elig.loggedIn ? '🔒 Sign In to Order' : '📍 Check In to Order');
        return `
          <article class="glass-card merch-card">
            <img id="merch-main-img-${esc(m.id)}" src="${esc(imgSrc)}" alt="${esc(m.name)}" loading="lazy" />
            ${photos.length > 1 ? `<div class="merch-photo-thumbs">${photos.map((pUrl, idx) => `<button type="button" class="merch-thumb-btn${idx === 0 ? ' active' : ''}" data-merch-img-target="merch-main-img-${esc(m.id)}" data-merch-img-src="${esc(pUrl)}" aria-label="View photo ${idx + 1}"><img src="${esc(pUrl)}" alt="" loading="lazy" /></button>`).join('')}</div>` : ''}
            <div class="merch-card-body">
              <span class="eyebrow-tag" style="margin:0">${esc(m.category || 'Merch')} · Stock: ${Number(m.stock) || 0}</span>
              <h3 style="font-size:1rem">${esc(m.name)}</h3>
              <p style="font-size:0.78rem;color:var(--text-secondary)">${esc(m.description)}</p>
              <div class="merch-price">₱${Number(m.price) || 0}</div>
              <div class="merch-controls">
                <select id="merch-size-${esc(m.id)}">
                  ${sizes.map((sz) => `<option value="${esc(sz)}">${esc(sz)}</option>`).join('')}
                </select>
                <button type="button" class="btn-primary${elig.canOrder ? '' : ' merch-locked-btn'}" style="flex:1;padding:8px 12px;font-size:0.78rem" data-add-cart="${esc(m.id)}">${btnLabel}</button>
              </div>
            </div>
          </article>`;
      }).join('');

      const ordersBox = document.getElementById('my-merch-orders');
      const myOrders = app.safeLoad(KEYS.ORDERS, []);
      if (ordersBox) {
        ordersBox.classList.toggle('hidden', !myOrders.length);
        if (myOrders.length) {
          ordersBox.innerHTML = `<h3 style="margin-bottom:8px">My Recent Merch Orders</h3>` +
            myOrders.slice(0, 4).map((o) => `
              <div style="padding:8px 0;border-top:1px solid var(--border-glass);font-size:0.8rem">
                <strong>${esc(o.orderCode)}</strong> · ₱${o.totalAmount} (${esc(o.paymentMethod)}) — Deliver to: <em>${esc(o.quarterLocation)}</em> [${esc(o.status)}]
              </div>`).join('');
        }
      }
    }

    function renderCartModal() {
      const listEl = document.getElementById('cart-items-list');
      const totalEl = document.getElementById('cart-total-amount');
      if (!listEl || !totalEl) return;

      if (!cart.length) {
        listEl.innerHTML = `<p style="color:var(--text-muted);font-size:0.84rem">Your cart is empty. Add 2026 RSTF merch first.</p>`;
        totalEl.textContent = '₱0';
      } else {
        let total = 0;
        listEl.innerHTML = cart.map((c, idx) => {
          const lineTotal = (Number(c.price) || 0) * (Number(c.qty) || 1);
          total += lineTotal;
          return `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;border-radius:10px;background:rgba(255,255,255,0.05);margin-bottom:6px">
              <div>
                <strong style="font-size:0.85rem">${esc(c.name)}</strong> (${esc(c.size)})<br/>
                <span style="font-size:0.75rem;color:var(--text-muted)">₱${c.price} × ${c.qty} = ₱${lineTotal}</span>
              </div>
              <button type="button" class="btn-ghost-sm" data-remove-cart="${idx}">Remove</button>
            </div>`;
        }).join('');
        totalEl.textContent = `₱${total}`;
      }

      document.getElementById('checkout-name').value = state.profile.name || '';
      document.getElementById('gcash-account-display').textContent = state.gcashInfo.gcashName || '2026 RSTF Secretariat';
      document.getElementById('gcash-number-display').textContent = state.gcashInfo.gcashNumber || 'To be announced';
      const qrImg = document.getElementById('gcash-qr-img');
      if (qrImg) {
        qrImg.src = state.gcashInfo.gcashQrUrl || '';
        qrImg.classList.toggle('hidden', !state.gcashInfo.gcashQrUrl);
      }
      app.openModal('modal-cart');
    }

    document.getElementById('merch-eligibility-banner')?.addEventListener('click', (e) => {
      const actBtn = e.target.closest('[data-merch-action]');
      if (!actBtn) return;
      if (actBtn.dataset.merchAction === 'auth') openAuthModal('login');
      else if (actBtn.dataset.merchAction === 'checkin') openAttendanceModal();
    });

    document.getElementById('merch-grid')?.addEventListener('click', async (e) => {
      const thumbBtn = e.target.closest('[data-merch-img-target]');
      if (thumbBtn) {
        const mainImg = document.getElementById(thumbBtn.dataset.merchImgTarget);
        if (mainImg && thumbBtn.dataset.merchImgSrc) mainImg.src = thumbBtn.dataset.merchImgSrc;
        thumbBtn.parentElement?.querySelectorAll('.merch-thumb-btn').forEach((b) => b.classList.remove('active'));
        thumbBtn.classList.add('active');
        return;
      }
      const btn = e.target.closest('[data-add-cart]');
      if (!btn) return;
      if (!(await ensureMerchOrderAccess())) return;
      const item = state.merchItems.find((m) => m.id === btn.dataset.addCart);
      if (!item) return;
      const sizeSel = document.getElementById(`merch-size-${item.id}`);
      const size = sizeSel ? sizeSel.value : 'Standard';
      const existing = cart.find((c) => c.id === item.id && c.size === size);
      if (existing) existing.qty += 1;
      else cart.push({ id: item.id, name: item.name, price: item.price, size, qty: 1 });
      app.safeSave(KEYS.CART, cart);
      updateCartBadges();
      app.showToast(`Added ${item.name} (${size}) to cart!`);
    });

    document.getElementById('btn-open-cart')?.addEventListener('click', async () => {
      if (!(await ensureMerchOrderAccess())) return;
      renderCartModal();
    });
    document.getElementById('cart-items-list')?.addEventListener('click', (e) => {
      const rem = e.target.closest('[data-remove-cart]');
      if (!rem) return;
      cart.splice(Number(rem.dataset.removeCart), 1);
      app.safeSave(KEYS.CART, cart);
      updateCartBadges();
      renderCartModal();
    });

    document.getElementById('checkout-payment')?.addEventListener('change', (e) => {
      document.getElementById('checkout-gcash-box')?.classList.toggle('hidden', e.target.value !== 'GCash');
    });

    document.getElementById('checkout-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!(await ensureMerchOrderAccess())) return;
      if (!cart.length) { app.showToast('Your cart is empty.'); return; }

      const buyerName = document.getElementById('checkout-name').value.trim();
      const contactNumber = document.getElementById('checkout-contact').value.trim();
      const quarterLocation = document.getElementById('checkout-quarter').value.trim();
      const roomLandmark = document.getElementById('checkout-room').value.trim();
      const paymentMethod = document.getElementById('checkout-payment').value;
      const gcashRef = document.getElementById('checkout-gcash-ref').value.trim();

      if (paymentMethod === 'GCash' && !gcashRef) {
        app.showToast('Please enter your GCash reference number.');
        return;
      }

      const totalAmount = cart.reduce((s, c) => s + (Number(c.price) || 0) * (Number(c.qty) || 1), 0);
      const orderPayload = {
        action: 'placeMerchOrder',
        userId: state.profile.id || '',
        buyerName,
        buyerEmail: state.profile.email || '',
        contactNumber,
        quarterLocation,
        roomLandmark,
        paymentMethod,
        gcashRef,
        items: cart.slice(),
        totalAmount
      };

      if (!state.apiUrl) {
        app.showToast('Merch ordering service is not connected yet. Ask the RSTF Secretariat to configure apiUrl in data.js.');
        return;
      }

      const submitBtn = e.target.querySelector('button[type="submit"]');
      await app.withButtonLoading(submitBtn, 'Placing Order…', async () => {
        const res = await app.postToGas(orderPayload);
        if (!res || !res.ok) {
          app.showToast((res && res.error) || 'Order failed');
          if (res && res.code === 'AUTH_REQUIRED') {
            app.closeModal('modal-cart');
            openAuthModal('login');
          } else if (res && res.code === 'ATTENDANCE_REQUIRED') {
            app.closeModal('modal-cart');
            openAttendanceModal();
          }
          return;
        }
        const savedOrder = res.order;

        const myOrders = app.safeLoad(KEYS.ORDERS, []);
        myOrders.unshift(savedOrder);
        app.safeSave(KEYS.ORDERS, myOrders.slice(0, 10));

        cart = [];
        app.safeSave(KEYS.CART, cart);
        app.closeModal('modal-cart');
        renderMerchView();
        app.showToast(`Order ${savedOrder.orderCode} placed! Delivery to ${quarterLocation}.`);
      });
    });

    // ==========================================================================
    // BOOTSTRAP FEATURE HOOKS
    // ==========================================================================
    window.RSTFFeatures = {
      openAuthModal,
      openAttendanceModal,
      openRaffleModal,
      fetchMyRaffleStatus,
      syncProfileEditSection,
      renderGoogleMapsSpots,
      focusSpotById,
      renderMerchView,
      fetchMyExhibits,
      renderMyExhibitsSection,
      openExhibitSubmitModal,
      openExhibitSubmitModalById,
      onPayloadApplied: () => {
        updateAutoScheduleTracker();
        renderAttendanceDailyTracker();
        renderMerchView();
        renderMyExhibitsSection();
        if (app.syncProfileUI) app.syncProfileUI();
      }
    };

    updateAutoScheduleTracker();
    setInterval(updateAutoScheduleTracker, 30000);
    renderGoogleMapsSpots();
    renderMerchView();
    fetchMyExhibits();
    fetchMyRaffleStatus();
  }

  if (window.RSTFApp && window.RSTFApp.onReady) {
    window.RSTFApp.onReady(initFeatures);
  } else {
    document.addEventListener('DOMContentLoaded', initFeatures);
  }
})();
