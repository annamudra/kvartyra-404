// ============================================================================
// ПЛАТФОРМА «СЛІД» v4.0.0 — Живі сюжетні повороти справи (наслідки рішень)
// ============================================================================

(function (SLID) {
  "use strict";

  const { ctx } = SLID;

  function getStoryEventsList() {
    return ctx.data && Array.isArray(ctx.data.storyEvents) ? ctx.data.storyEvents : [];
  }

  function getStoryEventById(id) {
    return getStoryEventsList().find((e) => e.id === id) || null;
  }

  function hasStoryEvent(id) {
    const state = ctx.state;
    return Boolean(state && Array.isArray(state.triggeredEvents) && state.triggeredEvents.includes(id));
  }

  function getActiveStoryEvents() {
    const ids = (ctx.state && Array.isArray(ctx.state.triggeredEvents)) ? ctx.state.triggeredEvents : [];
    return ids.map((id) => getStoryEventById(id)).filter(Boolean);
  }

  function getStoryEventMessage(ev, evidenceId) {
    if (!ev) return "";
    if (ev.messageByEvidence && evidenceId && ev.messageByEvidence[evidenceId]) {
      return ev.messageByEvidence[evidenceId];
    }
    if (ev.messageBeforeBreak && ctx.state && ctx.state.brokenConfrontations) {
      for (const [bId, altMsg] of Object.entries(ev.messageBeforeBreak)) {
        if (!ctx.state.brokenConfrontations[bId]) return altMsg;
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
    const total = getStoryEventsList().length;
    if (ctx.rules && typeof ctx.rules.getInvestigationStyle === "function") {
      return ctx.rules.getInvestigationStyle(list, total);
    }
    if (list.length === 0) {
      return { label: "Тиха операція", icon: "🛡️", detail: "без єдиного витоку", tone: "success" };
    }
    if (total > 0 && list.length >= total) {
      return { label: "Повний шторм", icon: "⚡", detail: `усі ${total} повороти справи`, tone: "amber" };
    }
    const last = list[list.length - 1];
    return {
      label: (last && last.shortTitle) || "Живий резонанс",
      icon: (last && last.icon) || "⚡",
      detail: `${list.length} із ${total} поворотів`,
      tone: (last && last.tone) || "amber"
    };
  }

  function queueStoryEventIfMatched(suspect, evidenceId) {
    const state = ctx.state;
    if (!state || !suspect || !evidenceId) return null;
    const ev = getStoryEventsList().find(
      (item) =>
        item.suspectId === suspect.id &&
        Array.isArray(item.evidenceIds) &&
        item.evidenceIds.includes(evidenceId)
    );
    if (!ev) return null;
    if (!Array.isArray(state.triggeredEvents)) state.triggeredEvents = [];
    if (!Array.isArray(state.pendingStoryEvents)) state.pendingStoryEvents = [];
    if (state.triggeredEvents.includes(ev.id)) return null;
    if (state.pendingStoryEvents.some((p) => p.id === ev.id)) return null;

    state.pendingStoryEvents.push({ id: ev.id, evidenceId });
    return ev;
  }

  function openStoryEventModal(ev, evidenceId = null, isReplay = false) {
    if (!ev) return;
    const modal = document.getElementById("story-event-modal");
    const box = document.getElementById("story-event-content");
    if (!modal || !box) return;

    const escapeHtml = SLID.escapeHtml;
    const msgText = getStoryEventMessage(ev, evidenceId);
    const totalEvents = getStoryEventsList().length;
    const countNow = (ctx.state && Array.isArray(ctx.state.triggeredEvents)) ? ctx.state.triggeredEvents.length : 0;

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
        SLID.SFX.pinKey();
        modal.classList.add("hidden");
        SLID.refreshActiveView();
        if (!isReplay && ctx.state && ctx.state.pendingStoryEvents && ctx.state.pendingStoryEvents.length > 0) {
          setTimeout(() => flushPendingStoryEvents(), 160);
        }
      });
    }
  }

  function flushPendingStoryEvents() {
    const state = ctx.state;
    if (!state || !Array.isArray(state.pendingStoryEvents) || state.pendingStoryEvents.length === 0) {
      return false;
    }
    const modal = document.getElementById("story-event-modal");
    if (modal && !modal.classList.contains("hidden")) return false;

    const next = state.pendingStoryEvents.shift();
    const ev = getStoryEventById(next.id);
    if (!ev) {
      SLID.saveState();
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

    SLID.saveState();
    SLID.updateCounters();
    SLID.refreshActiveView();
    SLID.SFX.twistAlert();
    openStoryEventModal(ev, next.evidenceId || null, false);
    return true;
  }

  Object.assign(SLID, {
    getStoryEventsList,
    getStoryEventById,
    hasStoryEvent,
    getActiveStoryEvents,
    getStoryEventMessage,
    getEffectiveMapOverride,
    getSuspectEventStatuses,
    getInvestigationStyle,
    queueStoryEventIfMatched,
    openStoryEventModal,
    flushPendingStoryEvents
  });
})((window.SLID = window.SLID || {}));
