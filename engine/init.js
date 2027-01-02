// ============================================================================
// ПЛАТФОРМА «СЛІД» v4.0.0 — Каталог справ, Підказки, Комфорт читання та Ініціалізація
// ============================================================================

(function (SLID) {
  "use strict";

  const { ctx, ui } = SLID;

  // ---------- ВИБІР ТА ЗАПУСК АКТИВНОЇ СПРАВИ ----------
  function resolveDefaultCaseId() {
    const liveItem = (SLID.catalog || []).find(
      (item) => item.status === "live" && SLID.cases[item.id] && SLID.cases[item.id].data
    );
    if (liveItem) return liveItem.id;
    const keys = Object.keys(SLID.cases || {});
    return keys.find((k) => SLID.cases[k] && SLID.cases[k].data) || keys[0] || null;
  }

  function resolveValidStartTab() {
    const tab = (ctx.state && ctx.state.activeTab) || "map";
    if (tab === "lab") {
      if (!(ctx.data && ctx.data.lab)) return "map";
      const labLoc = ((ctx.data.cityMap && ctx.data.cityMap.locations) || []).find(
        (l) => l && l.type === "lab"
      );
      if (labLoc && labLoc.requiresStateFlag && !(ctx.state && ctx.state[labLoc.requiresStateFlag])) {
        return "map";
      }
    }
    return !SLID.views[tab] && tab !== "interrogations" ? "map" : tab;
  }

  function applyCaseDomBindings(data) {
    if (!data || !data.meta || typeof document === "undefined") return;
    const brandTitle = document.querySelector(".brand-title");
    if (brandTitle && data.meta.title) {
      brandTitle.textContent = data.meta.title;
    }
  }

  function bootCase(caseId) {
    const targetId = caseId || resolveDefaultCaseId();
    const def = targetId && SLID.cases[targetId];
    if (!def || !def.data) return false;

    ctx.caseId = targetId;
    ctx.data = def.data;
    ctx.artifacts = def.artifacts || {};
    ctx.rules = def.rules || {};
    window.CASE_DATA = def.data;

    SLID.resetUiState();
    ctx.state = SLID.loadState();
    applyCaseDomBindings(def.data);
    return true;
  }

  // ==========================================================================
  // КАТАЛОГ СПРАВ ПЛАТФОРМИ «СЛІД»
  // ==========================================================================
  function getCaseProgressSnapshot(caseId, caseData) {
    if (ctx.caseId === caseId && ctx.state) {
      return ctx.state;
    }
    try {
      const key = caseData && caseData.meta && caseData.meta.storageKey;
      const raw = key && localStorage.getItem(key);
      if (raw) return JSON.parse(raw);
    } catch {}
    return null;
  }

  function openCatalog(canClose = true) {
    const overlay = document.getElementById("catalog-overlay");
    const closeBtn = document.getElementById("close-catalog-btn");
    if (closeBtn) closeBtn.classList.toggle("hidden", !canClose);
    renderCatalog();
    if (overlay) overlay.classList.remove("hidden");
    if (typeof SLID.syncEvidenceDockVisibility === "function") {
      SLID.syncEvidenceDockVisibility();
    }
  }

  function renderCatalog() {
    const grid = document.getElementById("catalog-grid");
    if (!grid) return;
    const escapeHtml = SLID.escapeHtml;

    grid.innerHTML = (SLID.catalog || [])
      .map((item) => {
        if (item.status === "live") {
          const def = SLID.cases[item.id];
          const cData = (def && def.data) || ctx.data || {};
          const snap = getCaseProgressSnapshot(item.id, cData);
          const evTotal = Object.keys(cData.evidence || {}).length;
          const evFound = snap && Array.isArray(snap.collectedEvidence) ? snap.collectedEvidence.length : 1;
          const totalTwists = Array.isArray(cData.storyEvents) ? cData.storyEvents.length : 0;
          const discoveredTwists =
            snap && Array.isArray(snap.discoveredEventsEver) ? snap.discoveredEventsEver.length : 0;
          const canSeeRecon = Boolean(
            snap && (snap.solvedTrueEnding || (Array.isArray(snap.unlockedEndings) && snap.unlockedEndings.includes("true_ending")))
          );
          const primaryLabel = snap && snap.started ? "▶ Продовжити розслідування" : "🔑 Почати справу";

          return `
            <article class="case-card live-case">
              <div class="case-card-thumb">
                <img loading="lazy" decoding="async" src="${escapeHtml(item.cover || "")}" alt="${escapeHtml(item.coverAlt || item.title)}" />
                <span class="case-status-pill live">${escapeHtml(item.statusLabel || "ДОСТУПНА")}</span>
              </div>
              <div class="case-card-body">
                <div class="case-card-num">${escapeHtml(item.numLabel)}</div>
                <h3>${escapeHtml(item.title)}</h3>
                <p class="case-card-desc">${escapeHtml(item.desc)}</p>
                <div class="case-card-badges">
                  <span class="case-mini-badge">⏱️ ${escapeHtml(item.duration || "20–40 хв")}</span>
                  <span class="case-mini-badge">🔎 ${evFound} / ${evTotal}</span>
                  <span class="case-mini-badge gold" title="Живі сюжетні події, які відкриваються від Ваших рішень на допитах">⚡ Повороти: ${discoveredTwists} / ${totalTwists}</span>
                  ${canSeeRecon ? `<span class="case-mini-badge green">✓ Розкрито</span>` : ""}
                </div>
                <div class="case-card-actions">
                  <button class="btn btn-primary" data-catalog-play="${escapeHtml(item.id)}" type="button">${primaryLabel}</button>
                  ${
                    canSeeRecon
                      ? `<button class="btn btn-amber btn-sm" data-catalog-recon="${escapeHtml(item.id)}" type="button">${escapeHtml(item.reconButtonLabel || "🎬 Повний розбір ночі")}</button>`
                      : ""
                  }
                </div>
              </div>
            </article>
          `;
        }

        const badgesHtml = (item.badges || [])
          .map((b) => `<span class="case-mini-badge">${escapeHtml(b)}</span>`)
          .join("");

        return `
          <article class="case-card coming-soon">
            <div class="case-card-thumb">
              <div class="case-teaser-art ${escapeHtml(item.teaserClass || "")}">
                <div class="case-teaser-ico">${item.teaserIcon || "🕵️"}</div>
                <div class="case-teaser-loc">${escapeHtml(item.teaserLoc || "")}</div>
              </div>
              <span class="case-status-pill soon">${escapeHtml(item.statusLabel || "НЕЗАБАРОМ")}</span>
            </div>
            <div class="case-card-body">
              <div class="case-card-num">${escapeHtml(item.numLabel)}</div>
              <h3>${escapeHtml(item.title)}</h3>
              <p class="case-card-desc">${escapeHtml(item.desc)}</p>
              <div class="case-card-badges">${badgesHtml}</div>
              <div class="case-card-actions">
                <button class="btn btn-secondary btn-sm" type="button" disabled style="opacity:0.6; cursor:default;">${escapeHtml(item.disabledLabel || "🔒 Справа готується")}</button>
              </div>
            </div>
          </article>
        `;
      })
      .join("");

    grid.querySelectorAll("[data-catalog-play]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const targetCaseId = btn.dataset.catalogPlay;
        SLID.SFX.pinKey();
        if (targetCaseId && targetCaseId !== ctx.caseId && SLID.cases[targetCaseId]) {
          bootCase(targetCaseId);
          const deductionModal = document.getElementById("board-deduction-modal");
    const closeDeductionBtn = document.getElementById("close-deduction-modal");
    if (closeDeductionBtn && deductionModal) {
      closeDeductionBtn.addEventListener("click", () => {
        deductionModal.classList.add("hidden");
      });
    }
    if (deductionModal) {
      deductionModal.addEventListener("click", (e) => {
        if (e.target === deductionModal) deductionModal.classList.add("hidden");
      });
    }

    SLID.updateCounters();
          SLID.switchTab(resolveValidStartTab());
        }
        document.getElementById("catalog-overlay").classList.add("hidden");
        if (ctx.state && !ctx.state.started) {
          document.getElementById("prologue-overlay").classList.remove("hidden");
        }
        if (typeof SLID.syncEvidenceDockVisibility === "function") {
          SLID.syncEvidenceDockVisibility();
        }
      });
    });

    grid.querySelectorAll("[data-catalog-recon]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const targetCaseId = btn.dataset.catalogRecon;
        if (targetCaseId && targetCaseId !== ctx.caseId && SLID.cases[targetCaseId]) {
          bootCase(targetCaseId);
          const deductionModal = document.getElementById("board-deduction-modal");
    const closeDeductionBtn = document.getElementById("close-deduction-modal");
    if (closeDeductionBtn && deductionModal) {
      closeDeductionBtn.addEventListener("click", () => {
        deductionModal.classList.add("hidden");
      });
    }
    if (deductionModal) {
      deductionModal.addEventListener("click", (e) => {
        if (e.target === deductionModal) deductionModal.classList.add("hidden");
      });
    }

    SLID.updateCounters();
          SLID.switchTab(resolveValidStartTab());
        }
        document.getElementById("catalog-overlay").classList.add("hidden");
        if (typeof SLID.syncEvidenceDockVisibility === "function") {
          SLID.syncEvidenceDockVisibility();
        }
        SLID.openReconstructionModal();
      });
    });
  }

  // ==========================================================================
  // РОЗУМНА БЕЗСПОЙЛЕРНА ПІДКАЗКА
  // ==========================================================================
  function getDynamicHint() {
    if (ctx.rules && typeof ctx.rules.getDynamicHint === "function") {
      return ctx.rules.getDynamicHint(ctx);
    }
    return {
      title: "Огляньте матеріали справи",
      text: "Звірте знайдені докази на місці події, у смартфоні, на камерах та під час допитів фігурантів."
    };
  }

  function openHintModal() {
    const state = ctx.state;
    if (!state) return;
    state.hintsUsed += 1;
    SLID.saveState();
    const hint = getDynamicHint();
    const escapeHtml = SLID.escapeHtml;
    const hintBox = document.getElementById("hint-content");
    if (!hintBox) return;

    hintBox.innerHTML = `
      <div class="hint-callout">
        <strong style="display:block; margin-bottom:6px;">${escapeHtml(hint.title)}</strong>
        ${escapeHtml(hint.text)}
      </div>
      <p style="font-size:0.84rem;">Підказка підлаштовується під Ваш прогрес і ніколи не спойлерить фінал. Використано підказок: <strong>${state.hintsUsed}</strong>.</p>
      <button id="ok-hint-btn" class="btn btn-secondary" style="width:100%;" type="button">Зрозуміло, повертаюсь до справи</button>
    `;
    document.getElementById("hint-modal").classList.remove("hidden");
    document.getElementById("ok-hint-btn").addEventListener("click", () => {
      document.getElementById("hint-modal").classList.add("hidden");
    });
  }

  // ==========================================================================
  // НАЛАШТУВАННЯ КОМФОРТУ ЧИТАННЯ
  // ==========================================================================
  const READING_PREFS_KEY = "slid_reading_prefs_v1";
  const VALID_FONT_SCALES = ["100", "115", "130"];

  function getDefaultReadingPrefs() {
    return { fontScale: "100", highContrast: false, reducedMotion: false };
  }

  function loadReadingPrefs() {
    const defaults = getDefaultReadingPrefs();
    try {
      const raw = localStorage.getItem(READING_PREFS_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return defaults;
      const fontScale = VALID_FONT_SCALES.includes(String(parsed.fontScale))
        ? String(parsed.fontScale)
        : "100";
      return {
        fontScale,
        highContrast: Boolean(parsed.highContrast),
        reducedMotion: Boolean(parsed.reducedMotion)
      };
    } catch {
      return defaults;
    }
  }

  function saveReadingPrefs(prefs) {
    try {
      localStorage.setItem(READING_PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ігноруємо обмеження сховища
    }
  }

  function applyReadingPrefs(prefs) {
    const root = document.documentElement;
    if (root) {
      root.dataset.fontScale = prefs.fontScale;
      root.classList.toggle("high-contrast", !!prefs.highContrast);
      root.classList.toggle("reduced-motion", !!prefs.reducedMotion);
    }

    document.querySelectorAll(".reading-scale-btn[data-font-scale]").forEach((btn) => {
      const isSelected = btn.dataset.fontScale === prefs.fontScale;
      btn.classList.toggle("active", isSelected);
      btn.setAttribute("aria-pressed", String(isSelected));
    });

    const contrastToggle = document.getElementById("high-contrast-toggle");
    if (contrastToggle) {
      const active = !!prefs.highContrast;
      contrastToggle.setAttribute("aria-pressed", String(active));
      contrastToggle.classList.toggle("active", active);
      contrastToggle.textContent = active ? "Увімкнено" : "Вимкнено";
    }

    const motionToggle = document.getElementById("reduced-motion-toggle");
    if (motionToggle) {
      const active = !!prefs.reducedMotion;
      motionToggle.setAttribute("aria-pressed", String(active));
      motionToggle.classList.toggle("active", active);
      motionToggle.textContent = active ? "Увімкнено" : "Вимкнено";
    }
  }

  function initReadingPrefs() {
    let readingPrefs = loadReadingPrefs();
    applyReadingPrefs(readingPrefs);

    const readingBtn = document.getElementById("reading-btn");
    const readingModal = document.getElementById("reading-modal");
    const closeReadingModal = document.getElementById("close-reading-modal");

    if (readingBtn && readingModal) {
      readingBtn.addEventListener("click", () => {
        SLID.SFX.pinKey();
        applyReadingPrefs(readingPrefs);
        readingModal.classList.remove("hidden");
      });
    }

    if (closeReadingModal && readingModal) {
      closeReadingModal.addEventListener("click", () => {
        readingModal.classList.add("hidden");
      });
    }

    if (readingModal) {
      readingModal.addEventListener("click", (e) => {
        if (e.target === readingModal) {
          readingModal.classList.add("hidden");
        }
      });
    }

    document.querySelectorAll(".reading-scale-btn[data-font-scale]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const scale = btn.dataset.fontScale;
        if (!VALID_FONT_SCALES.includes(scale)) return;
        SLID.SFX.pinKey();
        readingPrefs = { ...readingPrefs, fontScale: scale };
        saveReadingPrefs(readingPrefs);
        applyReadingPrefs(readingPrefs);
      });
    });

    const contrastToggle = document.getElementById("high-contrast-toggle");
    if (contrastToggle) {
      contrastToggle.addEventListener("click", () => {
        SLID.SFX.pinKey();
        readingPrefs = { ...readingPrefs, highContrast: !readingPrefs.highContrast };
        saveReadingPrefs(readingPrefs);
        applyReadingPrefs(readingPrefs);
      });
    }

    const motionToggle = document.getElementById("reduced-motion-toggle");
    if (motionToggle) {
      motionToggle.addEventListener("click", () => {
        SLID.SFX.pinKey();
        readingPrefs = { ...readingPrefs, reducedMotion: !readingPrefs.reducedMotion };
        saveReadingPrefs(readingPrefs);
        applyReadingPrefs(readingPrefs);
      });
    }
  }

  // ==========================================================================
  // НИЖНІЙ ДОК ДОКАЗІВ ТА ВІДСТЕЖЕННЯ КООРДИНАТ КЛІКУ
  // ==========================================================================
  let pointerListenerBound = false;

  function bindGlobalPointerTracker() {
    if (pointerListenerBound || typeof window === "undefined") return;
    pointerListenerBound = true;
    const recordPointer = (e) => {
      if (!e) return;
      const x = typeof e.clientX === "number" ? e.clientX : null;
      const y = typeof e.clientY === "number" ? e.clientY : null;
      if (x === null || y === null) return;
      if (x === 0 && y === 0 && e.detail === 0) {
        const active = typeof document !== "undefined" ? document.activeElement : null;
        if (active && active !== document.body && typeof active.getBoundingClientRect === "function") {
          const r = active.getBoundingClientRect();
          if (r.width > 0 || r.height > 0) {
            ui.lastPointer = { x: r.left + r.width / 2, y: r.top + r.height / 2, time: Date.now() };
          }
        }
        return;
      }
      ui.lastPointer = { x, y, time: Date.now() };
    };
    window.addEventListener("pointerdown", recordPointer, { capture: true, passive: true });
    window.addEventListener("click", recordPointer, { capture: true, passive: true });
  }

  function initEvidenceDock() {
    if (typeof document === "undefined") return;

    if (typeof SLID.applyDockCollapsed === "function" && typeof SLID.loadDockCollapsed === "function") {
      SLID.applyDockCollapsed(SLID.loadDockCollapsed(), false);
    }

    const openBtn = document.getElementById("evidence-dock-open-btn");
    if (openBtn) {
      openBtn.addEventListener("click", () => {
        SLID.SFX.pinKey();
        SLID.switchTab("notebook");
        SLID.switchSubtab("evidence");
      });
    }

    const toggleBtn = document.getElementById("evidence-dock-toggle-btn");
    if (toggleBtn) {
      toggleBtn.addEventListener("click", () => {
        SLID.SFX.pinKey();
        if (typeof SLID.toggleEvidenceDock === "function") {
          SLID.toggleEvidenceDock();
        }
      });
    }

    const strip = document.getElementById("evidence-dock-strip");
    if (strip) {
      strip.addEventListener("click", (e) => {
        const target = e.target;
        const item =
          target && typeof target.closest === "function"
            ? target.closest(".evidence-dock-item[data-evidence-id]")
            : null;
        if (!item) return;
        const evId = item.dataset.evidenceId;
        if (!evId) return;

        if (typeof SLID.openEvidenceLightbox === "function") {
          SLID.openEvidenceLightbox(evId);
        } else {
          SLID.SFX.pinKey();
          const state = ctx.state;
          if (state && Array.isArray(state.unseenEvidence) && state.unseenEvidence.includes(evId)) {
            state.unseenEvidence = state.unseenEvidence.filter((x) => x !== evId);
            SLID.saveState();
            SLID.updateCounters();
          }
          const ev = ctx.data && ctx.data.evidence && ctx.data.evidence[evId];
          if (ev && typeof SLID.openLightboxHtml === "function") {
            const esc = SLID.escapeHtml;
            SLID.openLightboxHtml(
              `<div class="ev-lightbox-sheet"><h3 class="ev-lb-title">${esc(ev.title)}</h3><p>${esc(ev.detail || ev.summary || "")}</p></div>`,
              `ДОКАЗ № ${SLID.getEvidenceNumber(evId)} · ${ev.short || ev.title}`
            );
          }
        }
      });

      strip.addEventListener(
        "wheel",
        (e) => {
          if (strip.scrollWidth <= strip.clientWidth) return;
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            strip.scrollLeft += e.deltaY;
            e.preventDefault();
          }
        },
        { passive: false }
      );
    }

    if (typeof SLID.syncEvidenceDockVisibility === "function") {
      SLID.syncEvidenceDockVisibility();
      if (typeof MutationObserver !== "undefined") {
        const dockVisObserver = new MutationObserver(() => {
          SLID.syncEvidenceDockVisibility();
        });
        ["catalog-overlay", "prologue-overlay", "ending-modal"].forEach((id) => {
          const el = document.getElementById(id);
          if (el) {
            dockVisObserver.observe(el, { attributes: true, attributeFilter: ["class"] });
          }
        });
      }
    }
  }

  // ==========================================================================
  // ІНІЦІАЛІЗАЦІЯ ПЛАТФОРМИ
  // ==========================================================================
  function init() {
    if (!bootCase(resolveDefaultCaseId())) return;

    bindGlobalPointerTracker();
    initReadingPrefs();
    initEvidenceDock();
    if (!ctx.state.started) {
      openCatalog(false);
    }
    if (typeof SLID.syncEvidenceDockVisibility === "function") {
      SLID.syncEvidenceDockVisibility();
    }

    const sfxBtn = document.getElementById("sfx-btn");
    if (sfxBtn) {
      sfxBtn.textContent = ctx.state.sfxEnabled ? "🔔" : "🔕";
      sfxBtn.classList.toggle("active-sound", ctx.state.sfxEnabled);
      sfxBtn.setAttribute("aria-pressed", String(ctx.state.sfxEnabled));
    }

    const timerEl = document.getElementById("case-timer");
    if (timerEl) timerEl.textContent = SLID.formatTime(ctx.state.elapsedSeconds);

    setInterval(() => {
      const state = ctx.state;
      const endModal = document.getElementById("ending-modal");
      const endOpen = endModal && !endModal.classList.contains("hidden");
      if (state && state.started && !endOpen && !document.hidden) {
        state.elapsedSeconds += 1;
        const tEl = document.getElementById("case-timer");
        if (tEl) tEl.textContent = SLID.formatTime(state.elapsedSeconds);
        if (state.elapsedSeconds % 10 === 0) SLID.saveState();
      }
    }, 1000);

    document.querySelectorAll(".js-enter-apartment").forEach((btn) => {
      btn.addEventListener("click", () => {
        SLID.SFX.pinUnlock();
        ctx.state.started = true;
        SLID.saveState();
        document.getElementById("prologue-overlay").classList.add("hidden");
        if (typeof SLID.syncEvidenceDockVisibility === "function") {
          SLID.syncEvidenceDockVisibility();
        }
      });
    });

    document.querySelectorAll(".nav-tab, .mobile-tab").forEach((btn) => {
      btn.addEventListener("click", () => SLID.switchTab(btn.dataset.tab));
    });

    document.querySelectorAll(".subtab-btn").forEach((btn) => {
      btn.addEventListener("click", () => SLID.switchSubtab(btn.dataset.subtab));
    });

    const topbarMapBtn = document.getElementById("topbar-map-btn");
    if (topbarMapBtn) {
      topbarMapBtn.addEventListener("click", () => {
        SLID.SFX.pinKey();
        ui.selectedMapLocation = ctx.state.detectiveLocation;
        SLID.switchTab("map");
      });
    }

    document.getElementById("evidence-pill-btn").addEventListener("click", () => {
      SLID.SFX.pinKey();
      SLID.switchTab("notebook");
      SLID.switchSubtab("evidence");
    });

    const boardPillBtn = document.getElementById("board-pill-btn");
    if (boardPillBtn) {
      boardPillBtn.addEventListener("click", () => {
        SLID.SFX.pinKey();
        SLID.switchTab("notebook");
        SLID.switchSubtab("board");
      });
    }

    document.getElementById("go-verdict-btn").addEventListener("click", () => {
      SLID.switchSubtab("verdict");
    });

    const notebookBackBtn = document.getElementById("notebook-back-btn");
    if (notebookBackBtn) {
      notebookBackBtn.addEventListener("click", () => {
        SLID.SFX.pinKey();
        const target = SLID.getNotebookBackTarget();
        if (target === "office") {
          ui.selectedOfficeItem = null;
        }
        SLID.switchTab(target);
      });
    }

    document.getElementById("apartment-scene-wrap").addEventListener("click", SLID.handleSceneClick);
    document.getElementById("flashlight-btn").addEventListener("click", SLID.triggerFlashlightScan);
    document.getElementById("hint-btn").addEventListener("click", openHintModal);
    document.getElementById("sfx-btn").addEventListener("click", SLID.toggleSfx);
    document.getElementById("sound-btn").addEventListener("click", SLID.toggleRainSound);
    document.getElementById("reset-btn").addEventListener("click", () => {
      SLID.SFX.pinKey();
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
        SLID.resetGame();
      });
    }

    document.getElementById("phone-home-btn").addEventListener("click", SLID.goPhoneHome);

    document.getElementById("toggle-compare-btn").addEventListener("click", () => {
      SLID.SFX.pinKey();
      ctx.state.compareMode = !ctx.state.compareMode;
      SLID.saveState();
      SLID.renderSurveillance();
    });

    document.getElementById("compare-left-select").addEventListener("change", (e) => {
      ctx.state.compareLeft = e.target.value;
      SLID.saveState();
      SLID.renderCctvCompare();
    });

    document.getElementById("compare-right-select").addEventListener("change", (e) => {
      ctx.state.compareRight = e.target.value;
      SLID.saveState();
      SLID.renderCctvCompare();
    });

    document.getElementById("log-parking-btn").addEventListener("click", () => {
      const parkEvId = ctx.data && ctx.data.surveillance && ctx.data.surveillance.parkingEvidenceId;
      if (parkEvId) SLID.collectEvidence(parkEvId);
      SLID.renderSurveillance();
    });

    document.getElementById("open-catalog-btn").addEventListener("click", () => {
      SLID.SFX.pinKey();
      openCatalog(true);
    });
    document.getElementById("close-catalog-btn").addEventListener("click", () => {
      document.getElementById("catalog-overlay").classList.add("hidden");
      if (typeof SLID.syncEvidenceDockVisibility === "function") {
        SLID.syncEvidenceDockVisibility();
      }
    });

    document.getElementById("toggle-questions-btn").addEventListener("click", () => {
      SLID.SFX.pinKey();
      ctx.state.questionsCollapsed = !ctx.state.questionsCollapsed;
      SLID.saveState();
      SLID.renderInterrogations(false);
    });

    document.querySelectorAll(".js-back-to-map").forEach((btn) => {
      btn.addEventListener("click", () => {
        SLID.SFX.pinKey();
        ui.selectedMapLocation = ctx.state.detectiveLocation;
        SLID.switchTab("map");
      });
    });

    document.querySelectorAll(".js-back-to-office").forEach((btn) => {
      btn.addEventListener("click", () => {
        SLID.SFX.pinKey();
        ui.selectedOfficeItem = null;
        const officeFb = document.getElementById("office-feedback");
        if (officeFb) officeFb.textContent = "";
        SLID.switchTab("office");
      });
    });

    const officeSceneWrap = document.getElementById("office-scene-wrap");
    if (officeSceneWrap) {
      officeSceneWrap.addEventListener("click", SLID.handleOfficeSceneClick);
    }

    const backMapBtn = document.getElementById("interrogation-back-map-btn");
    if (backMapBtn) {
      backMapBtn.addEventListener("click", () => {
        SLID.SFX.pinKey();
        ui.selectedMapLocation = ctx.state.activeSuspect;
        SLID.switchTab("map");
      });
    }

    const autoEnterToggle = document.getElementById("map-auto-enter-toggle");
    if (autoEnterToggle) {
      autoEnterToggle.addEventListener("change", (e) => {
        ctx.state.mapAutoEnter = e.target.checked;
        SLID.saveState();
        SLID.SFX.pinKey();
      });
    }

    const skipTravelBtn = document.getElementById("map-skip-travel-btn");
    if (skipTravelBtn) {
      skipTravelBtn.addEventListener("click", () => {
        if (ui.mapTravelAnim && typeof ui.mapTravelAnim.completeFn === "function") {
          ui.mapTravelAnim.completeFn();
        }
      });
    }

    document.getElementById("close-recon-btn").addEventListener("click", () => {
      document.getElementById("reconstruction-modal").classList.add("hidden");
    });

    document.getElementById("dialogue-log").addEventListener("click", SLID.cancelTypewriter);
    document.getElementById("open-present-btn").addEventListener("click", SLID.openPresentModal);
    document.getElementById("close-present-modal").addEventListener("click", () => {
      document.getElementById("present-modal").classList.add("hidden");
    });
    document.getElementById("close-hint-modal").addEventListener("click", () => {
      document.getElementById("hint-modal").classList.add("hidden");
    });

    const lightboxEl = document.getElementById("lightbox-modal");
    document.getElementById("close-lightbox-btn").addEventListener("click", () => {
      SLID.closeLightbox();
    });
    if (lightboxEl && typeof MutationObserver !== "undefined") {
      const lbObserver = new MutationObserver(() => {
        if (lightboxEl.classList.contains("hidden")) {
          const stage = document.getElementById("lightbox-stage");
          if (stage && stage.innerHTML) {
            stage.scrollTop = 0;
            stage.scrollLeft = 0;
            stage.innerHTML = "";
          }
          SLID.resetHorizontalScroll();
          if (typeof requestAnimationFrame === "function") {
            requestAnimationFrame(SLID.resetHorizontalScroll);
          }
        }
      });
      lbObserver.observe(lightboxEl, { attributes: true, attributeFilter: ["class"] });
    }

    document.getElementById("player-notes").addEventListener("input", (e) => {
      ctx.state.playerNotes = e.target.value;
      SLID.saveState();
    });

    [
      "present-modal",
      "hint-modal",
      "lightbox-modal",
      "reconstruction-modal",
      "story-event-modal",
      "confirm-reset-modal"
    ].forEach((id) => {
      const m = document.getElementById(id);
      if (!m) return;
      m.addEventListener("click", (e) => {
        if (e.target === m) {
          if (id === "lightbox-modal") {
            SLID.closeLightbox();
            return;
          }
          m.classList.add("hidden");
          if (id === "story-event-modal") {
            SLID.refreshActiveView();
            if (ctx.state.pendingStoryEvents && ctx.state.pendingStoryEvents.length > 0) {
              setTimeout(() => SLID.flushPendingStoryEvents(), 160);
            }
          }
        }
      });
    });

    const catOverlay = document.getElementById("catalog-overlay");
    catOverlay.addEventListener("click", (e) => {
      if (e.target === catOverlay && ctx.state.started) {
        catOverlay.classList.add("hidden");
      }
    });

    window.addEventListener("resize", () => {
      if (ctx.state && ctx.state.activeTab === "notebook" && ctx.state.activeSubtab === "board") {
        SLID.drawBoardStrings();
      }
    });

    document.addEventListener("keydown", (e) => {
      const state = ctx.state;
      if (!state) return;
      if (e.key === "Escape") {
        const bookEl = document.getElementById("lab-book-backdrop");
        if (bookEl) {
          const closeBookBtn = bookEl.querySelector("#lab-book-close-btn");
          if (closeBookBtn) closeBookBtn.click();
          return;
        }
        const modalPriority = [
          "lightbox-modal",
          "clue-popup-modal",
          "story-event-modal",
          "board-deduction-modal",
          "present-modal",
          "hint-modal",
          "reading-modal",
          "confirm-reset-modal",
          "reconstruction-modal",
          "ending-modal"
        ];
        for (const id of modalPriority) {
          const el = document.getElementById(id);
          if (el && !el.classList.contains("hidden")) {
            if (id === "lightbox-modal") {
              SLID.closeLightbox();
              return;
            }
            el.classList.add("hidden");
            if (id === "story-event-modal") {
              SLID.refreshActiveView();
              if (state.pendingStoryEvents && state.pendingStoryEvents.length > 0) {
                setTimeout(() => SLID.flushPendingStoryEvents(), 160);
              }
            }
            return;
          }
        }

        const catalogEl = document.getElementById("catalog-overlay");
        if (catalogEl && !catalogEl.classList.contains("hidden") && state.started) {
          catalogEl.classList.add("hidden");
          return;
        }

        if (
          state.activeTab === "notebook" &&
          state.activeSubtab === "board" &&
          (ui.selectedBoardNode || ui.highlightedBoardLinkId)
        ) {
          ui.selectedBoardNode = null;
          ui.highlightedBoardLinkId = null;
          SLID.renderDetectiveBoard();
        }
        return;
      }

      const activeTag = document.activeElement && document.activeElement.tagName;
      if (activeTag === "INPUT" || activeTag === "TEXTAREA" || activeTag === "SELECT") return;
      const anyModalOpen = [
        "present-modal",
        "hint-modal",
        "lightbox-modal",
        "reconstruction-modal",
        "story-event-modal",
        "confirm-reset-modal",
        "reading-modal",
        "board-deduction-modal",
        "ending-modal",
        "prologue-overlay",
        "catalog-overlay"
      ].some((id) => {
        const el = document.getElementById(id);
        return el && !el.classList.contains("hidden");
      });

      if (!anyModalOpen && state.activeTab === "apartment") {
        if (e.key === "ArrowLeft") {
          SLID.stepRoom(-1);
          return;
        }
        if (e.key === "ArrowRight") {
          SLID.stepRoom(1);
          return;
        }
      }

      if (state.activeTab === "phone" && !state.phonePasscodeUnlocked && ui.lockStep === "passcode") {
        if (/^[0-9]$/.test(e.key)) {
          SLID.handleLockPinKey(e.key);
        } else if (e.key === "Backspace") {
          SLID.handleLockPinKey("⌫");
        }
      }
    });

    const deductionModal = document.getElementById("board-deduction-modal");
    const closeDeductionBtn = document.getElementById("close-deduction-modal");
    if (closeDeductionBtn && deductionModal) {
      closeDeductionBtn.addEventListener("click", () => {
        deductionModal.classList.add("hidden");
      });
    }
    if (deductionModal) {
      deductionModal.addEventListener("click", (e) => {
        if (e.target === deductionModal) deductionModal.classList.add("hidden");
      });
    }

    SLID.updateCounters();
    SLID.switchTab(resolveValidStartTab());

    if ("serviceWorker" in navigator && window.location.protocol !== "file:") {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
  }

  Object.assign(SLID, {
    resolveDefaultCaseId,
    bootCase,
    openCatalog,
    renderCatalog,
    getDynamicHint,
    openHintModal,
    getDefaultReadingPrefs,
    loadReadingPrefs,
    saveReadingPrefs,
    applyReadingPrefs,
    initReadingPrefs,
    init
  });

  if (typeof document !== "undefined" && document.getElementById("app-shell")) {
    init();
  }
})((window.SLID = window.SLID || {}));
