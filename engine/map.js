// ============================================================================
// ПЛАТФОРМА «СЛІД» v4.0.0 — Інтерактивна карта міста та переміщення детектива
// ============================================================================

(function (SLID) {
  "use strict";

  const { ctx, ui } = SLID;

  let mapResizeBound = false;

  function enhanceCityMapSurface() {
    // Збережено оригінальну темну нео-нуар палітру карти (SVG + CSS).
  }

  function syncCityMapSvgGeometry() {
    const svg = document.getElementById("city-map-svg");
    const nodes = ctx.data && ctx.data.cityMap && ctx.data.cityMap.nodes;
    if (!svg || !nodes) return;

    const pt = (id) => (nodes[id] ? `${nodes[id].x} ${nodes[id].y}` : null);
    const segs = [
      ["12 458", pt("poi_okko"), pt("surveillance"), pt("olena"), pt("hub_khreshchatyk")],
      [pt("poi_okko"), pt("office"), pt("roman")],
      [pt("surveillance"), pt("office"), pt("olena")],
      [pt("apt_404"), pt("surveillance")],
      [pt("apt_404"), pt("hub_lukianivka"), pt("marko")],
      [pt("daryna"), pt("surveillance")],
      [pt("daryna"), pt("hub_lukianivka")],
      [pt("hub_lukianivka"), pt("olena")],
      [pt("marko"), pt("hub_khreshchatyk")],
      [pt("marko"), pt("hub_naberezhna"), pt("hub_bridge_w")],
      [pt("hub_khreshchatyk"), pt("hub_naberezhna")],
      [pt("hub_khreshchatyk"), pt("roman"), pt("hub_naberezhna")],
      [pt("roman"), pt("hub_bridge_w"), pt("hub_bridge_e"), pt("poi_osokorky"), "968 558"]
    ];

    const roadPaths = svg.querySelectorAll(".map-roads path:not([data-lab-road])");
    segs.forEach((points, idx) => {
      const pathEl = roadPaths[idx];
      if (!pathEl || points.some((p) => !p)) return;
      pathEl.setAttribute("d", `M ${points.join(" L ")}`);
    });

    const roadsGroup = svg.querySelector(".map-roads");
    if (roadsGroup) {
      roadsGroup.querySelectorAll("path[data-lab-road]").forEach((el) => el.remove());
      const edges = (ctx.data && ctx.data.cityMap && ctx.data.cityMap.edges) || [];
      const labIds = new Set(
        ((ctx.data && ctx.data.cityMap && ctx.data.cityMap.locations) || [])
          .filter((l) => l && (l.type === "lab" || l.id === "lab"))
          .map((l) => l.id)
      );
      if (nodes.lab) labIds.add("lab");
      edges.forEach((e) => {
        if (!e || (!labIds.has(e.from) && !labIds.has(e.to))) return;
        const p1 = pt(e.from);
        const p2 = pt(e.to);
        if (!p1 || !p2) return;
        const pathEl = document.createElementNS("http://www.w3.org/2000/svg", "path");
        pathEl.setAttribute("data-lab-road", "1");
        pathEl.setAttribute("d", `M ${p1} L ${p2}`);
        roadsGroup.appendChild(pathEl);
      });
    }

    if (nodes.apt_404 && nodes.daryna && nodes.surveillance) {
      const minX = Math.min(nodes.apt_404.x, nodes.daryna.x, nodes.surveillance.x) - 56;
      const maxX = Math.max(nodes.apt_404.x, nodes.daryna.x, nodes.surveillance.x) + 56;
      const minY = Math.min(nodes.apt_404.y, nodes.daryna.y, nodes.surveillance.y) - 54;
      const maxY = Math.max(nodes.apt_404.y, nodes.daryna.y, nodes.surveillance.y) + 42;
      const complexRect = svg.querySelector(".map-complex-zone rect");
      const complexLabel = svg.querySelector(".map-complex-zone .map-complex-label");
      const darynaLink = svg.querySelector(".map-complex-zone .map-daryna-link");
      if (complexRect) {
        complexRect.setAttribute("x", String(minX));
        complexRect.setAttribute("y", String(minY));
        complexRect.setAttribute("width", String(maxX - minX));
        complexRect.setAttribute("height", String(maxY - minY));
      }
      if (complexLabel) {
        complexLabel.setAttribute("x", String(Math.round((minX + maxX) / 2)));
        complexLabel.setAttribute("y", String(minY - 12));
      }
      if (darynaLink) {
        darynaLink.setAttribute("x1", String(nodes.apt_404.x));
        darynaLink.setAttribute("y1", String(nodes.apt_404.y));
        darynaLink.setAttribute("x2", String(nodes.daryna.x));
        darynaLink.setAttribute("y2", String(nodes.daryna.y));
      }
    }

    const m06Tag = Array.from(svg.querySelectorAll(".map-labels .map-road-tag")).find((el) =>
      (el.textContent || "").includes("М06")
    );
    if (m06Tag && nodes.poi_okko) {
      m06Tag.setAttribute("x", String(Math.max(115, nodes.poi_okko.x)));
      m06Tag.setAttribute("y", String(Math.min(595, nodes.poi_okko.y + 68)));
    }
  }

  function clampMapPinElements() {
    const wrap = document.getElementById("city-map-wrap");
    const pinsLayer = document.getElementById("map-pins-layer");
    if (!wrap || !pinsLayer) return;

    const wrapRect = wrap.getBoundingClientRect();
    if (!wrapRect.width || !wrapRect.height) return;

    const pad = wrapRect.width <= 480 ? 6 : 8;
    const minLeft = wrapRect.left + pad;
    const maxRight = wrapRect.right - pad;
    const minTop = wrapRect.top + pad;
    const maxBottom = wrapRect.bottom - pad;

    pinsLayer.querySelectorAll(".map-pin-tag, .map-pin-mini-chip").forEach((el) => {
      el.style.setProperty("--pin-shift-x", "0px");
      el.style.setProperty("--pin-shift-y", "0px");

      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      let dx = 0;
      let dy = 0;
      if (rect.left < minLeft) {
        dx = minLeft - rect.left;
      } else if (rect.right > maxRight) {
        dx = maxRight - rect.right;
      }
      if (rect.top < minTop) {
        dy = minTop - rect.top;
      } else if (rect.bottom > maxBottom) {
        dy = maxBottom - rect.bottom;
      }

      if (dx !== 0) el.style.setProperty("--pin-shift-x", `${dx.toFixed(1)}px`);
      if (dy !== 0) el.style.setProperty("--pin-shift-y", `${dy.toFixed(1)}px`);
    });
  }

  function scheduleClampMapPins() {
    requestAnimationFrame(() => clampMapPinElements());
  }

  function getVisibleMapLocations() {
    const data = ctx.data;
    if (!data || !data.cityMap || !Array.isArray(data.cityMap.locations)) return [];
    return data.cityMap.locations.filter((loc) => {
      if (loc.requiresStateFlag && !(ctx.state && ctx.state[loc.requiresStateFlag])) return false;
      if (loc.requiresEvidence && !SLID.hasEvidence(loc.requiresEvidence)) return false;
      if (loc.type === "suspect" && loc.suspectId && !SLID.isSuspectDiscovered(loc.suspectId)) {
        return false;
      }
      return true;
    });
  }

  function getEffectiveMapAddress(loc) {
    if (!loc) return "";
    const twistOv = SLID.getEffectiveMapOverride(loc.id);
    if (twistOv && twistOv.address) return twistOv.address;
    if (loc.addressAfterEvidence) {
      for (const [evId, altAddr] of Object.entries(loc.addressAfterEvidence)) {
        if (SLID.hasEvidence(evId)) return altAddr;
      }
    }
    if (ctx.rules && typeof ctx.rules.resolveLocationAddress === "function") {
      const customAddr = ctx.rules.resolveLocationAddress(loc, ctx);
      if (customAddr) return customAddr;
    }
    return loc.address;
  }

  function getMapLocationById(locId) {
    const data = ctx.data;
    if (!data || !data.cityMap || !Array.isArray(data.cityMap.locations)) return null;
    return data.cityMap.locations.find((loc) => loc.id === locId) || null;
  }

  function syncDetectiveLocation(locId, persist = true) {
    const state = ctx.state;
    if (!state || !getMapLocationById(locId)) return;
    state.detectiveLocation = locId;
    if (!Array.isArray(state.visitedLocations)) state.visitedLocations = [];
    if (!state.visitedLocations.includes(locId)) {
      state.visitedLocations.push(locId);
    }
    if (persist) SLID.saveState();
  }

  function findMapRoute(fromId, toId) {
    const cfg = ctx.data && ctx.data.cityMap;
    const nodes = (cfg && cfg.nodes) || {};
    const edges = (cfg && cfg.edges) || [];
    if (!nodes[fromId] || !nodes[toId]) {
      return { pathIds: [], points: [], totalKm: 0, totalMin: 0, mode: "" };
    }
    if (fromId === toId) {
      return {
        pathIds: [fromId],
        points: [nodes[fromId]],
        totalKm: 0,
        totalMin: 0,
        mode: "на місці"
      };
    }

    const adj = {};
    Object.keys(nodes).forEach((k) => {
      adj[k] = [];
    });
    edges.forEach((e) => {
      if (!adj[e.from] || !adj[e.to]) return;
      adj[e.from].push({ to: e.to, km: e.km, min: e.min, mode: e.mode || "" });
      adj[e.to].push({ to: e.from, km: e.km, min: e.min, mode: e.mode || "" });
    });

    const dist = {};
    const prev = {};
    const prevEdge = {};
    const unvisited = new Set(Object.keys(nodes));
    Object.keys(nodes).forEach((k) => {
      dist[k] = Infinity;
    });
    dist[fromId] = 0;

    while (unvisited.size) {
      let current = null;
      let best = Infinity;
      unvisited.forEach((k) => {
        if (dist[k] < best) {
          best = dist[k];
          current = k;
        }
      });
      if (!current || current === toId || best === Infinity) break;
      unvisited.delete(current);

      adj[current].forEach((edge) => {
        if (!unvisited.has(edge.to)) return;
        const alt = dist[current] + edge.km;
        if (alt < dist[edge.to]) {
          dist[edge.to] = alt;
          prev[edge.to] = current;
          prevEdge[edge.to] = edge;
        }
      });
    }

    if (dist[toId] === Infinity) {
      return {
        pathIds: [fromId, toId],
        points: [nodes[fromId], nodes[toId]],
        totalKm: 5,
        totalMin: 10,
        mode: "авто"
      };
    }

    const pathIds = [];
    let totalKm = 0;
    let totalMin = 0;
    let customMode = "";
    let step = toId;
    let hops = 0;
    while (step) {
      pathIds.unshift(step);
      if (prevEdge[step]) {
        totalKm += prevEdge[step].km;
        totalMin += prevEdge[step].min;
        if (prevEdge[step].mode) customMode = prevEdge[step].mode;
        hops += 1;
      }
      step = prev[step];
    }

    const points = pathIds.map((id) => nodes[id]);
    const mode = hops === 1 && customMode ? customMode : "нічне авто";
    return { pathIds, points, totalKm, totalMin, mode };
  }

  function buildSmoothSvgPath(points) {
    if (!points || points.length < 2) return "";
    if (points.length === 2) {
      return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;
    }
    let d = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length - 1; i++) {
      const pPrev = points[i - 1];
      const pCur = points[i];
      const pNext = points[i + 1];

      const v1x = pCur.x - pPrev.x;
      const v1y = pCur.y - pPrev.y;
      const v2x = pNext.x - pCur.x;
      const v2y = pNext.y - pCur.y;
      const len1 = Math.hypot(v1x, v1y) || 1;
      const len2 = Math.hypot(v2x, v2y) || 1;
      const pull = Math.min(22, len1 * 0.28, len2 * 0.28);

      const inX = (pCur.x - (v1x / len1) * pull).toFixed(1);
      const inY = (pCur.y - (v1y / len1) * pull).toFixed(1);
      const outX = (pCur.x + (v2x / len2) * pull).toFixed(1);
      const outY = (pCur.y + (v2y / len2) * pull).toFixed(1);

      d += ` L ${inX} ${inY} Q ${pCur.x} ${pCur.y} ${outX} ${outY}`;
    }
    const last = points[points.length - 1];
    d += ` L ${last.x} ${last.y}`;
    return d;
  }

  function getMapLocationDesc(loc) {
    const ov = SLID.getEffectiveMapOverride(loc.id);
    if (ov && ov.desc) return ov.desc;
    if (loc.descAfterEvidence) {
      for (const [evId, altDesc] of Object.entries(loc.descAfterEvidence)) {
        if (SLID.hasEvidence(evId)) return altDesc;
      }
    }
    return loc.desc;
  }

  function positionDetectiveMarker(x, y, headingDeg = null, traveling = false) {
    const marker = document.getElementById("map-detective-marker");
    const cityMap = ctx.data && ctx.data.cityMap;
    if (!marker || !cityMap) return;
    marker.style.left = `${(x / cityMap.width) * 100}%`;
    marker.style.top = `${(y / cityMap.height) * 100}%`;
    marker.classList.toggle("traveling", traveling);
    marker.classList.toggle("resting", !traveling);
    if (headingDeg !== null) {
      marker.style.setProperty("--heading", `${headingDeg.toFixed(1)}deg`);
    }
  }

  function cancelMapTravel(silent = false) {
    if (!ui.mapTravelAnim) return;
    if (ui.mapTravelAnim.rafId) cancelAnimationFrame(ui.mapTravelAnim.rafId);
    if (ui.mapTravelAnim.finishTimeout) clearTimeout(ui.mapTravelAnim.finishTimeout);
    ui.mapTravelAnim = null;
    const hud = document.getElementById("map-travel-hud");
    if (hud) hud.classList.add("hidden");
    const state = ctx.state;
    const cityMap = ctx.data && ctx.data.cityMap;
    if (!silent && state && state.activeTab === "map" && cityMap && cityMap.nodes) {
      const fallbackId = cityMap.startLocation || Object.keys(cityMap.nodes)[0];
      const curNode = cityMap.nodes[state.detectiveLocation] || cityMap.nodes[fallbackId];
      if (curNode) positionDetectiveMarker(curNode.x, curNode.y, null, false);
    }
  }

  function drawMapPreviewRoute(targetId) {
    const state = ctx.state;
    if (!state || ui.mapTravelAnim) return;
    const layer = document.getElementById("map-route-layer");
    if (!layer) return;
    const targetLoc = getMapLocationById(targetId);
    if (!targetId || targetId === state.detectiveLocation || (targetLoc && targetLoc.instantOpen)) {
      layer.innerHTML = "";
      return;
    }
    const route = findMapRoute(state.detectiveLocation, targetId);
    const d = buildSmoothSvgPath(route.points);
    layer.innerHTML = d ? `<path d="${d}" class="map-route-preview"></path>` : "";
  }

  function renderMapClueTracks() {
    const layer = document.getElementById("map-clue-tracks");
    const cityMap = ctx.data && ctx.data.cityMap;
    if (!layer || !cityMap) return;
    const escapeHtml = SLID.escapeHtml;

    let svg = "";
    (cityMap.clueTracks || []).forEach((track) => {
      if (!track.evidenceId || !SLID.hasEvidence(track.evidenceId)) return;
      let pts = [];
      if (track.routeFrom && track.routeTo) {
        pts = findMapRoute(track.routeFrom, track.routeTo).points;
      } else if (Array.isArray(track.nodeIds)) {
        pts = track.nodeIds.map((id) => cityMap.nodes && cityMap.nodes[id]).filter(Boolean);
      }
      const d = buildSmoothSvgPath(pts);
      if (d) {
        svg += `<path d="${d}" class="${escapeHtml(track.cssClass || "map-clue-track-blue")}"></path>`;
        if (track.label) {
          svg += `<text x="${track.label.x}" y="${track.label.y}" text-anchor="middle" class="map-road-tag" style="${escapeHtml(track.label.style || "")}">${escapeHtml(track.label.text)}</text>`;
        }
      }
    });

    layer.innerHTML = svg;
  }

  function isEnterableMapLocation(loc) {
    return Boolean(loc && ["apartment", "office", "phone", "surveillance", "lab", "suspect"].includes(loc.type));
  }

  function enterMapLocation(locId) {
    const state = ctx.state;
    if (!state) return;
    const loc = getMapLocationById(locId);
    if (!loc) return;
    if (loc.instantOpen) {
      if (!Array.isArray(state.visitedLocations)) state.visitedLocations = [];
      if (!state.visitedLocations.includes(locId)) state.visitedLocations.push(locId);
      SLID.saveState();
    } else {
      syncDetectiveLocation(locId, true);
    }

    if (loc.type === "apartment") {
      SLID.switchTab("apartment");
      return;
    }
    if (loc.type === "office") {
      SLID.switchTab("office");
      return;
    }
    if (loc.type === "phone") {
      SLID.switchTab("phone");
      return;
    }
    if (loc.type === "surveillance") {
      SLID.switchTab("surveillance");
      return;
    }
    if (loc.type === "lab") {
      SLID.switchTab("lab");
      return;
    }
    if (loc.type === "suspect" && loc.suspectId) {
      if (!SLID.isSuspectDiscovered(loc.suspectId)) return;
      SLID.markSuspectSeen(loc.suspectId);
      state.activeSuspect = loc.suspectId;
      SLID.saveState();
      SLID.switchTab("interrogations");
      return;
    }
    if (loc.type === "clue_poi") {
      if (loc.poiBehavior === "verdict") {
        SLID.switchTab("notebook");
        SLID.switchSubtab("verdict");
      } else if (loc.evidenceId) {
        SLID.openEvidenceLightbox(loc.evidenceId);
      }
    }
  }

  function travelToMapLocation(targetId, forceEnter = false) {
    const state = ctx.state;
    const data = ctx.data;
    if (!state || !data) return;
    const targetLoc = getMapLocationById(targetId);
    if (!targetLoc) return;

    cancelMapTravel(true);
    ui.selectedMapLocation = targetId;

    if (state.detectiveLocation === targetId) {
      renderCityMap();
      if (forceEnter || isEnterableMapLocation(targetLoc)) {
        enterMapLocation(targetId);
      }
      return;
    }

    const startLoc = (data.cityMap && data.cityMap.startLocation) || "office";
    const fromLoc = getMapLocationById(state.detectiveLocation) || getMapLocationById(startLoc);
    const route = findMapRoute(state.detectiveLocation, targetId);
    const d = buildSmoothSvgPath(route.points);

    renderCityMapInspector(targetId);
    renderCityMapRoster();
    document.querySelectorAll(".map-pin").forEach((el) => {
      el.classList.toggle("selected", el.dataset.loc === targetId);
    });

    const routeLayer = document.getElementById("map-route-layer");
    const hud = document.getElementById("map-travel-hud");
    const hudText = document.getElementById("map-travel-text");
    const hudBar = document.getElementById("map-travel-bar");

    if (!routeLayer || !d) {
      syncDetectiveLocation(targetId, true);
      if (forceEnter || state.mapAutoEnter) enterMapLocation(targetId);
      else renderCityMap();
      return;
    }

    routeLayer.innerHTML = `
      <path d="${d}" class="map-route-active-bg"></path>
      <path id="active-travel-path" d="${d}" class="map-route-active"></path>
    `;

    const pathEl = document.getElementById("active-travel-path");
    const totalLen = pathEl ? pathEl.getTotalLength() : 200;
    if (pathEl) {
      pathEl.style.strokeDasharray = `${totalLen} ${totalLen}`;
      pathEl.style.strokeDashoffset = `${totalLen}`;
    }

    const isWalk = route.mode && route.mode.startsWith("пішки");
    const transportIcon = isWalk ? "🚶" : "🚗";
    const etaStr = isWalk ? "~1 хв пішки" : `${route.totalKm.toFixed(1)} км · ~${route.totalMin} хв`;
    const skipBtn = document.getElementById("map-skip-travel-btn");
    if (skipBtn) skipBtn.classList.remove("hidden");
    if (hud && hudText && hudBar && fromLoc) {
      hudText.textContent = `${transportIcon} ${fromLoc.shortTitle} → ${targetLoc.shortTitle} (${etaStr})`;
      hudBar.style.width = "0%";
      hud.classList.remove("hidden");
    }

    SLID.SFX.mapDepart();

    const duration = Math.max(760, Math.min(1650, totalLen * 2.4));
    const startTime = performance.now();

    const completeArrival = (instant = false) => {
      if (ui.mapTravelAnim && ui.mapTravelAnim.rafId) cancelAnimationFrame(ui.mapTravelAnim.rafId);
      if (ui.mapTravelAnim && ui.mapTravelAnim.finishTimeout) clearTimeout(ui.mapTravelAnim.finishTimeout);
      ui.mapTravelAnim = null;

      syncDetectiveLocation(targetId, true);
      if (targetLoc.type === "suspect" && targetLoc.suspectId) {
        SLID.markSuspectSeen(targetLoc.suspectId);
      }
      positionDetectiveMarker(targetLoc.x, targetLoc.y, null, false);
      if (pathEl) pathEl.style.strokeDashoffset = "0";
      if (hudBar) hudBar.style.width = "100%";
      if (hudText) hudText.textContent = `✓ Прибули: ${targetLoc.title}`;
      if (skipBtn) skipBtn.classList.add("hidden");

      SLID.SFX.mapArrive();

      const shouldAutoEnter = (forceEnter || state.mapAutoEnter) && isEnterableMapLocation(targetLoc);

      if (instant) {
        if (hud) hud.classList.add("hidden");
        if (shouldAutoEnter) {
          enterMapLocation(targetId);
        } else {
          renderCityMap();
        }
        return;
      }

      renderCityMapPins();
      renderCityMapInspector(targetId);
      renderCityMapRoster();
      const currentLabel = document.getElementById("map-current-label");
      if (currentLabel) currentLabel.textContent = `Зараз: ${targetLoc.shortTitle}`;

      const pinEl = document.querySelector(`.map-pin[data-loc="${targetId}"]`);
      if (pinEl) pinEl.classList.add("arriving");

      const delay = shouldAutoEnter ? 420 : 880;
      const finishTimeout = setTimeout(() => {
        if (hud) hud.classList.add("hidden");
        if (routeLayer) routeLayer.innerHTML = "";
        ui.mapTravelAnim = null;
        if (shouldAutoEnter && ctx.state && ctx.state.activeTab === "map") {
          enterMapLocation(targetId);
        } else if (ctx.state && ctx.state.activeTab === "map") {
          renderCityMap();
        }
      }, delay);

      ui.mapTravelAnim = { rafId: null, finishTimeout, completeFn: () => completeArrival(true), targetId };
    };

    const tick = (now) => {
      const raw = Math.min(1, (now - startTime) / duration);
      const eased = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;

      if (pathEl) {
        const curDist = totalLen * eased;
        const pt = pathEl.getPointAtLength(curDist);
        const ptAhead = pathEl.getPointAtLength(Math.min(totalLen, curDist + 6));
        const angle = (Math.atan2(ptAhead.y - pt.y, ptAhead.x - pt.x) * 180) / Math.PI;
        positionDetectiveMarker(pt.x, pt.y, angle, true);
        pathEl.style.strokeDashoffset = `${Math.max(0, totalLen * (1 - eased))}`;
      }
      if (hudBar) hudBar.style.width = `${Math.round(eased * 100)}%`;

      if (raw < 1) {
        if (ui.mapTravelAnim) ui.mapTravelAnim.rafId = requestAnimationFrame(tick);
      } else {
        completeArrival(false);
      }
    };

    ui.mapTravelAnim = {
      rafId: requestAnimationFrame(tick),
      finishTimeout: null,
      completeFn: () => completeArrival(true),
      targetId
    };
  }

  function renderCityMapPins() {
    const pinsLayer = document.getElementById("map-pins-layer");
    const state = ctx.state;
    const data = ctx.data;
    if (!pinsLayer || !state || !data || !data.cityMap) return;
    const escapeHtml = SLID.escapeHtml;
    const uiCfg = data.ui || {};

    const visible = getVisibleMapLocations();
    const activeId = ui.selectedMapLocation || state.detectiveLocation;
    const W = data.cityMap.width;
    const H = data.cityMap.height;

    pinsLayer.innerHTML = visible
      .map((loc) => {
        const isHere = state.detectiveLocation === loc.id;
        const isSelected = activeId === loc.id;
        let extraClass = `type-${loc.type}`;
        let badgesHtml = "";

        if (loc.type === "suspect" && loc.suspectId && data.suspects[loc.suspectId]) {
          const s = data.suspects[loc.suspectId];
          const broken = s.confrontations.filter((c) => state.brokenConfrontations[c.id]).length;
          const pct = Math.round((broken / s.confrontations.length) * 100);
          const newQs = SLID.getNewQuestionCountForSuspect(s);
          const isNewPerson = (state.newlyDiscoveredSuspects || []).includes(loc.suspectId);
          const twistOv = SLID.getEffectiveMapOverride(loc.id);
          if (pct >= 100) {
            extraClass += " pressure-cracked";
            badgesHtml += `<span class="map-pin-badge cracked-badge" title="Усі суперечності викрито">✓</span>`;
          } else if (pct > 0) {
            extraClass += " pressure-tense";
          }
          if (isNewPerson) {
            extraClass += " newly-discovered";
          }
          if (twistOv) {
            extraClass += " has-twist";
            badgesHtml += `<span class="map-pin-badge twist-badge ${twistOv.badgeTone || "amber"}" title="${escapeHtml(twistOv.badge)}">${twistOv.icon || "⚡"}</span>`;
          }
          if (newQs > 0) {
            badgesHtml += `<span class="map-pin-badge">NEW ${newQs}</span>`;
          } else if (isNewPerson) {
            badgesHtml += `<span class="map-pin-badge new-person-badge">НОВИЙ</span>`;
          }
        }

        if (loc.type === "office" || loc.type === "phone") {
          const pProg = SLID.getPhoneCluesProgress();
          const devAlert = uiCfg.mapOfficeDeviceAlert || "В офісі лежить смартфон із нерозкритими зачіпками";
          if (pProg.found < pProg.total) {
            badgesHtml += `<span class="map-pin-badge alert-badge" title="${escapeHtml(devAlert)}">!</span>`;
          } else {
            badgesHtml += `<span class="map-pin-badge cracked-badge" title="Усі докази в телефоні зібрано">✓</span>`;
          }
        }

        if (loc.type === "surveillance") {
          const sProg = SLID.getSurveillanceCluesProgress();
          if (sProg.found >= sProg.total) {
            badgesHtml += `<span class="map-pin-badge cracked-badge" title="Камери й паркінг перевірено">✓</span>`;
          }
        }

        if (loc.type === "lab") {
          const lProg = SLID.getLabProgress ? SLID.getLabProgress() : { found: 0, total: 1 };
          if (lProg.total > 0 && lProg.found >= lProg.total) {
            badgesHtml += `<span class="map-pin-badge cracked-badge" title="Токсикологічний висновок підтверджено">✓</span>`;
          } else {
            badgesHtml += `<span class="map-pin-badge alert-badge" title="Зразки готові до токсикологічного аналізу">🧪</span>`;
          }
        }

        if (loc.pinClass) extraClass += ` ${loc.pinClass}`;
        const xRatio = loc.x / W;
        const yRatio = loc.y / H;
        if (loc.tagPos === "top" || (loc.tagPos !== "bottom" && yRatio > 0.82)) extraClass += " tag-top";
        if (loc.tagAlign === "left" || (!loc.tagAlign && xRatio < 0.22)) extraClass += " tag-align-left";
        else if (loc.tagAlign === "right" || (!loc.tagAlign && xRatio > 0.78)) extraClass += " tag-align-right";
        if (isHere) {
          extraClass += " is-here";
          badgesHtml += `<span class="map-pin-badge here-badge">ТУТ</span>`;
        }
        if (isSelected) extraClass += " selected";

        if (loc.compactPin) {
          const cProg =
            loc.type === "lab"
              ? (SLID.getLabProgress ? SLID.getLabProgress() : { found: 0, total: 1 })
              : SLID.getSurveillanceCluesProgress();
          const done = cProg.total > 0 && cProg.found >= cProg.total;
          const statusChip = isHere
            ? `<span class="map-pin-mini-status here">ТУТ</span>`
            : done
              ? `<span class="map-pin-mini-status done">✓</span>`
              : `<span class="map-pin-mini-status">${cProg.found}/${cProg.total}</span>`;
          return `
            <button
              class="map-pin is-compact-chip ${extraClass}"
              data-loc="${loc.id}"
              type="button"
              style="left:${(loc.x / W) * 100}%; top:${(loc.y / H) * 100}%;"
              aria-label="${escapeHtml(loc.title)} — ${escapeHtml(loc.district)}"
            >
              <span class="map-pin-mini-chip">
                <span class="map-pin-mini-ico">${loc.icon}</span>
                <span class="pin-tag-full">${escapeHtml(loc.shortTitle)}</span>
                <span class="pin-tag-compact">${escapeHtml(loc.mobileTitle || loc.shortTitle)}</span>
                ${statusChip}
              </span>
            </button>
          `;
        }

        let orbInner = loc.image
          ? `<img loading="lazy" decoding="async" src="${loc.image}" alt="${escapeHtml(loc.title)}" />`
          : `<span>${loc.icon || "🧪"}</span>`;
        if (loc.type === "clue_poi") {
          orbInner = `<span>${loc.icon}</span>`;
        } else if (loc.type === "phone") {
          orbInner = `<span class="map-pin-icon-inner">📱</span>`;
        }

        return `
          <button
            class="map-pin ${extraClass}"
            data-loc="${loc.id}"
            type="button"
            style="left:${(loc.x / W) * 100}%; top:${(loc.y / H) * 100}%;"
            aria-label="${escapeHtml(loc.title)} — ${escapeHtml(loc.district)}"
          >
            <span class="map-pin-orb">
              ${orbInner}
              ${badgesHtml}
            </span>
            <span class="map-pin-tag">
              <span class="pin-tag-full">${escapeHtml(loc.shortTitle)}</span>
              <span class="pin-tag-compact">${escapeHtml(loc.mobileTitle || loc.shortTitle)}</span>
            </span>
          </button>
        `;
      })
      .join("");

    pinsLayer.querySelectorAll(".map-pin").forEach((btn) => {
      const locId = btn.dataset.loc;
      btn.addEventListener("mouseenter", () => {
        if (!ui.mapTravelAnim) drawMapPreviewRoute(locId);
      });
      btn.addEventListener("mouseleave", () => {
        if (!ui.mapTravelAnim) drawMapPreviewRoute(ui.selectedMapLocation);
      });
      btn.addEventListener("click", () => {
        const loc = getMapLocationById(locId);
        if (!loc) return;
        if (loc.instantOpen) {
          SLID.SFX.pinKey();
          enterMapLocation(locId);
          return;
        }
        if (state.detectiveLocation === locId) {
          ui.selectedMapLocation = locId;
          if (isEnterableMapLocation(loc)) {
            SLID.SFX.pinKey();
            enterMapLocation(locId);
          } else {
            SLID.SFX.pinKey();
            renderCityMap();
          }
        } else {
          travelToMapLocation(locId, false);
        }
      });
    });

    scheduleClampMapPins();
  }

  function renderCityMapInspector(locId) {
    const box = document.getElementById("map-inspector");
    const state = ctx.state;
    const data = ctx.data;
    if (!box || !state || !data) return;
    const escapeHtml = SLID.escapeHtml;
    const uiCfg = data.ui || {};

    const loc = getMapLocationById(locId) || getMapLocationById(state.detectiveLocation) || getVisibleMapLocations()[0];
    if (!loc) return;

    const isHere = state.detectiveLocation === loc.id;
    const route = findMapRoute(state.detectiveLocation, loc.id);
    const desc = getMapLocationDesc(loc);
    const twistOv = SLID.getEffectiveMapOverride(loc.id);
    const effectiveAddress = getEffectiveMapAddress(loc);

    const isWalk = route.mode && route.mode.startsWith("пішки");
    let rightChip = isHere
      ? `<span class="map-chip amber">📍 ВИ ЗАРАЗ ТУТ</span>`
      : `<span class="map-chip">${isWalk ? "🚶 1 хв" : `🚗 ~${route.totalMin} хв`}</span>`;
    if (twistOv && twistOv.badge) {
      rightChip = `<span class="map-chip ${twistOv.badgeTone === "danger" ? "crimson" : "amber"}">${escapeHtml(twistOv.badge)}</span>`;
    }

    let statsHtml = "";
    let actionsHtml = "";

    if (loc.type === "apartment") {
      const totalZones = SLID.getAllApartmentHotspots().length;
      const roomsCount = SLID.getApartmentRooms().length;
      statsHtml = `
        <div class="map-insp-stats">
          <span class="stat-chip">Оглянуто: ${state.inspectedZones.length} / ${totalZones}</span>
          <span class="stat-chip">${roomsCount} кімнат</span>
        </div>
      `;
      const enterLbl = loc.enterLabel || "🔑 Оглянути місце події";
      const walkLbl = loc.walkEnterLabel || "🚶 Перейти на місце події →";
      const driveLbl = loc.driveEnterLabel || "🚗 Поїхати на місце події →";
      actionsHtml = isHere
        ? `<button class="btn btn-primary" data-map-action="enter" data-loc="${loc.id}" type="button">${escapeHtml(enterLbl)}</button>`
        : `<button class="btn btn-primary" data-map-action="travel-enter" data-loc="${loc.id}" type="button">${escapeHtml(isWalk ? walkLbl : driveLbl)}</button>`;
    } else if (loc.type === "office" || loc.type === "phone") {
      const pProg = SLID.getPhoneCluesProgress();
      const lockStatus = state.phonePasscodeUnlocked
        ? uiCfg.mapPhoneUnlockedLabel || "🔓 Смартфон розблоковано"
        : uiCfg.mapPhoneLockedLabel || "🔒 Смартфон на PIN-коді";
      const chipPrefix = uiCfg.mapPhoneChipPrefix || "✓ Смартфон";
      const openPhoneLbl = uiCfg.mapOpenPhoneBtnLabel || "📱 Одразу відкрити смартфон";

      if (pProg.found >= pProg.total) {
        rightChip = `<span class="map-chip green">${escapeHtml(chipPrefix)} ${pProg.found}/${pProg.total}</span>`;
      } else if (!isHere) {
        rightChip = `<span class="map-chip crimson">📱 ${pProg.found}/${pProg.total}</span>`;
      }

      statsHtml = `
        <div class="map-insp-stats">
          <span class="stat-chip">${escapeHtml(lockStatus)}</span>
          <span class="stat-chip">У телефоні: ${pProg.found} / ${pProg.total}</span>
        </div>
      `;
      actionsHtml = isHere
        ? `
          <button class="btn btn-primary" data-map-action="enter" data-loc="${loc.id}" type="button">🚪 Увійти в офіс детектива</button>
          <button class="btn btn-secondary btn-sm" data-map-action="open-phone-direct" type="button">${escapeHtml(openPhoneLbl)}</button>
        `
        : `<button class="btn btn-primary" data-map-action="travel-enter" data-loc="${loc.id}" type="button">🚗 Поїхати в офіс детектива →</button>`;
    } else if (loc.type === "surveillance") {
      const sProg = SLID.getSurveillanceCluesProgress();
      const framesCount = ((data.surveillance && data.surveillance.cctvFrames) || []).length;
      rightChip = sProg.found >= sProg.total
        ? `<span class="map-chip green">✓ ПЕРЕВІРЕНО</span>`
        : `<span class="map-chip amber">⚡ ШВИДКИЙ ДОСТУП</span>`;
      statsHtml = `
        <div class="map-insp-stats">
          <span class="stat-chip">${framesCount} кадри CCTV</span>
          <span class="stat-chip">Доказів: ${sProg.found} / ${sProg.total}</span>
        </div>
      `;
      actionsHtml = `<button class="btn btn-primary" data-map-action="enter" data-loc="${loc.id}" type="button">📹 Відкрити камери й паркінг</button>`;
    } else if (loc.type === "lab") {
      const lProg = SLID.getLabProgress ? SLID.getLabProgress() : { found: 0, total: 1 };
      const labDone = lProg.total > 0 && lProg.found >= lProg.total;
      if (labDone) {
        rightChip = `<span class="map-chip green">✓ ЕКСПЕРТИЗА ГОТОВА</span>`;
      } else if (loc.instantOpen) {
        rightChip = `<span class="map-chip amber">⚡ ШВИДКИЙ ДОСТУП</span>`;
      }
      statsHtml = `
        <div class="map-insp-stats">
          ${lProg.totalTests ? `<span class="stat-chip">Тестів: ${lProg.testedCount || 0} / ${lProg.totalTests}</span>` : ""}
          <span class="stat-chip">Висновок: ${lProg.found} / ${lProg.total}</span>
        </div>
      `;
      const enterLbl = loc.enterLabel || "🧪 Увійти в лабораторію";
      const walkLbl = loc.walkEnterLabel || "🚶 Перейти в лабораторію →";
      const driveLbl = loc.driveEnterLabel || "🚗 Поїхати в лабораторію →";
      actionsHtml =
        isHere || loc.instantOpen
          ? `<button class="btn btn-primary" data-map-action="enter" data-loc="${loc.id}" type="button">${escapeHtml(enterLbl)}</button>`
          : `<button class="btn btn-primary" data-map-action="travel-enter" data-loc="${loc.id}" type="button">${escapeHtml(isWalk ? walkLbl : driveLbl)}</button>`;
    } else if (loc.type === "suspect" && loc.suspectId && data.suspects[loc.suspectId]) {
      const s = data.suspects[loc.suspectId];
      const broken = s.confrontations.filter((c) => state.brokenConfrontations[c.id]).length;
      const pct = Math.round((broken / s.confrontations.length) * 100);
      const newQs = SLID.getNewQuestionCountForSuspect(s);
      const pClass = pct === 0 ? "calm" : pct < 100 ? "tense" : "cracked";
      if (pct >= 100) rightChip = `<span class="map-chip green">✓ ВИКРИТО ${broken}/${s.confrontations.length}</span>`;
      else if (newQs > 0) rightChip = `<span class="map-chip amber">NEW ${newQs} ПИТАНЬ</span>`;

      statsHtml = `
        <div class="map-insp-stats">
          <span class="stat-chip">Викрито: ${broken} / ${s.confrontations.length}</span>
          ${s.height ? `<span class="stat-chip">Зріст: ${escapeHtml(s.height)}</span>` : ""}
          ${newQs > 0 ? `<span class="stat-chip" style="color:#f8d48b;">✨ Нові питання: ${newQs}</span>` : ""}
        </div>
        <div class="pressure-box" style="margin-bottom:12px;">
          <div class="pressure-head">
            <span>ТИСК НА ДОПИТІ</span>
            <strong>${pct}%</strong>
          </div>
          <div class="pressure-track">
            <div class="pressure-fill ${pClass}" style="width:${Math.max(10, pct)}%;"></div>
          </div>
        </div>
      `;
      const travelSuspectLbl =
        loc.walkModeMatch && route.mode === loc.walkModeMatch && loc.walkEnterLabel
          ? loc.walkEnterLabel
          : "🚗 Виїхати на допит →";
      actionsHtml = isHere
        ? `<button class="btn btn-primary" data-map-action="enter" data-loc="${loc.id}" type="button">🗣️ Почати / продовжити допит</button>`
        : `<button class="btn btn-primary" data-map-action="travel-enter" data-loc="${loc.id}" type="button">${escapeHtml(travelSuspectLbl)}</button>`;
    } else if (loc.type === "clue_poi") {
      rightChip = `<span class="map-chip ${escapeHtml(loc.poiChipClass || "green")}">${escapeHtml(loc.poiChipText || "✓ ПЕРЕВІРЕНИЙ СЛІД")}</span>`;

      if (loc.poiBehavior === "verdict") {
        actionsHtml = `
          <button class="btn btn-crimson" data-map-action="enter" data-loc="${loc.id}" type="button">${escapeHtml(loc.poiPrimaryLabel || "⚖️ Перейти до фінального вердикту")}</button>
          <button class="btn btn-secondary btn-sm" data-map-action="inspect-ev" data-ev="${loc.evidenceId}" type="button">${escapeHtml(loc.poiSecondaryLightboxLabel || "📄 Відкрити документ")}</button>
        `;
      } else {
        actionsHtml = `
          <button class="btn btn-primary" data-map-action="inspect-ev" data-ev="${loc.evidenceId}" type="button">${escapeHtml(loc.poiPrimaryLabel || "🧾 Відкрити документ")}</button>
          ${!isHere ? `<button class="btn btn-secondary btn-sm" data-map-action="travel-only" data-loc="${loc.id}" type="button">${escapeHtml(loc.poiTravelOnlyLabel || "🚗 Прокласти маршрут")}</button>` : ""}
        `;
      }
    }

    const routeLine = loc.instantOpen
      ? `<span>Доступ до архіву</span><strong>⚡ Миттєво по кліку</strong>`
      : isHere
        ? `<span>Позиція детектива</span><strong>На місці</strong>`
        : `<span>Маршрут (${route.mode})</span><strong>${route.totalKm.toFixed(1)} км · ~${route.totalMin} хв</strong>`;

    box.innerHTML = `
      <div class="map-insp-hero">
        <img loading="lazy" decoding="async" src="${loc.image}" alt="${escapeHtml(loc.title)}" />
        <div class="map-insp-hero-badges">
          <span class="map-chip">${escapeHtml(loc.district)}</span>
          ${rightChip}
        </div>
      </div>
      <div class="map-insp-body">
        <h3>${escapeHtml(loc.title)}</h3>
        <div class="map-insp-address">📍 ${escapeHtml(effectiveAddress)}</div>
        <p class="map-insp-desc">${escapeHtml(desc)}</p>
        <div class="map-insp-route-box">${routeLine}</div>
        ${statsHtml}
        <div class="map-insp-actions">${actionsHtml}</div>
      </div>
    `;

    box.querySelectorAll("[data-map-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const act = btn.dataset.mapAction;
        if (act === "enter") {
          SLID.SFX.pinKey();
          enterMapLocation(btn.dataset.loc);
        } else if (act === "travel-enter") {
          travelToMapLocation(btn.dataset.loc, true);
        } else if (act === "travel-only") {
          travelToMapLocation(btn.dataset.loc, false);
        } else if (act === "inspect-ev") {
          SLID.SFX.pinKey();
          SLID.openEvidenceLightbox(btn.dataset.ev);
        } else if (act === "open-phone-direct") {
          SLID.SFX.pinKey();
          SLID.switchTab("phone");
        }
      });
    });
  }

  function renderCityMapRoster() {
    const listEl = document.getElementById("map-roster-list");
    const countEl = document.getElementById("map-visited-count");
    const state = ctx.state;
    const data = ctx.data;
    if (!listEl || !state || !data) return;
    const escapeHtml = SLID.escapeHtml;
    const uiCfg = data.ui || {};

    const visible = getVisibleMapLocations();
    const hiddenSuspects = SLID.getUndiscoveredSuspects();
    const activeId = ui.selectedMapLocation || state.detectiveLocation;
    const visitedVisible = visible.filter((loc) => (state.visitedLocations || []).includes(loc.id)).length;
    if (countEl) {
      countEl.textContent = hiddenSuspects.length > 0
        ? `Відвідано: ${visitedVisible}/${visible.length} · +${hiddenSuspects.length} ?`
        : `Відвідано: ${visitedVisible} / ${visible.length}`;
    }

    const visibleHtml = visible
      .map((loc) => {
        const isHere = state.detectiveLocation === loc.id;
        const isSelected = activeId === loc.id;
        const route = findMapRoute(state.detectiveLocation, loc.id);
        let newTag = "";
        let sub = loc.district;

        if (loc.type === "suspect" && loc.suspectId && data.suspects[loc.suspectId]) {
          const s = data.suspects[loc.suspectId];
          const newQs = SLID.getNewQuestionCountForSuspect(s);
          const isNewPerson = (state.newlyDiscoveredSuspects || []).includes(loc.suspectId);
          const broken = s.confrontations.filter((c) => state.brokenConfrontations[c.id]).length;
          const twistOv = SLID.getEffectiveMapOverride(loc.id);
          if (twistOv && twistOv.badge) {
            newTag += `<span class="twist-mini-pill ${twistOv.badgeTone || "amber"}">${escapeHtml(twistOv.badge)}</span>`;
          }
          if (newQs > 0) newTag += `<span class="new-tag" style="margin-left:4px;">NEW ${newQs}</span>`;
          else if (isNewPerson) newTag += `<span class="new-tag" style="margin-left:4px;">НОВИЙ</span>`;
          sub = `${loc.district} · викрито ${broken}/${s.confrontations.length}`;
        } else if (loc.type === "office" || loc.type === "phone") {
          const pProg = SLID.getPhoneCluesProgress();
          if (pProg.found < pProg.total) {
            newTag = `<span class="new-tag" style="margin-left:4px;background:var(--crimson);color:#fff;">📱 !</span>`;
          }
          const prefix = uiCfg.mapOfficeRosterPrefix || "Робочий стіл";
          sub = `${prefix} · ${pProg.found}/${pProg.total} зачіпок`;
        } else if (loc.type === "surveillance") {
          const sProg = SLID.getSurveillanceCluesProgress();
          sub = `Камери та паркінг · ${sProg.found}/${sProg.total}`;
        } else if (loc.type === "lab") {
          const lProg = SLID.getLabProgress ? SLID.getLabProgress() : { found: 0, total: 1 };
          sub = lProg.total > 0
            ? `Токсикологічний скринінг · ${lProg.found}/${lProg.total}`
            : "Токсикологічний скринінг";
        }

        let thumb = `<img loading="lazy" decoding="async" src="${loc.image}" alt="" class="map-roster-thumb" />`;
        if (loc.type === "clue_poi") {
          thumb = `<span class="map-roster-ico">${loc.icon}</span>`;
        } else if (loc.type === "phone") {
          thumb = `<span class="map-roster-ico ico-phone">📱</span>`;
        }

        const isWalk = route.mode && route.mode.startsWith("пішки");
        const etaHtml = loc.instantOpen
          ? `<span class="map-eta-tag here">⚡ Відкрити</span>`
          : isHere
            ? `<span class="map-eta-tag here">📍 ТУТ</span>`
            : `<span class="map-eta-tag">${isWalk ? "🚶 1 хв" : `🚗 ${route.totalMin} хв`}</span>`;

        return `
          <button
            class="map-roster-item ${isSelected ? "selected" : ""} ${isHere ? "is-here" : ""}"
            data-roster-loc="${loc.id}"
            type="button"
          >
            ${thumb}
            <div class="map-roster-info">
              <div class="map-roster-name">${escapeHtml(loc.title)}${newTag}</div>
              <div class="map-roster-sub">${escapeHtml(sub)}</div>
            </div>
            <div class="map-roster-meta">${etaHtml}</div>
          </button>
        `;
      })
      .join("");

    const hiddenSub =
      uiCfg.mapHiddenSuspectsSub ||
      "Оглядайте місце події, смартфон і камери — нові люди з’являться на карті автоматично.";
    const hiddenHtml =
      hiddenSuspects.length > 0
        ? `
          <div class="map-roster-locked" aria-label="Ще не виявлені фігуранти справи">
            <span class="map-roster-ico ico-locked">?</span>
            <div class="map-roster-info">
              <div class="map-roster-name">Невідомі фігуранти · ще ${hiddenSuspects.length}</div>
              <div class="map-roster-sub">${escapeHtml(hiddenSub)}</div>
            </div>
          </div>
        `
        : "";

    listEl.innerHTML = visibleHtml + hiddenHtml;

    listEl.querySelectorAll("[data-roster-loc]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const locId = btn.dataset.rosterLoc;
        const loc = getMapLocationById(locId);
        if (loc && loc.instantOpen) {
          SLID.SFX.pinKey();
          enterMapLocation(locId);
          return;
        }
        if (ui.selectedMapLocation === locId) {
          if (state.detectiveLocation === locId) {
            SLID.SFX.pinKey();
            enterMapLocation(locId);
          } else {
            travelToMapLocation(locId, true);
          }
          return;
        }
        SLID.SFX.pinKey();
        ui.selectedMapLocation = locId;
        renderCityMapInspector(locId);
        renderCityMapRoster();
        document.querySelectorAll(".map-pin").forEach((el) => {
          el.classList.toggle("selected", el.dataset.loc === locId);
        });
        drawMapPreviewRoute(locId);
      });
    });
  }

  function renderCityMap() {
    const state = ctx.state;
    const data = ctx.data;
    if (!state || !data || !data.cityMap) return;
    enhanceCityMapSurface();
    syncCityMapSvgGeometry();

    if (!mapResizeBound) {
      mapResizeBound = true;
      window.addEventListener("resize", () => {
        if (ctx.state && ctx.state.activeTab === "map") {
          scheduleClampMapPins();
        }
      });
    }

    const visible = getVisibleMapLocations();
    const fallbackLoc = getMapLocationById(data.cityMap.startLocation) || visible[0] || null;
    const curLoc = getMapLocationById(state.detectiveLocation) || fallbackLoc;

    if (!ui.selectedMapLocation || !visible.some((l) => l.id === ui.selectedMapLocation)) {
      ui.selectedMapLocation = curLoc ? curLoc.id : "";
    }

    const currentLabel = document.getElementById("map-current-label");
    if (currentLabel && curLoc) {
      currentLabel.textContent = `Зараз: ${curLoc.shortTitle}`;
    }

    const autoToggle = document.getElementById("map-auto-enter-toggle");
    if (autoToggle) {
      autoToggle.checked = state.mapAutoEnter !== false;
    }

    (data.cityMap.svgSuspectLinks || []).forEach((lnk) => {
      document.querySelectorAll(lnk.selector).forEach((el) => {
        el.classList.toggle("hidden", !SLID.isSuspectDiscovered(lnk.suspectId));
      });
    });

    renderMapClueTracks();
    renderCityMapPins();
    renderCityMapInspector(ui.selectedMapLocation);
    renderCityMapRoster();

    if (!ui.mapTravelAnim && curLoc) {
      positionDetectiveMarker(curLoc.x, curLoc.y, null, false);
      drawMapPreviewRoute(ui.selectedMapLocation);
    }
  }

  function selectMapLocation(locId) {
    if (!locId || !getMapLocationById(locId)) return;
    ui.selectedMapLocation = locId;
    if (ctx.state && ctx.state.activeTab === "map") {
      renderCityMapInspector(locId);
      renderCityMapRoster();
      document.querySelectorAll(".map-pin").forEach((el) => {
        el.classList.toggle("selected", el.dataset.loc === locId);
      });
      drawMapPreviewRoute(locId);
    }
  }

  SLID.views.map = renderCityMap;

  Object.assign(SLID, {
    getVisibleMapLocations,
    getEffectiveMapAddress,
    getMapLocationById,
    syncDetectiveLocation,
    selectMapLocation,
    findMapRoute,
    buildSmoothSvgPath,
    getMapLocationDesc,
    positionDetectiveMarker,
    cancelMapTravel,
    drawMapPreviewRoute,
    renderMapClueTracks,
    isEnterableMapLocation,
    enterMapLocation,
    travelToMapLocation,
    renderCityMapPins,
    renderCityMapInspector,
    renderCityMapRoster,
    renderCityMap
  });
})((window.SLID = window.SLID || {}));
