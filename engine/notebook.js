// ============================================================================
// ПЛАТФОРМА «СЛІД» v4.0.0 — Блокнот, Картотека доказів, Дошка з нитками, Хронологія
// ============================================================================

(function (SLID) {
  "use strict";

  const { ctx, ui } = SLID;

  function getEvidenceMetaStatus(id) {
    const state = ctx.state;
    const data = ctx.data;
    if (!state || !data) {
      return { isNew: false, isLinkedOnBoard: false, isBoardNode: false, brokenBy: [] };
    }
    const isNew = state.unseenEvidence.includes(id);
    const links = (data.board && data.board.links) || [];
    const nodes = (data.board && data.board.nodes) || [];
    const isLinkedOnBoard = links.some(
      (lk) => state.boardLinksFound.includes(lk.id) && lk.pair.includes(id)
    );
    const isBoardNode = nodes.some((n) => n.id === id);

    const brokenBy = [];
    Object.values(data.suspects || {}).forEach((s) => {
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
    const state = ctx.state;
    if (!state || !state.unseenEvidence.includes(id)) return;
    state.unseenEvidence = state.unseenEvidence.filter((x) => x !== id);
    SLID.saveState();
    SLID.updateCounters();
    const card = document.querySelector(`.evidence-card[data-ev-id="${id}"]`);
    if (card) {
      card.classList.remove("is-new");
      const newPill = card.querySelector(".ev-status-pill.pill-new");
      if (newPill) newPill.remove();
    }
    updateEvidenceToolbarDynamic();
  }

  function markAllEvidenceSeen() {
    const state = ctx.state;
    if (!state || !state.unseenEvidence.length) return;
    state.unseenEvidence = [];
    SLID.saveState();
    SLID.updateCounters();
    renderEvidenceSection();
  }

  function getEvidencePreviewHtml(ev) {
    if (ctx.artifacts && typeof ctx.artifacts.renderPreview === "function") {
      const customHtml = ctx.artifacts.renderPreview(ev, ctx);
      if (customHtml) return customHtml;
    }
    return `
      <div class="ev-preview ev-prev-generic">
        <span class="ev-prev-big-ico">${ev.icon}</span>
        <span>${SLID.escapeHtml(ev.categoryLabel)}</span>
      </div>`;
  }

  function buildEvidenceLightboxContent(ev) {
    const state = ctx.state;
    const data = ctx.data;
    const escapeHtml = SLID.escapeHtml;
    const num = SLID.getEvidenceNumber(ev.id);
    const status = getEvidenceMetaStatus(ev.id);
    let artifactBody = "";
    let jumpBtn = null;
    let hideDetail = false;

    // 1. Зона місця події (усі кімнати)
    const zoneHit = SLID.findZoneByEvidenceId(ev.id);
    if (zoneHit) {
      artifactBody = zoneHit.zone.artifactHtml;
      jumpBtn = {
        label: `🏠 Оглянути у кімнаті «${zoneHit.room.name}»`,
        action: () => {
          state.activeRoom = zoneHit.room.id;
          state.selectedZone = zoneHit.zone.id;
          SLID.saveState();
          SLID.switchTab("apartment");
        }
      };
    } else if (ctx.artifacts && typeof ctx.artifacts.renderCustomLightbox === "function") {
      // 2. Кастомні документи конкретної справи
      const custom = ctx.artifacts.renderCustomLightbox(ev, ctx);
      if (custom) {
        artifactBody = custom.artifactBody || "";
        jumpBtn = custom.jumpBtn || null;
        hideDetail = Boolean(custom.hideDetail);
      }
    }

    // 3. Стандартні джерела зі смартфона та камер (якщо не перекрито вище)
    if (!artifactBody && data && data.phone) {
      const phone = data.phone;
      const chat = (phone.chats || []).find((c) => c.evidenceId === ev.id);
      const note = (phone.notes || []).find((n) => n.evidenceId === ev.id);

      if (chat) {
        const extractLabel = phone.extractSourceLabel || "Витяг зі смартфона";
        artifactBody = `
          <div class="doc-artifact ev-sheet-chat">
            <div class="ev-sheet-chat-head">
              ${
                chat.avatar
                  ? `<img loading="lazy" decoding="async" src="${chat.avatar}" alt="${escapeHtml(chat.name)}" class="ev-sheet-avatar" />`
                  : ""
              }
              <div>
                <strong>${escapeHtml(chat.name)}</strong>
                <span>${escapeHtml(chat.subtitle)} · ${escapeHtml(extractLabel)}</span>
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
            SLID.saveState();
            SLID.switchTab("phone");
          }
        };
      } else if (phone.smartHome && ev.id === phone.smartHome.evidenceId) {
        const sh = phone.smartHome;
        artifactBody = `
          <div class="doc-artifact doc-terminal">
            <div class="doc-head">${escapeHtml(sh.lightboxHead || "ЖУРНАЛ ДОМАШНЬОЇ МЕРЕЖІ ТА ПРИСТРОЇВ")}</div>
            <div class="ev-sheet-subhead">${escapeHtml(sh.wifiSectionTitle || "📶 WI-FI РОУТЕР")}</div>
            ${(sh.wifiLogs || [])
              .map(
                (w) =>
                  `<div class="lab-row"><span><code>${escapeHtml(w.time)}</code> · ${escapeHtml(w.device)}</span><strong>${escapeHtml(w.event)}</strong></div>`
              )
              .join("")}
            <div class="ev-sheet-subhead" style="margin-top:12px;">${escapeHtml(sh.speakerSectionTitle || "🔊 АУДІОПРИСТРІЙ")}</div>
            ${(sh.speakerLogs || [])
              .map(
                (s) =>
                  `<div class="lab-row"><span><code>${escapeHtml(s.time)}</code></span><strong>${escapeHtml(s.action)}</strong></div>`
              )
              .join("")}
          </div>`;
        jumpBtn = {
          label: "📱 Відкрити «Дім» у телефоні",
          action: () => {
            state.phoneView = "smarthome";
            state.phoneSubId = null;
            SLID.saveState();
            SLID.switchTab("phone");
          }
        };
      } else if (phone.galleryEvidenceId && ev.id === phone.galleryEvidenceId) {
        artifactBody = `
          <div class="ev-sheet-gallery">
            ${(phone.gallery || [])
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
            SLID.saveState();
            SLID.switchTab("phone");
          }
        };
      } else if (note) {
        artifactBody = `
          <div class="doc-artifact doc-terminal">
            <div class="doc-head">🔓 РОЗШИФРОВАНА НОТАТКА · ${escapeHtml(note.date.toUpperCase())} · PIN ${escapeHtml(note.pin || "")}</div>
            <h4 style="margin-bottom:10px; font-family:var(--font-serif); color:#fff;">${escapeHtml(note.title.replace(/^🔒\s*/, ""))}</h4>
            <pre>${escapeHtml(note.content)}</pre>
          </div>`;
        jumpBtn = {
          label: "📱 Відкрити «Нотатки» у телефоні",
          action: () => {
            state.phoneView = "notes";
            state.phoneSubId = note.id;
            SLID.saveState();
            SLID.switchTab("phone");
          }
        };
      }
    }

    if (!artifactBody && data && data.surveillance) {
      const surv = data.surveillance;
      const frame = (surv.cctvFrames || []).find((f) => f.analysis && f.analysis.evidenceId === ev.id);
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
          </div>`;
        jumpBtn = {
          label: "📹 Відкрити кадр у розділі «Камери»",
          action: () => {
            state.activeCctv = frame.id;
            state.compareMode = false;
            SLID.saveState();
            SLID.switchTab("surveillance");
          }
        };
      } else if (surv.parkingEvidenceId && ev.id === surv.parkingEvidenceId) {
        hideDetail = true;
        artifactBody = `
          <div class="doc-artifact doc-terminal">
            <div class="doc-head">${escapeHtml(surv.parkingLightboxHead || "ЖУРНАЛ ПРОПУСКНОГО ПУНКТУ")}</div>
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr><th>Час</th><th>Напрямок</th><th>Транспорт</th><th>Пропуск</th></tr>
                </thead>
                <tbody>
                  ${(surv.parkingLog || [])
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
          action: () => SLID.switchTab("surveillance")
        };
      }
    }

    const pills = [];
    if (status.isLinkedOnBoard) pills.push(`<span class="ev-status-pill pill-board">🧵 Пов’язано на дошці</span>`);
    if (status.brokenBy.length) {
      pills.push(`<span class="ev-status-pill pill-hit">💥 Викрито: ${escapeHtml(status.brokenBy.join(", "))}</span>`);
    }

    const html = `
      <div class="ev-lightbox-sheet" data-cat="${ev.category}">
        <div class="ev-lb-meta">
          <div class="ev-lb-meta-left">
            <span class="ev-code">ДОКАЗ № ${num}</span>
            <span class="ev-cat-pill" data-cat="${ev.category}">${SLID.getCategoryIcon(ev.category)} ${escapeHtml(ev.categoryLabel)}</span>
          </div>
          ${pills.length ? `<div class="ev-status-row">${pills.join("")}</div>` : ""}
        </div>

        <h3 class="ev-lb-title">${escapeHtml(ev.title)}</h3>

        <div class="ev-lb-artifact">${artifactBody}</div>

        ${
          !hideDetail && ev.detail
            ? `<div class="ev-lb-note">
                <div class="ev-lb-note-label">ПРОТОКОЛ ФІКСАЦІЇ</div>
                <p>${escapeHtml(ev.detail)}</p>
              </div>`
            : ""
        }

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
    const data = ctx.data;
    const ev = data && data.evidence && data.evidence[id];
    if (!ev) return;
    SLID.SFX.pinKey();
    markEvidenceSeen(id);
    const { html, jumpBtn } = buildEvidenceLightboxContent(ev);
    SLID.openLightboxHtml(html, `ДОКАЗ № ${SLID.getEvidenceNumber(id)} · ${ev.short}`);

    const stage = document.getElementById("lightbox-stage");
    if (!stage) return;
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
        SLID.switchTab("notebook");
        SLID.switchSubtab("board");
      });
    }
  }

  function updateEvidenceToolbarDynamic() {
    const state = ctx.state;
    if (!state) return;
    const totalEv = SLID.getEvidenceOrder().length;
    const collected = state.collectedEvidence.length;
    const pct = totalEv > 0 ? Math.round((collected / totalEv) * 100) : 0;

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
      expandBtn.classList.toggle("active", ui.evidenceExpandAll);
      expandBtn.textContent = ui.evidenceExpandAll ? "▴ Згорнути описи" : "▾ Усі описи";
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
            <span class="ev-progress-nums"><strong id="ev-tb-count">0 / 0</strong> <span id="ev-tb-pct" class="muted">0%</span></span>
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
        ui.evidenceSearchQuery = input.value;
        clearBtn.classList.toggle("hidden", !ui.evidenceSearchQuery.trim());
        renderEvidenceGrid();
      });
      clearBtn.addEventListener("click", () => {
        ui.evidenceSearchQuery = "";
        input.value = "";
        clearBtn.classList.add("hidden");
        renderEvidenceGrid();
        input.focus();
      });

      document.getElementById("ev-expand-all-btn").addEventListener("click", () => {
        SLID.SFX.pinKey();
        ui.evidenceExpandAll = !ui.evidenceExpandAll;
        if (ui.evidenceExpandAll && ctx.state) {
          ctx.state.collectedEvidence.forEach((id) => ui.expandedEvidenceIds.add(id));
        } else {
          ui.expandedEvidenceIds.clear();
        }
        updateEvidenceToolbarDynamic();
        renderEvidenceGrid();
      });
    }

    const input = document.getElementById("evidence-search");
    const clearBtn = document.getElementById("evidence-search-clear");
    if (input && input.value !== ui.evidenceSearchQuery) {
      input.value = ui.evidenceSearchQuery;
    }
    if (clearBtn) {
      clearBtn.classList.toggle("hidden", !ui.evidenceSearchQuery.trim());
    }
    updateEvidenceToolbarDynamic();
  }

  function renderEvidenceFilters() {
    const state = ctx.state;
    const data = ctx.data;
    if (!state || !data) return;
    const escapeHtml = SLID.escapeHtml;
    const collectedObjs = state.collectedEvidence.map((id) => data.evidence[id]).filter(Boolean);
    const filtersEl = document.getElementById("evidence-filters");
    if (!filtersEl) return;

    filtersEl.innerHTML = SLID.getEvidenceCategories()
      .map((c) => {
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
      })
      .join("");

    filtersEl.querySelectorAll("[data-f]").forEach((b) => {
      b.addEventListener("click", () => {
        SLID.SFX.pinKey();
        state.evidenceFilter = b.dataset.f;
        renderEvidenceFilters();
        renderEvidenceGrid();
      });
    });
  }

  function renderEvidenceGrid() {
    const state = ctx.state;
    const data = ctx.data;
    const gridEl = document.getElementById("evidence-grid");
    if (!gridEl || !state || !data) return;
    const escapeHtml = SLID.escapeHtml;

    const q = ui.evidenceSearchQuery.trim().toLowerCase();
    const filtered = state.collectedEvidence
      .map((id) => data.evidence[id])
      .filter(Boolean)
      .filter((ev) => state.evidenceFilter === "all" || ev.category === state.evidenceFilter)
      .filter((ev) => {
        if (!q) return true;
        const num = SLID.getEvidenceNumber(ev.id);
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
              ? `Нічого не знайдено за запитом «${escapeHtml(ui.evidenceSearchQuery.trim())}».`
              : "У цьому розділі ти ще не зафіксувала жодного доказу — досліди відповідні локації справи."
          }</p>
          <button id="ev-reset-filter-btn" class="btn btn-secondary btn-sm" type="button">Показати всі знайдені (${state.collectedEvidence.length})</button>
        </div>
      `;
      const resetBtn = document.getElementById("ev-reset-filter-btn");
      if (resetBtn) {
        resetBtn.addEventListener("click", () => {
          state.evidenceFilter = "all";
          ui.evidenceSearchQuery = "";
          renderEvidenceSection();
        });
      }
      return;
    }

    gridEl.innerHTML = filtered
      .map((ev) => {
        const num = SLID.getEvidenceNumber(ev.id);
        const status = getEvidenceMetaStatus(ev.id);
        const matchInDetailOnly =
          Boolean(q) &&
          !`${num} ${ev.title} ${ev.summary}`.toLowerCase().includes(q) &&
          ev.detail.toLowerCase().includes(q);
        const isExpanded = ui.expandedEvidenceIds.has(ev.id) || matchInDetailOnly;

        const statusPills = [];
        if (status.isNew) statusPills.push(`<span class="ev-status-pill pill-new">✨ Новий</span>`);
        if (status.isLinkedOnBoard) {
          statusPills.push(
            `<span class="ev-status-pill pill-board" title="З’єднано червоною ниткою на Дошці">🧵 На дошці</span>`
          );
        }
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
                  <span class="ev-cat-pill" data-cat="${ev.category}">${SLID.getCategoryIcon(ev.category)} ${escapeHtml(ev.categoryLabel)}</span>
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
        SLID.SFX.pinKey();
        markEvidenceSeen(id);
        const card = btn.closest(".evidence-card");
        const box = card && card.querySelector(".ev-detail-box");
        const currentlyOpen = Boolean(card && card.classList.contains("is-expanded"));
        const nowOpen = !currentlyOpen;
        if (nowOpen) {
          ui.expandedEvidenceIds.add(id);
        } else {
          ui.expandedEvidenceIds.delete(id);
          if (ui.evidenceExpandAll) {
            ui.evidenceExpandAll = false;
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

  function renderDetectiveBoard() {
    const state = ctx.state;
    const data = ctx.data;
    if (!state || !data || !data.board) return;
    const escapeHtml = SLID.escapeHtml;

    const statusEl = document.getElementById("board-status-bar");
    const gridEl = document.getElementById("board-grid");
    if (!statusEl || !gridEl) return;

    const foundLinks = state.boardLinksFound;
    const selEv = ui.selectedBoardNode ? data.evidence[ui.selectedBoardNode] : null;
    statusEl.innerHTML = `
      <div>
        ${
          selEv
            ? `🧵 Обрано: <strong>${selEv.icon} ${escapeHtml(selEv.short)}</strong> — тепер натисни на другий доказ, який утворює з ним пару або суперечність!`
            : `🧵 Натискай на дві пов’язані картки доказів, щоб натягнути між ними <strong>червону нитку</strong> й підтвердити дедукцію.`
        }
      </div>
      <div><strong style="color:var(--amber);">Зв’язків: ${foundLinks.length} / ${data.board.links.length}</strong></div>
    `;

    const linkedNodeIds = new Set();
    data.board.links.forEach((lk) => {
      if (foundLinks.includes(lk.id)) {
        lk.pair.forEach((id) => linkedNodeIds.add(id));
      }
    });

    gridEl.innerHTML = data.board.nodes
      .map((node) => {
        const unlocked = SLID.hasEvidence(node.id);
        const ev = data.evidence[node.id];
        const isSel = ui.selectedBoardNode === node.id;
        const isLinked = linkedNodeIds.has(node.id);

        if (!unlocked || !ev) {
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
              <span class="board-card-num">№ ${SLID.getEvidenceNumber(node.id)}</span>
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

    const dedEl = document.getElementById("board-deductions");
    if (dedEl) {
      const activeLinks = data.board.links.filter((lk) => foundLinks.includes(lk.id));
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
    }

    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(drawBoardStrings);
    }
  }

  function confirmBoardLink(match) {
    const state = ctx.state;
    if (!state || !match) return;
    if (!state.boardLinksFound.includes(match.id)) {
      state.boardLinksFound.push(match.id);
      SLID.saveState();
      SLID.updateCounters();
      SLID.SFX.threadConnect();
      SLID.showToast("ЗВ’ЯЗОК ПІДТВЕРДЖЕНО!", `🧵 ${match.title}`);
    }
    renderDetectiveBoard();
  }

  function shuffleArray(list) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function openBoardDeductionModal(match) {
    const data = ctx.data;
    const modal = document.getElementById("board-deduction-modal");
    const body = document.getElementById("board-deduction-body");
    const titleEl = document.getElementById("deduction-modal-title");
    const ded = match && match.deduction;

    if (!modal || !body || !ded || !Array.isArray(ded.options) || !ded.options.length) {
      confirmBoardLink(match);
      return;
    }

    const escapeHtml = SLID.escapeHtml;
    const evA = data && data.evidence ? data.evidence[match.pair[0]] : null;
    const evB = data && data.evidence ? data.evidence[match.pair[1]] : null;
    const labelA = evA ? `${evA.icon} ${escapeHtml(evA.short)}` : escapeHtml(match.pair[0]);
    const labelB = evB ? `${evB.icon} ${escapeHtml(evB.short)}` : escapeHtml(match.pair[1]);

    if (titleEl) {
      titleEl.textContent = "Сформулюй висновок";
    }

    const shuffled = shuffleArray(ded.options);
    body.innerHTML = `
      <div class="deduction-pair">
        <span class="deduction-chip">${labelA}</span>
        <span class="deduction-thread-sep" aria-hidden="true">━━━</span>
        <span class="deduction-chip">${labelB}</span>
      </div>
      <p class="deduction-question">${escapeHtml(ded.question)}</p>
      <div class="deduction-options" role="group" aria-label="Варіанти висновку">
        ${shuffled
          .map(
            (opt) => `
          <button class="deduction-opt-btn" type="button" data-deduction-opt="${escapeHtml(opt.id)}">
            ${escapeHtml(opt.text)}
          </button>
        `
          )
          .join("")}
      </div>
      <div id="deduction-feedback" class="deduction-feedback hidden" role="status" aria-live="polite"></div>
    `;

    const feedbackEl = body.querySelector("#deduction-feedback");
    const optionButtons = Array.from(body.querySelectorAll(".deduction-opt-btn"));
    let solved = false;

    optionButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        if (solved || btn.disabled) return;
        const opt = ded.options.find((item) => item.id === btn.dataset.deductionOpt);
        if (!opt) return;

        if (opt.correct) {
          solved = true;
          optionButtons.forEach((b) => {
            b.disabled = true;
          });
          btn.classList.add("is-correct");
          if (feedbackEl) {
            feedbackEl.classList.remove("hidden");
            feedbackEl.classList.add("ok");
            feedbackEl.textContent = `✓ ${match.title}: ${match.conclusion}`;
          }
          confirmBoardLink(match);

          const isReduced =
            document.documentElement.classList.contains("reduced-motion") ||
            (typeof window.matchMedia === "function" &&
              window.matchMedia("(prefers-reduced-motion: reduce)").matches);
          setTimeout(() => {
            modal.classList.add("hidden");
          }, isReduced ? 180 : 620);
        } else {
          SLID.SFX.forensicMiss();
          btn.classList.add("is-wrong");
          btn.disabled = true;
          if (feedbackEl) {
            feedbackEl.classList.remove("hidden", "ok");
            feedbackEl.textContent =
              opt.wrongNote || "Цей висновок не узгоджується з фактами — звір деталі ще раз.";
          }
        }
      });
    });

    modal.classList.remove("hidden");
  }

  function handleBoardCardClick(nodeId) {
    const state = ctx.state;
    const data = ctx.data;
    if (!state || !data || !data.board) return;

    if (!ui.selectedBoardNode) {
      SLID.SFX.pinKey();
      ui.selectedBoardNode = nodeId;
      renderDetectiveBoard();
      return;
    }
    if (ui.selectedBoardNode === nodeId) {
      ui.selectedBoardNode = null;
      renderDetectiveBoard();
      return;
    }

    const a = ui.selectedBoardNode;
    const b = nodeId;
    const match = data.board.links.find(
      (lk) => (lk.pair[0] === a && lk.pair[1] === b) || (lk.pair[0] === b && lk.pair[1] === a)
    );

    ui.selectedBoardNode = null;
    if (match) {
      if (!state.boardLinksFound.includes(match.id)) {
        renderDetectiveBoard();
        if (match.deduction && Array.isArray(match.deduction.options) && match.deduction.options.length) {
          SLID.SFX.pinKey();
          openBoardDeductionModal(match);
        } else {
          confirmBoardLink(match);
        }
        return;
      } else {
        SLID.showToast("ДОШКА ЗВ’ЯЗКІВ", "Ця червона нитка вже натягнута!");
      }
    } else {
      SLID.SFX.forensicMiss();
      SLID.showToast("НЕМАЄ ПРЯМОГО ЗВ’ЯЗКУ", "Ці два докази напряму не утворюють пару — спробуй інше поєднання.");
    }
    renderDetectiveBoard();
  }

  function drawBoardStrings() {
    const state = ctx.state;
    const data = ctx.data;
    const wrap = document.getElementById("corkboard-wrap");
    const svg = document.getElementById("board-svg");
    if (!state || !data || !data.board || !wrap || !svg || wrap.offsetParent === null) return;

    const wrapRect = wrap.getBoundingClientRect();
    svg.setAttribute("viewBox", `0 0 ${wrapRect.width} ${wrapRect.height}`);
    svg.innerHTML = "";

    data.board.links.forEach((lk) => {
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

  function renderNotebook() {
    const state = ctx.state;
    const data = ctx.data;
    if (!state || !data) return;
    const escapeHtml = SLID.escapeHtml;

    SLID.syncNotebookBackButton();

    renderEvidenceSection();

    if (state.activeSubtab === "board") {
      renderDetectiveBoard();
    }

    const tlEl = document.getElementById("timeline-list");
    if (tlEl) {
      const nightTimelineHtml = (data.timeline || [])
        .map((item) => {
          const unlocked =
            item.requires.some((id) => SLID.hasEvidence(id)) &&
            (!item.requiresBreak || Boolean(state.brokenConfrontations[item.requiresBreak]));
          return `
            <div class="timeline-node ${unlocked ? (item.alert ? "alert" : "") : "locked"}">
              <div class="timeline-time">${escapeHtml(item.time)}</div>
              <div>${unlocked ? escapeHtml(item.text) : "??? — Подія ще не підтверджена доказами"}</div>
            </div>
          `;
        })
        .join("");

      const activeTwists = SLID.getActiveStoryEvents();
      const totalTwists = SLID.getStoryEventsList().length;
      const twistsTimelineHtml = activeTwists.length
        ? `
          <div class="timeline-section-divider">⚡ ПОВОРОТИ ПІД ЧАС ТВОГО РОЗСЛІДУВАННЯ (${activeTwists.length} / ${totalTwists})</div>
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
          const ev = SLID.getStoryEventById(btn.dataset.replayTwist);
          const meta = state.triggeredEventMeta && state.triggeredEventMeta[btn.dataset.replayTwist];
          if (ev) {
            SLID.SFX.pinKey();
            SLID.openStoryEventModal(ev, meta ? meta.evidenceId : null, true);
          }
        });
      });
    }

    const notesArea = document.getElementById("player-notes");
    if (notesArea && notesArea.value !== state.playerNotes) {
      notesArea.value = state.playerNotes;
    }

    if (SLID.renderVerdictForm) {
      SLID.renderVerdictForm();
    }
  }

  SLID.views.notebook = renderNotebook;

  Object.assign(SLID, {
    getEvidenceMetaStatus,
    markEvidenceSeen,
    markAllEvidenceSeen,
    getEvidencePreviewHtml,
    buildEvidenceLightboxContent,
    openEvidenceLightbox,
    updateEvidenceToolbarDynamic,
    ensureEvidenceToolbar,
    renderEvidenceFilters,
    renderEvidenceGrid,
    renderEvidenceSection,
    renderDetectiveBoard,
    confirmBoardLink,
    openBoardDeductionModal,
    handleBoardCardClick,
    drawBoardStrings,
    renderNotebook
  });
})((window.SLID = window.SLID || {}));
