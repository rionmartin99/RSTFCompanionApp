/*
 * ============================================================================
 * CHANGE LOG (Max 5 entries — newest on top, oldest removed when > 5)
 * v2.17.0 | December 9, 2026, 03:45 PM | [New Feature] Added Tutorial-First startup sequencing, tutorial storage keys (TUTORIAL_DISABLED, TUTORIAL_EVER_SHOWN), and exported navigation/drawer/comic helpers for the new Comic Tutorial & Interactive Walk-Along.
 * v2.16.3 | December 9, 2026, 02:11 PM | [Security / UX] Required signed-in registered account before rating exhibits with hearts, per-account rating storage, live UI sync on login/logout, and server auth check.
 * v2.16.2 | December 9, 2026, 02:00 PM | [UI] Replaced 1–5 star Exhibit rating widget with 1–5 heart icons, labels, and toast notifications.
 * v2.16.0 | December 8, 2026, 07:19 PM | [New Feature] Added public averaged 1–5 star rating widget on Exhibit cards and detail modal so all visitors (including non-registered guests) can rate exhibits and view live average scores.
 * v2.15.4 | December 8, 2026, 01:08 PM | [Fix] Hardened syncProfileUI() so the hidden Raffle sidebar item only appears when server-verified completeAttendance (both day1 and day2) and raffleUnlocked are all true.
 * ============================================================================
 */
