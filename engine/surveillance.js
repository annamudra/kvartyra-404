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
          <p>Якщо помічаєте на зображенні важливу особу, підозрілу деталь або нестиковку — клікніть прямо по ній на кадрі (також зручно порівнювати 2 кадри поруч).</p>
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
      const clearTempPopovers = () => {
        screenEl
          .querySelectorAll(".forensic-miss-dot, .forensic-miss-bubble, .forensic-target-dot, .forensic-conclusion-popover")
          .forEach((el) => el.remove());
      };

      screenEl.addEventListener("click", (e) => {
        if (e.target.closest(".forensic-conclusion-popover") || e.target.closest("#cctv-open-zoom")) {
          return;
        }
        const rect = screenEl.getBoundingClientRect();
        const xPct = ((e.clientX - rect.left) / rect.width) * 100;
        const yPct = ((e.clientY - rect.top) / rect.height) * 100;
        const hit =
          hasAnalysis &&
          frame.analysis.hitBoxes.some(
            (b) => xPct >= b.x1 && xPct <= b.x2 && yPct >= b.y1 && yPct <= b.y2
          );

        if (hit) {
          const conclusion = frame.analysis.conclusion;
          if (conclusion && Array.isArray(conclusion.options) && conclusion.options.length) {
            SLID.SFX.pinKey();
            clearTempPopovers();

            const dot = document.createElement("div");
            dot.className = "forensic-target-dot";
            dot.style.left = `${xPct}%`;
            dot.style.top = `${yPct}%`;
            screenEl.appendChild(dot);

            const pop = document.createElement("div");
            const hCls = xPct < 28 ? "align-left" : xPct > 72 ? "align-right" : "align-center";
            const vCls = yPct > 55 ? "place-above" : "place-below";
            pop.className = `forensic-conclusion-popover ${hCls} ${vCls}`;
            pop.style.left = `${xPct}%`;
            pop.style.top = `${yPct}%`;
            pop.innerHTML = `
              <div class="forensic-pop-head">
                <span>${escapeHtml(conclusion.question || "Що тут не сходиться?")}</span>
                <button class="forensic-pop-close" type="button" aria-label="Закрити">✕</button>
              </div>
              <div class="forensic-pop-opts">
                ${conclusion.options
                  .map(
                    (opt) =>
                      `<button class="forensic-opt-btn" type="button" data-opt-id="${escapeHtml(opt.id)}">${escapeHtml(opt.label)}</button>`
                  )
                  .join("")}
              </div>
              <div class="forensic-pop-feedback"></div>
            `;
            pop.addEventListener("click", (ev) => ev.stopPropagation());
            pop.querySelector(".forensic-pop-close").addEventListener("click", () => {
              SLID.SFX.pinKey();
              clearTempPopovers();
            });
            const fbEl = pop.querySelector(".forensic-pop-feedback");
            pop.querySelectorAll(".forensic-opt-btn").forEach((btn) => {
              btn.addEventListener("click", () => {
                const chosen = conclusion.options.find((o) => o.id === btn.dataset.optId);
                if (!chosen) return;
                if (chosen.correct) {
                  SLID.SFX.forensicHit();
                  SLID.collectEvidence(frame.analysis.evidenceId, true);
                  SLID.showToast(
                    frame.analysis.toastTitle || "АНОМАЛІЮ ВИЯВЛЕНО!",
                    data.evidence[frame.analysis.evidenceId].title
                  );
                  renderSurveillance();
                } else {
                  SLID.SFX.forensicMiss();
                  btn.classList.add("is-wrong");
                  fbEl.textContent =
                    conclusion.wrongHint ||
                    "Не зовсім. Перевірте інші матеріали й порівняйте із сусідніми кадрами.";
                }
              });
            });
            screenEl.appendChild(pop);
            return;
          }

          SLID.SFX.forensicHit();
          SLID.collectEvidence(frame.analysis.evidenceId, true);
          SLID.showToast(
            frame.analysis.toastTitle || "АНОМАЛІЮ ВИЯВЛЕНО!",
            data.evidence[frame.analysis.evidenceId].title
          );
          renderSurveillance();
        } else {
          SLID.SFX.forensicMiss();
          clearTempPopovers();

          const miss = document.createElement("div");
          miss.className = "forensic-miss-dot";
          miss.style.left = `${xPct}%`;
          miss.style.top = `${yPct}%`;
          screenEl.appendChild(miss);
          setTimeout(() => miss.remove(), 920);

          const msg = hasAnalysis
            ? `✕ ${frame.analysis.missHint}`
            : "✕ На цьому кадрі аномалій не зафіксовано. Спробуйте уважно оглянути інші записи або порівняти кадри поруч.";
          const bubble = document.createElement("div");
          const hCls = xPct < 26 ? "align-left" : xPct > 74 ? "align-right" : "align-center";
          const vCls = yPct > 68 ? "place-above" : "place-below";
          bubble.className = `forensic-miss-bubble ${hCls} ${vCls}`;
          bubble.style.left = `${xPct}%`;
          bubble.style.top = `${yPct}%`;
          bubble.textContent = msg;
          screenEl.appendChild(bubble);
          setTimeout(() => bubble.remove(), 3600);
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
