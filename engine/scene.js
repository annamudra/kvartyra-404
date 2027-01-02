// ============================================================================
// ПЛАТФОРМА «СЛІД» v4.0.0 — Огляд місця події (кімнати + ліхтарик) та Офіс детектива
// ============================================================================

(function (SLID) {
  "use strict";

  const { ctx, ui } = SLID;
  let flashlightTimers = [];
  let rippleTimers = [];
  const rakingUiState = {};

  function clearFlashlightEffects() {
    flashlightTimers.forEach((id) => clearTimeout(id));
    flashlightTimers = [];
    rippleTimers.forEach((id) => clearTimeout(id));
    rippleTimers = [];
    document.querySelectorAll(".flashlight-glint, .scene-search-ripple").forEach((el) => el.remove());
  }

  // ==========================================================================
  // МІСЦЕ ПОДІЇ: БАГАТОКІМНАТНИЙ ОГЛЯД ІЗ ЛІХТАРИКОМ
  // ==========================================================================
  function getApartmentRooms() {
    const data = ctx.data;
    if (data && Array.isArray(data.apartmentRooms) && data.apartmentRooms.length) {
      return data.apartmentRooms;
    }
    return [
      {
        id: "living",
        name: "Вітальня",
        fullName: "Вітальня та передпокій",
        icon: "🛋️",
        image: "",
        alt: "Місце події вночі",
        introTitle: "Огляньте кімнату",
        introText: "Досліджуйте місце події очима детектива: натискайте прямо на предмети інтер’єру на фото.",
        missPhrases: ["Слідів тут немає. Перевірте інші частини кімнати."],
        hotspots: (data && data.apartmentHotspots) || []
      }
    ];
  }

  function getCurrentRoom() {
    const rooms = getApartmentRooms();
    const activeId = ctx.state && ctx.state.activeRoom;
    return rooms.find((r) => r.id === activeId) || rooms[0];
  }

  function getAllApartmentHotspots() {
    return getApartmentRooms().flatMap((r) => r.hotspots || []);
  }

  function findZoneById(zoneId) {
    for (const room of getApartmentRooms()) {
      const zone = (room.hotspots || []).find((z) => z.id === zoneId);
      if (zone) return { room, zone };
    }
    return null;
  }

  function findZoneByEvidenceId(evId) {
    for (const room of getApartmentRooms()) {
      const zone = (room.hotspots || []).find((z) => z.evidenceId === evId);
      if (zone) return { room, zone };
    }
    return null;
  }

  function switchRoom(roomId) {
    const state = ctx.state;
    if (!state) return;
    const rooms = getApartmentRooms();
    if (!rooms.some((r) => r.id === roomId)) return;
    if (state.activeRoom === roomId) return;
    clearFlashlightEffects();
    SLID.SFX.pinKey();
    state.activeRoom = roomId;
    state.selectedZone = null;
    const fb = document.getElementById("scene-feedback");
    if (fb) fb.textContent = "";
    SLID.saveState();
    renderApartment(true);
  }

  function stepRoom(delta) {
    const state = ctx.state;
    if (!state) return;
    const rooms = getApartmentRooms();
    const curIdx = rooms.findIndex((r) => r.id === state.activeRoom);
    const nextIdx = ((curIdx < 0 ? 0 : curIdx) + delta + rooms.length) % rooms.length;
    switchRoom(rooms[nextIdx].id);
  }

  function getRakingMetrics(angle, minAngle, maxAngle) {
    const inRange = angle >= minAngle && angle <= maxAngle;
    const center = (minAngle + maxAngle) / 2;
    const halfSpan = Math.max(1, (maxAngle - minAngle) / 2);
    let clarity;
    if (inRange) {
      const distFromCenter = Math.abs(angle - center) / halfSpan;
      clarity = 1 - distFromCenter * 0.14;
    } else {
      const dist = angle < minAngle ? minAngle - angle : angle - maxAngle;
      clarity = dist <= 6 ? Math.max(0, 0.28 * (1 - dist / 6)) : 0;
    }
    return { inRange, clarity };
  }

  function getRakingEmbossStyle(clarity, isRevealed) {
    const effective = isRevealed ? 1 : clarity;
    const opacity = effective <= 0.01 ? "0" : effective.toFixed(3);
    if (effective >= 0.5) {
      const hi = (0.3 * effective).toFixed(2);
      const sh = (0.85 * effective).toFixed(2);
      const glow = (0.24 * effective).toFixed(2);
      return {
        opacity,
        textShadow: `-1px -1px 0 rgba(255,255,255,${hi}), 1px 1px 2px rgba(0,0,0,${sh}), 0 0 14px rgba(230,170,62,${glow})`
      };
    }
    return {
      opacity,
      textShadow: "none"
    };
  }

  function getRakingPaperBg(angle, clarity, isRevealed) {
    const effective = isRevealed ? 1 : clarity;
    const spotX = Math.min(95, Math.max(5, Math.round((angle / 90) * 100)));
    const glowAlpha = (0.18 * effective).toFixed(3);
    return `radial-gradient(circle at ${spotX}% 35%, rgba(230,170,62,${glowAlpha}), rgba(20,23,31,0.96) 68%), #14171f`;
  }

  function getRakingUiState(zone, rl, isRevealed, minAngle, maxAngle) {
    const state = ctx.state;
    const notInspected = !state || !Array.isArray(state.inspectedZones) || !state.inspectedZones.includes(zone.id);
    if (!rakingUiState[zone.id] || (!isRevealed && notInspected)) {
      rakingUiState[zone.id] = {
        side: isRevealed ? "back" : "front",
        angle: isRevealed ? Math.round((minAngle + maxAngle) / 2) : 48,
        reachedTarget: isRevealed
      };
    }
    const uiState = rakingUiState[zone.id];
    if (isRevealed) uiState.reachedTarget = true;
    return uiState;
  }

  function buildRakingWorkbenchHtml(rl, uiState, isRevealed, hasEvidence, minAngle, maxAngle, escapeHtml) {
    const isFront = uiState.side !== "back";
    const metrics = getRakingMetrics(uiState.angle, minAngle, maxAngle);
    const embossStyle = getRakingEmbossStyle(metrics.clarity, isRevealed);
    const paperBg = getRakingPaperBg(uiState.angle, metrics.clarity, isRevealed);
    const canConfirm = uiState.reachedTarget || isRevealed;

    const headHtml = `
      <div class="raking-head" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:12px;">
        <div class="raking-side-toggle" role="tablist" aria-label="Сторона аркуша" style="display:flex;gap:6px;">
          <button type="button" class="btn btn-sm ${isFront ? "btn-primary" : "btn-secondary"} raking-side-btn" data-side="front">Лицьовий бік</button>
          <button type="button" class="btn btn-sm ${!isFront ? "btn-primary" : "btn-secondary"} raking-side-btn" data-side="back">Зворотний бік</button>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          ${isRevealed ? `<span class="badge-found raking-revealed-badge">✓ Тиснення зафіксовано</span>` : ""}
          <button type="button" class="btn btn-secondary btn-sm" id="raking-flip-btn">↻ Перевернути аркуш</button>
        </div>
      </div>
    `;

    let bodyHtml;
    if (isFront) {
      const safeFrontQuote = escapeHtml(rl.frontQuote || "").replace(/\n/g, "<br/>");
      bodyHtml = `
        <div class="doc-artifact doc-threat raking-front-sheet">
          <div class="threat-text">${safeFrontQuote}</div>
        </div>
      `;
    } else {
      const subHtml = rl.embossSub
        ? `<div class="raking-emboss-sub" id="raking-emboss-sub" style="opacity:${embossStyle.opacity};text-shadow:${embossStyle.textShadow};font-family:var(--font-mono);font-size:0.74rem;letter-spacing:0.08em;color:#b8aa8d;margin-top:6px;user-select:none;">${escapeHtml(rl.embossSub)}</div>`
        : "";
      const controlsHtml = hasEvidence
        ? ""
        : `
          <div class="raking-controls" style="margin-top:12px;display:flex;flex-direction:column;gap:10px;">
            <div class="raking-slider-row" style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
              <label for="raking-angle-slider" id="raking-angle-value" style="font-family:var(--font-mono);font-size:0.78rem;color:var(--amber);">Кут світла: ${uiState.angle}°</label>
              <span class="raking-angle-hint" id="raking-angle-hint" style="font-size:0.75rem;color:var(--text-muted);">${metrics.inRange ? "Відбиток проявляється дзеркально" : "Змінюйте кут бічного світла"}</span>
            </div>
            <input type="range" min="0" max="90" value="${uiState.angle}" id="raking-angle-slider" style="width:100%;accent-color:#e6aa3e;cursor:pointer;" />
            <div class="raking-decode-box${canConfirm ? "" : " hidden"}" id="raking-decode-box" style="display:${canConfirm ? "flex" : "none"};flex-direction:column;gap:8px;margin-top:4px;padding-top:10px;border-top:1px solid rgba(255,255,255,0.1);">
              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                <button type="button" id="raking-mirror-btn" class="btn btn-secondary btn-sm">⇄ ${uiState.mirrored ? "Повернути як на звороті" : "Віддзеркалити"}</button>
                <span style="font-size:0.75rem;color:var(--text-muted);">Впишіть назву з відбитка, щоб зафіксувати доказ:</span>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:8px;">
                <input type="text" id="raking-guess-input" class="raking-guess-input" placeholder="Назва на відбитку..." value="${escapeHtml(uiState.guess || "")}" autocomplete="off" />
                <button type="button" id="raking-confirm-btn" class="btn btn-primary btn-sm">Перевірити</button>
              </div>
              ${uiState.guessError ? `<div class="raking-guess-error" id="raking-guess-error">${escapeHtml(uiState.guessError)}</div>` : `<div class="raking-guess-error" id="raking-guess-error" style="display:none;"></div>`}
            </div>
          </div>
        `;
      const isMirrored = !hasEvidence && !uiState.mirrored;
      bodyHtml = `
        <div class="raking-paper${metrics.inRange || isRevealed ? " is-lit" : ""}" id="raking-paper-stage" style="--light-angle:${uiState.angle}deg;background:${paperBg};border:1px solid rgba(255,255,255,0.12);border-radius:10px;padding:24px 18px;text-align:center;">
          <div class="raking-emboss${isMirrored ? " is-mirrored" : ""}" id="raking-emboss-text" style="opacity:${embossStyle.opacity};text-shadow:${embossStyle.textShadow};transform:${isMirrored ? "scaleX(-1)" : "none"};font-family:var(--font-serif);font-size:1.28rem;font-weight:700;letter-spacing:0.16em;color:#e8d7b4;user-select:none;display:inline-block;transition:transform 0.28s ease;">${escapeHtml(rl.embossText || "")}</div>
          ${subHtml}
        </div>
        ${controlsHtml}
      `;
    }

    return `<div class="raking-workbench" data-raking-found="${canConfirm ? "1" : "0"}" style="padding:14px;border-radius:12px;background:#10141d;border:1px solid rgba(255,255,255,0.12);">${headHtml}${bodyHtml}</div>`;
  }

  function buildRakingLightContext(zone) {
    const state = ctx.state;
    const rl = zone && zone.rakingLight;
    if (!rl || !state) return null;
    const escapeHtml = SLID.escapeHtml;
    const stateFlag = rl.stateFlag || "noteLightRevealed";
    const hasEvidence = Boolean(rl.evidenceId && SLID.hasEvidence(rl.evidenceId));
    const isRevealed = Boolean(hasEvidence || state[stateFlag]);
    const minAngle = typeof rl.targetAngleMin === "number" ? rl.targetAngleMin : 14;
    const maxAngle = typeof rl.targetAngleMax === "number" ? rl.targetAngleMax : 34;
    const uiState = getRakingUiState(zone, rl, isRevealed, minAngle, maxAngle);
    const html = buildRakingWorkbenchHtml(
      rl,
      uiState,
      isRevealed,
      hasEvidence,
      minAngle,
      maxAngle,
      escapeHtml
    );
    return { rl, uiState, isRevealed, minAngle, maxAngle, html };
  }

  function bindRakingWorkbench(inspector, rl, uiState, isRevealed, minAngle, maxAngle, onRefresh) {
    const workbench = inspector.querySelector(".raking-workbench");
    if (!workbench) return;
    const refresh = typeof onRefresh === "function" ? onRefresh : () => renderApartment();

    workbench.querySelectorAll(".raking-side-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const nextSide = btn.dataset.side === "back" ? "back" : "front";
        if (uiState.side === nextSide) return;
        uiState.side = nextSide;
        SLID.SFX.pinKey();
        refresh();
      });
    });

    const flipBtn = workbench.querySelector("#raking-flip-btn");
    if (flipBtn) {
      flipBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        uiState.side = uiState.side === "back" ? "front" : "back";
        SLID.SFX.pinKey();
        refresh();
      });
    }

    const slider = workbench.querySelector("#raking-angle-slider");
    if (slider) {
      slider.addEventListener("input", () => {
        const angle = Number(slider.value);
        uiState.angle = angle;
        const { inRange, clarity } = getRakingMetrics(angle, minAngle, maxAngle);
        const embossStyle = getRakingEmbossStyle(clarity, isRevealed);

        const angleEl = workbench.querySelector("#raking-angle-value");
        if (angleEl) angleEl.textContent = `Кут світла: ${angle}°`;

        const hintEl = workbench.querySelector("#raking-angle-hint");
        if (hintEl) {
          hintEl.textContent = inRange ? "Тиснення чітко проявляється" : "Змінюйте кут бічного світла";
        }

        const paperEl = workbench.querySelector("#raking-paper-stage");
        if (paperEl) {
          paperEl.classList.toggle("is-lit", inRange || isRevealed);
          paperEl.style.setProperty("--light-angle", `${angle}deg`);
          paperEl.style.background = getRakingPaperBg(angle, clarity, isRevealed);
        }

        ["#raking-emboss-text", "#raking-emboss-sub"].forEach((sel) => {
          const el = workbench.querySelector(sel);
          if (!el) return;
          el.style.opacity = embossStyle.opacity;
          el.style.textShadow = embossStyle.textShadow;
        });

        if (inRange && !uiState.reachedTarget) {
          uiState.reachedTarget = true;
          workbench.dataset.rakingFound = "1";
          SLID.SFX.pinKey();
          const decodeBox = workbench.querySelector("#raking-decode-box");
          if (decodeBox) {
            decodeBox.classList.remove("hidden");
            decodeBox.style.display = "flex";
          }
        }
      });
    }

    const mirrorBtn = workbench.querySelector("#raking-mirror-btn");
    if (mirrorBtn) {
      mirrorBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        uiState.mirrored = !uiState.mirrored;
        SLID.SFX.pinKey();
        refresh();
      });
    }

    const guessInput = workbench.querySelector("#raking-guess-input");
    const submitGuess = () => {
      const state = ctx.state;
      if (!state) return;
      const rawVal = guessInput ? guessInput.value : "";
      uiState.guess = rawVal;
      const normalize = (s) =>
        String(s || "")
          .toLowerCase()
          .replace(/[\s\-–—"'«».,]+/g, "")
          .trim();
      const expected = normalize(rl.embossText || "");
      if (rawVal && expected && normalize(rawVal) === expected) {
        uiState.guessError = "";
        state[rl.stateFlag || "noteLightRevealed"] = true;
        if (rl.evidenceId) SLID.collectEvidence(rl.evidenceId);
        SLID.saveState();
        SLID.updateCounters();
        refresh();
      } else {
        SLID.SFX.forensicMiss();
        uiState.guessError = "Не збігається. Спробуйте уважно прочитати відбиток під гострим кутом (можна скористатись «⇄ Віддзеркалити»).";
        const errEl = workbench.querySelector("#raking-guess-error");
        if (errEl) {
          errEl.textContent = uiState.guessError;
          errEl.style.display = "block";
        }
      }
    };

    if (guessInput) {
      guessInput.addEventListener("input", () => {
        uiState.guess = guessInput.value;
      });
      guessInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          submitGuess();
        }
      });
    }

    const confirmBtn = workbench.querySelector("#raking-confirm-btn");
    if (confirmBtn) {
      confirmBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        submitGuess();
      });
    }
  }

  function renderApartment(animateRoom = false) {
    const state = ctx.state;
    const data = ctx.data;
    if (!state || !data) return;
    const escapeHtml = SLID.escapeHtml;

    const rooms = getApartmentRooms();
    const room = getCurrentRoom();
    const roomIdx = rooms.findIndex((r) => r.id === room.id);
    const prevRoom = rooms[(roomIdx - 1 + rooms.length) % rooms.length];
    const nextRoom = rooms[(roomIdx + 1) % rooms.length];

    const sceneImg = document.getElementById("apartment-scene-img");
    if (sceneImg) {
      if (sceneImg.getAttribute("src") !== room.image) {
        sceneImg.setAttribute("src", room.image);
        sceneImg.setAttribute("alt", room.alt || room.fullName);
      }
      if (animateRoom) {
        sceneImg.classList.remove("room-fade");
        void sceneImg.offsetWidth;
        sceneImg.classList.add("room-fade");
      }
    }

    const roomHud = document.getElementById("scene-room-hud");
    if (roomHud) {
      const dotsHtml = rooms
        .map((r) => {
          const isDone = r.hotspots.every((z) => state.inspectedZones.includes(z.id));
          const isActive = r.id === room.id;
          return `<span class="scene-room-dot${isDone ? " done" : ""}${isActive ? " active" : ""}"></span>`;
        })
        .join("");
      const hudPrefix = data.meta && data.meta.sceneHudPrefix ? `${escapeHtml(data.meta.sceneHudPrefix)} · ` : "";
      roomHud.innerHTML = `
        <span class="scene-room-pill">${room.icon} ${hudPrefix}${escapeHtml(room.fullName)}</span>
        <span class="scene-room-pill"><span class="scene-room-dots">${dotsHtml}</span>${roomIdx + 1} / ${rooms.length}</span>
      `;
    }

    const navArrows = document.getElementById("scene-nav-arrows");
    if (navArrows) {
      const prevFound = prevRoom.hotspots.filter((z) => state.inspectedZones.includes(z.id)).length;
      const prevDone = prevFound >= prevRoom.hotspots.length;
      const nextFound = nextRoom.hotspots.filter((z) => state.inspectedZones.includes(z.id)).length;
      const nextDone = nextFound >= nextRoom.hotspots.length;

      navArrows.innerHTML = `
        <button class="scene-arrow-btn prev" id="room-arrow-prev" type="button" title="Перейти в кімнату: ${escapeHtml(prevRoom.fullName)}">
          <span class="scene-arrow-chevron" aria-hidden="true">←</span>
          <span>${prevRoom.icon} ${escapeHtml(prevRoom.name)}</span>
          <span class="scene-arrow-status${prevDone ? " done" : ""}">${prevDone ? "✓" : `${prevFound}/${prevRoom.hotspots.length}`}</span>
        </button>
        <button class="scene-arrow-btn next" id="room-arrow-next" type="button" title="Перейти в кімнату: ${escapeHtml(nextRoom.fullName)}">
          <span class="scene-arrow-status${nextDone ? " done" : ""}">${nextDone ? "✓" : `${nextFound}/${nextRoom.hotspots.length}`}</span>
          <span>${nextRoom.icon} ${escapeHtml(nextRoom.name)}</span>
          <span class="scene-arrow-chevron" aria-hidden="true">→</span>
        </button>
      `;

      navArrows.querySelector("#room-arrow-prev").addEventListener("click", (e) => {
        e.stopPropagation();
        switchRoom(prevRoom.id);
      });
      navArrows.querySelector("#room-arrow-next").addEventListener("click", (e) => {
        e.stopPropagation();
        switchRoom(nextRoom.id);
      });
    }

    const layer = document.getElementById("hotspots-layer");
    const quickBar = document.getElementById("zone-quick-bar");
    if (!layer || !quickBar) return;
    clearFlashlightEffects();
    layer.innerHTML = "";
    quickBar.innerHTML = "";

    const roomFoundCount = room.hotspots.filter((z) => state.inspectedZones.includes(z.id)).length;
    const roomAllFound = roomFoundCount >= room.hotspots.length;

    const flashBtn = document.getElementById("flashlight-btn");
    if (flashBtn) {
      flashBtn.classList.toggle("hidden", roomAllFound);
    }

    room.hotspots.forEach((zone) => {
      const found = state.inspectedZones.includes(zone.id);
      const selected = state.selectedZone === zone.id;
      const isAmbient = Boolean(zone.ambient && !zone.evidenceId);
      const isPasscodeHint = Boolean(zone.passcodeHint);

      if (found) {
        const pin = document.createElement("button");
        pin.type = "button";
        const kindCls = isAmbient ? " ambient" : "";
        pin.className = `hotspot-pin found${kindCls}${selected ? " selected" : ""}`;
        pin.style.left = `${zone.x}%`;
        pin.style.top = `${zone.y}%`;
        pin.title = zone.label;
        pin.textContent = isAmbient ? "👁" : "✓";
        pin.addEventListener("click", (e) => {
          e.stopPropagation();
          inspectZone(zone.id);
        });
        layer.appendChild(pin);

        const chip = document.createElement("button");
        chip.type = "button";
        const chipKind = isAmbient ? " ambient-found" : "";
        const statusMark = isAmbient ? "👁️" : "✓";
        chip.className = `zone-chip found${chipKind}${selected ? " active" : ""}`;
        chip.innerHTML = `<span>${escapeHtml(zone.shortLabel)}</span><span class="zone-status">${statusMark}</span>`;
        chip.addEventListener("click", () => inspectZone(zone.id));
        quickBar.appendChild(chip);
      } else {
        const chip = document.createElement("div");
        chip.className = "zone-chip locked-chip";
        chip.innerHTML = `<span>???</span><span class="zone-status">•</span>`;
        quickBar.appendChild(chip);
      }
    });

    const inspector = document.getElementById("zone-inspector");
    if (!inspector) return;
    const zone = room.hotspots.find((z) => z.id === state.selectedZone);
    const orderedNextRooms = [...rooms.slice(roomIdx + 1), ...rooms.slice(0, roomIdx)];
    const nextUnfinishedRoom = orderedNextRooms.find((r) =>
      r.hotspots.some((z) => !state.inspectedZones.includes(z.id))
    );

    if (!zone) {
      inspector.innerHTML = `
        <div class="inspector-placeholder">
          <div class="placeholder-icon">${room.icon}</div>
          <h3>${escapeHtml(room.introTitle || `Огляньте: ${room.fullName}`)}</h3>
          <div class="mini-tip">У цій кімнаті знайдено <strong>${roomFoundCount} із ${room.hotspots.length}</strong> точок.</div>
        </div>
      `;
      return;
    }

    const isAmbient = Boolean(zone.ambient && !zone.evidenceId);
    const isPasscodeHint = Boolean(zone.passcodeHint);
    let badgeHtml;
    if (zone.rakingLight) {
      const rlEvId = zone.rakingLight.evidenceId;
      badgeHtml = rlEvId && SLID.hasEvidence(rlEvId)
        ? `<span class="badge-found">✓ Доказ № ${SLID.getEvidenceNumber(rlEvId)}</span>`
        : `<span class="badge-found badge-passcode badge-raking">🔦 Потрібен огляд під світлом</span>`;
    } else if (zone.sampleCollection) {
      const pendingId = zone.pendingEvidenceId;
      badgeHtml = pendingId && SLID.hasEvidence(pendingId)
        ? `<span class="badge-found">✓ Доказ № ${SLID.getEvidenceNumber(pendingId)}</span>`
        : `<span class="badge-found badge-passcode badge-sample">🧪 Проби відібрано</span>`;
    } else if (zone.evidenceId) {
      badgeHtml = `<span class="badge-found">✓ Доказ № ${SLID.getEvidenceNumber(zone.evidenceId)}</span>`;
    } else {
      badgeHtml = `<span class="badge-found badge-ambient">👁️ Деталь огляду</span>`;
    }

    const nextBannerHtml =
      roomAllFound && nextUnfinishedRoom
        ? `
          <div class="room-complete-banner">
            <span>✓ У кімнаті «${escapeHtml(room.name)}» усе оглянуто — переходьте стрілочками на фото до інших кімнат</span>
          </div>
        `
        : "";

    let docContentHtml = zone.artifactHtml || "";
    let rakingCtx = null;
    if (zone.rakingLight) {
      const rl = zone.rakingLight;
      const stateFlag = rl.stateFlag || "noteLightRevealed";
      const hasEvidence = Boolean(rl.evidenceId && SLID.hasEvidence(rl.evidenceId));
      const isRevealed = Boolean(hasEvidence || state[stateFlag]);
      const minAngle = typeof rl.targetAngleMin === "number" ? rl.targetAngleMin : 14;
      const maxAngle = typeof rl.targetAngleMax === "number" ? rl.targetAngleMax : 34;
      const uiState = getRakingUiState(zone, rl, isRevealed, minAngle, maxAngle);
      docContentHtml = buildRakingWorkbenchHtml(
        rl,
        uiState,
        isRevealed,
        hasEvidence,
        minAngle,
        maxAngle,
        escapeHtml
      );
      rakingCtx = { rl, uiState, isRevealed, minAngle, maxAngle };
    }

    const showLabBtn = Boolean(
      zone.sampleCollection && !(zone.pendingEvidenceId && SLID.hasEvidence(zone.pendingEvidenceId))
    );
    const labBtnHtml = showLabBtn
      ? `<div class="zone-sample-actions" style="margin-top:12px;"><button type="button" id="zone-go-lab-btn" class="btn btn-primary btn-sm">🗺️ Відкрити карту → до лабораторії</button></div>`
      : "";

    inspector.innerHTML = `
      <div class="inspector-head">
        <h3>${escapeHtml(zone.label)}</h3>
        ${badgeHtml}
      </div>
      <p class="inspector-desc">${zone.description}</p>
      <div class="zoomable-doc" id="zone-artifact-zoom" title="Натисніть, щоб збільшити документ">
        ${docContentHtml}
        <span class="zoom-hint-tag">🔍 Натисніть, щоб роздивитися ближче</span>
      </div>
      ${labBtnHtml}
      ${nextBannerHtml}
    `;

    if (rakingCtx) {
      bindRakingWorkbench(
        inspector,
        rakingCtx.rl,
        rakingCtx.uiState,
        rakingCtx.isRevealed,
        rakingCtx.minAngle,
        rakingCtx.maxAngle
      );
    }

    const goLabBtn = inspector.querySelector("#zone-go-lab-btn");
    if (goLabBtn) {
      goLabBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        SLID.SFX.pinKey();
        SLID.switchTab("map");
        if (zone.targetLabLocationId && typeof SLID.selectMapLocation === "function") {
          SLID.selectMapLocation(zone.targetLabLocationId);
        }
      });
    }

    const zoomEl = inspector.querySelector("#zone-artifact-zoom");
    if (zoomEl) {
      zoomEl.addEventListener("click", (e) => {
        if (e.target.closest("input, button, label, .raking-controls, .raking-side-toggle")) return;
        if (rakingCtx) {
          if (rakingCtx.isRevealed && zone.artifactHtml) {
            SLID.openLightboxHtml(zone.artifactHtml, zone.label);
          } else {
            const safeLightboxFront = escapeHtml(rakingCtx.rl.frontQuote || "").replace(/\n/g, "<br/>");
            const frontHtml = rakingCtx.rl.frontQuote
              ? `<div class="doc-artifact doc-threat"><div class="threat-text">${safeLightboxFront}</div></div>`
              : zone.artifactHtml;
            if (frontHtml) SLID.openLightboxHtml(frontHtml, zone.label);
          }
          return;
        }
        SLID.openLightboxHtml(zone.artifactHtml, zone.label);
      });
    }
  }

  function handleSceneClick(e) {
    const room = getCurrentRoom();
    const wrap = document.getElementById("apartment-scene-wrap");
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    const xPct = ((e.clientX - rect.left) / rect.width) * 100;
    const yPct = ((e.clientY - rect.top) / rect.height) * 100;

    const matches = room.hotspots
      .filter((z) => z.hitBox && xPct >= z.hitBox.x1 && xPct <= z.hitBox.x2 && yPct >= z.hitBox.y1 && yPct <= z.hitBox.y2)
      .sort((a, b) => (b.priority || 0) - (a.priority || 0));

    const fb = document.getElementById("scene-feedback");
    if (matches.length > 0) {
      if (fb) fb.textContent = "";
      inspectZone(matches[0].id);
    } else {
      SLID.SFX.forensicMiss();
      const ripple = document.createElement("div");
      ripple.className = "scene-search-ripple";
      ripple.style.left = `${xPct}%`;
      ripple.style.top = `${yPct}%`;
      wrap.appendChild(ripple);
      const t = setTimeout(() => {
        ripple.remove();
        rippleTimers = rippleTimers.filter((id) => id !== t);
      }, 750);
      rippleTimers.push(t);
      if (fb) {
        const phrases = room.missPhrases || [
          "Порожньо — спробуйте оглянути інші предмети в цій кімнаті.",
          "Слідів тут немає. Перевірте інші частини кімнати."
        ];
        fb.textContent = phrases[Math.floor(Math.random() * phrases.length)];
      }
    }
  }

  function triggerFlashlightScan() {
    const state = ctx.state;
    if (!state) return;
    const room = getCurrentRoom();
    const layer = document.getElementById("hotspots-layer");
    if (!layer) return;
    clearFlashlightEffects();
    const remaining = room.hotspots.filter((z) => !state.inspectedZones.includes(z.id));
    if (!remaining.length) return;
    SLID.SFX.pinKey();
    remaining.forEach((z) => {
      const glint = document.createElement("div");
      glint.className = "flashlight-glint";
      glint.style.left = `${z.x}%`;
      glint.style.top = `${z.y}%`;
      layer.appendChild(glint);
      const t = setTimeout(() => {
        glint.remove();
        flashlightTimers = flashlightTimers.filter((id) => id !== t);
      }, 2250);
      flashlightTimers.push(t);
    });
  }

  function inspectZone(zoneId) {
    const state = ctx.state;
    const data = ctx.data;
    if (!state || !data) return;
    const found = findZoneById(zoneId);
    if (!found) return;
    const { room, zone } = found;
    state.activeRoom = room.id;
    state.selectedZone = zoneId;
    const isFirstInspect = !state.inspectedZones.includes(zoneId);
    if (isFirstInspect) {
      state.inspectedZones.push(zoneId);
    }

    if (zone.rakingLight) {
      SLID.SFX.pinKey();
      if (isFirstInspect) {
        SLID.showToast("✉️ ДЕТАЛЬ ОГЛЯДУ", zone.label, "apartment");
      }
    } else if (zone.sampleCollection) {
      const sampleFlag = zone.sampleStateFlag || "wineSamplesCollected";
      if (!state[sampleFlag]) {
        state[sampleFlag] = true;
        SLID.SFX.evidenceFound();
        const labLoc =
          zone.targetLabLocationId && SLID.getMapLocationById
            ? SLID.getMapLocationById(zone.targetLabLocationId)
            : null;
        const sampleMsg =
          zone.sampleToastText ||
          (labLoc
            ? `Зразки відібрано — на карті міста позначено «${labLoc.title || labLoc.shortTitle || "Токсикологічна лабораторія"}».`
            : "Зразки відібрано — лабораторію позначено на карті міста.");
        SLID.showToast("🧪 ПРОБИ ВІДІБРАНО", sampleMsg, "apartment");
      } else {
        SLID.SFX.pinKey();
      }
    } else if (zone.evidenceId) {
      const isNew = SLID.collectEvidence(zone.evidenceId);
      if (!isNew) SLID.SFX.pinKey();
    } else if (isFirstInspect) {
      if (zone.passcodeHint) {
        SLID.SFX.evidenceFound();
        SLID.showToast("👁️ ДЕТАЛЬ ОГЛЯДУ", zone.toastText || zone.label, "apartment");
      } else {
        SLID.SFX.pinKey();
        SLID.showToast("👁️ ДЕТАЛЬ ОГЛЯДУ", zone.toastText || zone.label, "apartment");
      }
    } else {
      SLID.SFX.pinKey();
    }

    SLID.saveState();
    SLID.updateCounters();
    renderApartment();

    // Відкриваємо знайдений доказ / деталь огляду поверх сцени, перед очима гравця
    openZonePopup(zoneId);
  }

  function openZonePopup(zoneId) {
    const state = ctx.state;
    const data = ctx.data;
    if (!state || !data || typeof SLID.openCluePopup !== "function") return;
    const found = findZoneById(zoneId);
    if (!found) return;
    const { room, zone } = found;

    const rakingCtx = zone.rakingLight ? buildRakingLightContext(zone) : null;
    const badgeHtml = zone.rakingLight
      ? SLID.hasEvidence(zone.rakingLight.evidenceId)
        ? `<span class="badge-found">✓ Доказ № ${SLID.getEvidenceNumber(zone.rakingLight.evidenceId)}</span>`
        : `<span class="badge-found badge-ambient">🔦 Потрібен огляд під світлом</span>`
      : zone.sampleCollection
        ? SLID.hasEvidence(zone.pendingEvidenceId)
          ? `<span class="badge-found">✓ Доказ № ${SLID.getEvidenceNumber(zone.pendingEvidenceId)}</span>`
          : `<span class="badge-found badge-ambient">🧪 Проби відібрано</span>`
        : zone.evidenceId
          ? `<span class="badge-found">✓ Доказ № ${SLID.getEvidenceNumber(zone.evidenceId)}</span>`
          : `<span class="badge-found badge-ambient">👁️ Деталь огляду</span>`;

    const docContentHtml = rakingCtx ? rakingCtx.html : (zone.artifactHtml || "");
    const labBtnHtml =
      zone.sampleCollection && !SLID.hasEvidence(zone.pendingEvidenceId)
        ? `<div class="sample-lab-action" style="margin-top:12px;"><button type="button" class="btn btn-primary btn-sm" id="popup-go-lab-btn">🗺️ Відкрити карту → до лабораторії</button></div>`
        : "";

    SLID.openCluePopup({
      eyebrow: room.fullName || room.name || "ОГЛЯД КІМНАТИ",
      title: zone.label,
      badgeHtml,
      bodyHtml: `
        <p class="inspector-desc" style="margin-top:0;">${zone.description}</p>
        ${docContentHtml ? `<div class="popup-doc-wrap">${docContentHtml}</div>` : ""}
        ${labBtnHtml}
      `,
      onMount(bodyEl, closePopup) {
        if (rakingCtx) {
          bindRakingWorkbench(
            bodyEl,
            rakingCtx.rl,
            rakingCtx.uiState,
            rakingCtx.isRevealed,
            rakingCtx.minAngle,
            rakingCtx.maxAngle,
            () => {
              renderApartment();
              openZonePopup(zoneId);
            }
          );
        }
        const goLabBtn = bodyEl.querySelector("#popup-go-lab-btn");
        if (goLabBtn) {
          goLabBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            SLID.SFX.pinKey();
            closePopup();
            SLID.switchTab("map");
            if (zone.targetLabLocationId && typeof SLID.selectMapLocation === "function") {
              SLID.selectMapLocation(zone.targetLabLocationId);
            }
          });
        }
      }
    });
  }

  // ==========================================================================
  // ЛОКАЦІЯ «ОФІС ДЕТЕКТИВА» (ІНТЕРАКТИВНИЙ КАБІНЕТ БЕЗ ПІДКАЗОК)
  // ==========================================================================
  function formatOfficeItemText(item) {
    const state = ctx.state;
    const data = ctx.data;
    const pProg = SLID.getPhoneCluesProgress();
    const raw =
      item.textUnlockedTemplate && state && state.phonePasscodeUnlocked
        ? item.textUnlockedTemplate
        : item.textLocked || item.textTemplate || item.text || "";

    return raw
      .replace(/\{phoneFound\}/g, String(pProg.found))
      .replace(/\{phoneTotal\}/g, String(pProg.total))
      .replace(/\{linksFound\}/g, String((state && state.boardLinksFound.length) || 0))
      .replace(/\{linksTotal\}/g, String((data && data.board && data.board.links.length) || 0))
      .replace(/\{evFound\}/g, String((state && state.collectedEvidence.length) || 0))
      .replace(/\{evTotal\}/g, String(Object.keys((data && data.evidence) || {}).length));
  }

  function executeOfficeAction(action) {
    if (!action) return;
    if (action.type === "tab") {
      SLID.SFX.pinKey();
      SLID.switchTab(action.tab);
    } else if (action.type === "subtab") {
      SLID.SFX.pinKey();
      SLID.switchTab(action.tab);
      SLID.switchSubtab(action.subtab);
    } else if (action.type === "lightbox") {
      SLID.SFX.pinKey();
      SLID.openEvidenceLightbox(action.evidenceId);
    } else if (action.type === "document_lightbox") {
      SLID.SFX.pinKey();
      if (SLID.openDocumentLightbox) SLID.openDocumentLightbox(action);
    } else if (action.type === "collect_lightbox") {
      SLID.collectEvidence(action.evidenceId);
      SLID.SFX.pinKey();
      SLID.openEvidenceLightbox(action.evidenceId);
    }
  }

  function getOfficeEvidenceId(item) {
    if (!item) return null;
    if (item.collectOnSelect) return item.collectOnSelect;
    if (item.action && item.action.type === "collect_lightbox") return item.action.evidenceId || null;
    return null;
  }

  function getOfficeEvidenceProgress() {
    const state = ctx.state;
    const officeCfg = (ctx.data && ctx.data.office) || {};
    const evIds = [];
    (officeCfg.items || []).forEach((item) => {
      const evId = getOfficeEvidenceId(item);
      if (evId && !evIds.includes(evId)) evIds.push(evId);
    });
    const found = state
      ? evIds.filter((id) => Array.isArray(state.collectedEvidence) && state.collectedEvidence.includes(id)).length
      : 0;
    return { found, total: evIds.length };
  }

  function getOfficeItems() {
    const officeCfg = (ctx.data && ctx.data.office) || {};
    return (officeCfg.items || []).map((item) => ({
      ...item,
      resolvedText: formatOfficeItemText(item),
      onPrimary: () => executeOfficeAction(item.action)
    }));
  }

  function matchesHitBoxes(item, xPct, yPct) {
    const boxes = item.hitBoxes || (item.hitBox ? [item.hitBox] : []);
    return boxes.some((b) => xPct >= b.x1 && xPct <= b.x2 && yPct >= b.y1 && yPct <= b.y2);
  }

  function handleOfficeSceneClick(e) {
    const wrap = document.getElementById("office-scene-wrap");
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    const xPct = ((e.clientX - rect.left) / rect.width) * 100;
    const yPct = ((e.clientY - rect.top) / rect.height) * 100;

    const items = getOfficeItems();
    const matches = items
      .filter((it) => matchesHitBoxes(it, xPct, yPct))
      .sort((a, b) => (b.priority || 0) - (a.priority || 0));

    const fb = document.getElementById("office-feedback");

    if (matches.length > 0) {
      if (fb) fb.textContent = "";
      const item = matches[0];
      if (item.instantAction) {
        ui.selectedOfficeItem = null;
        item.onPrimary();
        return;
      }
      if (ui.selectedOfficeItem === item.id) {
        item.onPrimary();
        return;
      }
      ui.selectedOfficeItem = item.id;
      if (item.collectOnSelect) {
        const isNew = SLID.collectEvidence(item.collectOnSelect);
        if (!isNew) SLID.SFX.pinKey();
      } else {
        SLID.SFX.pinKey();
      }
      renderOffice();
      return;
    }

    SLID.SFX.forensicMiss();
    const ripple = document.createElement("div");
    ripple.className = "scene-search-ripple";
    ripple.style.left = `${xPct}%`;
    ripple.style.top = `${yPct}%`;
    wrap.appendChild(ripple);
    const t = setTimeout(() => {
      ripple.remove();
      rippleTimers = rippleTimers.filter((id) => id !== t);
    }, 750);
    rippleTimers.push(t);

    if (fb) {
      const ambientList = (ctx.data && ctx.data.office && ctx.data.office.ambientHints) || [];
      const ambient = ambientList.find(
        (z) => xPct >= z.hitBox.x1 && xPct <= z.hitBox.x2 && yPct >= z.hitBox.y1 && yPct <= z.hitBox.y2
      );
      if (ambient) {
        fb.textContent = ambient.text;
      } else {
        const phrases = [
          "Тут нічого особливого. Придивіться уважніше до кабінету.",
          "Порожньо — спробуйте оглянути інші предмети в кімнаті."
        ];
        fb.textContent = phrases[Math.floor(Math.random() * phrases.length)];
      }
    }
  }

  function renderOffice() {
    const state = ctx.state;
    const escapeHtml = SLID.escapeHtml;

    const officeProg = getOfficeEvidenceProgress();
    const officeCountEl = document.getElementById("office-evidence-count");
    if (officeCountEl) {
      officeCountEl.textContent = `${officeProg.found} з ${officeProg.total}`;
    }
    const officeCounterEl = document.getElementById("office-evidence-counter");
    if (officeCounterEl) {
      officeCounterEl.classList.toggle("is-complete", officeProg.total > 0 && officeProg.found >= officeProg.total);
    }

    const items = getOfficeItems();
    const officeLayer = document.getElementById("office-hotspots-layer");
    if (officeLayer) {
      officeLayer.innerHTML = "";
      items.forEach((item) => {
        const evId = getOfficeEvidenceId(item);
        if (!evId) return;
        const collected = state && Array.isArray(state.collectedEvidence) && state.collectedEvidence.includes(evId);
        if (collected) return;
        const boxes = item.hitBoxes || (item.hitBox ? [item.hitBox] : []);
        const fallbackBox = boxes[0];
        const mx = item.marker && typeof item.marker.x === "number"
          ? item.marker.x
          : fallbackBox
          ? (fallbackBox.x1 + fallbackBox.x2) / 2
          : null;
        const my = item.marker && typeof item.marker.y === "number"
          ? item.marker.y
          : fallbackBox
          ? (fallbackBox.y1 + fallbackBox.y2) / 2
          : null;
        if (mx === null || my === null) return;
        const glint = document.createElement("div");
        glint.className = "office-uncollected-glint";
        glint.style.left = `${mx}%`;
        glint.style.top = `${my}%`;
        glint.setAttribute("aria-hidden", "true");
        officeLayer.appendChild(glint);
      });
    }

    const inspector = document.getElementById("office-inspector");
    if (!inspector) return;

    const active = ui.selectedOfficeItem ? items.find((it) => it.id === ui.selectedOfficeItem) : null;

    if (!active) {
      inspector.innerHTML = `
        <div class="inspector-placeholder">
          <div class="placeholder-icon">🕵️</div>
          <h3>Ваш нічний кабінет</h3>
          <p>Озирніться в офісі й натискайте прямо на предмети в кімнаті, щоб роздивитися їх ближче або продовжити роботу зі справою.</p>
        </div>
      `;
      return;
    }

    inspector.innerHTML = `
      <div class="office-insp-box">
        <div class="office-insp-head">
          <div class="office-insp-ico">${active.icon}</div>
          <div>
            <h3>${escapeHtml(active.title)}</h3>
            <div class="office-insp-sub">${escapeHtml(active.eyebrow)}</div>
          </div>
        </div>
        <p class="office-insp-text">${escapeHtml(active.resolvedText)}</p>
        <div class="office-insp-actions">
          <button id="office-primary-action" class="btn btn-primary" type="button">
            ${escapeHtml(active.primaryLabel)}
          </button>
        </div>
      </div>
    `;

    const primaryBtn = document.getElementById("office-primary-action");
    if (primaryBtn) primaryBtn.addEventListener("click", active.onPrimary);
  }

  SLID.views.apartment = () => renderApartment(false);
  SLID.views.office = renderOffice;

  Object.assign(SLID, {
    getApartmentRooms,
    getCurrentRoom,
    getAllApartmentHotspots,
    findZoneById,
    findZoneByEvidenceId,
    switchRoom,
    stepRoom,
    renderApartment,
    handleSceneClick,
    clearFlashlightEffects,
    triggerFlashlightScan,
    inspectZone,
    getOfficeEvidenceProgress,
    getOfficeItems,
    matchesHitBoxes,
    handleOfficeSceneClick,
    renderOffice
  });
})((window.SLID = window.SLID || {}));
