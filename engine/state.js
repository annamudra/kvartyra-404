// ============================================================================
// ПЛАТФОРМА «СЛІД» v4.0.0 — Керування станом, збереженнями, фігурантами й доказами
// ============================================================================

(function (SLID) {
  "use strict";

  const { ctx } = SLID;

  function getDefaultDiscoveredSuspects() {
    const data = ctx.data;
    if (!data) return [];
    if (data.cityMap && Array.isArray(data.cityMap.locations)) {
      const defaults = data.cityMap.locations
        .filter((loc) => loc.type === "suspect" && loc.discoveredByDefault && loc.suspectId)
        .map((loc) => loc.suspectId);
      if (defaults.length) return defaults;
    }
    const firstSuspect = Object.keys(data.suspects || {})[0];
    return firstSuspect ? [firstSuspect] : [];
  }

  function defaultState() {
    const data = ctx.data || {};
    const initialEvidence = Object.values(data.evidence || {})
      .filter((ev) => ev && ev.initial)
      .map((ev) => ev.id);
    const rooms = Array.isArray(data.apartmentRooms) ? data.apartmentRooms : [];
    const firstRoom = rooms[0] ? rooms[0].id : "living";
    const startLoc = (data.cityMap && data.cityMap.startLocation) || "office";
    const frames = (data.surveillance && data.surveillance.cctvFrames) || [];
    const firstCam = frames[0] ? frames[0].id : "";
    const secondCam = (frames[1] || frames[0]) ? (frames[1] || frames[0]).id : "";
    const defaultSuspects = getDefaultDiscoveredSuspects();

    const dialogueHistory = {};
    Object.values(data.suspects || {}).forEach((s) => {
      dialogueHistory[s.id] = [{ kind: "suspect", speaker: s.name, text: s.intro }];
    });

    return Object.assign(
      {
        started: false,
        activeTab: "map",
        activeSubtab: "evidence",
        evidenceFilter: "all",
        collectedEvidence: initialEvidence,
        unseenEvidence: [],
        activeRoom: firstRoom,
        detectiveLocation: startLoc,
        visitedLocations: [startLoc],
        mapAutoEnter: true,
        inspectedZones: [],
        selectedZone: null,
        phonePasscodeUnlocked: false,
        phoneView: "home",
        phoneSubId: null,
        callFilter: "all",
        callsViewed: false,
        unlockedNotes: [],
        openTranscripts: {},
        photoExifOpen: false,
        wineSamplesCollected: false,
        labTested: {},
        labActiveSample: "",
        labWrongAttempts: 0,
        noteLightRevealed: false,
        activeCctv: firstCam,
        compareMode: false,
        compareLeft: firstCam,
        compareRight: secondCam,
        activeSuspect: defaultSuspects[0] || "",
        discoveredSuspects: [...defaultSuspects],
        newlyDiscoveredSuspects: [],
        openedChats: [],
        questionsCollapsed: false,
        askedQuestions: {},
        brokenConfrontations: {},
        presentedTo: {},
        dialogueHistory,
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
      },
      data.initialStateExtras || {}
    );
  }

  function getStorageKey() {
    return (ctx.data && ctx.data.meta && ctx.data.meta.storageKey) || "slid_save_default";
  }

  function getLegacyStorageKeys() {
    return (ctx.data && ctx.data.meta && Array.isArray(ctx.data.meta.legacyStorageKeys))
      ? ctx.data.meta.legacyStorageKeys
      : [];
  }

  function loadState() {
    const data = ctx.data;
    if (!data) return defaultState();
    try {
      const primaryKey = getStorageKey();
      let raw = localStorage.getItem(primaryKey);
      if (!raw) {
        for (const legacyKey of getLegacyStorageKeys()) {
          raw = localStorage.getItem(legacyKey);
          if (raw) break;
        }
      }
      if (!raw) return defaultState();

      const parsed = JSON.parse(raw);
      const base = defaultState();
      const merged = Object.assign({}, base, parsed);

      // Гарантуємо збереження стартових реплік усіх підозрюваних, якщо в сейві бракує ключа
      merged.dialogueHistory = Object.assign({}, base.dialogueHistory, parsed.dialogueHistory || {});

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

      const startLoc = (data.cityMap && data.cityMap.startLocation) || "office";
      if (!Array.isArray(merged.visitedLocations) || !merged.visitedLocations.length) {
        merged.visitedLocations = [startLoc];
      } else {
        merged.visitedLocations = merged.visitedLocations.map((id) => (id === "phone" ? startLoc : id));
      }
      if (!Array.isArray(merged.openedChats)) merged.openedChats = [];
      if (!Array.isArray(merged.newlyDiscoveredSuspects)) merged.newlyDiscoveredSuspects = [];

      const defaults = getDefaultDiscoveredSuspects();
      const discoveryMap = data.evidenceDiscoversSuspects || {};
      let inferred = null;

      if (Array.isArray(parsed.discoveredSuspects) && parsed.discoveredSuspects.length > 0) {
        merged.discoveredSuspects = parsed.discoveredSuspects.filter((id) => Boolean(data.suspects[id]));
        defaults.forEach((id) => {
          if (!merged.discoveredSuspects.includes(id)) merged.discoveredSuspects.unshift(id);
        });
      } else {
        inferred = new Set(defaults);
        (merged.collectedEvidence || []).forEach((evId) => {
          const entries = discoveryMap[evId];
          if (entries) entries.forEach((item) => inferred.add(item.id));
        });
        Object.values(data.suspects || {}).forEach((s) => {
          const talked = (merged.dialogueHistory?.[s.id]?.length || 0) > 1;
          const presented = (merged.presentedTo?.[s.id]?.length || 0) > 0;
          const broken = s.confrontations.some((c) => merged.brokenConfrontations?.[c.id]);
          const visited = (merged.visitedLocations || []).includes(s.id);
          if (talked || presented || broken || visited) inferred.add(s.id);
        });
      }

      if (ctx.rules && typeof ctx.rules.migrateState === "function") {
        ctx.rules.migrateState(merged, parsed, inferred);
      }

      if (inferred) {
        merged.discoveredSuspects = Array.from(inferred).filter((id) => Boolean(data.suspects[id]));
      }

      merged.newlyDiscoveredSuspects = merged.newlyDiscoveredSuspects.filter((id) =>
        merged.discoveredSuspects.includes(id)
      );

      if (!merged.discoveredSuspects.includes(merged.activeSuspect)) {
        merged.activeSuspect = merged.discoveredSuspects[0] || defaults[0] || "";
      }

      if (merged.detectiveLocation === "phone") merged.detectiveLocation = startLoc;
      if (
        !merged.detectiveLocation ||
        !data.cityMap?.nodes?.[merged.detectiveLocation] ||
        (data.suspects[merged.detectiveLocation] && !merged.discoveredSuspects.includes(merged.detectiveLocation))
      ) {
        merged.detectiveLocation = startLoc;
      }

      if (typeof merged.mapAutoEnter !== "boolean") merged.mapAutoEnter = true;
      if (typeof merged.callsViewed !== "boolean") merged.callsViewed = false;
      if (!merged.labTested || typeof merged.labTested !== "object" || Array.isArray(merged.labTested)) {
        merged.labTested = {};
      }
      if (typeof merged.wineSamplesCollected !== "boolean") merged.wineSamplesCollected = false;
      if (typeof merged.noteLightRevealed !== "boolean") merged.noteLightRevealed = false;
      if (typeof merged.labActiveSample !== "string") merged.labActiveSample = "";
      if (typeof merged.labWrongAttempts !== "number" || !Number.isFinite(merged.labWrongAttempts)) {
        merged.labWrongAttempts = 0;
      }
      const detLocDef = ((data.cityMap && data.cityMap.locations) || []).find(
        (l) => l && l.id === merged.detectiveLocation
      );
      if (detLocDef && detLocDef.requiresStateFlag && !merged[detLocDef.requiresStateFlag]) {
        merged.detectiveLocation = startLoc;
      }
      if (merged.solvedTrueEnding && !merged.unlockedEndings.includes("true_ending")) {
        merged.unlockedEndings.push("true_ending");
      }
      return merged;
    } catch {
      return defaultState();
    }
  }

  function saveState() {
    if (!ctx.state) return;
    try {
      localStorage.setItem(getStorageKey(), JSON.stringify(ctx.state));
    } catch {
      // ignore storage quota errors
    }
  }

  function hasEvidence(id) {
    return Boolean(ctx.state && Array.isArray(ctx.state.collectedEvidence) && ctx.state.collectedEvidence.includes(id));
  }

  // ---------- ВІДКРИТТЯ ФІГУРАНТІВ (КАРТА Й ДОПИТИ) ----------
  function isSuspectDiscovered(suspectId) {
    const state = ctx.state;
    return Boolean(state && Array.isArray(state.discoveredSuspects) && state.discoveredSuspects.includes(suspectId));
  }

  function getDiscoveredSuspects() {
    return Object.values((ctx.data && ctx.data.suspects) || {}).filter((s) => isSuspectDiscovered(s.id));
  }

  function getUndiscoveredSuspects() {
    return Object.values((ctx.data && ctx.data.suspects) || {}).filter((s) => !isSuspectDiscovered(s.id));
  }

  function discoverSuspect(suspectId, reason = "", silent = false) {
    const state = ctx.state;
    const data = ctx.data;
    if (!state || !data || !suspectId || !data.suspects[suspectId]) return false;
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
    SLID.updateCounters();

    if (!silent) {
      const s = data.suspects[suspectId];
      const loc = SLID.getMapLocationById ? SLID.getMapLocationById(suspectId) : null;
      const subtitle = reason
        ? `${s.name} (${loc ? loc.district : s.role}) — ${reason}`
        : `${s.name} · ${loc ? loc.district : s.role}`;
      SLID.SFX.mapArrive();
      SLID.showToast("🗺️ НОВА ЛЮДИНА НА КАРТІ", subtitle, "interrogation");
    }

    if (state.activeTab === "map" && SLID.renderCityMap) SLID.renderCityMap();
    if (state.activeTab === "interrogations" && SLID.renderInterrogations) SLID.renderInterrogations(false);
    return true;
  }

  function markSuspectSeen(suspectId) {
    const state = ctx.state;
    if (!state || !suspectId || !Array.isArray(state.newlyDiscoveredSuspects)) return;
    if (!state.newlyDiscoveredSuspects.includes(suspectId)) return;
    state.newlyDiscoveredSuspects = state.newlyDiscoveredSuspects.filter((id) => id !== suspectId);
    saveState();
    SLID.updateCounters();
  }

  function syncEvidenceSuspectDiscoveries(evId, silent = false) {
    if (ctx.rules && typeof ctx.rules.onEvidenceCollected === "function") {
      ctx.rules.onEvidenceCollected(evId, ctx);
    }
    const discoveryMap = (ctx.data && ctx.data.evidenceDiscoversSuspects) || {};
    const entries = discoveryMap[evId];
    if (!entries) return;
    entries.forEach((item) => discoverSuspect(item.id, item.reason, silent));
  }

  function collectEvidence(id, silent = false) {
    const state = ctx.state;
    const data = ctx.data;
    if (!state || !data || !id || !data.evidence[id] || hasEvidence(id)) return false;
    state.collectedEvidence.push(id);
    if (!state.unseenEvidence.includes(id)) {
      state.unseenEvidence.push(id);
    }
    saveState();
    SLID.updateCounters();
    if (!silent) {
      SLID.SFX.evidenceFound();
      const ev = data.evidence[id];
      SLID.showToast(`ДОКАЗ № ${SLID.getEvidenceNumber(id)} · У БЛОКНОТІ`, `${ev.icon} ${ev.title}`, ev.category);
      if (typeof SLID.animateEvidenceToDock === "function") {
        SLID.animateEvidenceToDock(id);
      }
    }
    syncEvidenceSuspectDiscoveries(id, false);
    return true;
  }

  function resetGame() {
    SLID.stopVoicePlayback();
    if (SLID.cancelTypewriter) SLID.cancelTypewriter();
    if (SLID.cancelMapTravel) SLID.cancelMapTravel(true);
    if (typeof document !== "undefined") {
      document.querySelectorAll(".evidence-flying-card").forEach((el) => el.remove());
    }

    const prevState = ctx.state || {};
    const savedEndings = Array.isArray(prevState.unlockedEndings) ? [...prevState.unlockedEndings] : [];
    const savedDiscoveredEvents = Array.isArray(prevState.discoveredEventsEver)
      ? [...prevState.discoveredEventsEver]
      : [];

    try {
      localStorage.removeItem(getStorageKey());
      getLegacyStorageKeys().forEach((k) => localStorage.removeItem(k));
    } catch {}

    ctx.state = defaultState();
    ctx.state.unlockedEndings = savedEndings;
    ctx.state.discoveredEventsEver = savedDiscoveredEvents;

    SLID.resetUiState();
    saveState();
    SLID.updateCounters();

    const timerEl = document.getElementById("case-timer");
    if (timerEl) timerEl.textContent = "00:00";

    SLID.switchTab("map");
    const prologue = document.getElementById("prologue-overlay");
    if (prologue) prologue.classList.remove("hidden");
    if (typeof SLID.syncEvidenceDockVisibility === "function") {
      SLID.syncEvidenceDockVisibility();
    }

    const title = (ctx.data && ctx.data.meta && ctx.data.meta.title) || "Справу";
    SLID.showToast("НОВА ГРА", `Справу «${title}» розпочато спочатку.`);
  }

  Object.assign(SLID, {
    getDefaultDiscoveredSuspects,
    defaultState,
    getStorageKey,
    loadState,
    saveState,
    hasEvidence,
    isSuspectDiscovered,
    getDiscoveredSuspects,
    getUndiscoveredSuspects,
    discoverSuspect,
    markSuspectSeen,
    syncEvidenceSuspectDiscoveries,
    collectEvidence,
    resetGame
  });
})((window.SLID = window.SLID || {}));
