/*
 * ============================================================================
 * CHANGE LOG (Max 5 entries — newest on top, oldest removed when > 5)
 * v2.6.4 | December 3, 2026, 12:48 PM | [Fix] Enforced Coach / Student Participant role check on openExhibitSubmitModal(), #btn-generate-abstract-ai, and #submit-exhibit-form submission.
 * v2.4.1 | December 3, 2026, 11:25 AM | [New Feature] Added password reveal/hide toggles across Sign In, Registration, and Forgot Password forms plus Confirm Password live match hint & submit validation.
 * v2.4.0 | December 3, 2026, 11:20 AM | [Fix] Updated updateAutoScheduleTracker() to render an "Official Program Schedule Coming Soon / AWAITING POST" state when schedule is empty and refined Merch empty-state copy.
 * v2.3.2 | December 3, 2026, 10:08 AM | [New Feature / Fix] Exported openAuthModal on window.RSTFFeatures and reset display name/badge on sign-out so unregistered visitors are cleanly gated from Public Chat.
 * v2.3.1 | December 3, 2026, 10:02 AM | [Fix] Removed "to Google Drive" wording from attendee exhibit upload toast.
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
    let pendingVerifyEmail = '';
    let verifiedRegKey = { key: '', allowedRole: '' };
    let verifiedProfileKey = { key: '', allowedRole: '' };
    let cart = app.safeLoad(KEYS.CART, []);
    if (!Array.isArray(cart)) cart = [];

    function applyAllowedRoleOptions(selectEl, allowedRole) {
      if (!selectEl) return;
      const allRoles = ['Regional Facilitator', 'Teacher Staff'];
      const filtered = (!allowedRole || allowedRole === 'Any')
        ? allRoles
        : allRoles.filter((r) => r === allowedRole);
      selectEl.innerHTML = filtered.map((r) => `<option value="${esc(r)}">${esc(r)}</option>`).join('');
    }

    async function verifyRoleKeyLocalOrCloud(rawCode, consume, chosenRole) {
      const code = String(rawCode || '').trim().toUpperCase();
      if (!code) return { ok: false, error: 'Please enter the admin-issued access key.' };
      if (state.apiUrl) {
        if (consume) return { ok: true, valid: true, allowedRole: verifiedRegKey.allowedRole || 'Any' };
        return await app.postToGas({ action: 'verifyRoleKey', roleKey: code });
      }
      const list = app.safeLoad(KEYS.LOCAL_ROLE_KEYS, []);
      const idx = list.findIndex((k) => String(k.code || '').trim().toUpperCase() === code && k.active !== false);
      if (idx === -1) {
        return { ok: false, error: 'Invalid or inactive access key. Ask the RSTF Admin for an active key.' };
      }
      const item = list[idx];
      const allowedRole = item.role || 'Any';
      if (chosenRole && allowedRole !== 'Any' && allowedRole !== chosenRole) {
        return { ok: false, error: `This key is only valid for: ${allowedRole}.` };
      }
      if (consume) {
        item.usedCount = (Number(item.usedCount) || 0) + 1;
        if (!item.reusable) item.active = false;
        list[idx] = item;
        app.safeSave(KEYS.LOCAL_ROLE_KEYS, list);
      }
      return { ok: true, valid: true, allowedRole };
    }

    function setKeyStatus(el, msg, isOk) {
      if (!el) return;
      el.textContent = msg || '';
      el.classList.toggle('ok', Boolean(msg && isOk));
      el.classList.toggle('err', Boolean(msg && !isOk));
    }

    // ==========================================================================
    // CRYPTO HASHING FOR LOCAL DEMO MODE
    // ==========================================================================
    async function hashString(str) {
      if (window.crypto && window.crypto.subtle && window.TextEncoder) {
        const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
        return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
      }
      // Simple deterministic fallback for non-HTTPS file:// contexts without subtle crypto
      let h = 2166136261;
      for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      return 'fb-' + (h >>> 0).toString(16);
    }

    function readFileAsBase64(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.onload = () => resolve(String(reader.result || ''));
        reader.readAsDataURL(file);
      });
    }

    // ==========================================================================
    // 1. ACCOUNT AUTH, EMAIL VERIFICATION, PROFILE PHOTO & FORGOT PASSWORD
    // ==========================================================================
    function populateAuthSelects() {
      const divSel = document.getElementById('reg-division');
      const sqSel = document.getElementById('reg-secret-q');
      if (divSel) {
        divSel.innerHTML = state.unitLogos
          .filter((u) => u.unitType !== 'official' || u.name === 'DepEd Kidapawan City')
          .map((d) => {
            const clean = d.name.replace('DepEd ', '');
            return `<option value="${esc(clean)}">${esc(clean)}</option>`;
          }).join('');
      }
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
      document.querySelectorAll('[data-auth-tab]').forEach((b) => b.classList.toggle('active', b.dataset.authTab === tab));
      document.getElementById('auth-login-form')?.classList.toggle('hidden', tab !== 'login');
      document.getElementById('auth-register-form')?.classList.toggle('hidden', tab !== 'register');
      document.getElementById('auth-verify-form')?.classList.toggle('hidden', tab !== 'verify');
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
      app.safeSave(KEYS.PROFILE, state.profile);
      app.syncProfileUI();
      app.closeModal('modal-profile');
      app.showToast('Signed out. Sign in or register to post in Public Chat.');
    });

    document.querySelectorAll('[data-auth-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchAuthTab(btn.dataset.authTab));
    });

    document.getElementById('reg-badge')?.addEventListener('change', (e) => {
      const isOther = e.target.value === 'Other';
      verifiedRegKey = { key: '', allowedRole: '' };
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
      const code = document.getElementById('reg-other-key')?.value.trim();
      const statusEl = document.getElementById('reg-other-key-status');
      const res = await verifyRoleKeyLocalOrCloud(code, false, '');
      if (!res || !res.ok) {
        verifiedRegKey = { key: '', allowedRole: '' };
        document.getElementById('reg-other-wrap')?.classList.add('hidden');
        setKeyStatus(statusEl, (res && res.error) || 'Invalid access key.', false);
        return;
      }
      verifiedRegKey = { key: String(code || '').trim().toUpperCase(), allowedRole: res.allowedRole || 'Any' };
      applyAllowedRoleOptions(document.getElementById('reg-other-role'), verifiedRegKey.allowedRole);
      document.getElementById('reg-other-wrap')?.classList.remove('hidden');
      setKeyStatus(statusEl, `Key confirmed (${verifiedRegKey.allowedRole}). Select your position below.`, true);
    });

    // Register submission
    document.getElementById('auth-register-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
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
      const roleKey = badge === 'Other' ? verifiedRegKey.key : '';
      const division = document.getElementById('reg-division').value;
      const school = document.getElementById('reg-school').value.trim();
      const secretQuestion = document.getElementById('reg-secret-q').value;
      const secretAnswer = document.getElementById('reg-secret-a').value.trim();
      const avatarFile = document.getElementById('reg-avatar-file').files?.[0];

      let avatarBase64 = '';
      let avatarMime = '';
      if (avatarFile) {
        const comp = await app.compressImageFile(avatarFile, 380, 0.78);
        avatarBase64 = comp.dataUrl;
        avatarMime = comp.mimeType;
      }

      if (state.apiUrl) {
        app.showToast('Registering & sending verification email…');
        const res = await app.postToGas({
          action: 'registerUser',
          name, email, password, badge, otherRole, roleKey, division, school,
          secretQuestion, secretAnswer, avatarBase64, avatarMime
        });
        if (!res || !res.ok) {
          app.showToast((res && res.error) || 'Registration failed.');
          return;
        }
        verifiedRegKey = { key: '', allowedRole: '' };
        pendingVerifyEmail = email;
        document.getElementById('verify-email-label').textContent = email;
        switchAuthTab('verify');
        app.showToast(res.mailNote || '6-digit verification code sent to your email!');
      } else {
        if (badge === 'Other') {
          const check = await verifyRoleKeyLocalOrCloud(roleKey, true, otherRole);
          if (!check || !check.ok) {
            app.showToast((check && check.error) || 'Access key invalid or already used.');
            return;
          }
        }
        const users = app.safeLoad(KEYS.LOCAL_USERS, []);
        if (users.some((u) => u.email === email)) {
          app.showToast('This email is already registered locally.');
          return;
        }
        const code = String(Math.floor(100000 + Math.random() * 900000));
        const passwordHash = await hashString(email + ':' + password);
        const secretAnswerHash = await hashString(email + ':' + secretAnswer.toLowerCase());
        users.push({
          id: 'usr-' + Date.now(),
          email, passwordHash, secretQuestion, secretAnswerHash,
          verified: false, verificationCode: code,
          name, badge, otherRole, division, school,
          avatarUrl: avatarBase64
        });
        app.safeSave(KEYS.LOCAL_USERS, users);
        verifiedRegKey = { key: '', allowedRole: '' };
        pendingVerifyEmail = email;
        document.getElementById('verify-email-label').textContent = `${email} (Demo Code: ${code})`;
        switchAuthTab('verify');
        app.showToast(`Demo Verification Code: ${code}`);
      }
    });

    // Email Verification submission
    document.getElementById('auth-verify-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const code = document.getElementById('verify-code-input').value.trim();
      if (state.apiUrl) {
        const res = await app.postToGas({ action: 'verifyEmail', email: pendingVerifyEmail, code });
        if (!res || !res.ok) { app.showToast((res && res.error) || 'Invalid code'); return; }
        applySignedInUser(res.user);
        app.showToast('Email verified! Welcome to 2026 RSTF.');
      } else {
        const users = app.safeLoad(KEYS.LOCAL_USERS, []);
        const u = users.find((x) => x.email === pendingVerifyEmail);
        if (!u || u.verificationCode !== code) { app.showToast('Incorrect verification code.'); return; }
        u.verified = true;
        app.safeSave(KEYS.LOCAL_USERS, users);
        applySignedInUser(u);
        app.showToast('Email verified locally!');
      }
    });

    // Login submission
    document.getElementById('auth-login-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('login-email').value.trim().toLowerCase();
      const password = document.getElementById('login-password').value;

      if (state.apiUrl) {
        const res = await app.postToGas({ action: 'loginUser', email, password });
        if (!res || !res.ok) {
          if (res && res.requiresVerification) {
            pendingVerifyEmail = email;
            document.getElementById('verify-email-label').textContent = email;
            switchAuthTab('verify');
          }
          app.showToast((res && res.error) || 'Sign in failed.');
          return;
        }
        applySignedInUser(res.user);
        app.showToast(`Signed in as ${res.user.name}`);
      } else {
        const users = app.safeLoad(KEYS.LOCAL_USERS, []);
        const u = users.find((x) => x.email === email);
        const h = await hashString(email + ':' + password);
        if (!u || u.passwordHash !== h) { app.showToast('Invalid email or password.'); return; }
        if (!u.verified) {
          pendingVerifyEmail = email;
          document.getElementById('verify-email-label').textContent = `${email} (Code: ${u.verificationCode})`;
          switchAuthTab('verify');
          return;
        }
        applySignedInUser(u);
        app.showToast(`Signed in as ${u.name}`);
      }
    });

    // Forgot Password -> Secret Question -> Reset
    document.getElementById('btn-fetch-secret-q')?.addEventListener('click', async () => {
      const email = document.getElementById('forgot-email').value.trim().toLowerCase();
      if (!email) return;
      if (state.apiUrl) {
        const res = await app.postToGas({ action: 'getSecretQuestion', email });
        if (!res || !res.ok) { app.showToast((res && res.error) || 'Email not found'); return; }
        document.getElementById('forgot-question-label').textContent = 'Question: ' + res.secretQuestion;
        document.getElementById('auth-reset-form').classList.remove('hidden');
      } else {
        const users = app.safeLoad(KEYS.LOCAL_USERS, []);
        const u = users.find((x) => x.email === email);
        if (!u) { app.showToast('No local account found for that email.'); return; }
        document.getElementById('forgot-question-label').textContent = 'Question: ' + u.secretQuestion;
        document.getElementById('auth-reset-form').classList.remove('hidden');
      }
    });

    document.getElementById('auth-reset-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('forgot-email').value.trim().toLowerCase();
      const secretAnswer = document.getElementById('forgot-answer').value.trim();
      const newPassword = document.getElementById('forgot-new-pw').value;

      if (state.apiUrl) {
        const res = await app.postToGas({ action: 'resetPassword', email, secretAnswer, newPassword });
        if (!res || !res.ok) { app.showToast((res && res.error) || 'Reset failed'); return; }
        app.showToast('Password updated! Please sign in.');
        switchAuthTab('login');
      } else {
        const users = app.safeLoad(KEYS.LOCAL_USERS, []);
        const u = users.find((x) => x.email === email);
        if (!u) return;
        const ansHash = await hashString(email + ':' + secretAnswer.toLowerCase());
        if (ansHash !== u.secretAnswerHash) { app.showToast('Incorrect secret answer.'); return; }
        u.passwordHash = await hashString(email + ':' + newPassword);
        app.safeSave(KEYS.LOCAL_USERS, users);
        app.showToast('Password reset locally! Please sign in.');
        switchAuthTab('login');
      }
    });

    // Profile badge role key gate + Update Profile Form
    document.getElementById('profile-role-input')?.addEventListener('change', (e) => {
      const isOther = e.target.value === 'Other';
      const alreadyAuthOther = state.profile.verified && state.profile.badge === 'Other' && Boolean(state.profile.otherRole);
      verifiedProfileKey = { key: '', allowedRole: '' };
      document.getElementById('profile-other-key-wrap')?.classList.toggle('hidden', !isOther || alreadyAuthOther);
      document.getElementById('profile-other-role-wrap')?.classList.toggle('hidden', !isOther || !alreadyAuthOther);
      setKeyStatus(document.getElementById('profile-other-key-status'), '', false);
    });

    document.getElementById('profile-other-key')?.addEventListener('input', () => {
      verifiedProfileKey = { key: '', allowedRole: '' };
      if (!(state.profile.verified && state.profile.badge === 'Other' && state.profile.otherRole)) {
        document.getElementById('profile-other-role-wrap')?.classList.add('hidden');
      }
      setKeyStatus(document.getElementById('profile-other-key-status'), '', false);
    });

    document.getElementById('btn-verify-profile-role-key')?.addEventListener('click', async () => {
      const code = document.getElementById('profile-other-key')?.value.trim();
      const statusEl = document.getElementById('profile-other-key-status');
      const res = await verifyRoleKeyLocalOrCloud(code, false, '');
      if (!res || !res.ok) {
        verifiedProfileKey = { key: '', allowedRole: '' };
        document.getElementById('profile-other-role-wrap')?.classList.add('hidden');
        setKeyStatus(statusEl, (res && res.error) || 'Invalid access key.', false);
        return;
      }
      verifiedProfileKey = { key: String(code || '').trim().toUpperCase(), allowedRole: res.allowedRole || 'Any' };
      applyAllowedRoleOptions(document.getElementById('profile-other-role-input'), verifiedProfileKey.allowedRole);
      document.getElementById('profile-other-role-wrap')?.classList.remove('hidden');
      setKeyStatus(statusEl, `Key confirmed (${verifiedProfileKey.allowedRole}). Select position below.`, true);
    });

    // Update Profile Form (includes profile photo upload)
    document.getElementById('profile-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const nameVal = document.getElementById('profile-name-input')?.value.trim();
      const badgeVal = document.getElementById('profile-role-input')?.value || 'Guest';
      const otherVal = badgeVal === 'Other' ? document.getElementById('profile-other-role-input')?.value : '';
      const alreadyAuthOther = state.profile.verified && state.profile.badge === 'Other' && state.profile.otherRole === otherVal && Boolean(otherVal);
      if (badgeVal === 'Other' && !alreadyAuthOther && !verifiedProfileKey.key) {
        app.showToast('Please confirm your admin access key first to switch to Regional Facilitator or Teacher Staff.');
        document.getElementById('profile-other-key')?.focus();
        return;
      }
      const roleKey = (badgeVal === 'Other' && !alreadyAuthOther) ? verifiedProfileKey.key : '';
      const divVal = document.getElementById('profile-division-input')?.value || 'Kidapawan City';
      const schoolVal = document.getElementById('profile-school-input')?.value.trim() || '';
      const avatarFile = document.getElementById('profile-avatar-upload')?.files?.[0];

      if (badgeVal === 'Other' && !alreadyAuthOther && !state.apiUrl) {
        const localCheck = await verifyRoleKeyLocalOrCloud(roleKey, true, otherVal);
        if (!localCheck || !localCheck.ok) {
          app.showToast((localCheck && localCheck.error) || 'Access key invalid or already used.');
          return;
        }
      }

      let avatarBase64 = '';
      let avatarMime = '';
      if (avatarFile) {
        const comp = await app.compressImageFile(avatarFile, 380, 0.78);
        avatarBase64 = comp.dataUrl;
        avatarMime = comp.mimeType;
        state.profile.avatarUrl = avatarBase64;
      }

      if (nameVal) state.profile.name = nameVal;
      state.profile.badge = badgeVal;
      state.profile.otherRole = otherVal;
      state.profile.role = badgeVal === 'Other' && otherVal ? otherVal : badgeVal;
      state.profile.division = divVal;
      state.profile.school = schoolVal;

      if (state.apiUrl && state.profile.email) {
        const res = await app.postToGas({
          action: 'updateUserProfile',
          email: state.profile.email,
          name: state.profile.name,
          badge: state.profile.badge,
          otherRole: state.profile.otherRole,
          roleKey,
          division: state.profile.division,
          school: state.profile.school,
          avatarBase64, avatarMime
        });
        if (!res || !res.ok) {
          app.showToast((res && res.error) || 'Could not update profile.');
          return;
        }
        if (res.user) {
          state.profile = Object.assign({}, state.profile, res.user);
        }
      }
      verifiedProfileKey = { key: '', allowedRole: '' };

      app.safeSave(KEYS.PROFILE, state.profile);
      if (state.profile.verified) app.safeSave(KEYS.USER_SESSION, state.profile);
      app.syncProfileUI();
      app.renderAllViews();
      app.closeModal('modal-profile');
      app.showToast('Profile updated!');
    });

    // ==========================================================================
    // 2. VENUE QR ATTENDANCE SCANNER & COACH COMPANION CHECK-IN
    // ==========================================================================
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

    function openAttendanceModal() {
      const cntEl = document.getElementById('attendance-total-count');
      if (cntEl) cntEl.textContent = String(state.attendanceCount || 0);
      const compBox = document.getElementById('coach-companions-box');
      if (compBox) {
        const isCoach = state.profile.badge === 'Coach' || state.profile.badge === 'Other';
        compBox.querySelector('label').textContent = isCoach
          ? 'Coach Companion Entry: Type participant names with you (without smartphones)'
          : 'Optional: Accompanying participants without smartphones (for Coaches)';
      }
      app.openModal('modal-attendance');
    }

    document.getElementById('btn-sidebar-checkin')?.addEventListener('click', openAttendanceModal);
    document.getElementById('btn-header-checkin')?.addEventListener('click', openAttendanceModal);
    document.getElementById('btn-hero-checkin')?.addEventListener('click', openAttendanceModal);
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
        if (status) status.textContent = 'Point camera at the 2026 RSTF Kidapawan Check-In QR poster…';

        const detector = ('BarcodeDetector' in window) ? new window.BarcodeDetector({ formats: ['qr_code'] }) : null;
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
      const venueCode = document.getElementById('manual-checkin-code').value.trim();
      const compRaw = document.getElementById('coach-companions-input').value;
      const companions = compRaw.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean);
      const expected = String(state.settings.venueCheckinCode || 'RSTF2026-KIDAPAWAN-CHECKIN').trim();

      if (state.apiUrl) {
        const res = await app.postToGas({
          action: 'checkInVenue',
          venueCode,
          userId: state.profile.id,
          name: state.profile.name,
          badge: state.profile.badge || state.profile.role,
          division: state.profile.division,
          school: state.profile.school,
          companions
        });
        if (!res || !res.ok) { app.showToast((res && res.error) || 'Check-in failed'); return; }
        state.attendanceCount = res.totalArrivals;
        if (res.chat) app.applyRemoteOrLocalPayload({ chat: res.chat }, false);
        app.showToast('Venue Check-In recorded! Welcome message posted in Chat.');
      } else {
        if (venueCode.toUpperCase() !== expected.toUpperCase()) {
          app.showToast(`Invalid Venue Code. Try "${expected}"`);
          return;
        }
        const list = app.safeLoad(KEYS.LOCAL_ATTENDANCE, []);
        list.push({ id: 'att-' + Date.now(), name: state.profile.name, division: state.profile.division, isCompanion: false });
        companions.forEach((c) => list.push({ id: 'att-c-' + Date.now(), name: c, division: state.profile.division, isCompanion: true }));
        app.safeSave(KEYS.LOCAL_ATTENDANCE, list);
        state.attendanceCount = list.length;

        const compStr = companions.length ? ` along with ${companions.join(', ')}` : '';
        app.appendChatMessage('general', {
          id: 'bot-att-' + Date.now(),
          author: 'RSTF Arrival Greeter',
          role: 'Venue Check-In',
          badge: 'Venue Bot',
          division: 'Kidapawan City',
          school: 'Host Venue',
          avatarColor: '#10b981',
          isBot: true,
          timestamp: app.formatNowTime(),
          text: `Welcome to Kidapawan City, ${state.profile.name} (${state.profile.badge || 'Guest'} · ${state.profile.division})${compStr}! Check-in #${state.attendanceCount} recorded.`,
          hashtags: ['#Attendance'],
          reactions: { clap: 1 }
        });
        app.showToast('Venue Check-In recorded! Automated greeting sent to #General.');
      }

      document.getElementById('coach-companions-input').value = '';
      document.getElementById('sidebar-arrival-badge').textContent = String(state.attendanceCount);
      stopQrScanner();
      app.closeModal('modal-attendance');
    });

    // ==========================================================================
    // 3. FEATURED EXHIBIT POSTER + OPTIONAL PDF ABSTRACT + GEMINI AI SUMMARY
    // ==========================================================================
    function openExhibitSubmitModal() {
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
      app.openModal('modal-submit-exhibit');
    }

    document.getElementById('btn-hero-submit-exhibit')?.addEventListener('click', openExhibitSubmitModal);
    document.getElementById('btn-open-submit-exhibit')?.addEventListener('click', openExhibitSubmitModal);

    document.getElementById('btn-generate-abstract-ai')?.addEventListener('click', async () => {
      if (!app.canSubmitExhibit()) {
        app.showToast('Only signed-in Coaches and Student Participants can submit an exhibit.');
        app.closeModal('modal-submit-exhibit');
        return;
      }
      const pdfFile = document.getElementById('exhibit-pdf-input').files?.[0];
      const title = document.getElementById('exhibit-title-input').value.trim();
      if (!pdfFile) {
        app.showToast('Attach a PDF abstract document first to generate an AI summary.');
        return;
      }
      if (!state.apiUrl) {
        document.getElementById('exhibit-summary-input').value =
          `AI Preview (${title || pdfFile.name}): An applied student STEM research project from ${state.profile.division} presenting experimental validation, prototype performance, and community resilience impact for 2026 RSTF SOCCSKSARGEN.`;
        app.showToast('Demo AI overview generated (connect GAS + Gemini API key for live PDF reading).');
        return;
      }
      try {
        app.showToast('Reading PDF with Gemini AI…');
        const b64 = await readFileAsBase64(pdfFile);
        const res = await app.postToGas({ action: 'summarizeAbstractAI', abstractBase64: b64 });
        if (!res || !res.ok) { app.showToast((res && res.error) || 'AI summary unavailable'); return; }
        document.getElementById('exhibit-summary-input').value = res.summary;
        app.showToast('AI study overview generated!');
      } catch (err) {
        app.showToast(err.message);
      }
    });

    document.getElementById('submit-exhibit-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!app.canSubmitExhibit()) {
        app.showToast('Only signed-in Coaches and Student Participants can submit an exhibit.');
        app.closeModal('modal-submit-exhibit');
        return;
      }
      const title = document.getElementById('exhibit-title-input').value.trim();
      const category = document.getElementById('exhibit-cat-input').value;
      const booth = document.getElementById('exhibit-booth-input').value.trim();
      const summary = document.getElementById('exhibit-summary-input').value.trim();
      const posterFile = document.getElementById('exhibit-poster-input').files?.[0];
      const pdfFile = document.getElementById('exhibit-pdf-input').files?.[0];

      if (!posterFile) { app.showToast('Please attach a poster photo.'); return; }
      const compressed = await app.compressImageFile(posterFile, 1200, 0.82);
      const pdfB64 = pdfFile ? await readFileAsBase64(pdfFile) : '';

      const catVenueMap = {
        'Life Science': 'life-sci-hall',
        'Physical Science': 'phys-sci-hall',
        'Robotics & Intelligent Machines': 'robotics-arena',
        'Math & Computational Science': 'stem-pavilion',
        'STEM Innovation Expo': 'stem-pavilion'
      };
      const venueId = catVenueMap[category] || 'stem-pavilion';

      if (state.apiUrl) {
        app.showToast('Uploading poster & abstract backup…');
        const res = await app.postToGas({
          action: 'submitExhibit',
          submittedByEmail: state.profile.email,
          submittedBy: state.profile.name,
          team: state.profile.school || state.profile.name,
          division: state.profile.division,
          title, category, booth, venueId, summary,
          posterBase64: compressed.dataUrl,
          posterMime: compressed.mimeType,
          abstractBase64: pdfB64,
          abstractFileName: pdfFile ? pdfFile.name : ''
        });
        if (!res || !res.ok) { app.showToast((res && res.error) || 'Submission failed'); return; }
        if (res.exhibits) state.exhibits = res.exhibits;
      } else {
        state.exhibits.unshift({
          id: 'ex-' + Date.now(),
          title, category, division: state.profile.division, booth, venueId,
          team: state.profile.school || state.profile.name,
          summary,
          motif: 'robotics',
          gradient: 'linear-gradient(145deg, #43187a 0%, #5b63f6 52%, #0ea5e9 100%)',
          imageUrl: compressed.dataUrl,
          abstractUrl: pdfB64 ? '#' : ''
        });
      }

      app.renderAllViews();
      app.closeModal('modal-submit-exhibit');
      e.target.reset();
      app.showToast('Featured Exhibit published!');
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

      if (iframe && state.gpsPos && !iframe.dataset.centeredSpot) {
        iframe.src = `https://www.google.com/maps?q=${state.gpsPos.lat},${state.gpsPos.lng}&z=16&output=embed`;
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
      iframe.src = `https://www.google.com/maps?q=${s.lat},${s.lng}&ll=${s.lat},${s.lng}&z=17&output=embed`;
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
    function parseTimeToMinutes(timeStr) {
      const m = String(timeStr || '').match(/(\d+):(\d+)\s*(AM|PM)/i);
      if (!m) return 0;
      let h = Number(m[1]);
      const min = Number(m[2]);
      const ampm = m[3].toUpperCase();
      if (ampm === 'PM' && h !== 12) h += 12;
      if (ampm === 'AM' && h === 12) h = 0;
      return h * 60 + min;
    }

    function updateAutoScheduleTracker() {
      const titleEl = document.getElementById('auto-sched-title');
      const subEl = document.getElementById('auto-sched-sub');
      const badgeEl = document.getElementById('auto-sched-badge');
      if (!titleEl) return;

      if (!state.schedule.length) {
        titleEl.textContent = 'Official Program Schedule Coming Soon';
        if (subEl) subEl.textContent = 'Live automatic session tracking will activate once the 2026 RSTF Secretariat posts the schedule.';
        if (badgeEl) badgeEl.textContent = 'AWAITING POST';
        return;
      }

      const now = new Date();
      const monthDay = `${now.getMonth() + 1}-${now.getDate()}`;
      const activeDay = (monthDay === '12-13') ? 'day2' : 'day1';
      const nowMins = now.getHours() * 60 + now.getMinutes();

      const daySessions = state.schedule.filter((s) => s.day === activeDay);
      let current = null;
      let next = null;

      daySessions.forEach((s) => {
        const start = parseTimeToMinutes(s.time);
        const end = parseTimeToMinutes(s.endTime);
        if (nowMins >= start && nowMins <= end) current = s;
        else if (!next && start > nowMins) next = s;
      });

      if (current) {
        titleEl.textContent = `Ongoing Now: ${current.title}`;
        subEl.textContent = `${current.dateLabel} · ${current.time}–${current.endTime} at ${current.venueName}`;
        badgeEl.textContent = 'HAPPENING NOW';
      } else if (next) {
        const diff = parseTimeToMinutes(next.time) - nowMins;
        titleEl.textContent = `Up Next: ${next.title}`;
        subEl.textContent = `${next.dateLabel} · Starts at ${next.time} (${diff} mins) · ${next.venueName}`;
        badgeEl.textContent = diff <= 30 ? 'STARTING SOON' : 'UPCOMING';
        if (diff <= 30 && !state.autoAdvisories.some((a) => a.id === next.id)) {
          state.autoAdvisories.unshift({
            id: next.id,
            time: next.time,
            text: `Auto-Reminder: "${next.title}" starts in ${diff} mins at ${next.venueName}.`
          });
          state.notifRead = false;
          app.renderNotifications();
        }
      } else {
        const fallback = daySessions[0] || state.schedule[0];
        titleEl.textContent = `Next Featured: ${fallback.title}`;
        subEl.textContent = `${fallback.dateLabel} · ${fallback.time} at ${fallback.venueName}`;
        badgeEl.textContent = 'SCHEDULED';
      }
    }

    // ==========================================================================
    // 6. OFFICIAL MERCH STORE, CART & GCASH / COD CHECKOUT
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

    function renderMerchView() {
      updateCartBadges();
      const grid = document.getElementById('merch-grid');
      if (!grid) return;

      const items = state.merchItems.filter((m) => String(m.available).toLowerCase() !== 'false');
      if (!items.length) {
        grid.innerHTML = `<div class="glass-card" style="grid-column:1/-1"><h3>Merch Store Opening Soon</h3><p style="color:var(--text-muted);margin-top:6px">Official 2026 RSTF apparel and souvenirs will appear here once posted by the Secretariat.</p></div>`;
        return;
      }

      grid.innerHTML = items.map((m) => {
        const sizes = String(m.sizes || 'Standard').split(',').map((s) => s.trim()).filter(Boolean);
        const imgSrc = app.resolveSafeAssetUrl ? app.resolveSafeAssetUrl(m.imageUrl, app.getFallbackLogo()) : (m.imageUrl || './LOGO%20(WITH%20SEALS).png');
        return `
          <article class="glass-card merch-card">
            <img src="${esc(imgSrc)}" alt="${esc(m.name)}" loading="lazy" />
            <div class="merch-card-body">
              <span class="eyebrow-tag" style="margin:0">${esc(m.category || 'Merch')} · Stock: ${Number(m.stock) || 0}</span>
              <h3 style="font-size:1rem">${esc(m.name)}</h3>
              <p style="font-size:0.78rem;color:var(--text-secondary)">${esc(m.description)}</p>
              <div class="merch-price">₱${Number(m.price) || 0}</div>
              <div class="merch-controls">
                <select id="merch-size-${esc(m.id)}">
                  ${sizes.map((sz) => `<option value="${esc(sz)}">${esc(sz)}</option>`).join('')}
                </select>
                <button type="button" class="btn-primary" style="flex:1;padding:8px 12px;font-size:0.78rem" data-add-cart="${esc(m.id)}">Add to Cart</button>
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
        listEl.innerHTML = `<p style="color:var(--text-muted);font-size:0.84rem">Your cart is empty. Add official 2026 RSTF merch first.</p>`;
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

    document.getElementById('merch-grid')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-add-cart]');
      if (!btn) return;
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

    document.getElementById('btn-open-cart')?.addEventListener('click', renderCartModal);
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

      let savedOrder = {
        orderCode: 'RSTF-' + String(Date.now()).slice(-6),
        totalAmount, paymentMethod, quarterLocation, status: 'Pending'
      };

      if (state.apiUrl) {
        const res = await app.postToGas(orderPayload);
        if (!res || !res.ok) { app.showToast((res && res.error) || 'Order failed'); return; }
        savedOrder = res.order;
      }

      const myOrders = app.safeLoad(KEYS.ORDERS, []);
      myOrders.unshift(savedOrder);
      app.safeSave(KEYS.ORDERS, myOrders.slice(0, 10));

      cart = [];
      app.safeSave(KEYS.CART, cart);
      app.closeModal('modal-cart');
      renderMerchView();
      app.showToast(`Order ${savedOrder.orderCode} placed! Delivery to ${quarterLocation}.`);
    });

    // ==========================================================================
    // BOOTSTRAP FEATURE HOOKS
    // ==========================================================================
    window.RSTFFeatures = {
      openAuthModal,
      renderGoogleMapsSpots,
      focusSpotById,
      renderMerchView,
      onPayloadApplied: () => {
        updateAutoScheduleTracker();
        renderMerchView();
      }
    };

    updateAutoScheduleTracker();
    setInterval(updateAutoScheduleTracker, 30000);
    renderMerchView();
  }

  if (window.RSTFApp && window.RSTFApp.onReady) {
    window.RSTFApp.onReady(initFeatures);
  } else {
    document.addEventListener('DOMContentLoaded', initFeatures);
  }
})();
