// ============================================================================
// ПЛАТФОРМА «СЛІД» v4.0.0 — Допити, шкала тиску, перехресні питання й викриття
// ============================================================================

(function (SLID) {
  "use strict";

  const { ctx, ui } = SLID;

  function isQuestionUnlocked(q) {
    const state = ctx.state;
    if (!state) return false;
    if (q.requiresBreak && !state.brokenConfrontations[q.requiresBreak]) return false;
    if (q.requiresEvent && !SLID.hasStoryEvent(q.requiresEvent)) return false;
    if (q.requiresEvidence && !q.requiresEvidence.every((id) => SLID.hasEvidence(id))) return false;
    if (q.requiresAnyEvidence && !q.requiresAnyEvidence.some((id) => SLID.hasEvidence(id))) return false;
    if (q.requiresAnyEvidenceOrQuestion) {
      const evOk = (q.requiresAnyEvidenceOrQuestion.evidence || []).some((id) => SLID.hasEvidence(id));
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
    const state = ctx.state;
    if (!state || !suspect || !Array.isArray(suspect.questions)) return 0;
    return suspect.questions.filter(
      (q) => isCrossQuestion(q) && isQuestionUnlocked(q) && !state.askedQuestions[q.id]
    ).length;
  }

  function cancelTypewriter() {
    if (ui.typewriterTimer) {
      clearInterval(ui.typewriterTimer);
      ui.typewriterTimer = null;
    }
    if (ui.typewriterFinishFn) {
      ui.typewriterFinishFn();
      ui.typewriterFinishFn = null;
    }
  }

  function renderInterrogations(animateLast = false) {
    const state = ctx.state;
    const data = ctx.data;
    if (!state || !data) return;
    const escapeHtml = SLID.escapeHtml;

    if (ui.typewriterTimer) {
      clearInterval(ui.typewriterTimer);
      ui.typewriterTimer = null;
    }
    if (!animateLast && ui.typewriterFinishFn) {
      ui.typewriterFinishFn();
    }
    ui.typewriterFinishFn = null;

    const discoveredSuspects = SLID.getDiscoveredSuspects();
    const undiscoveredSuspects = SLID.getUndiscoveredSuspects();
    if (!SLID.isSuspectDiscovered(state.activeSuspect) && discoveredSuspects.length > 0) {
      state.activeSuspect = discoveredSuspects[0].id;
      SLID.saveState();
    }
    SLID.markSuspectSeen(state.activeSuspect);

    const selector = document.getElementById("suspect-selector");
    if (!selector) return;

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
              <div class="suspect-tab-meta">${s.height ? `${escapeHtml(s.height)} · ` : ""}${s.age} р.</div>
              <span class="suspect-breaks-pill">Викрито: ${broken} / ${s.confrontations.length}</span>
            </div>
          </button>
        `;
      })
      .join("");

    const lockedTitle =
      "Знайди зачіпку на місці події, у смартфоні або на камерах, щоб вийти на цього фігуранта";
    const lockedHtml = undiscoveredSuspects
      .map(
        () => `
          <button class="suspect-tab locked-suspect" data-locked-suspect="1" type="button" title="${lockedTitle}">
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
        SLID.SFX.pinKey();
        state.activeSuspect = nextId;
        SLID.markSuspectSeen(nextId);
        if (SLID.syncDetectiveLocation) SLID.syncDetectiveLocation(nextId, false);
        SLID.saveState();
        renderInterrogations(false);
        if (changed) {
          SLID.flushPendingStoryEvents();
        }
      });
    });

    selector.querySelectorAll("[data-locked-suspect]").forEach((b) => {
      b.addEventListener("click", () => {
        SLID.SFX.pinKey();
        const lockedMsg =
          (data.ui && data.ui.lockedSuspectToast) ||
          "Досліди місце події, смартфон або камери — нові люди відкриються, щойно натрапиш на їхній слід.";
        SLID.showToast("🔒 ФІГУРАНТА ЩЕ НЕ ВИЯВЛЕНО", lockedMsg);
      });
    });

    const suspect = data.suspects[state.activeSuspect];
    if (!suspect) return;

    const locChip = document.getElementById("interrogation-location-chip");
    const suspectLoc = SLID.getMapLocationById ? SLID.getMapLocationById(suspect.id) : null;
    if (locChip && suspectLoc) {
      const addr = SLID.getEffectiveMapAddress(suspectLoc);
      locChip.textContent = `📍 ${suspectLoc.district} · ${addr}`;
    }

    const suspectTwists = SLID.getSuspectEventStatuses(suspect.id);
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
      pressurePct === 0
        ? "Спокій (тримає оборону)"
        : pressurePct < 100
          ? "Напруга (захист тріщить)"
          : "Зламано (правду викрито)";

    const dossier = document.getElementById("suspect-dossier");
    if (dossier) {
      dossier.innerHTML = `
        <div class="dossier-portrait-wrap" id="dossier-zoom-btn" title="Відкрити портрет">
          <img loading="lazy" decoding="async" src="${suspect.portrait}" alt="${escapeHtml(suspect.name)}" class="dossier-portrait" />
        </div>
        <div class="dossier-body">
          <h3>${escapeHtml(suspect.name)}</h3>
          <div class="dossier-role">${escapeHtml(suspect.role)}</div>
          <div class="dossier-stats">
            <span class="stat-chip">Вік: ${suspect.age}</span>
            ${suspect.height ? `<span class="stat-chip">Зріст: ${escapeHtml(suspect.height)}</span>` : ""}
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
        SLID.openLightboxImage(suspect.portrait, `${suspect.name} · ${suspect.role}`);
      });
      dossier.querySelectorAll("[data-open-twist]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const ev = SLID.getStoryEventById(btn.dataset.openTwist);
          const meta = state.triggeredEventMeta && state.triggeredEventMeta[btn.dataset.openTwist];
          if (ev) {
            SLID.SFX.pinKey();
            SLID.openStoryEventModal(ev, meta ? meta.evidenceId : null, true);
          }
        });
      });
    }

    const logEl = document.getElementById("dialogue-log");
    const history = state.dialogueHistory[suspect.id] || [];
    if (logEl) {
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
              if (ui.typewriterTimer === localTimer) ui.typewriterTimer = null;
              localTimer = null;
            }
            target.textContent = fullText;
            logEl.scrollTop = logEl.scrollHeight;
          };
          ui.typewriterFinishFn = finish;
          localTimer = setInterval(() => {
            i += 3;
            if (i >= fullText.length) {
              finish();
              if (ui.typewriterFinishFn === finish) ui.typewriterFinishFn = null;
            } else {
              target.textContent = fullText.slice(0, i);
              logEl.scrollTop = logEl.scrollHeight;
            }
          }, 16);
          ui.typewriterTimer = localTimer;
        }
      }
    }

    const qList = document.getElementById("questions-list");
    if (!qList) return;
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
    const state = ctx.state;
    const data = ctx.data;
    if (!state || !data) return;
    const q = suspect.questions.find((item) => item.id === qid);
    if (!q) return;

    SLID.SFX.pinKey();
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

    if (q.unlocksEvidence && !SLID.hasEvidence(q.unlocksEvidence)) {
      SLID.collectEvidence(q.unlocksEvidence, true);
      SLID.showToast("ОТРИМАНО НОВИЙ ФАЙЛ", data.evidence[q.unlocksEvidence].title);
    }
    if (q.discoversSuspect && q.discoversSuspect.id) {
      SLID.discoverSuspect(q.discoversSuspect.id, q.discoversSuspect.reason || "");
    }
    if (ctx.rules && typeof ctx.rules.onQuestionAsked === "function") {
      ctx.rules.onQuestionAsked(suspect, qid, ctx);
    }

    SLID.saveState();
    SLID.updateCounters();
    renderInterrogations(true);
  }

  function getPresentThumbHtml(ev) {
    const thumbs = ctx.artifacts && ctx.artifacts.presentThumbs;
    if (thumbs && thumbs[ev.id]) return thumbs[ev.id];
    return `<span class="present-thumb-ico">${ev.icon}</span>`;
  }

  function renderPresentModalContent(suspect) {
    const state = ctx.state;
    const data = ctx.data;
    if (!state || !data) return;
    const escapeHtml = SLID.escapeHtml;

    const modal = document.getElementById("present-modal");
    const filtersEl = document.getElementById("present-filters");
    const list = document.getElementById("present-evidence-list");
    if (!modal || !list) return;

    const totalEv = Object.keys(data.evidence).length;
    const shownList = (state.presentedTo && state.presentedTo[suspect.id]) || [];

    const collectedObjs = state.collectedEvidence.map((id) => data.evidence[id]).filter(Boolean);
    const unshownCount = collectedObjs.filter((ev) => !shownList.includes(ev.id)).length;

    const titleEl = document.getElementById("present-modal-title");
    if (titleEl) {
      titleEl.innerHTML = `Пред’явити доказ: ${escapeHtml(suspect.name)}<div class="modal-sub">Знайдено ${collectedObjs.length} із ${totalEv} · Ще не показано цьому підозрюваному: <strong>${unshownCount}</strong></div>`;
    }

    if (filtersEl) {
      const categories = SLID.getEvidenceCategories();
      const chips = categories
        .map((c) => {
          const count =
            c.id === "all"
              ? collectedObjs.length
              : collectedObjs.filter((ev) => ev.category === c.id).length;
          return { ...c, count };
        })
        .filter((c) => c.id === "all" || c.count > 0);

      if (!chips.some((c) => c.id === ui.presentModalFilter)) {
        ui.presentModalFilter = "all";
      }

      filtersEl.innerHTML = chips
        .map(
          (c) => `
          <button class="filter-chip ${ui.presentModalFilter === c.id ? "active" : ""}" data-pf="${c.id}" data-cat="${c.id}" type="button">
            <span>${c.icon} ${escapeHtml(c.label)}</span>
            <span class="chip-count">${c.count}</span>
          </button>
        `
        )
        .join("");

      filtersEl.querySelectorAll("[data-pf]").forEach((btn) => {
        btn.addEventListener("click", () => {
          SLID.SFX.pinKey();
          ui.presentModalFilter = btn.dataset.pf;
          renderPresentModalContent(suspect);
        });
      });
    }

    const visibleItems = collectedObjs.filter(
      (ev) => ui.presentModalFilter === "all" || ev.category === ui.presentModalFilter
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
                <span class="ev-code-mini">№ ${SLID.getEvidenceNumber(ev.id)}</span>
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
    const state = ctx.state;
    const data = ctx.data;
    if (!state || !data) return;
    const modal = document.getElementById("present-modal");
    const suspect = data.suspects[state.activeSuspect];
    if (!modal || !suspect) return;
    ui.presentModalFilter = "all";
    renderPresentModalContent(suspect);
    modal.classList.remove("hidden");
  }

  function defaultDetectivePresentLine(ev, formal) {
    const cleanTitle = ev.title.replace(/[.!?]+$/, "");
    return formal
      ? `Подивіться на це: «${cleanTitle}». Як ви можете це прокоментувати?`
      : `Подивись на це: «${cleanTitle}». Як ти це поясниш?`;
  }

  function presentEvidenceToSuspect(suspect, evidenceId) {
    const state = ctx.state;
    const data = ctx.data;
    if (!state || !data) return;
    const ev = data.evidence[evidenceId];
    if (!ev) return;

    if (!state.presentedTo) state.presentedTo = {};
    if (!state.presentedTo[suspect.id]) state.presentedTo[suspect.id] = [];
    if (!state.presentedTo[suspect.id].includes(evidenceId)) {
      state.presentedTo[suspect.id].push(evidenceId);
    }

    const match = suspect.confrontations.find((c) => {
      if (!c.evidenceIds.includes(evidenceId)) return false;
      const reqBreak = c.requiresBreakByEvidence && c.requiresBreakByEvidence[evidenceId];
      if (reqBreak && !state.brokenConfrontations[reqBreak]) return false;
      return true;
    });
    const formal = Boolean(suspect.formalAddress);
    const presentLine =
      ctx.rules && typeof ctx.rules.buildDetectivePresentLine === "function"
        ? ctx.rules.buildDetectivePresentLine(suspect, ev, formal, ctx)
        : defaultDetectivePresentLine(ev, formal);

    state.dialogueHistory[suspect.id].push({
      kind: "detective",
      speaker: `ТИ · ПРЕД’ЯВЛЯЄШ ДОКАЗ: ${ev.short.toUpperCase()}`,
      text: presentLine
    });

    if (match) {
      const alreadyBroken = Boolean(state.brokenConfrontations[match.id]);
      const missingRefQuestion =
        Boolean(match.refQuestionId) && !state.askedQuestions[match.refQuestionId];
      const matchTitle =
        (missingRefQuestion && match.titleBeforeQuestion) ||
        (match.titleByEvidence && match.titleByEvidence[evidenceId]) ||
        match.title;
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
      SLID.SFX.contradictionBoom();
      state.dialogueHistory[suspect.id].push({
        kind: "breakthrough",
        speaker: `💥 ВИКРИТТЯ: ${matchTitle.toUpperCase()} · ${suspect.name}`,
        text: reactionText
      });
      if (match.unlocksEvidence) {
        SLID.collectEvidence(match.unlocksEvidence, true);
        SLID.showToast("ОТРИМАНО НОВИЙ ФАЙЛ", data.evidence[match.unlocksEvidence].title);
      }
      if (!alreadyBroken) {
        SLID.showToast("СУПЕРЕЧНІСТЬ ВИКРИТО!", `${suspect.name}: ${matchTitle}`);
      }
    } else {
      SLID.SFX.forensicMiss();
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
        replyText = suspect.defaultDeflection || "«Я не знаю, як це пояснити.»";
      }
      state.dialogueHistory[suspect.id].push({
        kind: "miss",
        speaker: suspect.name,
        text: replyText
      });
    }

    if (ctx.rules && typeof ctx.rules.onEvidencePresented === "function") {
      ctx.rules.onEvidencePresented(suspect, evidenceId, match, ctx);
    }

    const queuedTwist = SLID.queueStoryEventIfMatched(suspect, evidenceId);
    if (queuedTwist && queuedTwist.dialogueHint) {
      state.dialogueHistory[suspect.id].push({
        kind: "system-hint",
        speaker: "👁️ СПОСТЕРЕЖЕННЯ",
        text: queuedTwist.dialogueHint
      });
    }

    SLID.saveState();
    SLID.updateCounters();
    renderInterrogations(true);
  }

  SLID.views.interrogations = () => renderInterrogations(false);

  Object.assign(SLID, {
    isQuestionUnlocked,
    isCrossQuestion,
    getNewQuestionCountForSuspect,
    cancelTypewriter,
    renderInterrogations,
    askQuestion,
    getPresentThumbHtml,
    renderPresentModalContent,
    openPresentModal,
    presentEvidenceToSuspect
  });
})((window.SLID = window.SLID || {}));
