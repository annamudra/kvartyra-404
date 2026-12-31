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
    const validTabs = ["office", "phone", "apartment", "surveillance", "interrogations"];
    if (ui.notebookReturnTab && validTabs.includes(ui.notebookReturnTab)) {
      return ui.notebookReturnTab;
    }
    if (state) {
      const curLoc = SLID.getMapLocationById ? SLID.getMapLocationById(state.detectiveLocation) : null;
      if (curLoc && curLoc.type === "apartment") return "apartment";
      if (state.detectiveLocation === "surveillance" || (curLoc && curLoc.type === "surveillance")) {
        return "surveillance";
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
      interrogations: "← 🗣️ До допиту"
    };
    btn.textContent = labels[target] || "← 🕵️ До офісу";
  }

  function switchTab(tabId) {
    const state = ctx.state;
    if (!state) return;

    SLID.stopVoicePlayback();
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
    SLID.saveState();

    document.querySelectorAll(".tab-panel").forEach((p) => {
      p.classList.toggle("active", p.id === `tab-${tabId}`);
    });
    const navHighlightTab = ["apartment", "office", "phone", "surveillance"].includes(tabId) ? "map" : tabId;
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

    const totalLinks = (data.board && Array.isArray(data.board.links)) ? data.board.links.length : 0;
    const boardBadge = document.getElementById("board-sub-badge");
    if (boardBadge) {
      boardBadge.textContent = `${state.boardLinksFound.length}/${totalLinks}`;
    }
    const boardPillCount = document.getElementById("board-pill-count");
    if (boardPillCount) {
      boardPillCount.textContent = `${state.boardLinksFound.length}/${totalLinks}`;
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
    updateCounters
  });
})((window.SLID = window.SLID || {}));
