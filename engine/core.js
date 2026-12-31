// ============================================================================
// ПЛАТФОРМА «СЛІД» v4.3.4 — Ядро рушія (неймспейс, UI-контекст, аудіо, утиліти)
// ============================================================================

(function (SLID) {
  "use strict";

  SLID.VERSION = "4.3.4";
  SLID.cases = SLID.cases || {};
  SLID.catalog = SLID.catalog || [];
  SLID.views = SLID.views || {};

  SLID.ctx = SLID.ctx || {
    caseId: null,
    data: null,
    artifacts: {},
    rules: {},
    state: null
  };

  function createInitialNavigationUi() {
    return {
      pinBuffer: "",
      lockPinBuffer: "",
      lockStep: "notifications", // "notifications" | "passcode"
      pendingLockApp: null,
      selectedBoardNode: null,
      boardDimCompleted: false,
      highlightedBoardLinkId: null,
      hoveredBoardNodeId: null,
      evidenceSearchQuery: "",
      evidenceExpandAll: false,
      expandedEvidenceIds: new Set(),
      presentModalFilter: "all",
      selectedMapLocation: null,
      selectedOfficeItem: null,
      notebookReturnTab: null,
      mapTravelAnim: null,
      typewriterTimer: null,
      typewriterFinishFn: null
    };
  }

  SLID.ui = Object.assign(
    {
      rainAudio: null,
      sfxCtx: null,
      activeVoiceAudio: null,
      activeVoiceSrc: null
    },
    createInitialNavigationUi()
  );

  SLID.resetUiState = function resetUiState() {
    const fresh = createInitialNavigationUi();
    SLID.ui.pinBuffer = fresh.pinBuffer;
    SLID.ui.lockPinBuffer = fresh.lockPinBuffer;
    SLID.ui.lockStep = fresh.lockStep;
    SLID.ui.pendingLockApp = fresh.pendingLockApp;
    SLID.ui.selectedBoardNode = fresh.selectedBoardNode;
    SLID.ui.boardDimCompleted = fresh.boardDimCompleted;
    SLID.ui.highlightedBoardLinkId = fresh.highlightedBoardLinkId;
    SLID.ui.hoveredBoardNodeId = fresh.hoveredBoardNodeId;
    SLID.ui.evidenceSearchQuery = fresh.evidenceSearchQuery;
    SLID.ui.evidenceExpandAll = fresh.evidenceExpandAll;
    SLID.ui.expandedEvidenceIds.clear();
    SLID.ui.presentModalFilter = fresh.presentModalFilter;
    SLID.ui.selectedMapLocation = fresh.selectedMapLocation;
    SLID.ui.selectedOfficeItem = fresh.selectedOfficeItem;
    SLID.ui.notebookReturnTab = fresh.notebookReturnTab;
    SLID.ui.mapTravelAnim = null;
    SLID.ui.typewriterTimer = null;
    SLID.ui.typewriterFinishFn = null;
  };

  SLID.registerCase = function registerCase(caseId, partial) {
    if (!caseId) return;
    const existing = SLID.cases[caseId] || {
      id: caseId,
      data: null,
      artifacts: {},
      rules: {}
    };
    if (partial.data) existing.data = partial.data;
    if (partial.artifacts) existing.artifacts = Object.assign({}, existing.artifacts, partial.artifacts);
    if (partial.rules) existing.rules = Object.assign({}, existing.rules, partial.rules);
    SLID.cases[caseId] = existing;
  };

  const EVIDENCE_CATEGORIES = [
    { id: "all", label: "Усі", icon: "🗂️" },
    { id: "case", label: "Справа", icon: "📄" },
    { id: "apartment", label: "Місце події", icon: "🏠" },
    { id: "phone", label: "Телефон", icon: "📱" },
    { id: "surveillance", label: "Камери", icon: "📹" },
    { id: "interrogation", label: "Допити", icon: "🗣️" }
  ];

  function getEvidenceCategories() {
    const custom = SLID.ctx.data && SLID.ctx.data.evidenceCategories;
    return Array.isArray(custom) && custom.length ? custom : EVIDENCE_CATEGORIES;
  }

  function getEvidenceOrder() {
    const ev = SLID.ctx.data && SLID.ctx.data.evidence;
    return ev ? Object.keys(ev) : [];
  }

  function getEvidenceNumber(id) {
    const idx = getEvidenceOrder().indexOf(id);
    return idx >= 0 ? String(idx + 1).padStart(2, "0") : "??";
  }

  function getCategoryIcon(cat) {
    const found = getEvidenceCategories().find((c) => c.id === cat);
    return found ? found.icon : "🔎";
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

  function getPhoneClueEvidenceIds() {
    const phone = SLID.ctx.data && SLID.ctx.data.phone;
    if (!phone) return [];
    if (Array.isArray(phone.clueEvidenceIds) && phone.clueEvidenceIds.length) {
      return phone.clueEvidenceIds;
    }
    const ids = [];
    (phone.chats || []).forEach((c) => {
      if (c.evidenceId && !ids.includes(c.evidenceId)) ids.push(c.evidenceId);
    });
    if (phone.smartHome && phone.smartHome.evidenceId && !ids.includes(phone.smartHome.evidenceId)) {
      ids.push(phone.smartHome.evidenceId);
    }
    if (phone.galleryEvidenceId && !ids.includes(phone.galleryEvidenceId)) {
      ids.push(phone.galleryEvidenceId);
    }
    (phone.notes || []).forEach((n) => {
      if (n.evidenceId && !ids.includes(n.evidenceId)) ids.push(n.evidenceId);
    });
    return ids;
  }

  function getPhoneCluesProgress() {
    const ids = getPhoneClueEvidenceIds();
    return {
      found: ids.filter((id) => SLID.hasEvidence(id)).length,
      total: ids.length
    };
  }

  function getSurveillanceClueEvidenceIds() {
    const surv = SLID.ctx.data && SLID.ctx.data.surveillance;
    if (!surv) return [];
    if (Array.isArray(surv.clueEvidenceIds) && surv.clueEvidenceIds.length) {
      return surv.clueEvidenceIds;
    }
    const ids = [];
    (surv.cctvFrames || []).forEach((f) => {
      if (f.analysis && f.analysis.evidenceId && !ids.includes(f.analysis.evidenceId)) {
        ids.push(f.analysis.evidenceId);
      }
    });
    if (surv.parkingEvidenceId && !ids.includes(surv.parkingEvidenceId)) {
      ids.push(surv.parkingEvidenceId);
    }
    return ids;
  }

  function getSurveillanceCluesProgress() {
    const ids = getSurveillanceClueEvidenceIds();
    return {
      found: ids.filter((id) => SLID.hasEvidence(id)).length,
      total: ids.length
    };
  }

  // ==========================================================================
  // WEB AUDIO: ТАКТИЛЬНІ МІКРОЗВУКИ (SFX) ТА НІЧНИЙ ДОЩ
  // ==========================================================================
  function getSfxCtx() {
    const state = SLID.ctx.state;
    if (!state || !state.sfxEnabled) return null;
    try {
      if (!SLID.ui.sfxCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        SLID.ui.sfxCtx = new Ctx();
      }
      if (SLID.ui.sfxCtx.state === "suspended") SLID.ui.sfxCtx.resume();
      return SLID.ui.sfxCtx;
    } catch {
      return null;
    }
  }

  function playTone(freq, duration, type = "sine", vol = 0.08, delay = 0) {
    const audioCtx = getSfxCtx();
    if (!audioCtx) return;
    const t = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  const SFX = {
    pinKey() {
      playTone(620, 0.06, "triangle", 0.05);
    },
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
      if (navigator.vibrate) {
        try {
          navigator.vibrate([40, 30, 70]);
        } catch {}
      }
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
      if (navigator.vibrate) {
        try {
          navigator.vibrate([35, 45, 60]);
        } catch {}
      }
    }
  };

  function toggleSfx() {
    const state = SLID.ctx.state;
    if (!state) return;
    state.sfxEnabled = !state.sfxEnabled;
    SLID.saveState();
    const btn = document.getElementById("sfx-btn");
    if (btn) {
      btn.textContent = state.sfxEnabled ? "🔔" : "🔕";
      btn.classList.toggle("active-sound", state.sfxEnabled);
      btn.setAttribute("aria-pressed", String(state.sfxEnabled));
    }
    if (state.sfxEnabled) SFX.pinKey();
  }

  function toggleRainSound() {
    const btn = document.getElementById("sound-btn");
    const rainAudio = SLID.ui.rainAudio;
    if (rainAudio && rainAudio.running) {
      rainAudio.gain.gain.setTargetAtTime(0.0001, rainAudio.ctx.currentTime, 0.2);
      setTimeout(() => {
        if (SLID.ui.rainAudio && !SLID.ui.rainAudio.running) SLID.ui.rainAudio.ctx.suspend();
      }, 300);
      rainAudio.running = false;
      if (btn) {
        btn.textContent = "🔇";
        btn.classList.remove("active-sound");
        btn.setAttribute("aria-pressed", "false");
      }
      return;
    }
    try {
      if (!SLID.ui.rainAudio) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        const audioCtx = new AudioCtx();
        const bufferSize = 2 * audioCtx.sampleRate;
        const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
        const output = buffer.getChannelData(0);
        let lastOut = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          output[i] = (lastOut + 0.03 * white) / 1.03;
          lastOut = output[i];
          output[i] *= 1.6;
        }
        const source = audioCtx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        const filter = audioCtx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 950;
        const gain = audioCtx.createGain();
        gain.gain.value = 0.001;
        source.connect(filter);
        filter.connect(gain);
        gain.connect(audioCtx.destination);
        source.start();
        SLID.ui.rainAudio = { ctx: audioCtx, gain, running: true };
      } else {
        SLID.ui.rainAudio.ctx.resume();
        SLID.ui.rainAudio.running = true;
      }
      SLID.ui.rainAudio.gain.gain.setTargetAtTime(0.08, SLID.ui.rainAudio.ctx.currentTime, 0.35);
      if (btn) {
        btn.textContent = "🌧️";
        btn.classList.add("active-sound");
        btn.setAttribute("aria-pressed", "true");
      }
    } catch {
      showToast("АУДІО", "Браузер обмежив відтворення звуку.");
    }
  }

  function stopVoicePlayback() {
    if (SLID.ui.activeVoiceAudio) {
      SLID.ui.activeVoiceAudio.pause();
      SLID.ui.activeVoiceAudio = null;
      SLID.ui.activeVoiceSrc = null;
    }
    const di = document.getElementById("dynamic-island");
    if (di) di.classList.remove("playing");
  }

  // ---------- TOAST ТА LIGHTBOX ----------
  function showToast(label, text, category = "") {
    const container = document.getElementById("toast-container");
    if (!container) return;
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

  function openLightboxImage(src, title) {
    const modal = document.getElementById("lightbox-modal");
    const stage = document.getElementById("lightbox-stage");
    const zoomBtn = document.getElementById("lightbox-zoom-btn");
    const titleEl = document.getElementById("lightbox-title");
    if (!modal || !stage || !zoomBtn) return;
    if (titleEl) titleEl.textContent = title || "Перегляд зображення";
    stage.innerHTML = `<img src="${src}" alt="${escapeHtml(title || "")}" class="lightbox-img" id="lb-target" />`;
    zoomBtn.dataset.zoomed = "0";
    zoomBtn.textContent = "🔍 Збільшити 1.7×";
    modal.classList.remove("hidden");
  }

  function openLightboxHtml(html, title) {
    const modal = document.getElementById("lightbox-modal");
    const stage = document.getElementById("lightbox-stage");
    const zoomBtn = document.getElementById("lightbox-zoom-btn");
    const titleEl = document.getElementById("lightbox-title");
    if (!modal || !stage || !zoomBtn) return;
    if (titleEl) titleEl.textContent = title || "Перегляд документа";
    stage.innerHTML = `<div class="lightbox-doc-wrap" id="lb-target">${html}</div>`;
    zoomBtn.dataset.zoomed = "0";
    zoomBtn.textContent = "🔍 Збільшити";
    modal.classList.remove("hidden");
  }

  Object.assign(SLID, {
    EVIDENCE_CATEGORIES,
    getEvidenceCategories,
    getEvidenceOrder,
    getEvidenceNumber,
    getCategoryIcon,
    escapeHtml,
    formatTime,
    getPhoneClueEvidenceIds,
    getPhoneCluesProgress,
    getSurveillanceClueEvidenceIds,
    getSurveillanceCluesProgress,
    getSfxCtx,
    playTone,
    SFX,
    toggleSfx,
    toggleRainSound,
    stopVoicePlayback,
    showToast,
    openLightboxImage,
    openLightboxHtml
  });
})((window.SLID = window.SLID || {}));
