// ============================================================================
// ПЛАТФОРМА «СЛІД» v4.0.0 — Огляд місця події (кімнати + ліхтарик) та Офіс детектива
// ============================================================================

(function (SLID) {
  "use strict";

  const { ctx, ui } = SLID;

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
        introTitle: "Оглянь кімнату",
        introText: "Досліджуй місце події очима детектива: натискай прямо на предмети інтер’єру на фото.",
        missPhrases: ["Слідів тут немає. Перевір інші частини кімнати."],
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
        const kindCls = isPasscodeHint ? " passcode-hint" : isAmbient ? " ambient" : "";
        pin.className = `hotspot-pin found${kindCls}${selected ? " selected" : ""}`;
        pin.style.left = `${zone.x}%`;
        pin.style.top = `${zone.y}%`;
        pin.title = zone.label;
        pin.textContent = isPasscodeHint ? "🔑" : isAmbient ? "👁" : "✓";
        pin.addEventListener("click", (e) => {
          e.stopPropagation();
          inspectZone(zone.id);
        });
        layer.appendChild(pin);

        const chip = document.createElement("button");
        chip.type = "button";
        const chipKind = isPasscodeHint ? " hint-found" : isAmbient ? " ambient-found" : "";
        const statusMark = isPasscodeHint ? "🔑" : isAmbient ? "👁️" : "✓";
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
          <h3>${escapeHtml(room.introTitle || `Оглянь: ${room.fullName}`)}</h3>
          <p>${escapeHtml(room.introText || "Натискай прямо на предмети інтер’єру на фото, щоб знайти зачіпки та деталі.")}</p>
          <div class="mini-tip">У цій кімнаті знайдено <strong>${roomFoundCount} із ${room.hotspots.length}</strong> точок. Переходь між кімнатами стрілочками на фото (або клавішами ← / →), а якщо застрягнеш — скористайся «🔦 Ліхтариком».</div>
        </div>
      `;
      return;
    }

    const isAmbient = Boolean(zone.ambient && !zone.evidenceId);
    const isPasscodeHint = Boolean(zone.passcodeHint);
    const badgeHtml = zone.evidenceId
      ? `<span class="badge-found">✓ Доказ № ${SLID.getEvidenceNumber(zone.evidenceId)}</span>`
      : isPasscodeHint
      ? `<span class="badge-found badge-passcode">🔑 Підказка до коду</span>`
      : `<span class="badge-found badge-ambient">👁️ Деталь огляду</span>`;

    const nextBannerHtml =
      roomAllFound && nextUnfinishedRoom
        ? `
          <div class="room-complete-banner">
            <span>✓ У кімнаті «${escapeHtml(room.name)}» усе оглянуто — переходь стрілочками на фото до інших кімнат</span>
          </div>
        `
        : "";

    inspector.innerHTML = `
      <div class="inspector-head">
        <h3>${escapeHtml(zone.label)}</h3>
        ${badgeHtml}
      </div>
      <p class="inspector-desc">${zone.description}</p>
      <div class="zoomable-doc" id="zone-artifact-zoom" title="Натисни, щоб збільшити документ">
        ${zone.artifactHtml}
        <span class="zoom-hint-tag">🔍 Натисни, щоб роздивитися ближче</span>
      </div>
      ${nextBannerHtml}
    `;

    inspector.querySelector("#zone-artifact-zoom").addEventListener("click", () => {
      SLID.openLightboxHtml(zone.artifactHtml, zone.label);
    });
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
      setTimeout(() => ripple.remove(), 750);
      if (fb) {
        const phrases = room.missPhrases || [
          "Порожньо — спробуй оглянути інші предмети в цій кімнаті.",
          "Слідів тут немає. Перевір інші частини кімнати."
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
    const remaining = room.hotspots.filter((z) => !state.inspectedZones.includes(z.id));
    if (!remaining.length) return;
    SLID.SFX.pinKey();
    remaining.forEach((z) => {
      const glint = document.createElement("div");
      glint.className = "flashlight-glint";
      glint.style.left = `${z.x}%`;
      glint.style.top = `${z.y}%`;
      layer.appendChild(glint);
      setTimeout(() => glint.remove(), 2250);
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

    if (zone.evidenceId) {
      const isNew = SLID.collectEvidence(zone.evidenceId);
      if (!isNew) SLID.SFX.pinKey();
    } else if (isFirstInspect) {
      if (zone.passcodeHint) {
        SLID.SFX.evidenceFound();
        const hintTitle =
          zone.toastTitle ||
          (data.phone && data.phone.passcodeHintToastTitle) ||
          "🔑 ПІДКАЗКА ДО КОДУ ПРИСТРОЮ";
        SLID.showToast(hintTitle, zone.toastText || zone.label, "apartment");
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
    setTimeout(() => ripple.remove(), 750);

    if (fb) {
      const ambientList = (ctx.data && ctx.data.office && ctx.data.office.ambientHints) || [];
      const ambient = ambientList.find(
        (z) => xPct >= z.hitBox.x1 && xPct <= z.hitBox.x2 && yPct >= z.hitBox.y1 && yPct <= z.hitBox.y2
      );
      if (ambient) {
        fb.textContent = ambient.text;
      } else {
        const phrases = [
          "Тут нічого особливого. Придивись уважніше до кабінету.",
          "Порожньо — спробуй оглянути інші предмети в кімнаті."
        ];
        fb.textContent = phrases[Math.floor(Math.random() * phrases.length)];
      }
    }
  }

  function renderOffice() {
    const inspector = document.getElementById("office-inspector");
    if (!inspector) return;
    const escapeHtml = SLID.escapeHtml;

    const items = getOfficeItems();
    const active = ui.selectedOfficeItem ? items.find((it) => it.id === ui.selectedOfficeItem) : null;

    if (!active) {
      inspector.innerHTML = `
        <div class="inspector-placeholder">
          <div class="placeholder-icon">🕵️</div>
          <h3>Твій нічний кабінет</h3>
          <p>Озирнися в офісі й натискай прямо на предмети в кімнаті, щоб роздивитися їх ближче або продовжити роботу зі справою.</p>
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
    triggerFlashlightScan,
    inspectZone,
    getOfficeItems,
    matchesHitBoxes,
    handleOfficeSceneClick,
    renderOffice
  });
})((window.SLID = window.SLID || {}));
