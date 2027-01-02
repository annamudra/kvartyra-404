// ============================================================================
// ПЛАТФОРМА «СЛІД» v4.0.0 — Навігація вкладками, підвкладками та лічильники
// ============================================================================

(function (SLID) {
  "use strict";

  const { ctx, ui } = SLID;

  function getPrimaryApartmentLocationId() {
    const data = ctx.data;
    if (!data) return null;
    if (data.meta && data.meta.primarySceneLocationId) {
      return data.meta.primarySceneLocationId;
    }
    const loc = (data.cityMap && data.cityMap.locations || []).find((l) => l.type === "apartment");
    return loc ? loc.id : null;
  }

  function refreshActiveView() {
    const state = ctx.state;
    if (!state) return;
    const tab = state.activeTab;
    if (tab === "interrogations" && SLID.renderInterrogations) {
      SLID.renderInterrogations(false);
      return;
    }
    const renderer = SLID.views[tab];
    if (typeof renderer === "function") {
      renderer();
    }
  }

  function syncTopbarPills() {
    const state = ctx.state;
    if (!state) return;
    const mapBtn = document.getElementById("topbar-map-btn");
    if (mapBtn) mapBtn.classList.toggle("hidden", state.activeTab === "map");
    const evBtn = document.getElementById("evidence-pill-btn");
    if (evBtn) evBtn.classList.toggle("is-active", state.activeTab === "notebook" && state.activeSubtab === "evidence");
    const boardBtn = document.getElementById("board-pill-btn");
    if (boardBtn) boardBtn.classList.toggle("is-active", state.activeTab === "notebook" && state.activeSubtab !== "evidence");
  }

  function getNotebookBackTarget() {
    const state = ctx.state;
    const data = ctx.data;
    const validTabs = ["office", "phone", "apartment", "surveillance", "lab", "interrogations"];
    if (ui.notebookReturnTab && validTabs.includes(ui.notebookReturnTab)) {
      return ui.notebookReturnTab;
    }
    if (state) {
      const curLoc = SLID.getMapLocationById ? SLID.getMapLocationById(state.detectiveLocation) : null;
      if (curLoc && curLoc.type === "apartment") return "apartment";
      if (state.detectiveLocation === "surveillance" || (curLoc && curLoc.type === "surveillance")) {
        return "surveillance";
      }
      if (state.detectiveLocation === "lab" || (curLoc && curLoc.type === "lab")) {
        return "lab";
      }
      if (data && data.suspects && data.suspects[state.detectiveLocation]) return "interrogations";
    }
    return "office";
  }

  function syncNotebookBackButton() {
    const btn = document.getElementById("notebook-back-btn");
    if (!btn) return;
    const target = getNotebookBackTarget();
    const uiCfg = (ctx.data && ctx.data.ui) || {};
    const labels = {
      office: "← 🕵️ До офісу",
      phone: uiCfg.backToPhoneLabel || "← 📱 До смартфона",
      apartment: "← 🏠 До квартири",
      surveillance: "← 📹 До камер",
      lab: "← 🧪 До лабораторії",
      interrogations: "← 🗣️ До допиту"
    };
    btn.textContent = labels[target] || "← 🕵️ До офісу";
  }

  function switchTab(tabId) {
    const state = ctx.state;
    if (!state) return;

    SLID.stopVoicePlayback();
    if (SLID.clearFlashlightEffects) SLID.clearFlashlightEffects();
    if (tabId !== "map" && SLID.cancelMapTravel) SLID.cancelMapTravel(true);
    if (tabId === "notebook" && state.activeTab && state.activeTab !== "notebook") {
      ui.notebookReturnTab = state.activeTab;
    }
    state.activeTab = tabId;

    if (tabId === "apartment" && SLID.syncDetectiveLocation) {
      const aptId = getPrimaryApartmentLocationId();
      if (aptId) SLID.syncDetectiveLocation(aptId, false);
    }
    if ((tabId === "office" || tabId === "phone") && SLID.syncDetectiveLocation) {
      const startLoc = (ctx.data && ctx.data.cityMap && ctx.data.cityMap.startLocation) || "office";
      SLID.syncDetectiveLocation(startLoc, false);
    }
    if (tabId === "surveillance") {
      if (!Array.isArray(state.visitedLocations)) state.visitedLocations = [];
      if (!state.visitedLocations.includes("surveillance")) {
        state.visitedLocations.push("surveillance");
      }
    }
    if (tabId === "lab") {
      const labLoc = ((ctx.data && ctx.data.cityMap && ctx.data.cityMap.locations) || []).find(
        (l) => l && l.type === "lab"
      );
      if (labLoc) {
        if (labLoc.instantOpen) {
          if (!Array.isArray(state.visitedLocations)) state.visitedLocations = [];
          if (!state.visitedLocations.includes(labLoc.id)) {
            state.visitedLocations.push(labLoc.id);
          }
        } else if (SLID.syncDetectiveLocation) {
          SLID.syncDetectiveLocation(labLoc.id, false);
        }
      }
    }
    SLID.saveState();

    document.querySelectorAll(".tab-panel").forEach((p) => {
      p.classList.toggle("active", p.id === `tab-${tabId}`);
    });
    const navHighlightTab = ["apartment", "office", "phone", "surveillance", "lab"].includes(tabId) ? "map" : tabId;
    document.querySelectorAll(".nav-tab, .mobile-tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === navHighlightTab);
    });
    syncTopbarPills();

    if (tabId === "office") {
      const officeFb = document.getElementById("office-feedback");
      if (officeFb) officeFb.textContent = "";
    }
    const renderer = SLID.views[tabId];
    if (typeof renderer === "function") {
      renderer();
    }
    if (typeof window.scrollTo === "function") {
      window.scrollTo({ top: 0, behavior: "instant" });
    }

    if (tabId !== "interrogations") {
      SLID.flushPendingStoryEvents();
    }
  }

  function switchSubtab(subId) {
    const state = ctx.state;
    if (!state) return;
    state.activeSubtab = subId;
    ui.selectedBoardNode = null;
    ui.highlightedBoardLinkId = null;
    ui.hoveredBoardNodeId = null;
    SLID.saveState();
    document.querySelectorAll(".subtab-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.subtab === subId);
    });
    document.querySelectorAll(".subtab-panel").forEach((p) => {
      p.classList.toggle("active", p.id === `subtab-${subId}`);
    });
    syncTopbarPills();
    if (SLID.views.notebook) SLID.views.notebook();
    if (subId === "verdict") {
      SLID.flushPendingStoryEvents();
    }
  }

  function updateCounters() {
    const state = ctx.state;
    const data = ctx.data;
    if (!state || !data) return;

    const totalEv = Object.keys(data.evidence || {}).length;
    const evCountEl = document.getElementById("evidence-count");
    if (evCountEl) evCountEl.textContent = state.collectedEvidence.length;
    const totalEl = document.getElementById("evidence-total");
    if (totalEl) totalEl.textContent = String(totalEv);
    const pillBtn = document.getElementById("evidence-pill-btn");
    if (pillBtn) pillBtn.classList.toggle("has-unseen", state.unseenEvidence.length > 0);

    if (SLID.getAllApartmentHotspots) {
      const allZones = SLID.getAllApartmentHotspots();
      const zonesEl = document.getElementById("zones-found-count");
      if (zonesEl) {
        zonesEl.textContent = `${state.inspectedZones.length} / ${allZones.length}`;
      }
    }

    if (SLID.getOfficeEvidenceProgress) {
      const officeProg = SLID.getOfficeEvidenceProgress();
      const officeCountEl = document.getElementById("office-evidence-count");
      if (officeCountEl) {
        officeCountEl.textContent = `${officeProg.found} з ${officeProg.total}`;
      }
      const officeCounterEl = document.getElementById("office-evidence-counter");
      if (officeCounterEl) {
        officeCounterEl.classList.toggle("is-complete", officeProg.total > 0 && officeProg.found >= officeProg.total);
      }
    }

    const totalLinks = (data.board && Array.isArray(data.board.links)) ? data.board.links.length : 0;
    const boardBadge = document.getElementById("board-sub-badge");
    if (boardBadge) {
      boardBadge.textContent = `${state.boardLinksFound.length}/${totalLinks}`;
    }
    const boardPillCount = document.getElementById("board-pill-count");
    if (boardPillCount) {
      boardPillCount.textContent = `${state.boardLinksFound.length}/${totalLinks}`;
    }

    renderEvidenceDock();
  }

  // ==========================================================================
  // НИЖНІЙ ІНВЕНТАР ЗІБРАНИХ ДОКАЗІВ (#evidence-dock) ТА АНІМАЦІЯ ПРИЗЕМЛЕННЯ
  // ==========================================================================
  const DOCK_COLLAPSED_KEY = "slid_dock_collapsed";

  function loadDockCollapsed() {
    try {
      const raw = localStorage.getItem(DOCK_COLLAPSED_KEY);
      return raw === "1" || raw === "true";
    } catch {
      return false;
    }
  }

  function applyDockCollapsed(collapsed, persist = false) {
    const isCollapsed = Boolean(collapsed);
    const dock = document.getElementById("evidence-dock");
    const toggleBtn = document.getElementById("evidence-dock-toggle-btn");
    if (dock) dock.classList.toggle("is-collapsed", isCollapsed);
    if (typeof document !== "undefined" && document.body) {
      document.body.classList.toggle("dock-collapsed", isCollapsed);
    }
    if (toggleBtn) {
      toggleBtn.setAttribute("aria-expanded", String(!isCollapsed));
    }
    if (persist) {
      try {
        localStorage.setItem(DOCK_COLLAPSED_KEY, isCollapsed ? "1" : "0");
      } catch {
        // ignore storage restrictions
      }
    }
  }

  function toggleEvidenceDock() {
    const dock = document.getElementById("evidence-dock");
    const nextCollapsed = dock ? !dock.classList.contains("is-collapsed") : !loadDockCollapsed();
    applyDockCollapsed(nextCollapsed, true);
    return nextCollapsed;
  }

  function syncEvidenceDockVisibility() {
    if (typeof document === "undefined" || !document.body) return;
    const overlayIds = ["catalog-overlay", "prologue-overlay", "ending-modal"];
    const shouldHide = overlayIds.some((id) => {
      const el = document.getElementById(id);
      return Boolean(el && !el.classList.contains("hidden"));
    });
    document.body.classList.toggle("dock-hidden", shouldHide);
  }

  function renderEvidenceDock() {
    const state = ctx.state;
    const data = ctx.data;
    if (!state || !data || typeof document === "undefined") return;

    const evidenceMap = data.evidence || {};
    const totalEv = Object.keys(evidenceMap).length;
    const collectedIds = (Array.isArray(state.collectedEvidence) ? state.collectedEvidence : []).filter((id) =>
      Boolean(evidenceMap[id])
    );
    const unseenSet = new Set(Array.isArray(state.unseenEvidence) ? state.unseenEvidence : []);

    const countEl = document.getElementById("evidence-dock-count");
    if (countEl) countEl.textContent = String(collectedIds.length);
    const totalEl = document.getElementById("evidence-dock-total");
    if (totalEl) totalEl.textContent = String(totalEv);

    const strip = document.getElementById("evidence-dock-strip");
    if (!strip) return;

    const currentCaseKey = ctx.caseId || "";
    if (strip.dataset.caseId !== currentCaseKey) {
      strip.dataset.caseId = currentCaseKey;
      strip.innerHTML = "";
    }

    if (collectedIds.length === 0) {
      if (!strip.querySelector(".evidence-dock-empty") || strip.children.length !== 1) {
        strip.innerHTML = '<div class="evidence-dock-empty">Зібрані докази з’являться тут</div>';
      }
      return;
    }

    const emptyEl = strip.querySelector(".evidence-dock-empty");
    if (emptyEl) emptyEl.remove();

    const collectedSet = new Set(collectedIds);
    const existingMap = new Map();
    Array.from(strip.children).forEach((child) => {
      const evId = child.dataset && child.dataset.evidenceId;
      if (!evId || !collectedSet.has(evId)) {
        child.remove();
      } else {
        existingMap.set(evId, child);
      }
    });

    const escapeHtml = SLID.escapeHtml;
    collectedIds.forEach((id, idx) => {
      const ev = evidenceMap[id];
      const isUnseen = unseenSet.has(id);
      let btn = existingMap.get(id);

      if (!btn) {
        const num = SLID.getEvidenceNumber(id);
        const titleText = ev.title || ev.short || id;
        btn = document.createElement("button");
        btn.type = "button";
        btn.setAttribute("role", "listitem");
        btn.className = "evidence-dock-item" + (isUnseen ? " is-unseen" : "");
        btn.dataset.evidenceId = id;
        if (ev.category) btn.dataset.cat = ev.category;
        btn.title = `№ ${num} · ${titleText}`;
        btn.setAttribute("aria-label", `Доказ № ${num}: ${titleText}`);
        btn.innerHTML =
          `<span class="evidence-dock-item-ico" aria-hidden="true">${escapeHtml(ev.icon || "🔎")}</span>` +
          `<span class="evidence-dock-item-meta">` +
            `<span class="evidence-dock-item-num">№ ${escapeHtml(num)}</span>` +
            `<span class="evidence-dock-item-title">${escapeHtml(titleText)}</span>` +
          `</span>`;
      } else {
        btn.classList.toggle("is-unseen", isUnseen);
      }

      if (strip.children[idx] !== btn) {
        strip.insertBefore(btn, strip.children[idx] || null);
      }
    });
  }

  function findDockSlotElement(strip, evId) {
    if (!strip || !evId) return null;
    for (let i = 0; i < strip.children.length; i++) {
      const child = strip.children[i];
      if (child.dataset && child.dataset.evidenceId === evId) return child;
    }
    return null;
  }

  function scrollDockStripToSlot(strip, slotEl, instant) {
    if (!strip || !slotEl) return 0;
    const maxScroll = Math.max(0, strip.scrollWidth - strip.clientWidth);
    if (maxScroll <= 0) return 0;

    const currentScroll = strip.scrollLeft;
    const stripRect = strip.getBoundingClientRect();
    const slotRect = slotEl.getBoundingClientRect();
    if (stripRect.width <= 0) return 0;

    let targetScroll = currentScroll;
    if (slotRect.right > stripRect.right - 4) {
      targetScroll = Math.min(maxScroll, currentScroll + (slotRect.right - stripRect.right) + 8);
    } else if (slotRect.left < stripRect.left + 4) {
      targetScroll = Math.max(0, currentScroll - (stripRect.left - slotRect.left) - 8);
    }

    const scrollDelta = targetScroll - currentScroll;
    if (Math.abs(scrollDelta) > 0.5) {
      if (!instant && typeof strip.scrollTo === "function") {
        try {
          strip.scrollTo({ left: targetScroll, behavior: "smooth" });
        } catch {
          strip.scrollLeft = targetScroll;
        }
      } else {
        strip.scrollLeft = targetScroll;
      }
    }
    return scrollDelta;
  }

  function triggerDockLandingPulse(evId) {
    if (typeof document === "undefined") return;
    if (SLID.hasEvidence && !SLID.hasEvidence(evId)) return;

    const dock = document.getElementById("evidence-dock");
    const strip = document.getElementById("evidence-dock-strip");
    const openBtn = document.getElementById("evidence-dock-open-btn");
    const isCollapsed = Boolean(
      (dock && dock.classList.contains("is-collapsed")) ||
        (document.body && document.body.classList.contains("dock-collapsed"))
    );

    const slotEl = !isCollapsed ? findDockSlotElement(strip, evId) : null;
    const targetEl = slotEl || openBtn;
    if (!targetEl) return;

    if (targetEl._slidLandingTimer) {
      clearTimeout(targetEl._slidLandingTimer);
      targetEl._slidLandingTimer = null;
      targetEl.classList.remove("is-landing");
      void targetEl.offsetWidth;
    }

    targetEl.classList.add("is-landing");
    targetEl._slidLandingTimer = setTimeout(() => {
      targetEl.classList.remove("is-landing");
      targetEl._slidLandingTimer = null;
    }, 700);

    const reduced = SLID.isReducedMotion ? SLID.isReducedMotion() : false;
    if (isCollapsed && targetEl === openBtn && !reduced && typeof openBtn.animate === "function") {
      try {
        openBtn.animate(
          [
            { transform: "scale(1)" },
            { transform: "scale(1.09)" },
            { transform: "scale(1)" }
          ],
          { duration: 420, easing: "cubic-bezier(0.22, 1.28, 0.36, 1)" }
        );
      } catch {
        // ignore Web Animations API quirks
      }
    }
  }

  function animateEvidenceToDock(evId) {
    if (typeof window === "undefined" || typeof document === "undefined" || !document.body) return;
    const data = ctx.data;
    const ev = data && data.evidence && data.evidence[evId];
    if (!ev) return;

    // 1. Гарантуємо, що слот уже створено в DOM
    renderEvidenceDock();

    const dock = document.getElementById("evidence-dock");
    const strip = document.getElementById("evidence-dock-strip");
    const openBtn = document.getElementById("evidence-dock-open-btn");
    if (!dock) return;

    const reduced = SLID.isReducedMotion ? SLID.isReducedMotion() : false;
    const isCollapsed = Boolean(
      dock.classList.contains("is-collapsed") || document.body.classList.contains("dock-collapsed")
    );
    const slotEl = !isCollapsed ? findDockSlotElement(strip, evId) : null;

    // 2. Прокручуємо стрічку до нового слота
    const scrollDelta = !isCollapsed && slotEl ? scrollDockStripToSlot(strip, slotEl, reduced) : 0;

    // 3. У Спокійному режимі або коли док схований за повноекранним оверлеєм — без польоту
    if (reduced || document.body.classList.contains("dock-hidden")) {
      return;
    }

    // 4. Кінцева точка приземлення
    let endX = 0;
    let endY = 0;
    if (!isCollapsed && slotEl) {
      const slotRect = slotEl.getBoundingClientRect();
      const stripRect = strip ? strip.getBoundingClientRect() : null;
      if (slotRect.width > 0 || slotRect.height > 0) {
        endX = slotRect.left - scrollDelta + slotRect.width / 2;
        if (stripRect && stripRect.width > 0) {
          const halfSlot = Math.min(slotRect.width / 2, stripRect.width / 2);
          endX = Math.max(stripRect.left + halfSlot, Math.min(stripRect.right - halfSlot, endX));
        }
        endY = slotRect.top + slotRect.height / 2;
      }
    }
    if ((endX === 0 && endY === 0) && openBtn) {
      const btnRect = openBtn.getBoundingClientRect();
      if (btnRect.width > 0 || btnRect.height > 0) {
        endX = btnRect.left + btnRect.width / 2;
        endY = btnRect.top + btnRect.height / 2;
      }
    }
    if (endX === 0 && endY === 0) {
      triggerDockLandingPulse(evId);
      return;
    }

    // 5. Стартова точка (свіжий клік < 1200 мс або центр viewport)
    const vw = window.innerWidth || document.documentElement.clientWidth || 1024;
    const vh = window.innerHeight || document.documentElement.clientHeight || 768;
    const ptr = ui.lastPointer;
    const hasFreshPointer = Boolean(
      ptr &&
        typeof ptr.x === "number" &&
        typeof ptr.y === "number" &&
        Number.isFinite(ptr.x) &&
        Number.isFinite(ptr.y) &&
        Date.now() - ptr.time < 1200
    );

    const activeFlights = document.querySelectorAll(".evidence-flying-card").length;
    let startX = (hasFreshPointer ? ptr.x : vw / 2) + activeFlights * 14;
    let startY = (hasFreshPointer ? ptr.y : vh * 0.42) - activeFlights * 10;
    startX = Math.max(24, Math.min(vw - 24, startX));
    startY = Math.max(24, Math.min(vh - 24, startY));

    // 6. Створення летючої картки
    const escapeHtml = SLID.escapeHtml;
    const titleText = ev.title || ev.short || evId;
    const card = document.createElement("div");
    card.className = "evidence-flying-card";
    card.setAttribute("aria-hidden", "true");
    card.style.left = "0px";
    card.style.top = "0px";
    card.style.transformOrigin = "center center";
    card.style.visibility = "hidden";
    card.innerHTML =
      `<span class="evidence-flying-card-ico">${escapeHtml(ev.icon || "🔎")}</span>` +
      `<span class="evidence-flying-card-title">${escapeHtml(titleText)}</span>`;

    if (typeof card.animate !== "function") {
      triggerDockLandingPulse(evId);
      return;
    }

    document.body.appendChild(card);
    const cardRect = card.getBoundingClientRect();
    const halfW = (cardRect.width || 150) / 2;
    const halfH = (cardRect.height || 34) / 2;

    // 7. Параболічна дуга (квадратична крива Безьє з легким підйомом угору)
    const dx = endX - startX;
    const lift = Math.min(132, Math.max(58, Math.abs(dx) * 0.12 + 64));
    const ctrlX = startX + dx * 0.46;
    const ctrlY = Math.max(20, Math.min(startY, endY) - lift);
    const maxTilt = Math.max(-4.5, Math.min(4.5, dx * 0.01));

    const offsets = [0, 0.14, 0.24, 0.4, 0.56, 0.72, 0.86, 0.94, 1];
    const keyframes = offsets.map((t) => {
      const inv = 1 - t;
      const bx = inv * inv * startX + 2 * inv * t * ctrlX + t * t * endX;
      const by = inv * inv * startY + 2 * inv * t * ctrlY + t * t * endY;

      let scale;
      if (t <= 0.24) {
        scale = 1 + 0.08 * Math.sin((t / 0.24) * (Math.PI / 2));
      } else {
        const u = (t - 0.24) / 0.76;
        const smoothU = u * u * (3 - 2 * u);
        scale = 1.08 - (1.08 - 0.45) * smoothU;
      }

      let opacity = 1;
      if (t === 0) {
        opacity = 0.95;
      } else if (t > 0.82) {
        opacity = Math.max(0, 1 - (t - 0.82) / 0.18);
      }

      const tilt = maxTilt * Math.sin(t * Math.PI) * (1 - t * 0.4);
      return {
        offset: t,
        opacity: Number(opacity.toFixed(3)),
        transform: `translate3d(${(bx - halfW).toFixed(1)}px, ${(by - halfH).toFixed(1)}px, 0) scale(${scale.toFixed(3)}) rotate(${tilt.toFixed(2)}deg)`
      };
    });

    card.style.transform = keyframes[0].transform;
    card.style.opacity = String(keyframes[0].opacity);
    card.style.visibility = "visible";

    let settled = false;
    let fallbackTimer = null;
    const finishFlight = () => {
      if (settled) return;
      settled = true;
      if (fallbackTimer) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      if (card.parentNode) {
        card.parentNode.removeChild(card);
      }
      triggerDockLandingPulse(evId);
    };

    fallbackTimer = setTimeout(finishFlight, 780);

    try {
      const anim = card.animate(keyframes, {
        duration: 650,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        fill: "forwards"
      });
      if (!anim) {
        finishFlight();
        return;
      }
      if (typeof anim.addEventListener === "function") {
        anim.addEventListener("finish", finishFlight, { once: true });
        anim.addEventListener("cancel", finishFlight, { once: true });
      } else if (anim.finished && typeof anim.finished.then === "function") {
        anim.finished.then(finishFlight, finishFlight);
      } else {
        anim.onfinish = finishFlight;
        anim.oncancel = finishFlight;
      }
    } catch {
      finishFlight();
    }
  }

  Object.assign(SLID, {
    getPrimaryApartmentLocationId,
    refreshActiveView,
    syncTopbarPills,
    getNotebookBackTarget,
    syncNotebookBackButton,
    switchTab,
    switchSubtab,
    updateCounters,
    loadDockCollapsed,
    applyDockCollapsed,
    toggleEvidenceDock,
    syncEvidenceDockVisibility,
    renderEvidenceDock,
    animateEvidenceToDock
  });
})((window.SLID = window.SLID || {}));