(function () {
  'use strict';

  const DATA = window.RSTF_DATA;
  if (!DATA) return;

  const FALLBACK_LOGO = (DATA.DEFAULT_SETTINGS && DATA.DEFAULT_SETTINGS.logoUrl) || './LOGO%20(WITH%20SEALS).webp';
  const FALLBACK_BANNER = (DATA.DEFAULT_SETTINGS && DATA.DEFAULT_SETTINGS.bannerUrl) || './Tarpaulin.webp';
  const MYNA_AVATAR = './mascot/Myna_Chat.webp';

  const STORAGE_KEYS = {
    PROFILE: 'rstf2026_profile',
    SAVED: 'rstf2026_saved_events',
    MESSAGES: 'rstf2026_chat_messages',
    REACTIONS: 'rstf2026_user_reactions',
    EXHIBIT_RATINGS: 'rstf2026_exhibit_ratings',
    CHANNEL: 'rstf2026_active_channel',
    NOTIF_READ: 'rstf2026_notif_read',
    NOTIF_READ_DIGEST: 'rstf2026_notif_read_digest',
    NOTIF_READ_IDS: 'rstf2026_notif_read_ids',
    LAST_BANNER: 'rstf2026_last_banner',
    AI_USER_QUOTA: 'rstf2026_ai_user_quota',
    GAS_URL: 'rstf2026_gas_url',
    ADMIN_OVERRIDES: 'rstf2026_admin_overrides',
    USER_SESSION: 'rstf2026_user_session',
    CART: 'rstf2026_merch_cart',
    ORDERS: 'rstf2026_merch_orders',
    LOCAL_USERS: 'rstf2026_local_users',
    LOCAL_ROLE_KEYS: 'rstf2026_local_role_keys',
    LOCAL_ATTENDANCE: 'rstf2026_local_attendance',
    RAFFLE_STATUS: 'rstf2026_raffle_status',
    AI_COOLDOWN: 'rstf2026_ai_cooldown_until',
    COMIC_SEEN_DATE: 'rstf2026_comic_seen_date',
    TUTORIAL_DISABLED: 'rstf2026_tutorial_disabled',
    TUTORIAL_EVER_SHOWN: 'rstf2026_tutorial_ever_shown'
  };

  const CHAT_CAP = 20;
  const AI_USER_COOLDOWN_MS = 60 * 1000;
  const AI_USER_DAILY_LIMIT = 20;
  const mynaQueryQueue = [];
  let mynaQueueRunning = false;
  let mynaQueueTimer = null;

  window.RSTF_CHAT_TRANSPORT = window.RSTF_CHAT_TRANSPORT || null;

  const state = {
    view: 'home',
    homeDay: 'day1',
    schedDay: 'all',
    schedCat: 'all',
    infoTab: 'exhibits',
    exhibitCat: 'All',
    mapMode: 'venue',
    mapCat: 'all',
    fromId: (DATA.MAP_DATA.venue.nodes[0] && DATA.MAP_DATA.venue.nodes[0].id) || DATA.MAP_DATA.venue.defaultFrom,
    toId: (DATA.MAP_DATA.venue.nodes[1] && DATA.MAP_DATA.venue.nodes[1].id) || (DATA.MAP_DATA.venue.nodes[0] && DATA.MAP_DATA.venue.nodes[0].id) || DATA.MAP_DATA.venue.defaultFrom,
    selectedNodeId: (DATA.MAP_DATA.venue.nodes[1] && DATA.MAP_DATA.venue.nodes[1].id) || (DATA.MAP_DATA.venue.nodes[0] && DATA.MAP_DATA.venue.nodes[0].id) || DATA.MAP_DATA.venue.defaultFrom,
    userChangedRoute: false,
    mapZoom: 1,
    mapPanX: 0,
    mapPanY: 0,
    activeChannel: 'general',
    unreadByChannel: { general: 0, help: 0, exhibits: 0, announcements: 0 },
    replyTo: null,
    pendingChatPhoto: null,
    announcementDismissed: false,
    lastAnnouncementText: '',
    customMaps: null,
    cloudConnected: false,
    apiUrl: '',
    attendanceCount: 0,
    raffleStatus: null,
    autoAdvisories: [],
    gpsPos: null,
    activeSpotCat: 'all',
    settings: clone(DATA.DEFAULT_SETTINGS),
    eventMeta: clone(DATA.EVENT_META),
    schedule: clone(DATA.SCHEDULE),
    exhibits: clone(DATA.EXHIBITS),
    myExhibits: [],
    unitLogos: clone(DATA.UNIT_LOGOS || DATA.DIVISIONS),
    divisions: clone(DATA.UNIT_LOGOS || DATA.DIVISIONS),
    faqs: clone(DATA.FAQS || []),
    emergencyContacts: clone(DATA.EMERGENCY_CONTACTS),
    gallery: clone(DATA.GALLERY || []),
    merchItems: clone(DATA.MERCH_ITEMS || []),
    gcashInfo: {
      gcashName: DATA.DEFAULT_SETTINGS.gcashName,
      gcashNumber: DATA.DEFAULT_SETTINGS.gcashNumber,
      gcashQrUrl: DATA.DEFAULT_SETTINGS.gcashQrUrl || ''
    },
    profile: {
      id: '',
      email: '',
      verified: false,
      name: 'Guest Attendee',
      role: 'Guest',
      badge: 'Guest',
      otherRole: '',
      division: 'Kidapawan City',
      school: '',
      avatarUrl: '',
      color: '#f59e0b'
    },
    savedEvents: [],
    navHistory: [],
    messages: clone(DATA.SEED_MESSAGES),
    userReactions: {},
    userExhibitRatings: {},
    notifRead: false,
    notifReadDigest: '',
    readNotifIds: []
  };

  let broadcastChannel = null;
  let adminBroadcastChannel = null;
  let searchTimer = null;
  let pollTimer = null;
  let aiRestoreTimer = null;
  let lastDataFingerprint = '';
  let lastSectionFingerprints = {};
  let lastSyncTime = '';
  let lastAutoCheckTs = '';
  let appInitialized = false;
  const readyCallbacks = [];

  // ============================================================================
  // INDEXEDDB NAVIGATION & OFFLINE CACHE STORAGE
  // ============================================================================
  const IDB_NAME = 'rstf2026_companion_db';
  const IDB_VERSION = 1;

  function idbOpen() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('nav_state')) db.createObjectStore('nav_state');
        if (!db.objectStoreNames.contains('offline_cache')) db.createObjectStore('offline_cache');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IDB open error'));
    });
  }

  async function idbGet(storeName, key) {
    try {
      const db = await idbOpen();
      return await new Promise((resolve) => {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).get(key);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(undefined);
      });
    } catch (_) {
      return undefined;
    }
  }

  async function idbPut(storeName, key, val) {
    try {
      const db = await idbOpen();
      return await new Promise((resolve) => {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).put(val, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      });
    } catch (_) {
      return false;
    }
  }

  function buildOfflineSnapshotPayload() {
    return {
      settings: state.settings,
      schedule: state.schedule,
      exhibits: state.exhibits,
      unitLogos: state.unitLogos,
      faqs: state.faqs,
      emergency: state.emergencyContacts,
      gallery: state.gallery,
      merchItems: state.merchItems,
      gcashInfo: state.gcashInfo,
      customMaps: state.customMaps,
      attendanceCount: state.attendanceCount,
      chat: state.messages,
      savedAt: formatNowTime()
    };
  }

  async function saveNavHistoryToIdb() {
    await idbPut('nav_state', 'history', state.navHistory.slice(-30));
  }

  async function saveSnapshotToIdb(manualLabel) {
    const snap = buildOfflineSnapshotPayload();
    if (manualLabel) snap.manualSavedAt = manualLabel;
    await idbPut('offline_cache', 'latest_snapshot', snap);
    return snap;
  }

  async function hydrateFromIndexedDb() {
    const savedHist = await idbGet('nav_state', 'history');
    if (Array.isArray(savedHist)) {
      state.navHistory = savedHist.slice(-30);
    }
    const cachedSnap = await idbGet('offline_cache', 'latest_snapshot');
    if (cachedSnap && typeof cachedSnap === 'object') {
      if (!state.cloudConnected) {
        applyRemoteOrLocalPayload(cachedSnap, true);
      }
      const statusEl = document.getElementById('offline-cache-status');
      const stamp = cachedSnap.manualSavedAt || cachedSnap.savedAt;
      if (statusEl && stamp) {
        statusEl.textContent = `Cached offline · ${stamp}`;
      }
    }
  }

  // ============================================================================
  // UTILITIES & SAFE STORAGE
  // ============================================================================
  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getInitials(name) {
    const parts = String(name || 'G').trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function formatNowTime(dateObj) {
    const d = dateObj instanceof Date && !isNaN(dateObj.getTime()) ? dateObj : new Date();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const yyyy = d.getFullYear();
    let h = d.getHours();
    const m = String(d.getMinutes()).padStart(2, '0');
    const ampm = h >= 12 ? 'pm' : 'am';
    h = h % 12 || 12;
    return `${mm}/${dd}/${yyyy} ${String(h).padStart(2, '0')}:${m} ${ampm}`;
  }

  function formatScheduleDate(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
      const d = new Date(s);
      if (!isNaN(d.getTime())) {
        const ph = new Date(d.getTime() + 8 * 3600000);
        return `${MONTHS[ph.getUTCMonth()]} ${ph.getUTCDate()}, ${ph.getUTCFullYear()}`;
      }
    }
    const bare = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (bare) {
      const mo = parseInt(bare[2], 10) - 1;
      const day = parseInt(bare[3], 10);
      if (mo >= 0 && mo < 12) return `${MONTHS[mo]} ${day}, ${bare[1]}`;
    }
    return s;
  }

  function formatScheduleTime(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    const fmtClock = (h24, min) => {
      const ampm = h24 >= 12 ? 'PM' : 'AM';
      const h12 = h24 % 12 || 12;
      return `${String(h12).padStart(2, '0')}:${String(min).padStart(2, '0')} ${ampm}`;
    };
    const already = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(s);
    if (already) {
      return `${String(parseInt(already[1], 10)).padStart(2, '0')}:${already[2]} ${already[3].toUpperCase()}`;
    }
    if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
      const d = new Date(s);
      if (!isNaN(d.getTime())) {
        const ph = new Date(d.getTime() + 8 * 3600000);
        return fmtClock(ph.getUTCHours(), ph.getUTCMinutes());
      }
    }
    const mil = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(s);
    if (mil) {
      return fmtClock(parseInt(mil[1], 10), parseInt(mil[2], 10));
    }
    return s;
  }

  const SUPPORTED_ACCENT_COLORS = ['blue', 'indigo', 'purple', 'teal', 'emerald', 'amber', 'orange', 'red'];

  function normalizeAccentColor(raw) {
    const key = String(raw || '').trim().toLowerCase();
    if (SUPPORTED_ACCENT_COLORS.includes(key)) return key;
    const aliases = {
      sky: 'blue', 'sky blue': 'blue', cyan: 'blue',
      violet: 'purple', magenta: 'purple', pink: 'purple',
      green: 'emerald', lime: 'emerald',
      yellow: 'amber', gold: 'amber',
      crimson: 'red', rose: 'red', live: 'red', danger: 'red'
    };
    return aliases[key] || 'blue';
  }

  function normalizeScheduleItem(item) {
    if (!item || typeof item !== 'object') return item;
    return Object.assign({}, item, {
      dateLabel: formatScheduleDate(item.dateLabel),
      time: formatScheduleTime(item.time),
      endTime: formatScheduleTime(item.endTime),
      color: normalizeAccentColor(item.color)
    });
  }

  function formatChatTimestamp(raw) {
    const s = String(raw || '').trim();
    if (!s) return formatNowTime(new Date());
    if (/^\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}\s+(am|pm)$/i.test(s)) {
      return s.toLowerCase();
    }
    if (/^(1899|1900)-/i.test(s)) {
      const parsedLegacy = new Date(s);
      if (!isNaN(parsedLegacy.getTime())) {
        const today = new Date();
        today.setHours(parsedLegacy.getHours(), parsedLegacy.getMinutes(), 0, 0);
        return formatNowTime(today);
      }
    }
    if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
      const parsedIso = new Date(s);
      if (!isNaN(parsedIso.getTime())) return formatNowTime(parsedIso);
    }
    if (/^\d{1,2}:\d{2}\s*(AM|PM)?$/i.test(s)) {
      const now = new Date();
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      const dd = String(now.getDate()).padStart(2, '0');
      return `${mm}/${dd}/${now.getFullYear()} ${s.toLowerCase()}`;
    }
    return s;
  }

  function safeLoad(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function safeSave(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (_) {}
  }

  function showToast(message) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.25s ease';
      setTimeout(() => toast.remove(), 260);
    }, 2800);
  }

  function compressImageFile(file, maxWidth, quality) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read image'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Invalid image file'));
        img.onload = () => {
          const scale = Math.min(1, (maxWidth || 1000) / img.width);
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          const mime = file.type === 'image/png' ? 'image/png' : (file.type === 'image/webp' ? 'image/webp' : 'image/jpeg');
          const dataUrl = canvas.toDataURL(mime, quality || 0.78);
          resolve({ dataUrl, mimeType: mime, fileName: file.name });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function resolveApiUrl() {
    try {
      const params = new URLSearchParams(window.location.search);
      const qApi = params.get('api');
      if (qApi) {
        safeSave(STORAGE_KEYS.GAS_URL, qApi);
        return qApi;
      }
    } catch (_) {}
    const storedUrl = safeLoad(STORAGE_KEYS.GAS_URL, '');
    if (storedUrl) return storedUrl;
    return (window.RSTF_CONFIG && window.RSTF_CONFIG.apiUrl) || '';
  }

  function normalizeRoleLabel(role) {
    const r = String(role || '').trim();
    return r === 'Regional Facilitator' ? 'Regional Technical Working Group' : r;
  }

  function hydrateState() {
    state.apiUrl = resolveApiUrl();

    const sessionUser = safeLoad(STORAGE_KEYS.USER_SESSION, null);
    if (sessionUser && sessionUser.email) {
      const normOther = normalizeRoleLabel(sessionUser.otherRole);
      state.profile = Object.assign({}, state.profile, sessionUser, {
        otherRole: normOther,
        role: sessionUser.badge === 'Other' && normOther ? normOther : (sessionUser.badge || 'Guest')
      });
    } else {
      const savedProfile = safeLoad(STORAGE_KEYS.PROFILE, null);
      if (savedProfile && savedProfile.name) state.profile = Object.assign({}, state.profile, savedProfile);
    }

    const savedEvents = safeLoad(STORAGE_KEYS.SAVED, null);
    if (Array.isArray(savedEvents)) state.savedEvents = savedEvents;

    const savedMsgs = safeLoad(STORAGE_KEYS.MESSAGES, null);
    if (savedMsgs && typeof savedMsgs === 'object') state.messages = savedMsgs;

    const savedReactions = safeLoad(STORAGE_KEYS.REACTIONS, null);
    if (savedReactions && typeof savedReactions === 'object') state.userReactions = savedReactions;

    const savedExRatings = safeLoad(STORAGE_KEYS.EXHIBIT_RATINGS, null);
    if (savedExRatings && typeof savedExRatings === 'object') state.userExhibitRatings = savedExRatings;

    const savedChannel = safeLoad(STORAGE_KEYS.CHANNEL, null);
    if (savedChannel && DATA.CHANNELS.some((c) => c.id === savedChannel)) {
      state.activeChannel = savedChannel;
    }

    state.notifRead = Boolean(safeLoad(STORAGE_KEYS.NOTIF_READ, false));
    state.notifReadDigest = String(safeLoad(STORAGE_KEYS.NOTIF_READ_DIGEST, '') || '');
    const savedReadIds = safeLoad(STORAGE_KEYS.NOTIF_READ_IDS, []);
    state.readNotifIds = Array.isArray(savedReadIds) ? savedReadIds.map(String) : [];
    state.lastAnnouncementText = String(safeLoad(STORAGE_KEYS.LAST_BANNER, state.settings.announcementsBanner || '') || '');

    const localAtt = safeLoad(STORAGE_KEYS.LOCAL_ATTENDANCE, []);
    if (Array.isArray(localAtt)) state.attendanceCount = localAtt.length;

    const overrides = safeLoad(STORAGE_KEYS.ADMIN_OVERRIDES, null);
    if (overrides) applyRemoteOrLocalPayload(overrides, true);

    // One-time schema migration: strip legacy pre-2.4.0 mock seed IDs from cached storage
    try {
      if (localStorage.getItem('rstf2026_data_schema') !== '2.4.0') {
        const legacyMsgIds = new Set(['msg-g1', 'msg-g2', 'msg-g3', 'msg-h1', 'msg-h2', 'msg-e1', 'msg-e2', 'msg-e3', 'msg-a1', 'msg-a2']);
        ['general', 'help', 'exhibits', 'announcements'].forEach((ch) => {
          if (Array.isArray(state.messages[ch])) {
            state.messages[ch] = state.messages[ch].filter((m) => !legacyMsgIds.has(m.id));
          }
        });
        safeSave(STORAGE_KEYS.MESSAGES, state.messages);

        const validSchedIds = new Set((state.schedule || []).map((s) => s.id));
        state.savedEvents = (state.savedEvents || []).filter((id) => validSchedIds.has(id) || (id !== 'sched-02' && id !== 'sched-05'));
        safeSave(STORAGE_KEYS.SAVED, state.savedEvents);

        localStorage.setItem('rstf2026_data_schema', '2.4.0');
      }
    } catch (_) {}
  }

  // ============================================================================
  // GOOGLE APPS SCRIPT BACKEND SYNC & MASTER SWITCH ENFORCEMENT
  // ============================================================================
  function isAiRateLimitText(msg) {
    return /429|resource_exhausted|quota|rate\s*limit|too\s*many\s*requests|breather|limit/i.test(String(msg || ''));
  }

  function friendlyAiError(rawErr, isLimit) {
    if (isLimit || isAiRateLimitText(rawErr)) {
      return 'RSTF AI Buddy is taking a short breather right now because lots of guests are chatting! It will reappear automatically once it\u2019s ready.';
    }
    return 'RSTF AI Buddy is a little busy right now and couldn\u2019t answer that. Please try again in a moment, or ask fellow delegates in Public Chat!';
  }

  function getAiCooldownUntil() {
    return Math.max(Number(safeLoad(STORAGE_KEYS.AI_COOLDOWN, 0)) || 0, Number(state.settings.aiCooldownUntil) || 0);
  }

  function isAiRateLimited() {
    return getAiCooldownUntil() > Date.now();
  }

  function scheduleAiAutoRestore(untilMs) {
    if (aiRestoreTimer) {
      clearTimeout(aiRestoreTimer);
      aiRestoreTimer = null;
    }
    if (untilMs > Date.now()) {
      const waitMs = Math.min(untilMs - Date.now() + 1000, 2147483647);
      aiRestoreTimer = setTimeout(() => {
        if ((Number(state.settings.aiCooldownUntil) || 0) <= Date.now()) {
          state.settings.aiCooldownUntil = 0;
        }
        safeSave(STORAGE_KEYS.AI_COOLDOWN, 0);
        syncAiAvailabilityUI();
      }, waitMs);
    }
  }

  function setAiRateLimitCooldown(untilMs) {
    const target = (Number(untilMs) > Date.now()) ? Number(untilMs) : (Date.now() + 15 * 60 * 1000);
    state.settings.aiCooldownUntil = target;
    safeSave(STORAGE_KEYS.AI_COOLDOWN, target);
    syncAiAvailabilityUI();
    scheduleAiAutoRestore(target);
  }

  function isMynaBotAllowed() {
    const masterOn = state.settings.chatBotEnabled !== false && String(state.settings.chatBotEnabled).toLowerCase() !== 'false';
    const providerOn = state.settings.chatAiActive !== false && String(state.settings.chatAiActive).toLowerCase() !== 'false';
    return masterOn && providerOn;
  }

  function syncAiAvailabilityUI() {
    const adminAllowed = isMynaBotAllowed();
    const abstractAllowed = state.settings.abstractAiActive !== false && String(state.settings.abstractAiActive).toLowerCase() !== 'false';
    const until = getAiCooldownUntil();
    const limited = until > Date.now();
    if (!limited && safeLoad(STORAGE_KEYS.AI_COOLDOWN, 0)) {
      safeSave(STORAGE_KEYS.AI_COOLDOWN, 0);
    }
    if (limited) {
      scheduleAiAutoRestore(until);
    }
    const hideAi = !adminAllowed || limited;
    if (hideAi) {
      document.getElementById('chat-mention-popover')?.classList.add('hidden');
    }
    const abstractBtn = document.getElementById('btn-generate-abstract-ai');
    if (abstractBtn) {
      abstractBtn.classList.toggle('hidden', !abstractAllowed || limited);
    }
  }

  function applyMasterSwitchAndBranding() {
    const s = state.settings;
    const inactiveOverlay = document.getElementById('app-inactive-screen');
    const inactiveTitle = document.getElementById('inactive-title');
    const inactiveMsg = document.getElementById('inactive-message');

    const isActive = s.appActive !== false && String(s.appActive).toLowerCase() !== 'false';
    if (inactiveOverlay) inactiveOverlay.classList.toggle('hidden', isActive);
    if (inactiveTitle && s.maintenanceTitle) inactiveTitle.textContent = s.maintenanceTitle;
    if (inactiveMsg && s.maintenanceMessage) inactiveMsg.textContent = s.maintenanceMessage;

    // Real-time Announcement Bar re-trigger ONLY when text genuinely changes from last seen
    const bannerMsg = String(s.announcementsBanner || '').trim();
    if (bannerMsg && bannerMsg !== state.lastAnnouncementText) {
      state.announcementDismissed = false;
      state.lastAnnouncementText = bannerMsg;
      safeSave(STORAGE_KEYS.LAST_BANNER, bannerMsg);
      showToast('New Official Advisory posted!');
    } else if (!bannerMsg && state.lastAnnouncementText) {
      state.lastAnnouncementText = '';
      safeSave(STORAGE_KEYS.LAST_BANNER, '');
    }

    const bar = document.getElementById('announcement-bar');
    const barText = document.getElementById('announcement-bar-text');
    if (bar && barText) {
      barText.textContent = bannerMsg;
      bar.classList.toggle('hidden', !bannerMsg || state.announcementDismissed || !isActive);
    }

    const logoUrl = resolveSafeAssetUrl(s.logoUrl, FALLBACK_LOGO);
    const bannerUrl = resolveSafeAssetUrl(s.bannerUrl, FALLBACK_BANNER);

    function applyImgWithFallback(img, primary, fallback) {
      if (!img) return;
      img.onerror = function () {
        if (img.dataset.fbApplied) return;
        img.dataset.fbApplied = '1';
        img.setAttribute('src', fallback);
      };
      if (img.getAttribute('src') !== primary) {
        delete img.dataset.fbApplied;
        img.setAttribute('src', primary);
      }
    }

    document.querySelectorAll('.brand-seal-img, .info-hero-logo, .inactive-logo').forEach((img) => {
      applyImgWithFallback(img, logoUrl, FALLBACK_LOGO);
    });
    const sealThumb = document.querySelector('.highlight-thumb.seal-thumb img');
    applyImgWithFallback(sealThumb, logoUrl, FALLBACK_LOGO);
    document.querySelectorAll('.hero-img').forEach((img) => {
      applyImgWithFallback(img, bannerUrl, FALLBACK_BANNER);
    });

    const arrBadge = document.getElementById('sidebar-arrival-badge');
    if (arrBadge) arrBadge.textContent = String(state.attendanceCount || 0);

    renderChatChannels();
    renderNotifications();
    syncAiAvailabilityUI();
  }

  function resolveSafeAssetUrl(url, fallback) {
    const raw = String(url || '').trim();
    if (!raw) return fallback || '';
    const localLogoRel = './LOGO' + '%20(WITH%20SEALS).png';
    const localTarpRel = './Tarpaulin' + '.png';
    if (raw === localLogoRel || raw === './LOGO (WITH SEALS).png' || raw === 'LOGO (WITH SEALS).png') return FALLBACK_LOGO;
    if (raw === localTarpRel || raw === 'Tarpaulin.png') return FALLBACK_BANNER;
    if (/^(https?:\/\/|data:image\/|\.?\/)/i.test(raw)) return raw;
    if (/^[a-zA-Z0-9_-]{20,}$/.test(raw)) {
      return `https://drive.google.com/thumbnail?id=${encodeURIComponent(raw)}&sz=w1600`;
    }
    return fallback || '';
  }

  function hashJsonSlice(val) {
    let str = '';
    try { str = JSON.stringify(val === undefined ? null : val); } catch (_) { str = String(val || ''); }
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36) + ':' + str.length;
  }

  function computeSectionFingerprints(p) {
    if (!p || typeof p !== 'object') return {};
    return {
      settings: hashJsonSlice(p.settings || {}),
      customMaps: hashJsonSlice(p.customMaps || (p.settings && p.settings.customMapsJson) || null),
      schedule: hashJsonSlice(p.schedule || []),
      exhibits: hashJsonSlice(p.exhibits || []),
      unitLogos: hashJsonSlice(p.unitLogos || p.divisions || []),
      gallery: hashJsonSlice(p.gallery || []),
      venues: hashJsonSlice(p.venues || []),
      faqs: hashJsonSlice(p.faqs || []),
      emergency: hashJsonSlice(p.emergency || []),
      merchItems: hashJsonSlice(p.merchItems || []),
      chat: hashJsonSlice(p.chat || {}),
      attendanceCount: String(p.attendanceCount || 0)
    };
  }

  function renderChangedViews(changed) {
    if (!changed) {
      renderAllViews();
      return;
    }
    if (changed.settings) {
      applyMasterSwitchAndBranding();
      syncProfileUI();
      if (!isAttendanceEnabled()) {
        const attModal = document.getElementById('modal-attendance');
        if (attModal && !attModal.classList.contains('hidden')) closeModal('modal-attendance');
      }
      if (!isRaffleEnabled()) {
        const rafModal = document.getElementById('modal-raffle');
        if (rafModal && !rafModal.classList.contains('hidden')) closeModal('modal-raffle');
      }
      const profModal = document.getElementById('modal-profile');
      if (profModal && !profModal.classList.contains('hidden')) {
        openProfileModal();
      }
    }
    if (changed.exhibits) renderFeaturedCarousel();
    if (changed.schedule) {
      renderHomeSchedule();
      renderEventsView();
    }
    if (changed.unitLogos) renderHomeDivisions();
    if (changed.venues || changed.customMaps) {
      renderHomeMiniMap();
      renderMapWorkspace();
    }
    if (changed.exhibits || changed.gallery || changed.unitLogos || changed.faqs || changed.emergency) {
      renderInfoView();
    }
    if (changed.chat) {
      renderChatChannels();
      renderChatMessages();
      syncLatestBubble();
      renderNotifications();
    }
    if (changed.merchItems && window.RSTFFeatures?.renderMerchView) {
      window.RSTFFeatures.renderMerchView();
    }
  }

  function applyRemoteOrLocalPayload(payload, fromLocalOverride) {
    if (!payload || typeof payload !== 'object') return;

    const nextSections = computeSectionFingerprints(payload);
    const isInitialApply = Object.keys(lastSectionFingerprints).length === 0;
    const changed = {};
    Object.keys(nextSections).forEach((k) => {
      changed[k] = isInitialApply || lastSectionFingerprints[k] !== nextSections[k];
    });
    const anyChanged = Object.keys(changed).some((k) => changed[k]);
    lastSectionFingerprints = nextSections;

    if (!anyChanged) {
      return;
    }

    if (payload.settings) {
      const incoming = Object.assign({}, payload.settings);
      // Never let empty strings overwrite valid existing Drive/Base64 brand URLs
      ['logoUrl', 'bannerUrl', 'gcashQrUrl', 'focalSignatureUrl'].forEach((k) => {
        if (!String(incoming[k] || '').trim() && state.settings[k]) {
          incoming[k] = state.settings[k];
        }
      });
      state.settings = Object.assign({}, state.settings, incoming);
      state.settings.logoUrl = resolveSafeAssetUrl(state.settings.logoUrl, FALLBACK_LOGO);
      state.settings.bannerUrl = resolveSafeAssetUrl(state.settings.bannerUrl, FALLBACK_BANNER);
      if (payload.settings.eventTitle) state.eventMeta.title = payload.settings.eventTitle;
      if (payload.settings.eventSubtitle) state.eventMeta.subtitle = payload.settings.eventSubtitle;
      if (payload.settings.eventDates) state.eventMeta.dates = payload.settings.eventDates;
      if (payload.settings.eventLocation) state.eventMeta.location = payload.settings.eventLocation;
      if (payload.settings.eventTheme) state.eventMeta.theme = payload.settings.eventTheme;
      if (payload.settings.customMapsJson) {
        try {
          const parsedMaps = typeof payload.settings.customMapsJson === 'string'
            ? JSON.parse(payload.settings.customMapsJson)
            : payload.settings.customMapsJson;
          if (parsedMaps && typeof parsedMaps === 'object') state.customMaps = parsedMaps;
        } catch (_) {}
      }
      state.gcashInfo = {
        gcashName: state.settings.gcashName || DATA.DEFAULT_SETTINGS.gcashName,
        gcashNumber: state.settings.gcashNumber || DATA.DEFAULT_SETTINGS.gcashNumber,
        gcashQrUrl: state.settings.gcashQrUrl || ''
      };
    }
    if (payload.customMaps && typeof payload.customMaps === 'object') {
      state.customMaps = payload.customMaps;
    }

    if (payload.gcashInfo) state.gcashInfo = Object.assign({}, state.gcashInfo, payload.gcashInfo);
    if (typeof payload.attendanceCount === 'number') state.attendanceCount = payload.attendanceCount;
    if (Array.isArray(payload.schedule)) state.schedule = payload.schedule.map(normalizeScheduleItem);
    if (Array.isArray(payload.exhibits)) {
      state.exhibits = payload.exhibits.map((ex) => Object.assign({}, ex, {
        imageUrl: resolveSafeAssetUrl(ex.imageUrl, '')
      }));
    }
    if (Array.isArray(payload.unitLogos) && payload.unitLogos.length) {
      state.unitLogos = payload.unitLogos.map((u) => Object.assign({}, u, {
        logoUrl: resolveSafeAssetUrl(u.logoUrl, '')
      }));
      state.divisions = state.unitLogos;
    } else if (Array.isArray(payload.divisions) && payload.divisions.length) {
      state.unitLogos = payload.divisions;
      state.divisions = payload.divisions;
    }
    if (Array.isArray(payload.faqs)) state.faqs = payload.faqs;
    if (Array.isArray(payload.emergency)) state.emergencyContacts = payload.emergency;
    if (Array.isArray(payload.merchItems)) {
      state.merchItems = payload.merchItems.map((m) => Object.assign({}, m, {
        imageUrl: resolveSafeAssetUrl(m.imageUrl, FALLBACK_LOGO)
      }));
    }

    if (Array.isArray(payload.gallery)) {
      state.gallery = payload.gallery.filter(isGalleryPhoto).map((g) => Object.assign({}, g, {
        imageUrl: resolveSafeAssetUrl(g.imageUrl, FALLBACK_BANNER)
      }));
    }

    if (Array.isArray(payload.venues) && payload.venues.length) {
      const venueNodes = payload.venues.filter((v) => v.mapMode !== 'city');
      const cityNodes = payload.venues.filter((v) => v.mapMode === 'city');
      if (venueNodes.length) {
        DATA.MAP_DATA.venue.nodes = venueNodes;
        DATA.MAP_DATA.venue.defaultFrom = venueNodes[0].id;
      }
      if (cityNodes.length) {
        DATA.MAP_DATA.city.nodes = cityNodes;
        DATA.MAP_DATA.city.defaultFrom = cityNodes[0].id;
      }
    }

    if (payload.chat && typeof payload.chat === 'object') {
      state.messages = enforceAllChannelsCap(mergePendingChatOverlay(payload.chat));
      safeSave(STORAGE_KEYS.MESSAGES, state.messages);
    }

    if ((changed.venues || changed.customMaps) && !state.userChangedRoute && state.mapMode !== 'gmaps') {
      applyDefaultRouteForMode(state.mapMode);
    }

    if (changed.attendanceCount) {
      const arrBadge = document.getElementById('sidebar-arrival-badge');
      if (arrBadge) arrBadge.textContent = String(state.attendanceCount || 0);
    }

    renderChangedViews(changed);
    if (window.RSTFFeatures && window.RSTFFeatures.onPayloadApplied) {
      window.RSTFFeatures.onPayloadApplied();
    }
    if (!fromLocalOverride) {
      saveSnapshotToIdb();
    }
  }

  function computePayloadFingerprint(p) {
    const sections = computeSectionFingerprints(p);
    return Object.keys(sections).map((k) => `${k}=${sections[k]}`).join('|');
  }

  async function fetchGasBootstrap(isPoll) {
    if (!state.apiUrl) {
      state.cloudConnected = false;
      const overrides = safeLoad(STORAGE_KEYS.ADMIN_OVERRIDES, null);
      if (overrides && isPoll) {
        const fp = computePayloadFingerprint(overrides);
        if (fp && fp !== lastDataFingerprint) {
          lastDataFingerprint = fp;
          applyRemoteOrLocalPayload(overrides, true);
        }
      }
      if (!isPoll) applyMasterSwitchAndBranding();
      return;
    }
    const action = isPoll ? 'poll' : 'bootstrap';
    const sep = state.apiUrl.includes('?') ? '&' : '?';
    try {
      const res = await fetch(`${state.apiUrl}${sep}action=${action}&t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('Network error');
      const json = await res.json();
      if (json && json.ok) {
        const prevFp = lastDataFingerprint;
        const nextFp = computePayloadFingerprint(json);
        lastDataFingerprint = nextFp;
        state.cloudConnected = true;
        lastSyncTime = formatNowTime();
        if (isPoll && prevFp && nextFp === prevFp) {
          return;
        }
        applyRemoteOrLocalPayload(json, false);
        if (isPoll && prevFp && nextFp !== prevFp) {
          showToast('New 2026 RSTF updates loaded!');
        }
      }
    } catch (_) {
      state.cloudConnected = false;
    }
  }

  async function postToGas(payload) {
    if (!state.apiUrl) return null;
    try {
      const res = await fetch(state.apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) return null;
      return await res.json();
    } catch (_) {
      return null;
    }
  }

  function startCloudPolling() {
    fetchGasBootstrap(false);
    const interval = (window.RSTF_CONFIG && window.RSTF_CONFIG.pollIntervalMs) || 25000;
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(() => {
      if (document.hidden) return;
      if (state.apiUrl) {
        fetchGasBootstrap(true);
      } else {
        const overrides = safeLoad(STORAGE_KEYS.ADMIN_OVERRIDES, null);
        if (overrides) {
          const fp = computePayloadFingerprint(overrides);
          if (fp && fp !== lastDataFingerprint) {
            lastDataFingerprint = fp;
            applyRemoteOrLocalPayload(overrides, true);
          }
        }
        if (window.RSTFFeatures?.onPayloadApplied) window.RSTFFeatures.onPayloadApplied();
      }
      syncAiAvailabilityUI();
      lastAutoCheckTs = formatNowTime();
    }, interval);

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && state.apiUrl) fetchGasBootstrap(true);
    });
    window.addEventListener('online', () => {
      if (state.apiUrl) fetchGasBootstrap(true);
      showToast('Back online — refreshing latest updates.');
    });
    window.addEventListener('offline', () => {
      state.cloudConnected = false;
      showToast('Offline mode — showing saved fair info.');
    });
  }

  async function withButtonLoading(btnOrEl, loadingLabel, asyncFn) {
    const btn = typeof btnOrEl === 'string' ? document.getElementById(btnOrEl) : btnOrEl;
    if (!btn) return await asyncFn();
    const origHtml = btn.innerHTML;
    const origDisabled = btn.disabled;
    btn.disabled = true;
    btn.classList.add('btn-loading');
    btn.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span><span>${escapeHtml(loadingLabel || 'Updating…')}</span>`;
    try {
      return await asyncFn();
    } finally {
      btn.innerHTML = origHtml;
      btn.disabled = origDisabled;
      btn.classList.remove('btn-loading');
    }
  }

  async function cacheAppForOffline() {
    const statusEl = document.getElementById('offline-cache-status');
    const btn = document.getElementById('btn-cache-offline');
    await withButtonLoading(btn, 'Caching App…', async () => {
      try {
        if (state.apiUrl && navigator.onLine) {
          await fetchGasBootstrap(false);
        }
        const stamp = formatNowTime();
        await saveSnapshotToIdb(stamp);

        if ('serviceWorker' in navigator && !window.__RSTF_IS_STANDALONE__) {
          const reg = await navigator.serviceWorker.ready.catch(() => null);
          const worker = (reg && reg.active) || navigator.serviceWorker.controller;
          if (worker) {
            worker.postMessage({ type: 'CACHE_ALL' });
          }
        }
        if ('caches' in window && !window.__RSTF_IS_STANDALONE__) {
          try {
            const cache = await caches.open('rstf2026-shell-v2123');
            await cache.addAll(['./', './index.html', './styles.css', './data.js', './app.js', './features.js']);
          } catch (_) {}
        }

        if (statusEl) statusEl.textContent = `Cached offline · ${stamp}`;
        showToast('App & event data cached for offline use!');
      } catch (_) {
        showToast('Saved local snapshot in IndexedDB for offline access.');
      }
    });
  }

  // ============================================================================
  // NAVIGATION & ADAPTIVE LAYOUT SYNC
  // ============================================================================
  function isMobileViewport() {
    return window.innerWidth < 768;
  }

  function isTabletOverlayViewport() {
    return window.innerWidth >= 768 && window.innerWidth < 1024;
  }

  function navigateTo(targetView, opts) {
    const options = opts || {};
    if (targetView === 'chat') {
      openChatPanel();
      return;
    }

    const validViews = ['home', 'events', 'info', 'maps', 'merch'];
    const view = validViews.includes(targetView) ? targetView : 'home';

    if (!options.isBack && state.view && view !== state.view) {
      const last = state.navHistory[state.navHistory.length - 1];
      const entry = { view: state.view, infoTab: state.infoTab, mapMode: state.mapMode };
      if (!last || last.view !== entry.view || last.infoTab !== entry.infoTab || last.mapMode !== entry.mapMode) {
        state.navHistory.push(entry);
        if (state.navHistory.length > 30) state.navHistory.shift();
        saveNavHistoryToIdb();
      }
    }

    state.view = view;

    document.querySelectorAll('.app-view').forEach((el) => {
      el.classList.toggle('active', el.id === `view-${view}`);
    });

    document.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.nav === view);
    });

    const chatPanel = document.getElementById('chat-panel');
    if (isMobileViewport() && chatPanel) {
      chatPanel.classList.remove('mobile-open');
    }

    closeMobileDrawer();
    updateFloatingBubbleVisibility();

    if (!options.skipHash) {
      try {
        history.replaceState(null, '', `#${view}`);
      } catch (_) {}
    }

    if (view === 'maps') renderMapWorkspace();
    if (view === 'merch' && window.RSTFFeatures?.renderMerchView) {
      window.RSTFFeatures.renderMerchView();
    }

    const mainContent = document.getElementById('main-content');
    if (mainContent) mainContent.scrollTop = 0;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function goBackNavigation() {
    const chatPanel = document.getElementById('chat-panel');
    if (chatPanel && (chatPanel.classList.contains('mobile-open') || chatPanel.classList.contains('tablet-open'))) {
      closeOrToggleChatPanel(true);
      return true;
    }
    if (state.navHistory.length) {
      const prev = state.navHistory.pop();
      saveNavHistoryToIdb();
      if (prev.view === 'info' && prev.infoTab) {
        activateInfoTab(prev.infoTab, { skipHistory: true });
      }
      if (prev.view === 'maps' && prev.mapMode) {
        state.mapMode = prev.mapMode;
        document.querySelectorAll('[data-map-mode]').forEach((b) => b.classList.toggle('active', b.dataset.mapMode === prev.mapMode));
      }
      navigateTo(prev.view, { isBack: true });
      return true;
    }
    if (state.view !== 'home') {
      navigateTo('home', { isBack: true });
      return true;
    }
    return false;
  }

  function initSwipeBackNavigation() {
    const pill = document.getElementById('swipe-back-pill');
    let touchActive = false;
    let startX = 0;
    let startY = 0;
    let lastDx = 0;

    document.addEventListener('touchstart', (e) => {
      if (!e.touches || e.touches.length !== 1) return;
      // Skip if modal, comic viewer/library, sidebar drawer, or maintenance overlay is open
      if (document.querySelector('.modal:not(.hidden)') ||
          !document.getElementById('daily-comic-overlay')?.classList.contains('hidden') ||
          !document.getElementById('comic-library-overlay')?.classList.contains('hidden') ||
          document.getElementById('app-sidebar')?.classList.contains('open') ||
          !document.getElementById('app-inactive-screen')?.classList.contains('hidden')) {
        touchActive = false;
        return;
      }
      const target = e.target;
      if (target && target.closest('.featured-carousel, .divisions-strip, .info-subnav, .chat-channels, .chat-quick-prompts, .filter-group, .map-stage, #gmaps-iframe, input, textarea, select')) {
        touchActive = false;
        return;
      }
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      lastDx = 0;
      touchActive = startX <= Math.max(180, window.innerWidth * 0.55);
    }, { passive: true });

    document.addEventListener('touchmove', (e) => {
      if (!touchActive || !e.touches || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - startX;
      const dy = e.touches[0].clientY - startY;
      lastDx = dx;
      const canGoBack = state.navHistory.length > 0 || state.view !== 'home' ||
        document.getElementById('chat-panel')?.classList.contains('mobile-open') ||
        document.getElementById('chat-panel')?.classList.contains('tablet-open');
      if (pill && canGoBack && dx > 28 && dx > Math.abs(dy) * 1.4) {
        const prev = state.navHistory[state.navHistory.length - 1];
        const chatOpen = document.getElementById('chat-panel')?.classList.contains('mobile-open');
        const labelMap = { home: 'Home', events: 'Events', info: 'Fair Info', maps: 'Maps', merch: 'Merch' };
        pill.textContent = chatOpen ? '← Close Chat' : `← Back${prev ? ` (${labelMap[prev.view] || prev.view})` : ''}`;
        pill.classList.add('visible');
      } else if (pill && dx < 20) {
        pill.classList.remove('visible');
      }
    }, { passive: true });

    function finishSwipe(e) {
      if (pill) pill.classList.remove('visible');
      if (!touchActive) return;
      touchActive = false;
      const endY = e.changedTouches && e.changedTouches[0] ? e.changedTouches[0].clientY : startY;
      const dy = endY - startY;
      if (lastDx >= 82 && lastDx > Math.abs(dy) * 1.5) {
        goBackNavigation();
      }
    }

    document.addEventListener('touchend', finishSwipe, { passive: true });
    document.addEventListener('touchcancel', () => {
      touchActive = false;
      if (pill) pill.classList.remove('visible');
    }, { passive: true });
  }

  function openMobileDrawer() {
    document.getElementById('app-sidebar')?.classList.add('open');
    document.getElementById('backdrop')?.classList.remove('hidden');
  }

  function closeMobileDrawer() {
    document.getElementById('app-sidebar')?.classList.remove('open');
    const chatPanel = document.getElementById('chat-panel');
    const tabletOpen = chatPanel && chatPanel.classList.contains('tablet-open');
    const backdrop = document.getElementById('backdrop');
    if (backdrop && !tabletOpen) backdrop.classList.add('hidden');
  }

  function openChatPanel() {
    const shell = document.getElementById('app-shell');
    const chatPanel = document.getElementById('chat-panel');
    const backdrop = document.getElementById('backdrop');

    closeMobileDrawer();

    if (isMobileViewport()) {
      if (chatPanel) chatPanel.classList.add('mobile-open');
      document.querySelectorAll('.bottom-nav-item').forEach((b) => {
        b.classList.toggle('active', b.dataset.nav === 'chat');
      });
    } else if (isTabletOverlayViewport()) {
      if (chatPanel) chatPanel.classList.add('tablet-open');
      if (backdrop) backdrop.classList.remove('hidden');
    } else if (shell) {
      shell.classList.remove('chat-collapsed');
    }

    clearUnreadForChannel(state.activeChannel);
    updateFloatingBubbleVisibility();
    scrollChatToBottom();

    const input = document.getElementById('chat-input');
    const current = DATA.CHANNELS.find((c) => c.id === state.activeChannel);
    if (input && state.settings.chatEnabled && !current?.readOnly) {
      setTimeout(() => input.focus(), 140);
    }
  }

  function closeOrToggleChatPanel(forceClose) {
    const shell = document.getElementById('app-shell');
    const chatPanel = document.getElementById('chat-panel');
    const backdrop = document.getElementById('backdrop');

    if (isMobileViewport()) {
      if (chatPanel) chatPanel.classList.remove('mobile-open');
      document.querySelectorAll('.bottom-nav-item').forEach((b) => {
        b.classList.toggle('active', b.dataset.nav === state.view);
      });
    } else if (isTabletOverlayViewport()) {
      if (chatPanel) {
        const willOpen = forceClose ? false : !chatPanel.classList.contains('tablet-open');
        chatPanel.classList.toggle('tablet-open', willOpen);
        if (backdrop) backdrop.classList.toggle('hidden', !willOpen);
        if (willOpen) clearUnreadForChannel(state.activeChannel);
      }
    } else if (shell) {
      if (forceClose) {
        shell.classList.add('chat-collapsed');
      } else {
        shell.classList.toggle('chat-collapsed');
        if (!shell.classList.contains('chat-collapsed')) clearUnreadForChannel(state.activeChannel);
      }
    }
    updateFloatingBubbleVisibility();
  }

  function updateFloatingBubbleVisibility() {
    // Floating overlay removed in v2.2.0; bottom nav holds Chats directly.
  }

  // ============================================================================
  // FEATURED EXHIBITS CAROUSEL & SVG MOTIFS
  // ============================================================================
  function inferExhibitMotif(booth, category) {
    const code = String(booth || '').trim().toUpperCase();
    const cat = String(category || '').toLowerCase();
    if (code.startsWith('LS') || /life\s*sci|bio|plant|botan|zoolog/.test(cat)) return 'eco';
    if (code.startsWith('PS') || /physical\s*sci|physic|chem|materi/.test(cat)) return 'physics';
    if (code.startsWith('RIM') || /robot|intelligent\s*mach|mechatron/.test(cat)) return 'robotics';
    if (code.startsWith('MCS') || /math|comput|algorithm|stat/.test(cat)) return 'math';
    if (code.startsWith('SIE') || /innovation\s*expo|invent|engineer|energy/.test(cat)) return 'energy';
    return 'physics';
  }

  function resolveExhibitMotif(ex) {
    const raw = String((ex && ex.motif) || '').trim().toLowerCase();
    if (raw === 'none') return 'none';
    if (raw === 'robotics-manual') return 'robotics';
    const inferred = inferExhibitMotif(ex && ex.booth, ex && ex.category);
    if (!raw || raw === 'auto') return inferred;
    if (raw === 'robotics' && inferred !== 'robotics') return inferred;
    return raw;
  }

  function getMotifSvg(motif) {
    const motifs = {
      robotics: `<svg viewBox="0 0 80 80" width="76" height="76"><circle cx="40" cy="40" r="34" fill="rgba(255,255,255,0.14)"/><rect x="22" y="24" width="36" height="28" rx="9" fill="#f8fafc"/><rect x="27" y="30" width="26" height="14" rx="5" fill="#0f172a"/><circle cx="34" cy="37" r="3" fill="#38bdf8"/><circle cx="46" cy="37" r="3" fill="#38bdf8"/><line x1="40" y1="14" x2="40" y2="24" stroke="#fde047" stroke-width="3" stroke-linecap="round"/><circle cx="40" cy="12" r="4" fill="#fde047"/><rect x="30" y="54" width="20" height="8" rx="4" fill="#cbd5e1"/></svg>`,
      eco: `<svg viewBox="0 0 80 80" width="76" height="76"><circle cx="40" cy="40" r="34" fill="rgba(255,255,255,0.16)"/><path d="M40 16 C56 22, 60 44, 40 60 C20 44, 24 22, 40 16 Z" fill="#bef264"/><path d="M40 20 L40 64" stroke="#065f46" stroke-width="3" stroke-linecap="round"/><circle cx="57" cy="21" r="6" fill="#fde047"/></svg>`,
      trophy: `<svg viewBox="0 0 80 80" width="76" height="76"><circle cx="40" cy="40" r="34" fill="rgba(255,255,255,0.16)"/><path d="M26 20 H54 V34 C54 44 48 50 40 50 C32 50 26 44 26 34 Z" fill="#fbbf24"/><rect x="36" y="50" width="8" height="10" fill="#f59e0b"/><rect x="28" y="60" width="24" height="6" rx="3" fill="#fde68a"/></svg>`,
      energy: `<svg viewBox="0 0 80 80" width="76" height="76"><circle cx="40" cy="40" r="34" fill="rgba(255,255,255,0.16)"/><circle cx="40" cy="40" r="18" fill="#fbbf24" opacity="0.9"/><path d="M43 16 L27 42 H39 L36 64 L53 36 H41 Z" fill="#ffffff"/></svg>`,
      math: `<svg viewBox="0 0 80 80" width="76" height="76"><circle cx="40" cy="40" r="34" fill="rgba(255,255,255,0.15)"/><circle cx="24" cy="28" r="5" fill="#fde047"/><circle cx="56" cy="24" r="5" fill="#38bdf8"/><circle cx="52" cy="54" r="5" fill="#f472b6"/><circle cx="25" cy="52" r="5" fill="#4ade80"/><path d="M24 28 L56 24 L52 54 L25 52 Z M24 28 L52 54" stroke="#ffffff" stroke-width="2.5" fill="none"/></svg>`,
      medtech: `<svg viewBox="0 0 80 80" width="76" height="76"><circle cx="40" cy="40" r="34" fill="rgba(255,255,255,0.15)"/><path d="M28 18 C48 26, 32 54, 52 62 M52 18 C32 26, 48 54, 28 62" stroke="#e0f2fe" stroke-width="3.5" fill="none" stroke-linecap="round"/></svg>`,
      physics: `<svg viewBox="0 0 80 80" width="76" height="76"><circle cx="40" cy="40" r="34" fill="rgba(255,255,255,0.15)"/><ellipse cx="40" cy="40" rx="24" ry="9" transform="rotate(35 40 40)" fill="none" stroke="#ffffff" stroke-width="2.5"/><ellipse cx="40" cy="40" rx="24" ry="9" transform="rotate(-35 40 40)" fill="none" stroke="#38bdf8" stroke-width="2.5"/><circle cx="40" cy="40" r="6" fill="#fbbf24"/></svg>`,
      agri: `<svg viewBox="0 0 80 80" width="76" height="76"><circle cx="40" cy="40" r="34" fill="rgba(255,255,255,0.16)"/><rect x="33" y="34" width="14" height="10" rx="4" fill="#ffffff"/><circle cx="20" cy="26" r="5" fill="#bef264"/><circle cx="60" cy="26" r="5" fill="#bef264"/></svg>`
    };
    return motifs[motif] || motifs.physics;
  }

  function renderFeaturedCarousel() {
    const track = document.getElementById('featured-carousel');
    const dotsWrap = document.getElementById('carousel-dots');
    if (!track || !dotsWrap) return;

    if (!state.exhibits.length) {
      track.innerHTML = `
        <div class="glass-card" style="flex:1 1 100%;min-width:100%;padding:20px;text-align:center">
          <h3 style="font-size:1rem">Featured Exhibits Coming Soon</h3>
          <p style="margin-top:6px;color:var(--text-muted);font-size:0.84rem">Official Region XII student research posters and project summaries will appear here once posted.</p>
        </div>`;
      dotsWrap.innerHTML = '';
      return;
    }

    track.innerHTML = state.exhibits.map((ex) => {
      const resolvedMotif = resolveExhibitMotif(ex);
      return `
      <button type="button" class="exhibit-poster-card" data-exhibit-id="${escapeHtml(ex.id)}" style="background:${escapeHtml(ex.gradient || 'linear-gradient(145deg, #43187a 0%, #5b63f6 100%)')}">
        ${ex.imageUrl ? `<img src="${escapeHtml(ex.imageUrl)}" alt="${escapeHtml(ex.title)}" class="poster-photo-bg" />` : ''}
        <span class="poster-booth-tag" style="position:relative;z-index:1">${escapeHtml(ex.booth)}</span>
        <div class="poster-illustration" style="position:relative;z-index:1">${resolvedMotif !== 'none' ? getMotifSvg(resolvedMotif) : ''}</div>
        <div class="poster-meta" style="position:relative;z-index:1">
          <h3>${escapeHtml(ex.title)}</h3>
          <span>${escapeHtml(ex.category)}</span>
        </div>
      </button>
    `;
    }).join('');

    const dotCount = Math.min(4, Math.max(1, state.exhibits.length));
    dotsWrap.innerHTML = Array.from({ length: dotCount }, (_, idx) =>
      `<button type="button" class="carousel-dot ${idx === 0 ? 'active' : ''}" data-dot-index="${idx}" aria-label="Slide ${idx + 1}"></button>`
    ).join('');
  }

  // ============================================================================
  // HOME DASHBOARD, PARTICIPATING UNITS, SCHEDULE, GALLERY & INFO HUB
  // ============================================================================
  function renderHomeSchedule() {
    const list = document.getElementById('home-schedule-list');
    if (!list) return;

    const items = state.schedule.filter((s) => s.day === state.homeDay).slice(0, 4);
    if (!items.length) {
      const msg = !state.schedule.length
        ? 'Official program schedule is yet to be posted by the 2026 RSTF Secretariat.'
        : 'No sessions posted for this day yet.';
      list.innerHTML = `<div style="padding:18px 12px;text-align:center;color:var(--text-muted);font-size:0.84rem">${msg}</div>`;
      return;
    }

    list.innerHTML = items.map((item) => `
      <div class="timeline-row">
        <div class="tl-time-col">
          <strong>${escapeHtml(item.dateLabel)}</strong>
          <span>${escapeHtml(item.time)}</span>
        </div>
        <div class="tl-axis"><span class="tl-dot ${escapeHtml(normalizeAccentColor(item.color))}"></span></div>
        <div class="tl-info">
          <h4>${escapeHtml(item.title)}</h4>
          <p>${escapeHtml(item.venueName)}</p>
        </div>
        ${String(item.venueId || '').trim() ? `<button type="button" class="tl-locate-btn" data-locate-venue="${escapeHtml(item.venueId)}">Map</button>` : ''}
      </div>
    `).join('');
  }

  function renderHomeDivisions() {
    const container = document.getElementById('home-divisions-list');
    if (!container) return;
    container.innerHTML = state.unitLogos.map((d) => `
      <div class="division-pill-card">
        ${d.logoUrl
          ? `<img src="${escapeHtml(d.logoUrl)}" alt="${escapeHtml(d.name)}" class="unit-logo-img" />`
          : `<span class="division-badge" style="background:${escapeHtml(d.color || '#5b63f6')}">${escapeHtml(d.badge || 'UNIT')}</span>`}
        <div>
          <h4>${escapeHtml(d.name)}</h4>
          <span>${d.projects ? `${d.projects} Projects · ` : ''}${escapeHtml(d.zone || d.unitType || '')}</span>
        </div>
      </div>
    `).join('');
  }

  function renderEventsView() {
    const grid = document.getElementById('events-timeline-grid');
    const savedBadge = document.getElementById('events-saved-badge');
    const sidebarSaved = document.getElementById('sidebar-saved-count');
    if (savedBadge) savedBadge.textContent = String(state.savedEvents.length);
    if (sidebarSaved) sidebarSaved.textContent = String(state.savedEvents.length);
    if (!grid) return;

    const filtered = state.schedule.filter((s) => {
      if (state.schedDay === 'saved' && !state.savedEvents.includes(s.id)) return false;
      if ((state.schedDay === 'day1' || state.schedDay === 'day2') && s.day !== state.schedDay) return false;
      if (state.schedCat !== 'all' && s.category !== state.schedCat) return false;
      return true;
    });

    if (!filtered.length) {
      if (!state.schedule.length) {
        grid.innerHTML = `<div class="glass-card" style="grid-column:1/-1"><h3>Official Program Schedule Coming Soon</h3><p style="margin-top:6px;color:var(--text-muted)">Sessions published by the 2026 RSTF Secretariat will appear here automatically.</p></div>`;
      } else {
        grid.innerHTML = `<div class="glass-card" style="grid-column:1/-1"><h3>No matching schedule items</h3><p style="margin-top:6px;color:var(--text-muted)">Try clearing a filter or bookmarking sessions with the ★ Star button.</p></div>`;
      }
      return;
    }

    grid.innerHTML = filtered.map((s) => {
      const isSaved = state.savedEvents.includes(s.id);
      return `
        <article class="glass-card event-card cat-${escapeHtml(normalizeAccentColor(s.color))}">
          <div class="event-card-top">
            <span class="event-time-badge">${escapeHtml(s.dateLabel)} · ${escapeHtml(s.time)} – ${escapeHtml(s.endTime)}</span>
            <button type="button" class="bookmark-btn ${isSaved ? 'saved' : ''}" data-toggle-save="${escapeHtml(s.id)}">
              ${isSaved ? '★ Saved' : '☆ Save'}
            </button>
          </div>
          <h3>${escapeHtml(s.title)}</h3>
          <p>${escapeHtml(s.description)}</p>
          <div class="event-card-footer">
            <span>📍 ${escapeHtml(s.venueName)}</span>
            ${String(s.venueId || '').trim() ? `<button type="button" class="tl-locate-btn" data-locate-venue="${escapeHtml(s.venueId)}">Locate on Map →</button>` : ''}
          </div>
        </article>`;
    }).join('');
  }

  function isGalleryPhoto(g) {
    const cat = String((g && g.category) || '').toLowerCase();
    return cat !== 'units' && cat !== 'unit' && cat !== 'unit_logo' && cat !== 'exhibits' && cat !== 'exhibit';
  }

  function renderGalleryGrid() {
    const grid = document.getElementById('gallery-grid');
    const homePreview = document.querySelector('.gallery-preview-img');
    const galleryPhotos = state.gallery.filter(isGalleryPhoto);
    if (homePreview && galleryPhotos.length && galleryPhotos[0].imageUrl) {
      homePreview.setAttribute('src', galleryPhotos[0].imageUrl);
    }
    if (!grid) return;

    if (!galleryPhotos.length) {
      grid.innerHTML = `<div class="glass-card"><h3>No photos uploaded yet</h3><p style="margin-top:6px;color:var(--text-muted)">Official event photos shared by the RSTF Secretariat will appear here automatically.</p></div>`;
      return;
    }

    grid.innerHTML = galleryPhotos.map((g) => `
      <button type="button" class="glass-card gallery-card" data-gallery-id="${escapeHtml(g.id)}">
        <div class="gallery-thumb-wrap"><img src="${escapeHtml(g.imageUrl)}" alt="${escapeHtml(g.title)}" loading="lazy" /></div>
        <div class="gallery-card-meta">
          <span class="eyebrow-tag" style="margin-bottom:0">${escapeHtml((g.category || 'gallery').toUpperCase())}</span>
          <h3>${escapeHtml(g.title)}</h3>
          <p>${escapeHtml(g.caption || '')}</p>
        </div>
      </button>
    `).join('');
  }

  function renderInfoView() {
    const themeEl = document.getElementById('info-theme-text');
    const sealsGrid = document.getElementById('info-seals-grid');
    if (themeEl) themeEl.textContent = `${state.eventMeta.dates} · ${state.eventMeta.location} — "${state.eventMeta.theme}"`;
    if (sealsGrid) {
      const officialUnits = (state.unitLogos || []).filter((u) => String(u.unitType || '').toLowerCase() === 'official');
      const items = officialUnits.length
        ? officialUnits
        : (state.eventMeta.seals || []).map((s, idx) => ({
            id: 'seal-' + idx,
            name: s.name,
            zone: s.role,
            badge: s.name.split(' ')[0].slice(0, 5).toUpperCase(),
            color: '#5b63f6',
            logoUrl: ''
          }));
      sealsGrid.innerHTML = items.map((u) => {
        const logoSrc = u.logoUrl ? resolveSafeAssetUrl(u.logoUrl, '') : '';
        return `
          <div class="seal-logo-item" title="${escapeHtml(u.name)}">
            ${logoSrc
              ? `<img src="${escapeHtml(logoSrc)}" alt="${escapeHtml(u.name)} Logo" class="seal-logo-img" />`
              : `<span class="seal-logo-fallback" style="background:${escapeHtml(u.color || '#5b63f6')}">${escapeHtml(u.badge || 'RSTF')}</span>`}
          </div>
        `;
      }).join('');
    }

    const cats = ['All', ...new Set(state.exhibits.map((e) => e.category))];
    const filterWrap = document.getElementById('exhibit-category-filters');
    if (filterWrap) {
      filterWrap.innerHTML = cats.map((c) => `
        <button type="button" class="filter-chip subtle ${state.exhibitCat === c ? 'active' : ''}" data-exhibit-cat="${escapeHtml(c)}">${escapeHtml(c)}</button>
      `).join('');
    }

    const exhibitsGrid = document.getElementById('exhibits-grid');
    if (exhibitsGrid) {
      const list = state.exhibitCat === 'All'
        ? state.exhibits
        : state.exhibits.filter((e) => e.category === state.exhibitCat);
      if (!list.length) {
        exhibitsGrid.innerHTML = `<div class="glass-card" style="grid-column:1/-1"><h3>No Exhibits Posted Yet</h3><p style="margin-top:6px;color:var(--text-muted)">Official student research posters and presenter entries will appear here once posted.</p></div>`;
      } else {
        exhibitsGrid.innerHTML = list.map((ex) => `
          <article class="glass-card exhibit-card">
            ${ex.imageUrl ? `<img src="${escapeHtml(ex.imageUrl)}" alt="${escapeHtml(ex.title)}" class="exhibit-photo-thumb" loading="lazy" />` : ''}
            <div class="exhibit-card-head">
              <span class="booth-pill">${escapeHtml(ex.booth)}</span>
            </div>
            <h3>${escapeHtml(ex.title)}</h3>
            <p style="font-size:0.74rem;color:var(--accent-blue);font-weight:600">${escapeHtml(ex.category)}</p>
            <p>${escapeHtml(ex.summary)}</p>
            ${buildExhibitRatingMarkup(ex, true)}
            <div class="exhibit-card-actions">
              <button type="button" class="btn-ghost-sm" data-exhibit-id="${escapeHtml(ex.id)}">Details</button>
            </div>
          </article>
        `).join('');
      }
    }

    renderGalleryGrid();

    const divisionsGrid = document.getElementById('divisions-full-grid');
    if (divisionsGrid) {
      divisionsGrid.innerHTML = state.unitLogos.map((d) => `
        <article class="glass-card">
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px">
            ${d.logoUrl
              ? `<img src="${escapeHtml(d.logoUrl)}" alt="${escapeHtml(d.name)}" class="unit-logo-img" />`
              : `<span class="division-badge" style="background:${escapeHtml(d.color || '#5b63f6')}">${escapeHtml(d.badge || 'UNIT')}</span>`}
            <div>
              <h3 style="font-size:1rem">${escapeHtml(d.name)}</h3>
              <span style="font-size:0.76rem;color:var(--text-muted)">${escapeHtml(d.zone || d.unitType || '')}</span>
            </div>
          </div>
          <p style="font-size:0.82rem;color:var(--text-secondary)">
            ${d.projects ? `<strong>${d.projects}</strong> Entries · <strong>${d.delegates}</strong> Delegates` : 'Official Partner / Participating Unit'}
          </p>
        </article>
      `).join('');
    }

    // Hide FAQs tab completely until Admin adds entries
    const faqTabBtn = document.getElementById('btn-info-tab-faqs');
    const hasFaqs = Array.isArray(state.faqs) && state.faqs.length > 0;
    if (faqTabBtn) faqTabBtn.classList.toggle('hidden', !hasFaqs);
    if (!hasFaqs && state.infoTab === 'faqs') activateInfoTab('exhibits');

    const faqsEl = document.getElementById('faqs-accordion');
    if (faqsEl) {
      faqsEl.innerHTML = hasFaqs
        ? state.faqs.map((f, i) => `
            <div class="glass-card faq-item ${i === 0 ? 'open' : ''}">
              <button type="button" class="faq-trigger">
                <span>${escapeHtml(f.q || f.question)}</span>
                <span class="faq-chevron">⌄</span>
              </button>
              <div class="faq-answer">${escapeHtml(f.a || f.answer)}</div>
            </div>`).join('')
        : '';
    }

    const emergencyEl = document.getElementById('emergency-grid');
    if (emergencyEl) {
      if (!state.emergencyContacts.length) {
        emergencyEl.innerHTML = `<div class="glass-card" style="grid-column:1/-1"><h3>Emergency &amp; Help Desk Contacts Coming Soon</h3><p style="margin-top:6px;color:var(--text-muted)">Official Kidapawan City medical, secretariat, and hotlines will be posted here shortly.</p></div>`;
      } else {
        emergencyEl.innerHTML = state.emergencyContacts.map((c) => `
          <article class="glass-card emergency-card">
            <h3>${escapeHtml(c.title)}</h3>
            <div class="emergency-number">${escapeHtml(c.number)}</div>
            <p style="font-size:0.8rem;color:var(--text-secondary)">📍 ${escapeHtml(c.location)}</p>
            <p style="font-size:0.76rem;color:var(--text-muted);margin:6px 0 10px">${escapeHtml(c.note)}</p>
            <button type="button" class="tl-locate-btn" data-locate-venue="${escapeHtml(c.venueId)}">Route to Desk →</button>
          </article>
        `).join('');
      }
    }
  }

  function renderAllViews() {
    renderFeaturedCarousel();
    renderHomeSchedule();
    renderHomeDivisions();
    renderHomeMiniMap();
    renderEventsView();
    renderInfoView();
    renderMapWorkspace();
    renderChatChannels();
    renderChatMessages();
    syncLatestBubble();
    renderNotifications();
    if (window.RSTFFeatures?.renderMerchView) window.RSTFFeatures.renderMerchView();
  }

  // ============================================================================
  // INTERACTIVE MAPS & DIJKSTRA WAYFINDING ENGINE
  // ============================================================================
  function getNodeColor(category) {
    const map = { entrance: '#10b981', stage: '#f59e0b', exhibit: '#7c5dfa', service: '#38bdf8', food: '#f97316' };
    return map[category] || '#5b63f6';
  }

  function findShortestPath(dataset, startId, endId) {
    if (!startId || !endId || startId === endId) return { path: startId ? [startId] : [], distance: 0 };
    const graph = {};
    [...dataset.nodes, ...dataset.waypoints].forEach((p) => { graph[p.id] = []; });
    dataset.edges.forEach(([u, v, w]) => {
      if (graph[u] && graph[v]) {
        graph[u].push({ id: v, w });
        graph[v].push({ id: u, w });
      }
    });
    const dist = {};
    const prev = {};
    const unvisited = new Set(Object.keys(graph));
    unvisited.forEach((id) => { dist[id] = Infinity; });
    dist[startId] = 0;

    while (unvisited.size > 0) {
      let current = null;
      let best = Infinity;
      unvisited.forEach((id) => {
        if (dist[id] < best) { best = dist[id]; current = id; }
      });
      if (current === null || current === endId || best === Infinity) break;
      unvisited.delete(current);
      graph[current].forEach((nb) => {
        if (!unvisited.has(nb.id)) return;
        const alt = dist[current] + nb.w;
        if (alt < dist[nb.id]) { dist[nb.id] = alt; prev[nb.id] = current; }
      });
    }
    if (dist[endId] === Infinity) return { path: [], distance: 0 };
    const path = [];
    let cur = endId;
    while (cur) { path.unshift(cur); cur = prev[cur]; }
    return { path, distance: dist[endId] };
  }

  function getActiveMapDataset(mode) {
    const base = DATA.MAP_DATA[mode];
    const custom = state.customMaps && state.customMaps[mode];
    const hasCustomContent = Boolean(
      custom && (
        (Array.isArray(custom.nodes) && custom.nodes.length) ||
        (Array.isArray(custom.structures) && custom.structures.length) ||
        (Array.isArray(custom.roads) && custom.roads.length) ||
        (Array.isArray(custom.labels) && custom.labels.length) ||
        String(custom.title || '').trim()
      )
    );
    if (hasCustomContent) {
      const nodes = Array.isArray(custom.nodes) ? custom.nodes : [];
      return {
        title: custom.title || (base && base.title) || '',
        subtitle: (base && base.subtitle) || '',
        defaultFrom: (nodes[0] && nodes[0].id) || '',
        showPinLabels: custom.showPinLabels !== false,
        structures: Array.isArray(custom.structures) ? custom.structures : [],
        roads: Array.isArray(custom.roads) ? custom.roads : [],
        labels: Array.isArray(custom.labels) ? custom.labels : [],
        nodes: nodes,
        waypoints: Array.isArray(custom.waypoints) ? custom.waypoints : [],
        edges: Array.isArray(custom.edges) ? custom.edges : []
      };
    }
    if (base && Array.isArray(base.nodes) && base.nodes.length) {
      return Object.assign({}, base, {
        defaultFrom: (base.nodes[0] && base.nodes[0].id) || base.defaultFrom || '',
        showPinLabels: base.showPinLabels !== false
      });
    }
    return base;
  }

  function applyDefaultRouteForMode(mode) {
    const dataset = getActiveMapDataset(mode);
    if (!dataset || !Array.isArray(dataset.nodes) || !dataset.nodes.length) {
      state.fromId = '';
      state.toId = '';
      state.selectedNodeId = '';
      return;
    }
    state.fromId = dataset.nodes[0].id;
    state.toId = (dataset.nodes[1] && dataset.nodes[1].id) || dataset.nodes[0].id;
    state.selectedNodeId = state.toId;
  }

  let _pinLabelMeasureCtx = null;
  function estimatePinLabelWidth(text, fontSize, padX) {
    const str = String(text || '');
    const fs = Number(fontSize) || 11;
    const pad = Number(padX) || 10;
    let measured = 0;
    try {
      if (!_pinLabelMeasureCtx) {
        const canvas = document.createElement('canvas');
        _pinLabelMeasureCtx = canvas.getContext('2d');
      }
      if (_pinLabelMeasureCtx) {
        _pinLabelMeasureCtx.font = `700 ${fs}px "Plus Jakarta Sans", system-ui, -apple-system, "Segoe UI", sans-serif`;
        measured = _pinLabelMeasureCtx.measureText(str).width;
      }
    } catch (_) {}
    if (!measured) measured = str.length * fs * 0.62;
    return Math.max(28, Math.ceil(measured + pad * 2));
  }

  function fitPinLabelBoxes(svgEl, padX = 10) {
    if (!svgEl) return;
    svgEl.querySelectorAll('.pin-label-text').forEach((textEl) => {
      const bg = textEl.previousElementSibling;
      if (!bg || !bg.classList || !bg.classList.contains('pin-label-bg')) return;
      try {
        const bbox = textEl.getBBox();
        if (bbox && bbox.width > 0) {
          const w = +(bbox.width + padX * 2).toFixed(1);
          const x = +(bbox.x - padX).toFixed(1);
          bg.setAttribute('x', String(x));
          bg.setAttribute('width', String(w));
        }
      } catch (_) {}
    });
  }

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      fitPinLabelBoxes(document.getElementById('home-mini-map'), 10);
      fitPinLabelBoxes(document.getElementById('map-svg'), 10);
    }).catch(() => {});
  }

  function wrapSvgTextLines(rawText, boxWidth, fontSize) {
    const fs = Math.max(8, Number(fontSize) || 11);
    const maxChars = Math.max(8, Math.floor((Math.max(80, Number(boxWidth) || 180) - 20) / (fs * 0.56)));
    const out = [];
    String(rawText || '').split(/\r?\n/).forEach((para) => {
      const words = para.trim().split(/\s+/).filter(Boolean);
      if (!words.length) { out.push(''); return; }
      let line = '';
      words.forEach((w) => {
        if (!line) {
          line = w;
        } else if ((line.length + 1 + w.length) <= maxChars) {
          line += ' ' + w;
        } else {
          out.push(line);
          line = w;
        }
      });
      if (line) out.push(line);
    });
    return out;
  }

  function buildSvgBackground(mode, dataset, compact) {
    if (dataset && (Array.isArray(dataset.structures) || Array.isArray(dataset.roads) || Array.isArray(dataset.labels))) {
      const titleText = escapeHtml(dataset.title || (mode === 'venue' ? 'KIDAPAWAN CITY GYMNASIUM & CONVENTION GROUNDS' : 'KIDAPAWAN CITY HOST & TRANSIT HUB'));
      const roadsHtml = (dataset.roads || []).map((r) => {
        const col = String(r.color || 'rgba(148,163,255,0.22)').trim();
        const op = /^#/.test(col) ? '0.72' : '1';
        return `
        <line x1="${Number(r.x1) || 0}" y1="${Number(r.y1) || 0}" x2="${Number(r.x2) || 0}" y2="${Number(r.y2) || 0}"
          stroke="${escapeHtml(col)}" stroke-opacity="${op}" stroke-width="${Number(r.width) || 10}" stroke-linecap="round"/>
      `;
      }).join('');
      const structuresHtml = (dataset.structures || []).map((s) => {
        const x = Number(s.x) || 0;
        const y = Number(s.y) || 0;
        const w = Number(s.w) || 150;
        const h = Number(s.h) || 95;
        const rot = Number(s.rot) || 0;
        const cx = x + w / 2;
        const cy = y + h / 2;
        const col = escapeHtml(s.color || '#7c5dfa');
        const tf = rot ? ` transform="rotate(${rot} ${cx} ${cy})"` : '';
        return `
          <g${tf}>
            <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="18" fill="${col}" fill-opacity="0.13" stroke="${col}" stroke-opacity="0.52" stroke-width="1.8"/>
            <text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="16">${escapeHtml(s.icon || '')}</text>
            <text x="${cx}" y="${cy + 14}" text-anchor="middle" fill="#cbd5e1" font-size="10.5" font-weight="700">${escapeHtml(s.label || '')}</text>
          </g>
        `;
      }).join('');
      const labelClips = [];
      const labelsHtml = (dataset.labels || []).map((l, idx) => {
        const x = Number(l.x) || 0;
        const y = Number(l.y) || 0;
        const w = Math.max(80, Number(l.w) || 200);
        const h = Math.max(36, Number(l.h) || 80);
        const fs = Math.max(8, Math.min(26, Number(l.fontSize) || 11));
        const col = escapeHtml(l.color || '#38bdf8');
        const showBox = l.showBox !== false;
        const clipId = `map-lclip-${compact ? 'm' : 'f'}-${escapeHtml(mode)}-${idx}`;
        labelClips.push(`<clipPath id="${clipId}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10"/></clipPath>`);

        const boxRect = showBox
          ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="rgba(8,12,33,0.86)" stroke="${col}" stroke-opacity="0.65" stroke-width="1.5"/>`
          : '';

        const heading = String(l.title || '').trim();
        const lines = wrapSvgTextLines(l.text || '', w, fs);
        const lineHeight = Math.round(fs * 1.38);
        let curY = y + fs + 10;
        const titleSvg = heading
          ? `<text x="${x + 10}" y="${curY}" fill="#fde68a" font-size="${fs + 1}" font-weight="800">${escapeHtml(heading)}</text>`
          : '';
        if (heading) curY += lineHeight + 2;

        const bodyTspans = lines.map((ln, lIdx) =>
          `<tspan x="${x + 10}" dy="${lIdx === 0 ? 0 : lineHeight}">${escapeHtml(ln || ' ')}</tspan>`
        ).join('');
        const bodySvg = lines.length
          ? `<text x="${x + 10}" y="${curY}" fill="#e2e8f0" font-size="${fs}" font-weight="500">${bodyTspans}</text>`
          : '';

        return `
          <g>
            ${boxRect}
            <g clip-path="url(#${clipId})">
              ${titleSvg}
              ${bodySvg}
            </g>
          </g>
        `;
      }).join('');
      return `
        <defs>
          <pattern id="gridPattern" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(148,163,255,0.08)" stroke-width="1"/></pattern>
          ${labelClips.join('')}
        </defs>
        <rect width="900" height="560" fill="${mode === 'venue' ? '#09102c' : '#0b1332'}"/>
        <rect width="900" height="560" fill="url(#gridPattern)"/>
        ${roadsHtml}
        ${structuresHtml}
        ${labelsHtml}
        <text x="450" y="34" text-anchor="middle" fill="#94a3b8" font-size="13" font-weight="700" letter-spacing="2">${titleText}</text>
      `;
    }
    if (mode === 'venue') {
      return `
        <defs><pattern id="gridPattern" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(148,163,255,0.08)" stroke-width="1"/></pattern></defs>
        <rect width="900" height="560" fill="#09102c"/><rect width="900" height="560" fill="url(#gridPattern)"/>
        <rect x="330" y="65" width="240" height="125" rx="22" fill="rgba(245,158,11,0.12)" stroke="rgba(245,158,11,0.45)" stroke-width="2"/>
        <rect x="75" y="165" width="175" height="145" rx="18" fill="rgba(124,93,250,0.12)" stroke="rgba(124,93,250,0.4)" stroke-width="1.5"/>
        <rect x="175" y="58" width="145" height="110" rx="18" fill="rgba(124,93,250,0.12)" stroke="rgba(124,93,250,0.4)" stroke-width="1.5"/>
        <rect x="580" y="58" width="155" height="110" rx="18" fill="rgba(124,93,250,0.12)" stroke="rgba(124,93,250,0.4)" stroke-width="1.5"/>
        <rect x="665" y="185" width="170" height="145" rx="18" fill="rgba(124,93,250,0.12)" stroke="rgba(124,93,250,0.4)" stroke-width="1.5"/>
        <rect x="355" y="235" width="190" height="115" rx="18" fill="rgba(56,189,248,0.10)" stroke="rgba(56,189,248,0.35)" stroke-width="1.5"/>
        <rect x="605" y="380" width="190" height="120" rx="18" fill="rgba(249,115,22,0.12)" stroke="rgba(249,115,22,0.4)" stroke-width="1.5"/>
        <rect x="55" y="395" width="490" height="115" rx="18" fill="rgba(16,185,129,0.08)" stroke="rgba(148,163,255,0.28)" stroke-width="1.5"/>
        <text x="450" y="36" text-anchor="middle" fill="#94a3b8" font-size="13" font-weight="700" letter-spacing="2">KIDAPAWAN CITY GYMNASIUM &amp; CONVENTION GROUNDS</text>
      `;
    }
    return `
      <rect width="900" height="560" fill="#0b1332"/>
      <path d="M 40 420 Q 280 390 455 380 T 860 360" fill="none" stroke="rgba(245,158,11,0.28)" stroke-width="14" stroke-linecap="round"/>
      <path d="M 210 500 L 250 280 L 320 155 L 455 255 L 605 260 L 760 105" fill="none" stroke="rgba(148,163,255,0.2)" stroke-width="10" stroke-linecap="round"/>
      <path d="M 455 80 L 455 480" fill="none" stroke="rgba(148,163,255,0.18)" stroke-width="8"/>
      <text x="450" y="36" text-anchor="middle" fill="#94a3b8" font-size="13" font-weight="700" letter-spacing="2">KIDAPAWAN CITY HOST &amp; TRANSIT HUB</text>
    `;
  }

  function renderSvgMap(svgEl, dataset, options) {
    if (!svgEl || !dataset) return;
    const { path, filterCat, fromId, toId, selectedId, compact } = options;
    const showLabels = options.showLabels !== undefined ? Boolean(options.showLabels) : (dataset.showPinLabels !== false);
    const nodesList = Array.isArray(dataset.nodes) ? dataset.nodes : [];
    const waypointsList = Array.isArray(dataset.waypoints) ? dataset.waypoints : [];
    const edgesList = Array.isArray(dataset.edges) ? dataset.edges : [];
    const pointById = {};
    [...nodesList, ...waypointsList].forEach((p) => { pointById[p.id] = p; });

    const edgesMarkup = edgesList.map(([u, v]) => {
      const a = pointById[u];
      const b = pointById[v];
      if (!a || !b) return '';
      return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="rgba(148,163,255,0.22)" stroke-width="4" stroke-linecap="round"/>`;
    }).join('');

    let routeMarkup = '';
    if (path && path.length > 1) {
      const pts = path.map((id) => `${pointById[id].x},${pointById[id].y}`).join(' ');
      routeMarkup = `<polyline points="${pts}" fill="none" stroke="rgba(56,189,248,0.35)" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/><polyline points="${pts}" fill="none" stroke="#38bdf8" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" class="map-route-path"/>`;
    }

    const waypointsMarkup = waypointsList.map((w) => `<circle cx="${w.x}" cy="${w.y}" r="4" fill="rgba(148,163,255,0.4)"/>`).join('');

    const nodesMarkup = nodesList.map((node) => {
      const hiddenByFilter = filterCat && filterCat !== 'all' && node.category !== filterCat;
      const isStart = node.id === fromId;
      const isDest = node.id === toId;
      const isSelected = node.id === selectedId;
      const fill = isStart ? '#10b981' : isDest ? '#f59e0b' : getNodeColor(node.category);
      const opacity = hiddenByFilter ? 0.25 : 1;
      const radius = isSelected || isStart || isDest ? 15 : 12;

      const labelText = String(node.shortName || node.name || '').trim();
      const fontSize = compact ? 11.5 : 11;
      const padX = 10;
      const boxW = showLabels && labelText ? estimatePinLabelWidth(labelText, fontSize, padX) : 0;
      const boxX = +(node.x - boxW / 2).toFixed(1);
      const labelMarkup = (showLabels && labelText)
        ? `<rect class="pin-label-bg" x="${boxX}" y="${node.y + 18}" width="${boxW}" height="22" rx="8" fill="rgba(8,12,33,0.88)" stroke="rgba(148,163,255,0.32)" stroke-width="1"/><text class="pin-label-text" x="${node.x}" y="${node.y + 33}" text-anchor="middle" fill="#f8fafc" font-size="${fontSize}" font-weight="700">${escapeHtml(labelText)}</text>`
        : '';

      return `
        <g class="map-node-pin" data-map-node="${escapeHtml(node.id)}" style="opacity:${opacity}">
          <title>${escapeHtml(node.name || node.shortName)}</title>
          ${(isStart || isSelected) ? `<circle cx="${node.x}" cy="${node.y}" r="22" fill="none" stroke="${fill}" stroke-width="2" stroke-opacity="0.65"/>` : ''}
          <circle cx="${node.x}" cy="${node.y}" r="${radius}" fill="${fill}" stroke="#ffffff" stroke-width="2.5"/>
          ${labelMarkup}
        </g>
      `;
    }).join('');

    svgEl.innerHTML = buildSvgBackground(options.mode, dataset, Boolean(compact)) + edgesMarkup + waypointsMarkup + routeMarkup + nodesMarkup;
    fitPinLabelBoxes(svgEl, 10);
  }

  function renderHomeMiniMap() {
    const miniSvg = document.getElementById('home-mini-map');
    const dataset = getActiveMapDataset('venue');
    const startId = (dataset.nodes && dataset.nodes[0] && dataset.nodes[0].id) || dataset.defaultFrom || '';
    const endId = (dataset.nodes && dataset.nodes[1] && dataset.nodes[1].id) || startId;
    const { path } = findShortestPath(dataset, startId, endId);
    renderSvgMap(miniSvg, dataset, {
      mode: 'venue', path, filterCat: 'all', fromId: startId, toId: endId, selectedId: endId, compact: true, showLabels: dataset.showPinLabels !== false
    });
  }

  function populateRouteSelects() {
    const fromSel = document.getElementById('route-from');
    const toSel = document.getElementById('route-to');
    const dataset = getActiveMapDataset(state.mapMode);
    if (!fromSel || !toSel || !dataset) return;

    const nodesList = Array.isArray(dataset.nodes) ? dataset.nodes : [];
    if (!nodesList.length) {
      const emptyOpt = '<option value="">No wayfinding pins yet</option>';
      fromSel.innerHTML = emptyOpt;
      toSel.innerHTML = emptyOpt;
      state.fromId = '';
      state.toId = '';
      state.selectedNodeId = '';
      return;
    }

    const optionsHtml = nodesList.map((n) => `<option value="${escapeHtml(n.id)}">${escapeHtml(n.name)}</option>`).join('');
    fromSel.innerHTML = optionsHtml;
    toSel.innerHTML = optionsHtml;

    const firstId = (nodesList[0] && nodesList[0].id) || dataset.defaultFrom || '';
    const secondId = (nodesList[1] && nodesList[1].id) || firstId;
    if (!nodesList.some((n) => n.id === state.fromId)) state.fromId = firstId;
    if (!nodesList.some((n) => n.id === state.toId)) state.toId = secondId;
    if (!nodesList.some((n) => n.id === state.selectedNodeId)) state.selectedNodeId = state.toId;

    fromSel.value = state.fromId;
    toSel.value = state.toId;
  }

  function renderMapWorkspace() {
    const svgCtrl = document.getElementById('svg-map-controls');
    const svgWs = document.getElementById('svg-maps-workspace');
    const gmapsWs = document.getElementById('gmaps-workspace');
    const isGmaps = state.mapMode === 'gmaps';

    if (svgCtrl) svgCtrl.classList.toggle('hidden', isGmaps);
    if (svgWs) svgWs.classList.toggle('hidden', isGmaps);
    if (gmapsWs) gmapsWs.classList.toggle('hidden', !isGmaps);

    if (isGmaps) {
      const gIframe = document.getElementById('gmaps-iframe');
      if (gIframe && (!gIframe.getAttribute('src') || gIframe.getAttribute('src') === 'about:blank')) {
        gIframe.src = gIframe.dataset.defaultSrc || 'https://www.google.com/maps?q=7.0083,125.0894&z=16&output=embed';
      }
      if (window.RSTFFeatures?.renderGoogleMapsSpots) window.RSTFFeatures.renderGoogleMapsSpots();
      return;
    }

    const dataset = getActiveMapDataset(state.mapMode);
    const svgEl = document.getElementById('map-svg');
    populateRouteSelects();

    const route = findShortestPath(dataset, state.fromId, state.toId);
    renderSvgMap(svgEl, dataset, {
      mode: state.mapMode, path: route.path, filterCat: state.mapCat, fromId: state.fromId, toId: state.toId, selectedId: state.selectedNodeId, compact: false, showLabels: dataset.showPinLabels !== false
    });
    applyMapTransform();
    renderMapDetailsPanel(dataset, route);
  }

  function renderMapDetailsPanel(dataset, route) {
    const detailsEl = document.getElementById('map-selected-details');
    const dirList = document.getElementById('map-directory-list');
    if (!detailsEl || !dirList) return;

    const nodesList = Array.isArray(dataset.nodes) ? dataset.nodes : [];
    const waypointsList = Array.isArray(dataset.waypoints) ? dataset.waypoints : [];
    const selected = nodesList.find((n) => n.id === state.selectedNodeId) || nodesList[0];
    if (!selected) {
      const mapTitle = dataset.title || (state.mapMode === 'city' ? 'Kidapawan City Host & Transit Hub' : 'Venue Grounds');
      const fallbackMapsUrl = 'https://www.google.com/maps/search/?api=1&query=Kidapawan+City+Cotabato';
      detailsEl.innerHTML = `
        <div>
          <span class="eyebrow-tag">Map Overview</span>
          <h2 style="font-size:1.12rem;margin-bottom:4px">${escapeHtml(mapTitle)}</h2>
          <p style="font-size:0.82rem;color:var(--text-secondary)">Custom map layout is active. Wayfinding pins and turn-by-turn routes will appear here once pins are placed on this map.</p>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px">
          <a href="${fallbackMapsUrl}" target="_blank" rel="noopener noreferrer" class="btn-ghost-sm">Open Google Maps ↗</a>
        </div>
      `;
      dirList.innerHTML = '<p style="font-size:0.78rem;color:var(--text-muted);padding:4px 2px">No wayfinding pins placed on this map yet.</p>';
      return;
    }

    const pointById = {};
    [...nodesList, ...waypointsList].forEach((p) => { pointById[p.id] = p; });

    let routeBlock = '';
    if (state.fromId && state.toId && state.fromId !== state.toId && route.path.length > 1) {
      const mins = Math.max(1, Math.round(route.distance / (state.mapMode === 'venue' ? 70 : 320)));
      const unit = state.mapMode === 'venue' ? 'm walk' : 'm transit/walk';
      const steps = route.path.map((id, idx) => {
        const pt = pointById[id];
        const label = pt.name || pt.label;
        if (idx === 0) return `Start at <strong>${escapeHtml(label)}</strong>`;
        if (idx === route.path.length - 1) return `Arrive at <strong>${escapeHtml(label)}</strong>`;
        return `Pass via ${escapeHtml(label)}`;
      });

      routeBlock = `
        <div class="route-summary-box">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <strong style="color:#e0f2fe;font-size:0.86rem">Shortest Route Ready</strong>
            <span style="font-size:0.78rem;font-weight:800;color:#fde68a">${route.distance} ${unit} (~${mins} min)</span>
          </div>
          <ol class="route-steps-list">${steps.map((s) => `<li>${s}</li>`).join('')}</ol>
        </div>`;
    }

    const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(selected.googleMapsQuery || selected.name)}`;

    detailsEl.innerHTML = `
      <div>
        <span class="eyebrow-tag">${escapeHtml(selected.zone)} · ${escapeHtml(selected.hours)}</span>
        <h2 style="font-size:1.12rem;margin-bottom:4px">${escapeHtml(selected.name)}</h2>
        <p style="font-size:0.82rem;color:var(--text-secondary)">${escapeHtml(selected.description)}</p>
        <p style="font-size:0.76rem;color:#6ee7b7;margin-top:6px">♿ ${escapeHtml(selected.accessibility)}</p>
      </div>
      ${routeBlock}
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px">
        <button type="button" class="btn-primary" style="padding:8px 12px;font-size:0.78rem" data-set-dest="${escapeHtml(selected.id)}">Route Here</button>
        <button type="button" class="btn-ghost-sm" data-set-start="${escapeHtml(selected.id)}">Set as Start</button>
        <a href="${mapsUrl}" target="_blank" rel="noopener noreferrer" class="btn-ghost-sm">Open Google Maps ↗</a>
      </div>
    `;

    dirList.innerHTML = dataset.nodes
      .filter((n) => state.mapCat === 'all' || n.category === state.mapCat)
      .map((n) => `
        <button type="button" class="directory-item ${n.id === state.selectedNodeId ? 'active' : ''}" data-select-node="${escapeHtml(n.id)}">
          <span>${escapeHtml(n.shortName)}</span>
          <span style="font-size:0.7rem;color:var(--text-muted)">${escapeHtml(n.zone)}</span>
        </button>
      `).join('');
  }

  function applyMapTransform() {
    const svgEl = document.getElementById('map-svg');
    if (svgEl) svgEl.style.transform = `translate(${state.mapPanX}px, ${state.mapPanY}px) scale(${state.mapZoom})`;
  }

  function locateOnMap(venueId, mode) {
    let targetMode = mode || 'venue';
    const cleanId = String(venueId || '').trim();
    if (cleanId) {
      const primaryDs = getActiveMapDataset(targetMode);
      const foundInPrimary = primaryDs && Array.isArray(primaryDs.nodes) && primaryDs.nodes.some((n) => n.id === cleanId);
      if (!foundInPrimary) {
        const altMode = targetMode === 'city' ? 'venue' : 'city';
        const altDs = getActiveMapDataset(altMode);
        if (altDs && Array.isArray(altDs.nodes) && altDs.nodes.some((n) => n.id === cleanId)) {
          targetMode = altMode;
        }
      }
    }
    state.mapMode = targetMode;
    document.querySelectorAll('[data-map-mode]').forEach((b) => {
      b.classList.toggle('active', b.dataset.mapMode === targetMode);
    });
    const dataset = getActiveMapDataset(targetMode);
    if (dataset) {
      const matchedNode = cleanId && Array.isArray(dataset.nodes) ? dataset.nodes.find((n) => n.id === cleanId) : null;
      state.userChangedRoute = Boolean(matchedNode);
      const firstId = (dataset.nodes[0] && dataset.nodes[0].id) || dataset.defaultFrom || '';
      const defaultDest = (dataset.nodes[1] && dataset.nodes[1].id) || firstId;
      state.fromId = firstId;
      state.toId = (matchedNode && matchedNode.id) || defaultDest;
      state.selectedNodeId = (matchedNode && matchedNode.id) || defaultDest;
    }
    state.mapZoom = 1;
    state.mapPanX = 0;
    state.mapPanY = 0;
    navigateTo('maps');
    renderMapWorkspace();
    if (dataset && cleanId) {
      const matched = dataset.nodes.find((n) => n.id === cleanId);
      showToast(matched ? `Mapped route to ${matched.shortName || matched.name}` : 'Opened map view (pin not linked yet)');
    }
  }

  // ============================================================================
  // MODALS (Exhibit Detail, Photo Lightbox, Profile)
  // ============================================================================
  function openModal(id) {
    document.getElementById(id)?.classList.remove('hidden');
  }

  function closeModal(id) {
    document.getElementById(id)?.classList.add('hidden');
  }

  function getExhibitRatingStats(ex) {
    const count = Math.max(0, Math.round(Number(ex && ex.ratingCount) || 0));
    const sum = Math.max(0, Number(ex && ex.ratingSum) || 0);
    const avg = count > 0
      ? Number((sum / count).toFixed(2))
      : Math.max(0, Math.min(5, Number(ex && ex.ratingAvg) || 0));
    return { sum, count, avg };
  }

  function getUserExhibitRatingKey(exhibitId) {
    const actor = String((state.profile && state.profile.email) || '').trim().toLowerCase() ||
      String((state.profile && state.profile.id) || '').trim();
    return actor ? `${actor}::${exhibitId}` : '';
  }

  function getMyExhibitRating(exhibitId) {
    if (!isLoggedInUser()) return 0;
    const key = getUserExhibitRatingKey(exhibitId);
    return key ? (Number(state.userExhibitRatings[key]) || 0) : 0;
  }

  function setMyExhibitRating(exhibitId, rating) {
    const key = getUserExhibitRatingKey(exhibitId);
    if (!key) return;
    if (rating >= 1 && rating <= 5) {
      state.userExhibitRatings[key] = rating;
    } else {
      delete state.userExhibitRatings[key];
    }
    safeSave(STORAGE_KEYS.EXHIBIT_RATINGS, state.userExhibitRatings);
  }

  function refreshAllExhibitRatingWidgets() {
    document.querySelectorAll('[data-exhibit-rating-box]').forEach((box) => {
      const exhibitId = box.getAttribute('data-exhibit-rating-box');
      const ex = state.exhibits.find((e) => e.id === exhibitId);
      if (!ex) return;
      const isCompact = box.classList.contains('compact');
      box.outerHTML = buildExhibitRatingMarkup(ex, isCompact);
    });
  }

  function buildExhibitRatingMarkup(ex, compact) {
    const { count, avg } = getExhibitRatingStats(ex);
    const rounded = Math.round(avg);
    const loggedIn = isLoggedInUser();
    const myRating = loggedIn ? getMyExhibitRating(ex.id) : 0;
    const heartSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>';
    const heartsHtml = [5, 4, 3, 2, 1].map((val) => {
      const isFilled = count > 0 && val <= rounded;
      const isMine = myRating > 0 && val <= myRating;
      const btnTitle = loggedIn ? `Rate ${val} heart${val > 1 ? 's' : ''}` : 'Sign in to rate this exhibit';
      return `<button type="button" class="exhibit-heart-btn${isFilled ? ' filled' : ''}${isMine ? ' mine' : ''}" data-rate-exhibit="${escapeHtml(ex.id)}" data-rate-value="${val}" aria-label="Rate ${val} out of 5 hearts" title="${btnTitle}">${heartSvg}</button>`;
    }).join('');

    const summaryText = count > 0
      ? `<strong class="exhibit-rating-avg">${avg.toFixed(1)}</strong> <span class="exhibit-rating-count">(${count} ${count === 1 ? 'rating' : 'ratings'})</span>`
      : `<span class="exhibit-rating-count">No ratings yet</span>`;

    const myBadge = !loggedIn
      ? `<button type="button" class="exhibit-rate-login-btn" data-open-rating-auth="1">${compact ? 'Sign in to rate' : 'Sign in to rate this exhibit'}</button>`
      : (myRating > 0
        ? `<span class="exhibit-my-rating">Your rating: ${myRating}♥</span>`
        : `<span class="exhibit-rate-hint">${compact ? 'Tap a heart to rate' : 'Tap a heart to rate this exhibit'}</span>`);

    return `
      <div class="exhibit-rating-box${compact ? ' compact' : ''}${!loggedIn ? ' locked' : ''}" data-exhibit-rating-box="${escapeHtml(ex.id)}">
        <div class="exhibit-rating-top">
          <div class="exhibit-hearts-row" role="group" aria-label="Rate ${escapeHtml(ex.title)}">${heartsHtml}</div>
          <div class="exhibit-rating-meta">${summaryText}</div>
        </div>
        <div class="exhibit-rating-sub">${myBadge}</div>
      </div>
    `;
  }

  async function rateExhibit(exhibitId, heartValue) {
    if (!isLoggedInUser()) {
      showToast('Please sign in or register an account first to rate exhibits.');
      if (window.RSTFFeatures?.openAuthModal) window.RSTFFeatures.openAuthModal('login');
      else openModal('modal-auth');
      return;
    }

    const ex = state.exhibits.find((e) => e.id === exhibitId);
    const rating = Math.round(Number(heartValue));
    if (!ex || !(rating >= 1 && rating <= 5)) return;

    const prevRating = getMyExhibitRating(exhibitId);
    if (prevRating === rating) {
      showToast(`You already rated this exhibit ${rating}♥.`);
      return;
    }

    const cur = getExhibitRatingStats(ex);
    let nextCount;
    let nextSum;
    if (prevRating >= 1 && prevRating <= 5 && cur.count > 0) {
      nextCount = cur.count;
      nextSum = Math.min(nextCount * 5, Math.max(nextCount, cur.sum - prevRating + rating));
    } else {
      nextCount = cur.count + 1;
      nextSum = Math.min(nextCount * 5, Math.max(nextCount, cur.sum + rating));
    }

    ex.ratingSum = nextSum;
    ex.ratingCount = nextCount;
    ex.ratingAvg = Number((nextSum / nextCount).toFixed(2));

    setMyExhibitRating(exhibitId, rating);

    // Refresh all visible rating widgets for this exhibit (cards + modal)
    document.querySelectorAll(`[data-exhibit-rating-box="${CSS.escape(exhibitId)}"]`).forEach((box) => {
      const isCompact = box.classList.contains('compact');
      box.outerHTML = buildExhibitRatingMarkup(ex, isCompact);
    });

    showToast(prevRating
      ? `Updated your rating to ${rating}♥ · Average: ${ex.ratingAvg.toFixed(1)} (${ex.ratingCount})`
      : `Thanks for rating ${rating}♥! Average: ${ex.ratingAvg.toFixed(1)} (${ex.ratingCount})`);

    const res = await postToGas({
      action: 'rateExhibit',
      id: exhibitId,
      rating,
      previousRating: prevRating,
      userId: state.profile.id || '',
      email: state.profile.email || ''
    });
    if (res && res.ok) {
      ex.ratingSum = Number(res.ratingSum) || ex.ratingSum;
      ex.ratingCount = Number(res.ratingCount) || ex.ratingCount;
      ex.ratingAvg = Number(res.ratingAvg) || ex.ratingAvg;
      document.querySelectorAll(`[data-exhibit-rating-box="${CSS.escape(exhibitId)}"]`).forEach((box) => {
        const isCompact = box.classList.contains('compact');
        box.outerHTML = buildExhibitRatingMarkup(ex, isCompact);
      });
    } else if (res && res.ok === false) {
      ex.ratingSum = cur.sum;
      ex.ratingCount = cur.count;
      ex.ratingAvg = cur.avg;
      setMyExhibitRating(exhibitId, prevRating);
      document.querySelectorAll(`[data-exhibit-rating-box="${CSS.escape(exhibitId)}"]`).forEach((box) => {
        const isCompact = box.classList.contains('compact');
        box.outerHTML = buildExhibitRatingMarkup(ex, isCompact);
      });
      showToast(res.error || 'Please sign in with a registered account to rate exhibits.');
      if (res.code === 'AUTH_REQUIRED') {
        if (window.RSTFFeatures?.openAuthModal) window.RSTFFeatures.openAuthModal('login');
        else openModal('modal-auth');
      }
    }
  }

  function openExhibitModal(exhibitId) {
    const ex = state.exhibits.find((e) => e.id === exhibitId);
    const body = document.getElementById('modal-detail-body');
    if (!ex || !body) return;
    const ownEntry = canSubmitExhibit() && isOwnExhibit(ex);

    body.innerHTML = `
      ${ex.imageUrl ? `<img src="${escapeHtml(ex.imageUrl)}" alt="${escapeHtml(ex.title)}" class="exhibit-photo-thumb" style="margin-bottom:12px" />` : ''}
      <span class="eyebrow-tag">${escapeHtml(ex.category)} · ${escapeHtml(ex.booth)}</span>
      <h2 id="modal-detail-title" style="font-size:1.3rem;margin-bottom:10px">${escapeHtml(ex.title)}</h2>
      <p style="font-size:0.88rem;color:var(--text-secondary);line-height:1.6;margin-bottom:14px">
        ${escapeHtml(ex.summary)}
      </p>
      ${buildExhibitRatingMarkup(ex, false)}
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:14px">
        ${ownEntry ? `<button type="button" class="btn-amber" data-modal-edit-exhibit="${escapeHtml(ex.id)}">✎ Edit My Exhibit</button>` : ''}
        <button type="button" class="btn-ghost" data-modal-discuss="${escapeHtml(ex.title)}">Ask in #Exhibits Chat</button>
        ${ex.abstractUrl ? `<a href="${escapeHtml(ex.abstractUrl)}" target="_blank" rel="noopener noreferrer" class="btn-ghost">View Abstract PDF ↗</a>` : ''}
      </div>
    `;
    openModal('modal-detail');
  }

  function openGalleryLightbox(galleryId) {
    const g = state.gallery.find((item) => item.id === galleryId);
    const body = document.getElementById('modal-detail-body');
    if (!g || !body) return;

    body.innerHTML = `
      <span class="eyebrow-tag">${escapeHtml((g.category || 'gallery').toUpperCase())} · Official RSTF Gallery</span>
      <h2 id="modal-detail-title" style="font-size:1.2rem;margin-bottom:10px">${escapeHtml(g.title)}</h2>
      <img src="${escapeHtml(g.imageUrl)}" alt="${escapeHtml(g.title)}" style="width:100%;border-radius:14px;border:1px solid var(--border-glass);margin-bottom:10px" />
      <p style="font-size:0.86rem;color:var(--text-secondary);margin-bottom:8px">${escapeHtml(g.caption || '')}</p>
      <p style="font-size:0.74rem;color:var(--text-muted)">Uploaded by ${escapeHtml(g.uploadedBy || 'RSTF Admin')} · ${escapeHtml(g.uploadedAt || '')}</p>
    `;
    openModal('modal-detail');
  }

  function getAvatarMarkup(avatarUrl, authorName, className, isBot, botColor) {
    if (isBot) {
      return `<img src="${escapeHtml(MYNA_AVATAR)}" alt="${escapeHtml(authorName || 'Myna AI')}" class="${className} bot-myna-avatar" />`;
    }
    const cleanUrl = String(avatarUrl || '').trim();
    const resolved = cleanUrl ? resolveSafeAssetUrl(cleanUrl, '') : '';
    if (resolved) {
      return `<img src="${escapeHtml(resolved)}" alt="${escapeHtml(authorName)}" class="${className}" onerror="this.onerror=null;this.src='${escapeHtml(FALLBACK_LOGO)}';this.classList.add('avatar-grayscale')" />`;
    }
    return `<img src="${escapeHtml(FALLBACK_LOGO)}" alt="${escapeHtml(authorName)}" class="${className} avatar-grayscale" />`;
  }

  function isLoggedInUser() {
    return Boolean(state.profile && state.profile.verified && state.profile.email);
  }

  function canSubmitExhibit() {
    if (!isLoggedInUser()) return false;
    const badge = String(state.profile.badge || '').trim();
    return badge === 'Coach' || badge === 'Student Participant';
  }

  function hasSubmittedExhibit() {
    if (!isLoggedInUser()) return false;
    if (Array.isArray(state.myExhibits) && state.myExhibits.length > 0) return true;
    const email = String(state.profile.email || '').trim().toLowerCase();
    return Boolean(email && state.exhibits.some((ex) => String(ex.submittedByEmail || '').trim().toLowerCase() === email));
  }

  function canSubmitNewExhibit() {
    return canSubmitExhibit() && !hasSubmittedExhibit();
  }

  function isOwnExhibit(ex) {
    if (!ex || !isLoggedInUser()) return false;
    if (Array.isArray(state.myExhibits) && state.myExhibits.some((m) => m.id === ex.id)) return true;
    const email = String(state.profile.email || '').trim().toLowerCase();
    return Boolean(email && String(ex.submittedByEmail || '').trim().toLowerCase() === email);
  }

  function isAttendanceEnabled() {
    return state.settings.attendanceEnabled !== false && String(state.settings.attendanceEnabled).toLowerCase() !== 'false';
  }

  function isRaffleEnabled() {
    return state.settings.raffleEnabled !== false && String(state.settings.raffleEnabled).toLowerCase() !== 'false';
  }

  function syncProfileUI() {
    const p = state.profile;
    const loggedIn = isLoggedInUser();
    const headerInit = document.getElementById('header-avatar-initials');
    const headerName = document.getElementById('header-profile-name');
    const chatLabel = document.getElementById('chat-identity-label');

    if (headerInit) {
      if (p.avatarUrl) {
        headerInit.innerHTML = `<img src="${escapeHtml(resolveSafeAssetUrl(p.avatarUrl, FALLBACK_LOGO))}" alt="" class="avatar-circle-img" />`;
      } else {
        headerInit.innerHTML = `<img src="${escapeHtml(FALLBACK_LOGO)}" alt="" class="avatar-circle-img avatar-grayscale" />`;
      }
      headerInit.style.background = 'transparent';
    }

    if (headerName) headerName.textContent = loggedIn ? p.name.split(' ')[0] : 'Sign In';

    const badgeDisplay = normalizeRoleLabel(p.badge === 'Other' && p.otherRole ? p.otherRole : (p.badge || p.role || 'Guest'));
    if (chatLabel) {
      chatLabel.textContent = loggedIn
        ? `${p.name} · ${badgeDisplay} (${p.division})`
        : 'Sign in or register to chat';
    }

    const allowNewSubmit = canSubmitNewExhibit();
    const canEditOwn = canSubmitExhibit() && hasSubmittedExhibit();
    document.getElementById('btn-hero-submit-exhibit')?.classList.toggle('hidden', !allowNewSubmit);
    document.getElementById('btn-open-submit-exhibit')?.classList.toggle('hidden', !allowNewSubmit);
    document.getElementById('btn-hero-edit-exhibit')?.classList.toggle('hidden', !canEditOwn);
    document.getElementById('btn-open-edit-exhibit')?.classList.toggle('hidden', !canEditOwn);
    const attendanceAllowed = loggedIn && isAttendanceEnabled();
    document.getElementById('btn-header-checkin')?.classList.toggle('hidden', !attendanceAllowed);
    document.getElementById('btn-sidebar-checkin')?.classList.toggle('hidden', !attendanceAllowed);

    const raffleBtn = document.getElementById('btn-sidebar-raffle');
    const raffleBadge = document.getElementById('sidebar-raffle-badge');
    const rs = state.raffleStatus;
    const hasBothDays = Boolean(
      rs &&
      rs.completeAttendance === true &&
      Array.isArray(rs.attendanceDays) &&
      rs.attendanceDays.includes('day1') &&
      rs.attendanceDays.includes('day2')
    );
    const raffleUnlocked = Boolean(loggedIn && isRaffleEnabled() && hasBothDays && rs.raffleUnlocked === true && rs.raffleEnabled !== false);
    if (raffleBtn) raffleBtn.classList.toggle('hidden', !raffleUnlocked);
    if (raffleBadge && raffleUnlocked) {
      if (rs.hasSpun) {
        raffleBadge.textContent = rs.entry && rs.entry.won ? 'Won!' : 'Done';
      } else {
        raffleBadge.textContent = '1 Spin';
      }
    }

    renderChatChannels();
    refreshAllExhibitRatingWidgets();
  }

  async function downloadProfileIdCardAsPng() {
    const p = state.profile || {};
    const W = 640;
    const H = 1015;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isCanvasSafe = (img) => {
      if (!img || !img.naturalWidth) return false;
      try {
        const test = document.createElement('canvas');
        test.width = 1;
        test.height = 1;
        const tctx = test.getContext('2d');
        tctx.drawImage(img, 0, 0, 1, 1);
        test.toDataURL('image/png');
        return true;
      } catch (_) {
        return false;
      }
    };

    const loadCleanImg = async (src) => {
      if (!src) return null;
      const tryLoad = (url, useCors) => new Promise((resolve) => {
        const img = new Image();
        if (useCors) img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = url;
      });

      if (src.startsWith('data:')) {
        const img = await tryLoad(src, false);
        return isCanvasSafe(img) ? img : null;
      }

      const isRemote = /^https?:/i.test(src) && (!window.location.origin || !src.startsWith(window.location.origin));
      if (isRemote) {
        const sep = src.includes('?') ? '&' : '?';
        const corsImg = await tryLoad(`${src}${sep}_idcors=1`, true);
        if (isCanvasSafe(corsImg)) return corsImg;
        try {
          const resp = await fetch(src, { mode: 'cors' });
          if (resp.ok) {
            const blob = await resp.blob();
            const objUrl = URL.createObjectURL(blob);
            const blobImg = await tryLoad(objUrl, false);
            URL.revokeObjectURL(objUrl);
            if (isCanvasSafe(blobImg)) return blobImg;
          }
        } catch (_) {}
        if (state.apiUrl && typeof postToGas === 'function') {
          try {
            const proxied = await postToGas({ action: 'getImageDataUrl', url: src });
            if (proxied && proxied.ok && proxied.dataUrl) {
              const pImg = await tryLoad(proxied.dataUrl, false);
              if (isCanvasSafe(pImg)) return pImg;
            }
          } catch (_) {}
        }
        return null;
      }

      const localImg = await tryLoad(src, false);
      return isCanvasSafe(localImg) ? localImg : null;
    };

    const drawCover = (img, dx, dy, dw, dh) => {
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      const scale = Math.max(dw / iw, dh / ih);
      const sw = dw / scale;
      const sh = dh / scale;
      const sx = (iw - sw) / 2;
      const sy = (ih - sh) / 2;
      ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
    };

    const logoSrc = resolveSafeAssetUrl(state.settings.logoUrl, FALLBACK_LOGO);
    const sigSrc = state.settings && state.settings.focalSignatureUrl ? resolveSafeAssetUrl(state.settings.focalSignatureUrl, '') : '';
    const photoSrc = p.avatarUrl ? resolveSafeAssetUrl(p.avatarUrl, logoSrc) : logoSrc;

    const [logoImg, mascotImg, photoImg, sigImg] = await Promise.all([
      loadCleanImg(logoSrc),
      loadCleanImg('./mascot/Myna_Main_Page.webp'),
      loadCleanImg(photoSrc),
      loadCleanImg(sigSrc)
    ]);

    // Card white background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    // Header background (#0a1026) clipped strictly to headerH
    const headerH = 224;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, headerH);
    ctx.clip();
    ctx.fillStyle = '#0a1026';
    ctx.fillRect(0, 0, W, headerH);

    // T'boli / Bagobo double-diamond + center gold dot weave (matches CSS --weave-pattern)
    const weaveTile = 80;
    const wScale = weaveTile / 64;
    for (let x = 0; x < W + weaveTile; x += weaveTile) {
      for (let y = 0; y < headerH + weaveTile; y += weaveTile) {
        // Outer violet diamond
        ctx.strokeStyle = 'rgba(139, 92, 246, 0.16)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(x + 32 * wScale, y + 4 * wScale);
        ctx.lineTo(x + 60 * wScale, y + 32 * wScale);
        ctx.lineTo(x + 32 * wScale, y + 60 * wScale);
        ctx.lineTo(x + 4 * wScale, y + 32 * wScale);
        ctx.closePath();
        ctx.stroke();

        // Inner amber/gold diamond
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.12)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x + 32 * wScale, y + 14 * wScale);
        ctx.lineTo(x + 50 * wScale, y + 32 * wScale);
        ctx.lineTo(x + 32 * wScale, y + 50 * wScale);
        ctx.lineTo(x + 14 * wScale, y + 32 * wScale);
        ctx.closePath();
        ctx.stroke();

        // Center gold dot
        ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
        ctx.beginPath();
        ctx.arc(x + 32 * wScale, y + 32 * wScale, 2.5 * wScale, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Gold bottom border of header
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, headerH - 4, W, 4);

    // Department of Education top text
    ctx.fillStyle = '#fde68a';
    ctx.font = '700 15px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DEPARTMENT OF EDUCATION', W / 2, 30);

    // Official Seal (left) with white ring
    if (logoImg) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(84, 126, 50, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.clip();
      drawCover(logoImg, 34, 76, 100, 100);
      ctx.restore();
    }

    // Mascot (right)
    if (mascotImg) {
      const mw = 104;
      const mh = 104;
      const aspect = (mascotImg.naturalWidth || 1) / (mascotImg.naturalHeight || 1);
      const rw = aspect >= 1 ? mw : mh * aspect;
      const rh = aspect >= 1 ? mw / aspect : mh;
      ctx.drawImage(mascotImg, W - 84 - rw / 2, 126 - rh / 2, rw, rh);
    }

    // Gold lines flanking 2026
    const gradL = ctx.createLinearGradient(W / 2 - 86, 0, W / 2 - 34, 0);
    gradL.addColorStop(0, 'rgba(245,158,11,0)');
    gradL.addColorStop(1, '#f59e0b');
    ctx.fillStyle = gradL;
    ctx.fillRect(W / 2 - 86, 65, 50, 2.5);
    const gradR = ctx.createLinearGradient(W / 2 + 36, 0, W / 2 + 86, 0);
    gradR.addColorStop(0, '#f59e0b');
    gradR.addColorStop(1, 'rgba(245,158,11,0)');
    ctx.fillStyle = gradR;
    ctx.fillRect(W / 2 + 36, 65, 50, 2.5);

    // 2026 + RSTF + Titles (center)
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 18px "Outfit", Arial, sans-serif';
    ctx.fillText('2026', W / 2, 72);

    const letters = [
      { ch: 'R', color: '#c4b5fd' },
      { ch: 'S', color: '#38bdf8' },
      { ch: 'T', color: '#fb923c' },
      { ch: 'F', color: '#4ade80' }
    ];
    ctx.font = '900 46px "Outfit", Arial, sans-serif';
    const startX = W / 2 - 54;
    letters.forEach((l, i) => {
      ctx.fillStyle = l.color;
      ctx.fillText(l.ch, startX + i * 36, 120);
    });

    ctx.fillStyle = '#f8fafc';
    ctx.font = '600 13px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText('Regional Science and Technology Fair', W / 2, 144);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 14px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText('SOCCSKSARGEN · REGION XII', W / 2, 168);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '600 13px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText('December 12-13, 2026', W / 2, 190);

    // Step-and-repeat watermark in body
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, headerH, W, H - headerH - 54);
    ctx.clip();
    ctx.globalAlpha = 0.085;
    ctx.translate(W / 2, H / 2);
    ctx.rotate((-22 * Math.PI) / 180);
    for (let wx = -520; wx <= 520; wx += 110) {
      for (let wy = -620; wy <= 620; wy += 64) {
        if (logoImg) {
          ctx.drawImage(logoImg, wx, wy, 24, 24);
        }
        ctx.fillStyle = '#0f172a';
        ctx.font = '800 9px "Outfit", Arial, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('2026', wx + 28, wy + 10);
        ctx.font = '900 13px "Outfit", Arial, sans-serif';
        ctx.fillStyle = '#8b5cf6'; ctx.fillText('R', wx + 28, wy + 23);
        ctx.fillStyle = '#0284c7'; ctx.fillText('S', wx + 38, wy + 23);
        ctx.fillStyle = '#ea580c'; ctx.fillText('T', wx + 47, wy + 23);
        ctx.fillStyle = '#16a34a'; ctx.fillText('F', wx + 56, wy + 23);
      }
    }
    ctx.restore();

    // User Photo
    const photoSize = 216;
    const photoX = (W - photoSize) / 2;
    const photoY = 258;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(photoX, photoY, photoSize, photoSize, 22);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.clip();
    if (photoImg) {
      drawCover(photoImg, photoX, photoY, photoSize, photoSize);
    } else if (logoImg) {
      drawCover(logoImg, photoX, photoY, photoSize, photoSize);
    }
    ctx.restore();
    ctx.beginPath();
    ctx.roundRect(photoX, photoY, photoSize, photoSize, 22);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#0a1026';
    ctx.stroke();

    // Name & Role
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0f172a';
    ctx.font = '800 30px "Outfit", Arial, sans-serif';
    ctx.fillText(p.name || 'Delegate', W / 2, 518, W - 60);

    const badgeText = normalizeRoleLabel(p.badge === 'Other' && p.otherRole ? p.otherRole : (p.badge || 'Guest'));
    ctx.font = '700 17px "Plus Jakarta Sans", Arial, sans-serif';
    const maxPillTextW = W - 104;
    const pillW = Math.min(W - 60, Math.min(ctx.measureText(badgeText.toUpperCase()).width, maxPillTextW) + 44);
    ctx.fillStyle = '#eff6ff';
    ctx.strokeStyle = '#bfdbfe';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect((W - pillW) / 2, 534, pillW, 36, 18);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1d4ed8';
    ctx.fillText(badgeText.toUpperCase(), W / 2, 558, maxPillTextW);

    let nextY = 594;
    if (p.badge === 'Student Participant' && p.studentCategory) {
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 15px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(p.studentCategory, W / 2, nextY, W - 60);
      nextY += 26;
    }

    // Dashed divider
    ctx.save();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(42, nextY + 6);
    ctx.lineTo(W - 42, nextY + 6);
    ctx.stroke();
    ctx.restore();
    nextY += 24;

    // SDO & School
    ctx.fillStyle = '#64748b';
    ctx.font = '700 13px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText('SDO / DIVISION', W / 2, nextY + 8);
    ctx.fillStyle = '#0f172a';
    ctx.font = '700 19px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(p.division || 'Region XII', W / 2, nextY + 32, W - 60);

    if (p.school) {
      ctx.fillStyle = '#64748b';
      ctx.font = '700 13px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText('SCHOOL / OFFICE', W / 2, nextY + 64);
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 18px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(p.school, W / 2, nextY + 88, W - 60);
    }

    // Focal Person Signature (enlarged underlay aligned close to name) + Name + Title
    const focalName = (state.settings && state.settings.focalPersonName) || 'DANTLY A. VILLANUEVA, EdD';
    const focalTitle = (state.settings && state.settings.focalPersonTitle) || 'RSTF Focal Person';
    if (sigImg) {
      const sw = 420;
      const sh = 155;
      const sAspect = (sigImg.naturalWidth || 1) / (sigImg.naturalHeight || 1);
      const rw = sAspect >= sw / sh ? sw : sh * sAspect;
      const rh = sAspect >= sw / sh ? sw / sAspect : sh;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, H - 52);
      ctx.clip();
      ctx.globalAlpha = 0.92;
      ctx.globalCompositeOperation = 'multiply';
      ctx.drawImage(sigImg, W / 2 - rw / 2, H - 42 - rh, rw, rh);
      ctx.restore();
    }
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.lineWidth = 4;
    ctx.font = '800 17px "Outfit", Arial, sans-serif';
    ctx.strokeText(focalName, W / 2, H - 96);
    ctx.fillStyle = '#0f172a';
    ctx.fillText(focalName, W / 2, H - 96);
    ctx.font = '600 14px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.lineWidth = 3;
    ctx.strokeText(focalTitle, W / 2, H - 76);
    ctx.fillStyle = '#475569';
    ctx.fillText(focalTitle, W / 2, H - 76);
    ctx.restore();

    // Footer bar
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, H - 52, W, 52);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, H - 52, W, 2);
    ctx.fillStyle = '#475569';
    ctx.font = '700 13px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('OFFICIAL DELEGATE PASS', 24, H - 20);
    ctx.textAlign = 'right';
    ctx.fillText('KIDAPAWAN CITY', W - 24, H - 20);

    try {
      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `2026_RSTF_ID_${String(p.name || 'Delegate').replace(/[^A-Za-z0-9_-]+/g, '_')}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      link.remove();
      showToast('ID Card downloaded as PNG!');
    } catch (_) {
      showToast('Could not export PNG image. Please try again on the live web app URL.');
    }
  }

  function openProfileModal() {
    const statEl = document.getElementById('profile-saved-stat');
    const detailsCard = document.getElementById('profile-details-card');
    const signOutBtn = document.getElementById('btn-signout-user');
    const authBtn = document.getElementById('btn-open-auth-modal');
    const photoField = document.getElementById('profile-photo-field');
    const photoInput = document.getElementById('profile-avatar-upload');
    const savePhotoBtn = document.getElementById('btn-save-profile-photo');
    const loggedIn = isLoggedInUser();

    if (statEl) statEl.textContent = String(state.savedEvents.length);
    if (photoInput) photoInput.value = '';
    if (photoField) photoField.classList.toggle('hidden', !loggedIn);
    if (savePhotoBtn) savePhotoBtn.classList.toggle('hidden', !loggedIn);

    if (detailsCard) {
      const badgeText = normalizeRoleLabel(state.profile.badge === 'Other' && state.profile.otherRole ? state.profile.otherRole : (state.profile.badge || 'Guest'));
      if (!loggedIn) {
        detailsCard.innerHTML = `
          <div style="display:flex;align-items:center;gap:12px">
            ${getAvatarMarkup(state.profile.avatarUrl, state.profile.name, 'profile-avatar-preview', false, state.profile.color)}
            <div>
              <strong>${escapeHtml(state.profile.name)}</strong> · <span style="color:#fde68a">${escapeHtml(badgeText)}</span><br/>
              <span>Division: ${escapeHtml(state.profile.division)}</span><br/>
              <span>Status: Guest Pass (Sign in or register to unlock your Official 2026 RSTF ID Card)</span>
            </div>
          </div>
        `;
      } else {
        const logoSrc = resolveSafeAssetUrl(state.settings.logoUrl, FALLBACK_LOGO);
        const sigSrc = state.settings && state.settings.focalSignatureUrl ? resolveSafeAssetUrl(state.settings.focalSignatureUrl, '') : '';
        const focalName = (state.settings && state.settings.focalPersonName) || 'DANTLY A. VILLANUEVA, EdD';
        const focalTitle = (state.settings && state.settings.focalPersonTitle) || 'RSTF Focal Person';
        const studentCat = state.profile.badge === 'Student Participant' && state.profile.studentCategory ? state.profile.studentCategory : '';
        const wmTile = `
          <div class="rstf-id-wm-tile">
            <img src="${escapeHtml(logoSrc)}" alt="" class="rstf-id-wm-logo" />
            <div class="rstf-id-wm-text">
              <span class="rstf-id-wm-year">2026</span>
              <span class="rstf-id-wm-letters"><span style="color:#8b5cf6">R</span><span style="color:#0284c7">S</span><span style="color:#ea580c">T</span><span style="color:#16a34a">F</span></span>
            </div>
          </div>
        `;
        detailsCard.innerHTML = `
          <div class="rstf-id-card-wrap">
            <div id="printable-profile-id-card" class="rstf-id-card${studentCat ? ' has-student-cat' : ''}" role="region" aria-label="2026 RSTF Official ID Card">
              <div class="rstf-id-header">
                <div class="rstf-id-deped-top">Department of Education</div>
                <div class="rstf-id-header-main">
                  <img src="${escapeHtml(logoSrc)}" alt="2026 RSTF Official Seal" class="rstf-id-seal" />
                  <div class="brand-wordmark rstf-id-wordmark">
                    <div class="brand-year-row">
                      <span class="year-line"></span>
                      <span class="brand-year">2026</span>
                      <span class="year-line"></span>
                    </div>
                    <div class="brand-letters" aria-hidden="true">
                      <span class="letter-r">R</span><span class="letter-s">S</span><span class="letter-t">T</span><span class="letter-f">F</span>
                    </div>
                    <span class="rstf-id-full-title">Regional Science and Technology Fair</span>
                    <span class="brand-sub">SOCCSKSARGEN · REGION XII</span>
                    <span class="rstf-id-full-title">December 12-13, 2026</span>
                  </div>
                  <img src="./mascot/Myna_Main_Page.webp" alt="Myna Mascot" class="rstf-id-mascot" />
                </div>
              </div>
              <div class="rstf-id-body">
                <div class="rstf-id-watermark" aria-hidden="true">${wmTile.repeat(30)}</div>
                <div class="rstf-id-photo-wrap">
                  ${getAvatarMarkup(state.profile.avatarUrl, state.profile.name, 'rstf-id-photo', false, state.profile.color)}
                </div>
                <div class="rstf-id-name">${escapeHtml(state.profile.name || 'Delegate')}</div>
                <div class="rstf-id-role">${escapeHtml(badgeText)}</div>
                ${studentCat ? `<div class="rstf-id-category">${escapeHtml(studentCat)}</div>` : ''}
                <div class="rstf-id-meta">
                  <div class="rstf-id-meta-row">
                    <span class="rstf-id-meta-label">SDO / Division</span>
                    <span class="rstf-id-meta-val">${escapeHtml(state.profile.division || 'Region XII')}</span>
                  </div>
                  ${state.profile.school ? `
                  <div class="rstf-id-meta-row">
                    <span class="rstf-id-meta-label">School / Office</span>
                    <span class="rstf-id-meta-val">${escapeHtml(state.profile.school)}</span>
                  </div>` : ''}
                </div>
                <div class="rstf-id-signature-block">
                  ${sigSrc ? `<img src="${escapeHtml(sigSrc)}" alt="Focal Person Signature" class="rstf-id-signature-img" />` : ''}
                  <div class="rstf-id-focal-name">${escapeHtml(focalName)}</div>
                  <div class="rstf-id-focal-title">${escapeHtml(focalTitle)}</div>
                </div>
              </div>
              <div class="rstf-id-footer">
                <span>OFFICIAL DELEGATE PASS</span>
                <span>KIDAPAWAN CITY</span>
              </div>
            </div>
          </div>
        `;
      }
    }

    const printIdBtn = document.getElementById('btn-print-profile-id');
    if (printIdBtn) {
      printIdBtn.classList.toggle('hidden', !loggedIn);
      printIdBtn.onclick = () => {
        if (loggedIn) {
          withButtonLoading(printIdBtn, 'Preparing ID…', () => downloadProfileIdCardAsPng());
        }
      };
    }

    if (signOutBtn && authBtn) {
      signOutBtn.classList.toggle('hidden', !loggedIn);
      authBtn.textContent = loggedIn ? 'Switch Account' : 'Sign In / Register Account';
    }

    if (window.RSTFFeatures?.syncProfileEditSection) {
      window.RSTFFeatures.syncProfileEditSection();
    }
    openModal('modal-profile');
  }

  // ============================================================================
  // PUBLIC CHAT (20-MESSAGE CAP, MASCOT STICKERS, OPTIMISTIC SEND + RETRY, @MYNA)
  // ============================================================================
  const chatDeliveryOverlay = {};
  const localBotMessages = [];
  const CHAT_STICKER_RE = /^\s*\[sticker:([A-Za-z0-9_-]+)\]\s*$/;

  function parseStickerMessage(text) {
    const m = CHAT_STICKER_RE.exec(String(text || ''));
    if (!m) return null;
    const stickers = DATA.MASCOT_STICKERS || [];
    return stickers.find((s) => s.id === m[1]) || null;
  }

  function mergePendingChatOverlay(serverChat) {
    const raw = clone(serverChat || { general: [], help: [], exhibits: [], announcements: [] });
    const cloned = { general: [], help: [], exhibits: [], announcements: [] };
    Object.keys(raw).forEach((ch) => {
      cloned[ch] = Array.isArray(raw[ch])
        ? raw[ch].filter((m) => m && !m.deleted && String(m.deleted).toLowerCase() !== 'true')
        : [];
    });
    const pendingEntries = Object.keys(chatDeliveryOverlay)
      .map((id) => chatDeliveryOverlay[id])
      .filter((entry) => entry && (entry.state === 'sending' || entry.state === 'failed' || entry.state === 'sent'));

    pendingEntries.forEach((entry) => {
      const ch = entry.channelId || 'general';
      if (!Array.isArray(cloned[ch])) cloned[ch] = [];
      const exists = cloned[ch].some((m) => m.id === entry.msg.id);
      if (!exists && (entry.state === 'sending' || entry.state === 'failed')) {
        cloned[ch].push(clone(entry.msg));
      }
    });
    localBotMessages.forEach((entry) => {
      if (!entry || !entry.msg) return;
      const ch = entry.channelId || 'general';
      if (!Array.isArray(cloned[ch])) cloned[ch] = [];
      if (cloned[ch].some((m) => m.id === entry.msg.id)) return;
      const anchorIdx = entry.afterMsgId
        ? cloned[ch].findIndex((m) => m.id === entry.afterMsgId)
        : -1;
      if (anchorIdx >= 0) {
        cloned[ch].splice(anchorIdx + 1, 0, clone(entry.msg));
      } else {
        cloned[ch].push(clone(entry.msg));
      }
    });
    return cloned;
  }

  function renderStickerTray() {
    const tray = document.getElementById('chat-sticker-tray');
    if (!tray) return;
    const stickers = DATA.MASCOT_STICKERS || [];
    tray.innerHTML = stickers.map((st) => `
      <button type="button" class="sticker-pick-btn" data-send-sticker="${escapeHtml(st.id)}" title="Send ${escapeHtml(st.label)} sticker">
        <img src="${escapeHtml(st.src)}" alt="${escapeHtml(st.label)}" class="sticker-pick-img" loading="lazy" />
        <span class="sticker-pick-label">${escapeHtml(st.label)}</span>
      </button>
    `).join('');
  }
  function enforceAllChannelsCap(chatMap) {
    // Keep up to CHAT_CAP (20) messages per channel independently (matching separated channel sheets)
    const src = chatMap && typeof chatMap === 'object' ? chatMap : {};
    const out = { general: [], help: [], exhibits: [], announcements: [] };
    Object.keys(src).forEach((ch) => {
      const list = Array.isArray(src[ch]) ? src[ch] : [];
      out[ch] = list.length > CHAT_CAP ? list.slice(-CHAT_CAP) : list.slice();
    });
    return out;
  }

  function initBroadcastSync() {
    if ('BroadcastChannel' in window) {
      try {
        broadcastChannel = new BroadcastChannel('rstf-2026-public-chat');
        broadcastChannel.onmessage = (event) => {
          if (event.data && event.data.type === 'sync_messages') {
            state.messages = enforceAllChannelsCap(event.data.messages);
            renderChatMessages();
            syncLatestBubble();
          }
        };

        adminBroadcastChannel = new BroadcastChannel('rstf-2026-admin-sync');
        adminBroadcastChannel.onmessage = (event) => {
          if (event.data && event.data.type === 'admin_update') {
            applyRemoteOrLocalPayload(event.data.payload, true);
            showToast('Synced latest official event updates');
          }
        };
      } catch (_) {
        broadcastChannel = null;
      }
    }

    window.addEventListener('storage', (e) => {
      if (e.key === STORAGE_KEYS.MESSAGES && e.newValue) {
        try {
          state.messages = enforceAllChannelsCap(JSON.parse(e.newValue));
          renderChatMessages();
          syncLatestBubble();
        } catch (_) {}
      } else if (e.key === STORAGE_KEYS.ADMIN_OVERRIDES && e.newValue) {
        try { applyRemoteOrLocalPayload(JSON.parse(e.newValue), true); } catch (_) {}
      }
    });
  }

  function persistAndBroadcastMessages() {
    state.messages = enforceAllChannelsCap(state.messages);
    safeSave(STORAGE_KEYS.MESSAGES, state.messages);
    if (broadcastChannel) {
      try { broadcastChannel.postMessage({ type: 'sync_messages', messages: state.messages }); } catch (_) {}
    }
  }

  function clearUnreadForChannel(chId) {
    state.unreadByChannel[chId] = 0;
    updateUnreadBadges();
    renderChatChannels();
  }

  function updateUnreadBadges() {
    const total = Object.values(state.unreadByChannel).reduce((a, b) => a + b, 0);
    ['sidebar-chat-badge', 'header-chat-badge', 'bottom-chat-badge'].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.textContent = String(total);
      el.classList.toggle('hidden', total === 0);
    });
  }

  function renderChatChannels() {
    const wrap = document.getElementById('chat-channels');
    if (!wrap) return;
    wrap.innerHTML = DATA.CHANNELS.map((ch) => {
      const unread = state.unreadByChannel[ch.id] > 0;
      return `
        <button type="button" class="channel-tab ${state.activeChannel === ch.id ? 'active' : ''}" data-channel="${ch.id}">
          <span># ${escapeHtml(ch.short)}</span>
          ${unread ? '<span class="channel-unread-dot"></span>' : ''}
        </button>`;
    }).join('');

    const current = DATA.CHANNELS.find((c) => c.id === state.activeChannel);
    const form = document.getElementById('chat-form');
    const authGate = document.getElementById('chat-auth-gate');
    const readonly = document.getElementById('chat-readonly-notice');
    const chatPaused = state.settings.chatEnabled === false || String(state.settings.chatEnabled).toLowerCase() === 'false';
    const loggedIn = isLoggedInUser();

    if (form && readonly && current) {
      const isReadOnlyOrPaused = Boolean(current.readOnly) || chatPaused;
      form.classList.toggle('hidden', !loggedIn || isReadOnlyOrPaused);
      if (authGate) authGate.classList.toggle('hidden', loggedIn || isReadOnlyOrPaused);
      readonly.classList.toggle('hidden', !isReadOnlyOrPaused);
      const span = readonly.querySelector('span');
      const switchBtn = document.getElementById('btn-switch-general');
      if (chatPaused && span) {
        span.textContent = 'Public Chat is temporarily paused by Admin.';
        if (switchBtn) switchBtn.classList.add('hidden');
      } else if (span) {
        span.textContent = 'Official Notices is broadcast-only.';
        if (switchBtn) switchBtn.classList.remove('hidden');
      }
    }
  }

  function normalizeReactionKey(k) {
    const map = { '👍': 'like', '❤️': 'love', '😮': 'wow', '😂': 'haha', '👏': 'clap', '🎉': 'clap', '😢': 'sad' };
    return map[k] || k;
  }

  function getReactionEmoji(key) {
    const found = (DATA.CHAT_REACTIONS || []).find((r) => r.key === key);
    return found ? found.emoji : '👍';
  }

  function formatChatMessageHtml(rawText) {
    const escaped = escapeHtml(rawText || '');
    // Convert markdown links [Label](rstf://...) or [Label](https://...) into clickable hyperlinks
    let html = escaped.replace(/\[([^\]]{1,80})\]\((rstf:\/\/[a-zA-Z0-9/_-]+|https:\/\/[^\s)]+)\)/g, (_, label, url) => {
      if (url.startsWith('rstf://')) {
        return `<a href="#rstf-nav" class="myna-inline-link" data-rstf-link="${url}">${label} ↗</a>`;
      }
      return `<a href="${url}" target="_blank" rel="noopener noreferrer" class="myna-inline-link">${label} ↗</a>`;
    });
    // Also linkify bare rstf:// references if any
    html = html.replace(/(^|[\s(>])(rstf:\/\/[a-zA-Z0-9/_-]+)/g, '$1<a href="#rstf-nav" class="myna-inline-link" data-rstf-link="$2">$2 ↗</a>');
    // Highlight @Myna mentions
    html = html.replace(/(^|\s)(@myna)\b/gi, '$1<span class="chat-mention-tag">$2</span>');
    return html.replace(/\n/g, '<br/>');
  }

  function handleRstfDeepLink(uri) {
    const raw = String(uri || '').trim();
    if (!raw.startsWith('rstf://')) return;
    const path = raw.slice('rstf://'.length).replace(/^\/+|\/+$/g, '');
    const parts = path.split('/');
    const head = (parts[0] || '').toLowerCase();
    const sub = (parts[1] || '').toLowerCase();

    // Close mobile/tablet chat drawer so user immediately sees destination page
    const chatPanel = document.getElementById('chat-panel');
    chatPanel?.classList.remove('mobile-open', 'tablet-open');
    document.getElementById('chat-backdrop')?.classList.add('hidden');

    if (head === 'home') {
      navigateTo('home');
    } else if (head === 'events' || head === 'schedule') {
      if (sub === 'day1' || sub === 'day2' || sub === 'all') {
        state.schedDay = sub;
        document.querySelectorAll('#view-events [data-sched-day]').forEach((b) => b.classList.toggle('active', b.dataset.schedDay === sub));
      }
      navigateTo('events');
      renderEventsView();
    } else if (head === 'maps') {
      if (sub === 'city') locateOnMap('', 'city');
      else if (sub === 'gmaps') locateOnMap('', 'gmaps');
      else locateOnMap('', 'venue');
    } else if (head === 'locate' && parts[1]) {
      locateOnMap(parts[1], 'venue');
    } else if (head === 'info') {
      navigateTo('info');
      const validTabs = ['exhibits', 'gallery', 'divisions', 'faqs', 'emergency'];
      if (validTabs.includes(sub)) activateInfoTab(sub);
    } else if (head === 'exhibits') {
      navigateTo('info');
      activateInfoTab('exhibits');
    } else if (head === 'gallery') {
      navigateTo('info');
      activateInfoTab('gallery');
    } else if (head === 'divisions' || head === 'units') {
      navigateTo('info');
      activateInfoTab('divisions');
    } else if (head === 'faqs') {
      navigateTo('info');
      activateInfoTab('faqs');
    } else if (head === 'emergency') {
      navigateTo('info');
      activateInfoTab('emergency');
    } else if (head === 'merch') {
      navigateTo('merch');
    } else if (head === 'profile') {
      openProfileModal();
    } else if (head === 'checkin') {
      if (window.RSTFFeatures?.openAttendanceModal) window.RSTFFeatures.openAttendanceModal();
      else document.getElementById('btn-header-checkin')?.click();
    } else {
      navigateTo('home');
    }
  }

  function renderChatMessages() {
    const container = document.getElementById('chat-messages');
    if (!container) return;
    const msgs = state.messages[state.activeChannel] || [];

    if (!msgs.length) {
      const emptyHtml = `<div style="padding:18px;text-align:center;color:var(--text-muted);font-size:0.8rem">No messages in this channel yet.</div>`;
      if (container.dataset.lastHtml !== emptyHtml) {
        container.dataset.lastHtml = emptyHtml;
        container.innerHTML = emptyHtml;
      }
      return;
    }

    const wasNearBottom = (container.scrollHeight - container.scrollTop - container.clientHeight) < 80;
    const prevScrollTop = container.scrollTop;

    const nextHtml = msgs.map((m) => {
      const isSelf = !m.isBot && m.author === state.profile.name;
      const overlay = chatDeliveryOverlay[m.id];
      const sendState = overlay ? overlay.state : '';

      // Aggregate normalized reactions
      const agg = {};
      if (m.reactions) {
        Object.keys(m.reactions).forEach((k) => {
          const nk = normalizeReactionKey(k);
          agg[nk] = (agg[nk] || 0) + (Number(m.reactions[k]) || 0);
        });
      }

      const reactionsHtml = Object.keys(agg).filter((k) => agg[k] > 0).map((key) => {
        const reacted = Boolean(state.userReactions[`${m.id}:${key}`]);
        return `<button type="button" class="react-btn ${reacted ? 'active' : ''}" data-react-msg="${escapeHtml(m.id)}" data-react-key="${escapeHtml(key)}">${getReactionEmoji(key)} ${agg[key]}</button>`;
      }).join('');

      const pickerOptions = (DATA.CHAT_REACTIONS || []).map((r) =>
        `<button type="button" class="react-option" title="${escapeHtml(r.label)}" data-react-msg="${escapeHtml(m.id)}" data-react-key="${r.key}">${r.emoji}</button>`
      ).join('');

      const actionsHtml = Array.isArray(m.actions) && m.actions.length
        ? `<div class="msg-actions-row">${m.actions.map((a) => `<button type="button" class="bot-action-btn" data-bot-action="${escapeHtml(a.action)}" data-bot-target="${escapeHtml(a.target)}">${escapeHtml(a.label)}</button>`).join('')}</div>`
        : '';

      const replyHtml = m.replyTo
        ? `<div class="msg-reply-quote">Replying to <strong>${escapeHtml(m.replyTo.author)}</strong>: ${escapeHtml(m.replyTo.snippet)}</div>`
        : '';

      const sticker = parseStickerMessage(m.text);
      const formattedTextHtml = m.text
        ? `<div>${formatChatMessageHtml(m.text)}</div>`
        : '';
      const bodyContentHtml = sticker
        ? `<img src="${escapeHtml(sticker.src)}" alt="${escapeHtml(sticker.label)}" class="msg-sticker-img" loading="lazy" />`
        : formattedTextHtml;

      let statusHtml = '';
      if (sendState === 'sending') {
        statusHtml = `<span class="msg-send-status sending" title="Sending…"><span class="msg-mini-spinner" aria-hidden="true"></span></span>`;
      } else if (sendState === 'sent') {
        statusHtml = `<span class="msg-send-status sent" title="Sent">✓</span>`;
      } else if (sendState === 'failed') {
        statusHtml = `<button type="button" class="msg-send-status failed" data-retry-msg="${escapeHtml(m.id)}" title="Not sent — tap to retry" aria-label="Retry sending message">✕</button>`;
      }

      const retryHintHtml = sendState === 'failed'
        ? `<button type="button" class="msg-retry-hint" data-retry-msg="${escapeHtml(m.id)}">Not sent · Tap message to retry</button>`
        : '';

      const metaDetails = [m.badge || m.role, m.division, m.school].filter(Boolean).join(' · ');

      let aiQuotaBadgeHtml = '';
      if (m.isBot && m.author === 'Myna AI' && isLoggedInUser()) {
        const quota = loadUserAiQuota();
        const replyTarget = m.replyTo && m.replyTo.author ? String(m.replyTo.author).trim() : '';
        const myName = String(state.profile.name || '').trim();
        const recorded = quota.msgQuotaMap && quota.msgQuotaMap[m.id];
        const isRepliedToMe = Boolean(recorded) || (replyTarget && myName && replyTarget.toLowerCase() === myName.toLowerCase());
        if (isRepliedToMe) {
          const usedVal = recorded ? Number(recorded.used) : Number(quota.used);
          const limVal = (recorded && Number(recorded.limit)) || Number(quota.limit) || AI_USER_DAILY_LIMIT;
          if (usedVal > 0) {
            const leftVal = Math.max(0, limVal - usedVal);
            aiQuotaBadgeHtml = `<span class="msg-ai-quota-tag" title="${leftVal} of ${limVal} @Myna queries left today">${usedVal}/${limVal} today</span>`;
          }
        }
      }

      return `
        <article class="chat-msg ${isSelf ? 'self' : ''} ${sendState === 'failed' ? 'send-failed' : ''}">
          ${getAvatarMarkup(m.avatarUrl, m.author, 'msg-avatar-img', m.isBot, m.avatarColor)}
          <div class="msg-body">
            <div class="msg-meta">
              <span class="msg-author">${escapeHtml(m.author)}</span>
              <span class="msg-role-tag ${m.isBot ? 'bot' : ''}">${escapeHtml(metaDetails)}</span>
              ${aiQuotaBadgeHtml}
              <span>${escapeHtml(formatChatTimestamp(m.timestamp))}</span>
            </div>
            <div class="msg-bubble-row">
              <div class="msg-bubble ${sticker ? 'sticker-bubble' : ''}" ${sendState === 'failed' ? `data-retry-msg="${escapeHtml(m.id)}" title="Tap to retry sending"` : ''}>
                ${replyHtml}
                ${bodyContentHtml}
                ${m.imageUrl ? `<img src="${escapeHtml(m.imageUrl)}" alt="Shared photo" class="msg-photo-img" loading="lazy" />` : ''}
                ${actionsHtml}
              </div>
              ${statusHtml}
            </div>
            ${retryHintHtml}
            <div class="msg-toolbar">
              ${reactionsHtml}
              <div class="react-picker-wrap">
                <button type="button" class="react-btn" data-toggle-picker="${escapeHtml(m.id)}">React ▾</button>
                <div class="react-popover hidden" id="react-popover-${escapeHtml(m.id)}">${pickerOptions}</div>
              </div>
              <button type="button" class="msg-reply-trigger" data-reply-msg="${escapeHtml(m.id)}">Reply</button>
            </div>
          </div>
        </article>`;
    }).join('');

    if (container.dataset.lastHtml === nextHtml) return;
    container.dataset.lastHtml = nextHtml;
    container.innerHTML = nextHtml;
    if (wasNearBottom) container.scrollTop = container.scrollHeight;
    else container.scrollTop = prevScrollTop;
  }

  function scrollChatToBottom() {
    const container = document.getElementById('chat-messages');
    if (container) container.scrollTop = container.scrollHeight;
  }

  function syncLatestBubble() {
    // Floating chat overlay removed in v2.2.0.
  }

  function isRestrictedAdminQuery(text) {
    const q = String(text || '').toLowerCase();
    return /\b(admin|password|passcode|pin|api\s*key|apikey|role\s*key|access\s*key|staff\s*key|facilitator\s*key|secret\s*(key|question|answer)|master\s*switch|code\.gs|apps\s*script|spreadsheet|database|backend|system\s*prompt|salt|hash|moderate|delete\s*user|bypass|hack|orders\s*sheet|users\s*sheet)\b/i.test(q);
  }

  function isRelevantToRstf(text) {
    const q = String(text || '').toLowerCase();
    if (q.length < 3 || isRestrictedAdminQuery(q)) return false;
    return /rstf|fair|science|tech|scien|sched|event|exhibit|booth|hall|robot|abstract|poster|kidapawan|soccsksargen|deped|kcnhs|gym|hotel|food|eat|fastfood|bank|atm|hospital|mall|tourist|map|locat|where|when|how|merch|shirt|lanyard|gcash|check.?in|qr|attend|chat|help|wifi|cr|shuttle|division|school|hi|hello|hey|good\s*(morning|afternoon|evening)/i.test(q);
  }

  function generateBotReply(promptText) {
    const q = promptText.toLowerCase();
    if (/\b(hi|hello|hey|good morning|good afternoon|good evening)\b/i.test(q)) {
      return {
        text: 'Heyyy, welcome to 2026 RSTF SOCCSKSARGEN here in Kidapawan City! ✨ So stoked you’re here! Need help finding the venue map, checking official schedules, locating Kidapawan spots, or browsing merch? Just say the word!',
        actions: [{ label: 'Explore Schedule', action: 'nav', target: 'events' }]
      };
    }
    if (q.includes('robot') || q.includes('hall c') || q.includes('drone') || q.includes('exhibit')) {
      if (state.exhibits.length) {
        const sample = state.exhibits.slice(0, 2).map((e) => `${e.title} (${e.booth})`).join(' and ');
        return {
          text: `Science & Robotics hype! 🤖 We currently have ${state.exhibits.length} posted exhibit(s), including ${sample}. Check the Fair Info & Exhibits tab or locate Hall C on the Venue Map!`,
          actions: [{ label: 'Route to Robotics Arena', action: 'locate', target: 'robotics-arena' }]
        };
      }
      return {
        text: 'Science & Robotics exhibits are gearing up! 🤖 The Secretariat and presenters haven’t posted the exhibit lineup yet—stay tuned on the Exhibits tab, or preview Hall C on the Venue Map!',
        actions: [{ label: 'Route to Robotics Arena', action: 'locate', target: 'robotics-arena' }]
      };
    }
    if (q.includes('merch') || q.includes('shirt') || q.includes('lanyard') || q.includes('gcash')) {
      if (state.merchItems.length) {
        return {
          text: `Check out the Merch Store! 🛍️ There are ${state.merchItems.length} item(s) live right now—pay via GCash or Cash on Delivery straight to your billeting quarter!`,
          actions: [{ label: 'Open Merch Store', action: 'nav', target: 'merch' }]
        };
      }
      return {
        text: 'The Merch Store is opening soon! 🛍️ 2026 RSTF apparel and souvenirs haven’t been posted by the Secretariat just yet—keep an eye on the Merch tab!',
        actions: [{ label: 'Open Merch Store', action: 'nav', target: 'merch' }]
      };
    }
    if (q.includes('hotel') || q.includes('bank') || q.includes('atm') || q.includes('mall') || q.includes('hospital') || q.includes('fastfood') || q.includes('kcnhs') || q.includes('tourist')) {
      return {
        text: 'No stress getting around Kidapawan City! 📍 Hop over to Maps & Navigation → Google Maps (Live), hit Locate Me Live, and you’ll instantly see pins for KCNHS, DepEd SDO, hotels, fastfood, hospitals, ATMs, Gaisano Mall, and scenic spots!',
        actions: [{ label: 'Open Live Google Maps', action: 'gmaps', target: '' }]
      };
    }
    if (q.includes('food') || q.includes('cr') || q.includes('wifi') || q.includes('wi-fi') || q.includes('charg')) {
      return {
        text: 'Low battery or hungry? Totally relatable 😅 Check out the Food Pavilion and Comfort Rooms / Charging Lounge markers on the Venue Grounds map so you can find them right away!',
        actions: [{ label: 'Pin Food Pavilion', action: 'locate', target: 'food-court' }]
      };
    }
    if (q.includes('sched') || q.includes('next') || q.includes('time') || q.includes('date') || q.includes('today') || q.includes('when') || q.includes('countdown') || q.includes('award') || q.includes('open')) {
      const now = new Date();
      const phNow = now.toLocaleString('en-PH', { timeZone: 'Asia/Manila', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
      const fairStartMs = new Date('2026-12-12T08:00:00+08:00').getTime();
      const diffDays = Math.ceil((fairStartMs - now.getTime()) / 86400000);
      const timingNote = diffDays > 1
        ? `It’s currently ${phNow} — Day 1 kicks off in ${diffDays} days (Dec 12, 2026)!`
        : (diffDays === 1 ? `It’s ${phNow} — Day 1 starts tomorrow (Dec 12, 2026)!` : `It’s ${phNow} — 2026 RSTF is in full swing!`);
      if (state.schedule.length) {
        const preview = state.schedule.slice(0, 3).map((s) => `${s.dateLabel} ${s.time}: ${s.title}`).join(' · ');
        return {
          text: `${timingNote} 🗓️ Here are upcoming sessions: ${preview}. Tap [Open Event Schedule](rstf://events) for the full lineup!`,
          actions: [{ label: 'Open Full Schedule', action: 'nav', target: 'events' }]
        };
      }
      return {
        text: `${timingNote} 🗓️ Check [Event Schedule](rstf://events) for the official program updates!`,
        actions: [{ label: 'Open Event Schedule', action: 'nav', target: 'events' }]
      };
    }
    return {
      text: 'Hey, I’m Myna, your 2026 RSTF Buddy! ✨ Jump straight to [Event Schedule](rstf://events), [Science Exhibits](rstf://info/exhibits), [Venue Map](rstf://maps/venue), [Merch Store](rstf://merch), or [My ID Card](rstf://profile)!',
      actions: [{ label: 'Open Maps', action: 'nav', target: 'maps' }]
    };
  }

  function appendChatMessage(channelId, msg) {
    if (!state.messages[channelId]) state.messages[channelId] = [];
    state.messages[channelId].push(msg);
    persistAndBroadcastMessages();

    const chatPanel = document.getElementById('chat-panel');
    const isVisible = isMobileViewport()
      ? chatPanel?.classList.contains('mobile-open')
      : isTabletOverlayViewport()
        ? chatPanel?.classList.contains('tablet-open')
        : !document.getElementById('app-shell')?.classList.contains('chat-collapsed');

    if (channelId !== state.activeChannel || !isVisible) {
      state.unreadByChannel[channelId] = (state.unreadByChannel[channelId] || 0) + 1;
      updateUnreadBadges();
    }

    renderChatChannels();
    renderChatMessages();
    scrollChatToBottom();
    syncLatestBubble();
  }

  function getPhDateKey() {
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Manila',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).format(new Date()).replace(/-/g, '');
    } catch (_) {
      const d = new Date();
      return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    }
  }

  function getAiQuotaAccountKey() {
    return String(state.profile.email || state.profile.name || 'guest').trim().toLowerCase();
  }

  function loadUserAiQuota() {
    const today = getPhDateKey();
    const acct = getAiQuotaAccountKey();
    const all = safeLoad(STORAGE_KEYS.AI_USER_QUOTA, {});
    const rec = (all && typeof all === 'object' && all[acct]) ? all[acct] : null;
    if (!rec || rec.dateKey !== today) {
      return {
        dateKey: today,
        used: 0,
        limit: AI_USER_DAILY_LIMIT,
        lastQueryAt: rec ? (Number(rec.lastQueryAt) || 0) : 0,
        msgQuotaMap: {}
      };
    }
    return {
      dateKey: today,
      used: Math.max(0, Number(rec.used) || 0),
      limit: Number(rec.limit) || AI_USER_DAILY_LIMIT,
      lastQueryAt: Number(rec.lastQueryAt) || 0,
      msgQuotaMap: (rec.msgQuotaMap && typeof rec.msgQuotaMap === 'object') ? rec.msgQuotaMap : {}
    };
  }

  function saveUserAiQuota(quota) {
    const acct = getAiQuotaAccountKey();
    const all = safeLoad(STORAGE_KEYS.AI_USER_QUOTA, {});
    const next = (all && typeof all === 'object') ? all : {};
    next[acct] = {
      dateKey: quota.dateKey || getPhDateKey(),
      used: Math.max(0, Number(quota.used) || 0),
      limit: Number(quota.limit) || AI_USER_DAILY_LIMIT,
      lastQueryAt: Number(quota.lastQueryAt) || 0,
      msgQuotaMap: (quota.msgQuotaMap && typeof quota.msgQuotaMap === 'object') ? quota.msgQuotaMap : {}
    };
    safeSave(STORAGE_KEYS.AI_USER_QUOTA, next);
  }

  function scheduleMynaQueueProcessing(delayMs) {
    if (mynaQueueTimer) {
      clearTimeout(mynaQueueTimer);
      mynaQueueTimer = null;
    }
    const ms = Math.max(0, Number(delayMs) || 0);
    mynaQueueTimer = setTimeout(() => {
      mynaQueueTimer = null;
      processMynaQueryQueue();
    }, ms);
  }

  const MYNA_OFFLINE_APOLOGY = 'Aww, sorry about that! 💛 I’m currently offline and can’t answer questions right now. In the meantime, feel free to check the [Event Schedule](rstf://events), [Fair Info & Exhibits](rstf://info), or [Maps & Navigation](rstf://map)—or ask fellow delegates here in Public Chat!';

  function appendMynaOfflineApology(channelId, rawText, userMsg, customText) {
    const botMsg = {
      id: `bot-offline-${Date.now()}`,
      author: 'Myna AI',
      role: 'RSTF AI Buddy',
      badge: 'AI Buddy',
      division: 'Kidapawan City',
      avatarColor: '#14b8a6',
      isBot: true,
      timestamp: formatNowTime(),
      text: customText || MYNA_OFFLINE_APOLOGY,
      replyTo: userMsg ? { author: userMsg.author, snippet: String(rawText || '').slice(0, 70) } : undefined,
      reactions: {}
    };
    localBotMessages.push({
      channelId: channelId || 'general',
      afterMsgId: userMsg && userMsg.id ? userMsg.id : '',
      msg: botMsg
    });
    if (localBotMessages.length > 8) {
      localBotMessages.splice(0, localBotMessages.length - 8);
    }
    appendChatMessage(channelId, botMsg);
  }

  async function processMynaQueryQueue() {
    if (mynaQueueRunning || !mynaQueryQueue.length) return;

    const botAllowed = isMynaBotAllowed();
    if (!botAllowed) {
      const pausedItem = mynaQueryQueue[0];
      mynaQueryQueue.length = 0;
      document.getElementById('chat-typing')?.classList.add('hidden');
      if (pausedItem) {
        appendMynaOfflineApology(pausedItem.channelId, pausedItem.rawText, pausedItem.userMsg);
      }
      syncAiAvailabilityUI();
      return;
    }

    const quota = loadUserAiQuota();
    if (quota.used >= (quota.limit || AI_USER_DAILY_LIMIT)) {
      mynaQueryQueue.length = 0;
      document.getElementById('chat-typing')?.classList.add('hidden');
      showToast(`You have reached your ${quota.limit || AI_USER_DAILY_LIMIT} daily @Myna queries for today. Resets at midnight (PH time).`);
      return;
    }

    const waitMs = Math.max(0, (quota.lastQueryAt + AI_USER_COOLDOWN_MS) - Date.now());
    if (waitMs > 0) {
      // Silently wait until the 1-minute cooldown finishes (no timer displayed)
      document.getElementById('chat-typing')?.classList.remove('hidden');
      scheduleMynaQueueProcessing(waitMs + 150);
      return;
    }

    mynaQueueRunning = true;
    const item = mynaQueryQueue[0];
    const typing = document.getElementById('chat-typing');
    typing?.classList.remove('hidden');
    scrollChatToBottom();

    try {
      const cleanQuery = String(item.rawText || '').replace(/@myna\b/gi, '').trim() || 'Hi Myna!';
      const aiRes = await postToGas({
        action: 'chatWithAI',
        query: cleanQuery,
        channel: item.channelId,
        senderEmail: state.profile.email || '',
        replyAuthor: item.userMsg ? item.userMsg.author : (state.profile.name || ''),
        replySnippet: String(item.rawText || '').slice(0, 70)
      });

      // Server-side 1-minute cooldown guard (e.g. across tabs/devices): wait silently and retry
      if (aiRes && aiRes.userCooldown) {
        const retryMs = Math.max(1000, Number(aiRes.retryAfterMs) || AI_USER_COOLDOWN_MS);
        const q = loadUserAiQuota();
        q.lastQueryAt = Date.now() - Math.max(0, AI_USER_COOLDOWN_MS - retryMs);
        if (aiRes.dailyUsed !== undefined) q.used = Number(aiRes.dailyUsed) || 0;
        if (aiRes.dailyLimit) q.limit = Number(aiRes.dailyLimit) || AI_USER_DAILY_LIMIT;
        saveUserAiQuota(q);
        mynaQueueRunning = false;
        scheduleMynaQueueProcessing(retryMs + 250);
        return;
      }

      // Remove current item from queue now that it has a final response
      mynaQueryQueue.shift();

      if (aiRes && aiRes.aiDisabled) {
        state.settings.chatAiActive = false;
        mynaQueryQueue.length = 0;
        typing?.classList.add('hidden');
        syncAiAvailabilityUI();
        appendMynaOfflineApology(item.channelId, item.rawText, item.userMsg, aiRes.error);
        return;
      }

      if (aiRes && aiRes.dailyLimitReached) {
        const q = loadUserAiQuota();
        q.used = Number(aiRes.dailyUsed) || (Number(aiRes.dailyLimit) || AI_USER_DAILY_LIMIT);
        q.limit = Number(aiRes.dailyLimit) || AI_USER_DAILY_LIMIT;
        saveUserAiQuota(q);
        mynaQueryQueue.length = 0;
        typing?.classList.add('hidden');
        showToast(aiRes.error || `You have reached your ${AI_USER_DAILY_LIMIT} daily @Myna queries for today.`);
        return;
      }

      if (aiRes && (aiRes.rateLimited || isAiRateLimitText(aiRes.error))) {
        mynaQueryQueue.length = 0;
        typing?.classList.add('hidden');
        setAiRateLimitCooldown(aiRes.aiCooldownUntil);
        showToast(friendlyAiError(aiRes.error, true));
        return;
      }

      if (aiRes && aiRes.ok) {
        const q = loadUserAiQuota();
        q.lastQueryAt = Date.now();
        if (aiRes.dailyUsed !== undefined) q.used = Math.max(0, Number(aiRes.dailyUsed) || 0);
        if (aiRes.dailyLimit) q.limit = Number(aiRes.dailyLimit) || AI_USER_DAILY_LIMIT;
        const botMsgId = aiRes.message && aiRes.message.id ? aiRes.message.id : '';
        if (botMsgId && q.used > 0) {
          q.msgQuotaMap[botMsgId] = { used: q.used, limit: q.limit };
        }
        saveUserAiQuota(q);

        if (aiRes.chat) {
          state.messages = enforceAllChannelsCap(mergePendingChatOverlay(aiRes.chat));
          persistAndBroadcastMessages();
          renderChatChannels();
          renderChatMessages();
          scrollChatToBottom();
        } else if (aiRes.message) {
          appendChatMessage(item.channelId, aiRes.message);
        } else if (aiRes.reply) {
          appendChatMessage(item.channelId, {
            id: `bot-${Date.now()}`,
            author: 'Myna AI',
            role: 'RSTF AI Buddy',
            badge: 'AI Buddy',
            division: 'Kidapawan City',
            avatarColor: '#14b8a6',
            isBot: true,
            timestamp: formatNowTime(),
            text: aiRes.reply,
            replyTo: item.userMsg ? { author: item.userMsg.author, snippet: String(item.rawText || '').slice(0, 70) } : undefined,
            reactions: {}
          });
        }
      } else if (aiRes && aiRes.ok === false) {
        showToast(friendlyAiError(aiRes.error, false));
      } else {
        const fallback = generateBotReply(cleanQuery);
        if (fallback.actions && fallback.actions.length) {
          appendChatMessage(item.channelId, {
            id: `bot-${Date.now()}`,
            author: 'Myna AI',
            role: 'RSTF AI Buddy',
            badge: 'AI Buddy',
            division: 'Kidapawan City',
            avatarColor: '#14b8a6',
            isBot: true,
            timestamp: formatNowTime(),
            text: fallback.text,
            actions: fallback.actions,
            reactions: {}
          });
        } else {
          showToast(friendlyAiError(aiRes && aiRes.error, false));
        }
      }
    } finally {
      mynaQueueRunning = false;
      if (mynaQueryQueue.length > 0) {
        const qNext = loadUserAiQuota();
        const nextWait = Math.max(0, (qNext.lastQueryAt + AI_USER_COOLDOWN_MS) - Date.now());
        scheduleMynaQueueProcessing(nextWait + 150);
      } else {
        typing?.classList.add('hidden');
      }
    }
  }

  async function triggerMynaAiReply(channelId, rawText, userMsg) {
    const botAllowed = isMynaBotAllowed();
    if (!botAllowed) {
      appendMynaOfflineApology(channelId, rawText, userMsg);
      syncAiAvailabilityUI();
      return;
    }
    if (isAiRateLimited()) {
      syncAiAvailabilityUI();
      showToast(friendlyAiError('', true));
      return;
    }

    const quota = loadUserAiQuota();
    if (quota.used >= (quota.limit || AI_USER_DAILY_LIMIT)) {
      showToast(`You have reached your ${quota.limit || AI_USER_DAILY_LIMIT} daily @Myna queries for today. Resets at midnight (PH time).`);
      return;
    }

    mynaQueryQueue.push({ channelId, rawText, userMsg });
    processMynaQueryQueue();
  }

  async function deliverChatMessageWithRetries(msgId) {
    const entry = chatDeliveryOverlay[msgId];
    if (!entry) return;

    if (entry.clearTimer) {
      clearTimeout(entry.clearTimer);
      entry.clearTimer = null;
    }

    entry.state = 'sending';
    renderChatMessages();
    scrollChatToBottom();

    const maxAttempts = 3;
    const retryDelays = [0, 700, 1400];
    let sentRes = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      if (attempt > 1) {
        await new Promise((r) => setTimeout(r, retryDelays[attempt - 1] || 1000));
      }
      sentRes = await postToGas(entry.payload);
      if (sentRes && sentRes.ok) {
        entry.state = 'sent';
        if (sentRes.chat) {
          state.messages = enforceAllChannelsCap(mergePendingChatOverlay(sentRes.chat));
        } else if (sentRes.imageUrl) {
          entry.msg.imageUrl = sentRes.imageUrl;
        }
        persistAndBroadcastMessages();
        renderChatChannels();
        renderChatMessages();
        scrollChatToBottom();

        entry.clearTimer = setTimeout(() => {
          if (chatDeliveryOverlay[msgId] && chatDeliveryOverlay[msgId].state === 'sent') {
            delete chatDeliveryOverlay[msgId];
            renderChatMessages();
          }
        }, 2600);

        if (!parseStickerMessage(entry.text) && /(?:^|\s)@myna\b/i.test(entry.text)) {
          await triggerMynaAiReply(entry.channelId, entry.text, entry.msg);
        }
        return;
      }

      if (sentRes && sentRes.error && /paused|signed-in|verified|broadcast-only|required|allowed/i.test(sentRes.error)) {
        entry.state = 'failed';
        renderChatMessages();
        showToast(sentRes.error);
        return;
      }
    }

    entry.state = 'failed';
    renderChatMessages();
    showToast('Could not send message after 3 attempts. Tap the message to retry.');
  }

  async function sendUserChatMessage(rawText, stickerId) {
    if (!state.settings.chatEnabled) {
      showToast('Public Chat is temporarily paused by Admin.');
      return;
    }

    if (!isLoggedInUser()) {
      showToast('Please sign in or register an account before posting in Public Chat.');
      if (window.RSTFFeatures?.openAuthModal) window.RSTFFeatures.openAuthModal('register');
      else openModal('modal-auth');
      return;
    }

    const text = stickerId ? `[sticker:${stickerId}]` : String(rawText || '').trim();
    const photo = stickerId ? null : state.pendingChatPhoto;
    if (!text && !photo) return;

    if (!state.apiUrl) {
      showToast('Live chat backend is not connected yet. Please configure the Google Apps Script Web App URL in data.js.');
      return;
    }

    const currentChannel = DATA.CHANNELS.find((c) => c.id === state.activeChannel);
    if (currentChannel && currentChannel.readOnly) {
      showToast('Official Notices is read-only. Switched to #General.');
      state.activeChannel = 'general';
      safeSave(STORAGE_KEYS.CHANNEL, 'general');
    }

    const badgeDisplay = normalizeRoleLabel(state.profile.badge === 'Other' && state.profile.otherRole
      ? state.profile.otherRole
      : (state.profile.badge || state.profile.role || 'Guest'));

    const msgId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const msg = {
      id: msgId,
      author: state.profile.name,
      role: badgeDisplay,
      badge: badgeDisplay,
      division: state.profile.division,
      school: state.profile.school || '',
      avatarColor: state.profile.color,
      avatarUrl: state.profile.avatarUrl || '',
      isBot: false,
      timestamp: formatNowTime(),
      text,
      imageUrl: photo ? photo.dataUrl : '',
      hashtags: [],
      replyTo: state.replyTo ? clone(state.replyTo) : undefined,
      reactions: {}
    };

    const targetChannel = state.activeChannel;
    const payload = {
      action: 'sendChat',
      senderEmail: state.profile.email,
      channel: targetChannel,
      id: msg.id,
      author: msg.author,
      role: msg.role,
      badge: msg.badge,
      division: msg.division,
      school: msg.school,
      avatarColor: msg.avatarColor,
      avatarUrl: msg.avatarUrl,
      timestamp: msg.timestamp,
      text: msg.text,
      hashtags: [],
      replyTo: msg.replyTo,
      imageBase64: photo ? photo.dataUrl : '',
      imageMime: photo ? photo.mimeType : ''
    };

    state.replyTo = null;
    if (!stickerId) state.pendingChatPhoto = null;
    document.getElementById('chat-reply-bar')?.classList.add('hidden');
    if (!stickerId) document.getElementById('chat-photo-preview')?.classList.add('hidden');
    document.getElementById('chat-sticker-tray')?.classList.add('hidden');
    document.getElementById('btn-chat-stickers')?.classList.remove('active');

    chatDeliveryOverlay[msg.id] = {
      channelId: targetChannel,
      msg,
      payload,
      text,
      state: 'sending',
      clearTimer: null
    };

    if (!Array.isArray(state.messages[targetChannel])) state.messages[targetChannel] = [];
    state.messages[targetChannel].push(msg);
    state.messages = enforceAllChannelsCap(state.messages);
    renderChatChannels();
    renderChatMessages();
    scrollChatToBottom();

    await deliverChatMessageWithRetries(msg.id);
  }

  // ============================================================================
  // GLOBAL INSTANT SEARCH & GLOWING NOTIFICATIONS
  // ============================================================================
  function getActiveNotifications() {
    const notices = (state.messages.announcements || [])
      .filter((n) => n && !n.deleted && String(n.deleted).toLowerCase() !== 'true')
      .slice()
      .reverse()
      .map((n) => ({
        _key: `notice:${String(n.id || n.text || '').trim()}`,
        author: n.author || '2026 RSTF Secretariat',
        timestamp: n.timestamp,
        text: n.text || ''
      }));
    const autos = (state.autoAdvisories || []).map((a) => ({
      _key: `auto:${String(a.id || a.text || '').trim()}`,
      author: 'Auto Schedule Tracker',
      timestamp: a.time,
      text: a.text || ''
    }));
    return [...autos, ...notices].filter((n) => n.text);
  }

  function getCurrentNotifDigest() {
    const active = getActiveNotifications();
    const keys = active.map((n) => n._key).join(',');
    const banner = String((state.settings && state.settings.announcementsBanner) || '').trim();
    return `${banner}||${keys}`;
  }

  function markNotificationsRead() {
    const active = getActiveNotifications();
    const readSet = new Set(Array.isArray(state.readNotifIds) ? state.readNotifIds : []);
    active.forEach((n) => readSet.add(n._key));
    state.readNotifIds = Array.from(readSet).slice(-120);
    const digest = getCurrentNotifDigest();
    state.notifRead = true;
    state.notifReadDigest = digest;
    safeSave(STORAGE_KEYS.NOTIF_READ, true);
    safeSave(STORAGE_KEYS.NOTIF_READ_DIGEST, digest);
    safeSave(STORAGE_KEYS.NOTIF_READ_IDS, state.readNotifIds);
    renderNotifications();
  }

  function renderNotifications() {
    const list = document.getElementById('notifications-list');
    const badge = document.getElementById('notif-badge');
    const active = getActiveNotifications();
    const readSet = new Set(Array.isArray(state.readNotifIds) ? state.readNotifIds : []);
    const unread = active.filter((n) => !readSet.has(n._key));
    const unreadCount = unread.length;

    if (badge) {
      badge.textContent = String(unreadCount);
      const shouldGlow = unreadCount > 0;
      badge.classList.toggle('hidden', unreadCount === 0);
      badge.classList.toggle('glowing', shouldGlow);
    }
    if (!list) return;

    if (!unread.length) {
      const emptyTitle = active.length ? 'All Caught Up' : 'No Advisories Posted Yet';
      const emptySub = active.length
        ? 'No unread notifications. View past announcements anytime in #Notices.'
        : 'Official announcements from the 2026 RSTF Secretariat will appear here in real time.';
      list.innerHTML = `<div class="popover-item"><strong>${emptyTitle}</strong><span>${emptySub}</span></div>`;
      return;
    }
    list.innerHTML = unread.slice(0, 8).map((n) => `
      <div class="popover-item">
        <strong>${escapeHtml(n.author)} · ${escapeHtml(formatChatTimestamp(n.timestamp))}</strong>
        <span>${escapeHtml(n.text)}</span>
      </div>
    `).join('');
  }

  const SEARCH_SHORTCUTS = [
    { cmd: '/home', title: 'Home Dashboard', sub: 'Overview, highlights & schedule tracker', type: 'nav', id: 'home' },
    { cmd: '/events', title: 'Event Schedule', sub: 'Official 2026 RSTF program & saved agenda', type: 'nav', id: 'events' },
    { cmd: '/maps', title: 'Venue Grounds Map', sub: 'Interactive campus wayfinder & walking routes', type: 'map', id: 'venue' },
    { cmd: '/city', title: 'Kidapawan Hub Map', sub: 'City transit & essential Kidapawan spots map', type: 'map', id: 'city' },
    { cmd: '/gmaps', title: 'Google Maps (Live GPS)', sub: 'Live GPS locator & nearby hotels, ATMs, KCNHS', type: 'map', id: 'gmaps' },
    { cmd: '/exhibits', title: 'Fair Info & Exhibits', sub: 'Browse exhibits & student research posters', type: 'infotab', id: 'exhibits' },
    { cmd: '/gallery', title: 'Official RSTF Gallery', sub: 'Browse fair moments & exhibit snapshots', type: 'infotab', id: 'gallery' },
    { cmd: '/units', title: 'Participating Units & Logos', sub: 'Official partner seals & Region XII divisions', type: 'infotab', id: 'divisions' },
    { cmd: '/emergency', title: 'Emergency & Help Desk', sub: 'Medical, Secretariat & CDRRMO contacts', type: 'infotab', id: 'emergency' },
    { cmd: '/merch', title: 'Merch', sub: 'Browse merch, cart & GCash / COD checkout', type: 'nav', id: 'merch' },
    { cmd: '/chat', title: 'RSTF Public Chat', sub: 'Open channels, Myna stickers & @Myna AI', type: 'nav', id: 'chat' },
    { cmd: '/checkin', title: 'Venue QR Check-In', sub: 'Scan arrival QR or enter coach companions', type: 'action', id: 'checkin' },
    { cmd: '/submit', title: 'Submit My Exhibit', sub: 'Upload poster photo & optional PDF abstract', type: 'action', id: 'submit-exhibit' },
    { cmd: '/profile', title: 'My Profile & Account', sub: 'Sign in, register, or update your pass details', type: 'action', id: 'profile' }
  ];

  function runGlobalSearch(query) {
    const dropdown = document.getElementById('search-results');
    const clearBtn = document.getElementById('btn-clear-search');
    if (!dropdown) return;

    const q = query.trim().toLowerCase();
    if (clearBtn) clearBtn.classList.toggle('hidden', !q);
    if (!q) { dropdown.classList.add('hidden'); return; }

    const availableShortcuts = SEARCH_SHORTCUTS.filter((s) => {
      if (s.id === 'submit-exhibit') return canSubmitNewExhibit();
      if (s.id === 'checkin') return isLoggedInUser() && isAttendanceEnabled();
      return true;
    });

    if (q.startsWith('/')) {
      const matches = q === '/'
        ? availableShortcuts
        : availableShortcuts.filter((s) => `${s.cmd} ${s.title} ${s.sub}`.toLowerCase().includes(q));
      dropdown.innerHTML = !matches.length
        ? `<div style="padding:12px;color:var(--text-muted);font-size:0.82rem">No shortcut matching "${escapeHtml(query)}". Type <strong>/</strong> to view all shortcuts.</div>`
        : matches.map((s) => `
            <button type="button" class="search-hit" data-hit-type="${s.type}" data-hit-id="${escapeHtml(s.id)}">
              <div><div class="search-hit-title">${escapeHtml(s.cmd)} — ${escapeHtml(s.title)}</div><div class="search-hit-sub">${escapeHtml(s.sub)}</div></div>
              <span class="search-hit-tag">Shortcut</span>
            </button>`).join('');
      dropdown.classList.remove('hidden');
      return;
    }

    const hits = [];
    availableShortcuts.filter((s) => `${s.cmd} ${s.title} ${s.sub}`.toLowerCase().includes(q)).slice(0, 2)
      .forEach((s) => hits.push({ title: `${s.cmd} — ${s.title}`, sub: s.sub, tag: 'Shortcut', type: s.type, id: s.id }));

    const venueDs = getActiveMapDataset('venue');
    (venueDs?.nodes || []).filter((n) => `${n.name} ${n.shortName} ${n.zone || ''}`.toLowerCase().includes(q)).slice(0, 3)
      .forEach((n) => hits.push({ title: n.name, sub: n.zone || 'Venue Pin', tag: 'Venue', type: 'venue', id: n.id }));

    state.exhibits.filter((e) => `${e.title} ${e.category} ${e.booth}`.toLowerCase().includes(q)).slice(0, 3)
      .forEach((e) => hits.push({ title: e.title, sub: `${e.category} · ${e.booth}`, tag: 'Exhibit', type: 'exhibit', id: e.id }));

    state.schedule.filter((s) => `${s.title} ${s.venueName} ${s.category}`.toLowerCase().includes(q)).slice(0, 3)
      .forEach((s) => hits.push({ title: s.title, sub: `${s.dateLabel} · ${s.time}`, tag: 'Event', type: 'schedule', id: s.venueId }));

    (DATA.KIDAPAWAN_SPOTS || []).filter((sp) => `${sp.name} ${sp.category} ${sp.address}`.toLowerCase().includes(q)).slice(0, 3)
      .forEach((sp) => hits.push({ title: sp.name, sub: sp.address, tag: 'Google Map', type: 'spot', id: sp.id }));

    state.merchItems.filter((m) => `${m.name} ${m.description}`.toLowerCase().includes(q)).slice(0, 2)
      .forEach((m) => hits.push({ title: m.name, sub: `₱${m.price}`, tag: 'Merch', type: 'merch', id: m.id }));

    dropdown.innerHTML = !hits.length
      ? `<div style="padding:12px;color:var(--text-muted);font-size:0.82rem">No matches for "${escapeHtml(query)}". Type <strong>/</strong> for quick shortcuts.</div>`
      : hits.map((h) => `
          <button type="button" class="search-hit" data-hit-type="${h.type}" data-hit-id="${escapeHtml(h.id || '')}">
            <div><div class="search-hit-title">${escapeHtml(h.title)}</div><div class="search-hit-sub">${escapeHtml(h.sub)}</div></div>
            <span class="search-hit-tag">${escapeHtml(h.tag)}</span>
          </button>`).join('');
    dropdown.classList.remove('hidden');
  }

  // ============================================================================
  // EVENT BINDING
  // ============================================================================
  function bindEvents() {
    document.addEventListener('click', (e) => {
      const navEl = e.target.closest('[data-nav]');
      if (navEl) { e.preventDefault(); navigateTo(navEl.dataset.nav); return; }

      const locateEl = e.target.closest('[data-locate-venue]');
      if (locateEl) { locateOnMap(locateEl.dataset.locateVenue, 'venue'); return; }

      const closeModalEl = e.target.closest('[data-close-modal]');
      if (closeModalEl) { closeModal(closeModalEl.dataset.closeModal); return; }

      const rateBtn = e.target.closest('[data-rate-exhibit]');
      if (rateBtn) {
        e.stopPropagation();
        rateExhibit(rateBtn.dataset.rateExhibit, rateBtn.dataset.rateValue);
        return;
      }

      const rateAuthBtn = e.target.closest('[data-open-rating-auth]');
      if (rateAuthBtn) {
        e.stopPropagation();
        if (window.RSTFFeatures?.openAuthModal) window.RSTFFeatures.openAuthModal('login');
        else openModal('modal-auth');
        return;
      }

      const exCard = e.target.closest('[data-exhibit-id]');
      if (exCard) { openExhibitModal(exCard.dataset.exhibitId); return; }

      const galCard = e.target.closest('[data-gallery-id]');
      if (galCard) { openGalleryLightbox(galCard.dataset.galleryId); return; }

      const faqBtn = e.target.closest('.faq-trigger');
      if (faqBtn) faqBtn.closest('.faq-item')?.classList.toggle('open');

      if (!e.target.closest('.react-picker-wrap')) {
        document.querySelectorAll('.react-popover').forEach((p) => p.classList.add('hidden'));
      }
    });

    document.getElementById('btn-menu')?.addEventListener('click', openMobileDrawer);
    document.getElementById('btn-close-sidebar')?.addEventListener('click', closeMobileDrawer);
    document.getElementById('backdrop')?.addEventListener('click', () => {
      closeMobileDrawer();
      if (isTabletOverlayViewport()) closeOrToggleChatPanel(true);
    });

    document.getElementById('btn-sidebar-chat')?.addEventListener('click', openChatPanel);
    document.getElementById('btn-sidebar-gallery')?.addEventListener('click', () => { navigateTo('info'); activateInfoTab('gallery'); });
    document.getElementById('btn-card-gallery')?.addEventListener('click', () => { navigateTo('info'); activateInfoTab('gallery'); });
    document.getElementById('btn-footer-emergency')?.addEventListener('click', () => { navigateTo('info'); activateInfoTab('emergency'); });
    document.getElementById('btn-view-divisions')?.addEventListener('click', () => { navigateTo('info'); activateInfoTab('divisions'); });

    document.getElementById('btn-sidebar-saved')?.addEventListener('click', () => {
      state.schedDay = 'saved';
      navigateTo('events');
      document.querySelectorAll('[data-sched-day]').forEach((b) => b.classList.toggle('active', b.dataset.schedDay === 'saved'));
      renderEventsView();
    });

    document.getElementById('btn-dismiss-announcement')?.addEventListener('click', () => {
      state.announcementDismissed = true;
      document.getElementById('announcement-bar')?.classList.add('hidden');
    });

    document.getElementById('btn-retry-status')?.addEventListener('click', async () => {
      const overrides = safeLoad(STORAGE_KEYS.ADMIN_OVERRIDES, null);
      if (overrides) applyRemoteOrLocalPayload(overrides, true);
      await fetchGasBootstrap(false);
      showToast(state.settings.appActive ? 'App is active!' : 'App is still paused by Admin.');
    });

    // Carousel
    const track = document.getElementById('featured-carousel');
    const dotsWrap = document.getElementById('carousel-dots');
    document.getElementById('btn-carousel-prev')?.addEventListener('click', () => track?.scrollBy({ left: -240, behavior: 'smooth' }));
    document.getElementById('btn-carousel-next')?.addEventListener('click', () => track?.scrollBy({ left: 240, behavior: 'smooth' }));
    track?.addEventListener('scroll', () => {
      if (!dotsWrap) return;
      const dots = dotsWrap.querySelectorAll('.carousel-dot');
      const maxScroll = Math.max(1, track.scrollWidth - track.clientWidth);
      const activeIdx = Math.min(dots.length - 1, Math.round((track.scrollLeft / maxScroll) * Math.max(0, dots.length - 1)));
      dots.forEach((d, idx) => d.classList.toggle('active', idx === activeIdx));
    });
    dotsWrap?.addEventListener('click', (e) => {
      const dot = e.target.closest('[data-dot-index]');
      if (!dot || !track) return;
      const dots = dotsWrap.querySelectorAll('.carousel-dot');
      const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
      track.scrollTo({ left: (Number(dot.dataset.dotIndex) / Math.max(1, dots.length - 1)) * maxScroll, behavior: 'smooth' });
    });

    document.querySelectorAll('[data-home-day]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.homeDay = btn.dataset.homeDay;
        document.querySelectorAll('[data-home-day]').forEach((b) => b.classList.toggle('active', b === btn));
        renderHomeSchedule();
      });
    });

    document.getElementById('home-mini-map')?.addEventListener('click', (e) => {
      const pin = e.target.closest('[data-map-node]');
      if (pin) locateOnMap(pin.dataset.mapNode, 'venue');
    });

    document.querySelectorAll('[data-sched-day]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.schedDay = btn.dataset.schedDay;
        document.querySelectorAll('[data-sched-day]').forEach((b) => b.classList.toggle('active', b === btn));
        renderEventsView();
      });
    });

    document.querySelectorAll('[data-sched-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.schedCat = btn.dataset.schedCat;
        document.querySelectorAll('[data-sched-cat]').forEach((b) => b.classList.toggle('active', b === btn));
        renderEventsView();
      });
    });

    document.getElementById('events-timeline-grid')?.addEventListener('click', (e) => {
      const saveBtn = e.target.closest('[data-toggle-save]');
      if (!saveBtn) return;
      const id = saveBtn.dataset.toggleSave;
      const idx = state.savedEvents.indexOf(id);
      if (idx >= 0) { state.savedEvents.splice(idx, 1); showToast('Removed from My Saved agenda'); }
      else { state.savedEvents.push(id); showToast('Added to My Saved agenda ★'); }
      safeSave(STORAGE_KEYS.SAVED, state.savedEvents);
      renderEventsView();
    });

    document.querySelectorAll('[data-info-tab]').forEach((btn) => {
      btn.addEventListener('click', () => activateInfoTab(btn.dataset.infoTab));
    });

    document.getElementById('exhibit-category-filters')?.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-exhibit-cat]');
      if (!chip) return;
      state.exhibitCat = chip.dataset.exhibitCat;
      renderInfoView();
    });

    // Maps controls
    document.querySelectorAll('[data-map-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.mapMode = btn.dataset.mapMode;
        document.querySelectorAll('[data-map-mode]').forEach((b) => b.classList.toggle('active', b === btn));
        if (state.mapMode !== 'gmaps') {
          applyDefaultRouteForMode(state.mapMode);
          state.userChangedRoute = false;
          state.mapZoom = 1; state.mapPanX = 0; state.mapPanY = 0;
        }
        renderMapWorkspace();
      });
    });

    document.getElementById('map-category-pills')?.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-map-cat]');
      if (!chip) return;
      state.mapCat = chip.dataset.mapCat;
      document.querySelectorAll('[data-map-cat]').forEach((b) => b.classList.toggle('active', b === chip));
      renderMapWorkspace();
    });

    document.getElementById('route-from')?.addEventListener('change', (e) => { state.userChangedRoute = true; state.fromId = e.target.value; renderMapWorkspace(); });
    document.getElementById('route-to')?.addEventListener('change', (e) => { state.userChangedRoute = true; state.toId = e.target.value; state.selectedNodeId = e.target.value; renderMapWorkspace(); });
    document.getElementById('btn-swap-route')?.addEventListener('click', () => {
      state.userChangedRoute = true;
      const tmp = state.fromId; state.fromId = state.toId; state.toId = tmp; state.selectedNodeId = state.toId; renderMapWorkspace();
    });
    document.getElementById('btn-clear-route')?.addEventListener('click', () => { state.userChangedRoute = true; state.toId = state.fromId; renderMapWorkspace(); showToast('Route cleared'); });

    document.getElementById('map-svg')?.addEventListener('click', (e) => {
      const pin = e.target.closest('[data-map-node]');
      if (!pin) return;
      state.userChangedRoute = true;
      state.selectedNodeId = pin.dataset.mapNode;
      if (state.selectedNodeId !== state.fromId) state.toId = state.selectedNodeId;
      renderMapWorkspace();
    });

    document.getElementById('map-details-panel')?.addEventListener('click', (e) => {
      const sel = e.target.closest('[data-select-node]');
      if (sel) { state.userChangedRoute = true; state.selectedNodeId = sel.dataset.selectNode; if (state.selectedNodeId !== state.fromId) state.toId = state.selectedNodeId; renderMapWorkspace(); return; }
      const setDest = e.target.closest('[data-set-dest]');
      if (setDest) { state.userChangedRoute = true; state.toId = setDest.dataset.setDest; state.selectedNodeId = state.toId; renderMapWorkspace(); return; }
      const setStart = e.target.closest('[data-set-start]');
      if (setStart) { state.userChangedRoute = true; state.fromId = setStart.dataset.setStart; state.selectedNodeId = state.fromId; renderMapWorkspace(); }
    });

    document.getElementById('btn-zoom-in')?.addEventListener('click', () => { state.mapZoom = Math.min(2.2, Number((state.mapZoom + 0.25).toFixed(2))); applyMapTransform(); });
    document.getElementById('btn-zoom-out')?.addEventListener('click', () => { state.mapZoom = Math.max(0.85, Number((state.mapZoom - 0.25).toFixed(2))); applyMapTransform(); });
    document.getElementById('btn-zoom-reset')?.addEventListener('click', () => { state.mapZoom = 1; state.mapPanX = 0; state.mapPanY = 0; applyMapTransform(); });

    const mapStage = document.getElementById('map-stage');
    if (mapStage) {
      let dragging = false, startX = 0, startY = 0;
      mapStage.addEventListener('pointerdown', (e) => {
        if (e.target.closest('.zoom-btn') || e.target.closest('[data-map-node]')) return;
        dragging = true; startX = e.clientX - state.mapPanX; startY = e.clientY - state.mapPanY;
      });
      window.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        state.mapPanX = Math.max(-180, Math.min(180, e.clientX - startX));
        state.mapPanY = Math.max(-120, Math.min(120, e.clientY - startY));
        applyMapTransform();
      });
      window.addEventListener('pointerup', () => { dragging = false; });
    }

    // Chat Panel, AI Toggle, Hashtags, Compressed Photo Upload & FB Reactions
    document.getElementById('btn-toggle-chat')?.addEventListener('click', () => closeOrToggleChatPanel(false));
    document.getElementById('btn-close-chat')?.addEventListener('click', () => closeOrToggleChatPanel(true));
    document.getElementById('btn-chat-signin-gate')?.addEventListener('click', () => {
      if (window.RSTFFeatures?.openAuthModal) window.RSTFFeatures.openAuthModal('register');
      else openModal('modal-auth');
    });

    const chatInputEl = document.getElementById('chat-input');
    const mentionPopoverEl = document.getElementById('chat-mention-popover');
    const mentionBtnEl = document.getElementById('btn-mention-myna');

    function updateMynaMentionPopover() {
      if (!chatInputEl || !mentionPopoverEl) return;
      const botAllowed = isMynaBotAllowed();
      if (!botAllowed || isAiRateLimited()) {
        mentionPopoverEl.classList.add('hidden');
        return;
      }
      const pos = typeof chatInputEl.selectionStart === 'number' ? chatInputEl.selectionStart : chatInputEl.value.length;
      const beforeCursor = chatInputEl.value.slice(0, pos);
      const match = /(?:^|\s)@([a-zA-Z]{0,12})$/.exec(beforeCursor);
      const partial = match ? match[1].toLowerCase() : null;
      const showMention = match !== null && 'myna'.startsWith(partial);
      mentionPopoverEl.classList.toggle('hidden', !showMention);
    }

    function applyMynaMentionCompletion() {
      if (!chatInputEl) return;
      const pos = typeof chatInputEl.selectionStart === 'number' ? chatInputEl.selectionStart : chatInputEl.value.length;
      const beforeCursor = chatInputEl.value.slice(0, pos);
      const afterCursor = chatInputEl.value.slice(pos);
      const replaced = beforeCursor.replace(/(^|\s)@[a-zA-Z]{0,12}$/, '$1@Myna ');
      chatInputEl.value = replaced + afterCursor.replace(/^\s+/, '');
      mentionPopoverEl?.classList.add('hidden');
      chatInputEl.focus();
      try {
        chatInputEl.setSelectionRange(replaced.length, replaced.length);
      } catch (_) {}
    }

    chatInputEl?.addEventListener('input', updateMynaMentionPopover);
    chatInputEl?.addEventListener('keyup', updateMynaMentionPopover);
    chatInputEl?.addEventListener('click', updateMynaMentionPopover);
    chatInputEl?.addEventListener('keydown', (e) => {
      if (!mentionPopoverEl || mentionPopoverEl.classList.contains('hidden')) return;
      if (e.key === 'Tab') {
        e.preventDefault();
        applyMynaMentionCompletion();
      } else if (e.key === 'Escape') {
        mentionPopoverEl.classList.add('hidden');
      }
    });
    mentionBtnEl?.addEventListener('mousedown', (e) => e.preventDefault());
    mentionBtnEl?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      applyMynaMentionCompletion();
    });

    document.getElementById('btn-chat-stickers')?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const tray = document.getElementById('chat-sticker-tray');
      const btn = document.getElementById('btn-chat-stickers');
      if (!tray) return;
      if (!tray.children.length) renderStickerTray();
      const willOpen = tray.classList.contains('hidden');
      tray.classList.toggle('hidden', !willOpen);
      btn?.classList.toggle('active', willOpen);
      mentionPopoverEl?.classList.add('hidden');
      if (willOpen) scrollChatToBottom();
    });

    document.getElementById('chat-sticker-tray')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-send-sticker]');
      if (!btn) return;
      sendUserChatMessage('', btn.dataset.sendSticker);
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('#chat-sticker-tray') && !e.target.closest('#btn-chat-stickers')) {
        document.getElementById('chat-sticker-tray')?.classList.add('hidden');
        document.getElementById('btn-chat-stickers')?.classList.remove('active');
      }
      if (!e.target.closest('#chat-mention-popover') && e.target !== chatInputEl) {
        mentionPopoverEl?.classList.add('hidden');
      }
    });

    document.getElementById('btn-chat-photo')?.addEventListener('click', () => {
      document.getElementById('chat-photo-input')?.click();
    });

    document.getElementById('chat-photo-input')?.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        showToast('Only JPG, PNG, or WebP photos are allowed.');
        return;
      }
      try {
        showToast('Compressing photo…');
        const compressed = await compressImageFile(file, 900, 0.74);
        state.pendingChatPhoto = compressed;
        const prevImg = document.getElementById('chat-photo-preview-img');
        if (prevImg) prevImg.src = compressed.dataUrl;
        document.getElementById('chat-photo-preview')?.classList.remove('hidden');
      } catch (err) {
        showToast(err.message);
      }
    });

    document.getElementById('btn-clear-chat-photo')?.addEventListener('click', () => {
      state.pendingChatPhoto = null;
      document.getElementById('chat-photo-preview')?.classList.add('hidden');
    });

    document.getElementById('chat-channels')?.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-channel]');
      if (!tab) return;
      state.activeChannel = tab.dataset.channel;
      safeSave(STORAGE_KEYS.CHANNEL, state.activeChannel);
      clearUnreadForChannel(state.activeChannel);
      renderChatMessages();
      scrollChatToBottom();
      syncLatestBubble();
    });

    document.getElementById('btn-switch-general')?.addEventListener('click', () => {
      state.activeChannel = 'general';
      safeSave(STORAGE_KEYS.CHANNEL, 'general');
      clearUnreadForChannel('general');
      renderChatMessages();
      scrollChatToBottom();
    });

    document.getElementById('chat-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      document.getElementById('chat-mention-popover')?.classList.add('hidden');
      const input = document.getElementById('chat-input');
      if (!input) return;
      const val = input.value;
      input.value = '';
      sendUserChatMessage(val);
    });

    document.getElementById('btn-cancel-reply')?.addEventListener('click', () => {
      state.replyTo = null;
      document.getElementById('chat-reply-bar')?.classList.add('hidden');
    });

    document.getElementById('chat-messages')?.addEventListener('click', (e) => {
      const retryEl = e.target.closest('[data-retry-msg]');
      if (retryEl) {
        const msgId = retryEl.dataset.retryMsg;
        if (msgId && chatDeliveryOverlay[msgId]) {
          deliverChatMessageWithRetries(msgId);
        }
        return;
      }

      const rstfLink = e.target.closest('[data-rstf-link]');
      if (rstfLink) {
        e.preventDefault();
        handleRstfDeepLink(rstfLink.dataset.rstfLink);
        return;
      }

      const botAction = e.target.closest('[data-bot-action]');
      if (botAction) {
        const act = botAction.dataset.botAction;
        const target = botAction.dataset.botTarget;
        if (act === 'locate') locateOnMap(target, 'venue');
        else if (act === 'citymap') locateOnMap(target, 'city');
        else if (act === 'gmaps') locateOnMap('', 'gmaps');
        else if (act === 'nav') navigateTo(target);
        return;
      }

      const togglePicker = e.target.closest('[data-toggle-picker]');
      if (togglePicker) {
        const id = togglePicker.dataset.togglePicker;
        const pop = document.getElementById(`react-popover-${id}`);
        document.querySelectorAll('.react-popover').forEach((p) => { if (p !== pop) p.classList.add('hidden'); });
        pop?.classList.toggle('hidden');
        return;
      }

      const reactBtn = e.target.closest('[data-react-msg]');
      if (reactBtn) {
        const msgId = reactBtn.dataset.reactMsg;
        const rKey = reactBtn.dataset.reactKey;
        const list = state.messages[state.activeChannel] || [];
        const msg = list.find((m) => m.id === msgId);
        if (!msg) return;
        if (!msg.reactions) msg.reactions = {};
        const storeKey = `${msgId}:${rKey}`;
        const delta = state.userReactions[storeKey] ? -1 : 1;
        if (delta < 0) {
          delete state.userReactions[storeKey];
          msg.reactions[rKey] = Math.max(0, (msg.reactions[rKey] || 1) - 1);
        } else {
          state.userReactions[storeKey] = true;
          msg.reactions[rKey] = (msg.reactions[rKey] || 0) + 1;
        }
        safeSave(STORAGE_KEYS.REACTIONS, state.userReactions);
        persistAndBroadcastMessages();
        postToGas({ action: 'reactChat', channel: state.activeChannel, id: msgId, emoji: rKey, delta });
        renderChatMessages();
        return;
      }

      const replyBtn = e.target.closest('[data-reply-msg]');
      if (replyBtn) {
        if (!isLoggedInUser()) {
          showToast('Sign in or register an account to reply in chat.');
          if (window.RSTFFeatures?.openAuthModal) window.RSTFFeatures.openAuthModal('register');
          else openModal('modal-auth');
          return;
        }
        const msgId = replyBtn.dataset.replyMsg;
        const msg = (state.messages[state.activeChannel] || []).find((m) => m.id === msgId);
        if (!msg) return;
        const snippet = parseStickerMessage(msg.text) ? 'Mascot Sticker' : (msg.text || 'Photo').slice(0, 60);
        state.replyTo = { author: msg.author, snippet };
        const bar = document.getElementById('chat-reply-bar');
        const txt = document.getElementById('chat-reply-text');
        if (txt) txt.textContent = `Replying to ${msg.author}`;
        bar?.classList.remove('hidden');
        document.getElementById('chat-input')?.focus();
      }
    });

    document.getElementById('modal-detail-body')?.addEventListener('click', (e) => {
      const locBtn = e.target.closest('[data-modal-locate]');
      if (locBtn) { closeModal('modal-detail'); locateOnMap(locBtn.dataset.modalLocate, 'venue'); return; }
      const editBtn = e.target.closest('[data-modal-edit-exhibit]');
      if (editBtn) {
        closeModal('modal-detail');
        window.RSTFFeatures?.openExhibitSubmitModalById?.(editBtn.dataset.modalEditExhibit);
        return;
      }
      const discBtn = e.target.closest('[data-modal-discuss]');
      if (discBtn) {
        closeModal('modal-detail');
        state.activeChannel = 'exhibits';
        renderChatChannels();
        renderChatMessages();
        openChatPanel();
        const input = document.getElementById('chat-input');
        if (input) input.value = `Question about "${discBtn.dataset.modalDiscuss}": `;
      }
    });

    // Profile modal trigger (opened only from main header avatar)
    document.getElementById('btn-profile')?.addEventListener('click', openProfileModal);

    document.getElementById('btn-clear-cache')?.addEventListener('click', () => {
      try { Object.values(STORAGE_KEYS).forEach((k) => localStorage.removeItem(k)); } catch (_) {}
      state.messages = clone(DATA.SEED_MESSAGES);
      state.savedEvents = [];
      state.userReactions = {};
      state.userExhibitRatings = {};
      state.notifRead = false;
      state.notifReadDigest = '';
      state.readNotifIds = [];
      state.settings = clone(DATA.DEFAULT_SETTINGS);
      state.schedule = clone(DATA.SCHEDULE);
      state.exhibits = clone(DATA.EXHIBITS);
      state.unitLogos = clone(DATA.UNIT_LOGOS);
      state.faqs = clone(DATA.FAQS);
      state.emergencyContacts = clone(DATA.EMERGENCY_CONTACTS);
      state.merchItems = clone(DATA.MERCH_ITEMS);
      state.gallery = clone(DATA.GALLERY);
      applyMasterSwitchAndBranding();
      renderAllViews();
      closeModal('modal-profile');
      showToast('Local cache cleared.');
    });

    // Search & Notifications
    const searchInput = document.getElementById('global-search');
    searchInput?.addEventListener('input', (e) => {
      clearTimeout(searchTimer);
      const val = e.target.value;
      if (val.trim().startsWith('/')) {
        runGlobalSearch(val);
        return;
      }
      searchTimer = setTimeout(() => runGlobalSearch(val), 120);
    });
    searchInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const dropdown = document.getElementById('search-results');
        const firstHit = dropdown && !dropdown.classList.contains('hidden') ? dropdown.querySelector('.search-hit') : null;
        if (firstHit) {
          e.preventDefault();
          firstHit.click();
        }
      }
    });
    document.getElementById('btn-clear-search')?.addEventListener('click', () => {
      if (searchInput) searchInput.value = '';
      runGlobalSearch('');
    });
    document.getElementById('search-results')?.addEventListener('click', (e) => {
      const hit = e.target.closest('[data-hit-type]');
      if (!hit) return;
      document.getElementById('search-results')?.classList.add('hidden');
      const type = hit.dataset.hitType;
      const id = hit.dataset.hitId;
      if (searchInput && searchInput.value.trim().startsWith('/')) {
        searchInput.value = '';
        document.getElementById('btn-clear-search')?.classList.add('hidden');
      }
      if (type === 'nav') navigateTo(id);
      else if (type === 'map') locateOnMap('', id);
      else if (type === 'infotab') {
        navigateTo('info');
        activateInfoTab(id);
      } else if (type === 'venue') locateOnMap(id, 'venue');
      else if (type === 'action') {
        if (id === 'checkin') {
          if (window.RSTFFeatures?.openAttendanceModal) window.RSTFFeatures.openAttendanceModal();
          else if (isAttendanceEnabled()) document.getElementById('btn-header-checkin')?.click();
          else showToast('Venue Attendance Check-In is currently disabled by Admin.');
        }
        else if (id === 'submit-exhibit') {
          if (!canSubmitExhibit()) {
            showToast('Only signed-in Coaches and Student Participants can submit an exhibit.');
            return;
          }
          if (!canSubmitNewExhibit()) {
            document.getElementById('btn-hero-edit-exhibit')?.click();
            return;
          }
          document.getElementById('btn-hero-submit-exhibit')?.click();
        }
        else if (id === 'profile') openProfileModal();
      } else if (type === 'exhibit') openExhibitModal(id);
      else if (type === 'schedule') locateOnMap(id, 'venue');
      else if (type === 'spot') {
        locateOnMap('', 'gmaps');
        if (window.RSTFFeatures?.focusSpotById) window.RSTFFeatures.focusSpotById(id);
      } else if (type === 'merch') navigateTo('merch');
    });

    document.getElementById('btn-notifications')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const pop = document.getElementById('notifications-popover');
      pop?.classList.toggle('hidden');
      if (pop && !pop.classList.contains('hidden')) {
        renderNotifications();
      }
    });

    document.getElementById('btn-mark-notif-read')?.addEventListener('click', () => {
      markNotificationsRead();
      document.getElementById('notifications-popover')?.classList.add('hidden');
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.search-wrapper')) document.getElementById('search-results')?.classList.add('hidden');
      if (!e.target.closest('.notif-anchor')) document.getElementById('notifications-popover')?.classList.add('hidden');
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault();
        if (searchInput) {
          searchInput.focus();
          if (!searchInput.value.trim()) {
            searchInput.value = '/';
            runGlobalSearch('/');
          }
        }
      } else if (e.key === 'Escape') {
        document.querySelectorAll('.modal').forEach((m) => m.classList.add('hidden'));
        document.getElementById('search-results')?.classList.add('hidden');
        document.getElementById('notifications-popover')?.classList.add('hidden');
        closeMobileDrawer();
      }
    });

    window.addEventListener('resize', () => {
      updateFloatingBubbleVisibility();
      if (!isMobileViewport()) document.getElementById('chat-panel')?.classList.remove('mobile-open');
      if (!isTabletOverlayViewport()) {
        document.getElementById('chat-panel')?.classList.remove('tablet-open');
        document.getElementById('backdrop')?.classList.add('hidden');
      }
    });
  }

  function activateInfoTab(tabName, opts) {
    const options = opts || {};
    if (!options.skipHistory && state.view === 'info' && state.infoTab && state.infoTab !== tabName) {
      state.navHistory.push({ view: 'info', infoTab: state.infoTab, mapMode: state.mapMode });
      if (state.navHistory.length > 30) state.navHistory.shift();
      saveNavHistoryToIdb();
    }
    state.infoTab = tabName;
    document.querySelectorAll('[data-info-tab]').forEach((b) => b.classList.toggle('active', b.dataset.infoTab === tabName));
    document.querySelectorAll('.info-panel').forEach((p) => p.classList.toggle('active', p.id === `info-panel-${tabName}`));
  }

  function initMynaStickers() {
    const mynaClicks = {};

    document.addEventListener('click', (e) => {
      const sticker = e.target.closest('.myna-sticker');
      if (!sticker || sticker.classList.contains('peeled') || sticker.classList.contains('peeling-away')) return;

      const id = sticker.dataset.mynaId || 'myna-default';
      mynaClicks[id] = (mynaClicks[id] || 0) + 1;
      const count = mynaClicks[id];

      // Spawn sparkles on tap
      const sparklesBox = sticker.querySelector('.myna-sparkles');
      if (sparklesBox) {
        sparklesBox.innerHTML = '';
        const glyphs = ['✦', '★', '✨', '✧', '✦', '★', '✨'];
        const vectors = [
          [-28, -26], [28, -24], [-34, 4], [34, 2], [-18, -38], [18, -36], [0, -42]
        ];
        vectors.forEach(([vx, vy], idx) => {
          const dot = document.createElement('span');
          dot.className = 'myna-sparkle-dot';
          dot.textContent = glyphs[idx % glyphs.length];
          dot.style.setProperty('--sx', `${vx}px`);
          dot.style.setProperty('--sy', `${vy}px`);
          dot.style.animationDelay = `${idx * 30}ms`;
          sparklesBox.appendChild(dot);
        });
      }

      sticker.classList.remove('sparkling');
      void sticker.offsetWidth;
      sticker.classList.add('sparkling');
      setTimeout(() => sticker.classList.remove('sparkling'), 650);

      if (count === 1) {
        return;
      } else if (count === 2) {
        sticker.classList.add('peel-stage-1');
      } else {
        sticker.classList.remove('peel-stage-1');
        sticker.classList.add('peeling-away');
        setTimeout(() => {
          sticker.classList.add('peeled');
        }, 620);
      }
    });
  }

  function initPwaInstall() {
    if ('serviceWorker' in navigator && !window.__RSTF_IS_STANDALONE__ &&
        (window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('./sw.js').then((reg) => reg.update()).catch(() => {});
    }

    let deferredPrompt = null;
    const banner = document.getElementById('install-app-banner');
    const sidebarBtn = document.getElementById('btn-install-app');
    const modalTriggerBtn = document.getElementById('btn-modal-trigger-install');
    const isStandalone = window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
    const dismissed = Boolean(safeLoad('rstf2026_install_dismissed', false));

    if (isStandalone) {
      banner?.classList.add('hidden');
      if (sidebarBtn) sidebarBtn.textContent = '✓ App Installed on Device';
      return;
    }

    if (isMobileViewport() && !dismissed && !window.__RSTF_IS_STANDALONE__) {
      banner?.classList.remove('hidden');
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      if (!dismissed) banner?.classList.remove('hidden');
      modalTriggerBtn?.classList.remove('hidden');
    });

    window.addEventListener('appinstalled', () => {
      deferredPrompt = null;
      banner?.classList.add('hidden');
      modalTriggerBtn?.classList.add('hidden');
      if (sidebarBtn) sidebarBtn.textContent = '✓ App Installed on Device';
      showToast('2026 RSTF Companion App installed on your home screen!');
    });

    async function handleInstallAction() {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        try {
          const choice = await deferredPrompt.userChoice;
          if (choice && choice.outcome === 'accepted') {
            banner?.classList.add('hidden');
          }
        } catch (_) {}
        deferredPrompt = null;
        closeModal('modal-install-guide');
      } else {
        openModal('modal-install-guide');
      }
    }

    sidebarBtn?.addEventListener('click', () => { closeMobileDrawer(); handleInstallAction(); });
    document.getElementById('btn-install-banner-go')?.addEventListener('click', handleInstallAction);
    modalTriggerBtn?.addEventListener('click', handleInstallAction);
    document.getElementById('btn-install-banner-close')?.addEventListener('click', () => {
      banner?.classList.add('hidden');
      safeSave('rstf2026_install_dismissed', true);
    });
  }

  const COMIC_STRIPS = [
    {
      num: 1,
      src: './rstf-comic.webp',
      title: 'RSTF & NSTF: The Biggest Science Stage',
      subtitle: 'Issue 1 · What It Is & The Climb'
    },
    {
      num: 2,
      src: './rstf-comic-2.webp',
      title: 'The Journey to RSTF',
      subtitle: 'Issue 2 · What It Takes to Get There'
    },
    {
      num: 3,
      src: './rstf-comic-3.webp',
      title: 'ISEF Rules & Guidelines',
      subtitle: 'Issue 3 · Official Playbook'
    },
    {
      num: 4,
      src: './rstf-comic-4.webp?v=2.14.22',
      title: 'What to Expect & Enjoy at ISEF!',
      subtitle: 'Issue 4 · The Grandest Science Stage'
    },
    {
      num: 5,
      src: './rstf-comic-5.webp',
      title: 'Your Ideas Matter, and They Matter Now!',
      subtitle: 'Issue 5 · Start Early, Be ISEF Ready'
    },
    {
      num: 6,
      src: './rstf-comic-6.webp',
      title: 'You Are the One! We Need You!',
      subtitle: 'Issue 6 · Start Your Science Journey'
    }
  ];

  let openComicViewer = () => {};
  let openComicLibrary = () => {};
  let openDailyComicIfDueFn = () => false;

  function initDailyComicViewer() {
    const overlay = document.getElementById('daily-comic-overlay');
    const viewport = document.getElementById('comic-viewport');
    const stage = document.getElementById('comic-stage');
    const img = document.getElementById('comic-strip-img');
    const closeBtn = document.getElementById('btn-close-comic');
    const backBtn = document.getElementById('btn-comic-back-library');
    const hintEl = document.getElementById('comic-gesture-hint');
    const libraryOverlay = document.getElementById('comic-library-overlay');
    const libraryGrid = document.getElementById('comic-library-grid');
    const closeLibraryBtn = document.getElementById('btn-close-comic-library');
    if (!overlay || !viewport || !stage || !img) return;

    const MIN_SCALE = 1;
    const MAX_SCALE = 4.5;
    let scale = 1;
    let tx = 0;
    let ty = 0;
    let hintTimer = null;
    let openedFromLibrary = false;

    let isDragging = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let dragStartTx = 0;
    let dragStartTy = 0;

    let isPinching = false;
    let pinchStartDist = 0;
    let pinchStartScale = 1;
    let pinchLocalX = 0;
    let pinchLocalY = 0;

    let lastTapTime = 0;
    let lastTapX = 0;
    let lastTapY = 0;

    function clampTransform() {
      scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, scale));
      if (scale <= 1.01) {
        scale = 1;
        tx = 0;
        ty = 0;
        return;
      }
      const vw = viewport.clientWidth || window.innerWidth;
      const vh = viewport.clientHeight || window.innerHeight;
      const baseW = img.offsetWidth || vw;
      const baseH = img.offsetHeight || vh;
      const scaledW = baseW * scale;
      const scaledH = baseH * scale;
      const extraPad = 24;
      const maxTx = scaledW > vw ? (scaledW - vw) / 2 + extraPad : 0;
      const maxTy = scaledH > vh ? (scaledH - vh) / 2 + extraPad : 0;
      tx = Math.max(-maxTx, Math.min(maxTx, tx));
      ty = Math.max(-maxTy, Math.min(maxTy, ty));
    }

    function applyTransform(animate = false) {
      clampTransform();
      stage.classList.toggle('is-animating', Boolean(animate));
      stage.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
    }

    function resetView(animate = false) {
      scale = 1;
      tx = 0;
      ty = 0;
      applyTransform(animate);
    }

    function hideHint() {
      if (hintTimer) {
        clearTimeout(hintTimer);
        hintTimer = null;
      }
      hintEl?.classList.add('fade-out');
    }

    function showHintTemporarily() {
      if (!hintEl) return;
      hintEl.classList.remove('fade-out');
      if (hintTimer) clearTimeout(hintTimer);
      hintTimer = setTimeout(() => {
        hintEl.classList.add('fade-out');
      }, 3600);
    }

    function zoomAroundClientPoint(nextScale, clientX, clientY, animate = false) {
      const rect = viewport.getBoundingClientRect();
      const relX = clientX - (rect.left + rect.width / 2);
      const relY = clientY - (rect.top + rect.height / 2);
      const localX = (relX - tx) / scale;
      const localY = (relY - ty) / scale;
      scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, nextScale));
      if (scale <= 1.01) {
        scale = 1;
        tx = 0;
        ty = 0;
      } else {
        tx = relX - localX * scale;
        ty = relY - localY * scale;
      }
      applyTransform(animate);
    }

    function syncBodyScrollLock() {
      const anyOpen = !overlay.classList.contains('hidden') ||
        (libraryOverlay && !libraryOverlay.classList.contains('hidden'));
      document.body.classList.toggle('comic-viewer-open', Boolean(anyOpen));
    }

    function closeLibrary() {
      if (!libraryOverlay) return;
      libraryOverlay.classList.add('hidden');
      syncBodyScrollLock();
    }

    function closeComic(returnToLibrary = false) {
      overlay.classList.add('hidden');
      isDragging = false;
      isPinching = false;
      viewport.classList.remove('is-dragging');
      if (hintTimer) {
        clearTimeout(hintTimer);
        hintTimer = null;
      }
      if (!returnToLibrary && libraryOverlay) {
        libraryOverlay.classList.add('hidden');
      }
      if (!returnToLibrary) {
        openedFromLibrary = false;
      }
      syncBodyScrollLock();
      safeSave(STORAGE_KEYS.COMIC_SEEN_DATE, getPhDateKey());
    }

    function renderComicLibrary() {
      if (!libraryGrid || libraryGrid.childElementCount > 0) return;
      libraryGrid.innerHTML = COMIC_STRIPS.map((comic, idx) => `
        <button type="button" class="comic-thumb-card" role="listitem" data-comic-idx="${idx}" aria-label="Read Issue ${comic.num}: ${escapeHtml(comic.title)}">
          <div class="comic-thumb-media">
            <span class="comic-thumb-num">#${comic.num}</span>
            <img src="${comic.src}" alt="Issue ${comic.num}: ${escapeHtml(comic.title)}" class="comic-thumb-img" loading="lazy" decoding="async" />
          </div>
          <div class="comic-thumb-meta">
            <span class="comic-thumb-title">${escapeHtml(comic.title)}</span>
            <span class="comic-thumb-sub">${escapeHtml(comic.subtitle)}</span>
          </div>
        </button>
      `).join('');

      libraryGrid.addEventListener('click', (e) => {
        const card = e.target.closest('.comic-thumb-card');
        if (!card) return;
        const idx = Number(card.dataset.comicIdx);
        if (Number.isInteger(idx) && COMIC_STRIPS[idx]) {
          openComicViewer(false, idx, { fromLibrary: true });
        }
      });
    }

    openComicLibrary = () => {
      if (!libraryOverlay) {
        openComicViewer(false, 0, { fromLibrary: false });
        return;
      }
      renderComicLibrary();
      libraryOverlay.classList.remove('hidden');
      libraryOverlay.scrollTop = 0;
      syncBodyScrollLock();
    };

    openComicViewer = (markDailySeen = true, comicIndex = 0, opts = {}) => {
      const safeIdx = Number.isInteger(comicIndex) && COMIC_STRIPS[comicIndex] ? comicIndex : 0;
      const comic = COMIC_STRIPS[safeIdx];
      openedFromLibrary = Boolean(opts && opts.fromLibrary);
      if (img.getAttribute('src') !== comic.src) {
        img.setAttribute('src', comic.src);
      }
      img.setAttribute('alt', `${comic.title} — RSTF Comic Strip #${comic.num}`);
      overlay.setAttribute('aria-label', `${comic.title} Comic Strip`);
      backBtn?.classList.toggle('hidden', !openedFromLibrary);
      resetView(false);
      overlay.classList.remove('hidden');
      syncBodyScrollLock();
      if (markDailySeen) {
        safeSave(STORAGE_KEYS.COMIC_SEEN_DATE, getPhDateKey());
      }
      showHintTemporarily();
    };

    backBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      closeComic(true);
    });

    closeBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      closeComic(false);
    });

    closeLibraryBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      closeLibrary();
    });

    libraryOverlay?.addEventListener('click', (e) => {
      if (e.target === libraryOverlay) {
        closeLibrary();
      }
    });

    // Touch gestures: 2-finger pinch-to-zoom + 1-finger 4-way swipe/pan + double-tap zoom
    viewport.addEventListener('touchstart', (e) => {
      if (overlay.classList.contains('hidden')) return;
      hideHint();
      stage.classList.remove('is-animating');
      const touches = e.touches;

      if (touches.length === 2) {
        isPinching = true;
        isDragging = false;
        const t0 = touches[0];
        const t1 = touches[1];
        pinchStartDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY) || 1;
        pinchStartScale = scale;
        const rect = viewport.getBoundingClientRect();
        const midX = (t0.clientX + t1.clientX) / 2 - (rect.left + rect.width / 2);
        const midY = (t0.clientY + t1.clientY) / 2 - (rect.top + rect.height / 2);
        pinchLocalX = (midX - tx) / scale;
        pinchLocalY = (midY - ty) / scale;
        return;
      }

      if (touches.length === 1) {
        const t = touches[0];
        const now = Date.now();
        const tapDist = Math.hypot(t.clientX - lastTapX, t.clientY - lastTapY);
        if (now - lastTapTime < 280 && tapDist < 30) {
          lastTapTime = 0;
          isDragging = false;
          if (scale > 1.15) {
            resetView(true);
          } else {
            zoomAroundClientPoint(2.25, t.clientX, t.clientY, true);
          }
          return;
        }
        lastTapTime = now;
        lastTapX = t.clientX;
        lastTapY = t.clientY;

        isPinching = false;
        isDragging = true;
        dragStartX = t.clientX;
        dragStartY = t.clientY;
        dragStartTx = tx;
        dragStartTy = ty;
      }
    }, { passive: true });

    viewport.addEventListener('touchmove', (e) => {
      if (overlay.classList.contains('hidden')) return;
      const touches = e.touches;
      if (touches.length === 2 && isPinching) {
        e.preventDefault();
        const t0 = touches[0];
        const t1 = touches[1];
        const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY) || 1;
        const nextScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, pinchStartScale * (dist / pinchStartDist)));
        const rect = viewport.getBoundingClientRect();
        const midX = (t0.clientX + t1.clientX) / 2 - (rect.left + rect.width / 2);
        const midY = (t0.clientY + t1.clientY) / 2 - (rect.top + rect.height / 2);
        scale = nextScale;
        tx = midX - pinchLocalX * scale;
        ty = midY - pinchLocalY * scale;
        applyTransform(false);
        return;
      }

      if (touches.length === 1 && isDragging) {
        e.preventDefault();
        const t = touches[0];
        tx = dragStartTx + (t.clientX - dragStartX);
        ty = dragStartTy + (t.clientY - dragStartY);
        applyTransform(false);
      }
    }, { passive: false });

    viewport.addEventListener('touchend', (e) => {
      if (overlay.classList.contains('hidden')) return;
      const touches = e.touches;
      if (touches.length === 1 && isPinching) {
        // Seamlessly transition from pinch to 1-finger pan without jumping
        isPinching = false;
        isDragging = true;
        dragStartX = touches[0].clientX;
        dragStartY = touches[0].clientY;
        dragStartTx = tx;
        dragStartTy = ty;
        return;
      }
      if (touches.length === 0) {
        isPinching = false;
        isDragging = false;
        if (scale <= 1.04) resetView(true);
      }
    }, { passive: true });

    viewport.addEventListener('touchcancel', () => {
      isPinching = false;
      isDragging = false;
      if (scale <= 1.04) resetView(true);
    }, { passive: true });

    // Desktop mouse drag, wheel zoom, and double-click zoom
    viewport.addEventListener('mousedown', (e) => {
      if (e.button !== 0 || overlay.classList.contains('hidden')) return;
      hideHint();
      stage.classList.remove('is-animating');
      isDragging = true;
      viewport.classList.add('is-dragging');
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      dragStartTx = tx;
      dragStartTy = ty;
    });

    window.addEventListener('mousemove', (e) => {
      if (!isDragging || overlay.classList.contains('hidden')) return;
      tx = dragStartTx + (e.clientX - dragStartX);
      ty = dragStartTy + (e.clientY - dragStartY);
      applyTransform(false);
    });

    window.addEventListener('mouseup', () => {
      if (!isDragging) return;
      isDragging = false;
      viewport.classList.remove('is-dragging');
    });

    viewport.addEventListener('wheel', (e) => {
      if (overlay.classList.contains('hidden')) return;
      e.preventDefault();
      hideHint();
      const factor = e.deltaY < 0 ? 1.16 : 0.86;
      zoomAroundClientPoint(scale * factor, e.clientX, e.clientY, false);
    }, { passive: false });

    viewport.addEventListener('dblclick', (e) => {
      if (overlay.classList.contains('hidden')) return;
      hideHint();
      if (scale > 1.15) {
        resetView(true);
      } else {
        zoomAroundClientPoint(2.25, e.clientX, e.clientY, true);
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!overlay.classList.contains('hidden')) {
          closeComic(openedFromLibrary);
        } else if (libraryOverlay && !libraryOverlay.classList.contains('hidden')) {
          closeLibrary();
        }
      }
    });

    window.addEventListener('resize', () => {
      if (!overlay.classList.contains('hidden')) {
        applyTransform(false);
      }
    });

    // Sidebar Explore nav opens the full comic strip thumbnail library
    document.getElementById('btn-sidebar-comic')?.addEventListener('click', () => {
      closeMobileDrawer();
      openComicLibrary();
    });

    openDailyComicIfDueFn = () => {
      if (state.settings.appActive === false) return false;
      const todayKey = getPhDateKey();
      const lastSeenKey = String(safeLoad(STORAGE_KEYS.COMIC_SEEN_DATE, '') || '');
      if (lastSeenKey !== todayKey) {
        openComicViewer(true, 0, { fromLibrary: false });
        return true;
      }
      return false;
    };
  }

  function init() {
    hydrateState();
    initBroadcastSync();
    syncProfileUI();
    applyMasterSwitchAndBranding();
    renderStickerTray();
    renderAllViews();
    updateUnreadBadges();
    bindEvents();
    document.getElementById('btn-cache-offline')?.addEventListener('click', () => {
      closeMobileDrawer();
      cacheAppForOffline();
    });
    syncAiAvailabilityUI();
    updateFloatingBubbleVisibility();
    initPwaInstall();
    initSwipeBackNavigation();
    initMynaStickers();
    initDailyComicViewer();
    startCloudPolling();
    hydrateFromIndexedDb();

    appInitialized = true;
    while (readyCallbacks.length) {
      const fn = readyCallbacks.shift();
      try { fn(); } catch (_) {}
    }

    // Fallback if tutorial.js did not load
    setTimeout(() => {
      if (!window.RSTFTutorial) {
        openDailyComicIfDueFn();
      }
    }, 200);

    const hashView = window.location.hash.replace('#', '');
    if (['home', 'events', 'info', 'maps', 'merch'].includes(hashView)) {
      navigateTo(hashView, { skipHash: true, isBack: true });
    }
  }

  window.RSTFApp = {
    STORAGE_KEYS,
    navigateTo,
    locateOnMap,
    openChatPanel,
    closeOrToggleChatPanel,
    openMobileDrawer,
    closeMobileDrawer,
    activateInfoTab,
    getPhDateKey,
    isLoggedInUser,
    openModal,
    closeModal,
    showToast,
    withButtonLoading,
    postToGas,
    refreshCloud: () => fetchGasBootstrap(false),
    getState: () => state,
    getData: () => DATA,
    clone,
    escapeHtml,
    safeLoad,
    safeSave,
    formatNowTime,
    compressImageFile,
    appendChatMessage,
    canSubmitExhibit,
    hasSubmittedExhibit,
    canSubmitNewExhibit,
    isAiRateLimited,
    setAiRateLimitCooldown,
    syncAiAvailabilityUI,
    friendlyAiError,
    openProfileModal,
    openComicViewer: (idx = 0) => openComicViewer(false, idx, { fromLibrary: false }),
    openComicLibrary: () => openComicLibrary(),
    openDailyComicIfDue: () => openDailyComicIfDueFn(),
    handleRstfDeepLink,
    syncProfileUI,
    renderAllViews,
    renderNotifications,
    applyRemoteOrLocalPayload,
    resolveSafeAssetUrl,
    getAvatarMarkup,
    getActiveMapDataset,
    getFallbackLogo: () => FALLBACK_LOGO,
    getFallbackBanner: () => FALLBACK_BANNER,
    onReady: (fn) => {
      if (appInitialized) {
        try { fn(); } catch (_) {}
      } else {
        readyCallbacks.push(fn);
      }
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
