// ============================================================================
// ПЛАТФОРМА «СЛІД» v4.0.0 — Камери спостереження, клік-експертиза та журнал КПП
// ============================================================================

(function (SLID) {
  "use strict";

  const { ctx } = SLID;

  function renderSurveillance() {
    const state = ctx.state;
    const data = ctx.data;
    if (!state || !data || !data.surveillance) return;
    const surv = data.surveillance;
    const escapeHtml = SLID.escapeHtml;

    const weatherEl = document.getElementById("weather-banner");
    if (weatherEl) {
      weatherEl.innerHTML = `🌧️ <strong>Зведення об’єкта:</strong> ${escapeHtml(surv.weather || "")}`;
    }

    const compareBtn = document.getElementById("toggle-compare-btn");
    if (compareBtn) {
      compareBtn.textContent = state.compareMode
        ? "◀ Повернутись до огляду й експертизи"
        : "⚖️ Порівняти 2 кадри поруч";
    }

    const singleView = document.getElementById("cctv-single-view");
    const compareView = document.getElementById("cctv-compare-view");
    if (singleView) singleView.classList.toggle("hidden", state.compareMode);
    if (compareView) compareView.classList.toggle("hidden", !state.compareMode);

    if (!state.compareMode) {
      renderCctvSingle();
    } else {
      renderCctvCompare();
    }

    const tbody = document.querySelector("#parking-table tbody");
    if (tbody) {
      tbody.innerHTML = (surv.parkingLog || [])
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
    }

    const parkBtn = document.getElementById("log-parking-btn");
    if (parkBtn) {
      const parkLogged = Boolean(surv.parkingEvidenceId && SLID.hasEvidence(surv.parkingEvidenceId));
      parkBtn.classList.toggle("logged", parkLogged);
      parkBtn.textContent = parkLogged ? "✓ У Блокноті" : "📌 Зафіксувати в докази";
    }

    const extraEl = document.getElementById("extra-case-files");
    if (extraEl) {
      extraEl.innerHTML = (surv.extraFiles || [])
        .map((item) => {
          const hasFile = Boolean(item.evidenceId && SLID.hasEvidence(item.evidenceId));
          const ev = item.evidenceId && data.evidence[item.evidenceId];
          const title = hasFile ? item.unlockedTitle : item.lockedTitle;
          const desc = hasFile && ev ? ev.detail : item.lockedText;
          return `
            <div class="extra-file-card ${hasFile ? "unlocked" : ""}">
              <strong>${escapeHtml(title)}</strong>
              <p>${escapeHtml(desc)}</p>
            </div>
          `;
        })
        .join("");
    }
  }

  function renderCctvSingle() {
    const state = ctx.state;
    const data = ctx.data;
    if (!state || !data || !data.surveillance) return;
    const frames = data.surveillance.cctvFrames || [];
    const escapeHtml = SLID.escapeHtml;

    const thumbs = document.getElementById("cctv-thumbs");
    if (!thumbs) return;
    thumbs.innerHTML = frames
      .map((f) => {
        const solved = f.analysis && SLID.hasEvidence(f.analysis.evidenceId);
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
        SLID.SFX.pinKey();
        state.activeCctv = b.dataset.cam;
        SLID.saveState();
        renderCctvSingle();
      });
    });

    const frame = frames.find((f) => f.id === state.activeCctv) || frames[0];
    const viewer = document.getElementById("cctv-viewer");
    if (!frame || !viewer) return;

    const hasAnalysis = Boolean(frame.analysis);
    const isSolved = hasAnalysis && SLID.hasEvidence(frame.analysis.evidenceId);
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
      SLID.openLightboxImage(frame.image, `${frame.camera} · ${frame.time}`);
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
          SLID.SFX.forensicHit();
          SLID.collectEvidence(frame.analysis.evidenceId, true);
          SLID.showToast(
            frame.analysis.toastTitle || "АНОМАЛІЮ ВИЯВЛЕНО!",
            data.evidence[frame.analysis.evidenceId].title
          );
          renderSurveillance();
        } else {
          SLID.SFX.forensicMiss();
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
    const state = ctx.state;
    const data = ctx.data;
    if (!state || !data || !data.surveillance) return;
    const frames = data.surveillance.cctvFrames || [];
    const escapeHtml = SLID.escapeHtml;

    const leftSel = document.getElementById("compare-left-select");
    const rightSel = document.getElementById("compare-right-select");
    const grid = document.getElementById("compare-grid");
    if (!leftSel || !rightSel || !grid) return;

    const opts = frames.map((f) => `<option value="${f.id}">${escapeHtml(f.time)}</option>`).join("");
    leftSel.innerHTML = opts;
    rightSel.innerHTML = opts;
    leftSel.value = state.compareLeft;
    rightSel.value = state.compareRight;

    const f1 = frames.find((f) => f.id === state.compareLeft) || frames[0];
    const f2 = frames.find((f) => f.id === state.compareRight) || frames[1] || frames[0];
    if (!f1 || !f2) return;

    grid.innerHTML = [f1, f2]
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

    grid.querySelectorAll("[data-cmp-zoom]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const f = btn.dataset.cmpZoom === "0" ? f1 : f2;
        SLID.openLightboxImage(f.image, `${f.camera} · ${f.time}`);
      });
    });
  }

  SLID.views.surveillance = renderSurveillance;

  Object.assign(SLID, {
    renderSurveillance,
    renderCctvSingle,
    renderCctvCompare
  });
})((window.SLID = window.SLID || {}));
