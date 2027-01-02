// ============================================================================
// ПЛАТФОРМА «СЛІД» v4.3.10 — Інтерактивна токсикологічна лабораторія
// ============================================================================

(function (SLID) {
  "use strict";

  const { ctx } = SLID;

  const DEFAULT_TESTS = [
    { id: "solubility", icon: "💧", label: "Тест на розчинність", btnLabel: "Перевірити розчинність" },
    { id: "reagent", icon: "🧪", label: "Кольоровий реагент", btnLabel: "Додати реагент" },
    { id: "spectrum", icon: "📈", label: "Хроматографічний спектр", btnLabel: "Зняти хроматограму" }
  ];

  const labUi = {
    caseStateRef: null,
    feedback: null, // { tone: "wrong" | "neutral", refId: string | null, text: string }
    bookOpen: false,
    bookPageIdx: 0,
    lastFocusedTest: null
  };

  function syncLabUiSession() {
    if (labUi.caseStateRef !== ctx.state) {
      labUi.caseStateRef = ctx.state;
      labUi.feedback = null;
      labUi.bookOpen = false;
      labUi.bookPageIdx = 0;
      labUi.lastFocusedTest = null;
    }
  }

  function getLabTests(lab) {
    return lab && Array.isArray(lab.tests) && lab.tests.length > 0 ? lab.tests : DEFAULT_TESTS;
  }

  function getLabMapLocation() {
    const locs = ctx.data && ctx.data.cityMap && ctx.data.cityMap.locations;
    if (!Array.isArray(locs)) return null;
    return locs.find((l) => l && l.type === "lab") || null;
  }

  function isSampleTestDone(state, sampleId, testId) {
    return Boolean(
      state &&
        state.labTested &&
        state.labTested[sampleId] &&
        state.labTested[sampleId][testId]
    );
  }

  function countSampleTestsDone(state, sampleId, tests) {
    return tests.filter((t) => isSampleTestDone(state, sampleId, t.id)).length;
  }

  function isSampleFullyTested(state, sampleId, tests) {
    return tests.length > 0 && countSampleTestsDone(state, sampleId, tests) >= tests.length;
  }

  function isAnomalySample(sample, lab) {
    if (!sample || !lab) return false;
    const samples = Array.isArray(lab.samples) ? lab.samples : [];
    const hasExplicitPositive = (s) =>
      Boolean(
        s &&
          (s.sampleType === "spiked" ||
            s.sampleType === "anomaly" ||
            s.sampleType === "positive" ||
            s.sampleType === "target" ||
            s.isAnomaly === true)
      );
    if (samples.some(hasExplicitPositive)) {
      return hasExplicitPositive(sample);
    }
    if (samples.some((s) => s && (s.sampleType === "control" || s.sampleType === "clean"))) {
      return sample.sampleType !== "control" && sample.sampleType !== "clean";
    }
    const correctRef = (lab.references || []).find((r) => r && r.id === lab.correctSubstanceId);
    const sPeaks = sample.results && sample.results.spectrum && sample.results.spectrum.peaks;
    if (
      correctRef &&
      Array.isArray(correctRef.peaks) &&
      Array.isArray(sPeaks) &&
      correctRef.peaks.length > 0 &&
      correctRef.peaks.length === sPeaks.length
    ) {
      return correctRef.peaks.every((val, idx) => Number(sPeaks[idx]) === Number(val));
    }
    return samples.length === 1;
  }

  function getLabProgress() {
    const data = ctx.data;
    const state = ctx.state;
    const lab = data && data.lab;
    if (!lab) {
      return { found: 0, total: 0, testedCount: 0, totalTests: 0 };
    }
    const total = lab.evidenceId ? 1 : 0;
    const found = lab.evidenceId && SLID.hasEvidence(lab.evidenceId) ? 1 : 0;
    const samples = Array.isArray(lab.samples) ? lab.samples : [];
    const tests = getLabTests(lab);
    const totalTests = samples.length * tests.length;
    let testedCount = 0;
    samples.forEach((s) => {
      testedCount += countSampleTestsDone(state, s.id, tests);
    });
    return { found, total, testedCount, totalTests };
  }

  function normalizePeaks(rawPeaks) {
    if (!Array.isArray(rawPeaks)) return [];
    return rawPeaks
      .map((item) => {
        if (typeof item === "number" && Number.isFinite(item)) {
          return { pos: Math.max(0, Math.min(100, item)), amp: 1 };
        }
        if (item && typeof item === "object" && Number.isFinite(Number(item.pos ?? item.x))) {
          const pos = Math.max(0, Math.min(100, Number(item.pos ?? item.x)));
          const amp = Number.isFinite(Number(item.amp)) ? Math.max(0.25, Math.min(1, Number(item.amp))) : 1;
          return { pos, amp };
        }
        return null;
      })
      .filter(Boolean);
  }

  function buildChromatogramSvgPaths(peaks) {
    const W = 400;
    const baseY = 62;
    const maxRise = 50;
    if (!peaks.length) {
      return {
        linePath: `M 0 ${baseY} L ${W} ${baseY}`,
        areaPath: ""
      };
    }

    const sigma = 1.85;
    const step = 2;
    const coords = [];
    for (let x = 0; x <= W; x += step) {
      const pct = (x / W) * 100;
      let signal = 0;
      for (let i = 0; i < peaks.length; i++) {
        const d = (pct - peaks[i].pos) / sigma;
        if (Math.abs(d) < 6) {
          const val = peaks[i].amp * Math.exp(-0.5 * d * d);
          if (val > signal) signal = val;
        }
      }
      const y = baseY - signal * maxRise;
      coords.push(`${x} ${y.toFixed(1)}`);
    }

    const linePath = `M ${coords.join(" L ")}`;
    const areaPath = `${linePath} L ${W} ${baseY} L 0 ${baseY} Z`;
    return { linePath, areaPath };
  }

  function phToPct(val) {
    const min = 2.6;
    const max = 4.2;
    return Math.max(0, Math.min(100, ((Number(val) - min) / (max - min)) * 100));
  }

  function renderSolubilityVisualHtml(res) {
    const escapeHtml = SLID.escapeHtml;
    const ph = Number.isFinite(Number(res.ph)) ? Number(res.ph) : 3.5;
    const phPct = phToPct(ph);
    const liquidColor = res.liquidColor || "#5e1523";
    const precip = res.precipitate || "none";
    const precipLabel =
      precip === "white_sediment"
        ? "Білуватий осад"
        : precip === "haze"
          ? "Дрібна суспензія"
          : "Прозора рідина";

    const sedimentSvg =
      precip === "white_sediment"
        ? `
          <ellipse cx="22" cy="69" rx="11" ry="4.2" fill="rgba(242,246,255,0.88)" />
          <circle cx="15" cy="66" r="1.5" fill="rgba(255,255,255,0.9)" class="lab-sediment-dot" />
          <circle cx="21" cy="63" r="1.2" fill="rgba(240,245,255,0.8)" class="lab-sediment-dot" />
          <circle cx="27" cy="67" r="1.7" fill="rgba(255,255,255,0.92)" class="lab-sediment-dot" />
          <circle cx="18" cy="70" r="1.3" fill="rgba(235,240,255,0.75)" />
          <circle cx="25" cy="71" r="1.1" fill="rgba(255,255,255,0.8)" />
        `
        : precip === "haze"
          ? `
          <ellipse cx="22" cy="60" rx="10" ry="8" fill="rgba(235,240,255,0.22)" />
          <circle cx="17" cy="57" r="1" fill="rgba(255,255,255,0.45)" />
          <circle cx="26" cy="61" r="1.1" fill="rgba(255,255,255,0.4)" />
        `
          : "";

    return `
      <div class="lab-visual-row lab-solubility-visual">
        <div class="lab-tube-wrap" aria-hidden="true">
          <svg class="lab-tube-svg" viewBox="0 0 44 82" fill="none">
            <rect x="8" y="4" width="28" height="4" rx="2" fill="rgba(210,224,245,0.35)" />
            <path d="M11 8 H33 V62 C33 70 28 75 22 75 C16 75 11 70 11 62 Z" fill="rgba(255,255,255,0.04)" stroke="rgba(206,224,250,0.48)" stroke-width="1.6" />
            <path d="M12.5 34 H31.5 V61.5 C31.5 68.5 27.2 73 22 73 C16.8 73 12.5 68.5 12.5 61.5 Z" fill="${escapeHtml(liquidColor)}" />
            <ellipse cx="22" cy="34" rx="9.5" ry="2.2" fill="rgba(255,190,205,0.3)" />
            ${sedimentSvg}
            <line x1="15.5" y1="14" x2="15.5" y2="58" stroke="rgba(255,255,255,0.26)" stroke-width="1.5" stroke-linecap="round" />
          </svg>
          <span class="lab-tube-cap-label">${escapeHtml(precipLabel)}</span>
        </div>
        <div class="lab-ph-panel">
          <div class="lab-ph-header">
            <span>Шкала кислотності (pH)</span>
            <strong class="lab-ph-badge">pH ${ph.toFixed(1)}</strong>
          </div>
          <div class="lab-ph-bar">
            <div class="lab-ph-marker" style="left:${phPct.toFixed(1)}%;">
              <span class="lab-ph-needle"></span>
            </div>
          </div>
          <div class="lab-ph-ticks" aria-hidden="true">
            <span>2.6</span><span>3.0</span><span>3.4</span><span>3.8</span><span>4.2</span>
          </div>
        </div>
      </div>
    `;
  }

  function renderReagentVisualHtml(res) {
    const escapeHtml = SLID.escapeHtml;
    const c1 = res.colorStart || "#b87a28";
    const c2 = res.colorEnd || c1;
    const isTransition = c1.toLowerCase() !== c2.toLowerCase();
    return `
      <div class="lab-visual-row lab-reagent-visual">
        <div class="lab-strip-stage" aria-hidden="true">
          <div class="lab-strip-body">
            <span class="lab-strip-handle"></span>
            <span class="lab-strip-pad" style="background:linear-gradient(180deg, ${escapeHtml(c1)} 0%, ${escapeHtml(c2)} 100%);box-shadow:0 0 14px ${escapeHtml(c2)}66;"></span>
          </div>
        </div>
        <div class="lab-reagent-swatches">
          <div class="lab-swatch-chip">
            <span class="lab-swatch-dot" style="background:${escapeHtml(c1)};"></span>
            <span>${isTransition ? "Початок" : "Контроль"}</span>
          </div>
          ${
            isTransition
              ? `
            <span class="lab-swatch-arrow" aria-hidden="true">→</span>
            <div class="lab-swatch-chip">
              <span class="lab-swatch-dot" style="background:${escapeHtml(c2)};box-shadow:0 0 8px ${escapeHtml(c2)}88;"></span>
              <span>Фінал</span>
            </div>
          `
              : ""
          }
        </div>
      </div>
    `;
  }

  function renderChromatogramHtml(rawPeaks, opts = {}) {
    const escapeHtml = SLID.escapeHtml;
    const mini = Boolean(opts.mini);
    const peaks = normalizePeaks(rawPeaks);
    const peakLabels = Array.isArray(opts.peakLabels) ? opts.peakLabels : null;
    const { linePath, areaPath } = buildChromatogramSvgPaths(peaks);
    const peaksDesc = peaks.length
      ? `Піки: ${peaks.map((p, i) => (peakLabels && peakLabels[i] ? `${peakLabels[i]} хв` : `${p.pos}%`)).join(", ")}`
      : "Сторонніх піків не зафіксовано";
    const ariaLabel = opts.ariaLabel ? `${opts.ariaLabel} (${peaksDesc})` : peaksDesc;

    const peaksHtml = peaks.length
      ? peaks
          .map(
            (p, idx) => {
              const lbl = peakLabels && peakLabels[idx] ? peakLabels[idx] : String(p.pos);
              return `
          <div class="lab-peak" style="left:${p.pos}%;" title="Пік: ${escapeHtml(lbl)} хв">
            <span class="lab-peak-pin" aria-hidden="true"></span>
            <span class="lab-peak-val">${escapeHtml(lbl)}</span>
          </div>
        `;
            }
          )
          .join("")
      : `<div class="lab-spectrum-empty">${mini ? "Без сторонніх піків" : "Чиста базова лінія (сторонніх піків немає)"}</div>`;

    return `
      <div class="lab-spectrum ${mini ? "lab-spectrum-mini" : "lab-spectrum-full"} ${peaks.length === 0 ? "is-flat" : ""}" role="img" aria-label="${escapeHtml(ariaLabel)}">
        <div class="lab-spectrum-track">
          <div class="lab-spectrum-grid" aria-hidden="true">
            <span></span><span></span><span></span><span></span><span></span>
          </div>
          <svg class="lab-spectrum-svg" viewBox="0 0 400 72" preserveAspectRatio="none" aria-hidden="true">
            <line x1="0" y1="62" x2="400" y2="62" stroke="currentColor" stroke-opacity="0.24" stroke-width="1" />
            ${areaPath ? `<path class="lab-spectrum-area" d="${areaPath}" fill="currentColor" fill-opacity="0.18" />` : ""}
            <path class="lab-spectrum-line" d="${linePath}" fill="none" stroke="currentColor" stroke-width="${mini ? "2.4" : "2.4"}" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          <div class="lab-spectrum-peaks">
            ${peaksHtml}
          </div>
        </div>
        ${
          !mini
            ? `
          <div class="lab-spectrum-axis" aria-hidden="true">
            <span>0 хв</span><span>3.5</span><span>7.0</span><span>10.5</span><span>14 хв</span>
          </div>
        `
            : ""
        }
      </div>
    `;
  }

  function renderLab() {
    syncLabUiSession();

    const root = document.getElementById("lab-root");
    const state = ctx.state;
    const data = ctx.data;
    if (!root || !state || !data) return;

    const escapeHtml = SLID.escapeHtml;
    const lab = data.lab;
    if (!lab) {
      root.innerHTML = "";
      return;
    }

    const samples = Array.isArray(lab.samples) ? lab.samples : [];
    const tests = getLabTests(lab);
    const references = Array.isArray(lab.references) ? lab.references : [];

    if (!state.labTested || typeof state.labTested !== "object" || Array.isArray(state.labTested)) {
      state.labTested = {};
    }

    let activeSample = samples.find((s) => s && s.id === state.labActiveSample) || samples[0] || null;
    if (activeSample && state.labActiveSample !== activeSample.id) {
      state.labActiveSample = activeSample.id;
    }

    const isSolved = Boolean(lab.evidenceId && SLID.hasEvidence(lab.evidenceId));
    const prog = getLabProgress();
    const labLoc = getLabMapLocation();
    const heroImg = lab.heroImage || (labLoc && labLoc.image) || "";
    const eyebrowText =
      lab.eyebrow ||
      (labLoc && labLoc.district
        ? `СУДОВО-ТОКСИКОЛОГІЧНА ЕКСПЕРТИЗА · ${labLoc.district.toUpperCase()}`
        : "СУДОВО-ТОКСИКОЛОГІЧНА ЕКСПЕРТИЗА · АНАЛІЗ РЕЧОВИХ ДОКАЗІВ");

    const samplesTabsHtml = samples
      .map((s) => {
        const done = countSampleTestsDone(state, s.id, tests);
        const complete = tests.length > 0 && done >= tests.length;
        const isActive = Boolean(activeSample && activeSample.id === s.id);
        return `
          <button
            class="lab-sample-btn ${isActive ? "active" : ""} ${complete ? "is-complete" : ""}"
            type="button"
            role="tab"
            aria-selected="${String(isActive)}"
            data-lab-sample="${escapeHtml(s.id)}"
          >
            <span class="lab-sample-btn-top">
              <span class="lab-sample-btn-label">🧪 ${escapeHtml(s.shortLabel || s.label)}</span>
              <span class="lab-sample-btn-badge">${complete ? `✓ ${done}/${tests.length}` : `${done}/${tests.length}`}</span>
            </span>
            ${s.sub ? `<span class="lab-sample-btn-sub">${escapeHtml(s.sub)}</span>` : ""}
          </button>
        `;
      })
      .join("");

    let confirmedHtml = "";
    if (isSolved) {
      const evNum = SLID.getEvidenceNumber(lab.evidenceId);
      const evRecord = data.evidence && data.evidence[lab.evidenceId];
      const correctRef = references.find((r) => r && r.id === lab.correctSubstanceId);
      const confirmedTitle =
        lab.confirmedTitle ||
        (correctRef
          ? `✓ Висновок підтверджено: ${correctRef.name}`
          : "✓ Токсикологічний протокол підтверджено");
      const confirmedText =
        lab.confirmedText ||
        (evRecord && (evRecord.details || evRecord.summary)) ||
        "Лабораторний протокол долучено до матеріалів справи у Блокноті.";

      confirmedHtml = `
        <div class="lab-confirmed" id="lab-confirmed-box" role="status">
          <div class="lab-confirmed-head">
            <span class="lab-confirmed-stamp">ДОКАЗ № ${escapeHtml(evNum)} · У БЛОКНОТІ</span>
            <h3>${escapeHtml(confirmedTitle)}</h3>
          </div>
          <p class="lab-confirmed-text">${escapeHtml(confirmedText)}</p>
          <div class="lab-confirmed-actions">
            <button class="btn btn-primary btn-sm" data-lab-nav="notebook" type="button">
              🔎 Відкрити в Блокноті
            </button>
            <button class="btn btn-secondary btn-sm" data-lab-nav="map" type="button">
              ← 🗺️ Повернутися на карту
            </button>
          </div>
        </div>
      `;
    }

    const activeSampleDone = activeSample ? countSampleTestsDone(state, activeSample.id, tests) : 0;
    const activeSampleComplete = activeSample ? isSampleFullyTested(state, activeSample.id, tests) : false;

    const testsHtml = activeSample
      ? tests
          .map((test) => {
            const tested = isSampleTestDone(state, activeSample.id, test.id);
            const res = (activeSample.results && activeSample.results[test.id]) || {};
            const isSpectrum = test.id === "spectrum" || Array.isArray(res.peaks);
            const isSolubility = test.id === "solubility";
            const isReagent = test.id === "reagent";
            const detailText = res.detail || res.note || "";
            const secondaryNote = res.detail && res.note && res.detail !== res.note ? res.note : "";

            let readoutHtml = "";
            if (tested) {
              const visualBlock = isSpectrum
                ? renderChromatogramHtml(res.peaks, {
                    mini: false,
                    peakLabels: res.peakLabels,
                    ariaLabel: `${activeSample.label} — ${test.label}`
                  })
                : isSolubility
                  ? renderSolubilityVisualHtml(res)
                  : isReagent
                    ? renderReagentVisualHtml(res)
                    : "";

              readoutHtml = `
                <div class="lab-test-readout">
                  <div class="lab-readout-value">${escapeHtml(res.label || "Показник зафіксовано")}</div>
                  ${visualBlock}
                  ${detailText ? `<p class="lab-readout-detail">${escapeHtml(detailText)}</p>` : ""}
                  ${secondaryNote ? `<p class="lab-readout-note">${escapeHtml(secondaryNote)}</p>` : ""}
                </div>
              `;
            }

            return `
              <article class="lab-test-card ${tested ? "is-done" : "is-pending"}" data-test-id="${escapeHtml(test.id)}">
                <div class="lab-test-head">
                  <div class="lab-test-title-row">
                    <span class="lab-test-icon" aria-hidden="true">${escapeHtml(test.icon || "🔬")}</span>
                    <div>
                      <h4 class="lab-test-title">${escapeHtml(test.label)}</h4>
                    </div>
                  </div>
                  ${
                    tested
                      ? `<span class="lab-test-badge is-done">✓ Виконано</span>`
                      : `<button class="btn btn-secondary btn-sm lab-test-run-btn" type="button" data-lab-run-test="${escapeHtml(test.id)}">${escapeHtml(test.btnLabel || "Виконати тест")}</button>`
                  }
                </div>
                ${readoutHtml}
              </article>
            `;
          })
          .join("")
      : "";

    let feedbackBoxHtml = "";
    if (!isSolved) {
      if (!activeSampleComplete) {
        feedbackBoxHtml = `
          <div class="lab-feedback is-locked" id="lab-feedback-box">
            🔒 Спочатку виконайте всі ${tests.length} тести на вибраній пробі, щоб зіставити результати з еталонними картками.
          </div>
        `;
      } else if (labUi.feedback && labUi.feedback.text) {
        const toneClass = labUi.feedback.tone === "wrong" ? "is-wrong" : "is-neutral";
        feedbackBoxHtml = `
          <div class="lab-feedback ${toneClass}" id="lab-feedback-box" role="alert">
            ${escapeHtml(labUi.feedback.text)}
          </div>
        `;
      }
    }

    const refsCardsHtml = references
      .map((ref) => {
        const isConfirmedCard = isSolved && ref.id === lab.correctSubstanceId;
        const isWrongRecent =
          !isSolved &&
          labUi.feedback &&
          labUi.feedback.tone === "wrong" &&
          labUi.feedback.refId === ref.id;

        const cardCls = [
          "lab-ref-card",
          isConfirmedCard ? "is-confirmed" : "",
          isWrongRecent ? "is-wrong" : ""
        ]
          .filter(Boolean)
          .join(" ");

        let btnHtml = "";
        if (isSolved) {
          if (isConfirmedCard) {
            btnHtml = `<button class="btn btn-primary btn-sm lab-ref-select-btn is-confirmed" type="button" disabled>✓ Підтверджено в протоколі</button>`;
          } else {
            btnHtml = `<button class="btn btn-secondary btn-sm lab-ref-select-btn" type="button" disabled>Не відповідає зразку</button>`;
          }
        } else if (!activeSampleComplete) {
          btnHtml = `<button class="btn btn-secondary btn-sm lab-ref-select-btn" type="button" disabled title="Спочатку виконайте всі ${tests.length} тести на вибраній пробі">Спочатку виконайте всі ${tests.length} тести</button>`;
        } else {
          btnHtml = `<button class="btn btn-amber btn-sm lab-ref-select-btn" type="button" data-lab-pick-ref="${escapeHtml(ref.id)}">Це ця речовина</button>`;
        }

        const peaksSummary =
          ref.peaksLabel ||
          (Array.isArray(ref.peaks) && ref.peaks.length ? `${ref.peaks.join(" · ")}%` : "—");

        return `
          <article class="${cardCls}" data-ref-card="${escapeHtml(ref.id)}">
            <div class="lab-ref-head">
              <h4 class="lab-ref-name">${escapeHtml(ref.name)}</h4>
              ${ref.group ? `<span class="lab-ref-group">${escapeHtml(ref.group)}</span>` : ""}
            </div>

            <dl class="lab-ref-specs">
              <div class="lab-ref-spec">
                <dt>Розчинність і pH</dt>
                <dd class="lab-ref-visual-dd">
                  ${
                    Array.isArray(ref.phRange)
                      ? `<span class="lab-ref-ph-mini" aria-hidden="true"><span class="lab-ref-ph-span" style="left:${phToPct(ref.phRange[0]).toFixed(1)}%;width:${Math.max(8, phToPct(ref.phRange[1]) - phToPct(ref.phRange[0])).toFixed(1)}%;"></span></span>`
                      : ""
                  }
                  <span class="lab-ref-precip-dot is-${escapeHtml(ref.precipitate || "none")}" aria-hidden="true"></span>
                  <span>${escapeHtml(ref.solubility || "—")}</span>
                </dd>
              </div>
              <div class="lab-ref-spec">
                <dt>Реакція реагенту</dt>
                <dd class="lab-ref-visual-dd">
                  ${
                    ref.reagentColorStart
                      ? `<span class="lab-ref-swatch" style="background:linear-gradient(90deg, ${escapeHtml(ref.reagentColorStart)} 0%, ${escapeHtml(ref.reagentColorEnd || ref.reagentColorStart)} 100%);" aria-hidden="true"></span>`
                      : ""
                  }
                  <span>${escapeHtml(ref.reagent || "—")}</span>
                </dd>
              </div>
              <div class="lab-ref-spec lab-ref-spec-peaks">
                <dt>Хроматограма <span class="lab-ref-peaks-num">${escapeHtml(peaksSummary)}</span></dt>
                <dd>
                  ${renderChromatogramHtml(ref.peaks, {
                    mini: true,
                    peakLabels: ref.peakLabels,
                    ariaLabel: `Еталон ${ref.name}`
                  })}
                </dd>
              </div>
            </dl>

            ${ref.effect ? `<p class="lab-ref-effect">${escapeHtml(ref.effect)}</p>` : ""}

            <div class="lab-ref-footer">
              ${btnHtml}
            </div>
          </article>
        `;
      })
      .join("");

    const benchImg = lab.sceneImage || "assets/lab-bench.jpg";
    const safeBookIdx = Math.max(0, Math.min(Math.max(0, references.length - 1), labUi.bookPageIdx));
    labUi.bookPageIdx = safeBookIdx;
    const activeBookRef = references[safeBookIdx] || null;

    const glass1 = samples[0] || null;
    const glass2 = samples[1] || null;
    const isGlass1Active = Boolean(glass1 && activeSample && glass1.id === activeSample.id);
    const isGlass2Active = Boolean(glass2 && activeSample && glass2.id === activeSample.id);
    const solDone = activeSample ? isSampleTestDone(state, activeSample.id, "solubility") : false;
    const reagDone = activeSample ? isSampleTestDone(state, activeSample.id, "reagent") : false;
    const specDone = activeSample ? isSampleTestDone(state, activeSample.id, "spectrum") : false;

    const testedCardsHtml = activeSample
      ? tests
          .filter((t) => isSampleTestDone(state, activeSample.id, t.id))
          .map((test) => {
            const res = (activeSample.results && activeSample.results[test.id]) || {};
            const isSpectrum = test.id === "spectrum" || Array.isArray(res.peaks);
            const isSolubility = test.id === "solubility";
            const isReagent = test.id === "reagent";
            const detailText = res.detail || res.note || "";
            const visualBlock = isSpectrum
              ? renderChromatogramHtml(res.peaks, {
                  mini: false,
                  peakLabels: res.peakLabels,
                  ariaLabel: `${activeSample.label} — ${test.label}`
                })
              : isSolubility
                ? renderSolubilityVisualHtml(res)
                : isReagent
                  ? renderReagentVisualHtml(res)
                  : "";
            const justFocused = labUi.lastFocusedTest === test.id ? " is-focused" : "";
            return `
              <article class="lab-test-card is-done${justFocused}" data-test-id="${escapeHtml(test.id)}">
                <div class="lab-test-head">
                  <div class="lab-test-title-row">
                    <span class="lab-test-icon" aria-hidden="true">${escapeHtml(test.icon || "🔬")}</span>
                    <h4 class="lab-test-title">${escapeHtml(test.label)}</h4>
                  </div>
                  <span class="lab-test-badge is-done">✓ Виконано</span>
                </div>
                <div class="lab-test-readout">
                  <div class="lab-readout-value">${escapeHtml(res.label || "Показник зафіксовано")}</div>
                  ${visualBlock}
                  ${detailText ? `<p class="lab-readout-detail">${escapeHtml(detailText)}</p>` : ""}
                </div>
              </article>
            `;
          })
          .join("")
      : "";

    const activeSampleSummaryHtml = activeSample
      ? (() => {
          const items = tests
            .map((t) => {
              const done = isSampleTestDone(state, activeSample.id, t.id);
              const res = done ? (activeSample.results && activeSample.results[t.id]) || {} : null;
              if (!done) {
                return `<div class="lab-book-sum-row is-pending"><span>${escapeHtml(t.icon || "•")} ${escapeHtml(t.label)}</span><em>ще не виконано</em></div>`;
              }
              if (t.id === "solubility") {
                const ph = Number.isFinite(Number(res.ph)) ? `pH ${Number(res.ph).toFixed(1)}` : "";
                return `<div class="lab-book-sum-row"><span>💧 ${escapeHtml(ph)}</span><span class="lab-ref-precip-dot is-${escapeHtml(res.precipitate || "none")}"></span><strong>${escapeHtml(res.precipitate === "white_sediment" ? "осад" : "чисте")}</strong></div>`;
              }
              if (t.id === "reagent") {
                const c1 = res.colorStart || "#b87a28";
                const c2 = res.colorEnd || c1;
                return `<div class="lab-book-sum-row"><span>🧪 Реагент</span><span class="lab-ref-swatch" style="background:linear-gradient(90deg, ${escapeHtml(c1)} 0%, ${escapeHtml(c2)} 100%);"></span></div>`;
              }
              const pk = Array.isArray(res.peakLabels) ? `${res.peakLabels.join(" · ")} хв` : (res.label || "");
              return `<div class="lab-book-sum-row"><span>📈 Піки</span><strong>${escapeHtml(pk)}</strong></div>`;
            })
            .join("");
          return `
            <div class="lab-book-sample-summary">
              <div class="lab-book-sum-title">Твоя проба: ${escapeHtml(activeSample.shortLabel || activeSample.label)} (${activeSampleDone}/${tests.length})</div>
              ${items}
            </div>
          `;
        })()
      : "";

    let bookModalHtml = "";
    if (labUi.bookOpen && activeBookRef) {
      const isConfirmedCard = isSolved && activeBookRef.id === lab.correctSubstanceId;
      const isWrongRecent =
        !isSolved &&
        labUi.feedback &&
        labUi.feedback.tone === "wrong" &&
        labUi.feedback.refId === activeBookRef.id;
      const peaksSummary =
        activeBookRef.peaksLabel ||
        (Array.isArray(activeBookRef.peaks) && activeBookRef.peaks.length ? `${activeBookRef.peaks.join(" · ")} хв` : "—");

      let bookBtnHtml = "";
      if (isSolved) {
        bookBtnHtml = isConfirmedCard
          ? `<button class="btn btn-primary btn-sm" type="button" disabled>✓ Підтверджено в протоколі</button>`
          : `<button class="btn btn-secondary btn-sm" type="button" disabled>Не відповідає зразку</button>`;
      } else if (!activeSampleComplete) {
        bookBtnHtml = `<button class="btn btn-secondary btn-sm" type="button" disabled>Виконай усі ${tests.length} тести на столі</button>`;
      } else {
        bookBtnHtml = `<button class="btn btn-amber btn-sm" type="button" data-lab-pick-ref="${escapeHtml(activeBookRef.id)}">Це ця речовина</button>`;
      }

      const tocHtml = references
        .map((r, idx) => {
          const isCur = idx === safeBookIdx;
          const isConf = isSolved && r.id === lab.correctSubstanceId;
          return `
            <button type="button" class="lab-book-toc-btn${isCur ? " active" : ""}${isConf ? " is-confirmed" : ""}" data-lab-book-page="${idx}">
              <span class="lab-book-toc-num">${idx + 1}.</span>
              <span class="lab-book-toc-name">${escapeHtml(r.name)}</span>
              ${isConf ? `<span class="lab-book-toc-mark">✓</span>` : ""}
            </button>
          `;
        })
        .join("");

      bookModalHtml = `
        <div class="lab-book-backdrop" id="lab-book-backdrop" role="dialog" aria-modal="true" aria-label="Токсикологічний довідник">
          <div class="lab-book-modal">
            <div class="lab-book-spine" aria-hidden="true"></div>
            <button class="close-btn lab-book-close" type="button" id="lab-book-close-btn" aria-label="Закрити довідник">✕</button>

            <div class="lab-book-spread">
              <aside class="lab-book-page lab-book-left">
                <div class="lab-book-kicker">ДОВІДНИК ТОКСИКОЛОГІЇ · ЗМІСТ</div>
                <h3 class="lab-book-toc-title">Сполуки й еталони</h3>
                <nav class="lab-book-toc" aria-label="Сторінки довідника">
                  ${tocHtml}
                </nav>
                ${activeSampleSummaryHtml}
              </aside>

              <div class="lab-book-page lab-book-right${isConfirmedCard ? " is-confirmed" : ""}${isWrongRecent ? " is-wrong" : ""}">
                <div class="lab-book-kicker">СТОРІНКА ${safeBookIdx + 1} З ${references.length} · ${escapeHtml(activeBookRef.group || "ЕТАЛОН")}</div>
                <h3 class="lab-book-substance">${escapeHtml(activeBookRef.name)}</h3>

                <dl class="lab-ref-specs lab-book-specs">
                  <div class="lab-ref-spec">
                    <dt>Розчинність і pH</dt>
                    <dd class="lab-ref-visual-dd">
                      ${
                        Array.isArray(activeBookRef.phRange)
                          ? `<span class="lab-ref-ph-mini" aria-hidden="true"><span class="lab-ref-ph-span" style="left:${phToPct(activeBookRef.phRange[0]).toFixed(1)}%;width:${Math.max(8, phToPct(activeBookRef.phRange[1]) - phToPct(activeBookRef.phRange[0])).toFixed(1)}%;"></span></span>`
                          : ""
                      }
                      <span class="lab-ref-precip-dot is-${escapeHtml(activeBookRef.precipitate || "none")}" aria-hidden="true"></span>
                      <span>${escapeHtml(activeBookRef.solubility || "—")}</span>
                    </dd>
                  </div>
                  <div class="lab-ref-spec">
                    <dt>Реакція реагенту</dt>
                    <dd class="lab-ref-visual-dd">
                      ${
                        activeBookRef.reagentColorStart
                          ? `<span class="lab-ref-swatch" style="background:linear-gradient(90deg, ${escapeHtml(activeBookRef.reagentColorStart)} 0%, ${escapeHtml(activeBookRef.reagentColorEnd || activeBookRef.reagentColorStart)} 100%);" aria-hidden="true"></span>`
                          : ""
                      }
                      <span>${escapeHtml(activeBookRef.reagent || "—")}</span>
                    </dd>
                  </div>
                  <div class="lab-ref-spec lab-ref-spec-peaks">
                    <dt>Хроматограма <span class="lab-ref-peaks-num">${escapeHtml(peaksSummary)}</span></dt>
                    <dd>
                      ${renderChromatogramHtml(activeBookRef.peaks, {
                        mini: false,
                        peakLabels: activeBookRef.peakLabels,
                        ariaLabel: `Еталон ${activeBookRef.name}`
                      })}
                    </dd>
                  </div>
                </dl>

                ${activeBookRef.effect ? `<p class="lab-book-effect">${escapeHtml(activeBookRef.effect)}</p>` : ""}

                ${feedbackBoxHtml}

                <div class="lab-book-actions">
                  ${bookBtnHtml}
                </div>

                <div class="lab-book-pager">
                  <button type="button" class="btn btn-secondary btn-sm" data-lab-book-step="-1"${safeBookIdx <= 0 ? " disabled" : ""}>← Попередня</button>
                  <span class="lab-book-page-num">${safeBookIdx + 1} / ${references.length}</span>
                  <button type="button" class="btn btn-secondary btn-sm" data-lab-book-step="1"${safeBookIdx >= references.length - 1 ? " disabled" : ""}>Наступна →</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    root.innerHTML = `
      <div class="panel-header lab-panel-header">
        <div>
          <span class="eyebrow">${escapeHtml(eyebrowText)}</span>
          <h2>${escapeHtml(lab.title || "Токсикологічна лабораторія")}</h2>
        </div>
        <div class="interrogation-header-actions lab-header-actions">
          <div class="zone-counter lab-counter-pill ${isSolved ? "is-complete" : ""}">
            Аналіз проб: <strong>${prog.testedCount} / ${prog.totalTests}</strong>
          </div>
          <button class="btn btn-secondary btn-sm" data-lab-nav="map" type="button">
            ← 🗺️ На карту Києва
          </button>
        </div>
      </div>

      ${confirmedHtml}

      <div class="lab-scene-card">
        <div class="lab-scene-stage" role="group" aria-label="Інтерактивний стіл токсикологічної лабораторії">
          <img src="${escapeHtml(benchImg)}" alt="Нічний стіл токсикологічної лабораторії з келихами вина, реагентами, хроматографом і відкритим довідником" class="lab-scene-img" />

          <div class="lab-scene-hud">
            <span class="scene-room-pill">🧪 ${escapeHtml(activeSample ? activeSample.shortLabel : "Стіл аналізу")} · ${activeSampleDone}/${tests.length}</span>
          </div>

          ${
            glass1
              ? `
            <button type="button" class="lab-hotspot lab-hotspot-glass${isGlass1Active ? " is-active" : ""}" style="left:22.5%;top:50%;" data-lab-sample="${escapeHtml(glass1.id)}" title="${escapeHtml(glass1.label)}">
              <span class="lab-hotspot-dot">🍷</span>
              <span class="lab-hotspot-tag">Келих № 1${isSampleFullyTested(state, glass1.id, tests) ? " ✓" : ""}</span>
            </button>
          `
              : ""
          }
          ${
            glass2
              ? `
            <button type="button" class="lab-hotspot lab-hotspot-glass${isGlass2Active ? " is-active" : ""}" style="left:34.5%;top:48%;" data-lab-sample="${escapeHtml(glass2.id)}" title="${escapeHtml(glass2.label)}">
              <span class="lab-hotspot-dot">🍷</span>
              <span class="lab-hotspot-tag">Келих № 2${isSampleFullyTested(state, glass2.id, tests) ? " ✓" : ""}</span>
            </button>
          `
              : ""
          }
          <button type="button" class="lab-hotspot lab-hotspot-tool${solDone ? " is-done" : ""}" style="left:41.5%;top:75%;" data-lab-run-test="solubility" title="pH і розчинність осаду">
            <span class="lab-hotspot-dot">${solDone ? "✓" : "💧"}</span>
            <span class="lab-hotspot-tag">pH і осад</span>
          </button>
          <button type="button" class="lab-hotspot lab-hotspot-tool${reagDone ? " is-done" : ""}" style="left:55.5%;top:69%;" data-lab-run-test="reagent" title="Реагентна смужка">
            <span class="lab-hotspot-dot">${reagDone ? "✓" : "🧪"}</span>
            <span class="lab-hotspot-tag">Реагент</span>
          </button>
          <button type="button" class="lab-hotspot lab-hotspot-tool${specDone ? " is-done" : ""}" style="left:53%;top:38%;" data-lab-run-test="spectrum" title="Хроматограф">
            <span class="lab-hotspot-dot">${specDone ? "✓" : "📈"}</span>
            <span class="lab-hotspot-tag">Хроматограф</span>
          </button>
          <button type="button" class="lab-hotspot lab-hotspot-book" style="left:79.5%;top:56%;" data-lab-open-book="1" title="Відкрити довідник токсикології">
            <span class="lab-hotspot-dot">📖</span>
            <span class="lab-hotspot-tag">Довідник</span>
          </button>
        </div>

        <div class="lab-dock">
          <div class="lab-dock-group">
            ${samplesTabsHtml}
          </div>
          <div class="lab-dock-group lab-dock-actions">
            ${tests
              .map((t) => {
                const done = activeSample ? isSampleTestDone(state, activeSample.id, t.id) : false;
                return `<button type="button" class="btn btn-sm btn-secondary${done ? " lab-dock-done" : ""}" data-lab-run-test="${escapeHtml(t.id)}">${done ? "✓" : escapeHtml(t.icon || "🔬")} ${escapeHtml(t.id === "solubility" ? "pH" : t.id === "reagent" ? "Реагент" : "Спектр")}</button>`;
              })
              .join("")}
            <button type="button" class="btn btn-amber btn-sm" data-lab-open-book="1">📖 Відкрити довідник</button>
          </div>
        </div>
      </div>

      <section class="lab-readouts-tray" aria-label="Результати досліджень">
        ${
          testedCardsHtml
            ? `
          <div class="lab-readouts-head">
            <span class="eyebrow">РЕЗУЛЬТАТИ АНАЛІЗУ · ${escapeHtml(activeSample ? activeSample.shortLabel : "")}</span>
          </div>
          <div class="lab-readouts-grid">${testedCardsHtml}</div>
        `
            : `
          <div class="lab-readouts-empty">
            <span>👆 Обери <strong>Келих № 1</strong> або <strong>Келих № 2</strong> зліва й натисни на <strong>pH і осад</strong>, <strong>реагент</strong> чи <strong>хроматограф</strong>, щоб запустити тест. Праворуч під лампою лежить <strong>довідник</strong>.</span>
          </div>
        `
        }
      </section>

      ${bookModalHtml}
    `;

    root.querySelectorAll("[data-lab-nav]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.labNav;
        SLID.SFX.pinKey();
        if (target === "notebook") {
          SLID.switchTab("notebook");
          SLID.switchSubtab("evidence");
        } else {
          if (SLID.ui) SLID.ui.selectedMapLocation = state.detectiveLocation;
          SLID.switchTab("map");
        }
      });
    });

    root.querySelectorAll("[data-lab-sample]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextId = btn.dataset.labSample;
        if (!nextId || nextId === state.labActiveSample) return;
        SLID.SFX.pinKey();
        state.labActiveSample = nextId;
        labUi.feedback = null;
        labUi.lastFocusedTest = null;
        SLID.saveState();
        renderLab();
      });
    });

    root.querySelectorAll("[data-lab-run-test]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!activeSample) return;
        const testId = btn.dataset.labRunTest;
        if (!testId) return;
        SLID.SFX.pinKey();
        if (!state.labTested[activeSample.id] || typeof state.labTested[activeSample.id] !== "object") {
          state.labTested[activeSample.id] = {};
        }
        state.labTested[activeSample.id][testId] = true;
        labUi.lastFocusedTest = testId;
        if (labUi.feedback && labUi.feedback.tone === "neutral") {
          labUi.feedback = null;
        }
        SLID.saveState();
        renderLab();

        // Показуємо прилад і результат тесту одразу поверх сцени, перед очима гравця
        const testMeta = tests.find((t) => t.id === testId);
        const res = (activeSample.results && activeSample.results[testId]) || {};
        if (testMeta && typeof SLID.openCluePopup === "function") {
          const isSpectrum = testId === "spectrum" || Array.isArray(res.peaks);
          const isSolubility = testId === "solubility";
          const isReagent = testId === "reagent";
          const visualBlock = isSpectrum
            ? renderChromatogramHtml(res.peaks, {
                mini: false,
                peakLabels: res.peakLabels,
                ariaLabel: `${activeSample.label} — ${testMeta.label}`
              })
            : isSolubility
              ? renderSolubilityVisualHtml(res)
              : isReagent
                ? renderReagentVisualHtml(res)
                : "";
          const detailText = res.detail || res.note || "";
          SLID.openCluePopup({
            eyebrow: `ЛАБОРАТОРНИЙ ТЕСТ · ${activeSample.shortLabel || activeSample.label}`,
            title: `${testMeta.icon || "🔬"} ${testMeta.label}`,
            badgeHtml: `<span class="badge-found">✓ Виконано</span>`,
            bodyHtml: `
              <div class="lab-readout-value" style="margin-bottom:8px;">${escapeHtml(res.label || "Показник зафіксовано")}</div>
              ${visualBlock}
              ${detailText ? `<p class="lab-readout-detail" style="margin-top:10px;">${escapeHtml(detailText)}</p>` : ""}
            `
          });
        }
      });
    });

    root.querySelectorAll("[data-lab-open-book]").forEach((btn) => {
      btn.addEventListener("click", () => {
        SLID.SFX.pinKey();
        labUi.bookOpen = true;
        renderLab();
      });
    });

    const closeBook = () => {
      labUi.bookOpen = false;
      renderLab();
    };
    const bookCloseBtn = root.querySelector("#lab-book-close-btn");
    if (bookCloseBtn) bookCloseBtn.addEventListener("click", closeBook);
    const bookBackdrop = root.querySelector("#lab-book-backdrop");
    if (bookBackdrop) {
      bookBackdrop.addEventListener("click", (e) => {
        if (e.target === bookBackdrop) closeBook();
      });
    }

    root.querySelectorAll("[data-lab-book-page]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.labBookPage);
        if (!Number.isFinite(idx)) return;
        SLID.SFX.pinKey();
        labUi.bookPageIdx = idx;
        renderLab();
      });
    });

    root.querySelectorAll("[data-lab-book-step]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const step = Number(btn.dataset.labBookStep);
        if (!Number.isFinite(step)) return;
        SLID.SFX.pinKey();
        labUi.bookPageIdx = Math.max(0, Math.min(references.length - 1, labUi.bookPageIdx + step));
        renderLab();
      });
    });

    root.querySelectorAll("[data-lab-pick-ref]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!activeSample || isSolved) return;
        if (!isSampleFullyTested(state, activeSample.id, tests)) return;

        const refId = btn.dataset.labPickRef;
        const chosenRef = references.find((r) => r && r.id === refId);
        if (!chosenRef) return;

        if (!isAnomalySample(activeSample, lab)) {
          SLID.SFX.pinKey();
          const sampleName = activeSample.shortLabel || activeSample.label;
          labUi.feedback = {
            tone: "neutral",
            refId: null,
            text: `Для зразка «${sampleName}» запис протоколу не потрібен.`
          };
          renderLab();
          return;
        }

        if (chosenRef.id === lab.correctSubstanceId) {
          labUi.feedback = null;
          labUi.bookOpen = false;
          const newlyAdded = lab.evidenceId ? SLID.collectEvidence(lab.evidenceId) : false;
          if (!newlyAdded) {
            SLID.SFX.evidenceFound();
          }
          renderLab();
          const confEl = document.getElementById("lab-confirmed-box");
          if (confEl && typeof confEl.scrollIntoView === "function") {
            confEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
          }
        } else {
          SLID.SFX.forensicMiss();
          state.labWrongAttempts = (Number(state.labWrongAttempts) || 0) + 1;
          SLID.saveState();
          const prefix = lab.wrongFeedbackPrefix || "Профіль не збігається:";
          const hint =
            chosenRef.wrongHint ||
            "Звір розчинність, колір реагенту та піки на хроматограмі.";
          labUi.feedback = {
            tone: "wrong",
            refId: chosenRef.id,
            text: `${prefix} ${hint}`.trim()
          };
          renderLab();
        }
      });
    });
  }

  SLID.views.lab = renderLab;

  Object.assign(SLID, {
    renderLab,
    getLabProgress
  });
})((window.SLID = window.SLID || {}));
