// ============================================================================
// «КВАРТИРА № 404» v3.7.10 — Рушій гри (карта Києва, офіс, iPhone, CCTV, допити)
// ============================================================================

(function () {
  const APP_VERSION = "3.7.10";
  const DATA = window.CASE_DATA;
  // Стабільний ключ збережень у localStorage — не змінювати без міграції, щоб не втратити прогрес гравців
  const STORAGE_KEY = "kvartyra404_save_v2";

  function defaultState() {
    return {
      started: false,
      activeTab: "map",
      activeSubtab: "evidence",
      evidenceFilter: "all",
      collectedEvidence: ["ev_box_note"],
      unseenEvidence: [],
      activeRoom: "living",
      detectiveLocation: "office",
      visitedLocations: ["office"],
      mapAutoEnter: true,
      inspectedZones: [],
      selectedZone: null,
      phonePasscodeUnlocked: false,
      phoneView: "home",
      phoneSubId: null,
      callFilter: "all",
      unlockedNotes: [],
      openTranscripts: {},
      photoExifOpen: false,
      activeCctv: "cam_2140",
      compareMode: false,
      compareLeft: "cam_2140",
      compareRight: "cam_2214",
      activeSuspect: "olena",
      discoveredSuspects: ["olena"],
      newlyDiscoveredSuspects: [],
      openedChats: [],
      markoAddressKnown: false,
      questionsCollapsed: false,
      askedQuestions: {},
      brokenConfrontations: {},
      presentedTo: {},
      dialogueHistory: {
        marko: [{ kind: "suspect", speaker: DATA.suspects.marko.name, text: DATA.suspects.marko.intro }],
        olena: [{ kind: "suspect", speaker: DATA.suspects.olena.name, text: DATA.suspects.olena.intro }],
        roman: [{ kind: "suspect", speaker: DATA.suspects.roman.name, text: DATA.suspects.roman.intro }],
        daryna: [{ kind: "suspect", speaker: DATA.suspects.daryna.name, text: DATA.suspects.daryna.intro }]
      },
      boardLinksFound: [],
      verdictDraft: {},
      playerNotes: "",
      triggeredEvents: [],
      pendingStoryEvents: [],
      triggeredEventMeta: {},
      discoveredEventsEver: [],
      solvedTrueEnding: false,
      unlockedEndings: [],
      elapsedSeconds: 0,
      hintsUsed: 0,
      sfxEnabled: true
    };
  }

  const EVIDENCE_DISCOVERS_SUSPECTS = {
    ev_chat_daryna: [{ id: "daryna", reason: "листування в iPhone" }],
    ev_vault_1910: [
      { id: "daryna", reason: "нотатка «Східний: Особисте»" },
      { id: "roman", reason: "нотатка про керівника СБ «Атлант-Буд»" }
    ],
    ev_torn_note: [{ id: "roman", reason: "записка-погроза від «Атлант-Буд»" }],
    ev_parking_log: [{ id: "roman", reason: "пропуск СБ (Кривоніс) у паркінгу" }],
    ev_chat_marko: [{ id: "marko", reason: "листування в iPhone" }],
    ev_smart_speaker: [{ id: "marko", reason: "пристрій Marko-iPhone у Wi-Fi кв. 404" }],
    ev_vault_4827: [{ id: "marko", reason: "обліковий запис m.dorosh_sys у нотатці" }],
    ev_dvr_log: [{ id: "marko", reason: "сервісний логін фірми Марка Дороша" }],
    ev_traffic_cam: [{ id: "marko", reason: "маршрут седана на Осокорки" }]
  };

  function getDefaultDiscoveredSuspects() {
    if (!DATA.cityMap || !Array.isArray(DATA.cityMap.locations)) {
      return ["olena"];
    }
    const defaults = DATA.cityMap.locations
      .filter((loc) => loc.type === "suspect" && loc.discoveredByDefault && loc.suspectId)
      .map((loc) => loc.suspectId);
    return defaults.length ? defaults : ["olena"];
  }

  let state = loadState();
  let pinBuffer = "";
  let lockPinBuffer = "";
  let lockStep = "notifications"; // "notifications" | "passcode"
  let pendingLockApp = null;
  let selectedBoardNode = null;
  let rainAudio = null;
  let sfxCtx = null;
  let activeVoiceAudio = null;
  let activeVoiceSrc = null;
  let typewriterTimer = null;
  let typewriterFinishFn = null;
  let evidenceSearchQuery = "";
  let evidenceExpandAll = false;
  let expandedEvidenceIds = new Set();
  let presentModalFilter = "all";
  let selectedMapLocation = null;
  let selectedOfficeItem = null;
  let notebookReturnTab = null;
  let mapTravelAnim = null;

  const EVIDENCE_ORDER = Object.keys(DATA.evidence);
  const EVIDENCE_CATEGORIES = [
    { id: "all", label: "Усі", icon: "🗂️" },
    { id: "case", label: "Справа", icon: "📄" },
    { id: "apartment", label: "Квартира", icon: "🏠" },
    { id: "phone", label: "Телефон", icon: "📱" },
    { id: "surveillance", label: "Камери", icon: "📹" },
    { id: "interrogation", label: "Допити", icon: "🗣️" }
  ];

  function getEvidenceNumber(id) {
    const idx = EVIDENCE_ORDER.indexOf(id);
    return idx >= 0 ? String(idx + 1).padStart(2, "0") : "??";
  }

  function getCategoryIcon(cat) {
    const found = EVIDENCE_CATEGORIES.find((c) => c.id === cat);
    return found ? found.icon : "🔎";
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem("kvartyra404_save_v1");
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      const merged = Object.assign(defaultState(), parsed);
      if (!Array.isArray(merged.unlockedEndings)) merged.unlockedEndings = [];
      if (!Array.isArray(merged.unseenEvidence)) merged.unseenEvidence = [];
      if (!Array.isArray(merged.triggeredEvents)) merged.triggeredEvents = [];
      if (!Array.isArray(merged.pendingStoryEvents)) merged.pendingStoryEvents = [];
      if (!merged.triggeredEventMeta || typeof merged.triggeredEventMeta !== "object") {
        merged.triggeredEventMeta = {};
      }
      if (!Array.isArray(merged.discoveredEventsEver)) merged.discoveredEventsEver = [];
      merged.triggeredEvents.forEach((evId) => {
        if (!merged.discoveredEventsEver.includes(evId)) merged.discoveredEventsEver.push(evId);
      });
      if (!Array.isArray(merged.visitedLocations) || !merged.visitedLocations.length) {
        merged.visitedLocations = ["office"];
      } else {
        merged.visitedLocations = merged.visitedLocations.map((id) => (id === "phone" ? "office" : id));
      }
      if (!Array.isArray(merged.openedChats)) merged.openedChats = [];
      if (!Array.isArray(merged.newlyDiscoveredSuspects)) merged.newlyDiscoveredSuspects = [];

      const defaults = getDefaultDiscoveredSuspects();
      if (Array.isArray(parsed.discoveredSuspects) && parsed.discoveredSuspects.length > 0) {
        merged.discoveredSuspects = parsed.discoveredSuspects.filter((id) => Boolean(DATA.suspects[id]));
        defaults.forEach((id) => {
          if (!merged.discoveredSuspects.includes(id)) merged.discoveredSuspects.unshift(id);
        });
      } else {
        // Міграція старого збереження: відкриваємо тих, про кого гравець уже дізнався
        const inferred = new Set(defaults);
        (merged.collectedEvidence || []).forEach((evId) => {
          const entries = EVIDENCE_DISCOVERS_SUSPECTS[evId];
          if (entries) entries.forEach((item) => inferred.add(item.id));
        });
        if (merged.phonePasscodeUnlocked) inferred.add("daryna");
        Object.values(DATA.suspects).forEach((s) => {
          const talked = (merged.dialogueHistory?.[s.id]?.length || 0) > 1;
          const presented = (merged.presentedTo?.[s.id]?.length || 0) > 0;
          const broken = s.confrontations.some((c) => merged.brokenConfrontations?.[c.id]);
          const visited = (merged.visitedLocations || []).includes(s.id);
          if (talked || presented || broken || visited) inferred.add(s.id);
        });
        merged.discoveredSuspects = Array.from(inferred);
      }

      merged.newlyDiscoveredSuspects = merged.newlyDiscoveredSuspects.filter((id) =>
        merged.discoveredSuspects.includes(id)
      );
      if ((merged.collectedEvidence || []).includes("ev_chat_marko") || merged.openedChats.includes("chat_marko")) {
        merged.markoAddressKnown = true;
      }
      if (!merged.discoveredSuspects.includes(merged.activeSuspect)) {
        merged.activeSuspect = merged.discoveredSuspects[0] || "olena";
      }
      if (merged.detectiveLocation === "phone") merged.detectiveLocation = "office";
      if (merged.detectiveLocation === "surveillance") merged.detectiveLocation = "apt_404";
      if (
        !merged.detectiveLocation ||
        !DATA.cityMap?.nodes?.[merged.detectiveLocation] ||
        (DATA.suspects[merged.detectiveLocation] && !merged.discoveredSuspects.includes(merged.detectiveLocation))
      ) {
        merged.detectiveLocation = "office";
      }
      if (typeof merged.mapAutoEnter !== "boolean") merged.mapAutoEnter = true;
      if (merged.solvedTrueEnding && !merged.unlockedEndings.includes("true_ending")) {
        merged.unlockedEndings.push("true_ending");
      }
      return merged;
    } catch {
      return defaultState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }

  function hasEvidence(id) {
    return state.collectedEvidence.includes(id);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  // ==========================================================================
  // WEB AUDIO: ТАКТИЛЬНІ МІКРОЗВУКИ (SFX) ТА НІЧНИЙ ДОЩ
  // ==========================================================================
  function getSfxCtx() {
    if (!state.sfxEnabled) return null;
    try {
      if (!sfxCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        sfxCtx = new Ctx();
      }
      if (sfxCtx.state === "suspended") sfxCtx.resume();
      return sfxCtx;
    } catch {
      return null;
    }
  }

  function playTone(freq, duration, type = "sine", vol = 0.08, delay = 0) {
    const ctx = getSfxCtx();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  const SFX = {
    pinKey() { playTone(620, 0.06, "triangle", 0.05); },
    pinError() {
      playTone(190, 0.14, "sawtooth", 0.06, 0);
      playTone(150, 0.18, "sawtooth", 0.06, 0.12);
    },
    pinUnlock() {
      playTone(523.25, 0.14, "sine", 0.08, 0);
      playTone(659.25, 0.14, "sine", 0.08, 0.09);
      playTone(783.99, 0.28, "sine", 0.09, 0.18);
    },
    evidenceFound() {
      playTone(440, 0.12, "triangle", 0.06, 0);
      playTone(587.33, 0.22, "sine", 0.07, 0.08);
    },
    forensicHit() {
      playTone(587.33, 0.12, "triangle", 0.08, 0);
      playTone(880, 0.26, "sine", 0.09, 0.09);
    },
    forensicMiss() {
      playTone(230, 0.12, "triangle", 0.05, 0);
    },
    contradictionBoom() {
      playTone(98, 0.42, "sawtooth", 0.11, 0);
      playTone(146.83, 0.45, "triangle", 0.1, 0.04);
      playTone(220, 0.5, "sine", 0.07, 0.1);
      if (navigator.vibrate) { try { navigator.vibrate([40, 30, 70]); } catch {} }
    },
    threadConnect() {
      playTone(392, 0.11, "triangle", 0.07, 0);
      playTone(523.25, 0.2, "sine", 0.08, 0.07);
    },
    mapDepart() {
      playTone(135, 0.14, "triangle", 0.055, 0);
      playTone(185, 0.18, "sine", 0.05, 0.08);
    },
    mapArrive() {
      playTone(493.88, 0.12, "triangle", 0.06, 0);
      playTone(659.25, 0.22, "sine", 0.075, 0.08);
    },
    verdictSuccess() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => playTone(f, 0.28, "sine", 0.08, i * 0.1));
    },
    twistAlert() {
      playTone(329.63, 0.14, "triangle", 0.09, 0);
      playTone(466.16, 0.18, "sawtooth", 0.07, 0.11);
      playTone(311.13, 0.32, "triangle", 0.09, 0.24);
      if (navigator.vibrate) { try { navigator.vibrate([35, 45, 60]); } catch {} }
    }
  };

  function toggleSfx() {
    state.sfxEnabled = !state.sfxEnabled;
    saveState();
    const btn = document.getElementById("sfx-btn");
    btn.textContent = state.sfxEnabled ? "🔔" : "🔕";
    btn.classList.toggle("active-sound", state.sfxEnabled);
    btn.setAttribute("aria-pressed", String(state.sfxEnabled));
    if (state.sfxEnabled) SFX.pinKey();
  }

  function toggleRainSound() {
    const btn = document.getElementById("sound-btn");
    if (rainAudio && rainAudio.running) {
      rainAudio.gain.gain.setTargetAtTime(0.0001, rainAudio.ctx.currentTime, 0.2);
      setTimeout(() => {
        if (rainAudio && !rainAudio.running) rainAudio.ctx.suspend();
      }, 300);
      rainAudio.running = false;
      btn.textContent = "🔇";
      btn.classList.remove("active-sound");
      btn.setAttribute("aria-pressed", "false");
      return;
    }
    try {
      if (!rainAudio) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        const ctx = new AudioCtx();
        const bufferSize = 2 * ctx.sampleRate;
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const output = buffer.getChannelData(0);
        let lastOut = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          output[i] = (lastOut + 0.03 * white) / 1.03;
          lastOut = output[i];
          output[i] *= 1.6;
        }
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 950;
        const gain = ctx.createGain();
        gain.gain.value = 0.001;
        source.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        source.start();
        rainAudio = { ctx, gain, running: true };
      } else {
        rainAudio.ctx.resume();
        rainAudio.running = true;
      }
      rainAudio.gain.gain.setTargetAtTime(0.08, rainAudio.ctx.currentTime, 0.35);
      btn.textContent = "🌧️";
      btn.classList.add("active-sound");
      btn.setAttribute("aria-pressed", "true");
    } catch {
      showToast("АУДІО", "Браузер обмежив відтворення звуку.");
    }
  }

  function stopVoicePlayback() {
    if (activeVoiceAudio) {
      activeVoiceAudio.pause();
      activeVoiceAudio = null;
      activeVoiceSrc = null;
    }
    const di = document.getElementById("dynamic-island");
    if (di) di.classList.remove("playing");
  }

  // ---------- ВІДКРИТТЯ ФІГУРАНТІВ (КАРТА Й ДОПИТИ) ----------
  function isSuspectDiscovered(suspectId) {
    return Array.isArray(state.discoveredSuspects) && state.discoveredSuspects.includes(suspectId);
  }

  function getDiscoveredSuspects() {
    return Object.values(DATA.suspects).filter((s) => isSuspectDiscovered(s.id));
  }

  function getUndiscoveredSuspects() {
    return Object.values(DATA.suspects).filter((s) => !isSuspectDiscovered(s.id));
  }

  function discoverSuspect(suspectId, reason = "", silent = false) {
    if (!suspectId || !DATA.suspects[suspectId]) return false;
    if (!Array.isArray(state.discoveredSuspects)) {
      state.discoveredSuspects = getDefaultDiscoveredSuspects();
    }
    if (state.discoveredSuspects.includes(suspectId)) return false;

    state.discoveredSuspects.push(suspectId);
    if (!Array.isArray(state.newlyDiscoveredSuspects)) state.newlyDiscoveredSuspects = [];
    if (!state.newlyDiscoveredSuspects.includes(suspectId)) {
      state.newlyDiscoveredSuspects.push(suspectId);
    }
    saveState();
    updateCounters();

    if (!silent) {
      const s = DATA.suspects[suspectId];
      const loc = getMapLocationById(suspectId);
      const subtitle = reason
        ? `${s.name} (${loc ? loc.district : s.role}) — ${reason}`
        : `${s.name} · ${loc ? loc.district : s.role}`;
      SFX.mapArrive();
      showToast("🗺️ НОВА ЛЮДИНА НА КАРТІ", subtitle, "interrogation");
    }

    if (state.activeTab === "map") renderCityMap();
    if (state.activeTab === "interrogations") renderInterrogations(false);
    return true;
  }

  function markSuspectSeen(suspectId) {
    if (!suspectId || !Array.isArray(state.newlyDiscoveredSuspects)) return;
    if (!state.newlyDiscoveredSuspects.includes(suspectId)) return;
    state.newlyDiscoveredSuspects = state.newlyDiscoveredSuspects.filter((id) => id !== suspectId);
    saveState();
    updateCounters();
  }

  function syncEvidenceSuspectDiscoveries(evId, silent = false) {
    if (evId === "ev_chat_marko") {
      state.markoAddressKnown = true;
    }
    const entries = EVIDENCE_DISCOVERS_SUSPECTS[evId];
    if (!entries) return;
    entries.forEach((item) => discoverSuspect(item.id, item.reason, silent));
  }

  // ---------- ДОКАЗИ ТА TOAST ----------
  function collectEvidence(id, silent = false) {
    if (!id || !DATA.evidence[id] || hasEvidence(id)) return false;
    state.collectedEvidence.push(id);
    if (!state.unseenEvidence.includes(id)) {
      state.unseenEvidence.push(id);
    }
    saveState();
    updateCounters();
    if (!silent) {
      SFX.evidenceFound();
      const ev = DATA.evidence[id];
      showToast(`ДОКАЗ № ${getEvidenceNumber(id)} · У БЛОКНОТІ`, `${ev.icon} ${ev.title}`, ev.category);
    }
    syncEvidenceSuspectDiscoveries(id, false);
    return true;
  }

  function showToast(label, text, category = "") {
    const container = document.getElementById("toast-container");
    const el = document.createElement("div");
    el.className = "toast";
    if (category) el.dataset.cat = category;
    el.innerHTML = `<strong>${escapeHtml(label)}</strong><span>${escapeHtml(text)}</span>`;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transition = "opacity 0.3s ease";
      setTimeout(() => el.remove(), 320);
    }, 3600);
  }

  // ---------- ПОВНОЕКРАННИЙ LIGHTBOX (ЗУМ) ----------
  function openLightboxImage(src, title) {
    const modal = document.getElementById("lightbox-modal");
    const stage = document.getElementById("lightbox-stage");
    const zoomBtn = document.getElementById("lightbox-zoom-btn");
    document.getElementById("lightbox-title").textContent = title || "Перегляд зображення";
    stage.innerHTML = `<img src="${src}" alt="${escapeHtml(title || "")}" class="lightbox-img" id="lb-target" />`;
    zoomBtn.dataset.zoomed = "0";
    zoomBtn.textContent = "🔍 Збільшити 1.7×";
    modal.classList.remove("hidden");
  }

  function openLightboxHtml(html, title) {
    const modal = document.getElementById("lightbox-modal");
    const stage = document.getElementById("lightbox-stage");
    const zoomBtn = document.getElementById("lightbox-zoom-btn");
    document.getElementById("lightbox-title").textContent = title || "Перегляд документа";
    stage.innerHTML = `<div class="lightbox-doc-wrap" id="lb-target">${html}</div>`;
    zoomBtn.dataset.zoomed = "0";
    zoomBtn.textContent = "🔍 Збільшити";
    modal.classList.remove("hidden");
  }

  // ---------- ЖИВІ ПОВОРОТИ СПРАВИ (НАСЛІДКИ РІШЕНЬ НА ДОПИТАХ) ----------
  function getStoryEventsList() {
    return Array.isArray(DATA.storyEvents) ? DATA.storyEvents : [];
  }

  function getStoryEventById(id) {
    return getStoryEventsList().find((e) => e.id === id) || null;
  }

  function hasStoryEvent(id) {
    return Array.isArray(state.triggeredEvents) && state.triggeredEvents.includes(id);
  }

  function getActiveStoryEvents() {
    const ids = Array.isArray(state.triggeredEvents) ? state.triggeredEvents : [];
    return ids.map((id) => getStoryEventById(id)).filter(Boolean);
  }

  function getStoryEventMessage(ev, evidenceId) {
    if (!ev) return "";
    if (ev.messageByEvidence && evidenceId && ev.messageByEvidence[evidenceId]) {
      return ev.messageByEvidence[evidenceId];
    }
    if (ev.messageBeforeBreak) {
      for (const [bId, altMsg] of Object.entries(ev.messageBeforeBreak)) {
        if (!state.brokenConfrontations[bId]) return altMsg;
      }
    }
    return ev.message;
  }

  function getEffectiveMapOverride(locId) {
    const active = getActiveStoryEvents();
    let result = null;
    active.forEach((ev) => {
      if (ev.mapEffects && ev.mapEffects[locId]) {
        result = Object.assign({}, result || {}, ev.mapEffects[locId], {
          eventId: ev.id,
          icon: ev.icon
        });
      }
    });
    return result;
  }

  function getSuspectEventStatuses(suspectId) {
    return getActiveStoryEvents()
      .filter((ev) => ev.suspectStatus && ev.suspectStatus[suspectId])
      .map((ev) => ({
        id: ev.id,
        icon: ev.icon,
        tone: ev.tone || "amber",
        text: ev.suspectStatus[suspectId]
      }));
  }

  function getInvestigationStyle(eventsList) {
    const list = Array.isArray(eventsList) ? eventsList : getActiveStoryEvents();
    const ids = new Set(list.map((e) => e.id));
    const total = getStoryEventsList().length;
    if (list.length === 0) {
      return { label: "Тиха операція", icon: "🛡️", detail: "без єдиного витоку", tone: "success" };
    }
    if (total > 0 && list.length >= total) {
      return { label: "Повний шторм", icon: "⚡", detail: `усі ${total} повороти справи`, tone: "amber" };
    }
    if (ids.has("ev_twist_marko_spooked")) {
      return { label: "На межі зриву", icon: "🚨", detail: "нічне перехоплення перед мостом", tone: "danger" };
    }
    if (ids.has("ev_twist_olena_scoop")) {
      return { label: "Гучний резонанс", icon: "📰", detail: "розкриття під тиском преси", tone: "amber" };
    }
    if (ids.has("ev_twist_daryna_exposed")) {
      return { label: "Ризикована гра", icon: "⚠️", detail: "ціною витоку інформації", tone: "danger" };
    }
    return { label: "Польова розвідка", icon: "📸", detail: "з ризикованою допомогою Дарини", tone: "amber" };
  }

  function queueStoryEventIfMatched(suspect, evidenceId) {
    if (!suspect || !evidenceId) return null;
    const ev = getStoryEventsList().find(
      (item) => item.suspectId === suspect.id && Array.isArray(item.evidenceIds) && item.evidenceIds.includes(evidenceId)
    );
    if (!ev) return null;
    if (!Array.isArray(state.triggeredEvents)) state.triggeredEvents = [];
    if (!Array.isArray(state.pendingStoryEvents)) state.pendingStoryEvents = [];
    if (state.triggeredEvents.includes(ev.id)) return null;
    if (state.pendingStoryEvents.some((p) => p.id === ev.id)) return null;

    state.pendingStoryEvents.push({ id: ev.id, evidenceId });
    return ev;
  }

  function refreshActiveView() {
    if (state.activeTab === "apartment") renderApartment();
    if (state.activeTab === "map") renderCityMap();
    if (state.activeTab === "phone") renderPhone();
    if (state.activeTab === "surveillance") renderSurveillance();
    if (state.activeTab === "interrogations") renderInterrogations(false);
    if (state.activeTab === "notebook") renderNotebook();
  }

  function openStoryEventModal(ev, evidenceId = null, isReplay = false) {
    if (!ev) return;
    const modal = document.getElementById("story-event-modal");
    const box = document.getElementById("story-event-content");
    if (!modal || !box) return;

    const msgText = getStoryEventMessage(ev, evidenceId);
    const totalEvents = getStoryEventsList().length;
    const countNow = (state.triggeredEvents || []).length;

    box.innerHTML = `
      <div class="story-event-top">
        <span class="story-event-badge ${ev.tone || "amber"}">${ev.icon} ${escapeHtml(ev.badge)}</span>
        <span class="story-event-counter">Поворот ${countNow} / ${totalEvents}</span>
      </div>
      <div class="story-event-sender-row">
        <img loading="lazy" decoding="async" src="${ev.portrait}" alt="${escapeHtml(ev.sender)}" class="story-event-avatar" />
        <div>
          <div class="story-event-sender">${escapeHtml(ev.sender)}</div>
          <h3 id="story-event-title" class="story-event-title">${escapeHtml(ev.title)}</h3>
        </div>
      </div>
      <div class="story-event-msg">${escapeHtml(msgText)}</div>
      <div class="story-event-impact">
        <strong>Що змінилося в справі:</strong>
        <span>${escapeHtml(ev.consequenceSummary)}</span>
      </div>
      <div class="story-event-actions">
        <button id="close-story-event-btn" class="btn btn-primary" type="button">
          ${isReplay ? "Закрити запис" : "Зрозуміло · Продовжити розслідування"}
        </button>
      </div>
    `;

    modal.classList.remove("hidden");

    const closeBtn = document.getElementById("close-story-event-btn");
    if (closeBtn) {
      closeBtn.addEventListener("click", () => {
        SFX.pinKey();
        modal.classList.add("hidden");
        refreshActiveView();
        if (!isReplay && state.pendingStoryEvents && state.pendingStoryEvents.length > 0) {
          setTimeout(() => flushPendingStoryEvents(), 160);
        }
      });
    }
  }

  function flushPendingStoryEvents() {
    if (!Array.isArray(state.pendingStoryEvents) || state.pendingStoryEvents.length === 0) {
      return false;
    }
    const modal = document.getElementById("story-event-modal");
    if (modal && !modal.classList.contains("hidden")) return false;

    const next = state.pendingStoryEvents.shift();
    const ev = getStoryEventById(next.id);
    if (!ev) {
      saveState();
      return flushPendingStoryEvents();
    }

    if (!Array.isArray(state.triggeredEvents)) state.triggeredEvents = [];
    if (!state.triggeredEvents.includes(ev.id)) {
      state.triggeredEvents.push(ev.id);
    }
    if (!state.triggeredEventMeta || typeof state.triggeredEventMeta !== "object") {
      state.triggeredEventMeta = {};
    }
    state.triggeredEventMeta[ev.id] = { evidenceId: next.evidenceId || null };
    if (!Array.isArray(state.discoveredEventsEver)) state.discoveredEventsEver = [];
    if (!state.discoveredEventsEver.includes(ev.id)) {
      state.discoveredEventsEver.push(ev.id);
    }

    saveState();
    updateCounters();
    refreshActiveView();
    SFX.twistAlert();
    openStoryEventModal(ev, next.evidenceId || null, false);
    return true;
  }

  // ---------- ДОСТУПНІСТЬ ПЕРЕХРЕСНИХ ПИТАНЬ (NEW) ----------
  function isQuestionUnlocked(q) {
    if (q.requiresBreak && !state.brokenConfrontations[q.requiresBreak]) return false;
    if (q.requiresEvent && !hasStoryEvent(q.requiresEvent)) return false;
    if (q.requiresEvidence && !q.requiresEvidence.every((id) => hasEvidence(id))) return false;
    if (q.requiresAnyEvidence && !q.requiresAnyEvidence.some((id) => hasEvidence(id))) return false;
    if (q.requiresAnyEvidenceOrQuestion) {
      const evOk = (q.requiresAnyEvidenceOrQuestion.evidence || []).some((id) => hasEvidence(id));
      const qOk = (q.requiresAnyEvidenceOrQuestion.questions || []).some((id) =>
        Boolean(state.askedQuestions[id])
      );
      if (!evOk && !qOk) return false;
    }
    return true;
  }

  function isCrossQuestion(q) {
    return Boolean(
      q.requiresBreak ||
        q.requiresEvent ||
        q.requiresEvidence ||
        q.requiresAnyEvidence ||
        q.requiresAnyEvidenceOrQuestion
    );
  }

  function getNewQuestionCountForSuspect(suspect) {
    return suspect.questions.filter(
      (q) => isCrossQuestion(q) && isQuestionUnlocked(q) && !state.askedQuestions[q.id]
    ).length;
  }

  // ---------- ПЕРЕМИКАННЯ ВКЛАДОК ТА ЛІЧИЛЬНИКИ ----------
  function syncTopbarPills() {
    const mapBtn = document.getElementById("topbar-map-btn");
    if (mapBtn) mapBtn.classList.toggle("hidden", state.activeTab === "map");
    const evBtn = document.getElementById("evidence-pill-btn");
    if (evBtn) evBtn.classList.toggle("is-active", state.activeTab === "notebook" && state.activeSubtab === "evidence");
    const boardBtn = document.getElementById("board-pill-btn");
    if (boardBtn) boardBtn.classList.toggle("is-active", state.activeTab === "notebook" && state.activeSubtab !== "evidence");
  }

  function getNotebookBackTarget() {
    const validTabs = ["office", "phone", "apartment", "surveillance", "interrogations"];
    if (notebookReturnTab && validTabs.includes(notebookReturnTab)) {
      return notebookReturnTab;
    }
    if (state.detectiveLocation === "apt_404") return "apartment";
    if (state.detectiveLocation === "surveillance") return "surveillance";
    if (DATA.suspects[state.detectiveLocation]) return "interrogations";
    return "office";
  }

  function syncNotebookBackButton() {
    const btn = document.getElementById("notebook-back-btn");
    if (!btn) return;
    const target = getNotebookBackTarget();
    const labels = {
      office: "← 🕵️ До офісу",
      phone: "← 📱 До iPhone",
      apartment: "← 🏠 До квартири",
      surveillance: "← 📹 До камер",
      interrogations: "← 🗣️ До допиту"
    };
    btn.textContent = labels[target] || "← 🕵️ До офісу";
  }

  function switchTab(tabId) {
    stopVoicePlayback();
    if (tabId !== "map") cancelMapTravel(true);
    if (tabId === "notebook" && state.activeTab && state.activeTab !== "notebook") {
      notebookReturnTab = state.activeTab;
    }
    state.activeTab = tabId;
    if (tabId === "apartment") syncDetectiveLocation("apt_404", false);
    if (tabId === "office" || tabId === "phone") syncDetectiveLocation("office", false);
    if (tabId === "surveillance") {
      if (!Array.isArray(state.visitedLocations)) state.visitedLocations = [];
      if (!state.visitedLocations.includes("surveillance")) {
        state.visitedLocations.push("surveillance");
      }
    }
    saveState();

    document.querySelectorAll(".tab-panel").forEach((p) => {
      p.classList.toggle("active", p.id === `tab-${tabId}`);
    });
    const navHighlightTab = ["apartment", "office", "phone", "surveillance"].includes(tabId) ? "map" : tabId;
    document.querySelectorAll(".nav-tab, .mobile-tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === navHighlightTab);
    });
    syncTopbarPills();

    if (tabId === "apartment") renderApartment();
    if (tabId === "office") {
      const officeFb = document.getElementById("office-feedback");
      if (officeFb) officeFb.textContent = "";
      renderOffice();
    }
    if (tabId === "map") renderCityMap();
    if (tabId === "phone") renderPhone();
    if (tabId === "surveillance") renderSurveillance();
    if (tabId === "interrogations") renderInterrogations();
    if (tabId === "notebook") renderNotebook();
    window.scrollTo({ top: 0, behavior: "instant" });

    if (tabId !== "interrogations") {
      flushPendingStoryEvents();
    }
  }

  function switchSubtab(subId) {
    state.activeSubtab = subId;
    selectedBoardNode = null;
    saveState();
    document.querySelectorAll(".subtab-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.subtab === subId);
    });
    document.querySelectorAll(".subtab-panel").forEach((p) => {
      p.classList.toggle("active", p.id === `subtab-${subId}`);
    });
    syncTopbarPills();
    renderNotebook();
    if (subId === "verdict") {
      flushPendingStoryEvents();
    }
  }

  function getApartmentRooms() {
    if (Array.isArray(DATA.apartmentRooms) && DATA.apartmentRooms.length) {
      return DATA.apartmentRooms;
    }
    return [
      {
        id: "living",
        name: "Вітальня",
        fullName: "Вітальня та передпокій",
        icon: "🛋️",
        image: "assets/apartment-scene.jpg",
        alt: "Інтер’єр квартири № 404 вночі",
        introTitle: "Оглянь кімнату",
        introText: "Досліджуй квартиру очима детектива: натискай прямо на предмети інтер’єру на фото.",
        missPhrases: ["Слідів тут немає. Перевір інші частини кімнати."],
        hotspots: DATA.apartmentHotspots || []
      }
    ];
  }

  function getCurrentRoom() {
    const rooms = getApartmentRooms();
    return rooms.find((r) => r.id === state.activeRoom) || rooms[0];
  }

  function getAllApartmentHotspots() {
    return getApartmentRooms().flatMap((r) => r.hotspots);
  }

  function findZoneById(zoneId) {
    for (const room of getApartmentRooms()) {
      const zone = room.hotspots.find((z) => z.id === zoneId);
      if (zone) return { room, zone };
    }
    return null;
  }

  function findZoneByEvidenceId(evId) {
    for (const room of getApartmentRooms()) {
      const zone = room.hotspots.find((z) => z.evidenceId === evId);
      if (zone) return { room, zone };
    }
    return null;
  }

  function updateCounters() {
    const totalEv = Object.keys(DATA.evidence).length;
    document.getElementById("evidence-count").textContent = state.collectedEvidence.length;
    const totalEl = document.getElementById("evidence-total");
    if (totalEl) totalEl.textContent = String(totalEv);
    const pillBtn = document.getElementById("evidence-pill-btn");
    if (pillBtn) pillBtn.classList.toggle("has-unseen", state.unseenEvidence.length > 0);
    const allZones = getAllApartmentHotspots();
    document.getElementById("zones-found-count").textContent =
      `${state.inspectedZones.length} / ${allZones.length}`;

    const phoneDone =
      hasEvidence("ev_chat_marko") &&
      hasEvidence("ev_chat_olena_sms") &&
      hasEvidence("ev_chat_daryna") &&
      hasEvidence("ev_smart_speaker") &&
      hasEvidence("ev_gallery_clues") &&
      hasEvidence("ev_vault_1910") &&
      hasEvidence("ev_vault_4827");
    const phoneBadge = document.getElementById("phone-badge");
    if (phoneBadge) phoneBadge.classList.toggle("hidden", phoneDone);

    const discoveredList = getDiscoveredSuspects();
    const newlyList = (state.newlyDiscoveredSuspects || []).filter((id) => isSuspectDiscovered(id));
    const totalNewQs = discoveredList.reduce(
      (acc, s) => acc + getNewQuestionCountForSuspect(s),
      0
    );
    const totalInterrogationAlerts = discoveredList.reduce((acc, s) => {
      const nq = getNewQuestionCountForSuspect(s);
      const isNew = newlyList.includes(s.id);
      return acc + (nq > 0 ? nq : isNew ? 1 : 0);
    }, 0);
    const intBadge = document.getElementById("interrogations-badge");
    if (intBadge) {
      intBadge.textContent = String(totalInterrogationAlerts);
      intBadge.classList.toggle("hidden", totalInterrogationAlerts === 0);
    }

    const mapBadge = document.getElementById("map-badge");
    if (mapBadge) {
      if (newlyList.length > 0) {
        mapBadge.textContent = `+${newlyList.length}`;
        mapBadge.classList.remove("hidden");
      } else if (totalNewQs > 0) {
        mapBadge.textContent = String(totalNewQs);
        mapBadge.classList.remove("hidden");
      } else if (!phoneDone) {
        mapBadge.textContent = "!";
        mapBadge.classList.remove("hidden");
      } else {
        mapBadge.classList.add("hidden");
      }
    }

    const boardBadge = document.getElementById("board-sub-badge");
    if (boardBadge) {
      boardBadge.textContent = `${state.boardLinksFound.length}/${DATA.board.links.length}`;
    }
    const boardPillCount = document.getElementById("board-pill-count");
    if (boardPillCount) {
      boardPillCount.textContent = `${state.boardLinksFound.length}/${DATA.board.links.length}`;
    }
  }

  // ==========================================================================
  // ВКЛАДКА 1: КВАРТИРА № 404 (5 КІМНАТ)
  // ==========================================================================
  function switchRoom(roomId) {
    const rooms = getApartmentRooms();
    if (!rooms.some((r) => r.id === roomId)) return;
    if (state.activeRoom === roomId) return;
    SFX.pinKey();
    state.activeRoom = roomId;
    state.selectedZone = null;
    const fb = document.getElementById("scene-feedback");
    if (fb) fb.textContent = "";
    saveState();
    renderApartment(true);
  }

  function stepRoom(delta) {
    const rooms = getApartmentRooms();
    const curIdx = rooms.findIndex((r) => r.id === state.activeRoom);
    const nextIdx = ((curIdx < 0 ? 0 : curIdx) + delta + rooms.length) % rooms.length;
    switchRoom(rooms[nextIdx].id);
  }

  function renderApartment(animateRoom = false) {
    const rooms = getApartmentRooms();
    const room = getCurrentRoom();
    const roomIdx = rooms.findIndex((r) => r.id === room.id);
    const prevRoom = rooms[(roomIdx - 1 + rooms.length) % rooms.length];
    const nextRoom = rooms[(roomIdx + 1) % rooms.length];

    // 1. Фото кімнати та HUD-штамп із крапками прогресу
    const sceneImg = document.getElementById("apartment-scene-img");
    if (sceneImg) {
      if (sceneImg.getAttribute("src") !== room.image) {
        sceneImg.setAttribute("src", room.image);
        sceneImg.setAttribute("alt", room.alt || room.fullName);
      }
      if (animateRoom) {
        sceneImg.classList.remove("room-fade");
        void sceneImg.offsetWidth;
        sceneImg.classList.add("room-fade");
      }
    }

    const roomHud = document.getElementById("scene-room-hud");
    if (roomHud) {
      const dotsHtml = rooms
        .map((r) => {
          const isDone = r.hotspots.every((z) => state.inspectedZones.includes(z.id));
          const isActive = r.id === room.id;
          return `<span class="scene-room-dot${isDone ? " done" : ""}${isActive ? " active" : ""}"></span>`;
        })
        .join("");
      roomHud.innerHTML = `
        <span class="scene-room-pill">${room.icon} КВ. 404 · ${escapeHtml(room.fullName)}</span>
        <span class="scene-room-pill"><span class="scene-room-dots">${dotsHtml}</span>${roomIdx + 1} / ${rooms.length}</span>
      `;
    }

    // 2. Стрілочки переходу між кімнатами прямо на фото
    const navArrows = document.getElementById("scene-nav-arrows");
    if (navArrows) {
      const prevFound = prevRoom.hotspots.filter((z) => state.inspectedZones.includes(z.id)).length;
      const prevDone = prevFound >= prevRoom.hotspots.length;
      const nextFound = nextRoom.hotspots.filter((z) => state.inspectedZones.includes(z.id)).length;
      const nextDone = nextFound >= nextRoom.hotspots.length;

      navArrows.innerHTML = `
        <button class="scene-arrow-btn prev" id="room-arrow-prev" type="button" title="Перейти в кімнату: ${escapeHtml(prevRoom.fullName)}">
          <span class="scene-arrow-chevron" aria-hidden="true">←</span>
          <span>${prevRoom.icon} ${escapeHtml(prevRoom.name)}</span>
          <span class="scene-arrow-status${prevDone ? " done" : ""}">${prevDone ? "✓" : `${prevFound}/${prevRoom.hotspots.length}`}</span>
        </button>
        <button class="scene-arrow-btn next" id="room-arrow-next" type="button" title="Перейти в кімнату: ${escapeHtml(nextRoom.fullName)}">
          <span class="scene-arrow-status${nextDone ? " done" : ""}">${nextDone ? "✓" : `${nextFound}/${nextRoom.hotspots.length}`}</span>
          <span>${nextRoom.icon} ${escapeHtml(nextRoom.name)}</span>
          <span class="scene-arrow-chevron" aria-hidden="true">→</span>
        </button>
      `;

      navArrows.querySelector("#room-arrow-prev").addEventListener("click", (e) => {
        e.stopPropagation();
        switchRoom(prevRoom.id);
      });
      navArrows.querySelector("#room-arrow-next").addEventListener("click", (e) => {
        e.stopPropagation();
        switchRoom(nextRoom.id);
      });
    }

    // 3. Маркери й панель зон поточної кімнати
    const layer = document.getElementById("hotspots-layer");
    const quickBar = document.getElementById("zone-quick-bar");
    layer.innerHTML = "";
    quickBar.innerHTML = "";

    const roomFoundCount = room.hotspots.filter((z) => state.inspectedZones.includes(z.id)).length;
    const roomAllFound = roomFoundCount >= room.hotspots.length;

    const flashBtn = document.getElementById("flashlight-btn");
    if (flashBtn) {
      flashBtn.classList.toggle("hidden", roomAllFound);
    }

    room.hotspots.forEach((zone) => {
      const found = state.inspectedZones.includes(zone.id);
      const selected = state.selectedZone === zone.id;
      const isAmbient = Boolean(zone.ambient && !zone.evidenceId);
      const isPasscodeHint = Boolean(zone.passcodeHint);

      // Показуємо тихий маркер ЛИШЕ для вже знайдених точок (ніяких цифр-підказок!)
      if (found) {
        const pin = document.createElement("button");
        pin.type = "button";
        const kindCls = isPasscodeHint ? " passcode-hint" : isAmbient ? " ambient" : "";
        pin.className = `hotspot-pin found${kindCls}${selected ? " selected" : ""}`;
        pin.style.left = `${zone.x}%`;
        pin.style.top = `${zone.y}%`;
        pin.title = zone.label;
        pin.textContent = isPasscodeHint ? "🔑" : isAmbient ? "👁" : "✓";
        pin.addEventListener("click", (e) => {
          e.stopPropagation();
          inspectZone(zone.id);
        });
        layer.appendChild(pin);
      }

      if (found) {
        const chip = document.createElement("button");
        chip.type = "button";
        const chipKind = isPasscodeHint ? " hint-found" : isAmbient ? " ambient-found" : "";
        const statusMark = isPasscodeHint ? "🔑" : isAmbient ? "👁️" : "✓";
        chip.className = `zone-chip found${chipKind}${selected ? " active" : ""}`;
        chip.innerHTML = `<span>${escapeHtml(zone.shortLabel)}</span><span class="zone-status">${statusMark}</span>`;
        chip.addEventListener("click", () => inspectZone(zone.id));
        quickBar.appendChild(chip);
      } else {
        const chip = document.createElement("div");
        chip.className = "zone-chip locked-chip";
        chip.innerHTML = `<span>???</span><span class="zone-status">•</span>`;
        quickBar.appendChild(chip);
      }
    });

    // 4. Панель інспектора
    const inspector = document.getElementById("zone-inspector");
    const zone = room.hotspots.find((z) => z.id === state.selectedZone);
    const orderedNextRooms = [...rooms.slice(roomIdx + 1), ...rooms.slice(0, roomIdx)];
    const nextUnfinishedRoom = orderedNextRooms.find((r) =>
      r.hotspots.some((z) => !state.inspectedZones.includes(z.id))
    );

    if (!zone) {
      inspector.innerHTML = `
        <div class="inspector-placeholder">
          <div class="placeholder-icon">${room.icon}</div>
          <h3>${escapeHtml(room.introTitle || `Оглянь: ${room.fullName}`)}</h3>
          <p>${escapeHtml(room.introText || "Натискай прямо на предмети інтер’єру на фото, щоб знайти зачіпки та деталі.")}</p>
          <div class="mini-tip">У цій кімнаті знайдено <strong>${roomFoundCount} із ${room.hotspots.length}</strong> точок. Переходь між кімнатами стрілочками на фото (або клавішами ← / →), а якщо застрягнеш — скористайся «🔦 Ліхтариком».</div>
        </div>
      `;
      return;
    }

    const isAmbient = Boolean(zone.ambient && !zone.evidenceId);
    const isPasscodeHint = Boolean(zone.passcodeHint);
    const badgeHtml = zone.evidenceId
      ? `<span class="badge-found">✓ Доказ № ${getEvidenceNumber(zone.evidenceId)}</span>`
      : isPasscodeHint
      ? `<span class="badge-found badge-passcode">🔑 Підказка до коду</span>`
      : `<span class="badge-found badge-ambient">👁️ Деталь огляду</span>`;

    const nextBannerHtml =
      roomAllFound && nextUnfinishedRoom
        ? `
          <div class="room-complete-banner">
            <span>✓ У кімнаті «${escapeHtml(room.name)}» усе оглянуто — переходь стрілочками на фото до інших кімнат</span>
          </div>
        `
        : "";

    inspector.innerHTML = `
      <div class="inspector-head">
        <h3>${escapeHtml(zone.label)}</h3>
        ${badgeHtml}
      </div>
      <p class="inspector-desc">${zone.description}</p>
      <div class="zoomable-doc" id="zone-artifact-zoom" title="Натисни, щоб збільшити документ">
        ${zone.artifactHtml}
        <span class="zoom-hint-tag">🔍 Натисни, щоб роздивитися ближче</span>
      </div>
      ${nextBannerHtml}
    `;

    inspector.querySelector("#zone-artifact-zoom").addEventListener("click", () => {
      openLightboxHtml(zone.artifactHtml, zone.label);
    });
  }

  function handleSceneClick(e) {
    const room = getCurrentRoom();
    const wrap = document.getElementById("apartment-scene-wrap");
    const rect = wrap.getBoundingClientRect();
    const xPct = ((e.clientX - rect.left) / rect.width) * 100;
    const yPct = ((e.clientY - rect.top) / rect.height) * 100;

    // Сортуємо за пріоритетом, щоб об’єкти на передньому плані перекривали фон у точці дотику
    const matches = room.hotspots
      .filter((z) => z.hitBox && xPct >= z.hitBox.x1 && xPct <= z.hitBox.x2 && yPct >= z.hitBox.y1 && yPct <= z.hitBox.y2)
      .sort((a, b) => (b.priority || 0) - (a.priority || 0));

    const fb = document.getElementById("scene-feedback");
    if (matches.length > 0) {
      if (fb) fb.textContent = "";
      inspectZone(matches[0].id);
    } else {
      SFX.forensicMiss();
      const ripple = document.createElement("div");
      ripple.className = "scene-search-ripple";
      ripple.style.left = `${xPct}%`;
      ripple.style.top = `${yPct}%`;
      wrap.appendChild(ripple);
      setTimeout(() => ripple.remove(), 750);
      if (fb) {
        const phrases = room.missPhrases || [
          "Порожньо — спробуй оглянути інші предмети в цій кімнаті.",
          "Слідів тут немає. Перевір інші частини кімнати."
        ];
        fb.textContent = phrases[Math.floor(Math.random() * phrases.length)];
      }
    }
  }

  function triggerFlashlightScan() {
    const room = getCurrentRoom();
    const layer = document.getElementById("hotspots-layer");
    const remaining = room.hotspots.filter((z) => !state.inspectedZones.includes(z.id));
    if (!remaining.length) return;
    SFX.pinKey();
    remaining.forEach((z) => {
      const glint = document.createElement("div");
      glint.className = "flashlight-glint";
      glint.style.left = `${z.x}%`;
      glint.style.top = `${z.y}%`;
      layer.appendChild(glint);
      setTimeout(() => glint.remove(), 2250);
    });
  }

  function inspectZone(zoneId) {
    const found = findZoneById(zoneId);
    if (!found) return;
    const { room, zone } = found;
    state.activeRoom = room.id;
    state.selectedZone = zoneId;
    const isFirstInspect = !state.inspectedZones.includes(zoneId);
    if (isFirstInspect) {
      state.inspectedZones.push(zoneId);
    }

    if (zone.evidenceId) {
      const isNew = collectEvidence(zone.evidenceId);
      if (!isNew) SFX.pinKey();
    } else if (isFirstInspect) {
      if (zone.passcodeHint) {
        SFX.evidenceFound();
        showToast("🔑 ПІДКАЗКА ДО РЕЗЕРВНОГО iPHONE", zone.toastText || zone.label, "apartment");
      } else {
        SFX.pinKey();
        showToast("👁️ ДЕТАЛЬ КВАРТИРИ", zone.toastText || zone.label, "apartment");
      }
    } else {
      SFX.pinKey();
    }

    saveState();
    updateCounters();
    renderApartment();
  }

  // ==========================================================================
  // ВКЛАДКА 1Б: НІЧНА ІНТЕРАКТИВНА КАРТА КИЄВА (ПЕРЕМІЩЕННЯ ТА ДОПИТИ)
  // ==========================================================================
  function getVisibleMapLocations() {
    if (!DATA.cityMap || !Array.isArray(DATA.cityMap.locations)) return [];
    return DATA.cityMap.locations.filter((loc) => {
      if (loc.requiresEvidence && !hasEvidence(loc.requiresEvidence)) return false;
      if (loc.type === "suspect" && loc.suspectId && !isSuspectDiscovered(loc.suspectId)) {
        return false;
      }
      return true;
    });
  }

  function getEffectiveMapAddress(loc) {
    if (!loc) return "";
    const twistOv = getEffectiveMapOverride(loc.id);
    if (twistOv && twistOv.address) return twistOv.address;
    if (loc.addressAfterEvidence) {
      for (const [evId, altAddr] of Object.entries(loc.addressAfterEvidence)) {
        if (hasEvidence(evId)) return altAddr;
      }
    }
    if (
      loc.id === "marko" &&
      (state.markoAddressKnown || (state.openedChats || []).includes("chat_marko"))
    ) {
      return (loc.addressAfterEvidence && loc.addressAfterEvidence.ev_chat_marko) || loc.address;
    }
    return loc.address;
  }

  function getMapLocationById(locId) {
    if (!DATA.cityMap || !Array.isArray(DATA.cityMap.locations)) return null;
    return DATA.cityMap.locations.find((loc) => loc.id === locId) || null;
  }

  function syncDetectiveLocation(locId, persist = true) {
    if (!getMapLocationById(locId)) return;
    state.detectiveLocation = locId;
    if (!Array.isArray(state.visitedLocations)) state.visitedLocations = [];
    if (!state.visitedLocations.includes(locId)) {
      state.visitedLocations.push(locId);
    }
    if (persist) saveState();
  }

  function findMapRoute(fromId, toId) {
    const cfg = DATA.cityMap;
    const nodes = (cfg && cfg.nodes) || {};
    const edges = (cfg && cfg.edges) || [];
    if (!nodes[fromId] || !nodes[toId]) {
      return { pathIds: [], points: [], totalKm: 0, totalMin: 0, mode: "" };
    }
    if (fromId === toId) {
      return {
        pathIds: [fromId],
        points: [nodes[fromId]],
        totalKm: 0,
        totalMin: 0,
        mode: "на місці"
      };
    }

    const adj = {};
    Object.keys(nodes).forEach((k) => { adj[k] = []; });
    edges.forEach((e) => {
      if (!adj[e.from] || !adj[e.to]) return;
      adj[e.from].push({ to: e.to, km: e.km, min: e.min, mode: e.mode || "" });
      adj[e.to].push({ to: e.from, km: e.km, min: e.min, mode: e.mode || "" });
    });

    const dist = {};
    const prev = {};
    const prevEdge = {};
    const unvisited = new Set(Object.keys(nodes));
    Object.keys(nodes).forEach((k) => { dist[k] = Infinity; });
    dist[fromId] = 0;

    while (unvisited.size) {
      let current = null;
      let best = Infinity;
      unvisited.forEach((k) => {
        if (dist[k] < best) {
          best = dist[k];
          current = k;
        }
      });
      if (!current || current === toId || best === Infinity) break;
      unvisited.delete(current);

      adj[current].forEach((edge) => {
        if (!unvisited.has(edge.to)) return;
        const alt = dist[current] + edge.km;
        if (alt < dist[edge.to]) {
          dist[edge.to] = alt;
          prev[edge.to] = current;
          prevEdge[edge.to] = edge;
        }
      });
    }

    if (dist[toId] === Infinity) {
      return {
        pathIds: [fromId, toId],
        points: [nodes[fromId], nodes[toId]],
        totalKm: 5,
        totalMin: 10,
        mode: "авто"
      };
    }

    const pathIds = [];
    let totalKm = 0;
    let totalMin = 0;
    let customMode = "";
    let step = toId;
    let hops = 0;
    while (step) {
      pathIds.unshift(step);
      if (prevEdge[step]) {
        totalKm += prevEdge[step].km;
        totalMin += prevEdge[step].min;
        if (prevEdge[step].mode) customMode = prevEdge[step].mode;
        hops += 1;
      }
      step = prev[step];
    }

    const points = pathIds.map((id) => nodes[id]);
    const mode = hops === 1 && customMode ? customMode : "нічне авто";
    return { pathIds, points, totalKm, totalMin, mode };
  }

  function buildSmoothSvgPath(points) {
    if (!points || points.length < 2) return "";
    if (points.length === 2) {
      return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;
    }
    let d = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length - 1; i++) {
      const pPrev = points[i - 1];
      const pCur = points[i];
      const pNext = points[i + 1];

      const v1x = pCur.x - pPrev.x;
      const v1y = pCur.y - pPrev.y;
      const v2x = pNext.x - pCur.x;
      const v2y = pNext.y - pCur.y;
      const len1 = Math.hypot(v1x, v1y) || 1;
      const len2 = Math.hypot(v2x, v2y) || 1;
      const pull = Math.min(22, len1 * 0.28, len2 * 0.28);

      const inX = (pCur.x - (v1x / len1) * pull).toFixed(1);
      const inY = (pCur.y - (v1y / len1) * pull).toFixed(1);
      const outX = (pCur.x + (v2x / len2) * pull).toFixed(1);
      const outY = (pCur.y + (v2y / len2) * pull).toFixed(1);

      d += ` L ${inX} ${inY} Q ${pCur.x} ${pCur.y} ${outX} ${outY}`;
    }
    const last = points[points.length - 1];
    d += ` L ${last.x} ${last.y}`;
    return d;
  }

  function getMapLocationDesc(loc) {
    const ov = getEffectiveMapOverride(loc.id);
    if (ov && ov.desc) return ov.desc;
    if (loc.descAfterEvidence) {
      for (const [evId, altDesc] of Object.entries(loc.descAfterEvidence)) {
        if (hasEvidence(evId)) return altDesc;
      }
    }
    return loc.desc;
  }

  function positionDetectiveMarker(x, y, headingDeg = null, traveling = false) {
    const marker = document.getElementById("map-detective-marker");
    if (!marker || !DATA.cityMap) return;
    marker.style.left = `${(x / DATA.cityMap.width) * 100}%`;
    marker.style.top = `${(y / DATA.cityMap.height) * 100}%`;
    marker.classList.toggle("traveling", traveling);
    marker.classList.toggle("resting", !traveling);
    if (headingDeg !== null) {
      marker.style.setProperty("--heading", `${headingDeg.toFixed(1)}deg`);
    }
  }

  function cancelMapTravel(silent = false) {
    if (!mapTravelAnim) return;
    if (mapTravelAnim.rafId) cancelAnimationFrame(mapTravelAnim.rafId);
    if (mapTravelAnim.finishTimeout) clearTimeout(mapTravelAnim.finishTimeout);
    mapTravelAnim = null;
    const hud = document.getElementById("map-travel-hud");
    if (hud) hud.classList.add("hidden");
    if (!silent && state.activeTab === "map") {
      const curNode = DATA.cityMap.nodes[state.detectiveLocation] || DATA.cityMap.nodes.apt_404;
      positionDetectiveMarker(curNode.x, curNode.y, null, false);
    }
  }

  function drawMapPreviewRoute(targetId) {
    if (mapTravelAnim) return;
    const layer = document.getElementById("map-route-layer");
    if (!layer) return;
    const targetLoc = getMapLocationById(targetId);
    if (!targetId || targetId === state.detectiveLocation || (targetLoc && targetLoc.instantOpen)) {
      layer.innerHTML = "";
      return;
    }
    const route = findMapRoute(state.detectiveLocation, targetId);
    const d = buildSmoothSvgPath(route.points);
    layer.innerHTML = d ? `<path d="${d}" class="map-route-preview"></path>` : "";
  }

  function renderMapClueTracks() {
    const layer = document.getElementById("map-clue-tracks");
    if (!layer) return;
    let svg = "";

    if (hasEvidence("ev_olena_alibi")) {
      const alibiRoute = findMapRoute("olena", "poi_okko");
      const d = buildSmoothSvgPath(alibiRoute.points);
      if (d) {
        svg += `<path d="${d}" class="map-clue-track-blue"></path>`;
      }
    }

    if (hasEvidence("ev_traffic_cam")) {
      const sedanIds = ["apt_404", "hub_lukianivka", "marko", "hub_naberezhna", "hub_bridge_w", "hub_bridge_e", "poi_osokorky"];
      const sedanPts = sedanIds.map((id) => DATA.cityMap.nodes[id]).filter(Boolean);
      const d = buildSmoothSvgPath(sedanPts);
      if (d) {
        svg += `<path d="${d}" class="map-clue-track-crimson"></path>`;
        svg += `<text x="688" y="476" text-anchor="middle" class="map-road-tag" style="fill:#ff9a9a;font-weight:700;">22:44</text>`;
      }
    }

    layer.innerHTML = svg;
  }

  function getPhoneCluesProgress() {
    const ids = [
      "ev_chat_marko",
      "ev_chat_olena_sms",
      "ev_chat_daryna",
      "ev_smart_speaker",
      "ev_gallery_clues",
      "ev_vault_1910",
      "ev_vault_4827"
    ];
    return { found: ids.filter(hasEvidence).length, total: ids.length };
  }

  function getSurveillanceCluesProgress() {
    const ids = ["ev_cctv_marko_in", "ev_cctv_fake", "ev_cctv_roman_in", "ev_cctv_impostor", "ev_parking_log"];
    return { found: ids.filter(hasEvidence).length, total: ids.length };
  }

  function isEnterableMapLocation(loc) {
    return Boolean(loc && ["apartment", "office", "phone", "surveillance", "suspect"].includes(loc.type));
  }

  function enterMapLocation(locId) {
    const loc = getMapLocationById(locId);
    if (!loc) return;
    if (loc.instantOpen) {
      if (!Array.isArray(state.visitedLocations)) state.visitedLocations = [];
      if (!state.visitedLocations.includes(locId)) state.visitedLocations.push(locId);
      saveState();
    } else {
      syncDetectiveLocation(locId, true);
    }

    if (loc.type === "apartment") {
      switchTab("apartment");
      return;
    }
    if (loc.type === "office") {
      switchTab("office");
      return;
    }
    if (loc.type === "phone") {
      switchTab("phone");
      return;
    }
    if (loc.type === "surveillance") {
      switchTab("surveillance");
      return;
    }
    if (loc.type === "suspect" && loc.suspectId) {
      if (!isSuspectDiscovered(loc.suspectId)) return;
      markSuspectSeen(loc.suspectId);
      state.activeSuspect = loc.suspectId;
      saveState();
      switchTab("interrogations");
      return;
    }
    if (loc.type === "clue_poi") {
      if (loc.id === "poi_okko" && loc.evidenceId) {
        openEvidenceLightbox(loc.evidenceId);
      } else if (loc.id === "poi_osokorky") {
        switchTab("notebook");
        switchSubtab("verdict");
      }
    }
  }

  function travelToMapLocation(targetId, forceEnter = false) {
    const targetLoc = getMapLocationById(targetId);
    if (!targetLoc) return;

    cancelMapTravel(true);
    selectedMapLocation = targetId;

    if (state.detectiveLocation === targetId) {
      renderCityMap();
      if (forceEnter || isEnterableMapLocation(targetLoc)) {
        enterMapLocation(targetId);
      }
      return;
    }

    const fromLoc = getMapLocationById(state.detectiveLocation) || getMapLocationById("office");
    const route = findMapRoute(state.detectiveLocation, targetId);
    const d = buildSmoothSvgPath(route.points);

    renderCityMapInspector(targetId);
    renderCityMapRoster();
    document.querySelectorAll(".map-pin").forEach((el) => {
      el.classList.toggle("selected", el.dataset.loc === targetId);
    });

    const routeLayer = document.getElementById("map-route-layer");
    const hud = document.getElementById("map-travel-hud");
    const hudText = document.getElementById("map-travel-text");
    const hudBar = document.getElementById("map-travel-bar");

    if (!routeLayer || !d) {
      syncDetectiveLocation(targetId, true);
      if (forceEnter || state.mapAutoEnter) enterMapLocation(targetId);
      else renderCityMap();
      return;
    }

    routeLayer.innerHTML = `
      <path d="${d}" class="map-route-active-bg"></path>
      <path id="active-travel-path" d="${d}" class="map-route-active"></path>
    `;

    const pathEl = document.getElementById("active-travel-path");
    const totalLen = pathEl ? pathEl.getTotalLength() : 200;
    if (pathEl) {
      pathEl.style.strokeDasharray = `${totalLen} ${totalLen}`;
      pathEl.style.strokeDashoffset = `${totalLen}`;
    }

    const isWalk = route.mode && route.mode.startsWith("пішки");
    const transportIcon = isWalk ? "🚶" : "🚗";
    const etaStr = isWalk ? "~1 хв пішки" : `${route.totalKm.toFixed(1)} км · ~${route.totalMin} хв`;
    const skipBtn = document.getElementById("map-skip-travel-btn");
    if (skipBtn) skipBtn.classList.remove("hidden");
    if (hud && hudText && hudBar) {
      hudText.textContent = `${transportIcon} ${fromLoc.shortTitle} → ${targetLoc.shortTitle} (${etaStr})`;
      hudBar.style.width = "0%";
      hud.classList.remove("hidden");
    }

    SFX.mapDepart();

    const duration = Math.max(760, Math.min(1650, totalLen * 2.4));
    const startTime = performance.now();

    const completeArrival = (instant = false) => {
      if (mapTravelAnim && mapTravelAnim.rafId) cancelAnimationFrame(mapTravelAnim.rafId);
      if (mapTravelAnim && mapTravelAnim.finishTimeout) clearTimeout(mapTravelAnim.finishTimeout);
      mapTravelAnim = null;

      syncDetectiveLocation(targetId, true);
      if (targetLoc.type === "suspect" && targetLoc.suspectId) {
        markSuspectSeen(targetLoc.suspectId);
      }
      positionDetectiveMarker(targetLoc.x, targetLoc.y, null, false);
      if (pathEl) pathEl.style.strokeDashoffset = "0";
      if (hudBar) hudBar.style.width = "100%";
      if (hudText) hudText.textContent = `✓ Прибули: ${targetLoc.title}`;
      if (skipBtn) skipBtn.classList.add("hidden");

      SFX.mapArrive();

      const shouldAutoEnter = (forceEnter || state.mapAutoEnter) && isEnterableMapLocation(targetLoc);

      if (instant) {
        if (hud) hud.classList.add("hidden");
        if (shouldAutoEnter) {
          enterMapLocation(targetId);
        } else {
          renderCityMap();
        }
        return;
      }

      renderCityMapPins();
      renderCityMapInspector(targetId);
      renderCityMapRoster();
      const currentLabel = document.getElementById("map-current-label");
      if (currentLabel) currentLabel.textContent = `Зараз: ${targetLoc.shortTitle}`;

      const pinEl = document.querySelector(`.map-pin[data-loc="${targetId}"]`);
      if (pinEl) pinEl.classList.add("arriving");

      const delay = shouldAutoEnter ? 420 : 880;
      const finishTimeout = setTimeout(() => {
        if (hud) hud.classList.add("hidden");
        if (routeLayer) routeLayer.innerHTML = "";
        mapTravelAnim = null;
        if (shouldAutoEnter && state.activeTab === "map") {
          enterMapLocation(targetId);
        } else if (state.activeTab === "map") {
          renderCityMap();
        }
      }, delay);

      mapTravelAnim = { rafId: null, finishTimeout, completeFn: () => completeArrival(true), targetId };
    };

    const tick = (now) => {
      const raw = Math.min(1, (now - startTime) / duration);
      const eased = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;

      if (pathEl) {
        const curDist = totalLen * eased;
        const pt = pathEl.getPointAtLength(curDist);
        const ptAhead = pathEl.getPointAtLength(Math.min(totalLen, curDist + 6));
        const angle = (Math.atan2(ptAhead.y - pt.y, ptAhead.x - pt.x) * 180) / Math.PI;
        positionDetectiveMarker(pt.x, pt.y, angle, true);
        pathEl.style.strokeDashoffset = `${Math.max(0, totalLen * (1 - eased))}`;
      }
      if (hudBar) hudBar.style.width = `${Math.round(eased * 100)}%`;

      if (raw < 1) {
        if (mapTravelAnim) mapTravelAnim.rafId = requestAnimationFrame(tick);
      } else {
        completeArrival(false);
      }
    };

    mapTravelAnim = {
      rafId: requestAnimationFrame(tick),
      finishTimeout: null,
      completeFn: () => completeArrival(true),
      targetId
    };
  }

  function renderCityMapPins() {
    const pinsLayer = document.getElementById("map-pins-layer");
    if (!pinsLayer || !DATA.cityMap) return;

    const visible = getVisibleMapLocations();
    const activeId = selectedMapLocation || state.detectiveLocation;
    const W = DATA.cityMap.width;
    const H = DATA.cityMap.height;

    pinsLayer.innerHTML = visible
      .map((loc) => {
        const isHere = state.detectiveLocation === loc.id;
        const isSelected = activeId === loc.id;
        let extraClass = `type-${loc.type}`;
        let badgesHtml = "";

        if (loc.type === "suspect" && loc.suspectId && DATA.suspects[loc.suspectId]) {
          const s = DATA.suspects[loc.suspectId];
          const broken = s.confrontations.filter((c) => state.brokenConfrontations[c.id]).length;
          const pct = Math.round((broken / s.confrontations.length) * 100);
          const newQs = getNewQuestionCountForSuspect(s);
          const isNewPerson = (state.newlyDiscoveredSuspects || []).includes(loc.suspectId);
          const twistOv = getEffectiveMapOverride(loc.id);
          if (pct >= 100) {
            extraClass += " pressure-cracked";
            badgesHtml += `<span class="map-pin-badge cracked-badge" title="Усі суперечності викрито">✓</span>`;
          } else if (pct > 0) {
            extraClass += " pressure-tense";
          }
          if (isNewPerson) {
            extraClass += " newly-discovered";
          }
          if (twistOv) {
            extraClass += " has-twist";
            badgesHtml += `<span class="map-pin-badge twist-badge ${twistOv.badgeTone || "amber"}" title="${escapeHtml(twistOv.badge)}">${twistOv.icon || "⚡"}</span>`;
          }
          if (newQs > 0) {
            badgesHtml += `<span class="map-pin-badge">NEW ${newQs}</span>`;
          } else if (isNewPerson) {
            badgesHtml += `<span class="map-pin-badge new-person-badge">НОВИЙ</span>`;
          }
        }

        if (loc.type === "office" || loc.type === "phone") {
          const pProg = getPhoneCluesProgress();
          if (pProg.found < pProg.total) {
            badgesHtml += `<span class="map-pin-badge alert-badge" title="У твоєму офісі лежить резервний iPhone із нерозкритими зачіпками">!</span>`;
          } else {
            badgesHtml += `<span class="map-pin-badge cracked-badge" title="Усі докази в телефоні зібрано">✓</span>`;
          }
        }

        if (loc.type === "surveillance") {
          const sProg = getSurveillanceCluesProgress();
          if (sProg.found >= sProg.total) {
            badgesHtml += `<span class="map-pin-badge cracked-badge" title="Камери й паркінг перевірено">✓</span>`;
          }
        }

        if (loc.id === "poi_okko") extraClass += " poi-alibi";
        if (loc.tagPos === "top") extraClass += " tag-top";
        if (isHere) {
          extraClass += " is-here";
          badgesHtml += `<span class="map-pin-badge here-badge">ТУТ</span>`;
        }
        if (isSelected) extraClass += " selected";

        if (loc.compactPin) {
          const sProg = getSurveillanceCluesProgress();
          const done = sProg.found >= sProg.total;
          const statusChip = isHere
            ? `<span class="map-pin-mini-status here">ТУТ</span>`
            : done
              ? `<span class="map-pin-mini-status done">✓</span>`
              : `<span class="map-pin-mini-status">${sProg.found}/${sProg.total}</span>`;
          return `
            <button
              class="map-pin is-compact-chip ${extraClass}"
              data-loc="${loc.id}"
              type="button"
              style="left:${(loc.x / W) * 100}%; top:${(loc.y / H) * 100}%;"
              aria-label="${escapeHtml(loc.title)} — ${escapeHtml(loc.district)}"
            >
              <span class="map-pin-mini-chip">
                <span class="map-pin-mini-ico">${loc.icon}</span>
                <span class="pin-tag-full">${escapeHtml(loc.shortTitle)}</span>
                <span class="pin-tag-compact">${escapeHtml(loc.mobileTitle || loc.shortTitle)}</span>
                ${statusChip}
              </span>
            </button>
          `;
        }

        let orbInner = `<img loading="lazy" decoding="async" src="${loc.image}" alt="${escapeHtml(loc.title)}" />`;
        if (loc.type === "clue_poi") {
          orbInner = `<span>${loc.icon}</span>`;
        } else if (loc.type === "phone") {
          orbInner = `<span class="map-pin-icon-inner">📱</span>`;
        }

        return `
          <button
            class="map-pin ${extraClass}"
            data-loc="${loc.id}"
            type="button"
            style="left:${(loc.x / W) * 100}%; top:${(loc.y / H) * 100}%;"
            aria-label="${escapeHtml(loc.title)} — ${escapeHtml(loc.district)}"
          >
            <span class="map-pin-orb">
              ${orbInner}
              ${badgesHtml}
            </span>
            <span class="map-pin-tag">
              <span class="pin-tag-full">${escapeHtml(loc.shortTitle)}</span>
              <span class="pin-tag-compact">${escapeHtml(loc.mobileTitle || loc.shortTitle)}</span>
            </span>
          </button>
        `;
      })
      .join("");

    pinsLayer.querySelectorAll(".map-pin").forEach((btn) => {
      const locId = btn.dataset.loc;
      btn.addEventListener("mouseenter", () => {
        if (!mapTravelAnim) drawMapPreviewRoute(locId);
      });
      btn.addEventListener("mouseleave", () => {
        if (!mapTravelAnim) drawMapPreviewRoute(selectedMapLocation);
      });
      btn.addEventListener("click", () => {
        const loc = getMapLocationById(locId);
        if (!loc) return;
        if (loc.instantOpen) {
          SFX.pinKey();
          enterMapLocation(locId);
          return;
        }
        if (state.detectiveLocation === locId) {
          selectedMapLocation = locId;
          if (isEnterableMapLocation(loc)) {
            SFX.pinKey();
            enterMapLocation(locId);
          } else {
            SFX.pinKey();
            renderCityMap();
          }
        } else {
          travelToMapLocation(locId, false);
        }
      });
    });
  }

  function renderCityMapInspector(locId) {
    const box = document.getElementById("map-inspector");
    if (!box) return;
    const loc = getMapLocationById(locId) || getMapLocationById(state.detectiveLocation) || getVisibleMapLocations()[0];
    if (!loc) return;

    const isHere = state.detectiveLocation === loc.id;
    const route = findMapRoute(state.detectiveLocation, loc.id);
    const desc = getMapLocationDesc(loc);
    const twistOv = getEffectiveMapOverride(loc.id);
    const effectiveAddress = getEffectiveMapAddress(loc);

    const isWalk = route.mode && route.mode.startsWith("пішки");
    let rightChip = isHere
      ? `<span class="map-chip amber">📍 ТИ ЗАРАЗ ТУТ</span>`
      : `<span class="map-chip">${isWalk ? "🚶 1 хв" : `🚗 ~${route.totalMin} хв`}</span>`;
    if (twistOv && twistOv.badge) {
      rightChip = `<span class="map-chip ${twistOv.badgeTone === "danger" ? "crimson" : "amber"}">${escapeHtml(twistOv.badge)}</span>`;
    }

    let statsHtml = "";
    let actionsHtml = "";

    if (loc.type === "apartment") {
      const totalZones = getAllApartmentHotspots().length;
      statsHtml = `
        <div class="map-insp-stats">
          <span class="stat-chip">Оглянуто: ${state.inspectedZones.length} / ${totalZones}</span>
          <span class="stat-chip">5 кімнат</span>
        </div>
      `;
      actionsHtml = isHere
        ? `<button class="btn btn-primary" data-map-action="enter" data-loc="${loc.id}" type="button">🔑 Увійти у квартиру № 404</button>`
        : `<button class="btn btn-primary" data-map-action="travel-enter" data-loc="${loc.id}" type="button">${isWalk ? "🚶 Перейти у квартиру № 404 →" : "🚗 Поїхати у квартиру № 404 →"}</button>`;
    } else if (loc.type === "office" || loc.type === "phone") {
      const pProg = getPhoneCluesProgress();
      const lockStatus = state.phonePasscodeUnlocked ? "🔓 iPhone розблоковано" : "🔒 iPhone на PIN-коді";
      if (pProg.found >= pProg.total) rightChip = `<span class="map-chip green">✓ iPhone ${pProg.found}/${pProg.total}</span>`;
      else if (!isHere) rightChip = `<span class="map-chip crimson">📱 ${pProg.found}/${pProg.total}</span>`;

      statsHtml = `
        <div class="map-insp-stats">
          <span class="stat-chip">${lockStatus}</span>
          <span class="stat-chip">У телефоні: ${pProg.found} / ${pProg.total}</span>
        </div>
      `;
      actionsHtml = isHere
        ? `
          <button class="btn btn-primary" data-map-action="enter" data-loc="${loc.id}" type="button">🚪 Увійти в офіс детектива</button>
          <button class="btn btn-secondary btn-sm" data-map-action="open-phone-direct" type="button">📱 Одразу відкрити iPhone</button>
        `
        : `<button class="btn btn-primary" data-map-action="travel-enter" data-loc="${loc.id}" type="button">🚗 Поїхати в офіс детектива →</button>`;
    } else if (loc.type === "surveillance") {
      const sProg = getSurveillanceCluesProgress();
      rightChip = sProg.found >= sProg.total
        ? `<span class="map-chip green">✓ ПЕРЕВІРЕНО</span>`
        : `<span class="map-chip amber">⚡ ШВИДКИЙ ДОСТУП</span>`;
      statsHtml = `
        <div class="map-insp-stats">
          <span class="stat-chip">4 кадри CCTV</span>
          <span class="stat-chip">Доказів: ${sProg.found} / ${sProg.total}</span>
        </div>
      `;
      actionsHtml = `<button class="btn btn-primary" data-map-action="enter" data-loc="${loc.id}" type="button">📹 Відкрити камери й паркінг</button>`;
    } else if (loc.type === "suspect" && loc.suspectId && DATA.suspects[loc.suspectId]) {
      const s = DATA.suspects[loc.suspectId];
      const broken = s.confrontations.filter((c) => state.brokenConfrontations[c.id]).length;
      const pct = Math.round((broken / s.confrontations.length) * 100);
      const newQs = getNewQuestionCountForSuspect(s);
      const pClass = pct === 0 ? "calm" : pct < 100 ? "tense" : "cracked";
      if (pct >= 100) rightChip = `<span class="map-chip green">✓ ВИКРИТО ${broken}/${s.confrontations.length}</span>`;
      else if (newQs > 0) rightChip = `<span class="map-chip amber">NEW ${newQs} ПИТАНЬ</span>`;

      statsHtml = `
        <div class="map-insp-stats">
          <span class="stat-chip">Викрито: ${broken} / ${s.confrontations.length}</span>
          <span class="stat-chip">Зріст: ${escapeHtml(s.height)}</span>
          ${newQs > 0 ? `<span class="stat-chip" style="color:#f8d48b;">✨ Нові питання: ${newQs}</span>` : ""}
        </div>
        <div class="pressure-box" style="margin-bottom:12px;">
          <div class="pressure-head">
            <span>ТИСК НА ДОПИТІ</span>
            <strong>${pct}%</strong>
          </div>
          <div class="pressure-track">
            <div class="pressure-fill ${pClass}" style="width:${Math.max(10, pct)}%;"></div>
          </div>
        </div>
      `;
      actionsHtml = isHere
        ? `<button class="btn btn-primary" data-map-action="enter" data-loc="${loc.id}" type="button">🗣️ Почати / продовжити допит</button>`
        : `<button class="btn btn-primary" data-map-action="travel-enter" data-loc="${loc.id}" type="button">${route.mode === "пішки по поверху" ? "🚶 Перейти в кв. 405 на допит →" : "🚗 Виїхати на допит →"}</button>`;
    } else if (loc.type === "clue_poi") {
      rightChip = loc.id === "poi_osokorky"
        ? `<span class="map-chip crimson">🚨 ГАРЯЧИЙ СЛІД</span>`
        : `<span class="map-chip green">✓ ПЕРЕВІРЕНЕ АЛІБІ</span>`;

      if (loc.id === "poi_okko") {
        actionsHtml = `
          <button class="btn btn-primary" data-map-action="inspect-ev" data-ev="${loc.evidenceId}" type="button">🧾 Відкрити квитанцію АЗС OKKO</button>
          ${!isHere ? `<button class="btn btn-secondary btn-sm" data-map-action="travel-only" data-loc="${loc.id}" type="button">🚗 Прокласти маршрут по трасі</button>` : ""}
        `;
      } else {
        actionsHtml = `
          <button class="btn btn-crimson" data-map-action="enter" data-loc="${loc.id}" type="button">⚖️ Перейти до фінального вердикту</button>
          <button class="btn btn-secondary btn-sm" data-map-action="inspect-ev" data-ev="${loc.evidenceId}" type="button">🚘 Відкрити зведення камер мосту</button>
        `;
      }
    }

    const routeLine = loc.instantOpen
      ? `<span>Доступ до архіву</span><strong>⚡ Миттєво по кліку</strong>`
      : isHere
        ? `<span>Позиція детектива</span><strong>На місці</strong>`
        : `<span>Маршрут (${route.mode})</span><strong>${route.totalKm.toFixed(1)} км · ~${route.totalMin} хв</strong>`;

    box.innerHTML = `
      <div class="map-insp-hero">
        <img loading="lazy" decoding="async" src="${loc.image}" alt="${escapeHtml(loc.title)}" />
        <div class="map-insp-hero-badges">
          <span class="map-chip">${escapeHtml(loc.district)}</span>
          ${rightChip}
        </div>
      </div>
      <div class="map-insp-body">
        <h3>${escapeHtml(loc.title)}</h3>
        <div class="map-insp-address">📍 ${escapeHtml(effectiveAddress)}</div>
        <p class="map-insp-desc">${escapeHtml(desc)}</p>
        <div class="map-insp-route-box">${routeLine}</div>
        ${statsHtml}
        <div class="map-insp-actions">${actionsHtml}</div>
      </div>
    `;

    box.querySelectorAll("[data-map-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const act = btn.dataset.mapAction;
        if (act === "enter") {
          SFX.pinKey();
          enterMapLocation(btn.dataset.loc);
        } else if (act === "travel-enter") {
          travelToMapLocation(btn.dataset.loc, true);
        } else if (act === "travel-only") {
          travelToMapLocation(btn.dataset.loc, false);
        } else if (act === "inspect-ev") {
          SFX.pinKey();
          openEvidenceLightbox(btn.dataset.ev);
        } else if (act === "open-phone-direct") {
          SFX.pinKey();
          switchTab("phone");
        }
      });
    });
  }

  function renderCityMapRoster() {
    const listEl = document.getElementById("map-roster-list");
    const countEl = document.getElementById("map-visited-count");
    if (!listEl) return;

    const visible = getVisibleMapLocations();
    const hiddenSuspects = getUndiscoveredSuspects();
    const activeId = selectedMapLocation || state.detectiveLocation;
    const visitedVisible = visible.filter((loc) => (state.visitedLocations || []).includes(loc.id)).length;
    if (countEl) {
      countEl.textContent = hiddenSuspects.length > 0
        ? `Відвідано: ${visitedVisible}/${visible.length} · +${hiddenSuspects.length} ?`
        : `Відвідано: ${visitedVisible} / ${visible.length}`;
    }

    const visibleHtml = visible
      .map((loc) => {
        const isHere = state.detectiveLocation === loc.id;
        const isSelected = activeId === loc.id;
        const route = findMapRoute(state.detectiveLocation, loc.id);
        let newTag = "";
        let sub = loc.district;

        if (loc.type === "suspect" && loc.suspectId && DATA.suspects[loc.suspectId]) {
          const s = DATA.suspects[loc.suspectId];
          const newQs = getNewQuestionCountForSuspect(s);
          const isNewPerson = (state.newlyDiscoveredSuspects || []).includes(loc.suspectId);
          const broken = s.confrontations.filter((c) => state.brokenConfrontations[c.id]).length;
          const twistOv = getEffectiveMapOverride(loc.id);
          if (twistOv && twistOv.badge) {
            newTag += `<span class="twist-mini-pill ${twistOv.badgeTone || "amber"}">${escapeHtml(twistOv.badge)}</span>`;
          }
          if (newQs > 0) newTag += `<span class="new-tag" style="margin-left:4px;">NEW ${newQs}</span>`;
          else if (isNewPerson) newTag += `<span class="new-tag" style="margin-left:4px;">НОВИЙ</span>`;
          sub = `${loc.district} · викрито ${broken}/${s.confrontations.length}`;
        } else if (loc.type === "office" || loc.type === "phone") {
          const pProg = getPhoneCluesProgress();
          if (pProg.found < pProg.total) newTag = `<span class="new-tag" style="margin-left:4px;background:var(--crimson);color:#fff;">📱 !</span>`;
          sub = `Стіл із iPhone · ${pProg.found}/${pProg.total} зачіпок`;
        } else if (loc.type === "surveillance") {
          const sProg = getSurveillanceCluesProgress();
          sub = `Камери та паркінг · ${sProg.found}/${sProg.total}`;
        }

        let thumb = `<img loading="lazy" decoding="async" src="${loc.image}" alt="" class="map-roster-thumb" />`;
        if (loc.type === "clue_poi") {
          thumb = `<span class="map-roster-ico">${loc.icon}</span>`;
        } else if (loc.type === "phone") {
          thumb = `<span class="map-roster-ico ico-phone">📱</span>`;
        }

        const isWalk = route.mode && route.mode.startsWith("пішки");
        const etaHtml = loc.instantOpen
          ? `<span class="map-eta-tag here">⚡ Відкрити</span>`
          : isHere
            ? `<span class="map-eta-tag here">📍 ТУТ</span>`
            : `<span class="map-eta-tag">${isWalk ? "🚶 1 хв" : `🚗 ${route.totalMin} хв`}</span>`;

        return `
          <button
            class="map-roster-item ${isSelected ? "selected" : ""} ${isHere ? "is-here" : ""}"
            data-roster-loc="${loc.id}"
            type="button"
          >
            ${thumb}
            <div class="map-roster-info">
              <div class="map-roster-name">${escapeHtml(loc.title)}${newTag}</div>
              <div class="map-roster-sub">${escapeHtml(sub)}</div>
            </div>
            <div class="map-roster-meta">${etaHtml}</div>
          </button>
        `;
      })
      .join("");

    const hiddenHtml =
      hiddenSuspects.length > 0
        ? `
          <div class="map-roster-locked" aria-label="Ще не виявлені фігуранти справи">
            <span class="map-roster-ico ico-locked">?</span>
            <div class="map-roster-info">
              <div class="map-roster-name">Невідомі фігуранти · ще ${hiddenSuspects.length}</div>
              <div class="map-roster-sub">Оглядай квартиру, iPhone і камери — нові люди з’являться на карті автоматично.</div>
            </div>
          </div>
        `
        : "";

    listEl.innerHTML = visibleHtml + hiddenHtml;

    listEl.querySelectorAll("[data-roster-loc]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const locId = btn.dataset.rosterLoc;
        const loc = getMapLocationById(locId);
        if (loc && loc.instantOpen) {
          SFX.pinKey();
          enterMapLocation(locId);
          return;
        }
        if (selectedMapLocation === locId) {
          if (state.detectiveLocation === locId) {
            SFX.pinKey();
            enterMapLocation(locId);
          } else {
            travelToMapLocation(locId, true);
          }
          return;
        }
        SFX.pinKey();
        selectedMapLocation = locId;
        renderCityMapInspector(locId);
        renderCityMapRoster();
        document.querySelectorAll(".map-pin").forEach((el) => {
          el.classList.toggle("selected", el.dataset.loc === locId);
        });
        drawMapPreviewRoute(locId);
      });
    });
  }

  function renderCityMap() {
    if (!DATA.cityMap) return;
    const curLoc = getMapLocationById(state.detectiveLocation) || getMapLocationById("apt_404");
    if (!selectedMapLocation || !getVisibleMapLocations().some((l) => l.id === selectedMapLocation)) {
      selectedMapLocation = curLoc ? curLoc.id : "apt_404";
    }

    const currentLabel = document.getElementById("map-current-label");
    if (currentLabel && curLoc) {
      currentLabel.textContent = `Зараз: ${curLoc.shortTitle}`;
    }

    const autoToggle = document.getElementById("map-auto-enter-toggle");
    if (autoToggle) {
      autoToggle.checked = state.mapAutoEnter !== false;
    }

    document.querySelectorAll(".map-daryna-link").forEach((el) => {
      el.classList.toggle("hidden", !isSuspectDiscovered("daryna"));
    });

    renderMapClueTracks();
    renderCityMapPins();
    renderCityMapInspector(selectedMapLocation);
    renderCityMapRoster();

    if (!mapTravelAnim && curLoc) {
      positionDetectiveMarker(curLoc.x, curLoc.y, null, false);
      drawMapPreviewRoute(selectedMapLocation);
    }
  }

  // ==========================================================================
  // ЛОКАЦІЯ «ОФІС ДЕТЕКТИВА» (ІНТЕРАКТИВНИЙ КАБІНЕТ БЕЗ ПІДКАЗОК)
  // ==========================================================================
  function getOfficeItems() {
    const pProg = getPhoneCluesProgress();
    return [
      {
        id: "office_phone",
        icon: "📱",
        label: "Резервний iPhone",
        hitBoxes: [{ x1: 43.8, x2: 56.0, y1: 74.5, y2: 85.5 }],
        priority: 3,
        title: "Резервний iPhone Соломії",
        eyebrow: "РЕЧОВИЙ ДОКАЗ · ПІД НАСТІЛЬНОЮ ЛАМПОЮ",
        text: state.phonePasscodeUnlocked
          ? `Смартфон розблоковано. Зібрано ${pProg.found} із ${pProg.total} зачіпок (Повідомлення, голосові, Фото, «Дім» і Нотатки).`
          : "Старий резервний iPhone SE Соломії з анонімної коробки. Екран заблоковано 4-значним кодом допуску.",
        primaryLabel: "📱 Взяти смартфон у руки",
        onPrimary: () => {
          SFX.pinKey();
          switchTab("phone");
        }
      },
      {
        id: "office_parcel",
        icon: "📦",
        label: "Анонімна коробка",
        hitBoxes: [
          { x1: 17.5, x2: 39.3, y1: 56.0, y2: 80.2 },
          { x1: 29.5, x2: 41.6, y1: 75.5, y2: 85.2 }
        ],
        priority: 2,
        title: "Анонімна посилка й ключі",
        eyebrow: "ДОСТАВЛЕНО 18 ЛИСТОПАДА · ОПЛАТА ГОТІВКОЮ НА ПОДОЛІ",
        text: "Картонна коробка без зворотної адреси. Всередині лежали ключі від квартири № 404, резервний iPhone Соломії та коротка записка: «Вона не поїхала у Варшаву. Перевір ніч 14 листопада з 21:00 до 01:30. Не довіряй нікому на слово.»",
        primaryLabel: "📄 Відкрити оригінал записки",
        onPrimary: () => {
          SFX.pinKey();
          openEvidenceLightbox("ev_box_note");
        }
      },
      {
        id: "office_report",
        icon: "📄",
        label: "Рапорт поліції",
        hitBoxes: [
          { x1: 58.0, x2: 82.5, y1: 74.2, y2: 94.8 },
          { x1: 53.4, x2: 60.0, y1: 83.5, y2: 92.5 }
        ],
        priority: 2,
        title: "Поліцейський рапорт № 404/11",
        eyebrow: "ПЕРЕВІРКУ ЗАКРИТО ЗА 48 ГОДИН",
        text: "Офіційний витяг поліції: паспортні дані Соломії (27.03.1994, зріст 164 см, без авто) та 3 пункти, через які справу списали на «добровільний від’їзд до Варшави».",
        primaryLabel: "📋 Відкрити повний рапорт",
        onPrimary: () => {
          collectEvidence("ev_police_report");
          SFX.pinKey();
          openEvidenceLightbox("ev_police_report");
        }
      },
      {
        id: "office_board",
        icon: "🧵",
        label: "Дошка зв’язків",
        hitBoxes: [{ x1: 60.0, x2: 94.8, y1: 11.0, y2: 55.2 }],
        priority: 2,
        title: "Дошка розслідування",
        eyebrow: "АНАЛІЗ ДОКАЗІВ · ЧЕРВОНІ НИТКИ",
        text: `На стіні твого офісу — пробкова дошка для зіставлення фактів. Зараз знайдено ${state.boardLinksFound.length} із ${DATA.board.links.length} ключових зв’язків та ${state.collectedEvidence.length} із ${Object.keys(DATA.evidence).length} доказів.`,
        primaryLabel: "🧵 Підійти до дошки зв’язків",
        onPrimary: () => {
          SFX.pinKey();
          switchTab("notebook");
          switchSubtab("board");
        }
      }
    ];
  }

  const OFFICE_AMBIENT_HINTS = [
    {
      hitBox: { x1: 83.5, x2: 93.2, y1: 69.5, y2: 85.5 },
      text: "Свіжа нічна кава ще парує — попереду довга ніч."
    },
    {
      hitBox: { x1: 0.0, x2: 27.5, y1: 0.0, y2: 72.0 },
      text: "За вікном Солом’янки моросить листопадовий дощ."
    },
    {
      hitBox: { x1: 39.2, x2: 53.2, y1: 32.0, y2: 74.0 },
      text: "Тепле світло латунної лампи падає на робочий стіл."
    },
    {
      hitBox: { x1: 40.0, x2: 58.5, y1: 12.0, y2: 34.0 },
      text: "Старі архівні папки та довідники з попередніх справ."
    }
  ];

  function matchesHitBoxes(item, xPct, yPct) {
    const boxes = item.hitBoxes || (item.hitBox ? [item.hitBox] : []);
    return boxes.some((b) => xPct >= b.x1 && xPct <= b.x2 && yPct >= b.y1 && yPct <= b.y2);
  }

  function handleOfficeSceneClick(e) {
    const wrap = document.getElementById("office-scene-wrap");
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    const xPct = ((e.clientX - rect.left) / rect.width) * 100;
    const yPct = ((e.clientY - rect.top) / rect.height) * 100;

    const items = getOfficeItems();
    const matches = items
      .filter((it) => matchesHitBoxes(it, xPct, yPct))
      .sort((a, b) => (b.priority || 0) - (a.priority || 0));

    const fb = document.getElementById("office-feedback");

    if (matches.length > 0) {
      if (fb) fb.textContent = "";
      const item = matches[0];
      if (item.id === "office_phone" || item.id === "office_board") {
        selectedOfficeItem = null;
        item.onPrimary();
        return;
      }
      if (selectedOfficeItem === item.id) {
        item.onPrimary();
        return;
      }
      selectedOfficeItem = item.id;
      if (item.id === "office_report") {
        const isNew = collectEvidence("ev_police_report");
        if (!isNew) SFX.pinKey();
      } else {
        SFX.pinKey();
      }
      renderOffice();
      return;
    }

    SFX.forensicMiss();
    const ripple = document.createElement("div");
    ripple.className = "scene-search-ripple";
    ripple.style.left = `${xPct}%`;
    ripple.style.top = `${yPct}%`;
    wrap.appendChild(ripple);
    setTimeout(() => ripple.remove(), 750);

    if (fb) {
      const ambient = OFFICE_AMBIENT_HINTS.find(
        (z) => xPct >= z.hitBox.x1 && xPct <= z.hitBox.x2 && yPct >= z.hitBox.y1 && yPct <= z.hitBox.y2
      );
      if (ambient) {
        fb.textContent = ambient.text;
      } else {
        const phrases = [
          "Тут нічого особливого. Придивись уважніше до кабінету.",
          "Порожньо — спробуй оглянути інші предмети в кімнаті."
        ];
        fb.textContent = phrases[Math.floor(Math.random() * phrases.length)];
      }
    }
  }

  function renderOffice() {
    const inspector = document.getElementById("office-inspector");
    if (!inspector) return;

    const items = getOfficeItems();
    const active = selectedOfficeItem ? items.find((it) => it.id === selectedOfficeItem) : null;

    if (!active) {
      inspector.innerHTML = `
        <div class="inspector-placeholder">
          <div class="placeholder-icon">🕵️</div>
          <h3>Твій нічний кабінет</h3>
          <p>Озирнися в офісі й натискай прямо на предмети в кімнаті, щоб роздивитися їх ближче або продовжити роботу зі справою.</p>
        </div>
      `;
      return;
    }

    inspector.innerHTML = `
      <div class="office-insp-box">
        <div class="office-insp-head">
          <div class="office-insp-ico">${active.icon}</div>
          <div>
            <h3>${escapeHtml(active.title)}</h3>
            <div class="office-insp-sub">${escapeHtml(active.eyebrow)}</div>
          </div>
        </div>
        <p class="office-insp-text">${escapeHtml(active.text)}</p>
        <div class="office-insp-actions">
          <button id="office-primary-action" class="btn btn-primary" type="button">
            ${escapeHtml(active.primaryLabel)}
          </button>
        </div>
      </div>
    `;

    const primaryBtn = document.getElementById("office-primary-action");
    if (primaryBtn) primaryBtn.addEventListener("click", active.onPrimary);
  }

  // ==========================================================================
  // ВКЛАДКА 2: РЕАЛІСТИЧНИЙ iPHONE (iOS DARK MODE + DYNAMIC ISLAND)
  // ==========================================================================
  const IOS_ICONS = {
    messages: `<svg viewBox="0 0 32 32" width="32" height="32" fill="#fff"><path d="M16 5.5C9.9 5.5 5 9.6 5 14.7c0 2.8 1.5 5.4 3.9 7.1-.2 1.7-1.1 3.3-2 4.3-.2.2 0 .5.3.5 2-.1 4.2-.8 5.7-1.8 1 .2 2 .4 3.1.4 6.1 0 11-4.1 11-9.2S22.1 5.5 16 5.5Z"/></svg>`,
    photos: `<svg viewBox="0 0 36 36" width="36" height="36"><rect x="15.5" y="4" width="5" height="12" rx="2.5" fill="#ff9f0a"/><rect x="15.5" y="20" width="5" height="12" rx="2.5" fill="#5e5ce6"/><rect x="4" y="15.5" width="12" height="5" rx="2.5" fill="#30d158"/><rect x="20" y="15.5" width="12" height="5" rx="2.5" fill="#ff375f"/><rect x="15.5" y="4" width="5" height="12" rx="2.5" fill="#ff453a" transform="rotate(45 18 18)" opacity="0.88"/><rect x="15.5" y="4" width="5" height="12" rx="2.5" fill="#ffd60a" transform="rotate(-45 18 18)" opacity="0.88"/><rect x="15.5" y="4" width="5" height="12" rx="2.5" fill="#32ade6" transform="rotate(135 18 18)" opacity="0.88"/><rect x="15.5" y="4" width="5" height="12" rx="2.5" fill="#bf5af2" transform="rotate(-135 18 18)" opacity="0.88"/></svg>`,
    notes: `<div class="ios-notes-top"></div><div class="ios-notes-lines"><span></span><span></span><span></span></div>`,
    home: `<svg viewBox="0 0 32 32" width="30" height="30" fill="#fff"><path d="M16 5.5 5.5 14.2a1 1 0 0 0 .6 1.8H8v9a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 24 25v-9h1.9a1 1 0 0 0 .6-1.8L16 5.5Zm0 6.7 4.5 3.8V23h-9v-7l4.5-3.8Z"/></svg>`,
    phone: `<svg viewBox="0 0 32 32" width="28" height="28" fill="#fff"><path d="M10.7 6.8c.5-.4 1.3-.3 1.7.2l2.3 3c.4.5.3 1.2-.1 1.7l-1.5 1.3c-.3.3-.4.8-.2 1.2 1 2 2.9 3.9 4.9 4.9.4.2.9.1 1.2-.2l1.3-1.5c.5-.4 1.2-.5 1.7-.1l3 2.3c.5.4.6 1.2.2 1.7l-1.2 1.6c-.9 1.2-2.4 1.7-3.9 1.3-5.2-1.4-10.7-6.9-12.1-12.1-.4-1.5.1-3 1.3-3.9l1.4-1.4Z"/></svg>`,
    calendar: `<div class="ios-cal-icon"><span class="ios-cal-icon-day">ЧТ</span><span class="ios-cal-icon-num">14</span></div>`
  };

  function renderPhone() {
    const screen = document.getElementById("phone-screen");
    const device = document.querySelector(".phone-device");
    const showWallpaper = !state.phonePasscodeUnlocked || state.phoneView === "home";
    if (device) device.classList.toggle("is-home", showWallpaper);

    if (!state.phonePasscodeUnlocked) {
      stopVoicePlayback();
      if (lockStep === "passcode") {
        renderPhonePasscodeScreen(screen);
      } else {
        renderPhoneLockScreen(screen);
      }
      renderPhoneGuideProgress();
      return;
    }

    if (state.phoneView === "home") {
      stopVoicePlayback();
      const chatLeft = ["ev_chat_marko", "ev_chat_olena_sms", "ev_chat_daryna"].filter((e) => !hasEvidence(e)).length;
      const vaultLeft = ["ev_vault_1910", "ev_vault_4827"].filter((e) => !hasEvidence(e)).length;
      const galleryDone = hasEvidence("ev_gallery_clues");
      const smartDone = hasEvidence("ev_smart_speaker");

      screen.innerHTML = `
        <div class="ios-home-view">
          <div>
            <div class="ios-weather-widget">
              <div class="ios-widget-top">
                <div>
                  <div class="ios-widget-city">Київ</div>
                  <div class="ios-widget-date">Четвер, 14 листопада · Резервний iPhone</div>
                </div>
                <div class="ios-widget-temp">4°</div>
              </div>
              <div class="ios-widget-foot">
                <span>🌧️ Сильний дощ</span>
                <span>В: 6° · Н: 2°</span>
              </div>
            </div>

            <div class="ios-app-grid">
              <button class="ios-app-btn" data-app="chats" type="button">
                <span class="ios-squircle app-messages">${IOS_ICONS.messages}</span>
                <span class="ios-badge${chatLeft === 0 ? " done" : ""}">${chatLeft === 0 ? "✓" : chatLeft}</span>
                <span class="ios-app-label">Повідомл.</span>
              </button>

              <button class="ios-app-btn" data-app="gallery" type="button">
                <span class="ios-squircle app-photos">${IOS_ICONS.photos}</span>
                <span class="ios-badge${galleryDone ? " done" : ""}">${galleryDone ? "✓" : "3"}</span>
                <span class="ios-app-label">Фото</span>
              </button>

              <button class="ios-app-btn" data-app="notes" type="button">
                <span class="ios-squircle app-notes">${IOS_ICONS.notes}</span>
                <span class="ios-badge${vaultLeft === 0 ? " done" : ""}">${vaultLeft === 0 ? "✓" : vaultLeft}</span>
                <span class="ios-app-label">Нотатки</span>
              </button>

              <button class="ios-app-btn" data-app="smarthome" type="button">
                <span class="ios-squircle app-home">${IOS_ICONS.home}</span>
                <span class="ios-badge${smartDone ? " done" : ""}">${smartDone ? "✓" : "!"}</span>
                <span class="ios-app-label">Дім</span>
              </button>

              <button class="ios-app-btn" data-app="calls" type="button">
                <span class="ios-squircle app-phone">${IOS_ICONS.phone}</span>
                <span class="ios-badge">3</span>
                <span class="ios-app-label">Телефон</span>
              </button>

              <button class="ios-app-btn" data-app="calendar" type="button">
                <span class="ios-squircle app-calendar">${IOS_ICONS.calendar}</span>
                <span class="ios-app-label">Календар</span>
              </button>
            </div>
          </div>

          <div>
            <div class="ios-home-hint">Натисни смугу внизу, щоб повернутись на домашній екран</div>
            <div class="ios-dock">
              <button class="ios-app-btn" data-app="calls" type="button" aria-label="Телефон">
                <span class="ios-squircle app-phone">${IOS_ICONS.phone}</span>
              </button>
              <button class="ios-app-btn" data-app="chats" type="button" aria-label="Повідомлення">
                <span class="ios-squircle app-messages">${IOS_ICONS.messages}</span>
              </button>
              <button class="ios-app-btn" data-app="gallery" type="button" aria-label="Фото">
                <span class="ios-squircle app-photos">${IOS_ICONS.photos}</span>
              </button>
              <button class="ios-app-btn" data-app="notes" type="button" aria-label="Нотатки">
                <span class="ios-squircle app-notes">${IOS_ICONS.notes}</span>
              </button>
            </div>
          </div>
        </div>
      `;

      screen.querySelectorAll("[data-app]").forEach((btn) => {
        btn.addEventListener("click", () => {
          SFX.pinKey();
          state.phoneView = btn.dataset.app;
          state.phoneSubId = null;
          pinBuffer = "";
          saveState();
          renderPhone();
        });
      });
    } else if (state.phoneView === "chats") {
      renderPhoneChats(screen);
    } else if (state.phoneView === "calls") {
      renderPhoneCalls(screen);
    } else if (state.phoneView === "gallery") {
      renderPhoneGallery(screen);
    } else if (state.phoneView === "notes") {
      renderPhoneNotes(screen);
    } else if (state.phoneView === "smarthome") {
      renderPhoneSmartHome(screen);
    } else if (state.phoneView === "calendar") {
      renderPhoneCalendar(screen);
    }

    renderPhoneGuideProgress();
  }

  function openLockPasscode(targetApp = null) {
    SFX.pinKey();
    pendingLockApp = targetApp;
    lockStep = "passcode";
    lockPinBuffer = "";
    renderPhone();
  }

  function unlockPhone(targetApp = null) {
    SFX.pinUnlock();
    state.phonePasscodeUnlocked = true;
    state.phoneView = targetApp || pendingLockApp || "home";
    state.phoneSubId = null;
    lockStep = "notifications";
    lockPinBuffer = "";
    pendingLockApp = null;
    saveState();
    showToast("iPHONE РОЗБЛОКОВАНО", "Доступ до резервного смартфона Соломії відкрито.");
    renderPhone();
  }

  function lockPhone() {
    SFX.pinKey();
    stopVoicePlayback();
    state.phonePasscodeUnlocked = false;
    state.phoneView = "home";
    state.phoneSubId = null;
    lockStep = "notifications";
    lockPinBuffer = "";
    pendingLockApp = null;
    saveState();
    renderPhone();
  }

  function renderPhoneLockScreen(screen) {
    screen.innerHTML = `
      <div class="ios-lockscreen">
        <div class="lock-header">
          <div class="lock-icon-top">🔒</div>
          <div class="lock-date">Четвер, 14 листопада</div>
          <div class="lock-clock">21:42</div>
        </div>

        <div class="lock-notifs">
          <button class="lock-notif-card" data-lock-open="calls" type="button">
            <span class="lock-notif-ico">${IOS_ICONS.phone}</span>
            <div class="lock-notif-body">
              <div class="lock-notif-top">
                <strong>Дарина (кв. 405)</strong>
                <span>15 лис, 09:14</span>
              </div>
              <div class="lock-notif-text">Пропущений виклик</div>
            </div>
          </button>

          <button class="lock-notif-card" data-lock-open="calls" type="button">
            <span class="lock-notif-ico">${IOS_ICONS.phone}</span>
            <div class="lock-notif-body">
              <div class="lock-notif-top">
                <strong>Лєна (Редакція)</strong>
                <span>15 лис, 11:30</span>
              </div>
              <div class="lock-notif-text">Пропущений виклик</div>
            </div>
          </button>
        </div>

        <div class="lock-bottom-actions">
          <span class="lock-round-btn" aria-hidden="true">🔦</span>
          <button id="unlock-iphone-btn" class="lock-unlock-btn" type="button">🔓 Ввести код допуску</button>
          <span class="lock-round-btn" aria-hidden="true">📷</span>
        </div>
      </div>
    `;

    screen.querySelector("#unlock-iphone-btn").addEventListener("click", () => openLockPasscode("home"));
    screen.querySelectorAll("[data-lock-open]").forEach((btn) => {
      btn.addEventListener("click", () => openLockPasscode(btn.dataset.lockOpen));
    });

    // На екрані блокування iPhone прямо видно пропущений виклик від Дарини (кв. 405)
    discoverSuspect("daryna", "пропущений виклик на екрані iPhone (кв. 405)");
  }

  function renderPhonePasscodeScreen(screen) {
    const keypadKeys = [
      { k: "1", abc: "" }, { k: "2", abc: "ABC" }, { k: "3", abc: "DEF" },
      { k: "4", abc: "GHI" }, { k: "5", abc: "JKL" }, { k: "6", abc: "MNO" },
      { k: "7", abc: "PQRS" }, { k: "8", abc: "TUV" }, { k: "9", abc: "WXYZ" },
      { k: "BACK", abc: "", action: true, label: "Назад" },
      { k: "0", abc: "" },
      { k: "⌫", abc: "", action: true, label: "Стерти" }
    ];

    screen.innerHTML = `
      <div class="ios-lock-passcode">
        <div class="lock-pass-lock">🔒</div>
        <div class="lock-pass-title">Введіть код допуску</div>
        <div id="lock-pin-dots" class="pin-dots">
          ${[0, 1, 2, 3].map((i) => `<div class="pin-dot ${lockPinBuffer[i] ? "filled" : ""}"></div>`).join("")}
        </div>
        <div id="lock-pin-error" class="lock-pass-error"></div>
        <div class="lock-pin-keypad">
          ${keypadKeys
            .map((item) =>
              item.action
                ? `<button class="pin-key action" data-lock-key="${item.k}" type="button">${item.label}</button>`
                : `<button class="pin-key" data-lock-key="${item.k}" type="button"><span class="pin-key-num">${item.k}</span>${item.abc ? `<span class="pin-key-abc">${item.abc}</span>` : ""}</button>`
            )
            .join("")}
        </div>
      </div>
    `;

    screen.querySelectorAll("[data-lock-key]").forEach((btn) => {
      btn.addEventListener("click", () => handleLockPinKey(btn.dataset.lockKey));
    });
  }

  function handleLockPinKey(key) {
    const errEl = document.getElementById("lock-pin-error");
    if (key === "BACK") {
      SFX.pinKey();
      lockStep = "notifications";
      lockPinBuffer = "";
      pendingLockApp = null;
      renderPhone();
      return;
    }
    if (key === "⌫") {
      SFX.pinKey();
      lockPinBuffer = lockPinBuffer.slice(0, -1);
      renderPhone();
      return;
    }
    if (lockPinBuffer.length >= 4) return;
    SFX.pinKey();
    lockPinBuffer += key;

    const dots = document.querySelectorAll("#lock-pin-dots .pin-dot");
    dots.forEach((d, idx) => {
      d.classList.toggle("filled", idx < lockPinBuffer.length);
    });

    if (lockPinBuffer.length === 4) {
      const expected = DATA.phone.passcode || "2703";
      if (lockPinBuffer === expected) {
        setTimeout(() => unlockPhone(pendingLockApp || "home"), 140);
      } else {
        SFX.pinError();
        const dotsWrap = document.getElementById("lock-pin-dots");
        if (dotsWrap) dotsWrap.classList.add("shake");
        if (errEl) errEl.textContent = "Неправильний код допуску";
        setTimeout(() => {
          lockPinBuffer = "";
          renderPhone();
        }, 560);
      }
    }
  }

  function renderPhoneChats(screen) {
    if (!state.phoneSubId) {
      stopVoicePlayback();
      screen.innerHTML = `
        <div class="ios-app-shell">
          <div class="imsg-list-header">
            <div class="imsg-top-bar">
              <button class="ios-back-link" id="p-back-home" type="button">‹ Екран</button>
              <span style="color:#0a84ff; font-size:0.95rem; opacity:0.7;" aria-hidden="true">✎</span>
            </div>
            <div class="imsg-large-title">Повідомлення</div>
            <div class="imsg-search-bar" aria-hidden="true">
              <span>🔍</span><span>Пошук</span>
            </div>
          </div>
          <div class="chat-list">
            ${DATA.phone.chats
              .map((c) => {
                const realMsgs = c.messages.filter((m) => m.from !== "system");
                const last = realMsgs[realMsgs.length - 1] || c.messages[c.messages.length - 1];
                const previewText = last.voice ? `Аудіоповідомлення (${last.voice.duration})` : last.text;
                const shortDate = last.time.split("·")[0].trim();
                const unread = c.evidenceId && !hasEvidence(c.evidenceId);
                return `
                  <button class="chat-row" data-chat="${c.id}" type="button">
                    <span class="chat-unread-dot ${unread ? "" : "read"}"></span>
                    ${
                      c.avatar
                        ? `<img loading="lazy" decoding="async" src="${c.avatar}" alt="${escapeHtml(c.name)}" class="chat-avatar" />`
                        : `<div class="chat-avatar">${escapeHtml(c.initials || "?")}</div>`
                    }
                    <div class="chat-row-info">
                      <div class="chat-row-top">
                        <span class="chat-row-name">${escapeHtml(c.name)}</span>
                        <span class="chat-row-time">${escapeHtml(shortDate)} ›</span>
                      </div>
                      <div class="chat-row-preview">${escapeHtml(previewText)}</div>
                    </div>
                  </button>
                `;
              })
              .join("")}
          </div>
        </div>
      `;
      screen.querySelector("#p-back-home").addEventListener("click", goPhoneHome);
      screen.querySelectorAll("[data-chat]").forEach((b) => {
        b.addEventListener("click", () => {
          SFX.pinKey();
          state.phoneSubId = b.dataset.chat;
          saveState();
          renderPhone();
        });
      });
      return;
    }

    const chat = DATA.phone.chats.find((c) => c.id === state.phoneSubId);
    if (!chat) {
      state.phoneSubId = null;
      renderPhone();
      return;
    }

    if (!Array.isArray(state.openedChats)) state.openedChats = [];
    if (!state.openedChats.includes(chat.id)) {
      state.openedChats.push(chat.id);
      if (chat.id === "chat_daryna") {
        discoverSuspect("daryna", "листування в iPhone");
      } else if (chat.id === "chat_marko") {
        state.markoAddressKnown = true;
        discoverSuspect("marko", "листування в iPhone");
      }
      saveState();
    } else if (chat.id === "chat_marko" && !state.markoAddressKnown) {
      state.markoAddressKnown = true;
      saveState();
    }

    const isLogged = chat.evidenceId && hasEvidence(chat.evidenceId);
    const barHeights = [30, 58, 44, 86, 68, 38, 92, 64, 48, 78, 95, 52, 40, 74, 60, 36, 82, 44, 66, 34];

    // Відокремлюємо реальні бульбашки iMessage від поліцейського витягу
    const msgList = chat.messages.filter((m) => m.from !== "system");
    const sysList = chat.messages.filter((m) => m.from === "system");

    let lastDateKey = "";
    let threadHtml = "";

    msgList.forEach((m, idx) => {
      const datePart = m.time.split("·")[0].trim();
      const timePart = m.time.split("·")[1] ? m.time.split("·")[1].trim() : "";
      const prev = msgList[idx - 1];
      const next = msgList[idx + 1];

      // Центрований заголовок дати/часу при зміні дня або великому проміжку
      if (datePart !== lastDateKey) {
        threadHtml += `<div class="imsg-date-sep">${escapeHtml(datePart)}${timePart ? " о " + escapeHtml(timePart) : ""}</div>`;
        lastDateKey = datePart;
      }

      const prevSameDate = prev && prev.time.split("·")[0].trim() === datePart;
      const nextSameDate = next && next.time.split("·")[0].trim() === datePart;
      const startsGroup = !prev || prev.from !== m.from || !prevSameDate;
      const endsGroup = !next || next.from !== m.from || !nextSameDate;
      const gapCls = startsGroup && idx > 0 && prevSameDate ? " gap-top" : "";
      const tailCls = endsGroup ? " has-tail" : "";

      if (m.voice) {
        const vid = `${chat.id}_v_${idx}`;
        const showTr = Boolean(state.openTranscripts[vid]);
        const isPlayingThis = activeVoiceSrc === m.voice.src && activeVoiceAudio && !activeVoiceAudio.paused;
        threadHtml += `
          <div class="bubble ${m.from} voice-bubble${gapCls}${tailCls}">
            <div class="voice-msg" data-voice-wrap="${vid}" data-src="${m.voice.src}">
              <div class="voice-controls">
                <button class="voice-play-btn" data-play-voice="${vid}" type="button" aria-label="Прослухати аудіо">
                  ${isPlayingThis ? "⏸" : "▶"}
                </button>
                <div class="voice-wave" id="wave_${vid}">
                  ${barHeights.map((h) => `<span class="voice-bar" style="height:${h}%"></span>`).join("")}
                </div>
                <span class="voice-dur" id="dur_${vid}">${escapeHtml(m.voice.duration)}</span>
              </div>
              <button class="voice-transcript-toggle" data-toggle-tr="${vid}" type="button">
                ${showTr ? "Сховати транскрипцію" : "Показати транскрипцію"}
              </button>
              ${showTr ? `<div class="voice-transcript-box">${escapeHtml(m.voice.transcript)}</div>` : ""}
            </div>
          </div>
        `;
      } else {
        threadHtml += `<div class="bubble ${m.from}${gapCls}${tailCls}">${escapeHtml(m.text)}</div>`;
      }

      // Підпис «Прочитано» під останнім надісланим Соломією повідомленням
      if (idx === msgList.length - 1 && m.from === "me") {
        threadHtml += `<div class="imsg-receipt">Прочитано ${escapeHtml(timePart)}</div>`;
      }
    });

    const sysHtml = sysList
      .map(
        (s) => `
        <div class="imsg-police-attach">
          <strong>${escapeHtml(s.time)}</strong>
          <div>${escapeHtml(s.text)}</div>
        </div>
      `
      )
      .join("");

    screen.innerHTML = `
      <div class="ios-app-shell">
        <div class="imsg-thread-nav">
          <button class="ios-back-link" id="p-back-chats" type="button">‹ Чати</button>
          <div class="imsg-contact-center">
            ${
              chat.avatar
                ? `<img loading="lazy" decoding="async" src="${chat.avatar}" alt="${escapeHtml(chat.name)}" class="imsg-mini-avatar" />`
                : `<div class="imsg-mini-avatar">${escapeHtml(chat.initials || "?")}</div>`
            }
            <div class="imsg-contact-name">${escapeHtml(chat.name)} ›</div>
          </div>
          ${
            chat.evidenceId
              ? `<button id="log-chat-ev" class="imsg-save-pill ${isLogged ? "saved" : ""}" type="button" title="Зберегти листування у докази">${isLogged ? "✓ У справі" : "📌 Доказ"}</button>`
              : `<span></span>`
          }
        </div>

        <div class="imsg-thread-body">
          <div class="chat-thread">${threadHtml}</div>
          ${sysHtml}
        </div>

        <div class="ios-input-bar" aria-hidden="true">
          <span class="ios-plus-circle">+</span>
          <div class="ios-input-pill">
            <span>iMessage</span>
            <span style="opacity:0.65;">🎙️</span>
          </div>
        </div>
      </div>
    `;

    screen.querySelector("#p-back-chats").addEventListener("click", () => {
      stopVoicePlayback();
      state.phoneSubId = null;
      saveState();
      renderPhone();
    });

    screen.querySelectorAll("[data-toggle-tr]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const vid = btn.dataset.toggleTr;
        state.openTranscripts[vid] = !state.openTranscripts[vid];
        saveState();
        renderPhone();
      });
    });

    screen.querySelectorAll("[data-play-voice]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const vid = btn.dataset.playVoice;
        const wrap = screen.querySelector(`[data-voice-wrap="${vid}"]`);
        const src = wrap.dataset.src;
        toggleVoiceMessage(vid, src, btn);
      });
    });

    const logBtn = screen.querySelector("#log-chat-ev");
    if (logBtn) {
      logBtn.addEventListener("click", () => {
        collectEvidence(chat.evidenceId);
        renderPhone();
      });
    }
  }

  function toggleVoiceMessage(vid, src, playBtn) {
    const di = document.getElementById("dynamic-island");
    if (activeVoiceAudio && activeVoiceSrc === src) {
      if (!activeVoiceAudio.paused) {
        activeVoiceAudio.pause();
        playBtn.textContent = "▶";
        if (di) di.classList.remove("playing");
      } else {
        activeVoiceAudio.play();
        playBtn.textContent = "⏸";
        if (di) di.classList.add("playing");
      }
      return;
    }

    stopVoicePlayback();
    const audio = new Audio(src);
    activeVoiceAudio = audio;
    activeVoiceSrc = src;
    playBtn.textContent = "⏸";
    if (di) di.classList.add("playing");

    audio.addEventListener("timeupdate", () => {
      const wave = document.getElementById(`wave_${vid}`);
      const durEl = document.getElementById(`dur_${vid}`);
      if (!wave || !audio.duration) return;
      const ratio = audio.currentTime / audio.duration;
      const bars = wave.querySelectorAll(".voice-bar");
      const lit = Math.ceil(ratio * bars.length);
      bars.forEach((b, i) => b.classList.toggle("played", i < lit));
      if (durEl) durEl.textContent = formatTime(Math.floor(audio.currentTime));
    });

    audio.addEventListener("ended", () => {
      playBtn.textContent = "▶";
      if (di) di.classList.remove("playing");
      const wave = document.getElementById(`wave_${vid}`);
      if (wave) wave.querySelectorAll(".voice-bar").forEach((b) => b.classList.remove("played"));
      activeVoiceSrc = null;
      activeVoiceAudio = null;
    });

    audio.play().catch(() => {
      playBtn.textContent = "▶";
      if (di) di.classList.remove("playing");
      showToast("АУДІО", "Натисни «📝 Показати розшифровку», щоб прочитати текст голосового.");
    });
  }

  function renderPhoneCalls(screen) {
    const contactToChat = {
      "Лєна (Редакція)": "chat_olena",
      "Марко Дорош": "chat_marko",
      "Дарина (кв. 405)": "chat_daryna",
      "Невідомий номер": "chat_unknown"
    };

    // Картка контакту iOS
    if (state.phoneSubId) {
      const call = DATA.phone.calls.find((c) => c.id === state.phoneSubId) || DATA.phone.calls[0];
      const personCalls = DATA.phone.calls.filter((c) => c.name === call.name);
      const linkedChat = contactToChat[call.name];

      screen.innerHTML = `
        <div class="ios-app-shell">
          <div class="ios-navbar">
            <button class="ios-back-link" id="p-back-calls" type="button">‹ Недавні</button>
            <div class="ios-nav-title">Контакт</div>
            <span class="ios-nav-spacer"></span>
          </div>
          <div class="ios-contact-sheet">
            ${
              call.avatar
                ? `<img loading="lazy" decoding="async" src="${call.avatar}" alt="${escapeHtml(call.name)}" class="contact-big-avatar" />`
                : `<div class="contact-big-avatar">${escapeHtml(call.initials || "?")}</div>`
            }
            <div class="contact-sheet-name">${escapeHtml(call.name)}</div>
            <div class="contact-sheet-role">${escapeHtml(call.role || "")}</div>

            <div class="contact-actions-row">
              <button class="contact-act-pill ${linkedChat ? "" : "disabled"}" id="contact-open-chat" type="button" ${linkedChat ? "" : "disabled"}>
                <span class="contact-act-ico">💬</span><span>повідомл.</span>
              </button>
              <div class="contact-act-pill disabled"><span class="contact-act-ico">📞</span><span>виклик</span></div>
              <div class="contact-act-pill disabled"><span class="contact-act-ico">🎥</span><span>відео</span></div>
              <div class="contact-act-pill disabled"><span class="contact-act-ico">✉️</span><span>пошта</span></div>
            </div>

            <div class="contact-card-box">
              <div class="contact-card-label">мобільний</div>
              <div class="contact-card-phone">${escapeHtml(call.phone || "Приховано")}</div>
            </div>

            <div class="contact-card-box">
              <div class="contact-card-label">Історія викликів (${personCalls.length})</div>
              ${personCalls
                .map(
                  (pc) => `
                  <div class="contact-hist-row ${pc.type === "missed" ? "missed" : ""}">
                    <span>${escapeHtml(pc.time)}</span>
                    <span>${escapeHtml(pc.duration)}</span>
                  </div>
                `
                )
                .join("")}
            </div>
          </div>
        </div>
      `;

      screen.querySelector("#p-back-calls").addEventListener("click", () => {
        SFX.pinKey();
        state.phoneSubId = null;
        saveState();
        renderPhone();
      });
      const chatBtn = screen.querySelector("#contact-open-chat");
      if (chatBtn && linkedChat) {
        chatBtn.addEventListener("click", () => {
          SFX.pinKey();
          state.phoneView = "chats";
          state.phoneSubId = linkedChat;
          saveState();
          renderPhone();
        });
      }
      return;
    }

    const filteredCalls =
      state.callFilter === "missed"
        ? DATA.phone.calls.filter((c) => c.type === "missed")
        : DATA.phone.calls;

    screen.innerHTML = `
      <div class="ios-app-shell">
        <div class="ios-navbar">
          <button class="ios-back-link" id="p-back-home" type="button">‹ Екран</button>
          <div class="ios-segmented" role="tablist">
            <button class="ios-seg-btn ${state.callFilter === "all" ? "active" : ""}" data-cfilter="all" type="button">Усі</button>
            <button class="ios-seg-btn ${state.callFilter === "missed" ? "active" : ""}" data-cfilter="missed" type="button">Пропущені</button>
          </div>
          <span class="ios-nav-spacer" style="width:44px;"></span>
        </div>
        <div class="ios-app-body">
          <div style="font-size:1.45rem; font-weight:800; letter-spacing:-0.02em; color:#fff; margin-bottom:8px;">Недавні</div>
          ${filteredCalls
            .map(
              (c) => `
            <div class="call-item ${c.type}" data-open-call="${c.id}">
              <div>
                <div class="call-name">${c.type === "out" ? "↗ " : ""}${escapeHtml(c.name)}</div>
                <div class="call-note">${escapeHtml(c.note)}</div>
              </div>
              <div class="call-row-right">
                <div class="call-time">
                  <div>${escapeHtml(c.time)}</div>
                  <div>${escapeHtml(c.duration)}</div>
                </div>
                <span class="ios-info-circle" title="Картка контакту">i</span>
              </div>
            </div>
          `
            )
            .join("")}
        </div>
        <div class="ios-phone-tabbar" aria-hidden="true">
          <div>⭐<br/>Вибрані</div>
          <div class="active-tab">🕒<br/>Недавні</div>
          <div>👤<br/>Контакти</div>
          <div>🔢<br/>Клавіші</div>
        </div>
      </div>
    `;

    screen.querySelector("#p-back-home").addEventListener("click", goPhoneHome);
    screen.querySelectorAll("[data-cfilter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        SFX.pinKey();
        state.callFilter = btn.dataset.cfilter;
        saveState();
        renderPhone();
      });
    });
    screen.querySelectorAll("[data-open-call]").forEach((row) => {
      row.addEventListener("click", () => {
        SFX.pinKey();
        const callId = row.dataset.openCall;
        state.phoneSubId = callId;
        if (callId === "c2") {
          discoverSuspect("marko", "журнал дзвінків iPhone");
        } else if (callId === "c4") {
          discoverSuspect("daryna", "журнал дзвінків iPhone");
        }
        saveState();
        renderPhone();
      });
    });
  }

  function renderPhoneGallery(screen) {
    const logged = hasEvidence("ev_gallery_clues");

    // 1. Сітка фотоплівки Apple Photos (3×3)
    if (!state.phoneSubId) {
      screen.innerHTML = `
        <div class="ios-app-shell">
          <div class="ios-navbar">
            <button class="ios-back-link" id="p-back-home" type="button">‹ Альбоми</button>
            <div class="ios-nav-title">Недавні</div>
            <span class="ios-nav-spacer"></span>
          </div>
          <div style="flex:1; display:flex; flex-direction:column; justify-content:space-between;">
            <div>
              <div style="padding:10px 12px 6px; font-size:0.74rem; color:#8e8e93; font-weight:600;">11–13 листопада · Київ</div>
              <div class="ios-photos-grid">
                ${DATA.phone.gallery
                  .map(
                    (g) => `
                  <button class="ios-photo-tile" data-open-photo="${g.id}" type="button" title="${escapeHtml(g.title)}">
                    <div class="ios-tile-mini ${g.thumbClass}">
                      ${g.thumbImg ? `<img loading="lazy" decoding="async" src="${g.thumbImg}" alt="${escapeHtml(g.title)}" />` : ""}
                      <span class="ios-tile-date">${escapeHtml(g.date.split("·")[0].trim())}</span>
                    </div>
                  </button>
                `
                  )
                  .join("")}
              </div>
              <div class="ios-photos-footer">
                3 фото · Натисни на знімок, щоб роздивитися
              </div>
              <div style="padding: 8px 14px 12px;">
                <button id="log-gallery-btn" class="btn btn-amber btn-sm ${logged ? "logged" : ""}" style="width:100%;" type="button">
                  ${logged ? "✓ Фото збережено в Блокноті" : "📌 Додати знімки з галереї в докази"}
                </button>
              </div>
            </div>
            <div class="ios-photos-tabbar" aria-hidden="true">
              <div class="active-tab">🖼️<br/>Бібліотека</div>
              <div>🗂️<br/>Альбоми</div>
              <div>🔍<br/>Пошук</div>
            </div>
          </div>
        </div>
      `;
      screen.querySelector("#p-back-home").addEventListener("click", goPhoneHome);
      screen.querySelectorAll("[data-open-photo]").forEach((btn) => {
        btn.addEventListener("click", () => {
          SFX.pinKey();
          state.phoneSubId = btn.dataset.openPhoto;
          state.photoExifOpen = false;
          saveState();
          renderPhone();
        });
      });
      screen.querySelector("#log-gallery-btn").addEventListener("click", () => {
        collectEvidence("ev_gallery_clues");
        renderPhone();
      });
      return;
    }

    // 2. Перегляд одного фото на чорному екрані Apple Photos
    const idx = DATA.phone.gallery.findIndex((g) => g.id === state.phoneSubId);
    const photo = DATA.phone.gallery[idx] || DATA.phone.gallery[0];
    const prevPhoto = DATA.phone.gallery[(idx - 1 + DATA.phone.gallery.length) % DATA.phone.gallery.length];
    const nextPhoto = DATA.phone.gallery[(idx + 1) % DATA.phone.gallery.length];

    screen.innerHTML = `
      <div class="ios-app-shell">
        <div class="ios-navbar">
          <button class="ios-back-link" id="p-back-grid" type="button">‹ Недавні</button>
          <div class="ios-nav-title" style="font-size:0.78rem; line-height:1.2;">
            ${escapeHtml(photo.date.split("·")[0].trim())}<br/>
            <span style="font-weight:400; color:#8e8e93; font-size:0.68rem;">${escapeHtml(photo.date.split("·")[1] ? photo.date.split("·")[1].trim() : "")}</span>
          </div>
          <button class="ios-back-link" id="p-zoom-photo" type="button" style="justify-content:flex-end; width:56px;">Зум</button>
        </div>

        <div class="ios-photo-viewer">
          <div class="ios-photo-stage" id="ios-photo-tap" title="Натисни, щоб збільшити на весь екран">
            ${photo.html}
          </div>

          ${
            state.photoExifOpen
              ? `<div class="ios-exif-sheet">
                  <strong>${escapeHtml(photo.title)}</strong>
                  <div style="color:#d1d1d6;">${escapeHtml(photo.caption)}</div>
                  <div class="ios-exif-meta">${escapeHtml(photo.exif)}</div>
                  <div class="ios-exif-loc">📍 ${escapeHtml(photo.location)}</div>
                </div>`
              : ""
          }

          <div class="ios-photo-toolbar">
            <button class="ios-tool-btn" id="photo-prev" type="button" title="Попереднє фото">‹</button>
            <button class="ios-tool-btn ${state.photoExifOpen ? "active" : ""}" id="photo-exif-btn" type="button" title="Інформація та EXIF">ⓘ Інфо</button>
            <button class="ios-tool-btn" id="photo-save-btn" type="button" title="Зберегти в докази">${logged ? "✓ У справі" : "📌 У докази"}</button>
            <button class="ios-tool-btn" id="photo-next" type="button" title="Наступне фото">›</button>
          </div>
        </div>
      </div>
    `;

    screen.querySelector("#p-back-grid").addEventListener("click", () => {
      state.phoneSubId = null;
      state.photoExifOpen = false;
      saveState();
      renderPhone();
    });
    const openZoom = () =>
      photo.thumbImg
        ? openLightboxImage(photo.thumbImg, `${photo.title} · ${photo.date}`)
        : openLightboxHtml(photo.html, `${photo.title} · ${photo.date}`);
    screen.querySelector("#p-zoom-photo").addEventListener("click", openZoom);
    screen.querySelector("#ios-photo-tap").addEventListener("click", openZoom);
    screen.querySelector("#photo-exif-btn").addEventListener("click", () => {
      SFX.pinKey();
      state.photoExifOpen = !state.photoExifOpen;
      saveState();
      renderPhone();
    });
    screen.querySelector("#photo-save-btn").addEventListener("click", () => {
      collectEvidence("ev_gallery_clues");
      renderPhone();
    });
    screen.querySelector("#photo-prev").addEventListener("click", () => {
      SFX.pinKey();
      state.phoneSubId = prevPhoto.id;
      saveState();
      renderPhone();
    });
    screen.querySelector("#photo-next").addEventListener("click", () => {
      SFX.pinKey();
      state.phoneSubId = nextPhoto.id;
      saveState();
      renderPhone();
    });
  }

  function renderPhoneCalendar(screen) {
    const events = CASE_DATA.phone.calendar || [];
    const grouped = [];
    events.forEach((ev) => {
      let group = grouped.find((g) => g.month === ev.month);
      if (!group) {
        group = { month: ev.month, items: [] };
        grouped.push(group);
      }
      group.items.push(ev);
    });

    screen.innerHTML = `
      <div class="ios-app-shell">
        <div class="ios-navbar">
          <button class="ios-back-link" id="p-back-home" type="button">‹ Додому</button>
          <div class="ios-nav-title">Календар</div>
          <span class="ios-nav-spacer"></span>
        </div>
        <div class="ios-app-body">
          <div class="ios-cal-header">
            <div class="ios-cal-today">ЧЕТВЕР, 14 ЛИСТОПАДА</div>
            <div class="ios-cal-sub">Події та пам’ятні дати</div>
          </div>
          ${grouped
            .map(
              (group) => `
            <div class="ios-cal-month-label">${escapeHtml(group.month)}</div>
            <div class="ios-cal-list">
              ${group.items
                .map(
                  (ev) => `
                <div class="ios-cal-card">
                  <div class="ios-cal-date">
                    <span class="ios-cal-wd">${escapeHtml(ev.weekday)}</span>
                    <span class="ios-cal-dn">${escapeHtml(ev.day)}</span>
                  </div>
                  <div class="ios-cal-bar" style="background:${ev.color};"></div>
                  <div class="ios-cal-info">
                    <div class="ios-cal-title">${escapeHtml(ev.title)}</div>
                    <div class="ios-cal-time">${escapeHtml(ev.time)}</div>
                    ${ev.note ? `<div class="ios-cal-note">${escapeHtml(ev.note)}</div>` : ""}
                  </div>
                </div>
              `
                )
                .join("")}
            </div>
          `
            )
            .join("")}
        </div>
      </div>
    `;

    screen.querySelector("#p-back-home").addEventListener("click", () => {
      state.phoneView = "home";
      saveState();
      renderPhone();
    });
  }

  function renderPhoneSmartHome(screen) {
    const logged = hasEvidence(DATA.phone.smartHome.evidenceId);
    screen.innerHTML = `
      <div class="ios-app-shell">
        <div class="ios-navbar">
          <button class="ios-back-link yellow" id="p-back-home" type="button">‹ Екран</button>
          <div class="ios-nav-title">Дім · Кв. 404</div>
          <span class="ios-nav-spacer"></span>
        </div>
        <div class="ios-app-body">
          <div class="ios-home-tiles">
            <div class="ios-accessory-tile active-tile">
              <div style="font-size:1.25rem;">📡</div>
              <strong>Wi-Fi Роутер</strong>
              <small>Журнал активний</small>
            </div>
            <div class="ios-accessory-tile active-tile">
              <div style="font-size:1.25rem;">🔊</div>
              <strong>Marshall Acton II</strong>
              <small>У мережі · Кв. 404</small>
            </div>
          </div>
          <div class="smart-log-box">
            <h5>📡 ЖУРНАЛ WI-FI РОУТЕРА</h5>
            ${DATA.phone.smartHome.wifiLogs
              .map(
                (r) => `
              <div class="smart-row ${r.highlight ? "hl" : ""}">
                <strong>${escapeHtml(r.time)} · ${escapeHtml(r.device)}</strong>
                ${escapeHtml(r.event)}
              </div>
            `
              )
              .join("")}
          </div>
          <div class="smart-log-box">
            <h5>🔊 КОЛОНКА MARSHALL ACTON II</h5>
            ${DATA.phone.smartHome.speakerLogs
              .map(
                (r) => `
              <div class="smart-row ${r.highlight ? "hl" : ""}">
                <strong>${escapeHtml(r.time)}</strong>
                ${escapeHtml(r.action)}
              </div>
            `
              )
              .join("")}
          </div>
          <button id="log-smart-btn" class="btn btn-amber btn-sm ${logged ? "logged" : ""}" style="width:100%;" type="button">
            ${logged ? "✓ Лог «Розумного дому» зафіксовано" : "📌 Зафіксувати лог Wi-Fi та колонки"}
          </button>
        </div>
      </div>
    `;
    screen.querySelector("#p-back-home").addEventListener("click", goPhoneHome);
    screen.querySelector("#log-smart-btn").addEventListener("click", () => {
      collectEvidence(DATA.phone.smartHome.evidenceId);
      renderPhone();
    });
  }

  function renderPhoneNotes(screen) {
    if (!state.phoneSubId) {
      screen.innerHTML = `
        <div class="ios-app-shell">
          <div class="notes-large-header">
            <div class="imsg-top-bar">
              <button class="ios-back-link yellow" id="p-back-home" type="button">‹ Папки</button>
              <span style="color:#ffd60a; font-size:0.9rem; opacity:0.8;" aria-hidden="true">•••</span>
            </div>
            <div class="notes-large-title">Нотатки</div>
            <div class="imsg-search-bar" aria-hidden="true">
              <span>🔍</span><span>Пошук</span>
            </div>
          </div>

          <div class="notes-section-label">iCloud</div>
          <div class="notes-group-card">
            ${DATA.phone.notes
              .map((n) => {
                const isUnlocked = !n.locked || state.unlockedNotes.includes(n.id);
                const cleanTitle = n.title.replace("🔒 ", "");
                const firstLine = isUnlocked
                  ? n.content.split("\n").find((l) => l.trim().length > 0) || ""
                  : "Захищено кодом допуску";
                return `
                  <button class="notes-group-row" data-note="${n.id}" type="button">
                    <div class="notes-row-title">
                      <span>${escapeHtml(cleanTitle)}</span>
                      ${
                        n.locked
                          ? `<span class="notes-lock-tag ${isUnlocked ? "open" : ""}">${isUnlocked ? "🔓" : "🔒"}</span>`
                          : ""
                      }
                    </div>
                    <div class="notes-row-sub">
                      <span class="notes-row-date">${escapeHtml(n.date.split("·")[0].trim())}</span>
                      <span class="notes-row-snippet">${escapeHtml(firstLine)}</span>
                    </div>
                  </button>
                `;
              })
              .join("")}
          </div>

          <div class="notes-count-footer" aria-hidden="true">
            <span></span>
            <span>${DATA.phone.notes.length} нотатки</span>
            <span style="color:#ffd60a; font-size:0.95rem;">✎</span>
          </div>
        </div>
      `;
      screen.querySelector("#p-back-home").addEventListener("click", goPhoneHome);
      screen.querySelectorAll("[data-note]").forEach((card) => {
        card.addEventListener("click", () => {
          SFX.pinKey();
          state.phoneSubId = card.dataset.note;
          pinBuffer = "";
          saveState();
          renderPhone();
        });
      });
      return;
    }

    const note = DATA.phone.notes.find((n) => n.id === state.phoneSubId);
    if (!note) {
      state.phoneSubId = null;
      renderPhone();
      return;
    }

    const isUnlocked = !note.locked || state.unlockedNotes.includes(note.id);
    if (isUnlocked) {
      screen.innerHTML = `
        <div class="ios-app-shell">
          <div class="ios-navbar">
            <button class="ios-back-link yellow" id="p-back-notes" type="button">‹ Нотатки</button>
            <div class="ios-nav-title">${escapeHtml(note.title.replace("🔒 ", ""))}</div>
            <span class="ios-nav-spacer"></span>
          </div>
          <div class="ios-app-body">
            <div style="text-align:center; font-size:0.72rem; color:#8e8e93; margin-bottom:10px;">${escapeHtml(note.date)}</div>
            <div class="note-full-text">${escapeHtml(note.content)}</div>
          </div>
        </div>
      `;
      screen.querySelector("#p-back-notes").addEventListener("click", () => {
        state.phoneSubId = null;
        saveState();
        renderPhone();
      });
      return;
    }

    const keypadKeys = [
      { k: "1", abc: "" }, { k: "2", abc: "ABC" }, { k: "3", abc: "DEF" },
      { k: "4", abc: "GHI" }, { k: "5", abc: "JKL" }, { k: "6", abc: "MNO" },
      { k: "7", abc: "PQRS" }, { k: "8", abc: "TUV" }, { k: "9", abc: "WXYZ" },
      { k: "C", abc: "", action: true, label: "Скинути" },
      { k: "0", abc: "" },
      { k: "⌫", abc: "", action: true, label: "Стерти" }
    ];

    screen.innerHTML = `
      <div class="ios-app-shell">
        <div class="ios-navbar">
          <button class="ios-back-link yellow" id="p-back-notes" type="button">‹ Нотатки</button>
          <div class="ios-nav-title">Захищена нотатка</div>
          <span class="ios-nav-spacer"></span>
        </div>
        <div class="ios-app-body">
          <div class="ios-passcode-screen">
            <div class="ios-lock-glyph">🔒</div>
            <div class="ios-passcode-title">Введіть код допуску</div>
            ${note.hint ? `<div class="ios-owner-hint">Підказка пароля: ${escapeHtml(note.hint)}</div>` : `<div class="ios-owner-hint" style="opacity:0.55;">Код із 4 цифр</div>`}
            <div id="pin-dots" class="pin-dots">
              ${[0, 1, 2, 3].map((i) => `<div class="pin-dot ${pinBuffer[i] ? "filled" : ""}"></div>`).join("")}
            </div>
            <div id="pin-error" class="pin-error"></div>
            <div class="pin-keypad">
              ${keypadKeys
                .map((item) =>
                  item.action
                    ? `<button class="pin-key action" data-key="${item.k}" type="button">${item.label}</button>`
                    : `<button class="pin-key" data-key="${item.k}" type="button"><span class="pin-key-num">${item.k}</span>${item.abc ? `<span class="pin-key-abc">${item.abc}</span>` : ""}</button>`
                )
                .join("")}
            </div>
          </div>
        </div>
      </div>
    `;

    screen.querySelector("#p-back-notes").addEventListener("click", () => {
      state.phoneSubId = null;
      pinBuffer = "";
      saveState();
      renderPhone();
    });

    screen.querySelectorAll("[data-key]").forEach((btn) => {
      btn.addEventListener("click", () => handlePinKey(btn.dataset.key, note));
    });
  }

  function handlePinKey(key, note) {
    const errEl = document.getElementById("pin-error");
    if (key === "C") {
      SFX.pinKey();
      pinBuffer = "";
      renderPhone();
      return;
    }
    if (key === "⌫") {
      SFX.pinKey();
      pinBuffer = pinBuffer.slice(0, -1);
      renderPhone();
      return;
    }
    if (pinBuffer.length >= 4) return;
    SFX.pinKey();
    pinBuffer += key;

    const dots = document.querySelectorAll("#pin-dots .pin-dot");
    dots.forEach((d, idx) => {
      d.classList.toggle("filled", idx < pinBuffer.length);
    });

    if (pinBuffer.length === 4) {
      if (pinBuffer === note.pin) {
        if (!state.unlockedNotes.includes(note.id)) {
          state.unlockedNotes.push(note.id);
        }
        SFX.pinUnlock();
        collectEvidence(note.evidenceId, true);
        pinBuffer = "";
        saveState();
        showToast("НОТАТКУ РОЗБЛОКОВАНО", "Захищений запис додано до Блокнота.");
        renderPhone();
      } else {
        SFX.pinError();
        const dotsWrap = document.getElementById("pin-dots");
        dotsWrap.classList.add("shake");
        if (errEl) errEl.textContent = "Неправильний код допуску";
        setTimeout(() => {
          pinBuffer = "";
          renderPhone();
        }, 550);
      }
    }
  }

  function goPhoneHome() {
    if (!state.phonePasscodeUnlocked) {
      if (lockStep === "notifications") {
        openLockPasscode("home");
      } else {
        handleLockPinKey("BACK");
      }
      return;
    }
    stopVoicePlayback();
    state.phoneView = "home";
    state.phoneSubId = null;
    pinBuffer = "";
    saveState();
    renderPhone();
  }

  function renderPhoneGuideProgress() {
    const box = document.getElementById("phone-progress-box");
    const chatsDone = ["ev_chat_marko", "ev_chat_olena_sms", "ev_chat_daryna"].filter((id) => hasEvidence(id)).length;
    const notesDone = ["ev_vault_1910", "ev_vault_4827"].filter((id) => hasEvidence(id)).length;
    const items = [
      { label: "Доступ до пристрою", status: state.phonePasscodeUnlocked ? "🔓 Відкрито" : "🔒 Заблоковано", ok: state.phonePasscodeUnlocked },
      { label: "Повідомлення (збережено діалогів)", status: `${chatsDone} / 3`, ok: chatsDone === 3 },
      { label: "Фото (архів знімків)", status: hasEvidence("ev_gallery_clues") ? "✓" : "0 / 1", ok: hasEvidence("ev_gallery_clues") },
      { label: "Дім (журнал пристроїв)", status: hasEvidence("ev_smart_speaker") ? "✓" : "0 / 1", ok: hasEvidence("ev_smart_speaker") },
      { label: "Захищені нотатки", status: `${notesDone} / 2`, ok: notesDone === 2 }
    ];
    box.innerHTML =
      items
        .map(
          (it) => `<div class="progress-item ${it.ok ? "ok" : ""}"><span>${escapeHtml(it.label)}</span><strong>${it.status}</strong></div>`
        )
        .join("") +
      (state.phonePasscodeUnlocked
        ? `<button id="relock-phone-btn" class="btn btn-secondary btn-sm phone-relock-btn" type="button">🔒 Заблокувати екран iPhone</button>`
        : "");

    const relockBtn = box.querySelector("#relock-phone-btn");
    if (relockBtn) {
      relockBtn.addEventListener("click", lockPhone);
    }
  }

  // ==========================================================================
  // ВКЛАДКА 3: КАМЕРИ Й КЛІК-ЕКСПЕРТИЗА ПРЯМО ПО ФОТО
  // ==========================================================================
  function renderSurveillance() {
    document.getElementById("weather-banner").innerHTML = `🌧️ <strong>Зведення об’єкта:</strong> ${escapeHtml(DATA.surveillance.weather)}`;

    const compareBtn = document.getElementById("toggle-compare-btn");
    compareBtn.textContent = state.compareMode ? "◀ Повернутись до огляду й експертизи" : "⚖️ Порівняти 2 кадри поруч";

    document.getElementById("cctv-single-view").classList.toggle("hidden", state.compareMode);
    document.getElementById("cctv-compare-view").classList.toggle("hidden", !state.compareMode);

    if (!state.compareMode) {
      renderCctvSingle();
    } else {
      renderCctvCompare();
    }

    const tbody = document.querySelector("#parking-table tbody");
    tbody.innerHTML = DATA.surveillance.parkingLog
      .map(
        (r) => `
        <tr class="${r.alert ? "alert-row" : ""}">
          <td><code>${escapeHtml(r.time)}</code></td>
          <td><strong>${escapeHtml(r.dir)}</strong></td>
          <td>${escapeHtml(r.vehicle)}</td>
          <td>${escapeHtml(r.pass)}</td>
        </tr>
      `
      )
      .join("");

    const parkBtn = document.getElementById("log-parking-btn");
    const parkLogged = hasEvidence("ev_parking_log");
    parkBtn.classList.toggle("logged", parkLogged);
    parkBtn.textContent = parkLogged ? "✓ У Блокноті" : "📌 Зафіксувати в докази";

    const extraEl = document.getElementById("extra-case-files");
    const hasReport = hasEvidence("ev_police_report");
    const hasAlibi = hasEvidence("ev_olena_alibi");
    const hasDvr = hasEvidence("ev_dvr_log");
    const hasTraffic = hasEvidence("ev_traffic_cam");

    extraEl.innerHTML = `
      <div class="extra-file-card ${hasReport ? "unlocked" : ""}">
        <strong>${hasReport ? "📄 Поліцейський рапорт № 404/11" : "🔒 Поліцейський рапорт № 404/11"}</strong>
        <p>${hasReport ? escapeHtml(DATA.evidence.ev_police_report.detail) : "Файл ще не оглянуто. Перевір документи на столі у своєму офісі детектива."}</p>
      </div>
      <div class="extra-file-card ${hasAlibi ? "unlocked" : ""}">
        <strong>${hasAlibi ? "⛽ Квитанція АЗС OKKO — Олена (00:28)" : "🔒 Додатковий матеріал № 1"}</strong>
        <p>${hasAlibi ? escapeHtml(DATA.evidence.ev_olena_alibi.detail) : "Файл ще не отримано. Може з’явитися під час подальшого розслідування."}</p>
      </div>
      <div class="extra-file-card ${hasDvr ? "unlocked" : ""}">
        <strong>${hasDvr ? "💻 Технічний журнал системи камер ЖК (вхід о 22:09)" : "🔒 Додатковий матеріал № 2"}</strong>
        <p>${hasDvr ? escapeHtml(DATA.evidence.ev_dvr_log.detail) : "Файл ще не отримано. Може з’явитися під час подальшого розслідування."}</p>
      </div>
      <div class="extra-file-card ${hasTraffic ? "unlocked" : ""}">
        <strong>${hasTraffic ? "🛣️ Зведення камер «Безпечне місто» (Південний міст)" : "🔒 Додатковий матеріал № 3"}</strong>
        <p>${hasTraffic ? escapeHtml(DATA.evidence.ev_traffic_cam.detail) : "Файл ще не отримано. Може з’явитися під час подальшого розслідування."}</p>
      </div>
    `;
  }

  function renderCctvSingle() {
    const thumbs = document.getElementById("cctv-thumbs");
    thumbs.innerHTML = DATA.surveillance.cctvFrames
      .map((f) => {
        const solved = f.analysis && hasEvidence(f.analysis.evidenceId);
        return `
          <button class="cctv-thumb-btn ${state.activeCctv === f.id ? "active" : ""}" data-cam="${f.id}" type="button">
            <img loading="lazy" decoding="async" src="${f.image}" alt="Камера ${escapeHtml(f.time)}" />
            <div class="cctv-thumb-meta">
              <span>${escapeHtml(f.time)}</span>
              <span>${solved ? "✅" : ""}</span>
            </div>
          </button>
        `;
      })
      .join("");

    thumbs.querySelectorAll("[data-cam]").forEach((b) => {
      b.addEventListener("click", () => {
        SFX.pinKey();
        state.activeCctv = b.dataset.cam;
        saveState();
        renderCctvSingle();
      });
    });

    const frame = DATA.surveillance.cctvFrames.find((f) => f.id === state.activeCctv) || DATA.surveillance.cctvFrames[0];
    const viewer = document.getElementById("cctv-viewer");
    const hasAnalysis = Boolean(frame.analysis);
    const isSolved = hasAnalysis && hasEvidence(frame.analysis.evidenceId);
    const armed = !isSolved;

    const markersHtml = isSolved
      ? frame.analysis.markers
          .map(
            (m) => `
          <div class="forensic-marker" style="left:${m.x}%; top:${m.y}%;">
            <div class="forensic-ring"></div>
            <div class="forensic-tag">${escapeHtml(m.label)}</div>
          </div>
        `
          )
          .join("")
      : "";

    let bottomHtml = "";
    if (isSolved) {
      const confirmedPrefix = frame.analysis.confirmedPrefix || "✓ ЕКСПЕРТИЗА ПІДТВЕРДЖЕНА:";
      bottomHtml = `
        <div class="forensic-confirmed">
          <strong>${escapeHtml(confirmedPrefix)}</strong> ${escapeHtml(frame.analysis.foundText)}
        </div>
      `;
    } else {
      bottomHtml = `
        <div class="forensic-box">
          <h4>🔎 Вільний огляд кадру</h4>
          <p>Якщо помічаєш на зображенні важливу особу, підозрілу деталь або нестиковку — клікни прямо по ній на кадрі (також зручно порівнювати 2 кадри поруч).</p>
          <div id="forensic-feedback" class="forensic-feedback"></div>
        </div>
      `;
    }

    viewer.innerHTML = `
      <div class="cctv-screen ${armed ? "forensic-armed" : ""}" id="cctv-interactive-screen">
        <img src="${frame.image}" alt="${escapeHtml(frame.caption)}" id="cctv-main-img" />
        <div class="cctv-hud-top">
          <span><span class="rec-dot">● REC</span> ${escapeHtml(frame.camera)}</span>
          <span>${escapeHtml(frame.time)}</span>
        </div>
        ${markersHtml}
        <button class="cctv-zoom-btn" id="cctv-open-zoom" type="button">🔍 На весь екран</button>
      </div>
      <p class="cctv-caption">${escapeHtml(frame.caption)}</p>
      ${bottomHtml}
    `;

    viewer.querySelector("#cctv-open-zoom").addEventListener("click", (e) => {
      e.stopPropagation();
      openLightboxImage(frame.image, `${frame.camera} · ${frame.time}`);
    });

    if (armed) {
      const screenEl = viewer.querySelector("#cctv-interactive-screen");
      screenEl.addEventListener("click", (e) => {
        const rect = screenEl.getBoundingClientRect();
        const xPct = ((e.clientX - rect.left) / rect.width) * 100;
        const yPct = ((e.clientY - rect.top) / rect.height) * 100;
        const hit =
          hasAnalysis &&
          frame.analysis.hitBoxes.some(
            (b) => xPct >= b.x1 && xPct <= b.x2 && yPct >= b.y1 && yPct <= b.y2
          );

        if (hit) {
          SFX.forensicHit();
          collectEvidence(frame.analysis.evidenceId, true);
          showToast(
            frame.analysis.toastTitle || "АНОМАЛІЮ ВИЯВЛЕНО!",
            DATA.evidence[frame.analysis.evidenceId].title
          );
          renderSurveillance();
        } else {
          SFX.forensicMiss();
          const miss = document.createElement("div");
          miss.className = "forensic-miss-dot";
          miss.style.left = `${xPct}%`;
          miss.style.top = `${yPct}%`;
          screenEl.appendChild(miss);
          setTimeout(() => miss.remove(), 920);
          const fb = document.getElementById("forensic-feedback");
          if (fb) {
            fb.textContent = hasAnalysis
              ? `✕ ${frame.analysis.missHint}`
              : "✕ На цьому кадрі аномалій не зафіксовано. Спробуй уважно оглянути інші записи або порівняти кадри поруч.";
          }
        }
      });
    }
  }

  function renderCctvCompare() {
    const leftSel = document.getElementById("compare-left-select");
    const rightSel = document.getElementById("compare-right-select");
    const opts = DATA.surveillance.cctvFrames
      .map((f) => `<option value="${f.id}">${escapeHtml(f.time)}</option>`)
      .join("");
    leftSel.innerHTML = opts;
    rightSel.innerHTML = opts;
    leftSel.value = state.compareLeft;
    rightSel.value = state.compareRight;

    const f1 = DATA.surveillance.cctvFrames.find((f) => f.id === state.compareLeft);
    const f2 = DATA.surveillance.cctvFrames.find((f) => f.id === state.compareRight);

    document.getElementById("compare-grid").innerHTML = [f1, f2]
      .map(
        (f, i) => `
        <div>
          <div class="cctv-screen">
            <img loading="lazy" decoding="async" src="${f.image}" alt="${escapeHtml(f.time)}" />
            <div class="cctv-hud-top">
              <span><span class="rec-dot">●</span> ${escapeHtml(f.camera)}</span>
              <span>${escapeHtml(f.time)}</span>
            </div>
            <button class="cctv-zoom-btn" data-cmp-zoom="${i}" type="button">🔍 Зум</button>
          </div>
          <p class="cctv-caption" style="font-size:0.84rem;">${escapeHtml(f.caption)}</p>
        </div>
      `
      )
      .join("");

    document.querySelectorAll("[data-cmp-zoom]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const f = btn.dataset.cmpZoom === "0" ? f1 : f2;
        openLightboxImage(f.image, `${f.camera} · ${f.time}`);
      });
    });
  }

  // ==========================================================================
  // ВКЛАДКА 4: ДОПИТИ + ШКАЛА ТИСКУ + ПЕРЕХРЕСНІ ПИТАННЯ + TYPEWRITER
  // ==========================================================================
  function cancelTypewriter() {
    if (typewriterTimer) {
      clearInterval(typewriterTimer);
      typewriterTimer = null;
    }
    if (typewriterFinishFn) {
      typewriterFinishFn();
      typewriterFinishFn = null;
    }
  }

  function renderInterrogations(animateLast = false) {
    if (typewriterTimer) {
      clearInterval(typewriterTimer);
      typewriterTimer = null;
    }
    if (!animateLast && typewriterFinishFn) {
      typewriterFinishFn();
    }
    typewriterFinishFn = null;

    const discoveredSuspects = getDiscoveredSuspects();
    const undiscoveredSuspects = getUndiscoveredSuspects();
    if (!isSuspectDiscovered(state.activeSuspect) && discoveredSuspects.length > 0) {
      state.activeSuspect = discoveredSuspects[0].id;
      saveState();
    }
    markSuspectSeen(state.activeSuspect);

    const selector = document.getElementById("suspect-selector");
    const discoveredHtml = discoveredSuspects
      .map((s) => {
        const broken = s.confrontations.filter((c) => state.brokenConfrontations[c.id]).length;
        const newQs = getNewQuestionCountForSuspect(s);
        const isNewPerson = (state.newlyDiscoveredSuspects || []).includes(s.id);
        const dotHtml =
          newQs > 0
            ? `<span class="suspect-new-dot">NEW ${newQs}</span>`
            : isNewPerson
            ? `<span class="suspect-new-dot">НОВИЙ</span>`
            : "";
        return `
          <button class="suspect-tab ${state.activeSuspect === s.id ? "active" : ""}" data-suspect="${s.id}" type="button">
            ${dotHtml}
            <img loading="lazy" decoding="async" src="${s.portrait}" alt="${escapeHtml(s.name)}" />
            <div>
              <div class="suspect-tab-name">${escapeHtml(s.name)}</div>
              <div class="suspect-tab-meta">${escapeHtml(s.height)} · ${s.age} р.</div>
              <span class="suspect-breaks-pill">Викрито: ${broken} / ${s.confrontations.length}</span>
            </div>
          </button>
        `;
      })
      .join("");

    const lockedHtml = undiscoveredSuspects
      .map(
        () => `
          <button class="suspect-tab locked-suspect" data-locked-suspect="1" type="button" title="Знайди зачіпку у квартирі, iPhone або камерах, щоб вийти на цього фігуранта">
            <div class="suspect-locked-avatar" aria-hidden="true">?</div>
            <div>
              <div class="suspect-tab-name">Невідомий фігурант</div>
              <div class="suspect-tab-meta">Особу не встановлено</div>
              <span class="suspect-breaks-pill locked-pill">🔒 Шукай сліди</span>
            </div>
          </button>
        `
      )
      .join("");

    selector.innerHTML = discoveredHtml + lockedHtml;

    selector.querySelectorAll("[data-suspect]").forEach((b) => {
      b.addEventListener("click", () => {
        const nextId = b.dataset.suspect;
        const changed = state.activeSuspect !== nextId;
        SFX.pinKey();
        state.activeSuspect = nextId;
        markSuspectSeen(nextId);
        syncDetectiveLocation(nextId, false);
        saveState();
        renderInterrogations(false);
        if (changed) {
          flushPendingStoryEvents();
        }
      });
    });

    selector.querySelectorAll("[data-locked-suspect]").forEach((b) => {
      b.addEventListener("click", () => {
        SFX.pinKey();
        showToast(
          "🔒 ФІГУРАНТА ЩЕ НЕ ВИЯВЛЕНО",
          "Досліди квартиру № 404, резервний iPhone або камери — нові люди відкриються, щойно натрапиш на їхній слід."
        );
      });
    });

    const suspect = DATA.suspects[state.activeSuspect];
    const locChip = document.getElementById("interrogation-location-chip");
    const suspectLoc = getMapLocationById(suspect.id);
    if (locChip && suspectLoc) {
      const addr = getEffectiveMapAddress(suspectLoc);
      locChip.textContent = `📍 ${suspectLoc.district} · ${addr}`;
    }
    const suspectTwists = getSuspectEventStatuses(suspect.id);
    const suspectTwistsHtml = suspectTwists.length
      ? `<div class="suspect-twist-list">${suspectTwists
          .map(
            (st) =>
              `<button class="suspect-twist-pill ${st.tone}" data-open-twist="${st.id}" type="button" title="Натисни, щоб перечитати повідомлення">${escapeHtml(st.text)}</button>`
          )
          .join("")}</div>`
      : "";
    const brokenCount = suspect.confrontations.filter((c) => state.brokenConfrontations[c.id]).length;
    const pressurePct = Math.round((brokenCount / suspect.confrontations.length) * 100);
    const pressureClass = pressurePct === 0 ? "calm" : pressurePct < 100 ? "tense" : "cracked";
    const pressureLabel =
      pressurePct === 0 ? "Спокій (тримає оборону)" : pressurePct < 100 ? "Напруга (захист тріщить)" : "Зламано (правду викрито)";

    const dossier = document.getElementById("suspect-dossier");
    dossier.innerHTML = `
      <div class="dossier-portrait-wrap" id="dossier-zoom-btn" title="Відкрити портрет">
        <img loading="lazy" decoding="async" src="${suspect.portrait}" alt="${escapeHtml(suspect.name)}" class="dossier-portrait" />
      </div>
      <div class="dossier-body">
        <h3>${escapeHtml(suspect.name)}</h3>
        <div class="dossier-role">${escapeHtml(suspect.role)}</div>
        <div class="dossier-stats">
          <span class="stat-chip">Вік: ${suspect.age}</span>
          <span class="stat-chip">Зріст: ${escapeHtml(suspect.height)}</span>
        </div>
        ${suspectTwistsHtml}
        <p class="dossier-bio">${escapeHtml(suspect.bio)}</p>
        <div class="pressure-box">
          <div class="pressure-head">
            <span>ТИСК НА ДОПИТІ</span>
            <strong>${pressurePct}%</strong>
          </div>
          <div class="pressure-track">
            <div class="pressure-fill ${pressureClass}" style="width:${Math.max(10, pressurePct)}%;"></div>
          </div>
          <div style="font-size:0.74rem; color:var(--text-muted); margin-top:5px;">${pressureLabel}</div>
        </div>
      </div>
    `;

    dossier.querySelector("#dossier-zoom-btn").addEventListener("click", () => {
      openLightboxImage(suspect.portrait, `${suspect.name} · ${suspect.role}`);
    });
    dossier.querySelectorAll("[data-open-twist]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ev = getStoryEventById(btn.dataset.openTwist);
        const meta = state.triggeredEventMeta && state.triggeredEventMeta[btn.dataset.openTwist];
        if (ev) {
          SFX.pinKey();
          openStoryEventModal(ev, meta ? meta.evidenceId : null, true);
        }
      });
    });

    // Журнал діалогу
    const logEl = document.getElementById("dialogue-log");
    const history = state.dialogueHistory[suspect.id] || [];
    logEl.innerHTML = history
      .map((entry, idx) => {
        const isLastAnimated = animateLast && idx === history.length - 1;
        return `
          <div class="log-entry ${entry.kind}">
            <span class="log-speaker">${escapeHtml(entry.speaker)}</span>
            <div ${isLastAnimated ? 'id="typewriter-target"' : ""}>${isLastAnimated ? "" : escapeHtml(entry.text)}</div>
          </div>
        `;
      })
      .join("");
    logEl.scrollTop = logEl.scrollHeight;

    if (animateLast && history.length > 0) {
      const fullText = history[history.length - 1].text;
      const target = document.getElementById("typewriter-target");
      if (target) {
        let i = 0;
        let localTimer = null;
        const finish = () => {
          if (localTimer) {
            clearInterval(localTimer);
            if (typewriterTimer === localTimer) typewriterTimer = null;
            localTimer = null;
          }
          target.textContent = fullText;
          logEl.scrollTop = logEl.scrollHeight;
        };
        typewriterFinishFn = finish;
        localTimer = setInterval(() => {
          i += 3;
          if (i >= fullText.length) {
            finish();
            if (typewriterFinishFn === finish) typewriterFinishFn = null;
          } else {
            target.textContent = fullText.slice(0, i);
            logEl.scrollTop = logEl.scrollHeight;
          }
        }, 16);
        typewriterTimer = localTimer;
      }
    }

    // Доступні запитання (з бейджем NEW для перехресних + згортання)
    const qList = document.getElementById("questions-list");
    const visibleQs = suspect.questions.filter(isQuestionUnlocked);
    const hasNewUnasked = visibleQs.some((q) => isCrossQuestion(q) && !state.askedQuestions[q.id]);

    const qLabel = document.getElementById("questions-label");
    if (qLabel) {
      qLabel.innerHTML = `Запитання (${visibleQs.length})${hasNewUnasked ? '<span class="new-tag">NEW</span>' : ""}`;
    }

    const toggleQBtn = document.getElementById("toggle-questions-btn");
    const intRoom = document.querySelector(".interrogation-room");
    qList.classList.toggle("collapsed", Boolean(state.questionsCollapsed));
    if (intRoom) intRoom.classList.toggle("q-collapsed", Boolean(state.questionsCollapsed));
    if (toggleQBtn) {
      toggleQBtn.textContent = state.questionsCollapsed ? "▸ Розгорнути" : "▾ Згорнути";
    }

    qList.innerHTML = visibleQs
      .map((q) => {
        const asked = Boolean(state.askedQuestions[q.id]);
        const isNew = isCrossQuestion(q) && !asked;
        return `
          <button class="question-btn ${asked ? "asked" : ""} ${isNew ? "is-new" : ""}" data-qid="${q.id}" type="button">
            <span>${escapeHtml(q.text)}${isNew ? '<span class="new-tag">NEW</span>' : ""}</span>
            <span class="muted">${asked ? "✓" : "→"}</span>
          </button>
        `;
      })
      .join("");

    qList.querySelectorAll("[data-qid]").forEach((b) => {
      b.addEventListener("click", () => askQuestion(suspect, b.dataset.qid));
    });
  }

  function askQuestion(suspect, qid) {
    const q = suspect.questions.find((item) => item.id === qid);
    if (!q) return;
    SFX.pinKey();
    state.askedQuestions[qid] = true;
    let answerText = q.answer;
    if (q.answerAfterBreak) {
      for (const [bId, altText] of Object.entries(q.answerAfterBreak)) {
        if (state.brokenConfrontations[bId]) {
          answerText = altText;
          break;
        }
      }
    }
    state.dialogueHistory[suspect.id].push({
      kind: "detective",
      speaker: "ТИ (ДЕТЕКТИВ)",
      text: q.text
    });
    state.dialogueHistory[suspect.id].push({
      kind: "suspect",
      speaker: suspect.name,
      text: answerText
    });
    if (q.unlocksEvidence && !hasEvidence(q.unlocksEvidence)) {
      collectEvidence(q.unlocksEvidence, true);
      showToast("ОТРИМАНО НОВИЙ ФАЙЛ", DATA.evidence[q.unlocksEvidence].title);
    }
    if (qid === "d_q1") {
      discoverSuspect("roman", "свідчення Дарини про чоловіка з «Атлант-Буд»");
    } else if (qid === "m_q3") {
      discoverSuspect("daryna", "згадка Марка про сусідку з кв. 405");
    }
    saveState();
    updateCounters();
    renderInterrogations(true);
  }

  function getPresentThumbHtml(ev) {
    const map = {
      ev_chat_marko: `<img loading="lazy" decoding="async" src="assets/portrait-marko.jpg" alt="" class="present-thumb-img" />`,
      ev_chat_olena_sms: `<img loading="lazy" decoding="async" src="assets/portrait-olena.jpg" alt="" class="present-thumb-img" />`,
      ev_chat_daryna: `<img loading="lazy" decoding="async" src="assets/portrait-daryna.jpg" alt="" class="present-thumb-img" />`,
      ev_olena_alibi: `<img loading="lazy" decoding="async" src="assets/portrait-olena.jpg" alt="" class="present-thumb-img" />`,
      ev_dvr_log: `<img loading="lazy" decoding="async" src="assets/portrait-roman.jpg" alt="" class="present-thumb-img" />`,
      ev_traffic_cam: `<img loading="lazy" decoding="async" src="assets/portrait-roman.jpg" alt="" class="present-thumb-img" />`,
      ev_cctv_marko_in: `<img loading="lazy" decoding="async" src="assets/cctv-2140.jpg" alt="" class="present-thumb-img" />`,
      ev_cctv_roman_in: `<img loading="lazy" decoding="async" src="assets/cctv-2248.jpg" alt="" class="present-thumb-img" />`,
      ev_cctv_impostor: `<img loading="lazy" decoding="async" src="assets/cctv-0042.jpg" alt="" class="present-thumb-img" />`,
      ev_cctv_fake: `<img loading="lazy" decoding="async" src="assets/cctv-2214.jpg" alt="" class="present-thumb-img" />`,
      ev_gallery_clues: `<img loading="lazy" decoding="async" src="assets/photo-restaurant.jpg" alt="" class="present-thumb-img" />`
    };
    return map[ev.id] || `<span class="present-thumb-ico">${ev.icon}</span>`;
  }

  function renderPresentModalContent(suspect) {
    const modal = document.getElementById("present-modal");
    const filtersEl = document.getElementById("present-filters");
    const list = document.getElementById("present-evidence-list");
    const totalEv = Object.keys(DATA.evidence).length;
    const shownList = (state.presentedTo && state.presentedTo[suspect.id]) || [];

    const collectedObjs = state.collectedEvidence.map((id) => DATA.evidence[id]).filter(Boolean);
    const unshownCount = collectedObjs.filter((ev) => !shownList.includes(ev.id)).length;

    document.getElementById("present-modal-title").innerHTML =
      `Пред’явити доказ: ${escapeHtml(suspect.name)}<div class="modal-sub">Знайдено ${collectedObjs.length} із ${totalEv} · Ще не показано цьому підозрюваному: <strong>${unshownCount}</strong></div>`;

    if (filtersEl) {
      const chips = EVIDENCE_CATEGORIES.map((c) => {
        const count =
          c.id === "all"
            ? collectedObjs.length
            : collectedObjs.filter((ev) => ev.category === c.id).length;
        return { ...c, count };
      }).filter((c) => c.id === "all" || c.count > 0);

      if (!chips.some((c) => c.id === presentModalFilter)) {
        presentModalFilter = "all";
      }

      filtersEl.innerHTML = chips
        .map(
          (c) => `
          <button class="filter-chip ${presentModalFilter === c.id ? "active" : ""}" data-pf="${c.id}" data-cat="${c.id}" type="button">
            <span>${c.icon} ${escapeHtml(c.label)}</span>
            <span class="chip-count">${c.count}</span>
          </button>
        `
        )
        .join("");

      filtersEl.querySelectorAll("[data-pf]").forEach((btn) => {
        btn.addEventListener("click", () => {
          SFX.pinKey();
          presentModalFilter = btn.dataset.pf;
          renderPresentModalContent(suspect);
        });
      });
    }

    const visibleItems = collectedObjs.filter(
      (ev) => presentModalFilter === "all" || ev.category === presentModalFilter
    );

    list.innerHTML = visibleItems
      .map((ev) => {
        const alreadyShown = shownList.includes(ev.id);
        const hitConfront =
          alreadyShown &&
          suspect.confrontations.find(
            (c) => state.brokenConfrontations[c.id] && c.evidenceIds.includes(ev.id)
          );
        const cls = hitConfront ? "is-hit" : alreadyShown ? "is-shown" : "is-fresh";
        const tag = hitConfront
          ? `<span class="present-tag hit">✓ Спрацювало</span>`
          : alreadyShown
          ? `<span class="present-tag shown">Вже показувала</span>`
          : `<span class="present-tag fresh">Показати →</span>`;
        return `
          <button class="present-item ${cls}" data-ev="${ev.id}" data-cat="${ev.category}" type="button">
            <div class="present-item-top">
              <div class="present-item-meta">
                <span class="ev-code-mini">№ ${getEvidenceNumber(ev.id)}</span>
                <span class="present-cat-label">${escapeHtml(ev.categoryLabel)}</span>
              </div>
              ${tag}
            </div>
            <div class="present-item-head">
              ${getPresentThumbHtml(ev)}
              <strong>${escapeHtml(ev.short)}</strong>
            </div>
            <small>${escapeHtml(ev.summary)}</small>
          </button>
        `;
      })
      .join("");

    list.querySelectorAll("[data-ev]").forEach((b) => {
      b.addEventListener("click", () => {
        modal.classList.add("hidden");
        presentEvidenceToSuspect(suspect, b.dataset.ev);
      });
    });
  }

  function openPresentModal() {
    const modal = document.getElementById("present-modal");
    const suspect = DATA.suspects[state.activeSuspect];
    presentModalFilter = "all";
    renderPresentModalContent(suspect);
    modal.classList.remove("hidden");
  }

  function buildDetectivePresentLine(suspect, ev, formal) {
    const cleanTitle = ev.title.replace(/[.!?]+$/, "");
    const knowsOlenaNightSms =
      hasEvidence("ev_police_report") || Boolean(state.askedQuestions && state.askedQuestions.o_q1);
    const customFormal = {
      ev_box_note: "Мені передали анонімну записку з посилки: просять перевірити ніч 14 листопада. Що скажете?",
      ev_police_report: "Ось поліцейський рапорт: за офіційною версією Соломія сама поїхала у Варшаву о 00:42. Ви справді в це вірите?",
      ev_dossier_skhidnyi: "У квартирі Соломії лежала папка по ЖК «Східний» і загибелі інженера Гнатюка. Як ви це прокоментуєте?",
      ev_usb_adapter: "На ноутбуці Соломії стерли резервну папку, а під столом знайшовся адаптер із гравіюванням «M.D.». Вам це про щось говорить?",
      ev_wine_glasses: "У недопитому келиху вина у вітальні Соломії виявили снодійне — зопіклон. Що ви про це думаєте?",
      ev_pharmacy_receipt: "За диванною подушкою знайшли зламану сережку Соломії й обривок аптечного чека на препарат ZOP-7.5 із вул. Сагайдачного, 24. Коментуватимете?",
      ev_torn_note: "Під вхідним килимком квартири № 404 застрягла ось ця записка з погрозою на бланку «Атлант-Буду». Що скажете?",
      ev_orthosis_shoes: "Соломія 13 листопада купила жорсткий ортез на праву ногу, але він залишився в передпокої. Як вона могла кудись поїхати без нього?",
      ev_passport_home: "Закордонний паспорт Соломії залишився вдома у спальні. Як вона могла виїхати до Варшави без паспорта?",
      ev_blister_trash: "У кухонному смітнику Соломії знайшли порожній блістер зопіклону на дві таблетки й ложку зі слідами порошку. Що ви про це скажете?",
      ev_fridge_plans: "На холодильнику Соломії — плани здати статтю вранці 15 листопада, а всередині свіжі покупки від вечора 14-го. Це схоже на втечу?",
      ev_bathroom_meds: "У домашній аптечці Соломії лише базові речі: ібупрофен, пластирі, бинт і гель. Вона взагалі приймала якісь рецептурні препарати?",
      ev_balcony_recorder: "На лоджії знайшли паперові копії по «Східному» з нотаткою, що вона не поїде з Києва, і диктофон без карти пам’яті. Що скажете?",
      ev_chat_marko: "Я бачила листування Соломії з Марком: 14 листопада о 21:40 вони домовилися зустрітися в неї, а її пропуск у паркінг лишився в нього. Вам щось про це відомо?",
      ev_chat_olena_sms:
        suspect.id === "olena"
          ? knowsOlenaNightSms
            ? "У всіх чатах Соломія називала вас «Лєна», а в нічному SMS о 01:22 раптом написала офіційне «Олено». Вас це не насторожило?"
            : "Я переглянула ваше листування із Соломією за 12–14 листопада: ви просили відкласти статтю, а вона скрізь називала вас «Лєна». Що саме вона написала вам уночі?"
          : knowsOlenaNightSms
          ? "Я переглянула листування Соломії з Оленою: вони сперечалися про статтю, але зверталася вона до неї завжди «Лєна», а не «Олено»."
          : "Я переглянула листування Соломії з Оленою за 12–14 листопада: вони гостро сперечалися через статтю про «Атлант-Буд». Що ви про це знаєте?",
      ev_chat_daryna: "У листуванні з сусідкою з 405-ї Соломія активувала якийсь «План В» на 22:25. Ви знаєте, про що йдеться?",
      ev_smart_speaker: "За журналом роутера телефон Марка був у квартирі до 22:12, а о 22:16 на повну гучність запустили колонку на повторі. Що ви про це думаєте?",
      ev_gallery_clues:
        suspect.id === "olena"
          ? "У галереї Соломії є вечірнє фото від 11 листопада: ви сидите біля ресторану з юристом «Атлант-Буду». Як ви це поясните?"
          : "У галереї Соломії знайшлися довідка з травмпункту, креслення датчика S-4827 і фото Олени з юристом «Атлант-Буду». Що скажете?",
      ev_vault_1910: "Я розшифрувала захищену нотатку Соломії: сусідка Дарина виявилася сестрою загиблого інженера Гнатюка, і вони готували «План В».",
      ev_vault_4827: "Я розшифрувала серверний лог датчика S-4827: 19 жовтня під логіном m.dorosh_sys підробили показники й стерли відео за $80 000.",
      ev_cctv_marko_in: "Подивіться на кадр під’їзду о 21:40: ви впізнаєте цього чоловіка в чорній куртці, який заходить у будинок Соломії?",
      ev_cctv_roman_in:
        suspect.id === "roman"
          ? "Подивіться на кадр під’їзду о 22:48: на ньому чітко видно, як ви заходите в будинок Соломії, хоча на початку розмови ви це заперечували. Прокоментуєте?"
          : "Подивіться на кадр під’їзду о 22:48: ви впізнаєте цього чоловіка в темному пальті, який заходить у будинок Соломії?",
      ev_cctv_impostor: "Подивіться на кадр під’їзду о 00:42: за пропорціями дверей зріст цієї жінки в червоному пальті — близько 174–175 см, іде рівним швидким кроком. Що скажете?",
      ev_cctv_fake: "Подивіться на кадр о 22:14: у ту ніч лила злива й у холі стояв жовтий знак, а тут сухо й підлога порожня. Як ви це поясните?",
      ev_parking_log: "Ось журнал шлагбаума: о 21:36 за перепусткою кв. 404 заїхав сірий седан, о 22:21 виїхав, а о 22:45 заїхав чорний Land Cruiser.",
      ev_olena_alibi:
        suspect.id === "olena"
          ? "Ось ваша квитанція з OKKO на Житомирській трасі о 00:28. Це остаточно знімає питання по кадру 00:42?"
          : "У мене є банківський чек Олени Савченко з АЗС на 42-му км Житомирської траси о 00:28. Вона фізично не могла бути під під’їздом о 00:42.",
      ev_dvr_log:
        suspect.id === "roman"
          ? "Повернімося до журналу камер ЖК, який ви передали: віддалений вхід о 22:09 під логіном contractor_net_04. Хто саме мав доступ?"
          : "Ось журнал сервера камер ЖК: о 22:09 хтось віддалено зайшов під сервісним логіном фірми Марка й підмінив запис під’їзду.",
      ev_traffic_cam:
        suspect.id === "roman"
          ? "Щодо витягу «Безпечного міста», який ви дістали: сірий седан о 22:44 пішов через Південний міст на Осокорки, а потім ще двічі повертався."
          : "Камери «Безпечного міста» зафіксували той сірий седан о 22:44 на Південному мосту в бік Осокорків, а потім ще 15 і 17 листопада ввечері."
    };

    const customInformal = {
      ev_box_note: "Мені передали анонімну записку з посилки: просять перевірити ніч 14 листопада. Що скажеш?",
      ev_police_report: "Ось поліцейський рапорт: офіційно Соломія сама поїхала у Варшаву о 00:42. Ти справді в це віриш?",
      ev_dossier_skhidnyi: "У квартирі Соломії лежала папка по ЖК «Східний» і смерті інженера Гнатюка. Що ти про це знаєш?",
      ev_usb_adapter: "На ноутбуці Соломії стерли резервну папку, а під столом знайшовся металевий адаптер із гравіюванням «M.D.». Знайома річ?",
      ev_wine_glasses: "У недопитому келиху вина у вітальні Соломії виявили зопіклон — сильне снодійне. Як ти це поясниш?",
      ev_pharmacy_receipt: "За подушкою дивана знайшли зламану сережку Соломії й обривок аптечного чека на препарат ZOP-7.5 із вул. Сагайдачного, 24. Що скажеш?",
      ev_torn_note: "Під вхідним килимком у 404-й застрягла ось ця записка з погрозою на бланку «Атлант-Буду». Бачиш?",
      ev_orthosis_shoes: "Соломія 13 листопада купила жорсткий ортез на праву ногу, але він лишився в передпокої. Як вона могла кудись поїхати без нього?",
      ev_passport_home: "Закордонний паспорт Соломії залишився вдома у спальні. Як вона могла виїхати до Варшави без паспорта?",
      ev_blister_trash: "У кухонному смітнику Соломії лежав порожній блістер зопіклону на дві таблетки й ложка в білому порошку. Що ти про це думаєш?",
      ev_fridge_plans: "На холодильнику Соломії — плани здати статтю вранці 15 листопада, а всередині свіжі продукти від 14-го. Це схоже на втечу?",
      ev_bathroom_meds: "У домашній аптечці Соломії лише ібупрофен, пластирі й бинт. Вона взагалі приймала якісь сильні чи рецептурні ліки?",
      ev_balcony_recorder: "На лоджії знайшли паперові копії по «Східному» з нотаткою, що вона не поїде з Києва, і диктофон без карти пам’яті. Що скажеш?",
      ev_chat_marko:
        suspect.id === "marko"
          ? "Я прочитала ваше листування: 14 листопада о 21:40 ти домовився прийти до неї, а її пропуск у паркінг лишився в тебе. Що відбулося того вечора?"
          : "У листуванні Соломії з Марком є зустріч 14 листопада о 21:40 і згадка, що її пропуск у паркінг лишився в нього.",
      ev_chat_olena_sms: knowsOlenaNightSms
        ? "Я бачила листування Соломії з Оленою: вони сперечалися через статтю, але зверталася Соломія до неї завжди «Лєна», а не «Олено»."
        : "Я бачила листування Соломії з Оленою за 12–14 листопада: вони гостро сперечалися через статтю про «Атлант-Буд». Що ти про це скажеш?",
      ev_chat_daryna:
        suspect.id === "daryna"
          ? "Я прочитала ваш чат із Соломією: 14 листопада о 17:10 ви запустили «План В» і домовилися на 22:25. Розповідай."
          : "У чаті Соломії з сусідкою з 405-ї вони 14 листопада домовилися про якийсь «План В» на 22:25. Ти чув про це?",
      ev_smart_speaker: "За журналом роутера телефон Марка був у квартирі до 22:12, а о 22:16 на повну гучність запустили колонку на повторі. Як це поясниш?",
      ev_gallery_clues: "У галереї Соломії знайшлися довідка з травмпункту, креслення датчика S-4827 і фото Олени з юристом «Атлант-Буду». Що скажеш?",
      ev_vault_1910:
        suspect.id === "daryna"
          ? "Я розшифрувала захищену нотатку Соломії про «План В» і твоє справжнє прізвище — Гнатюк. Досить ховатися, Дарино."
          : "У захищеній нотатці Соломії написано, що сусідка Дарина — сестра загиблого інженера Гнатюка, і вони готували «План В».",
      ev_vault_4827:
        suspect.id === "marko"
          ? "Подивись на цей серверний лог датчика S-4827: 19 жовтня під твоїм логіном m.dorosh_sys підробили показники й стерли відео за $80 000."
          : "Я розшифрувала серверний лог датчика S-4827: 19 жовтня під логіном m.dorosh_sys Марко підробив показники й стер відео за $80 000.",
      ev_cctv_marko_in:
        suspect.id === "marko"
          ? "Подивись на кадр під’їзду о 21:40: на ньому чітко видно, як ти заходиш у будинок Соломії ввечері 14 листопада. Що ти там робив?"
          : "Подивись на кадр під’їзду о 21:40: ти впізнаєш цього чоловіка в чорній куртці, який заходить у будинок Соломії?",
      ev_cctv_roman_in: "Подивись на кадр під’їзду о 22:48: ти впізнаєш цього чоловіка в темному пальті, який заходить у будинок Соломії?",
      ev_cctv_impostor: "Подивись на кадр під’їзду о 00:42: за пропорціями дверей зріст жінки в червоному пальті — близько 174–175 см, іде рівним швидким кроком. Що скажеш?",
      ev_cctv_fake: "Подивись на кадр о 22:14: у ту ніч лила злива й у холі стояв жовтий знак, а тут сухо й порожньо. Як ти це поясниш?",
      ev_parking_log: "Ось журнал шлагбаума: о 21:36 за перепусткою кв. 404 заїхав сірий седан, а о 22:21 виїхав. Що ти на це скажеш?",
      ev_olena_alibi: "Олена Савченко о 00:28 заправлялася на 42-му км Житомирської траси — вона не могла бути під під’їздом о 00:42.",
      ev_dvr_log: "Ось журнал сервера камер ЖК: о 22:09 хтось віддалено зайшов під сервісним логіном фірми Марка й підмінив відео під’їзду.",
      ev_traffic_cam: "Камери «Безпечного міста» зафіксували сірий седан о 22:44 на Південному мосту в бік Осокорків, а потім ще двічі — 15 і 17 листопада ввечері."
    };

    const map = formal ? customFormal : customInformal;
    if (map[ev.id]) return map[ev.id];
    return formal
      ? `Подивіться на це: «${cleanTitle}». Як ви можете це прокоментувати?`
      : `Подивись на це: «${cleanTitle}». Як ти це поясниш?`;
  }

  function presentEvidenceToSuspect(suspect, evidenceId) {
    const ev = DATA.evidence[evidenceId];
    if (!state.presentedTo) state.presentedTo = {};
    if (!state.presentedTo[suspect.id]) state.presentedTo[suspect.id] = [];
    if (!state.presentedTo[suspect.id].includes(evidenceId)) {
      state.presentedTo[suspect.id].push(evidenceId);
    }
    const match = suspect.confrontations.find((c) => c.evidenceIds.includes(evidenceId));
    const formal = suspect.id === "olena" || suspect.id === "roman";

    state.dialogueHistory[suspect.id].push({
      kind: "detective",
      speaker: `ТИ · ПРЕД’ЯВЛЯЄШ ДОКАЗ: ${ev.short.toUpperCase()}`,
      text: buildDetectivePresentLine(suspect, ev, formal)
    });

    if (match) {
      const alreadyBroken = Boolean(state.brokenConfrontations[match.id]);
      const missingRefQuestion =
        Boolean(match.refQuestionId) && !state.askedQuestions[match.refQuestionId];
      const matchTitle =
        missingRefQuestion && match.titleBeforeQuestion ? match.titleBeforeQuestion : match.title;
      let reactionText =
        (missingRefQuestion &&
          match.reactionsBeforeQuestion &&
          match.reactionsBeforeQuestion[evidenceId]) ||
        (match.reactionsByEvidence && match.reactionsByEvidence[evidenceId]) ||
        match.reaction;
      if (match.afterBreak) {
        for (const [bId, map] of Object.entries(match.afterBreak)) {
          if (state.brokenConfrontations[bId] && map[evidenceId]) {
            reactionText = map[evidenceId];
            break;
          }
        }
      }
      if (missingRefQuestion && match.afterBreakBeforeQuestion) {
        for (const [bId, map] of Object.entries(match.afterBreakBeforeQuestion)) {
          if (state.brokenConfrontations[bId] && map[evidenceId]) {
            reactionText = map[evidenceId];
            break;
          }
        }
      }
      state.brokenConfrontations[match.id] = true;
      SFX.contradictionBoom();
      state.dialogueHistory[suspect.id].push({
        kind: "breakthrough",
        speaker: `💥 ВИКРИТТЯ: ${matchTitle.toUpperCase()} · ${suspect.name}`,
        text: reactionText
      });
      if (match.unlocksEvidence) {
        collectEvidence(match.unlocksEvidence, true);
        showToast("ОТРИМАНО НОВИЙ ФАЙЛ", DATA.evidence[match.unlocksEvidence].title);
      }
      if (!alreadyBroken) {
        showToast("СУПЕРЕЧНІСТЬ ВИКРИТО!", `${suspect.name}: ${matchTitle}`);
      }
    } else {
      SFX.forensicMiss();
      let replyText = suspect.reactions && suspect.reactions[evidenceId];
      if (suspect.reactionsAfterBreak) {
        for (const [bId, map] of Object.entries(suspect.reactionsAfterBreak)) {
          if (state.brokenConfrontations[bId] && map[evidenceId]) {
            replyText = map[evidenceId];
            break;
          }
        }
      }
      if (!replyText) {
        const deflections = {
          marko: "«Я справді не бачу, яке відношення це має до мене.»",
          olena: "«Вибачте, але мені важко це прокоментувати — я сама намагаюся зрозуміти, що сталося.»",
          roman: "«Ця деталь не по моїй частині. Коментувати чужі справи не збираюся.»",
          daryna: "«Я навіть не знаю, що відповісти… про це я нічого не чула.»"
        };
        replyText = deflections[suspect.id] || "«Я не знаю, як це пояснити.»";
      }
      state.dialogueHistory[suspect.id].push({
        kind: "miss",
        speaker: suspect.name,
        text: replyText
      });
    }

    if (suspect.id === "roman" && match && match.id === "r_b1") {
      discoverSuspect("daryna", "свідчення Кривоноса про сусідку з кв. 405");
    }
    if (suspect.id === "daryna" && match && match.id === "d_b1") {
      discoverSuspect("roman", "свідчення Дарини про чоловіка з «Атлант-Буду»");
    }
    if (suspect.id === "daryna" && match && match.id === "d_b2") {
      discoverSuspect("roman", "згадка Дарини про Романа Кривоноса");
    }
    if (
      suspect.id === "marko" &&
      (evidenceId === "ev_bathroom_meds" ||
        (match &&
          match.id === "m_b2" &&
          !state.brokenConfrontations["m_b3"] &&
          (evidenceId === "ev_wine_glasses" || evidenceId === "ev_blister_trash")))
    ) {
      discoverSuspect("daryna", "згадка Марка про сусідку з кв. 405");
    }
    if ((suspect.id === "olena" || suspect.id === "daryna") && evidenceId === "ev_usb_adapter") {
      discoverSuspect("marko", "розшифровка ініціалів «M.D.» на допиті");
    }
    if ((suspect.id === "olena" || suspect.id === "daryna") && evidenceId === "ev_pharmacy_receipt") {
      state.markoAddressKnown = true;
      discoverSuspect("marko", "згадка про офіс на Сагайдачного, 24");
    }
    if (
      evidenceId === "ev_cctv_marko_in" &&
      (suspect.id === "olena" || suspect.id === "daryna" || suspect.id === "roman")
    ) {
      discoverSuspect("marko", `впізнання на кадрі 21:40 (${suspect.name})`);
    }
    if (evidenceId === "ev_cctv_fake" && suspect.id === "daryna") {
      discoverSuspect("marko", `впізнання на кадрі 22:14 (${suspect.name})`);
    }
    if (
      evidenceId === "ev_cctv_roman_in" &&
      (suspect.id === "olena" || suspect.id === "daryna" || suspect.id === "marko")
    ) {
      discoverSuspect("roman", `впізнання на кадрі 22:48 (${suspect.name})`);
    }

    const queuedTwist = queueStoryEventIfMatched(suspect, evidenceId);
    if (queuedTwist && queuedTwist.dialogueHint) {
      state.dialogueHistory[suspect.id].push({
        kind: "system-hint",
        speaker: "👁️ СПОСТЕРЕЖЕННЯ",
        text: queuedTwist.dialogueHint
      });
    }

    saveState();
    updateCounters();
    renderInterrogations(true);
  }

  // ==========================================================================
  // ВКЛАДКА 5: БЛОКНОТ + ДОКАЗИ-ЕКСПОНАТИ + ДОШКА З ЧЕРВОНИМИ НИТКАМИ + ВЕРДИКТ
  // ==========================================================================
  function getEvidenceMetaStatus(id) {
    const isNew = state.unseenEvidence.includes(id);
    const isLinkedOnBoard = DATA.board.links.some(
      (lk) => state.boardLinksFound.includes(lk.id) && lk.pair.includes(id)
    );
    const isBoardNode = DATA.board.nodes.some((n) => n.id === id);

    const brokenBy = [];
    Object.values(DATA.suspects).forEach((s) => {
      const hit = s.confrontations.some(
        (c) => state.brokenConfrontations[c.id] && c.evidenceIds.includes(id)
      );
      if (hit) {
        brokenBy.push(s.name.split(" ")[0]);
      }
    });

    return { isNew, isLinkedOnBoard, isBoardNode, brokenBy };
  }

  function markEvidenceSeen(id) {
    if (!state.unseenEvidence.includes(id)) return;
    state.unseenEvidence = state.unseenEvidence.filter((x) => x !== id);
    saveState();
    updateCounters();
    const card = document.querySelector(`.evidence-card[data-ev-id="${id}"]`);
    if (card) {
      card.classList.remove("is-new");
      const newPill = card.querySelector(".ev-status-pill.pill-new");
      if (newPill) newPill.remove();
    }
    updateEvidenceToolbarDynamic();
  }

  function markAllEvidenceSeen() {
    if (!state.unseenEvidence.length) return;
    state.unseenEvidence = [];
    saveState();
    updateCounters();
    renderEvidenceSection();
  }

  function getEvidencePreviewHtml(ev) {
    switch (ev.id) {
      case "ev_box_note":
        return `
          <div class="ev-preview ev-prev-kraft">
            <div class="ev-prev-stamp">ПОСИЛКА · 18.11 · ПОДІЛ</div>
            <div class="ev-prev-quote">«Вона не поїхала у Варшаву. Поліція не дивилася в деталі…»</div>
            <div class="ev-prev-chips"><span>🔑 Ключі 404</span><span>📱 iPhone SE</span></div>
          </div>`;

      case "ev_police_report":
        return `
          <div class="ev-preview ev-prev-police">
            <div class="ev-prev-paper-head">НПУ · РАПОРТ № 404/11</div>
            <div class="ev-prev-police-stamp">ЗАКРИТО</div>
            <div class="ev-prev-paper-sub">Версія: від’їзд до Варшави о 00:42</div>
            <div class="ev-prev-paper-meta">Кравчук С.І. · 27.03.1994 · <strong>164 см</strong></div>
          </div>`;

      case "ev_dossier_skhidnyi":
        return `
          <div class="ev-preview ev-prev-news">
            <div class="ev-prev-news-head">КИЇВСЬКИЙ ВІСНИК · 20 ЖОВТНЯ</div>
            <div class="ev-prev-news-title">Трагедія на ЖК «Східний» · Віктор Гнатюк</div>
            <div class="ev-prev-red-note">✏️ 19.10 — підробили датчики й стерли відео</div>
          </div>`;

      case "ev_usb_adapter":
        return `
          <div class="ev-preview ev-prev-term">
            <div class="ev-prev-term-line">[22:09:04] RM -RF /S_BACKUP/* (FORCE)</div>
            <div class="ev-prev-term-row">
              <span class="ev-prev-metal">🔌 USB-C «M.D.»</span>
              <span class="ev-prev-term-warn">UNSAFE_EJECT</span>
            </div>
          </div>`;

      case "ev_wine_glasses":
        return `
          <div class="ev-preview ev-prev-lab">
            <div class="ev-prev-lab-top"><span>ХІМІЧНИЙ ЕКСПРЕС-ТЕСТ</span><span class="ev-prev-alert-dot">● ПОЗИТИВНО</span></div>
            <div class="ev-prev-lab-bar"><span>Келих № 2 · вино + осад</span><strong>ЗОПІКЛОН</strong></div>
          </div>`;

      case "ev_pharmacy_receipt":
        return `
          <div class="ev-preview ev-prev-receipt">
            <div class="ev-prev-stub">
              <div class="stub-title">АПТЕКА «ФАРМАЦІЯ» № 12</div>
              <div class="stub-row"><span>14.11 · 18:40</span><strong>ZOP-7.5</strong></div>
              <div class="stub-sub">вул. Сагайдачного, 24 · ГОТІВКА</div>
            </div>
            <div class="ev-prev-side-tag">💍 Зламана<br/>сережка</div>
          </div>`;

      case "ev_torn_note":
        return `
          <div class="ev-preview ev-prev-threat">
            <div class="ev-prev-threat-quote">«Завтра о 10:00 оригінали мають бути в мене, інакше статтю читатимеш у реанімації.»</div>
            <div class="ev-prev-threat-mark">ТИСНЕННЯ: АТЛАНТ-БУД</div>
          </div>`;

      case "ev_orthosis_shoes":
        return `
          <div class="ev-preview ev-prev-receipt">
            <div class="ev-prev-stub">
              <div class="stub-title">АПТЕКА ДОБРОГО ДНЯ</div>
              <div class="stub-row"><span>13.11 · 15:05</span><strong>ОРТЕЗ (R)</strong></div>
              <div class="stub-sub">Картка *8841 · 1 420.00 грн</div>
            </div>
            <div class="ev-prev-side-tag">👟 37 р.<br/>удома</div>
          </div>`;

      case "ev_passport_home":
        return `
          <div class="ev-preview ev-prev-passport">
            <div class="ev-prev-pass-book">
              <div class="pass-top">УКРАЇНА · PASSPORT</div>
              <div class="pass-num">FH 409218</div>
              <div class="pass-sub">27.03.1994 · до 2031</div>
            </div>
            <div class="ev-prev-side-tag">🛏️ Лежить<br/>у спальні</div>
          </div>`;

      case "ev_blister_trash":
        return `
          <div class="ev-preview ev-prev-foil">
            <div class="ev-prev-foil-top">
              <span>БЛІСТЕР ZOP-7.5</span>
              <span class="foil-dots"><i></i><i></i> 2/2 ПОРОЖНІ</span>
            </div>
            <div class="ev-prev-foil-bar">
              <span>2 порожні чарунки · ZOP-7.5</span>
              <strong>🥄 Порошок на ложці</strong>
            </div>
          </div>`;

      case "ev_fridge_plans":
        return `
          <div class="ev-preview ev-prev-fridge">
            <div class="ev-prev-sticky-row">
              <span class="ev-sticky"><strong>14.11 · 21:40</strong><br/>розмова з М.</span>
              <span class="ev-sticky alt"><strong>15.11 · 10:00</strong><br/>текст Лєні</span>
            </div>
            <div class="ev-prev-fridge-foot">🛒 Свіжі продукти · чек 14.11 о 17:45</div>
          </div>`;

      case "ev_bathroom_meds":
        return `
          <div class="ev-preview ev-prev-meds">
            <div class="ev-prev-meds-head"><span>✚ ДОМАШНЯ АПТЕЧКА</span><span class="meds-ok">ОГЛЯД ШАФКИ</span></div>
            <div class="ev-prev-meds-items"><span>Ібупрофен</span><span>Бинт 13.11</span><span>Гель</span><span>Вітамін D</span></div>
          </div>`;

      case "ev_balcony_recorder":
        return `
          <div class="ev-preview ev-prev-recorder">
            <div class="ev-prev-rec-head"><span class="rec-led">● REC 14.11 · 16:40</span><span>ЛОДЖІЯ · АРХІВ</span></div>
            <div class="ev-prev-rec-quote">«Не вірте версії про втечу. О 21:40 прийде людина…»</div>
            <div class="ev-prev-rec-wave" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span></div>
          </div>`;

      case "ev_chat_marko":
        return `
          <div class="ev-preview ev-prev-chat">
            <img loading="lazy" decoding="async" src="assets/portrait-marko.jpg" alt="Марко Дорош" class="ev-prev-avatar" />
            <div class="ev-prev-chat-body">
              <div class="ev-prev-chat-name">Марко Дорош <span>13–14.11</span></div>
              <div class="ev-prev-bubble">«Прийду завтра о 21:40. Тільки нікому ні слова…»</div>
              <div class="ev-prev-voice-chip">🎙️ Голосове 0:15 · Паркінг · Осокорки</div>
            </div>
          </div>`;

      case "ev_chat_olena_sms":
        return `
          <div class="ev-preview ev-prev-chat">
            <img loading="lazy" decoding="async" src="assets/portrait-olena.jpg" alt="Олена Савченко" class="ev-prev-avatar" />
            <div class="ev-prev-chat-body">
              <div class="ev-prev-chat-name">Лєна (Редакція) <span>12–14.11</span></div>
              <div class="ev-prev-bubble">«Дай мені 48 годин, я тягну час і рятую редакцію.»</div>
              <div class="ev-prev-voice-chip">🎙️ Голосове 0:12 · Звертається «Лєна»</div>
            </div>
          </div>`;

      case "ev_chat_daryna":
        return `
          <div class="ev-preview ev-prev-chat">
            <img loading="lazy" decoding="async" src="assets/portrait-daryna.jpg" alt="Дарина Коваль" class="ev-prev-avatar" />
            <div class="ev-prev-chat-body">
              <div class="ev-prev-chat-name">Дарина (кв. 405) <span>5–14.11</span></div>
              <div class="ev-prev-bubble">«Запускаємо “План В”. Зайдеш о 22:25…»</div>
              <div class="ev-prev-voice-chip">🎙️ Голосове 0:12 · Запасний ключ</div>
            </div>
          </div>`;

      case "ev_smart_speaker":
        return `
          <div class="ev-preview ev-prev-iot">
            <div class="ev-prev-iot-row"><span>📶 Marko-iPhone</span><strong>21:41 → 22:12</strong></div>
            <div class="ev-prev-iot-row accent"><span>🔊 Marshall «Нічний джаз»</span><strong>22:16 · 75% Loop</strong></div>
            <div class="ev-prev-iot-row"><span>📱 Solomiya-Main</span><span>вихід 00:39</span></div>
          </div>`;

      case "ev_gallery_clues":
        return `
          <div class="ev-preview ev-prev-photo">
            <img loading="lazy" decoding="async" src="assets/photo-restaurant.jpg" alt="Знімок біля ресторану" class="ev-prev-bg-img" />
            <div class="ev-prev-photo-scrim"></div>
            <div class="ev-prev-photo-top"><span>🖼️ АРХІВ iPHONE</span><span>3 ЗНІМКИ</span></div>
            <div class="ev-prev-photo-chips"><span>🏥 Травма 13.11</span><span>📐 S-4827</span><span>🍽️ Прага</span></div>
          </div>`;

      case "ev_vault_1910":
        return `
          <div class="ev-preview ev-prev-vault">
            <div class="ev-prev-vault-top"><span>🔓 СЕЙФ РОЗШИФРОВАНО</span><span>PIN 1910</span></div>
            <div class="ev-prev-vault-title">«Східний: Особисте» — План В (22:25)</div>
            <div class="ev-prev-vault-sub">Дарина Гнатюк · сестра інженера · червоне пальто</div>
          </div>`;

      case "ev_vault_4827":
        return `
          <div class="ev-preview ev-prev-vault alert">
            <div class="ev-prev-vault-top"><span>⚠️ АРХІВ ДАТЧИКА S-4827</span><span>PIN 4827</span></div>
            <div class="ev-prev-vault-title">m.dorosh_sys · 14.8mm → 0.4mm</div>
            <div class="ev-prev-vault-sub">CAMERA_FLOOR_9 WIPED · Переказ $80,000</div>
          </div>`;

      case "ev_cctv_marko_in":
        return `
          <div class="ev-preview ev-prev-cctv">
            <img loading="lazy" decoding="async" src="assets/cctv-2140.jpg" alt="Камера 21:40" class="ev-prev-bg-img" />
            <div class="ev-prev-cctv-scan"></div>
            <div class="ev-prev-cctv-hud">
              <span class="cctv-rec">● REC 21:40:12</span>
              <span class="cctv-tag">ВХІД · 21:40</span>
            </div>
            <div class="ev-prev-cctv-foot">CAM_ENTRANCE_01 · Чоловік у чорній куртці</div>
          </div>`;

      case "ev_cctv_roman_in":
        return `
          <div class="ev-preview ev-prev-cctv">
            <img loading="lazy" decoding="async" src="assets/cctv-2248.jpg" alt="Камера 22:48" class="ev-prev-bg-img" />
            <div class="ev-prev-cctv-scan"></div>
            <div class="ev-prev-cctv-hud">
              <span class="cctv-rec">● REC 22:48:31</span>
              <span class="cctv-tag">ВХІД · 22:48</span>
            </div>
            <div class="ev-prev-cctv-foot">CAM_ENTRANCE_01 · Чоловік у темному пальті</div>
          </div>`;

      case "ev_cctv_impostor":
        return `
          <div class="ev-preview ev-prev-cctv">
            <img loading="lazy" decoding="async" src="assets/cctv-0042.jpg" alt="Камера 00:42" class="ev-prev-bg-img" />
            <div class="ev-prev-cctv-scan"></div>
            <div class="ev-prev-cctv-hud">
              <span class="cctv-rec">● REC 00:42:19</span>
              <span class="cctv-tag">ВИХІД · ~174–175 СМ</span>
            </div>
            <div class="ev-prev-cctv-foot">CAM_ENTRANCE_01 · Червоне пальто, рівний крок</div>
          </div>`;

      case "ev_cctv_fake":
        return `
          <div class="ev-preview ev-prev-cctv">
            <img loading="lazy" decoding="async" src="assets/cctv-2214.jpg" alt="Камера 22:14" class="ev-prev-bg-img" />
            <div class="ev-prev-cctv-scan"></div>
            <div class="ev-prev-cctv-hud">
              <span class="cctv-rec danger">● REC 22:14:05</span>
              <span class="cctv-tag danger">СУХО · БЕЗ ЗНАКА</span>
            </div>
            <div class="ev-prev-cctv-foot">CAM_ENTRANCE_01 · Розбіжність із погодою</div>
          </div>`;

      case "ev_parking_log":
        return `
          <div class="ev-preview ev-prev-ledger">
            <div class="ev-prev-ledger-head">КПП ПІДЗЕМНОГО ПАРКІНГУ · 14–15.11</div>
            <div class="ev-prev-ledger-row"><span>21:36 В’ЇЗД</span><strong>Сірий седан · кв. 404</strong></div>
            <div class="ev-prev-ledger-row hot"><span>22:21 ВИЇЗД</span><strong>Сірий седан · кв. 404</strong></div>
          </div>`;

      case "ev_olena_alibi":
        return `
          <div class="ev-preview ev-prev-chat interro">
            <img loading="lazy" decoding="async" src="assets/portrait-olena.jpg" alt="Олена Савченко" class="ev-prev-avatar" />
            <div class="ev-prev-chat-body">
              <div class="ev-prev-chat-name">АЗС OKKO · Квитанція <span>15.11 · 00:28</span></div>
              <div class="ev-prev-bubble">42-й км Житомирської траси · оплата карткою</div>
              <div class="ev-prev-voice-chip ok">✓ Підтверджено чеком банку</div>
            </div>
          </div>`;

      case "ev_dvr_log":
        return `
          <div class="ev-preview ev-prev-chat interro">
            <img loading="lazy" decoding="async" src="assets/portrait-roman.jpg" alt="Роман Кривоніс" class="ev-prev-avatar" />
            <div class="ev-prev-chat-body">
              <div class="ev-prev-chat-name">Сервер камер ЖК <span>14.11 · 22:09:44</span></div>
              <div class="ev-prev-bubble mono">LOGIN contractor_net_04 → LOOP CAM_01</div>
              <div class="ev-prev-voice-chip warn">💻 Передав Роман Кривоніс</div>
            </div>
          </div>`;

      case "ev_traffic_cam":
        return `
          <div class="ev-preview ev-prev-chat interro">
            <img loading="lazy" decoding="async" src="assets/portrait-roman.jpg" alt="Роман Кривоніс" class="ev-prev-avatar" />
            <div class="ev-prev-chat-body">
              <div class="ev-prev-chat-name">«Безпечне місто» <span>14 / 15 / 17.11</span></div>
              <div class="ev-prev-bubble">22:44 Південний міст → Осокорки (повтор ×2)</div>
              <div class="ev-prev-voice-chip warn">🛣️ Повернення о 00:55 · 1 водій</div>
            </div>
          </div>`;

      default:
        return `
          <div class="ev-preview ev-prev-generic">
            <span class="ev-prev-big-ico">${ev.icon}</span>
            <span>${escapeHtml(ev.categoryLabel)}</span>
          </div>`;
    }
  }

  function buildEvidenceLightboxContent(ev) {
    const num = getEvidenceNumber(ev.id);
    const status = getEvidenceMetaStatus(ev.id);
    let artifactBody = "";
    let jumpBtn = null;

    // 1. Квартира (усі 5 кімнат): використовуємо оригінальний HTML-артефакт зони
    const zoneHit = findZoneByEvidenceId(ev.id);
    if (zoneHit) {
      artifactBody = zoneHit.zone.artifactHtml;
      jumpBtn = {
        label: `🏠 Оглянути у кімнаті «${zoneHit.room.name}»`,
        action: () => {
          state.activeRoom = zoneHit.room.id;
          state.selectedZone = zoneHit.zone.id;
          saveState();
          switchTab("apartment");
        }
      };
    } else if (ev.id === "ev_box_note") {
      artifactBody = `
        <div class="doc-artifact ev-sheet-parcel">
          <div class="parcel-label-top">
            <span>КУР’ЄРСЬКА ПОСИЛКА · БЕЗ ВІДПРАВНИКА</span>
            <span>18 ЛИСТОПАДА · ПОДІЛ (ГОТІВКА)</span>
          </div>
          <div class="parcel-contents">
            <div>🔑 Зв’язка ключів від кв. № 404</div>
            <div>📱 Резервний iPhone SE Соломії</div>
            <div>📝 Аркуш із друкованим текстом</div>
          </div>
          <blockquote class="parcel-quote">
            «Вона не поїхала у Варшаву. Поліція не дивилася в деталі. Перевір ніч 14 листопада з 21:00 до 01:30. Не довіряй нікому на слово.»
          </blockquote>
        </div>`;
    } else if (ev.id === "ev_police_report") {
      artifactBody = `
        <div class="police-dossier-sheet">
          <div class="police-sheet-head">
            <div>
              <div class="police-sheet-org">НАЦІОНАЛЬНА ПОЛІЦІЯ УКРАЇНИ · м. КИЇВ</div>
              <h2>Поліцейський рапорт № 404/11</h2>
            </div>
            <span class="police-closed-stamp">ПЕРЕВІРКУ ЗАКРИТО</span>
          </div>
          <div class="police-meta-grid">
            <div class="police-meta-item"><span>Особа</span><strong>Кравчук Соломія Ігорівна</strong></div>
            <div class="police-meta-item"><span>Дата народження</span><strong>27.03.1994 (31 рік)</strong></div>
            <div class="police-meta-item"><span>Зріст (за паспортом)</span><strong>164 см</strong></div>
            <div class="police-meta-item"><span>Транспорт / адреса</span><strong>Без авто · ЖК «Берковецький Двір», кв. 404</strong></div>
          </div>
          <div class="police-facts-block">
            <div class="police-facts-label">ПІДСТАВИ ДЛЯ ЗАКРИТТЯ ПЕРЕВІРКИ (15 ЛИСТОПАДА):</div>
            <ul>
              <li><strong>00:42</strong> — камера під’їзду зафіксувала жінку в червоному пальті Соломії з дорожньою валізою, яка сіла в таксі до вокзалу.</li>
              <li><strong>01:18</strong> — з картки Соломії оплачено квиток «Київ — Варшава» (безконтактна оплата NFC через смартфон, PIN не вводився).</li>
              <li><strong>01:22</strong> — Олені Савченко надійшло SMS: <em>«Олено, я не витримала тиску. Купила квиток на Варшаву. Не шукай мене.»</em> Після цього телефон вимкнувся.</li>
            </ul>
          </div>
          <div class="police-verdict-line"><strong>Висновок слідчого:</strong> ознак кримінального правопорушення не встановлено. Справу закрито за 48 годин.</div>
        </div>`;
    } else if (ev.id === "ev_chat_marko" || ev.id === "ev_chat_olena_sms" || ev.id === "ev_chat_daryna") {
      const chat = DATA.phone.chats.find((c) => c.evidenceId === ev.id);
      if (chat) {
        artifactBody = `
          <div class="doc-artifact ev-sheet-chat">
            <div class="ev-sheet-chat-head">
              <img loading="lazy" decoding="async" src="${chat.avatar}" alt="${escapeHtml(chat.name)}" class="ev-sheet-avatar" />
              <div>
                <strong>${escapeHtml(chat.name)}</strong>
                <span>${escapeHtml(chat.subtitle)} · Витяг з iPhone Соломії</span>
              </div>
            </div>
            <div class="ev-sheet-msgs">
              ${chat.messages
                .map((m) =>
                  m.voice
                    ? `<div class="ev-sheet-msg ${m.from}">
                         <div class="ev-sheet-msg-time">${escapeHtml(m.time)} · 🎙️ Голосове (${escapeHtml(m.voice.duration)})</div>
                         <div class="ev-sheet-msg-voice">${escapeHtml(m.voice.transcript)}</div>
                       </div>`
                    : `<div class="ev-sheet-msg ${m.from}">
                         <div class="ev-sheet-msg-time">${escapeHtml(m.time)}</div>
                         <div>${escapeHtml(m.text)}</div>
                       </div>`
                )
                .join("")}
            </div>
          </div>`;
        jumpBtn = {
          label: "📱 Відкрити цей чат у телефоні (із голосом)",
          action: () => {
            state.phoneView = "chats";
            state.phoneSubId = chat.id;
            saveState();
            switchTab("phone");
          }
        };
      }
    } else if (ev.id === "ev_smart_speaker") {
      artifactBody = `
        <div class="doc-artifact doc-terminal">
          <div class="doc-head">ЖУРНАЛ ДОМАШНЬОЇ МЕРЕЖІ ТА ПРИСТРОЇВ · КВ. № 404</div>
          <div class="ev-sheet-subhead">📶 WI-FI РОУТЕР</div>
          ${DATA.phone.smartHome.wifiLogs
            .map((w) => `<div class="lab-row"><span><code>${escapeHtml(w.time)}</code> · ${escapeHtml(w.device)}</span><strong>${escapeHtml(w.event)}</strong></div>`)
            .join("")}
          <div class="ev-sheet-subhead" style="margin-top:12px;">🔊 КОЛОНКА MARSHALL ACTON II</div>
          ${DATA.phone.smartHome.speakerLogs
            .map((s) => `<div class="lab-row"><span><code>${escapeHtml(s.time)}</code></span><strong>${escapeHtml(s.action)}</strong></div>`)
            .join("")}
        </div>`;
      jumpBtn = {
        label: "📱 Відкрити «Дім» у телефоні",
        action: () => {
          state.phoneView = "smarthome";
          state.phoneSubId = null;
          saveState();
          switchTab("phone");
        }
      };
    } else if (ev.id === "ev_gallery_clues") {
      artifactBody = `
        <div class="ev-sheet-gallery">
          ${DATA.phone.gallery
            .map(
              (p) => `
              <div class="ev-sheet-gal-card">
                <div class="ev-sheet-gal-head">
                  <strong>${escapeHtml(p.title)}</strong>
                  <span>${escapeHtml(p.date)}</span>
                </div>
                ${p.html}
                <div class="ev-sheet-gal-cap">${escapeHtml(p.caption)}</div>
              </div>
            `
            )
            .join("")}
        </div>`;
      jumpBtn = {
        label: "📱 Відкрити «Фото» у телефоні",
        action: () => {
          state.phoneView = "gallery";
          state.phoneSubId = null;
          saveState();
          switchTab("phone");
        }
      };
    } else if (ev.id === "ev_vault_1910" || ev.id === "ev_vault_4827") {
      const note = DATA.phone.notes.find((n) => n.evidenceId === ev.id);
      if (note) {
        artifactBody = `
          <div class="doc-artifact doc-terminal">
            <div class="doc-head">🔓 РОЗШИФРОВАНА НОТАТКА · ${escapeHtml(note.date.toUpperCase())} · PIN ${escapeHtml(note.pin)}</div>
            <h4 style="margin-bottom:10px; font-family:var(--font-serif); color:#fff;">${escapeHtml(note.title.replace(/^🔒\s*/, ""))}</h4>
            <pre>${escapeHtml(note.content)}</pre>
          </div>`;
        jumpBtn = {
          label: "📱 Відкрити «Нотатки» у телефоні",
          action: () => {
            state.phoneView = "notes";
            state.phoneSubId = note.id;
            saveState();
            switchTab("phone");
          }
        };
      }
    } else if (
      ev.id === "ev_cctv_impostor" ||
      ev.id === "ev_cctv_fake" ||
      ev.id === "ev_cctv_marko_in" ||
      ev.id === "ev_cctv_roman_in"
    ) {
      const frame = DATA.surveillance.cctvFrames.find((f) => f.analysis && f.analysis.evidenceId === ev.id);
      if (frame) {
        const markersHtml = frame.analysis.markers
          .map(
            (m) => `
            <div class="forensic-marker" style="left:${m.x}%; top:${m.y}%;">
              <div class="forensic-ring"></div>
              <div class="forensic-tag">${escapeHtml(m.label)}</div>
            </div>`
          )
          .join("");
        artifactBody = `
          <div class="ev-sheet-cctv">
            <div class="cctv-screen">
              <img loading="lazy" decoding="async" src="${frame.image}" alt="${escapeHtml(frame.caption)}" />
              <div class="cctv-hud-top">
                <span>${escapeHtml(frame.camera)}</span>
                <span>● ${escapeHtml(frame.time)}</span>
              </div>
              ${markersHtml}
            </div>
            <div class="clue-callout" style="margin-top:12px;">${escapeHtml(frame.analysis.foundText)}</div>
          </div>`;
        jumpBtn = {
          label: "📹 Відкрити кадр у розділі «Камери»",
          action: () => {
            state.activeCctv = frame.id;
            state.compareMode = false;
            saveState();
            switchTab("surveillance");
          }
        };
      }
    } else if (ev.id === "ev_parking_log") {
      artifactBody = `
        <div class="doc-artifact doc-terminal">
          <div class="doc-head">КПП ПІДЗЕМНОГО ПАРКІНГУ · ЖУРНАЛ ШЛАГБАУМА (14–15 ЛИСТОПАДА)</div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>Час</th><th>Напрямок</th><th>Транспорт</th><th>Пропуск</th></tr>
              </thead>
              <tbody>
                ${DATA.surveillance.parkingLog
                  .map(
                    (r) => `
                    <tr>
                      <td><code>${escapeHtml(r.time)}</code></td>
                      <td><strong>${escapeHtml(r.dir)}</strong></td>
                      <td>${escapeHtml(r.vehicle)}</td>
                      <td>${escapeHtml(r.pass)}</td>
                    </tr>`
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        </div>`;
      jumpBtn = {
        label: "📹 Перейти до розділу «Камери й паркінг»",
        action: () => switchTab("surveillance")
      };
    } else if (ev.id === "ev_olena_alibi") {
      artifactBody = `
        <div class="doc-artifact doc-receipt">
          <div class="receipt-brand">АЗК «OKKO» № 042 · ЖИТОМИРСЬКА ТРАСА</div>
          <div class="receipt-sub">42-й км автодороги М-06 Київ — Чоп</div>
          <div class="receipt-line">--------------------------------</div>
          <div class="receipt-row"><span>Дата / час оплати:</span><span><strong>15.11 · 00:28:14</strong></span></div>
          <div class="receipt-row"><span>Пальне PULLS 95 (38.0 л):</span><span>2 356.00 ГРН</span></div>
          <div class="receipt-row"><span>Американо XL:</span><span>79.00 ГРН</span></div>
          <div class="receipt-row"><span>Оплата карткою:</span><span>САВЧЕНКО О. (PIN OK)</span></div>
          <div class="receipt-line">--------------------------------</div>
          <div class="receipt-foot">ПІДТВЕРДЖЕНО БАНКІВСЬКОЮ ВИПИСКОЮ · ФІЗИЧНО НЕ В КИЄВІ О 00:42</div>
        </div>`;
    } else if (ev.id === "ev_dvr_log") {
      artifactBody = `
        <div class="doc-artifact doc-terminal">
          <div class="doc-head">СЕРВЕР ВІДЕОНАГЛЯДУ ЖК «БЕРКОВЕЦЬКИЙ ДВІР» · AUDIT LOG</div>
          <pre>[14.11 · 22:09:41] REMOTE_SSH_AUTH: IP=185.220.xx.xx (VPN_EXIT)
[14.11 · 22:09:44] LOGIN_SUCCESS: user="contractor_net_04" (сервісний ключ підрядника)
[14.11 · 22:09:52] CMD: INJECT_ARCHIVE_STREAM(target=CAM_ENTRANCE_01, duration=30m)
[14.11 · 22:10:03] STATUS: STREAM_REPLACED · TIMESTAMP_OVERLAY=ON
[14.11 · 22:40:00] STATUS: LIVE_FEED_RESTORED</pre>
          <div class="clue-callout">💻 За свідченням Романа Кривоноса, систему відеонагляду цього ЖК два роки тому встановлювала ІТ-компанія Марка Дороша.</div>
        </div>`;
    } else if (ev.id === "ev_traffic_cam") {
      artifactBody = `
        <div class="doc-artifact doc-terminal">
          <div class="doc-head">СИСТЕМА «БЕЗПЕЧНЕ МІСТО» · ВИТЯГ РУХУ ТРАНСПОРТУ (СІРИЙ СЕДАН)</div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>Дата і час</th><th>Камера / рубіж</th><th>Напрямок і примітка</th></tr>
              </thead>
              <tbody>
                <tr><td><code>14.11 · 22:44</code></td><td>Південний міст (схід)</td><td>Рух на Лівий берег (після виїзду з паркінгу о 22:21)</td></tr>
                <tr><td><code>14.11 · 22:57</code></td><td>вул. Центральна</td><td>З’їзд у бік дачного масиву <strong>Осокорки</strong> (далі камер немає)</td></tr>
                <tr><td><code>15.11 · 00:55</code></td><td>Південний міст (захід)</td><td>Повернення до центру · у салоні лише водій</td></tr>
                <tr><td><code>15.11 · 19:15–19:58</code></td><td>Південний міст ↔ Осокорки</td><td>Повторна вечірня поїздка (~40 хв на місці)</td></tr>
                <tr><td><code>17.11 · 20:05–20:42</code></td><td>Південний міст ↔ Осокорки</td><td>Третя поїздка того самого авто (~40 хв на місці)</td></tr>
              </tbody>
            </table>
          </div>
        </div>`;
    }

    const pills = [];
    if (status.isLinkedOnBoard) pills.push(`<span class="ev-status-pill pill-board">🧵 Пов’язано на дошці</span>`);
    if (status.brokenBy.length) pills.push(`<span class="ev-status-pill pill-hit">💥 Викрито: ${escapeHtml(status.brokenBy.join(", "))}</span>`);

    const html = `
      <div class="ev-lightbox-sheet" data-cat="${ev.category}">
        <div class="ev-lb-meta">
          <div class="ev-lb-meta-left">
            <span class="ev-code">ДОКАЗ № ${num}</span>
            <span class="ev-cat-pill" data-cat="${ev.category}">${getCategoryIcon(ev.category)} ${escapeHtml(ev.categoryLabel)}</span>
          </div>
          ${pills.length ? `<div class="ev-status-row">${pills.join("")}</div>` : ""}
        </div>

        <h3 class="ev-lb-title">${escapeHtml(ev.title)}</h3>

        <div class="ev-lb-artifact">${artifactBody}</div>

        <div class="ev-lb-note">
          <div class="ev-lb-note-label">ПРОТОКОЛ ФІКСАЦІЇ</div>
          <p>${escapeHtml(ev.detail)}</p>
        </div>

        ${
          jumpBtn || status.isBoardNode
            ? `<div class="ev-lb-actions">
                ${jumpBtn ? `<button id="ev-lb-jump-btn" class="btn btn-secondary btn-sm" type="button">${escapeHtml(jumpBtn.label)}</button>` : ""}
                ${status.isBoardNode ? `<button id="ev-lb-board-btn" class="btn btn-amber btn-sm" type="button">🧵 Перейти на Дошку зв’язків</button>` : ""}
              </div>`
            : ""
        }
      </div>
    `;

    return { html, jumpBtn };
  }

  function openEvidenceLightbox(id) {
    const ev = DATA.evidence[id];
    if (!ev) return;
    SFX.pinKey();
    markEvidenceSeen(id);
    const { html, jumpBtn } = buildEvidenceLightboxContent(ev);
    openLightboxHtml(html, `ДОКАЗ № ${getEvidenceNumber(id)} · ${ev.short}`);

    const stage = document.getElementById("lightbox-stage");
    const jBtn = stage.querySelector("#ev-lb-jump-btn");
    if (jBtn && jumpBtn) {
      jBtn.addEventListener("click", () => {
        document.getElementById("lightbox-modal").classList.add("hidden");
        jumpBtn.action();
      });
    }
    const bBtn = stage.querySelector("#ev-lb-board-btn");
    if (bBtn) {
      bBtn.addEventListener("click", () => {
        document.getElementById("lightbox-modal").classList.add("hidden");
        switchTab("notebook");
        switchSubtab("board");
      });
    }
  }

  function updateEvidenceToolbarDynamic() {
    const totalEv = EVIDENCE_ORDER.length;
    const collected = state.collectedEvidence.length;
    const pct = Math.round((collected / totalEv) * 100);

    const countEl = document.getElementById("ev-tb-count");
    const pctEl = document.getElementById("ev-tb-pct");
    const fillEl = document.getElementById("ev-tb-fill");
    const unseenWrap = document.getElementById("ev-tb-unseen-wrap");
    const expandBtn = document.getElementById("ev-expand-all-btn");

    if (countEl) countEl.textContent = `${collected} / ${totalEv}`;
    if (pctEl) pctEl.textContent = `${pct}%`;
    if (fillEl) {
      fillEl.style.width = `${pct}%`;
      fillEl.classList.toggle("complete", collected >= totalEv);
    }
    if (unseenWrap) {
      const n = state.unseenEvidence.length;
      unseenWrap.innerHTML =
        n > 0
          ? `<button id="ev-mark-seen-btn" class="ev-unseen-btn" type="button">✨ ${n} нових · Позначити переглянутими</button>`
          : "";
      const markBtn = document.getElementById("ev-mark-seen-btn");
      if (markBtn) markBtn.addEventListener("click", markAllEvidenceSeen);
    }
    if (expandBtn) {
      expandBtn.classList.toggle("active", evidenceExpandAll);
      expandBtn.textContent = evidenceExpandAll ? "▴ Згорнути описи" : "▾ Усі описи";
    }
  }

  function ensureEvidenceToolbar() {
    const toolbar = document.getElementById("evidence-toolbar");
    if (!toolbar) return;

    if (!toolbar.dataset.mounted) {
      toolbar.dataset.mounted = "1";
      toolbar.innerHTML = `
        <div class="ev-progress-box">
          <div class="ev-progress-head">
            <span class="ev-progress-label">АРХІВ РЕЧОВИХ ДОКАЗІВ</span>
            <span class="ev-progress-nums"><strong id="ev-tb-count">0 / 21</strong> <span id="ev-tb-pct" class="muted">0%</span></span>
          </div>
          <div class="ev-progress-track">
            <div id="ev-tb-fill" class="ev-progress-fill" style="width:0%"></div>
          </div>
        </div>
        <div class="ev-toolbar-controls">
          <div class="ev-search-wrap">
            <span class="ev-search-ico" aria-hidden="true">🔎</span>
            <input id="evidence-search" class="ev-search-input" type="search" placeholder="Пошук: час, ім’я, місце, код..." autocomplete="off" />
            <button id="evidence-search-clear" class="ev-search-clear hidden" type="button" aria-label="Очистити пошук">✕</button>
          </div>
          <button id="ev-expand-all-btn" class="ev-toggle-all-btn" type="button">▾ Усі описи</button>
        </div>
        <div id="ev-tb-unseen-wrap" class="ev-tb-unseen-wrap"></div>
      `;

      const input = document.getElementById("evidence-search");
      const clearBtn = document.getElementById("evidence-search-clear");
      input.addEventListener("input", () => {
        evidenceSearchQuery = input.value;
        clearBtn.classList.toggle("hidden", !evidenceSearchQuery.trim());
        renderEvidenceGrid();
      });
      clearBtn.addEventListener("click", () => {
        evidenceSearchQuery = "";
        input.value = "";
        clearBtn.classList.add("hidden");
        renderEvidenceGrid();
        input.focus();
      });

      document.getElementById("ev-expand-all-btn").addEventListener("click", () => {
        SFX.pinKey();
        evidenceExpandAll = !evidenceExpandAll;
        if (evidenceExpandAll) {
          state.collectedEvidence.forEach((id) => expandedEvidenceIds.add(id));
        } else {
          expandedEvidenceIds.clear();
        }
        updateEvidenceToolbarDynamic();
        renderEvidenceGrid();
      });
    }

    const input = document.getElementById("evidence-search");
    const clearBtn = document.getElementById("evidence-search-clear");
    if (input && input.value !== evidenceSearchQuery) {
      input.value = evidenceSearchQuery;
    }
    if (clearBtn) {
      clearBtn.classList.toggle("hidden", !evidenceSearchQuery.trim());
    }
    updateEvidenceToolbarDynamic();
  }

  function renderEvidenceFilters() {
    const collectedObjs = state.collectedEvidence.map((id) => DATA.evidence[id]).filter(Boolean);
    const filtersEl = document.getElementById("evidence-filters");
    if (!filtersEl) return;

    filtersEl.innerHTML = EVIDENCE_CATEGORIES.map((c) => {
      const count =
        c.id === "all"
          ? collectedObjs.length
          : collectedObjs.filter((ev) => ev.category === c.id).length;
      const isEmpty = c.id !== "all" && count === 0;
      return `
        <button class="filter-chip ${state.evidenceFilter === c.id ? "active" : ""} ${isEmpty ? "empty" : ""}" data-f="${c.id}" data-cat="${c.id}" type="button">
          <span>${c.icon} ${escapeHtml(c.label)}</span>
          <span class="chip-count">${count}</span>
        </button>
      `;
    }).join("");

    filtersEl.querySelectorAll("[data-f]").forEach((b) => {
      b.addEventListener("click", () => {
        SFX.pinKey();
        state.evidenceFilter = b.dataset.f;
        renderEvidenceFilters();
        renderEvidenceGrid();
      });
    });
  }

  function renderEvidenceGrid() {
    const gridEl = document.getElementById("evidence-grid");
    if (!gridEl) return;

    const q = evidenceSearchQuery.trim().toLowerCase();
    const filtered = state.collectedEvidence
      .map((id) => DATA.evidence[id])
      .filter(Boolean)
      .filter((ev) => state.evidenceFilter === "all" || ev.category === state.evidenceFilter)
      .filter((ev) => {
        if (!q) return true;
        const num = getEvidenceNumber(ev.id);
        const hay = `${num} ${ev.title} ${ev.short} ${ev.summary} ${ev.detail} ${ev.categoryLabel}`.toLowerCase();
        return hay.includes(q);
      });

    if (!filtered.length) {
      gridEl.innerHTML = `
        <div class="ev-empty-state">
          <div class="ev-empty-ico">🗂️</div>
          <h4>За цим фільтром доказів поки немає</h4>
          <p>${
            q
              ? `Нічого не знайдено за запитом «${escapeHtml(evidenceSearchQuery.trim())}».`
              : "У цьому розділі ти ще не зафіксувала жодного доказу — досліди відповідні локації справи."
          }</p>
          <button id="ev-reset-filter-btn" class="btn btn-secondary btn-sm" type="button">Показати всі знайдені (${state.collectedEvidence.length})</button>
        </div>
      `;
      const resetBtn = document.getElementById("ev-reset-filter-btn");
      if (resetBtn) {
        resetBtn.addEventListener("click", () => {
          state.evidenceFilter = "all";
          evidenceSearchQuery = "";
          renderEvidenceSection();
        });
      }
      return;
    }

    gridEl.innerHTML = filtered
      .map((ev) => {
        const num = getEvidenceNumber(ev.id);
        const status = getEvidenceMetaStatus(ev.id);
        const matchInDetailOnly =
          Boolean(q) &&
          !`${num} ${ev.title} ${ev.summary}`.toLowerCase().includes(q) &&
          ev.detail.toLowerCase().includes(q);
        const isExpanded = expandedEvidenceIds.has(ev.id) || matchInDetailOnly;

        const statusPills = [];
        if (status.isNew) statusPills.push(`<span class="ev-status-pill pill-new">✨ Новий</span>`);
        if (status.isLinkedOnBoard) statusPills.push(`<span class="ev-status-pill pill-board" title="З’єднано червоною ниткою на Дошці">🧵 На дошці</span>`);
        if (status.brokenBy.length) {
          statusPills.push(
            `<span class="ev-status-pill pill-hit" title="Зламав захист на допиті">💥 ${escapeHtml(status.brokenBy.join(", "))}</span>`
          );
        }

        return `
          <article class="evidence-card ${status.isNew ? "is-new" : ""} ${isExpanded ? "is-expanded" : ""}" data-cat="${ev.category}" data-ev-id="${ev.id}">
            <button class="ev-preview-trigger" data-open-ev="${ev.id}" type="button" title="Натисни, щоб оглянути оригінал у збільшенні">
              ${getEvidencePreviewHtml(ev)}
              <span class="ev-preview-zoom-hint">🔍 Оригінал</span>
            </button>

            <div class="ev-card-body">
              <div class="ev-meta-row">
                <div class="ev-meta-left">
                  <span class="ev-code">№ ${num}</span>
                  <span class="ev-cat-pill" data-cat="${ev.category}">${getCategoryIcon(ev.category)} ${escapeHtml(ev.categoryLabel)}</span>
                </div>
                ${statusPills.length ? `<div class="ev-status-row">${statusPills.join("")}</div>` : ""}
              </div>

              <h4 class="ev-title">${escapeHtml(ev.title)}</h4>
              <p class="ev-summary">${escapeHtml(ev.summary)}</p>

              <div class="ev-detail-box ${isExpanded ? "open" : ""}">
                <div class="ev-detail-label">ПОВНИЙ ПРОТОКОЛ</div>
                <p class="ev-detail-text">${escapeHtml(ev.detail)}</p>
              </div>
            </div>

            <div class="ev-card-footer">
              <button class="ev-btn-toggle" data-toggle-ev="${ev.id}" type="button" aria-expanded="${isExpanded}">
                ${isExpanded ? "▴ Згорнути" : "▾ Детальніше"}
              </button>
              <button class="ev-btn-inspect" data-open-ev="${ev.id}" type="button">
                🔍 Оглянути оригінал
              </button>
            </div>
          </article>
        `;
      })
      .join("");

    gridEl.querySelectorAll("[data-open-ev]").forEach((btn) => {
      btn.addEventListener("click", () => openEvidenceLightbox(btn.dataset.openEv));
    });

    gridEl.querySelectorAll("[data-toggle-ev]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.toggleEv;
        SFX.pinKey();
        markEvidenceSeen(id);
        const card = btn.closest(".evidence-card");
        const box = card && card.querySelector(".ev-detail-box");
        const currentlyOpen = Boolean(card && card.classList.contains("is-expanded"));
        const nowOpen = !currentlyOpen;
        if (nowOpen) {
          expandedEvidenceIds.add(id);
        } else {
          expandedEvidenceIds.delete(id);
          if (evidenceExpandAll) {
            evidenceExpandAll = false;
            updateEvidenceToolbarDynamic();
          }
        }
        if (card) card.classList.toggle("is-expanded", nowOpen);
        if (box) box.classList.toggle("open", nowOpen);
        btn.setAttribute("aria-expanded", String(nowOpen));
        btn.textContent = nowOpen ? "▴ Згорнути" : "▾ Детальніше";
      });
    });
  }

  function renderEvidenceSection() {
    ensureEvidenceToolbar();
    renderEvidenceFilters();
    renderEvidenceGrid();
  }

  function renderNotebook() {
    syncNotebookBackButton();

    // 1. Докази
    renderEvidenceSection();

    // 2. Дошка з червоними нитками
    if (state.activeSubtab === "board") {
      renderDetectiveBoard();
    }

    // 3. Хронологія
    const tlEl = document.getElementById("timeline-list");
    const nightTimelineHtml = DATA.timeline
      .map((item) => {
        const unlocked =
          item.requires.some((id) => hasEvidence(id)) &&
          (!item.requiresBreak || Boolean(state.brokenConfrontations[item.requiresBreak]));
        return `
          <div class="timeline-node ${unlocked ? (item.alert ? "alert" : "") : "locked"}">
            <div class="timeline-time">${escapeHtml(item.time)}</div>
            <div>${unlocked ? escapeHtml(item.text) : "??? — Подія ще не підтверджена доказами"}</div>
          </div>
        `;
      })
      .join("");

    const activeTwists = getActiveStoryEvents();
    const twistsTimelineHtml = activeTwists.length
      ? `
        <div class="timeline-section-divider">⚡ ПОВОРОТИ ПІД ЧАС ТВОГО РОЗСЛІДУВАННЯ (${activeTwists.length} / ${getStoryEventsList().length})</div>
        ${activeTwists
          .map(
            (ev) => `
            <button class="timeline-node twist-node ${ev.tone || "amber"}" data-replay-twist="${ev.id}" type="button">
              <div class="timeline-time">${ev.icon} ${escapeHtml(ev.shortTitle)}</div>
              <div class="timeline-twist-body">
                <span>${escapeHtml(ev.timelineText)}</span>
                <small class="timeline-replay-hint">Перечитати повідомлення →</small>
              </div>
            </button>
          `
          )
          .join("")}
      `
      : "";

    tlEl.innerHTML = nightTimelineHtml + twistsTimelineHtml;
    tlEl.querySelectorAll("[data-replay-twist]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ev = getStoryEventById(btn.dataset.replayTwist);
        const meta = state.triggeredEventMeta && state.triggeredEventMeta[btn.dataset.replayTwist];
        if (ev) {
          SFX.pinKey();
          openStoryEventModal(ev, meta ? meta.evidenceId : null, true);
        }
      });
    });

    // 4. Власні нотатки
    const notesArea = document.getElementById("player-notes");
    if (notesArea.value !== state.playerNotes) {
      notesArea.value = state.playerNotes;
    }

    // 5. Форма вердикту
    renderVerdictForm();
  }

  function renderDetectiveBoard() {
    const statusEl = document.getElementById("board-status-bar");
    const gridEl = document.getElementById("board-grid");
    const foundLinks = state.boardLinksFound;

    const selEv = selectedBoardNode ? DATA.evidence[selectedBoardNode] : null;
    statusEl.innerHTML = `
      <div>
        ${
          selEv
            ? `🧵 Обрано: <strong>${selEv.icon} ${escapeHtml(selEv.short)}</strong> — тепер натисни на другий доказ, який утворює з ним пару або суперечність!`
            : `🧵 Натискай на дві пов’язані картки доказів, щоб натягнути між ними <strong>червону нитку</strong> й підтвердити дедукцію.`
        }
      </div>
      <div><strong style="color:var(--amber);">Зв’язків: ${foundLinks.length} / ${DATA.board.links.length}</strong></div>
    `;

    const linkedNodeIds = new Set();
    DATA.board.links.forEach((lk) => {
      if (foundLinks.includes(lk.id)) {
        lk.pair.forEach((id) => linkedNodeIds.add(id));
      }
    });

    gridEl.innerHTML = DATA.board.nodes
      .map((node) => {
        const unlocked = hasEvidence(node.id);
        const ev = DATA.evidence[node.id];
        const isSel = selectedBoardNode === node.id;
        const isLinked = linkedNodeIds.has(node.id);

        if (!unlocked) {
          return `
            <div class="board-card locked" data-node="${node.id}">
              <span class="board-pin"></span>
              <div class="board-card-ico">🔒</div>
              <div class="board-card-title">Невідомий доказ</div>
              <div class="board-card-sub">Шукай у розділі: ${escapeHtml(node.hintWhere)}</div>
            </div>
          `;
        }
        return `
          <button class="board-card ${isSel ? "selected" : ""} ${isLinked ? "linked" : ""}" data-node="${node.id}" data-cat="${ev.category}" type="button">
            <span class="board-pin" data-pin="${node.id}"></span>
            <div class="board-card-top">
              <span class="board-card-ico">${ev.icon}</span>
              <span class="board-card-num">№ ${getEvidenceNumber(node.id)}</span>
            </div>
            <div class="board-card-title">${escapeHtml(ev.short)}</div>
            <div class="board-card-sub">${escapeHtml(ev.categoryLabel)}</div>
          </button>
        `;
      })
      .join("");

    gridEl.querySelectorAll("button.board-card").forEach((card) => {
      card.addEventListener("click", () => handleBoardCardClick(card.dataset.node));
    });

    // Відображаємо знайдені дедукції
    const dedEl = document.getElementById("board-deductions");
    const activeLinks = DATA.board.links.filter((lk) => foundLinks.includes(lk.id));
    dedEl.innerHTML = activeLinks.length
      ? activeLinks
          .map(
            (lk) => `
          <div class="deduction-card">
            <strong>🧵 ${escapeHtml(lk.title)}</strong>
            <p>${escapeHtml(lk.conclusion)}</p>
          </div>
        `
          )
          .join("")
      : `<div class="muted" style="font-size:0.86rem;">Поки не протягнуто жодної червоної нитки. Збери докази й з’єднай першу пару фактів!</div>`;

    requestAnimationFrame(drawBoardStrings);
  }

  function handleBoardCardClick(nodeId) {
    if (!selectedBoardNode) {
      SFX.pinKey();
      selectedBoardNode = nodeId;
      renderDetectiveBoard();
      return;
    }
    if (selectedBoardNode === nodeId) {
      selectedBoardNode = null;
      renderDetectiveBoard();
      return;
    }

    const a = selectedBoardNode;
    const b = nodeId;
    const match = DATA.board.links.find(
      (lk) => (lk.pair[0] === a && lk.pair[1] === b) || (lk.pair[0] === b && lk.pair[1] === a)
    );

    selectedBoardNode = null;
    if (match) {
      if (!state.boardLinksFound.includes(match.id)) {
        state.boardLinksFound.push(match.id);
        saveState();
        updateCounters();
        SFX.threadConnect();
        showToast("ЗВ’ЯЗОК ПІДТВЕРДЖЕНО!", `🧵 ${match.title}`);
      } else {
        showToast("ДОШКА ЗВ’ЯЗКІВ", "Ця червона нитка вже натягнута!");
      }
    } else {
      SFX.forensicMiss();
      showToast("НЕМАЄ ПРЯМОГО ЗВ’ЯЗКУ", "Ці два докази напряму не утворюють пару — спробуй інше поєднання.");
    }
    renderDetectiveBoard();
  }

  function drawBoardStrings() {
    const wrap = document.getElementById("corkboard-wrap");
    const svg = document.getElementById("board-svg");
    if (!wrap || !svg || wrap.offsetParent === null) return;

    const wrapRect = wrap.getBoundingClientRect();
    svg.setAttribute("viewBox", `0 0 ${wrapRect.width} ${wrapRect.height}`);
    svg.innerHTML = "";

    DATA.board.links.forEach((lk) => {
      if (!state.boardLinksFound.includes(lk.id)) return;
      const pinA = wrap.querySelector(`[data-pin="${lk.pair[0]}"]`);
      const pinB = wrap.querySelector(`[data-pin="${lk.pair[1]}"]`);
      if (!pinA || !pinB) return;

      const rA = pinA.getBoundingClientRect();
      const rB = pinB.getBoundingClientRect();
      const x1 = rA.left + rA.width / 2 - wrapRect.left;
      const y1 = rA.top + rA.height / 2 - wrapRect.top;
      const x2 = rB.left + rB.width / 2 - wrapRect.left;
      const y2 = rB.top + rB.height / 2 - wrapRect.top;

      // Природне провисання червоної нитки
      const cx = (x1 + x2) / 2;
      const cy = (y1 + y2) / 2 + 26;

      const shadow = document.createElementNS("http://www.w3.org/2000/svg", "path");
      shadow.setAttribute("d", `M ${x1} ${y1 + 3} Q ${cx} ${cy + 5} ${x2} ${y2 + 3}`);
      shadow.setAttribute("stroke", "rgba(0,0,0,0.55)");
      shadow.setAttribute("stroke-width", "4");
      shadow.setAttribute("fill", "none");
      svg.appendChild(shadow);

      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`);
      path.setAttribute("stroke", "#e04848");
      path.setAttribute("stroke-width", "2.6");
      path.setAttribute("stroke-linecap", "round");
      path.setAttribute("fill", "none");
      svg.appendChild(path);
    });
  }

  function renderVerdictForm() {
    const wrap = document.getElementById("verdict-form-wrap");
    const count = state.collectedEvidence.length;
    const totalEv = Object.keys(DATA.evidence).length;
    const activeTwists = getActiveStoryEvents();
    const totalTwists = getStoryEventsList().length;
    const styleInfo = getInvestigationStyle(activeTwists);
    const canSeeRecon = state.solvedTrueEnding || (state.unlockedEndings || []).includes("true_ending");
    const warn =
      count < 12
        ? `<div class="verdict-warn">⚠️ У тебе поки зібрано <strong>${count} із ${totalEv}</strong> доказів. Ти можеш висунути звинувачення вже зараз, але ризикуєш пропустити вирішальний поворот!</div>`
        : `<div class="verdict-warn" style="background:var(--green-soft); border-color:rgba(62,207,142,0.4); color:#b8f5d8;">✓ Зібрано <strong>${count} із ${totalEv}</strong> доказів · Червоних ниток: <strong>${state.boardLinksFound.length} / ${DATA.board.links.length}</strong>. Ти готова скласти повну картину ночі 14 листопада!</div>`;

    const twistsSummaryHtml =
      activeTwists.length === 0
        ? `<span>${styleInfo.icon} Хід справи: <strong>${escapeHtml(styleInfo.label)}</strong> <span class="muted">(0 / ${totalTwists} поворотів · без витоків)</span></span>`
        : `
          <div class="verdict-twists-wrap">
            <span>⚡ Живі повороти в цій справі: <strong>${activeTwists.length} / ${totalTwists}</strong></span>
            <div class="verdict-twist-chips">
              ${activeTwists
                .map(
                  (ev) =>
                    `<button class="verdict-twist-chip ${ev.tone || "amber"}" data-verdict-twist="${ev.id}" type="button">${ev.icon} ${escapeHtml(ev.shortTitle)}</button>`
                )
                .join("")}
            </div>
          </div>
        `;

    wrap.innerHTML = `
      <span class="eyebrow">ФІНАЛЬНЕ ВИКРИТТЯ · ПОТРІБНІ ТОЧНІ ВИСНОВКИ</span>
      <h3 style="font-family:var(--font-serif); font-size:1.5rem; margin-bottom:14px;">Подай остаточний звіт слідчому</h3>
      <div class="endings-badge-row">
        ${twistsSummaryHtml}
        ${
          canSeeRecon
            ? `<button id="verdict-recon-btn" class="btn btn-amber btn-sm" type="button">🎬 Повний розбір ночі 14 листопада</button>`
            : `<span class="muted" style="font-size:0.78rem;">Повний розбір ночі відкриється після істинного фіналу</span>`
        }
      </div>
      ${warn}
      ${DATA.verdict.questions
        .map(
          (q) => `
          <div class="verdict-q">
            <div class="verdict-q-label">${escapeHtml(q.label)}</div>
            <div class="verdict-options">
              ${q.options
                .map((opt) => {
                  const checked = state.verdictDraft[q.id] === opt.value;
                  return `
                    <label class="verdict-radio ${checked ? "selected" : ""}">
                      <input type="radio" name="vq_${q.id}" value="${opt.value}" ${checked ? "checked" : ""} />
                      <span>${escapeHtml(opt.label)}</span>
                    </label>
                  `;
                })
                .join("")}
            </div>
          </div>
        `
        )
        .join("")}
      <button id="submit-verdict-btn" class="btn btn-primary btn-lg" type="button">
        ⚖️ Оголосити вердикт
      </button>
    `;

    const reconBtn = wrap.querySelector("#verdict-recon-btn");
    if (reconBtn) {
      reconBtn.addEventListener("click", openReconstructionModal);
    }

    wrap.querySelectorAll("[data-verdict-twist]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ev = getStoryEventById(btn.dataset.verdictTwist);
        const meta = state.triggeredEventMeta && state.triggeredEventMeta[btn.dataset.verdictTwist];
        if (ev) {
          SFX.pinKey();
          openStoryEventModal(ev, meta ? meta.evidenceId : null, true);
        }
      });
    });

    wrap.querySelectorAll('input[type="radio"]').forEach((inp) => {
      inp.addEventListener("change", () => {
        SFX.pinKey();
        const qid = inp.name.replace("vq_", "");
        state.verdictDraft[qid] = inp.value;
        saveState();
        renderVerdictForm();
      });
    });

    wrap.querySelector("#submit-verdict-btn").addEventListener("click", evaluateVerdict);
  }

  function openReconstructionModal() {
    SFX.pinKey();
    const modal = document.getElementById("reconstruction-modal");
    const body = document.getElementById("recon-body");
    body.innerHTML = (DATA.fullReconstruction || [])
      .map(
        (step) => `
        <div class="recon-item">
          <div class="recon-time">${escapeHtml(step.time)}</div>
          <div class="recon-title">${escapeHtml(step.title)}</div>
          <div class="recon-text">${escapeHtml(step.text)}</div>
        </div>
      `
      )
      .join("");
    modal.classList.remove("hidden");
  }

  function drawRoundedRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function drawDetectiveShareCard(canvas, payload) {
    if (!canvas) return;
    const W = 1200;
    const H = 675;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const accent =
      payload.tone === "success"
        ? "#3ecf8e"
        : payload.tone === "warning"
          ? "#e6aa3e"
          : "#e05252";
    const accentSoft =
      payload.tone === "success"
        ? "rgba(62, 207, 142, 0.16)"
        : payload.tone === "warning"
          ? "rgba(230, 170, 62, 0.18)"
          : "rgba(224, 82, 82, 0.18)";

    // 1. Фон: глибокий нео-нуар градієнт
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#080c14");
    bg.addColorStop(0.55, "#0f1728");
    bg.addColorStop(1, "#070a11");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 2. Атмосферні плями світла
    const glow1 = ctx.createRadialGradient(180, 120, 20, 180, 120, 420);
    glow1.addColorStop(0, "rgba(230, 170, 62, 0.14)");
    glow1.addColorStop(1, "rgba(230, 170, 62, 0)");
    ctx.fillStyle = glow1;
    ctx.fillRect(0, 0, W, H);

    const glow2 = ctx.createRadialGradient(1020, 560, 20, 1020, 560, 440);
    glow2.addColorStop(0, accentSoft);
    glow2.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow2;
    ctx.fillRect(0, 0, W, H);

    // 3. Тактична сітка
    ctx.strokeStyle = "rgba(148, 178, 224, 0.055)";
    ctx.lineWidth = 1;
    for (let x = 40; x < W; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 40; y < H; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // 4. Зовнішня рамка досьє
    drawRoundedRectPath(ctx, 28, 28, W - 56, H - 56, 22);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.11)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    drawRoundedRectPath(ctx, 36, 36, W - 72, H - 72, 16);
    ctx.strokeStyle = "rgba(230, 170, 62, 0.22)";
    ctx.lineWidth = 1;
    ctx.stroke();

    // 5. Верхній рядок: бренд + статус без спойлерів
    ctx.fillStyle = "#e6aa3e";
    ctx.font = '600 18px "JetBrains Mono", monospace';
    ctx.fillText("СЛІД · СПРАВА № 01 · КАРТКА ДЕТЕКТИВА", 68, 86);

    drawRoundedRectPath(ctx, W - 266, 62, 198, 34, 17);
    ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
    ctx.stroke();
    ctx.fillStyle = "#cbd5e6";
    ctx.font = '600 14px "JetBrains Mono", monospace';
    ctx.textAlign = "center";
    ctx.fillText("БЕЗ СПОЙЛЕРІВ", W - 167, 84);
    ctx.textAlign = "left";

    // 6. Заголовок і назва фіналу
    ctx.fillStyle = "#f4f6fb";
    ctx.font = '700 62px "Playfair Display", Georgia, serif';
    ctx.fillText("Квартира № 404", 68, 166);

    ctx.fillStyle = accent;
    ctx.font = '600 24px "Inter", system-ui, sans-serif';
    ctx.fillText(`${payload.endingTitle}  ·  ${payload.rankLabel}`, 68, 210);

    if (payload.styleLineShort) {
      ctx.fillStyle = "#9fb0cb";
      ctx.font = '500 19px "Inter", system-ui, sans-serif';
      ctx.fillText(payload.styleLineShort, 68, 244);
    }

    // 7. Повернутий штамп-печатка справа
    ctx.save();
    ctx.translate(970, 178);
    ctx.rotate(-0.14);
    drawRoundedRectPath(ctx, -142, -52, 284, 104, 14);
    ctx.fillStyle = accentSoft;
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3.5;
    ctx.stroke();

    drawRoundedRectPath(ctx, -133, -43, 266, 86, 9);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = accent;
    ctx.textAlign = "center";
    ctx.font = '700 24px "JetBrains Mono", monospace';
    const stampTop =
      payload.endingKey === "true_ending"
        ? "СПРАВУ ЗАКРИТО"
        : payload.endingKey === "partial_truth"
          ? "НАПІВПРАВДА"
          : "ХИБНИЙ СЛІД";
    ctx.fillText(stampTop, 0, -4);
    ctx.font = '600 18px "JetBrains Mono", monospace';
    ctx.fillStyle = "#f4f6fb";
    ctx.fillText(`${payload.score} / ${payload.totalQs} ТОЧНІСТЬ`, 0, 26);
    ctx.restore();
    ctx.textAlign = "left";

    // 8. 5 індикаторів вердикту (без спойлерів)
    ctx.fillStyle = "#8a9ab5";
    ctx.font = '600 14px "JetBrains Mono", monospace';
    ctx.fillText("ВЕРДИКТ (5 ВИСНОВКІВ)", 68, 294);

    payload.checks.forEach((ok, idx) => {
      const bx = 68 + idx * 54;
      const by = 308;
      drawRoundedRectPath(ctx, bx, by, 44, 44, 10);
      ctx.fillStyle = ok ? "rgba(62, 207, 142, 0.22)" : "rgba(224, 82, 82, 0.22)";
      ctx.fill();
      ctx.strokeStyle = ok ? "#3ecf8e" : "#e05252";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = ok ? "#a6f4cf" : "#ffb4b4";
      ctx.font = '700 20px "JetBrains Mono", monospace';
      ctx.textAlign = "center";
      ctx.fillText(ok ? "✓" : "✕", bx + 22, by + 29);
    });
    ctx.textAlign = "left";

    // 9. Сітка статистики (6 плашок, 3x2)
    const stats = [
      { label: "ЧАС РОЗСЛІДУВАННЯ", value: payload.timeStr },
      { label: "ДОКАЗИ", value: `${payload.evFound} / ${payload.evTotal}` },
      { label: "ЧЕРВОНІ НИТКИ", value: `${payload.linksFound} / ${payload.linksTotal}` },
      { label: "ВИКРИТТЯ НА ДОПИТАХ", value: `${payload.breaksFound} / 9` },
      { label: "ЖИВІ ПОВОРОТИ", value: `${payload.twistsFound} / ${payload.twistsTotal}` },
      { label: "ПІДКАЗКИ", value: String(payload.hintsUsed) }
    ];

    const gridStartX = 68;
    const gridStartY = 382;
    const cellW = 340;
    const cellH = 88;
    const gapX = 22;
    const gapY = 18;

    stats.forEach((st, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const cx = gridStartX + col * (cellW + gapX);
      const cy = gridStartY + row * (cellH + gapY);

      drawRoundedRectPath(ctx, cx, cy, cellW, cellH, 14);
      ctx.fillStyle = "rgba(255, 255, 255, 0.042)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.09)";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = "#8a9ab5";
      ctx.font = '600 13px "JetBrains Mono", monospace';
      ctx.fillText(st.label, cx + 20, cy + 32);

      ctx.fillStyle = "#f4f6fb";
      ctx.font = '700 28px "Inter", system-ui, sans-serif';
      ctx.fillText(st.value, cx + 20, cy + 68);
    });

    // 10. Червона детективна нитка й футер
    ctx.beginPath();
    ctx.moveTo(68, 594);
    ctx.quadraticCurveTo(600, 610, W - 68, 594);
    ctx.strokeStyle = "rgba(224, 72, 72, 0.72)";
    ctx.lineWidth = 2.4;
    ctx.stroke();

    [68, W - 68].forEach((px) => {
      ctx.beginPath();
      ctx.arc(px, 594, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = "#e04848";
      ctx.fill();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    });

    ctx.fillStyle = "#9fb0cb";
    ctx.font = '500 16px "JetBrains Mono", monospace';
    ctx.fillText("annamudra.github.io/kvartyra-404", 68, 628);

    ctx.textAlign = "right";
    ctx.fillStyle = "#e6aa3e";
    ctx.font = '600 16px "Inter", system-ui, sans-serif';
    ctx.fillText("Спробуй розкрити справу за один вечір →", W - 68, 628);
    ctx.textAlign = "left";
  }

  function evaluateVerdict() {
    if (flushPendingStoryEvents()) return;

    const ans = state.verdictDraft;
    const qs = DATA.verdict.questions;
    const totalQs = qs.length;
    const totalEv = Object.keys(DATA.evidence).length;
    const missing = qs.filter((q) => !ans[q.id]);
    if (missing.length > 0) {
      SFX.pinError();
      showToast("НЕПОВНИЙ ЗВІТ", `Обери відповідь на всі ${totalQs} запитань вердикту.`);
      return;
    }

    const c = DATA.verdict.correct;
    const checks = qs.map((q) => ans[q.id] === c[q.id]);
    const score = checks.filter(Boolean).length;

    let endingKey = "wrong_villain";
    let rankLabel = "Ранг C";
    if (ans.culprit === "nobody") {
      endingKey = "police_version";
      rankLabel = "Закрита справа";
    } else if (ans.culprit === "daryna") {
      endingKey = "red_coat_trap";
      rankLabel = "Пастка";
    } else if (score === totalQs) {
      endingKey = "true_ending";
      rankLabel = state.hintsUsed === 0 ? "Ранг S+ (Без підказок!)" : "Ранг S";
      state.solvedTrueEnding = true;
      SFX.verdictSuccess();
    } else if (ans.culprit === c.culprit) {
      endingKey = "partial_truth";
      rankLabel = "Ранг B";
    }

    if (!Array.isArray(state.unlockedEndings)) state.unlockedEndings = [];
    if (!state.unlockedEndings.includes(endingKey)) {
      state.unlockedEndings.push(endingKey);
    }
    saveState();

    if (endingKey !== "true_ending") SFX.contradictionBoom();

    const ending = DATA.endings[endingKey];
    const activeTwists = getActiveStoryEvents();
    const totalTwists = getStoryEventsList().length;
    const styleInfo = getInvestigationStyle(activeTwists);
    const squares = checks.map((ok) => (ok ? "🟩" : "🟥")).join("");
    const canSeeRecon = endingKey === "true_ending" || state.unlockedEndings.includes("true_ending");
    const styleLine =
      endingKey === "true_ending"
        ? `⚡ Стиль: ${styleInfo.icon} ${styleInfo.label} · Повороти: ${activeTwists.length}/${totalTwists}`
        : `⚡ Повороти справи: ${activeTwists.length}/${totalTwists}`;
    const shareText = [
      `🕵️‍♀️ Справа «Квартира № 404»`,
      `🏆 Результат: ${rankLabel} (${score}/${totalQs}) ${squares}`,
      styleLine,
      `⏱️ Час: ${formatTime(state.elapsedSeconds)} · 💡 Підказок: ${state.hintsUsed}`,
      `🔎 Докази: ${state.collectedEvidence.length}/${totalEv} · 🧵 Нитки: ${state.boardLinksFound.length}/${DATA.board.links.length} · ⚡ Викриття: ${Object.keys(state.brokenConfrontations).length}/9`,
      `Без спойлерів — спробуй розкрити справу теж:`,
      `https://annamudra.github.io/kvartyra-404/`
    ].join("\n");

    const dynamicConsequencesHtml =
      endingKey === "true_ending"
        ? activeTwists.length === 0
          ? `
            <div class="ending-consequences quiet">
              <div class="ending-cons-head">${styleInfo.icon} СТИЛЬ РОЗКРИТТЯ: ${escapeHtml(styleInfo.label.toUpperCase())}</div>
              <p>${escapeHtml(DATA.quietOperationEpilogue || "")}</p>
            </div>
          `
          : `
            <div class="ending-consequences">
              <div class="ending-cons-head">⚡ НАСЛІДКИ ТВОЇХ РІШЕНЬ ПІД ЧАС РОЗСЛІДУВАННЯ (${activeTwists.length} / ${totalTwists})</div>
              <ul class="ending-cons-list">
                ${activeTwists
                  .map(
                    (ev) => `
                    <li>
                      <strong>${ev.icon} ${escapeHtml(ev.shortTitle)}:</strong>
                      ${escapeHtml(ev.epilogue)}
                    </li>
                  `
                  )
                  .join("")}
              </ul>
            </div>
          `
        : "";

    const modal = document.getElementById("ending-modal");
    const content = document.getElementById("ending-content");

    content.innerHTML = `
      <div class="ending-badges-row">
        <span class="ending-badge ${ending.tone}">${escapeHtml(ending.badge)}</span>
        ${
          endingKey === "true_ending"
            ? `<span class="ending-badge style-pill ${styleInfo.tone}">${styleInfo.icon} ${escapeHtml(styleInfo.label)}</span>`
            : ""
        }
      </div>
      <h2 id="ending-title" class="ending-title">${escapeHtml(ending.title)}</h2>
      <p class="ending-lead">${escapeHtml(ending.lead)}</p>
      <div class="ending-story">
        ${ending.story.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}
      </div>
      ${dynamicConsequencesHtml}
      <div class="ending-score">
        <div>Точність: <strong>${score} / ${totalQs}</strong></div>
        <div>Час: <strong>${formatTime(state.elapsedSeconds)}</strong></div>
        <div>Підказок: <strong>${state.hintsUsed}</strong></div>
        <div>Докази: <strong>${state.collectedEvidence.length} / ${totalEv}</strong></div>
        <div>Нитки: <strong>${state.boardLinksFound.length} / ${DATA.board.links.length}</strong></div>
        <div>Повороти: <strong>${activeTwists.length} / ${totalTwists}</strong></div>
      </div>
      <div class="share-card-box">
        <div class="eyebrow" style="margin-bottom:8px;">КАРТКА ДЕТЕКТИВА (БЕЗ СПОЙЛЕРІВ)</div>
        <div class="share-canvas-wrap">
          <canvas id="share-card-canvas" class="share-card-canvas" aria-label="Картка результату справи Квартира 404 без спойлерів"></canvas>
        </div>
        <div class="share-card-actions">
          <button id="download-share-btn" class="btn btn-amber btn-sm" type="button">🖼️ Завантажити картку (PNG)</button>
          <button id="native-share-btn" class="btn btn-primary btn-sm hidden" type="button">📤 Поділитися карткою</button>
          <button id="copy-share-btn" class="btn btn-secondary btn-sm" type="button">📋 Скопіювати текст</button>
        </div>
        <details class="share-text-details">
          <summary>Показати текстову версію для месенджерів</summary>
          <pre class="share-card-pre">${escapeHtml(shareText)}</pre>
        </details>
      </div>
      <div class="ending-actions">
        ${
          canSeeRecon
            ? `<button id="ending-recon-btn" class="btn btn-amber" type="button">🎬 Повний розбір ночі 14 листопада</button>`
            : ""
        }
        ${
          endingKey !== "true_ending"
            ? `<button id="ending-back-btn" class="btn btn-primary" type="button">🔎 Повернутися до розслідування</button>`
            : `<button id="ending-close-btn" class="btn btn-primary" type="button">✓ Закрити й оглянути матеріали</button>`
        }
        <button id="ending-restart-btn" class="btn btn-secondary" type="button">↺ Пройти справу спочатку</button>
      </div>
    `;

    modal.classList.remove("hidden");
    renderVerdictForm();

    const shareCanvas = document.getElementById("share-card-canvas");
    const cardPayload = {
      endingKey,
      endingTitle: ending.title,
      tone: ending.tone,
      rankLabel,
      styleLineShort:
        endingKey === "true_ending"
          ? `Стиль розкриття: ${styleInfo.label}`
          : `Відкрито живих поворотів: ${activeTwists.length} із ${totalTwists}`,
      score,
      totalQs,
      checks,
      timeStr: formatTime(state.elapsedSeconds),
      evFound: state.collectedEvidence.length,
      evTotal: totalEv,
      linksFound: state.boardLinksFound.length,
      linksTotal: DATA.board.links.length,
      breaksFound: Object.keys(state.brokenConfrontations).length,
      twistsFound: activeTwists.length,
      twistsTotal: totalTwists,
      hintsUsed: state.hintsUsed
    };
    drawDetectiveShareCard(shareCanvas, cardPayload);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => drawDetectiveShareCard(shareCanvas, cardPayload)).catch(() => {});
    }

    const downloadBtn = document.getElementById("download-share-btn");
    if (downloadBtn && shareCanvas) {
      downloadBtn.addEventListener("click", () => {
        SFX.pinKey();
        try {
          const link = document.createElement("a");
          link.download = `kvartyra-404-${endingKey}.png`;
          link.href = shareCanvas.toDataURL("image/png");
          link.click();
          showToast("КАРТКУ ЗБЕРЕЖЕНО", "Файл PNG без спойлерів готовий до публікації.");
        } catch {
          showToast("ЕКСПОРТ", "Не вдалося зберегти PNG — скористайся текстовою версією.");
        }
      });
    }

    const nativeShareBtn = document.getElementById("native-share-btn");
    if (nativeShareBtn && shareCanvas && navigator.share && typeof File !== "undefined") {
      nativeShareBtn.classList.remove("hidden");
      nativeShareBtn.addEventListener("click", () => {
        SFX.pinKey();
        shareCanvas.toBlob(async (blob) => {
          try {
            if (blob) {
              const file = new File([blob], `kvartyra-404-${endingKey}.png`, { type: "image/png" });
              if (!navigator.canShare || navigator.canShare({ files: [file] })) {
                await navigator.share({
                  title: "Квартира № 404 — Результат розслідування",
                  text: shareText,
                  files: [file]
                });
                return;
              }
            }
            await navigator.share({
              title: "Квартира № 404 — Результат розслідування",
              text: shareText
            });
          } catch (err) {
            if (err && err.name !== "AbortError") {
              showToast("ШЕРИНГ", "Спробуй завантажити PNG або скопіювати текст.");
            }
          }
        }, "image/png");
      });
    }

    document.getElementById("copy-share-btn").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(shareText);
        showToast("СКОПІЙОВАНО!", "Можеш сміливо скинути результат — спойлерів усередині немає.");
      } catch {
        showToast("РЕЗУЛЬТАТ", "Виділи текст картки вище, щоб скопіювати.");
      }
    });

    const reconBtn = document.getElementById("ending-recon-btn");
    if (reconBtn) {
      reconBtn.addEventListener("click", () => {
        modal.classList.add("hidden");
        openReconstructionModal();
      });
    }

    const backBtn = document.getElementById("ending-back-btn");
    if (backBtn) backBtn.addEventListener("click", () => modal.classList.add("hidden"));
    const closeBtn = document.getElementById("ending-close-btn");
    if (closeBtn) closeBtn.addEventListener("click", () => modal.classList.add("hidden"));
    document.getElementById("ending-restart-btn").addEventListener("click", () => {
      modal.classList.add("hidden");
      resetGame();
    });
  }

  // ==========================================================================
  // КАТАЛОГ СПРАВ ПЛАТФОРМИ «СЛІД»
  // ==========================================================================
  function openCatalog(canClose = true) {
    const overlay = document.getElementById("catalog-overlay");
    const closeBtn = document.getElementById("close-catalog-btn");
    closeBtn.classList.toggle("hidden", !canClose);
    renderCatalog();
    overlay.classList.remove("hidden");
  }

  function renderCatalog() {
    const grid = document.getElementById("catalog-grid");
    const totalTwists = getStoryEventsList().length;
    const discoveredTwists = (state.discoveredEventsEver || []).length;
    const canSeeRecon = state.solvedTrueEnding || (state.unlockedEndings || []).includes("true_ending");
    const primaryLabel = state.started ? "▶ Продовжити розслідування" : "🔑 Почати справу";

    grid.innerHTML = `
      <article class="case-card live-case">
        <div class="case-card-thumb">
          <img loading="lazy" decoding="async" src="assets/apartment-scene.jpg" alt="Квартира № 404" />
          <span class="case-status-pill live">ДОСТУПНА</span>
        </div>
        <div class="case-card-body">
          <div class="case-card-num">СПРАВА № 01 · КИЇВ</div>
          <h3>Квартира № 404</h3>
          <p class="case-card-desc">
            У ніч 14 листопада зникає журналістка Соломія Кравчук. Поліція вважає це від’їздом до Варшави, але в анонімній коробці — ключі від квартири та її резервний iPhone.
          </p>
          <div class="case-card-badges">
            <span class="case-mini-badge">⏱️ 20–40 хв</span>
            <span class="case-mini-badge">🔎 ${state.collectedEvidence.length} / ${Object.keys(DATA.evidence).length}</span>
            <span class="case-mini-badge gold" title="Живі сюжетні події, які відкриваються від твоїх рішень на допитах">⚡ Повороти: ${discoveredTwists} / ${totalTwists}</span>
            ${canSeeRecon ? `<span class="case-mini-badge green">✓ Розкрито</span>` : ""}
          </div>
          <div class="case-card-actions">
            <button id="catalog-play-404" class="btn btn-primary" type="button">${primaryLabel}</button>
            ${
              canSeeRecon
                ? `<button id="catalog-recon-404" class="btn btn-amber btn-sm" type="button">🎬 Повний розбір ночі</button>`
                : ""
            }
          </div>
        </div>
      </article>

      <article class="case-card coming-soon">
        <div class="case-card-thumb">
          <div class="case-teaser-art villa">
            <div class="case-teaser-ico">🏔️</div>
            <div class="case-teaser-loc">Карпати · Зимовий блекаут</div>
          </div>
          <span class="case-status-pill soon">НЕЗАБАРОМ</span>
        </div>
        <div class="case-card-body">
          <div class="case-card-num">СПРАВА № 02 · У РОЗРОБЦІ</div>
          <h3>Вілла на схилі</h3>
          <p class="case-card-desc">
            На закритому ретриті архітектурної студії під час заметілі зникає світло, а вранці засновника знаходять у замкненому кабінеті. Сім гостей, зламаний розумний замок і старі диктофонні записи.
          </p>
          <div class="case-card-badges">
            <span class="case-mini-badge">❄️ Закрита кімната</span>
            <span class="case-mini-badge">🎙️ Аудіощоденники</span>
          </div>
          <div class="case-card-actions">
            <button class="btn btn-secondary btn-sm" type="button" disabled style="opacity:0.6; cursor:default;">🔒 Справа готується</button>
          </div>
        </div>
      </article>

      <article class="case-card coming-soon">
        <div class="case-card-thumb">
          <div class="case-teaser-art silence">
            <div class="case-teaser-ico">🍷</div>
            <div class="case-teaser-loc">Львів · Висока кухня</div>
          </div>
          <span class="case-status-pill soon">НЕЗАБАРОМ</span>
        </div>
        <div class="case-card-body">
          <div class="case-card-num">СПРАВА № 03 · У РОЗРОБЦІ</div>
          <h3>Смак тиші</h3>
          <p class="case-card-desc">
            У ніч вручення гастрономічної премії зникає шеф-кухар культового ресторану, залишивши на кухні три версії дегустаційного меню, чек на рідкісну спецію та розбитий iPad.
          </p>
          <div class="case-card-badges">
            <span class="case-mini-badge">🕵️‍♀️ 5 підозрюваних</span>
            <span class="case-mini-badge">📱 Новий iPad-інтерфейс</span>
          </div>
          <div class="case-card-actions">
            <button class="btn btn-secondary btn-sm" type="button" disabled style="opacity:0.6; cursor:default;">🔒 Справа готується</button>
          </div>
        </div>
      </article>
    `;

    grid.querySelector("#catalog-play-404").addEventListener("click", () => {
      SFX.pinKey();
      document.getElementById("catalog-overlay").classList.add("hidden");
      if (!state.started) {
        document.getElementById("prologue-overlay").classList.remove("hidden");
      }
    });

    const reconBtn = grid.querySelector("#catalog-recon-404");
    if (reconBtn) {
      reconBtn.addEventListener("click", () => {
        document.getElementById("catalog-overlay").classList.add("hidden");
        openReconstructionModal();
      });
    }
  }

  // ==========================================================================
  // РОЗУМНА БЕЗСПОЙЛЕРНА ПІДКАЗКА
  // ==========================================================================
  function getDynamicHint() {
    if (state.activeTab === "phone" && !state.phonePasscodeUnlocked) {
      return {
        title: "Як розблокувати резервний iPhone?",
        text: "Зазирни у «🛏️ Спальню» квартири № 404: за книжками на полиці лишився стікер Соломії з підказкою щодо коду від резервного iPhone, а точну дату народження знайдеш у її закордонному паспорті в тумбочці або в «Поліцейському рапорті № 404/11» на столі в офісі детектива (формат ДДММ)."
      };
    }
    const allZones = getAllApartmentHotspots();
    if (state.inspectedZones.length < allZones.length) {
      const unfinished = getApartmentRooms()
        .filter((r) => r.hotspots.some((z) => !state.inspectedZones.includes(z.id)))
        .map((r) => `${r.icon} ${r.name}`);
      return {
        title: "Оглянь усі кімнати квартири № 404",
        text: `Ти оглянула ${state.inspectedZones.length} із ${allZones.length} точок у квартирі. Неперевірені місця ще є в кімнатах: ${unfinished.join(", ")}. Якщо застрягнеш — скористайся кнопкою «🔦 Ліхтарик» у потрібній кімнаті.`
      };
    }
    if (!state.phonePasscodeUnlocked) {
      return {
        title: "Розблокуй резервний iPhone Соломії",
        text: "Зайди в «🕵️ Офіс детектива» на карті Києва та візьми зі столу резервний iPhone. Згадай стікер зі схованки за книжками у спальні: код допуску — день і місяць народження Соломії (ДДММ), які є в її закордонному паспорті та «Поліцейському рапорті № 404/11» на столі в офісі."
      };
    }
    if (!hasEvidence("ev_chat_marko") || !hasEvidence("ev_chat_olena_sms") || !hasEvidence("ev_chat_daryna")) {
      return {
        title: "Уважно перечитай Повідомлення й прослухай голосові",
        text: "У «🕵️ Офісі детектива» візьми зі столу резервний iPhone → «Повідомлення» і зафіксуй ключові листування. Зверни увагу на дрібні деталі: адреси, перепустки та стиль звертання Соломії."
      };
    }
    if (!hasEvidence("ev_gallery_clues") || !hasEvidence("ev_smart_speaker")) {
      return {
        title: "Зазирни у «Фото» та додаток «Дім»",
        text: "У резервному iPhone є не лише переписки: у «Фото» зберігаються документи й технічне креслення, а в додатку «Дім» — точний час роботи Wi-Fi і колонки."
      };
    }
    if (!hasEvidence("ev_vault_1910")) {
      return {
        title: "Розблокуй першу захищену нотатку в iPhone",
        text: "У додатку «Нотатки» є замкнений файл про ЖК «Східний». Пароль — 4 цифри дати трагедії (ДДММ): знайдеш її в додатку «Календар» на цьому ж iPhone або на газетній вирізці на столі у квартирі."
      };
    }
    if (!hasEvidence("ev_vault_4827")) {
      return {
        title: "Розблокуй другу захищену нотатку в iPhone",
        text: "Для файлу «Телеметрія_Оригінал» у «Нотатках» потрібен 4-значний номер аварійного датчика фундаменту. Відкрий «Фото» на iPhone й збільш технічне креслення."
      };
    }
    if (!hasEvidence("ev_cctv_impostor")) {
      return {
        title: "Проведи експертизу кадру о 00:42",
        text: "Відкрий точку «📹 Камери ЖК» на карті Києва, вибери кадр 00:42 і клікни прямо по фігурі людини на фото, яка суперечить фактам про Соломію."
      };
    }
    if (!hasEvidence("ev_cctv_fake") || !hasEvidence("ev_parking_log")) {
      return {
        title: "Порівняй кадри під’їзду поруч",
        text: "У точці «📹 Камери ЖК» на карті натисни «⚖️ Порівняти 2 кадри поруч» і постав 21:40 та 22:14 (або 22:48). Потім повернися на кадр 22:14 і клікни прямо по аномалії на зображенні (та не забудь зафіксувати шлагбаум)."
      };
    }
    if (!hasEvidence("ev_olena_alibi")) {
      return {
        title: "Притисни Олену Савченко на допиті",
        text: "Олена має зріст 175 см — як фігура на камері о 00:42. Пред’яви їй на допиті аналіз кадру 00:42 або нестиковку стилю прощального SMS."
      };
    }
    if (!hasEvidence("ev_dvr_log")) {
      return {
        title: "Поговори з Романом Кривоносом із доказами в руках",
        text: "Кривоніс заперечує, що був біля дому. Пред’яви йому записку-погрозу з-під килимка, кадр 22:48 із камер під’їзду або журнал шлагбаума — колишній слідчий розкриє важливий технічний слід."
      };
    }
    if (!hasEvidence("ev_traffic_cam")) {
      return {
        title: "Простеж маршрут сірого седана після 22:21",
        text: "Сірий седан виїхав із паркінгу о 22:21, а Роман Кривоніс — колишній оперативник карного розшуку. Повернися до його допиту: там відкрилося нове питання про дорожні камери «Безпечного міста»."
      };
    }
    if (!state.brokenConfrontations["d_b2"]) {
      return {
        title: "Поклади на стіл Дарині знахідку з Нотаток",
        text: "Перейди до допиту Дарини Коваль і пред’яви їй розшифровану нотатку про «План В» або аналіз кадру 00:42 — на тебе чекає несподівана розмова."
      };
    }
    if (!state.brokenConfrontations["m_b3"]) {
      return {
        title: "Останній допит перед вердиктом",
        text: "Збери все докупи й поклади Марку Дорошу на стіл один із найважчих доказів: підроблений кадр 22:14, лог шлагбаума, журнал камер ЖК або розшифрований лог датчика."
      };
    }
    if (state.boardLinksFound.length < DATA.board.links.length) {
      return {
        title: "З’єднай червоні нитки на Дошці зв’язків",
        text: `Усі головні докази вже зібрано! Натисни «🧵 Дошка» вгорі (${state.boardLinksFound.length}/${DATA.board.links.length}) і поєднай парні факти, щоб закріпити повну картину перед вердиктом.`
      };
    }
    return {
      title: "Усі ключові докази й нитки зібрано!",
      text: "Перевір «Хронологію ночі» й сміливо переходь у «⚖️ Фінальний вердикт»!"
    };
  }

  function openHintModal() {
    state.hintsUsed += 1;
    saveState();
    const hint = getDynamicHint();
    document.getElementById("hint-content").innerHTML = `
      <div class="hint-callout">
        <strong style="display:block; margin-bottom:6px;">${escapeHtml(hint.title)}</strong>
        ${escapeHtml(hint.text)}
      </div>
      <p style="font-size:0.84rem;">Підказка підлаштовується під твій прогрес і ніколи не спойлерить фінал. Використано підказок: <strong>${state.hintsUsed}</strong>.</p>
      <button id="ok-hint-btn" class="btn btn-secondary" style="width:100%;" type="button">Зрозуміло, повертаюсь до справи</button>
    `;
    document.getElementById("hint-modal").classList.remove("hidden");
    document.getElementById("ok-hint-btn").addEventListener("click", () => {
      document.getElementById("hint-modal").classList.add("hidden");
    });
  }

  function resetGame() {
    stopVoicePlayback();
    cancelTypewriter();
    cancelMapTravel(true);
    const savedEndings = Array.isArray(state.unlockedEndings) ? [...state.unlockedEndings] : [];
    const savedDiscoveredEvents = Array.isArray(state.discoveredEventsEver) ? [...state.discoveredEventsEver] : [];
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem("kvartyra404_save_v1");
    state = defaultState();
    state.unlockedEndings = savedEndings;
    state.discoveredEventsEver = savedDiscoveredEvents;
    pinBuffer = "";
    lockPinBuffer = "";
    lockStep = "notifications";
    pendingLockApp = null;
    selectedBoardNode = null;
    selectedMapLocation = null;
    selectedOfficeItem = null;
    notebookReturnTab = null;
    evidenceSearchQuery = "";
    evidenceExpandAll = false;
    expandedEvidenceIds.clear();
    presentModalFilter = "all";
    saveState();
    updateCounters();
    document.getElementById("case-timer").textContent = "00:00";
    switchTab("map");
    document.getElementById("prologue-overlay").classList.remove("hidden");
    showToast("НОВА ГРА", "Справу «Квартира № 404» розпочато спочатку.");
  }

  // ==========================================================================
  // ІНІЦІАЛІЗАЦІЯ
  // ==========================================================================
  function init() {
    if (!state.started) {
      openCatalog(false);
    }

    const sfxBtn = document.getElementById("sfx-btn");
    sfxBtn.textContent = state.sfxEnabled ? "🔔" : "🔕";
    sfxBtn.classList.toggle("active-sound", state.sfxEnabled);
    sfxBtn.setAttribute("aria-pressed", String(state.sfxEnabled));

    document.getElementById("case-timer").textContent = formatTime(state.elapsedSeconds);
    setInterval(() => {
      const endOpen = !document.getElementById("ending-modal").classList.contains("hidden");
      if (state.started && !endOpen && !document.hidden) {
        state.elapsedSeconds += 1;
        document.getElementById("case-timer").textContent = formatTime(state.elapsedSeconds);
        if (state.elapsedSeconds % 10 === 0) saveState();
      }
    }, 1000);

    document.querySelectorAll(".js-enter-apartment").forEach((btn) => {
      btn.addEventListener("click", () => {
        SFX.pinUnlock();
        state.started = true;
        saveState();
        document.getElementById("prologue-overlay").classList.add("hidden");
      });
    });

    document.querySelectorAll(".nav-tab, .mobile-tab").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    document.querySelectorAll(".subtab-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchSubtab(btn.dataset.subtab));
    });

    const topbarMapBtn = document.getElementById("topbar-map-btn");
    if (topbarMapBtn) {
      topbarMapBtn.addEventListener("click", () => {
        SFX.pinKey();
        selectedMapLocation = state.detectiveLocation;
        switchTab("map");
      });
    }

    document.getElementById("evidence-pill-btn").addEventListener("click", () => {
      SFX.pinKey();
      switchTab("notebook");
      switchSubtab("evidence");
    });

    const boardPillBtn = document.getElementById("board-pill-btn");
    if (boardPillBtn) {
      boardPillBtn.addEventListener("click", () => {
        SFX.pinKey();
        switchTab("notebook");
        switchSubtab("board");
      });
    }

    document.getElementById("go-verdict-btn").addEventListener("click", () => {
      switchSubtab("verdict");
    });

    const notebookBackBtn = document.getElementById("notebook-back-btn");
    if (notebookBackBtn) {
      notebookBackBtn.addEventListener("click", () => {
        SFX.pinKey();
        const target = getNotebookBackTarget();
        if (target === "office") {
          selectedOfficeItem = null;
        }
        switchTab(target);
      });
    }

    document.getElementById("apartment-scene-wrap").addEventListener("click", handleSceneClick);
    document.getElementById("flashlight-btn").addEventListener("click", triggerFlashlightScan);
    document.getElementById("hint-btn").addEventListener("click", openHintModal);
    document.getElementById("sfx-btn").addEventListener("click", toggleSfx);
    document.getElementById("sound-btn").addEventListener("click", toggleRainSound);
    document.getElementById("reset-btn").addEventListener("click", () => {
      SFX.pinKey();
      const resetModal = document.getElementById("confirm-reset-modal");
      if (resetModal) resetModal.classList.remove("hidden");
    });

    const closeResetModal = () => {
      const resetModal = document.getElementById("confirm-reset-modal");
      if (resetModal) resetModal.classList.add("hidden");
    };
    const closeResetBtn = document.getElementById("close-reset-modal");
    if (closeResetBtn) closeResetBtn.addEventListener("click", closeResetModal);
    const cancelResetBtn = document.getElementById("cancel-reset-btn");
    if (cancelResetBtn) cancelResetBtn.addEventListener("click", closeResetModal);
    const confirmResetBtn = document.getElementById("confirm-reset-btn");
    if (confirmResetBtn) {
      confirmResetBtn.addEventListener("click", () => {
        closeResetModal();
        resetGame();
      });
    }

    document.getElementById("phone-home-btn").addEventListener("click", goPhoneHome);

    document.getElementById("toggle-compare-btn").addEventListener("click", () => {
      SFX.pinKey();
      state.compareMode = !state.compareMode;
      saveState();
      renderSurveillance();
    });

    document.getElementById("compare-left-select").addEventListener("change", (e) => {
      state.compareLeft = e.target.value;
      saveState();
      renderCctvCompare();
    });

    document.getElementById("compare-right-select").addEventListener("change", (e) => {
      state.compareRight = e.target.value;
      saveState();
      renderCctvCompare();
    });

    document.getElementById("log-parking-btn").addEventListener("click", () => {
      collectEvidence("ev_parking_log");
      renderSurveillance();
    });

    document.getElementById("open-catalog-btn").addEventListener("click", () => {
      SFX.pinKey();
      openCatalog(true);
    });
    document.getElementById("close-catalog-btn").addEventListener("click", () => {
      document.getElementById("catalog-overlay").classList.add("hidden");
    });

    document.getElementById("toggle-questions-btn").addEventListener("click", () => {
      SFX.pinKey();
      state.questionsCollapsed = !state.questionsCollapsed;
      saveState();
      renderInterrogations(false);
    });

    document.querySelectorAll(".js-back-to-map").forEach((btn) => {
      btn.addEventListener("click", () => {
        SFX.pinKey();
        selectedMapLocation = state.detectiveLocation;
        switchTab("map");
      });
    });

    document.querySelectorAll(".js-back-to-office").forEach((btn) => {
      btn.addEventListener("click", () => {
        SFX.pinKey();
        selectedOfficeItem = null;
        const officeFb = document.getElementById("office-feedback");
        if (officeFb) officeFb.textContent = "";
        switchTab("office");
      });
    });

    const officeSceneWrap = document.getElementById("office-scene-wrap");
    if (officeSceneWrap) {
      officeSceneWrap.addEventListener("click", handleOfficeSceneClick);
    }

    const backMapBtn = document.getElementById("interrogation-back-map-btn");
    if (backMapBtn) {
      backMapBtn.addEventListener("click", () => {
        SFX.pinKey();
        selectedMapLocation = state.activeSuspect;
        switchTab("map");
      });
    }

    const autoEnterToggle = document.getElementById("map-auto-enter-toggle");
    if (autoEnterToggle) {
      autoEnterToggle.addEventListener("change", (e) => {
        state.mapAutoEnter = e.target.checked;
        saveState();
        SFX.pinKey();
      });
    }

    const skipTravelBtn = document.getElementById("map-skip-travel-btn");
    if (skipTravelBtn) {
      skipTravelBtn.addEventListener("click", () => {
        if (mapTravelAnim && typeof mapTravelAnim.completeFn === "function") {
          mapTravelAnim.completeFn();
        }
      });
    }

    document.getElementById("close-recon-btn").addEventListener("click", () => {
      document.getElementById("reconstruction-modal").classList.add("hidden");
    });

    document.getElementById("dialogue-log").addEventListener("click", cancelTypewriter);
    document.getElementById("open-present-btn").addEventListener("click", openPresentModal);
    document.getElementById("close-present-modal").addEventListener("click", () => {
      document.getElementById("present-modal").classList.add("hidden");
    });
    document.getElementById("close-hint-modal").addEventListener("click", () => {
      document.getElementById("hint-modal").classList.add("hidden");
    });

    document.getElementById("close-lightbox-btn").addEventListener("click", () => {
      document.getElementById("lightbox-modal").classList.add("hidden");
    });
    document.getElementById("lightbox-zoom-btn").addEventListener("click", (e) => {
      const btn = e.currentTarget;
      const target = document.getElementById("lb-target");
      if (!target) return;
      const zoomed = btn.dataset.zoomed === "1";
      target.classList.toggle("zoomed", !zoomed);
      btn.dataset.zoomed = zoomed ? "0" : "1";
      btn.textContent = zoomed ? "🔍 Збільшити" : "🔎 Зменшити";
    });

    document.getElementById("player-notes").addEventListener("input", (e) => {
      state.playerNotes = e.target.value;
      saveState();
    });

    ["present-modal", "hint-modal", "lightbox-modal", "reconstruction-modal", "story-event-modal", "confirm-reset-modal"].forEach((id) => {
      const m = document.getElementById(id);
      if (!m) return;
      m.addEventListener("click", (e) => {
        if (e.target === m) {
          m.classList.add("hidden");
          if (id === "story-event-modal") {
            refreshActiveView();
            if (state.pendingStoryEvents && state.pendingStoryEvents.length > 0) {
              setTimeout(() => flushPendingStoryEvents(), 160);
            }
          }
        }
      });
    });

    const catOverlay = document.getElementById("catalog-overlay");
    catOverlay.addEventListener("click", (e) => {
      if (e.target === catOverlay && state.started) {
        catOverlay.classList.add("hidden");
      }
    });

    window.addEventListener("resize", () => {
      if (state.activeTab === "notebook" && state.activeSubtab === "board") {
        drawBoardStrings();
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        const storyWasOpen = !document.getElementById("story-event-modal").classList.contains("hidden");
        ["present-modal", "hint-modal", "lightbox-modal", "reconstruction-modal", "story-event-modal", "confirm-reset-modal"].forEach((id) => {
          const el = document.getElementById(id);
          if (el) el.classList.add("hidden");
        });
        if (storyWasOpen) {
          refreshActiveView();
          if (state.pendingStoryEvents && state.pendingStoryEvents.length > 0) {
            setTimeout(() => flushPendingStoryEvents(), 160);
          }
        }
        if (state.started) {
          document.getElementById("catalog-overlay").classList.add("hidden");
        }
        return;
      }

      // Підтримка введення коду iPhone та перемикання кімнат із клавіатури
      const activeTag = document.activeElement && document.activeElement.tagName;
      if (activeTag === "INPUT" || activeTag === "TEXTAREA" || activeTag === "SELECT") return;
      const anyModalOpen = [
        "present-modal",
        "hint-modal",
        "lightbox-modal",
        "reconstruction-modal",
        "story-event-modal",
        "confirm-reset-modal",
        "ending-modal",
        "prologue-overlay",
        "catalog-overlay"
      ].some((id) => {
        const el = document.getElementById(id);
        return el && !el.classList.contains("hidden");
      });
      if (!anyModalOpen && state.activeTab === "apartment") {
        if (e.key === "ArrowLeft") {
          stepRoom(-1);
          return;
        }
        if (e.key === "ArrowRight") {
          stepRoom(1);
          return;
        }
      }
      if (state.activeTab === "phone" && !state.phonePasscodeUnlocked && lockStep === "passcode") {
        if (/^[0-9]$/.test(e.key)) {
          handleLockPinKey(e.key);
        } else if (e.key === "Backspace") {
          handleLockPinKey("⌫");
        }
      }
    });

    updateCounters();
    switchTab(state.activeTab || "map");
  }

  init();
})();
