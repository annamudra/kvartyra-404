// ============================================================================
// ПЛАТФОРМА «СЛІД» v4.0.0 — Фінальний вердикт, оцінка фіналу та Canvas-шеринг
// ============================================================================

(function (SLID) {
  "use strict";

  const { ctx } = SLID;

  function getTotalConfrontationsCount() {
    const suspects = (ctx.data && ctx.data.suspects) || {};
    return Object.values(suspects).reduce(
      (sum, s) => sum + ((s && Array.isArray(s.confrontations)) ? s.confrontations.length : 0),
      0
    );
  }

  function renderVerdictForm() {
    const state = ctx.state;
    const data = ctx.data;
    const wrap = document.getElementById("verdict-form-wrap");
    if (!wrap || !state || !data || !data.verdict) return;
    const escapeHtml = SLID.escapeHtml;

    const meta = data.meta || {};
    const nightLabel = meta.nightLabel || "цієї ночі";
    const reconBtnLabel = meta.reconstructionButtonLabel || "🎬 Повний розбір ночі";

    const count = state.collectedEvidence.length;
    const totalEv = Object.keys(data.evidence || {}).length;
    const totalLinks = (data.board && Array.isArray(data.board.links)) ? data.board.links.length : 0;
    const activeTwists = SLID.getActiveStoryEvents();
    const totalTwists = SLID.getStoryEventsList().length;
    const styleInfo = SLID.getInvestigationStyle(activeTwists);
    const canSeeRecon = state.solvedTrueEnding || (state.unlockedEndings || []).includes("true_ending");

    const warnThreshold = (data.verdict && Number.isFinite(data.verdict.warnThreshold)) ? data.verdict.warnThreshold : Math.ceil(totalEv * 0.65);
    const warn =
      count < warnThreshold
        ? `<div class="verdict-warn">⚠️ У Вас поки зібрано <strong>${count} із ${totalEv}</strong> доказів. Ви можете висунути звинувачення вже зараз, але ризикуєте пропустити вирішальний поворот!</div>`
        : `<div class="verdict-warn" style="background:var(--green-soft); border-color:rgba(62,207,142,0.4); color:#b8f5d8;">✓ Зібрано <strong>${count} із ${totalEv}</strong> доказів · Червоних ниток: <strong>${state.boardLinksFound.length} / ${totalLinks}</strong>. Ви готові скласти повну картину ${escapeHtml(nightLabel)}!</div>`;

    const twistsSummaryHtml =
      activeTwists.length === 0
        ? `<span>${styleInfo.icon} Хід справи: <strong>${escapeHtml(styleInfo.label)}</strong> <span class="muted">(0 / ${totalTwists} поворотів · без витоків)</span></span>`
        : `
          <div class="verdict-twists-wrap">
            <span>⚡ Живі повороти в цій справі: <strong>${activeTwists.length} / ${totalTwists}</strong></span>
            <div class="verdict-twist-chips">
              ${activeTwists
                .map(
                  (ev) =>
                    `<button class="verdict-twist-chip ${ev.tone || "amber"}" data-verdict-twist="${ev.id}" type="button">${ev.icon} ${escapeHtml(ev.shortTitle)}</button>`
                )
                .join("")}
            </div>
          </div>
        `;

    wrap.innerHTML = `
      <span class="eyebrow">ФІНАЛЬНЕ ВИКРИТТЯ · ПОТРІБНІ ТОЧНІ ВИСНОВКИ</span>
      <h3 style="font-family:var(--font-serif); font-size:1.5rem; margin-bottom:14px;">Подайте остаточний звіт слідчому</h3>
      <div class="endings-badge-row">
        ${twistsSummaryHtml}
        ${
          canSeeRecon
            ? `<button id="verdict-recon-btn" class="btn btn-amber btn-sm" type="button">${escapeHtml(reconBtnLabel)}</button>`
            : `<span class="muted" style="font-size:0.78rem;">Повний розбір ночі відкриється після істинного фіналу</span>`
        }
      </div>
      ${warn}
      ${data.verdict.questions
        .map(
          (q) => `
          <div class="verdict-q">
            <div class="verdict-q-label">${escapeHtml(q.label)}</div>
            <div class="verdict-options">
              ${q.options
                .map((opt) => {
                  const checked = state.verdictDraft[q.id] === opt.value;
                  return `
                    <label class="verdict-radio ${checked ? "selected" : ""}">
                      <input type="radio" name="vq_${q.id}" value="${opt.value}" ${checked ? "checked" : ""} />
                      <span>${escapeHtml(opt.label)}</span>
                    </label>
                  `;
                })
                .join("")}
            </div>
          </div>
        `
        )
        .join("")}
      <button id="submit-verdict-btn" class="btn btn-primary btn-lg" type="button">
        ⚖️ Оголосити вердикт
      </button>
    `;

    const reconBtn = wrap.querySelector("#verdict-recon-btn");
    if (reconBtn) {
      reconBtn.addEventListener("click", openReconstructionModal);
    }

    wrap.querySelectorAll("[data-verdict-twist]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ev = SLID.getStoryEventById(btn.dataset.verdictTwist);
        const metaInfo = state.triggeredEventMeta && state.triggeredEventMeta[btn.dataset.verdictTwist];
        if (ev) {
          SLID.SFX.pinKey();
          SLID.openStoryEventModal(ev, metaInfo ? metaInfo.evidenceId : null, true);
        }
      });
    });

    wrap.querySelectorAll('input[type="radio"]').forEach((inp) => {
      inp.addEventListener("change", () => {
        SLID.SFX.pinKey();
        const qid = inp.name.replace("vq_", "");
        state.verdictDraft[qid] = inp.value;
        SLID.saveState();
        renderVerdictForm();
      });
    });

    wrap.querySelector("#submit-verdict-btn").addEventListener("click", evaluateVerdict);
  }

  function openReconstructionModal() {
    const data = ctx.data;
    if (!data) return;
    SLID.SFX.pinKey();
    const modal = document.getElementById("reconstruction-modal");
    const body = document.getElementById("recon-body");
    if (!modal || !body) return;
    const escapeHtml = SLID.escapeHtml;

    body.innerHTML = (data.fullReconstruction || [])
      .map(
        (step) => `
        <div class="recon-item">
          <div class="recon-time">${escapeHtml(step.time)}</div>
          <div class="recon-title">${escapeHtml(step.title)}</div>
          <div class="recon-text">${escapeHtml(step.text)}</div>
        </div>
      `
      )
      .join("");
    modal.classList.remove("hidden");
  }

  function drawRoundedRectPath(c2d, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    c2d.beginPath();
    c2d.moveTo(x + rad, y);
    c2d.arcTo(x + w, y, x + w, y + h, rad);
    c2d.arcTo(x + w, y + h, x, y + h, rad);
    c2d.arcTo(x, y + h, x, y, rad);
    c2d.arcTo(x, y, x + w, y, rad);
    c2d.closePath();
  }

  function drawDetectiveShareCard(canvas, payload) {
    if (!canvas || typeof canvas.getContext !== "function") return;
    const W = 1200;
    const H = 675;
    canvas.width = W;
    canvas.height = H;
    const c2d = canvas.getContext("2d");
    if (!c2d) return;

    const meta = (ctx.data && ctx.data.meta) || {};
    const caseCode = (meta.caseCode || "СПРАВА").toUpperCase();
    const caseTitle = meta.title || "Детективна справа";
    const shareHost = meta.shareHostLabel || "";

    const accent =
      payload.tone === "success"
        ? "#3ecf8e"
        : payload.tone === "warning"
          ? "#e6aa3e"
          : "#e05252";
    const accentSoft =
      payload.tone === "success"
        ? "rgba(62, 207, 142, 0.16)"
        : payload.tone === "warning"
          ? "rgba(230, 170, 62, 0.18)"
          : "rgba(224, 82, 82, 0.18)";

    const bg = c2d.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#080c14");
    bg.addColorStop(0.55, "#0f1728");
    bg.addColorStop(1, "#070a11");
    c2d.fillStyle = bg;
    c2d.fillRect(0, 0, W, H);

    const glow1 = c2d.createRadialGradient(180, 120, 20, 180, 120, 420);
    glow1.addColorStop(0, "rgba(230, 170, 62, 0.14)");
    glow1.addColorStop(1, "rgba(230, 170, 62, 0)");
    c2d.fillStyle = glow1;
    c2d.fillRect(0, 0, W, H);

    const glow2 = c2d.createRadialGradient(1020, 560, 20, 1020, 560, 440);
    glow2.addColorStop(0, accentSoft);
    glow2.addColorStop(1, "rgba(0, 0, 0, 0)");
    c2d.fillStyle = glow2;
    c2d.fillRect(0, 0, W, H);

    c2d.strokeStyle = "rgba(148, 178, 224, 0.055)";
    c2d.lineWidth = 1;
    for (let x = 40; x < W; x += 40) {
      c2d.beginPath();
      c2d.moveTo(x, 0);
      c2d.lineTo(x, H);
      c2d.stroke();
    }
    for (let y = 40; y < H; y += 40) {
      c2d.beginPath();
      c2d.moveTo(0, y);
      c2d.lineTo(W, y);
      c2d.stroke();
    }

    drawRoundedRectPath(c2d, 28, 28, W - 56, H - 56, 22);
    c2d.strokeStyle = "rgba(255, 255, 255, 0.11)";
    c2d.lineWidth = 1.5;
    c2d.stroke();

    drawRoundedRectPath(c2d, 36, 36, W - 72, H - 72, 16);
    c2d.strokeStyle = "rgba(230, 170, 62, 0.22)";
    c2d.lineWidth = 1;
    c2d.stroke();

    c2d.fillStyle = "#e6aa3e";
    c2d.font = '600 18px "JetBrains Mono", monospace';
    c2d.fillText(`СЛІД · ${caseCode} · КАРТКА ДЕТЕКТИВА`, 68, 86);

    drawRoundedRectPath(c2d, W - 266, 62, 198, 34, 17);
    c2d.fillStyle = "rgba(255, 255, 255, 0.06)";
    c2d.fill();
    c2d.strokeStyle = "rgba(255, 255, 255, 0.16)";
    c2d.stroke();
    c2d.fillStyle = "#cbd5e6";
    c2d.font = '600 14px "JetBrains Mono", monospace';
    c2d.textAlign = "center";
    c2d.fillText("БЕЗ СПОЙЛЕРІВ", W - 167, 84);
    c2d.textAlign = "left";

    c2d.fillStyle = "#f4f6fb";
    c2d.font = '700 62px "Playfair Display", Georgia, serif';
    c2d.fillText(caseTitle, 68, 166);

    c2d.fillStyle = accent;
    c2d.font = '600 24px "Inter", system-ui, sans-serif';
    c2d.fillText(`${payload.endingTitle}  ·  ${payload.rankLabel}`, 68, 210);

    if (payload.styleLineShort) {
      c2d.fillStyle = "#9fb0cb";
      c2d.font = '500 19px "Inter", system-ui, sans-serif';
      c2d.fillText(payload.styleLineShort, 68, 244);
    }

    c2d.save();
    c2d.translate(970, 178);
    c2d.rotate(-0.14);
    drawRoundedRectPath(c2d, -142, -52, 284, 104, 14);
    c2d.fillStyle = accentSoft;
    c2d.fill();
    c2d.strokeStyle = accent;
    c2d.lineWidth = 3.5;
    c2d.stroke();

    drawRoundedRectPath(c2d, -133, -43, 266, 86, 9);
    c2d.strokeStyle = accent;
    c2d.lineWidth = 1.2;
    c2d.setLineDash([5, 4]);
    c2d.stroke();
    c2d.setLineDash([]);

    c2d.fillStyle = accent;
    c2d.textAlign = "center";
    c2d.font = '700 24px "JetBrains Mono", monospace';
    const stampTop =
      payload.endingKey === "true_ending"
        ? "СПРАВУ ЗАКРИТО"
        : payload.endingKey === "partial_truth"
          ? "НАПІВПРАВДА"
          : "ХИБНИЙ СЛІД";
    c2d.fillText(stampTop, 0, -4);
    c2d.font = '600 18px "JetBrains Mono", monospace';
    c2d.fillStyle = "#f4f6fb";
    c2d.fillText(`${payload.score} / ${payload.totalQs} ТОЧНІСТЬ`, 0, 26);
    c2d.restore();
    c2d.textAlign = "left";

    c2d.fillStyle = "#8a9ab5";
    c2d.font = '600 14px "JetBrains Mono", monospace';
    c2d.fillText(`ВЕРДИКТ (${payload.totalQs} ВИСНОВКІВ)`, 68, 294);

    payload.checks.forEach((ok, idx) => {
      const bx = 68 + idx * 54;
      const by = 308;
      drawRoundedRectPath(c2d, bx, by, 44, 44, 10);
      c2d.fillStyle = ok ? "rgba(62, 207, 142, 0.22)" : "rgba(224, 82, 82, 0.22)";
      c2d.fill();
      c2d.strokeStyle = ok ? "#3ecf8e" : "#e05252";
      c2d.lineWidth = 2;
      c2d.stroke();

      c2d.fillStyle = ok ? "#a6f4cf" : "#ffb4b4";
      c2d.font = '700 20px "JetBrains Mono", monospace';
      c2d.textAlign = "center";
      c2d.fillText(ok ? "✓" : "✕", bx + 22, by + 29);
    });
    c2d.textAlign = "left";

    const stats = [
      { label: "ЧАС РОЗСЛІДУВАННЯ", value: payload.timeStr },
      { label: "ДОКАЗИ", value: `${payload.evFound} / ${payload.evTotal}` },
      { label: "ЧЕРВОНІ НИТКИ", value: `${payload.linksFound} / ${payload.linksTotal}` },
      { label: "ВИКРИТТЯ НА ДОПИТАХ", value: `${payload.breaksFound} / ${payload.breaksTotal}` },
      { label: "ЖИВІ ПОВОРОТИ", value: `${payload.twistsFound} / ${payload.twistsTotal}` },
      { label: "ПІДКАЗКИ", value: String(payload.hintsUsed) }
    ];

    const gridStartX = 68;
    const gridStartY = 382;
    const cellW = 340;
    const cellH = 88;
    const gapX = 22;
    const gapY = 18;

    stats.forEach((st, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const cx = gridStartX + col * (cellW + gapX);
      const cy = gridStartY + row * (cellH + gapY);

      drawRoundedRectPath(c2d, cx, cy, cellW, cellH, 14);
      c2d.fillStyle = "rgba(255, 255, 255, 0.042)";
      c2d.fill();
      c2d.strokeStyle = "rgba(255, 255, 255, 0.09)";
      c2d.lineWidth = 1;
      c2d.stroke();

      c2d.fillStyle = "#8a9ab5";
      c2d.font = '600 13px "JetBrains Mono", monospace';
      c2d.fillText(st.label, cx + 20, cy + 32);

      c2d.fillStyle = "#f4f6fb";
      c2d.font = '700 28px "Inter", system-ui, sans-serif';
      c2d.fillText(st.value, cx + 20, cy + 68);
    });

    c2d.beginPath();
    c2d.moveTo(68, 594);
    c2d.quadraticCurveTo(600, 610, W - 68, 594);
    c2d.strokeStyle = "rgba(224, 72, 72, 0.72)";
    c2d.lineWidth = 2.4;
    c2d.stroke();

    [68, W - 68].forEach((px) => {
      c2d.beginPath();
      c2d.arc(px, 594, 5.5, 0, Math.PI * 2);
      c2d.fillStyle = "#e04848";
      c2d.fill();
      c2d.strokeStyle = "#fff";
      c2d.lineWidth = 1.2;
      c2d.stroke();
    });

    c2d.fillStyle = "#9fb0cb";
    c2d.font = '500 16px "JetBrains Mono", monospace';
    c2d.fillText(shareHost, 68, 628);

    c2d.textAlign = "right";
    c2d.fillStyle = "#e6aa3e";
    c2d.font = '600 16px "Inter", system-ui, sans-serif';
    c2d.fillText("Спробуйте розкрити справу за один вечір →", W - 68, 628);
    c2d.textAlign = "left";
  }

  function resolveEndingOutcome(ans, correct, score, totalQs) {
    const state = ctx.state;
    const verdictCfg = (ctx.data && ctx.data.verdict) || {};
    if (ctx.rules && typeof ctx.rules.evaluateEnding === "function") {
      return ctx.rules.evaluateEnding(ans, correct, score, totalQs, ctx);
    }

    const specials = Array.isArray(verdictCfg.specialEndings) ? verdictCfg.specialEndings : [];
    for (const sp of specials) {
      if (ans[sp.field] === sp.value) {
        return { endingKey: sp.endingKey, rankLabel: sp.rankLabel };
      }
    }

    if (score === totalQs) {
      return {
        endingKey: "true_ending",
        rankLabel: state && state.hintsUsed === 0 ? "Ранг S+ (Без підказок!)" : "Ранг S"
      };
    }
    if (ans.culprit === correct.culprit) {
      return { endingKey: "partial_truth", rankLabel: "Ранг B" };
    }
    return { endingKey: "wrong_villain", rankLabel: "Ранг C" };
  }

  function evaluateVerdict() {
    const state = ctx.state;
    const data = ctx.data;
    if (!state || !data || !data.verdict) return;
    if (SLID.flushPendingStoryEvents()) return;
    const escapeHtml = SLID.escapeHtml;

    const ans = state.verdictDraft;
    const qs = data.verdict.questions;
    const totalQs = qs.length;
    const totalEv = Object.keys(data.evidence || {}).length;
    const totalLinks = (data.board && Array.isArray(data.board.links)) ? data.board.links.length : 0;
    const breaksTotal = getTotalConfrontationsCount();

    const missing = qs.filter((q) => !ans[q.id]);
    if (missing.length > 0) {
      SLID.SFX.pinError();
      SLID.showToast("НЕПОВНИЙ ЗВІТ", `Оберіть відповідь на всі ${totalQs} запитань вердикту.`);
      return;
    }

    const c = data.verdict.correct;
    const checks = qs.map((q) => ans[q.id] === c[q.id]);
    const score = checks.filter(Boolean).length;

    const { endingKey, rankLabel } = resolveEndingOutcome(ans, c, score, totalQs);
    if (endingKey === "true_ending") {
      state.solvedTrueEnding = true;
      SLID.SFX.verdictSuccess();
    } else {
      SLID.SFX.contradictionBoom();
    }

    if (!Array.isArray(state.unlockedEndings)) state.unlockedEndings = [];
    if (!state.unlockedEndings.includes(endingKey)) {
      state.unlockedEndings.push(endingKey);
    }
    SLID.saveState();

    const meta = data.meta || {};
    const caseTitle = meta.title || "Детективна справа";
    const shareSlug = meta.shareSlug || "slid-case";
    const shareUrl = meta.shareUrl || window.location.href;
    const reconBtnLabel = meta.reconstructionButtonLabel || "🎬 Повний розбір ночі";

    const ending = data.endings[endingKey];
    const activeTwists = SLID.getActiveStoryEvents();
    const totalTwists = SLID.getStoryEventsList().length;
    const styleInfo = SLID.getInvestigationStyle(activeTwists);
    const squares = checks.map((ok) => (ok ? "🟩" : "🟥")).join("");
    const canSeeRecon = endingKey === "true_ending" || state.unlockedEndings.includes("true_ending");
    const styleLine =
      endingKey === "true_ending"
        ? `⚡ Стиль: ${styleInfo.icon} ${styleInfo.label} · Повороти: ${activeTwists.length}/${totalTwists}`
        : `⚡ Повороти справи: ${activeTwists.length}/${totalTwists}`;

    const shareText = [
      `🕵️‍♀️ Справа «${caseTitle}»`,
      `🏆 Результат: ${rankLabel} (${score}/${totalQs}) ${squares}`,
      styleLine,
      `⏱️ Час: ${SLID.formatTime(state.elapsedSeconds)} · 💡 Підказок: ${state.hintsUsed}`,
      `🔎 Докази: ${state.collectedEvidence.length}/${totalEv} · 🧵 Нитки: ${state.boardLinksFound.length}/${totalLinks} · ⚡ Викриття: ${Object.keys(state.brokenConfrontations).length}/${breaksTotal}`,
      `Без спойлерів — спробуйте розкрити справу теж:`,
      shareUrl
    ].join("\n");

    const dynamicConsequencesHtml =
      endingKey === "true_ending"
        ? activeTwists.length === 0
          ? `
            <div class="ending-consequences quiet">
              <div class="ending-cons-head">${styleInfo.icon} СТИЛЬ РОЗКРИТТЯ: ${escapeHtml(styleInfo.label.toUpperCase())}</div>
              <p>${escapeHtml(data.quietOperationEpilogue || "")}</p>
            </div>
          `
          : `
            <div class="ending-consequences">
              <div class="ending-cons-head">⚡ НАСЛІДКИ ВАШИХ РІШЕНЬ ПІД ЧАС РОЗСЛІДУВАННЯ (${activeTwists.length} / ${totalTwists})</div>
              <ul class="ending-cons-list">
                ${activeTwists
                  .map(
                    (ev) => `
                    <li>
                      <strong>${ev.icon} ${escapeHtml(ev.shortTitle)}:</strong>
                      ${escapeHtml(ev.epilogue)}
                    </li>
                  `
                  )
                  .join("")}
              </ul>
            </div>
          `
        : "";

    const modal = document.getElementById("ending-modal");
    const content = document.getElementById("ending-content");
    if (!modal || !content) return;

    content.innerHTML = `
      <div class="ending-badges-row">
        <span class="ending-badge ${ending.tone}">${escapeHtml(ending.badge)}</span>
        ${
          endingKey === "true_ending"
            ? `<span class="ending-badge style-pill ${styleInfo.tone}">${styleInfo.icon} ${escapeHtml(styleInfo.label)}</span>`
            : ""
        }
      </div>
      <h2 id="ending-title" class="ending-title">${escapeHtml(ending.title)}</h2>
      <p class="ending-lead">${escapeHtml(ending.lead)}</p>
      <div class="ending-story">
        ${ending.story.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}
      </div>
      ${dynamicConsequencesHtml}
      <div class="ending-score">
        <div>Точність: <strong>${score} / ${totalQs}</strong></div>
        <div>Час: <strong>${SLID.formatTime(state.elapsedSeconds)}</strong></div>
        <div>Підказок: <strong>${state.hintsUsed}</strong></div>
        <div>Докази: <strong>${state.collectedEvidence.length} / ${totalEv}</strong></div>
        <div>Нитки: <strong>${state.boardLinksFound.length} / ${totalLinks}</strong></div>
        <div>Повороти: <strong>${activeTwists.length} / ${totalTwists}</strong></div>
      </div>
      <div class="share-card-box">
        <div class="eyebrow" style="margin-bottom:8px;">КАРТКА ДЕТЕКТИВА (БЕЗ СПОЙЛЕРІВ)</div>
        <div class="share-canvas-wrap">
          <canvas id="share-card-canvas" class="share-card-canvas" aria-label="Картка результату справи ${escapeHtml(caseTitle)} без спойлерів"></canvas>
        </div>
        <div class="share-card-actions">
          <button id="download-share-btn" class="btn btn-amber btn-sm" type="button">🖼️ Завантажити картку (PNG)</button>
          <button id="native-share-btn" class="btn btn-primary btn-sm hidden" type="button">📤 Поділитися карткою</button>
          <button id="copy-share-btn" class="btn btn-secondary btn-sm" type="button">📋 Скопіювати текст</button>
        </div>
        <details class="share-text-details">
          <summary>Показати текстову версію для месенджерів</summary>
          <pre class="share-card-pre">${escapeHtml(shareText)}</pre>
        </details>
      </div>
      <div class="ending-actions">
        ${
          canSeeRecon
            ? `<button id="ending-recon-btn" class="btn btn-amber" type="button">${escapeHtml(reconBtnLabel)}</button>`
            : ""
        }
        ${
          endingKey !== "true_ending"
            ? `<button id="ending-back-btn" class="btn btn-primary" type="button">🔎 Повернутися до розслідування</button>`
            : `<button id="ending-close-btn" class="btn btn-primary" type="button">✓ Закрити й оглянути матеріали</button>`
        }
        <button id="ending-restart-btn" class="btn btn-secondary" type="button">↺ Пройти справу спочатку</button>
      </div>
    `;

    modal.classList.remove("hidden");
    renderVerdictForm();

    const shareCanvas = document.getElementById("share-card-canvas");
    const cardPayload = {
      endingKey,
      endingTitle: ending.title,
      tone: ending.tone,
      rankLabel,
      styleLineShort:
        endingKey === "true_ending"
          ? `Стиль розкриття: ${styleInfo.label}`
          : `Відкрито живих поворотів: ${activeTwists.length} із ${totalTwists}`,
      score,
      totalQs,
      checks,
      timeStr: SLID.formatTime(state.elapsedSeconds),
      evFound: state.collectedEvidence.length,
      evTotal: totalEv,
      linksFound: state.boardLinksFound.length,
      linksTotal: totalLinks,
      breaksFound: Object.keys(state.brokenConfrontations).length,
      breaksTotal,
      twistsFound: activeTwists.length,
      twistsTotal: totalTwists,
      hintsUsed: state.hintsUsed
    };
    drawDetectiveShareCard(shareCanvas, cardPayload);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => drawDetectiveShareCard(shareCanvas, cardPayload)).catch(() => {});
    }

    const downloadBtn = document.getElementById("download-share-btn");
    if (downloadBtn && shareCanvas) {
      downloadBtn.addEventListener("click", () => {
        SLID.SFX.pinKey();
        try {
          const link = document.createElement("a");
          link.download = `${shareSlug}-${endingKey}.png`;
          link.href = shareCanvas.toDataURL("image/png");
          link.click();
          SLID.showToast("КАРТКУ ЗБЕРЕЖЕНО", "Файл PNG без спойлерів готовий до публікації.");
        } catch {
          SLID.showToast("ЕКСПОРТ", "Не вдалося зберегти PNG — скористайтеся текстовою версією.");
        }
      });
    }

    const nativeShareBtn = document.getElementById("native-share-btn");
    if (nativeShareBtn && shareCanvas && navigator.share && typeof File !== "undefined") {
      nativeShareBtn.classList.remove("hidden");
      nativeShareBtn.addEventListener("click", () => {
        SLID.SFX.pinKey();
        shareCanvas.toBlob(async (blob) => {
          try {
            if (blob) {
              const file = new File([blob], `${shareSlug}-${endingKey}.png`, { type: "image/png" });
              if (!navigator.canShare || navigator.canShare({ files: [file] })) {
                await navigator.share({
                  title: `${caseTitle} — Результат розслідування`,
                  text: shareText,
                  files: [file]
                });
                return;
              }
            }
            await navigator.share({
              title: `${caseTitle} — Результат розслідування`,
              text: shareText
            });
          } catch (err) {
            if (err && err.name !== "AbortError") {
              SLID.showToast("ШЕРИНГ", "Спробуйте завантажити PNG або скопіювати текст.");
            }
          }
        }, "image/png");
      });
    }

    document.getElementById("copy-share-btn").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(shareText);
        SLID.showToast("СКОПІЙОВАНО!", "Можете сміливо скинути результат — спойлерів усередині немає.");
      } catch {
        SLID.showToast("РЕЗУЛЬТАТ", "Виділіть текст картки вище, щоб скопіювати.");
      }
    });

    const reconBtn = document.getElementById("ending-recon-btn");
    if (reconBtn) {
      reconBtn.addEventListener("click", () => {
        modal.classList.add("hidden");
        openReconstructionModal();
      });
    }

    const backBtn = document.getElementById("ending-back-btn");
    if (backBtn) backBtn.addEventListener("click", () => modal.classList.add("hidden"));
    const closeBtn = document.getElementById("ending-close-btn");
    if (closeBtn) closeBtn.addEventListener("click", () => modal.classList.add("hidden"));
    document.getElementById("ending-restart-btn").addEventListener("click", () => {
      modal.classList.add("hidden");
      SLID.resetGame();
    });
  }

  Object.assign(SLID, {
    getTotalConfrontationsCount,
    renderVerdictForm,
    openReconstructionModal,
    drawRoundedRectPath,
    drawDetectiveShareCard,
    evaluateVerdict
  });
})((window.SLID = window.SLID || {}));
