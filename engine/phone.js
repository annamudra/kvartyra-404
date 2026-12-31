// ============================================================================
// ПЛАТФОРМА «СЛІД» v4.0.0 — Віртуальний смартфон (iOS Dark Mode + Dynamic Island)
// ============================================================================

(function (SLID) {
  "use strict";

  const { ctx, ui } = SLID;

  const IOS_ICONS = {
    messages: `<svg viewBox="0 0 32 32" width="32" height="32" fill="#fff"><path d="M16 5.5C9.9 5.5 5 9.6 5 14.7c0 2.8 1.5 5.4 3.9 7.1-.2 1.7-1.1 3.3-2 4.3-.2.2 0 .5.3.5 2-.1 4.2-.8 5.7-1.8 1 .2 2 .4 3.1.4 6.1 0 11-4.1 11-9.2S22.1 5.5 16 5.5Z"/></svg>`,
    photos: `<svg viewBox="0 0 36 36" width="36" height="36"><rect x="15.5" y="4" width="5" height="12" rx="2.5" fill="#ff9f0a"/><rect x="15.5" y="20" width="5" height="12" rx="2.5" fill="#5e5ce6"/><rect x="4" y="15.5" width="12" height="5" rx="2.5" fill="#30d158"/><rect x="20" y="15.5" width="12" height="5" rx="2.5" fill="#ff375f"/><rect x="15.5" y="4" width="5" height="12" rx="2.5" fill="#ff453a" transform="rotate(45 18 18)" opacity="0.88"/><rect x="15.5" y="4" width="5" height="12" rx="2.5" fill="#ffd60a" transform="rotate(-45 18 18)" opacity="0.88"/><rect x="15.5" y="4" width="5" height="12" rx="2.5" fill="#32ade6" transform="rotate(135 18 18)" opacity="0.88"/><rect x="15.5" y="4" width="5" height="12" rx="2.5" fill="#bf5af2" transform="rotate(-135 18 18)" opacity="0.88"/></svg>`,
    notes: `<div class="ios-notes-top"></div><div class="ios-notes-lines"><span></span><span></span><span></span></div>`,
    home: `<svg viewBox="0 0 32 32" width="30" height="30" fill="#fff"><path d="M16 5.5 5.5 14.2a1 1 0 0 0 .6 1.8H8v9a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 24 25v-9h1.9a1 1 0 0 0 .6-1.8L16 5.5Zm0 6.7 4.5 3.8V23h-9v-7l4.5-3.8Z"/></svg>`,
    phone: `<svg viewBox="0 0 32 32" width="28" height="28" fill="#fff"><path d="M10.7 6.8c.5-.4 1.3-.3 1.7.2l2.3 3c.4.5.3 1.2-.1 1.7l-1.5 1.3c-.3.3-.4.8-.2 1.2 1 2 2.9 3.9 4.9 4.9.4.2.9.1 1.2-.2l1.3-1.5c.5-.4 1.2-.5 1.7-.1l3 2.3c.5.4.6 1.2.2 1.7l-1.2 1.6c-.9 1.2-2.4 1.7-3.9 1.3-5.2-1.4-10.7-6.9-12.1-12.1-.4-1.5.1-3 1.3-3.9l1.4-1.4Z"/></svg>`
  };

  function getCalendarIconHtml() {
    const meta = (ctx.data && ctx.data.phone && ctx.data.phone.deviceMeta) || {};
    const day = SLID.escapeHtml(meta.calendarIconDay || "ЧТ");
    const num = SLID.escapeHtml(meta.calendarIconNum || "14");
    return `<div class="ios-cal-icon"><span class="ios-cal-icon-day">${day}</span><span class="ios-cal-icon-num">${num}</span></div>`;
  }

  function renderPhone() {
    const state = ctx.state;
    const data = ctx.data;
    if (!state || !data || !data.phone) return;
    const phone = data.phone;
    const escapeHtml = SLID.escapeHtml;

    const screen = document.getElementById("phone-screen");
    if (!screen) return;
    if (state.phoneView === "smarthome" && !phone.smartHome) {
      state.phoneView = "home";
    }
    const device = document.querySelector(".phone-device");
    const showWallpaper = !state.phonePasscodeUnlocked || state.phoneView === "home";
    if (device) device.classList.toggle("is-home", showWallpaper);

    if (!state.phonePasscodeUnlocked) {
      SLID.stopVoicePlayback();
      if (ui.lockStep === "passcode") {
        renderPhonePasscodeScreen(screen);
      } else {
        renderPhoneLockScreen(screen);
      }
      renderPhoneGuideProgress();
      return;
    }

    if (state.phoneView === "home") {
      SLID.stopVoicePlayback();
      const chatEvIds = (phone.chats || []).map((c) => c.evidenceId).filter(Boolean);
      const vaultEvIds = (phone.notes || []).map((n) => n.evidenceId).filter(Boolean);
      const chatLeft = chatEvIds.filter((e) => !SLID.hasEvidence(e)).length;
      const vaultLeft = vaultEvIds.filter((e) => !SLID.hasEvidence(e)).length;
      const galleryDone = Boolean(phone.galleryEvidenceId && SLID.hasEvidence(phone.galleryEvidenceId));
      const smartDone = Boolean(phone.smartHome && phone.smartHome.evidenceId && SLID.hasEvidence(phone.smartHome.evidenceId));
      const missedCount = state.callsViewed
        ? 0
        : (phone.calls || []).filter((c) => c.type === "missed").length;
      const galleryCount = (phone.gallery || []).length;
      const ww = phone.weatherWidget || {};

      screen.innerHTML = `
        <div class="ios-home-view">
          <div>
            <div class="ios-weather-widget">
              <div class="ios-widget-top">
                <div>
                  <div class="ios-widget-city">${escapeHtml(ww.city || "")}</div>
                  <div class="ios-widget-date">${escapeHtml(ww.dateLine || "")}</div>
                </div>
                <div class="ios-widget-temp">${escapeHtml(ww.temp || "")}</div>
              </div>
              <div class="ios-widget-foot">
                <span>${escapeHtml(ww.condition || "")}</span>
                <span>${escapeHtml(ww.hiLo || "")}</span>
              </div>
            </div>

            <div class="ios-app-grid">
              <button class="ios-app-btn" data-app="chats" type="button">
                <span class="ios-squircle app-messages">${IOS_ICONS.messages}</span>
                <span class="ios-badge${chatLeft === 0 ? " done" : ""}">${chatLeft === 0 ? "✓" : chatLeft}</span>
                <span class="ios-app-label">Повідомл.</span>
              </button>

              <button class="ios-app-btn" data-app="gallery" type="button">
                <span class="ios-squircle app-photos">${IOS_ICONS.photos}</span>
                <span class="ios-badge${galleryDone ? " done" : ""}">${galleryDone ? "✓" : galleryCount}</span>
                <span class="ios-app-label">Фото</span>
              </button>

              <button class="ios-app-btn" data-app="notes" type="button">
                <span class="ios-squircle app-notes">${IOS_ICONS.notes}</span>
                <span class="ios-badge${vaultLeft === 0 ? " done" : ""}">${vaultLeft === 0 ? "✓" : vaultLeft}</span>
                <span class="ios-app-label">Нотатки</span>
              </button>

              ${
                phone.smartHome
                  ? `<button class="ios-app-btn" data-app="smarthome" type="button">
                <span class="ios-squircle app-home">${IOS_ICONS.home}</span>
                <span class="ios-badge${smartDone ? " done" : ""}">${smartDone ? "✓" : "!"}</span>
                <span class="ios-app-label">Дім</span>
              </button>`
                  : ""
              }

              <button class="ios-app-btn" data-app="calls" type="button">
                <span class="ios-squircle app-phone">${IOS_ICONS.phone}</span>
                ${missedCount > 0 ? `<span class="ios-badge">${missedCount}</span>` : ""}
                <span class="ios-app-label">Телефон</span>
              </button>

              <button class="ios-app-btn" data-app="calendar" type="button">
                <span class="ios-squircle app-calendar">${getCalendarIconHtml()}</span>
                <span class="ios-app-label">Календар</span>
              </button>
            </div>
          </div>

          <div>
            <div class="ios-home-hint">Натисни смугу внизу, щоб повернутись на домашній екран</div>
            <div class="ios-dock">
              <button class="ios-app-btn" data-app="calls" type="button" aria-label="Телефон">
                <span class="ios-squircle app-phone">${IOS_ICONS.phone}</span>
              </button>
              <button class="ios-app-btn" data-app="chats" type="button" aria-label="Повідомлення">
                <span class="ios-squircle app-messages">${IOS_ICONS.messages}</span>
              </button>
              <button class="ios-app-btn" data-app="gallery" type="button" aria-label="Фото">
                <span class="ios-squircle app-photos">${IOS_ICONS.photos}</span>
              </button>
              <button class="ios-app-btn" data-app="notes" type="button" aria-label="Нотатки">
                <span class="ios-squircle app-notes">${IOS_ICONS.notes}</span>
              </button>
            </div>
          </div>
        </div>
      `;

      screen.querySelectorAll("[data-app]").forEach((btn) => {
        btn.addEventListener("click", () => {
          SLID.SFX.pinKey();
          state.phoneView = btn.dataset.app;
          state.phoneSubId = null;
          ui.pinBuffer = "";
          SLID.saveState();
          renderPhone();
        });
      });
    } else if (state.phoneView === "chats") {
      renderPhoneChats(screen);
    } else if (state.phoneView === "calls") {
      renderPhoneCalls(screen);
    } else if (state.phoneView === "gallery") {
      renderPhoneGallery(screen);
    } else if (state.phoneView === "notes") {
      renderPhoneNotes(screen);
    } else if (state.phoneView === "smarthome") {
      renderPhoneSmartHome(screen);
    } else if (state.phoneView === "calendar") {
      renderPhoneCalendar(screen);
    }

    renderPhoneGuideProgress();
  }

  function openLockPasscode(targetApp = null) {
    SLID.SFX.pinKey();
    ui.pendingLockApp = targetApp;
    ui.lockStep = "passcode";
    ui.lockPinBuffer = "";
    renderPhone();
  }

  function unlockPhone(targetApp = null) {
    const state = ctx.state;
    const meta = (ctx.data && ctx.data.phone && ctx.data.phone.deviceMeta) || {};
    if (!state) return;
    SLID.SFX.pinUnlock();
    state.phonePasscodeUnlocked = true;
    state.phoneView = targetApp || ui.pendingLockApp || "home";
    state.phoneSubId = null;
    ui.lockStep = "notifications";
    ui.lockPinBuffer = "";
    ui.pendingLockApp = null;
    SLID.saveState();
    SLID.showToast(
      meta.unlockToastTitle || "СМАРТФОН РОЗБЛОКОВАНО",
      meta.unlockToastText || "Доступ до смартфона відкрито."
    );
    renderPhone();
  }

  function lockPhone() {
    const state = ctx.state;
    if (!state) return;
    SLID.SFX.pinKey();
    SLID.stopVoicePlayback();
    state.phonePasscodeUnlocked = false;
    state.phoneView = "home";
    state.phoneSubId = null;
    ui.lockStep = "notifications";
    ui.lockPinBuffer = "";
    ui.pendingLockApp = null;
    SLID.saveState();
    renderPhone();
  }

  function renderPhoneLockScreen(screen) {
    const ls = (ctx.data && ctx.data.phone && ctx.data.phone.lockScreen) || {};
    const escapeHtml = SLID.escapeHtml;
    const notifs = Array.isArray(ls.notifications) ? ls.notifications : [];

    screen.innerHTML = `
      <div class="ios-lockscreen">
        <div class="lock-header">
          <div class="lock-icon-top">🔒</div>
          <div class="lock-date">${escapeHtml(ls.date || "")}</div>
          <div class="lock-clock">${escapeHtml(ls.clock || "")}</div>
        </div>

        <div class="lock-notifs">
          ${notifs
            .map(
              (n) => `
            <button class="lock-notif-card" data-lock-open="${escapeHtml(n.targetApp || "calls")}" type="button">
              <span class="lock-notif-ico">${IOS_ICONS.phone}</span>
              <div class="lock-notif-body">
                <div class="lock-notif-top">
                  <strong>${escapeHtml(n.sender)}</strong>
                  <span>${escapeHtml(n.time)}</span>
                </div>
                <div class="lock-notif-text">${escapeHtml(n.text)}</div>
              </div>
            </button>
          `
            )
            .join("")}
        </div>

        <div class="lock-bottom-actions">
          <span class="lock-round-btn" aria-hidden="true">🔦</span>
          <button id="unlock-phone-btn" class="lock-unlock-btn" type="button">${escapeHtml(ls.unlockBtnLabel || "🔓 Ввести код допуску")}</button>
          <span class="lock-round-btn" aria-hidden="true">📷</span>
        </div>
      </div>
    `;

    screen.querySelector("#unlock-phone-btn").addEventListener("click", () => openLockPasscode("home"));
    screen.querySelectorAll("[data-lock-open]").forEach((btn) => {
      btn.addEventListener("click", () => openLockPasscode(btn.dataset.lockOpen));
    });

    if (ls.discoversSuspect && ls.discoversSuspect.id) {
      SLID.discoverSuspect(ls.discoversSuspect.id, ls.discoversSuspect.reason || "");
    }
  }

  function renderPhonePasscodeScreen(screen) {
    const keypadKeys = [
      { k: "1", abc: "" }, { k: "2", abc: "ABC" }, { k: "3", abc: "DEF" },
      { k: "4", abc: "GHI" }, { k: "5", abc: "JKL" }, { k: "6", abc: "MNO" },
      { k: "7", abc: "PQRS" }, { k: "8", abc: "TUV" }, { k: "9", abc: "WXYZ" },
      { k: "BACK", abc: "", action: true, label: "Назад" },
      { k: "0", abc: "" },
      { k: "⌫", abc: "", action: true, label: "Стерти" }
    ];

    screen.innerHTML = `
      <div class="ios-lock-passcode">
        <div class="lock-pass-lock">🔒</div>
        <div class="lock-pass-title">Введіть код допуску</div>
        <div id="lock-pin-dots" class="pin-dots">
          ${[0, 1, 2, 3].map((i) => `<div class="pin-dot ${ui.lockPinBuffer[i] ? "filled" : ""}"></div>`).join("")}
        </div>
        <div id="lock-pin-error" class="lock-pass-error"></div>
        <div class="lock-pin-keypad">
          ${keypadKeys
            .map((item) =>
              item.action
                ? `<button class="pin-key action" data-lock-key="${item.k}" type="button">${item.label}</button>`
                : `<button class="pin-key" data-lock-key="${item.k}" type="button"><span class="pin-key-num">${item.k}</span>${item.abc ? `<span class="pin-key-abc">${item.abc}</span>` : ""}</button>`
            )
            .join("")}
        </div>
      </div>
    `;

    screen.querySelectorAll("[data-lock-key]").forEach((btn) => {
      btn.addEventListener("click", () => handleLockPinKey(btn.dataset.lockKey));
    });
  }

  function handleLockPinKey(key) {
    const errEl = document.getElementById("lock-pin-error");
    if (key === "BACK") {
      SLID.SFX.pinKey();
      ui.lockStep = "notifications";
      ui.lockPinBuffer = "";
      ui.pendingLockApp = null;
      renderPhone();
      return;
    }
    if (key === "⌫") {
      SLID.SFX.pinKey();
      ui.lockPinBuffer = ui.lockPinBuffer.slice(0, -1);
      renderPhone();
      return;
    }
    if (ui.lockPinBuffer.length >= 4) return;
    SLID.SFX.pinKey();
    ui.lockPinBuffer += key;

    const dots = document.querySelectorAll("#lock-pin-dots .pin-dot");
    dots.forEach((d, idx) => {
      d.classList.toggle("filled", idx < ui.lockPinBuffer.length);
    });

    if (ui.lockPinBuffer.length === 4) {
      const expected = String((ctx.data && ctx.data.phone && ctx.data.phone.passcode) || "");
      if (expected && ui.lockPinBuffer === expected) {
        const target = ui.pendingLockApp || "home";
        setTimeout(() => unlockPhone(target), 140);
      } else {
        SLID.SFX.pinError();
        const dotsWrap = document.getElementById("lock-pin-dots");
        if (dotsWrap) dotsWrap.classList.add("shake");
        if (errEl) errEl.textContent = "Неправильний код допуску";
        setTimeout(() => {
          ui.lockPinBuffer = "";
          renderPhone();
        }, 560);
      }
    }
  }

  function renderPhoneChats(screen) {
    const state = ctx.state;
    const phone = ctx.data && ctx.data.phone;
    if (!state || !phone) return;
    const escapeHtml = SLID.escapeHtml;

    if (!state.phoneSubId) {
      SLID.stopVoicePlayback();
      screen.innerHTML = `
        <div class="ios-app-shell">
          <div class="imsg-list-header">
            <div class="imsg-top-bar">
              <button class="ios-back-link" id="p-back-home" type="button">‹ Екран</button>
              <span style="color:#0a84ff; font-size:0.95rem; opacity:0.7;" aria-hidden="true">✎</span>
            </div>
            <div class="imsg-large-title">Повідомлення</div>
            <div class="imsg-search-bar" aria-hidden="true">
              <span>🔍</span><span>Пошук</span>
            </div>
          </div>
          <div class="chat-list">
            ${(phone.chats || [])
              .map((c) => {
                const realMsgs = c.messages.filter((m) => m.from !== "system");
                const last = realMsgs[realMsgs.length - 1] || c.messages[c.messages.length - 1];
                const previewText = last.voice ? `Аудіоповідомлення (${last.voice.duration})` : last.text;
                const shortDate = last.time.split("·")[0].trim();
                const unread = c.evidenceId && !SLID.hasEvidence(c.evidenceId);
                return `
                  <button class="chat-row" data-chat="${c.id}" type="button">
                    <span class="chat-unread-dot ${unread ? "" : "read"}"></span>
                    ${
                      c.avatar
                        ? `<img loading="lazy" decoding="async" src="${c.avatar}" alt="${escapeHtml(c.name)}" class="chat-avatar" />`
                        : `<div class="chat-avatar">${escapeHtml(c.initials || "?")}</div>`
                    }
                    <div class="chat-row-info">
                      <div class="chat-row-top">
                        <span class="chat-row-name">${escapeHtml(c.name)}</span>
                        <span class="chat-row-time">${escapeHtml(shortDate)} ›</span>
                      </div>
                      <div class="chat-row-preview">${escapeHtml(previewText)}</div>
                    </div>
                  </button>
                `;
              })
              .join("")}
          </div>
        </div>
      `;
      screen.querySelector("#p-back-home").addEventListener("click", goPhoneHome);
      screen.querySelectorAll("[data-chat]").forEach((b) => {
        b.addEventListener("click", () => {
          SLID.SFX.pinKey();
          state.phoneSubId = b.dataset.chat;
          SLID.saveState();
          renderPhone();
        });
      });
      return;
    }

    const chat = (phone.chats || []).find((c) => c.id === state.phoneSubId);
    if (!chat) {
      state.phoneSubId = null;
      renderPhone();
      return;
    }

    if (!Array.isArray(state.openedChats)) state.openedChats = [];
    let dirty = false;
    if (!state.openedChats.includes(chat.id)) {
      state.openedChats.push(chat.id);
      dirty = true;
      if (ctx.rules && typeof ctx.rules.onChatOpened === "function") {
        ctx.rules.onChatOpened(chat, ctx);
      }
      if (chat.discoversSuspect && chat.discoversSuspect.id) {
        SLID.discoverSuspect(chat.discoversSuspect.id, chat.discoversSuspect.reason || "");
      }
    } else if (ctx.rules && typeof ctx.rules.onChatOpened === "function") {
      if (ctx.rules.onChatOpened(chat, ctx)) dirty = true;
    }
    if (dirty) SLID.saveState();

    const isLogged = chat.evidenceId && SLID.hasEvidence(chat.evidenceId);
    const barHeights = [30, 58, 44, 86, 68, 38, 92, 64, 48, 78, 95, 52, 40, 74, 60, 36, 82, 44, 66, 34];

    const msgList = chat.messages.filter((m) => m.from !== "system");
    const sysList = chat.messages.filter((m) => m.from === "system");

    const parseTimeMinutes = (timeStr) => {
      const m = String(timeStr || "").match(/(\d{1,2}):(\d{2})/);
      return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : null;
    };

    const needsTimeSep = (curr, prev) => {
      if (!prev) return true;
      const currDate = curr.time.split("·")[0].trim();
      const prevDate = prev.time.split("·")[0].trim();
      if (currDate !== prevDate) return true;
      const currMin = parseTimeMinutes(curr.time.split("·")[1]);
      const prevMin = parseTimeMinutes(prev.time.split("·")[1]);
      return currMin !== null && prevMin !== null && currMin - prevMin >= 60;
    };

    let threadHtml = "";

    msgList.forEach((m, idx) => {
      const datePart = m.time.split("·")[0].trim();
      const timePart = m.time.split("·")[1] ? m.time.split("·")[1].trim() : "";
      const prev = msgList[idx - 1];
      const next = msgList[idx + 1];

      const showSep = needsTimeSep(m, prev);
      const nextHasSep = next ? needsTimeSep(next, m) : true;

      if (showSep) {
        threadHtml += `<div class="imsg-date-sep">${escapeHtml(datePart)}${timePart ? " о " + escapeHtml(timePart) : ""}</div>`;
      }

      const prevSameBlock = Boolean(prev) && !showSep;
      const nextSameBlock = Boolean(next) && !nextHasSep;
      const startsGroup = !prevSameBlock || prev.from !== m.from;
      const endsGroup = !nextSameBlock || next.from !== m.from;
      const gapCls = startsGroup && idx > 0 && prevSameBlock ? " gap-top" : "";
      const tailCls = endsGroup ? " has-tail" : "";

      if (m.voice) {
        const vid = `${chat.id}_v_${idx}`;
        const showTr = Boolean(state.openTranscripts[vid]);
        const isPlayingThis =
          ui.activeVoiceSrc === m.voice.src && ui.activeVoiceAudio && !ui.activeVoiceAudio.paused;
        threadHtml += `
          <div class="bubble ${m.from} voice-bubble${gapCls}${tailCls}">
            <div class="voice-msg" data-voice-wrap="${vid}" data-src="${m.voice.src}">
              <div class="voice-controls">
                <button class="voice-play-btn" data-play-voice="${vid}" type="button" aria-label="Прослухати аудіо">
                  ${isPlayingThis ? "⏸" : "▶"}
                </button>
                <div class="voice-wave" id="wave_${vid}">
                  ${barHeights.map((h) => `<span class="voice-bar" style="height:${h}%"></span>`).join("")}
                </div>
                <span class="voice-dur" id="dur_${vid}">${escapeHtml(m.voice.duration)}</span>
              </div>
              <button class="voice-transcript-toggle" data-toggle-tr="${vid}" type="button">
                ${showTr ? "Сховати транскрипцію" : "Показати транскрипцію"}
              </button>
              ${showTr ? `<div class="voice-transcript-box">${escapeHtml(m.voice.transcript)}</div>` : ""}
            </div>
          </div>
        `;
      } else {
        threadHtml += `<div class="bubble ${m.from}${gapCls}${tailCls}">${escapeHtml(m.text)}</div>`;
      }

      if (idx === msgList.length - 1 && m.from === "me") {
        threadHtml += `<div class="imsg-receipt">Прочитано ${escapeHtml(timePart)}</div>`;
      }
    });

    const sysHtml = sysList
      .map(
        (s) => `
        <div class="imsg-police-attach">
          <strong>${escapeHtml(s.time)}</strong>
          <div>${escapeHtml(s.text)}</div>
        </div>
      `
      )
      .join("");

    screen.innerHTML = `
      <div class="ios-app-shell">
        <div class="imsg-thread-nav">
          <button class="ios-back-link" id="p-back-chats" type="button">‹ Чати</button>
          <div class="imsg-contact-center">
            ${
              chat.avatar
                ? `<img loading="lazy" decoding="async" src="${chat.avatar}" alt="${escapeHtml(chat.name)}" class="imsg-mini-avatar" />`
                : `<div class="imsg-mini-avatar">${escapeHtml(chat.initials || "?")}</div>`
            }
            <div class="imsg-contact-name">${escapeHtml(chat.name)} ›</div>
          </div>
          ${
            chat.evidenceId
              ? `<button id="log-chat-ev" class="imsg-save-pill ${isLogged ? "saved" : ""}" type="button" title="Зберегти листування у докази">${isLogged ? "✓ У справі" : "📌 Доказ"}</button>`
              : `<span></span>`
          }
        </div>

        <div class="imsg-thread-body">
          <div class="chat-thread">${threadHtml}</div>
          ${sysHtml}
        </div>

        <div class="ios-input-bar" aria-hidden="true">
          <span class="ios-plus-circle">+</span>
          <div class="ios-input-pill">
            <span>iMessage</span>
            <span style="opacity:0.65;">🎙️</span>
          </div>
        </div>
      </div>
    `;

    screen.querySelector("#p-back-chats").addEventListener("click", () => {
      SLID.stopVoicePlayback();
      state.phoneSubId = null;
      SLID.saveState();
      renderPhone();
    });

    screen.querySelectorAll("[data-toggle-tr]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const vid = btn.dataset.toggleTr;
        state.openTranscripts[vid] = !state.openTranscripts[vid];
        SLID.saveState();
        renderPhone();
      });
    });

    screen.querySelectorAll("[data-play-voice]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const vid = btn.dataset.playVoice;
        const wrap = screen.querySelector(`[data-voice-wrap="${vid}"]`);
        const src = wrap.dataset.src;
        toggleVoiceMessage(vid, src, btn);
      });
    });

    const logBtn = screen.querySelector("#log-chat-ev");
    if (logBtn) {
      logBtn.addEventListener("click", () => {
        SLID.collectEvidence(chat.evidenceId);
        renderPhone();
      });
    }
  }

  function toggleVoiceMessage(vid, src, playBtn) {
    const di = document.getElementById("dynamic-island");
    if (ui.activeVoiceAudio && ui.activeVoiceSrc === src) {
      if (!ui.activeVoiceAudio.paused) {
        ui.activeVoiceAudio.pause();
        playBtn.textContent = "▶";
        if (di) di.classList.remove("playing");
      } else {
        ui.activeVoiceAudio.play();
        playBtn.textContent = "⏸";
        if (di) di.classList.add("playing");
      }
      return;
    }

    SLID.stopVoicePlayback();
    const audio = new Audio(src);
    ui.activeVoiceAudio = audio;
    ui.activeVoiceSrc = src;
    playBtn.textContent = "⏸";
    if (di) di.classList.add("playing");

    audio.addEventListener("timeupdate", () => {
      const wave = document.getElementById(`wave_${vid}`);
      const durEl = document.getElementById(`dur_${vid}`);
      if (!wave || !audio.duration) return;
      const ratio = audio.currentTime / audio.duration;
      const bars = wave.querySelectorAll(".voice-bar");
      const lit = Math.ceil(ratio * bars.length);
      bars.forEach((b, i) => b.classList.toggle("played", i < lit));
      if (durEl) durEl.textContent = SLID.formatTime(Math.floor(audio.currentTime));
    });

    audio.addEventListener("ended", () => {
      playBtn.textContent = "▶";
      if (di) di.classList.remove("playing");
      const wave = document.getElementById(`wave_${vid}`);
      if (wave) wave.querySelectorAll(".voice-bar").forEach((b) => b.classList.remove("played"));
      ui.activeVoiceSrc = null;
      ui.activeVoiceAudio = null;
    });

    audio.play().catch(() => {
      playBtn.textContent = "▶";
      if (di) di.classList.remove("playing");
      SLID.showToast("АУДІО", "Натисни «Показати транскрипцію», щоб прочитати текст голосового.");
    });
  }

  function renderPhoneCalls(screen) {
    const state = ctx.state;
    const phone = ctx.data && ctx.data.phone;
    if (!state || !phone) return;
    if (!state.callsViewed) {
      state.callsViewed = true;
      SLID.saveState();
    }
    const escapeHtml = SLID.escapeHtml;
    const calls = phone.calls || [];

    if (state.phoneSubId) {
      const call = calls.find((c) => c.id === state.phoneSubId) || calls[0];
      if (!call) return;
      const personCalls = calls.filter((c) => c.name === call.name);
      const linkedChat = call.chatId || null;

      screen.innerHTML = `
        <div class="ios-app-shell">
          <div class="ios-navbar">
            <button class="ios-back-link" id="p-back-calls" type="button">‹ Недавні</button>
            <div class="ios-nav-title">Контакт</div>
            <span class="ios-nav-spacer"></span>
          </div>
          <div class="ios-contact-sheet">
            ${
              call.avatar
                ? `<img loading="lazy" decoding="async" src="${call.avatar}" alt="${escapeHtml(call.name)}" class="contact-big-avatar" />`
                : `<div class="contact-big-avatar">${escapeHtml(call.initials || "?")}</div>`
            }
            <div class="contact-sheet-name">${escapeHtml(call.name)}</div>
            <div class="contact-sheet-role">${escapeHtml(call.role || "")}</div>

            <div class="contact-actions-row">
              <button class="contact-act-pill ${linkedChat ? "" : "disabled"}" id="contact-open-chat" type="button" ${linkedChat ? "" : "disabled"}>
                <span class="contact-act-ico">💬</span><span>повідомл.</span>
              </button>
              <div class="contact-act-pill disabled"><span class="contact-act-ico">📞</span><span>виклик</span></div>
              <div class="contact-act-pill disabled"><span class="contact-act-ico">🎥</span><span>відео</span></div>
              <div class="contact-act-pill disabled"><span class="contact-act-ico">✉️</span><span>пошта</span></div>
            </div>

            <div class="contact-card-box">
              <div class="contact-card-label">мобільний</div>
              <div class="contact-card-phone">${escapeHtml(call.phone || "Приховано")}</div>
            </div>

            <div class="contact-card-box">
              <div class="contact-card-label">Історія викликів (${personCalls.length})</div>
              ${personCalls
                .map(
                  (pc) => `
                  <div class="contact-hist-row ${pc.type === "missed" ? "missed" : ""}">
                    <span>${escapeHtml(pc.time)}</span>
                    <span>${escapeHtml(pc.duration)}</span>
                  </div>
                `
                )
                .join("")}
            </div>
          </div>
        </div>
      `;

      screen.querySelector("#p-back-calls").addEventListener("click", () => {
        SLID.SFX.pinKey();
        state.phoneSubId = null;
        SLID.saveState();
        renderPhone();
      });
      const chatBtn = screen.querySelector("#contact-open-chat");
      if (chatBtn && linkedChat) {
        chatBtn.addEventListener("click", () => {
          SLID.SFX.pinKey();
          state.phoneView = "chats";
          state.phoneSubId = linkedChat;
          SLID.saveState();
          renderPhone();
        });
      }
      return;
    }

    const filteredCalls =
      state.callFilter === "missed" ? calls.filter((c) => c.type === "missed") : calls;

    screen.innerHTML = `
      <div class="ios-app-shell">
        <div class="ios-navbar">
          <button class="ios-back-link" id="p-back-home" type="button">‹ Екран</button>
          <div class="ios-segmented" role="tablist">
            <button class="ios-seg-btn ${state.callFilter === "all" ? "active" : ""}" data-cfilter="all" type="button">Усі</button>
            <button class="ios-seg-btn ${state.callFilter === "missed" ? "active" : ""}" data-cfilter="missed" type="button">Пропущені</button>
          </div>
          <span class="ios-nav-spacer" style="width:44px;"></span>
        </div>
        <div class="ios-app-body">
          <div style="font-size:1.45rem; font-weight:800; letter-spacing:-0.02em; color:#fff; margin-bottom:8px;">Недавні</div>
          ${filteredCalls
            .map(
              (c) => `
            <div class="call-item ${c.type}" data-open-call="${c.id}">
              <div>
                <div class="call-name">${c.type === "out" ? "↗ " : ""}${escapeHtml(c.name)}</div>
                <div class="call-note">${escapeHtml(c.note)}</div>
              </div>
              <div class="call-row-right">
                <div class="call-time">
                  <div>${escapeHtml(c.time)}</div>
                  <div>${escapeHtml(c.duration)}</div>
                </div>
                <span class="ios-info-circle" title="Картка контакту">i</span>
              </div>
            </div>
          `
            )
            .join("")}
        </div>
        <div class="ios-phone-tabbar" aria-hidden="true">
          <div>⭐<br/>Вибрані</div>
          <div class="active-tab">🕒<br/>Недавні</div>
          <div>👤<br/>Контакти</div>
          <div>🔢<br/>Клавіші</div>
        </div>
      </div>
    `;

    screen.querySelector("#p-back-home").addEventListener("click", goPhoneHome);
    screen.querySelectorAll("[data-cfilter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        SLID.SFX.pinKey();
        state.callFilter = btn.dataset.cfilter;
        SLID.saveState();
        renderPhone();
      });
    });
    screen.querySelectorAll("[data-open-call]").forEach((row) => {
      row.addEventListener("click", () => {
        SLID.SFX.pinKey();
        const callId = row.dataset.openCall;
        state.phoneSubId = callId;
        const callObj = calls.find((item) => item.id === callId);
        if (callObj && callObj.discoversSuspect && callObj.discoversSuspect.id) {
          SLID.discoverSuspect(callObj.discoversSuspect.id, callObj.discoversSuspect.reason || "");
        }
        SLID.saveState();
        renderPhone();
      });
    });
  }

  function renderPhoneGallery(screen) {
    const state = ctx.state;
    const phone = ctx.data && ctx.data.phone;
    if (!state || !phone) return;
    const escapeHtml = SLID.escapeHtml;
    const gallery = phone.gallery || [];
    const galEvId = phone.galleryEvidenceId;
    const logged = Boolean(galEvId && SLID.hasEvidence(galEvId));

    if (!state.phoneSubId) {
      screen.innerHTML = `
        <div class="ios-app-shell">
          <div class="ios-navbar">
            <button class="ios-back-link" id="p-back-home" type="button">‹ Альбоми</button>
            <div class="ios-nav-title">Недавні</div>
            <span class="ios-nav-spacer"></span>
          </div>
          <div style="flex:1; display:flex; flex-direction:column; justify-content:space-between;">
            <div>
              <div style="padding:10px 12px 6px; font-size:0.74rem; color:#8e8e93; font-weight:600;">${escapeHtml(phone.galleryHeader || "")}</div>
              <div class="ios-photos-grid">
                ${gallery
                  .map(
                    (g) => `
                  <button class="ios-photo-tile" data-open-photo="${g.id}" type="button" title="${escapeHtml(g.title)}">
                    <div class="ios-tile-mini ${g.thumbClass}">
                      ${g.thumbImg ? `<img loading="lazy" decoding="async" src="${g.thumbImg}" alt="${escapeHtml(g.title)}" />` : ""}
                      <span class="ios-tile-date">${escapeHtml(g.date.split("·")[0].trim())}</span>
                    </div>
                  </button>
                `
                  )
                  .join("")}
              </div>
              <div class="ios-photos-footer">
                ${gallery.length} фото · Натисни на знімок, щоб роздивитися
              </div>
              <div style="padding: 8px 14px 12px;">
                <button id="log-gallery-btn" class="btn btn-amber btn-sm ${logged ? "logged" : ""}" style="width:100%;" type="button">
                  ${logged ? "✓ Фото збережено в Блокноті" : "📌 Додати знімки з галереї в докази"}
                </button>
              </div>
            </div>
            <div class="ios-photos-tabbar" aria-hidden="true">
              <div class="active-tab">🖼️<br/>Бібліотека</div>
              <div>🗂️<br/>Альбоми</div>
              <div>🔍<br/>Пошук</div>
            </div>
          </div>
        </div>
      `;
      screen.querySelector("#p-back-home").addEventListener("click", goPhoneHome);
      screen.querySelectorAll("[data-open-photo]").forEach((btn) => {
        btn.addEventListener("click", () => {
          SLID.SFX.pinKey();
          state.phoneSubId = btn.dataset.openPhoto;
          state.photoExifOpen = false;
          SLID.saveState();
          renderPhone();
        });
      });
      screen.querySelector("#log-gallery-btn").addEventListener("click", () => {
        if (galEvId) SLID.collectEvidence(galEvId);
        renderPhone();
      });
      return;
    }

    const idx = gallery.findIndex((g) => g.id === state.phoneSubId);
    const photo = gallery[idx] || gallery[0];
    if (!photo) return;
    const prevPhoto = gallery[(idx - 1 + gallery.length) % gallery.length];
    const nextPhoto = gallery[(idx + 1) % gallery.length];

    screen.innerHTML = `
      <div class="ios-app-shell">
        <div class="ios-navbar">
          <button class="ios-back-link" id="p-back-grid" type="button">‹ Недавні</button>
          <div class="ios-nav-title" style="font-size:0.78rem; line-height:1.2;">
            ${escapeHtml(photo.date.split("·")[0].trim())}<br/>
            <span style="font-weight:400; color:#8e8e93; font-size:0.68rem;">${escapeHtml(photo.date.split("·")[1] ? photo.date.split("·")[1].trim() : "")}</span>
          </div>
          <button class="ios-back-link" id="p-zoom-photo" type="button" style="justify-content:flex-end; width:56px;">Зум</button>
        </div>

        <div class="ios-photo-viewer">
          <div class="ios-photo-stage" id="ios-photo-tap" title="Натисни, щоб збільшити на весь екран">
            ${photo.html}
          </div>

          ${
            state.photoExifOpen
              ? `<div class="ios-exif-sheet">
                  <strong>${escapeHtml(photo.title)}</strong>
                  <div style="color:#d1d1d6;">${escapeHtml(photo.caption)}</div>
                  <div class="ios-exif-meta">${escapeHtml(photo.exif)}</div>
                  <div class="ios-exif-loc">📍 ${escapeHtml(photo.location)}</div>
                </div>`
              : ""
          }

          <div class="ios-photo-toolbar">
            <button class="ios-tool-btn" id="photo-prev" type="button" title="Попереднє фото">‹</button>
            <button class="ios-tool-btn ${state.photoExifOpen ? "active" : ""}" id="photo-exif-btn" type="button" title="Інформація та EXIF">ⓘ Інфо</button>
            <button class="ios-tool-btn" id="photo-save-btn" type="button" title="Зберегти в докази">${logged ? "✓ У справі" : "📌 У докази"}</button>
            <button class="ios-tool-btn" id="photo-next" type="button" title="Наступне фото">›</button>
          </div>
        </div>
      </div>
    `;

    screen.querySelector("#p-back-grid").addEventListener("click", () => {
      state.phoneSubId = null;
      state.photoExifOpen = false;
      SLID.saveState();
      renderPhone();
    });
    const openZoom = () =>
      photo.thumbImg
        ? SLID.openLightboxImage(photo.thumbImg, `${photo.title} · ${photo.date}`)
        : SLID.openLightboxHtml(photo.html, `${photo.title} · ${photo.date}`);
    screen.querySelector("#p-zoom-photo").addEventListener("click", openZoom);
    screen.querySelector("#ios-photo-tap").addEventListener("click", openZoom);
    screen.querySelector("#photo-exif-btn").addEventListener("click", () => {
      SLID.SFX.pinKey();
      state.photoExifOpen = !state.photoExifOpen;
      SLID.saveState();
      renderPhone();
    });
    screen.querySelector("#photo-save-btn").addEventListener("click", () => {
      if (galEvId) SLID.collectEvidence(galEvId);
      renderPhone();
    });
    screen.querySelector("#photo-prev").addEventListener("click", () => {
      SLID.SFX.pinKey();
      state.phoneSubId = prevPhoto.id;
      SLID.saveState();
      renderPhone();
    });
    screen.querySelector("#photo-next").addEventListener("click", () => {
      SLID.SFX.pinKey();
      state.phoneSubId = nextPhoto.id;
      SLID.saveState();
      renderPhone();
    });
  }

  function renderPhoneCalendar(screen) {
    const state = ctx.state;
    const phone = ctx.data && ctx.data.phone;
    if (!state || !phone) return;
    const escapeHtml = SLID.escapeHtml;
    const events = phone.calendar || [];
    const grouped = [];
    events.forEach((ev) => {
      let group = grouped.find((g) => g.month === ev.month);
      if (!group) {
        group = { month: ev.month, items: [] };
        grouped.push(group);
      }
      group.items.push(ev);
    });

    screen.innerHTML = `
      <div class="ios-app-shell">
        <div class="ios-navbar">
          <button class="ios-back-link" id="p-back-home" type="button">‹ Додому</button>
          <div class="ios-nav-title">Календар</div>
          <span class="ios-nav-spacer"></span>
        </div>
        <div class="ios-app-body">
          <div class="ios-cal-header">
            <div class="ios-cal-today">${escapeHtml(phone.calendarTodayLabel || "")}</div>
            <div class="ios-cal-sub">Події та пам’ятні дати</div>
          </div>
          ${grouped
            .map(
              (group) => `
            <div class="ios-cal-month-label">${escapeHtml(group.month)}</div>
            <div class="ios-cal-list">
              ${group.items
                .map(
                  (ev) => `
                <div class="ios-cal-card">
                  <div class="ios-cal-date">
                    <span class="ios-cal-wd">${escapeHtml(ev.weekday)}</span>
                    <span class="ios-cal-dn">${escapeHtml(ev.day)}</span>
                  </div>
                  <div class="ios-cal-bar" style="background:${ev.color};"></div>
                  <div class="ios-cal-info">
                    <div class="ios-cal-title">${escapeHtml(ev.title)}</div>
                    <div class="ios-cal-time">${escapeHtml(ev.time)}</div>
                    ${ev.note ? `<div class="ios-cal-note">${escapeHtml(ev.note)}</div>` : ""}
                  </div>
                </div>
              `
                )
                .join("")}
            </div>
          `
            )
            .join("")}
        </div>
      </div>
    `;

    screen.querySelector("#p-back-home").addEventListener("click", () => {
      state.phoneView = "home";
      SLID.saveState();
      renderPhone();
    });
  }

  function renderPhoneSmartHome(screen) {
    const sh = ctx.data && ctx.data.phone && ctx.data.phone.smartHome;
    if (!sh) return;
    const escapeHtml = SLID.escapeHtml;
    const logged = Boolean(sh.evidenceId && SLID.hasEvidence(sh.evidenceId));
    const tiles = sh.tiles || [];

    screen.innerHTML = `
      <div class="ios-app-shell">
        <div class="ios-navbar">
          <button class="ios-back-link yellow" id="p-back-home" type="button">‹ Екран</button>
          <div class="ios-nav-title">${escapeHtml(sh.navTitle || "Дім")}</div>
          <span class="ios-nav-spacer"></span>
        </div>
        <div class="ios-app-body">
          <div class="ios-home-tiles">
            ${tiles
              .map(
                (t) => `
              <div class="ios-accessory-tile active-tile">
                <div style="font-size:1.25rem;">${t.icon}</div>
                <strong>${escapeHtml(t.title)}</strong>
                <small>${escapeHtml(t.sub)}</small>
              </div>
            `
              )
              .join("")}
          </div>
          <div class="smart-log-box">
            <h5>${escapeHtml(sh.wifiSectionTitle || "📡 ЖУРНАЛ WI-FI РОУТЕРА")}</h5>
            ${(sh.wifiLogs || [])
              .map(
                (r) => `
              <div class="smart-row ${r.highlight ? "hl" : ""}">
                <strong>${escapeHtml(r.time)} · ${escapeHtml(r.device)}</strong>
                ${escapeHtml(r.event)}
              </div>
            `
              )
              .join("")}
          </div>
          <div class="smart-log-box">
            <h5>${escapeHtml(sh.speakerSectionTitle || "🔊 АУДІОПРИСТРІЙ")}</h5>
            ${(sh.speakerLogs || [])
              .map(
                (r) => `
              <div class="smart-row ${r.highlight ? "hl" : ""}">
                <strong>${escapeHtml(r.time)}</strong>
                ${escapeHtml(r.action)}
              </div>
            `
              )
              .join("")}
          </div>
          <button id="log-smart-btn" class="btn btn-amber btn-sm ${logged ? "logged" : ""}" style="width:100%;" type="button">
            ${logged ? "✓ Лог «Розумного дому» зафіксовано" : "📌 Зафіксувати лог Wi-Fi та колонки"}
          </button>
        </div>
      </div>
    `;
    screen.querySelector("#p-back-home").addEventListener("click", goPhoneHome);
    screen.querySelector("#log-smart-btn").addEventListener("click", () => {
      if (sh.evidenceId) SLID.collectEvidence(sh.evidenceId);
      renderPhone();
    });
  }

  function renderPhoneNotes(screen) {
    const state = ctx.state;
    const phone = ctx.data && ctx.data.phone;
    if (!state || !phone) return;
    const escapeHtml = SLID.escapeHtml;
    const notes = phone.notes || [];

    if (!state.phoneSubId) {
      screen.innerHTML = `
        <div class="ios-app-shell">
          <div class="notes-large-header">
            <div class="imsg-top-bar">
              <button class="ios-back-link yellow" id="p-back-home" type="button">‹ Папки</button>
              <span style="color:#ffd60a; font-size:0.9rem; opacity:0.8;" aria-hidden="true">•••</span>
            </div>
            <div class="notes-large-title">Нотатки</div>
            <div class="imsg-search-bar" aria-hidden="true">
              <span>🔍</span><span>Пошук</span>
            </div>
          </div>

          <div class="notes-section-label">iCloud</div>
          <div class="notes-group-card">
            ${notes
              .map((n) => {
                const isUnlocked = !n.locked || state.unlockedNotes.includes(n.id);
                const cleanTitle = n.title.replace("🔒 ", "");
                const firstLine = isUnlocked
                  ? n.content.split("\n").find((l) => l.trim().length > 0) || ""
                  : "Захищено кодом допуску";
                return `
                  <button class="notes-group-row" data-note="${n.id}" type="button">
                    <div class="notes-row-title">
                      <span>${escapeHtml(cleanTitle)}</span>
                      ${
                        n.locked
                          ? `<span class="notes-lock-tag ${isUnlocked ? "open" : ""}">${isUnlocked ? "🔓" : "🔒"}</span>`
                          : ""
                      }
                    </div>
                    <div class="notes-row-sub">
                      <span class="notes-row-date">${escapeHtml(n.date.split("·")[0].trim())}</span>
                      <span class="notes-row-snippet">${escapeHtml(firstLine)}</span>
                    </div>
                  </button>
                `;
              })
              .join("")}
          </div>

          <div class="notes-count-footer" aria-hidden="true">
            <span></span>
            <span>${notes.length} нотатки</span>
            <span style="color:#ffd60a; font-size:0.95rem;">✎</span>
          </div>
        </div>
      `;
      screen.querySelector("#p-back-home").addEventListener("click", goPhoneHome);
      screen.querySelectorAll("[data-note]").forEach((card) => {
        card.addEventListener("click", () => {
          SLID.SFX.pinKey();
          state.phoneSubId = card.dataset.note;
          ui.pinBuffer = "";
          SLID.saveState();
          renderPhone();
        });
      });
      return;
    }

    const note = notes.find((n) => n.id === state.phoneSubId);
    if (!note) {
      state.phoneSubId = null;
      renderPhone();
      return;
    }

    const isUnlocked = !note.locked || state.unlockedNotes.includes(note.id);
    if (isUnlocked) {
      screen.innerHTML = `
        <div class="ios-app-shell">
          <div class="ios-navbar">
            <button class="ios-back-link yellow" id="p-back-notes" type="button">‹ Нотатки</button>
            <div class="ios-nav-title">${escapeHtml(note.title.replace("🔒 ", ""))}</div>
            <span class="ios-nav-spacer"></span>
          </div>
          <div class="ios-app-body">
            <div style="text-align:center; font-size:0.72rem; color:#8e8e93; margin-bottom:10px;">${escapeHtml(note.date)}</div>
            <div class="note-full-text">${escapeHtml(note.content)}</div>
          </div>
        </div>
      `;
      screen.querySelector("#p-back-notes").addEventListener("click", () => {
        state.phoneSubId = null;
        SLID.saveState();
        renderPhone();
      });
      return;
    }

    const keypadKeys = [
      { k: "1", abc: "" }, { k: "2", abc: "ABC" }, { k: "3", abc: "DEF" },
      { k: "4", abc: "GHI" }, { k: "5", abc: "JKL" }, { k: "6", abc: "MNO" },
      { k: "7", abc: "PQRS" }, { k: "8", abc: "TUV" }, { k: "9", abc: "WXYZ" },
      { k: "C", abc: "", action: true, label: "Скинути" },
      { k: "0", abc: "" },
      { k: "⌫", abc: "", action: true, label: "Стерти" }
    ];

    screen.innerHTML = `
      <div class="ios-app-shell">
        <div class="ios-navbar">
          <button class="ios-back-link yellow" id="p-back-notes" type="button">‹ Нотатки</button>
          <div class="ios-nav-title">Захищена нотатка</div>
          <span class="ios-nav-spacer"></span>
        </div>
        <div class="ios-app-body">
          <div class="ios-passcode-screen">
            <div class="ios-lock-glyph">🔒</div>
            <div class="ios-passcode-title">Введіть код допуску</div>
            ${note.hint ? `<div class="ios-owner-hint">Підказка пароля: ${escapeHtml(note.hint)}</div>` : `<div class="ios-owner-hint" style="opacity:0.55;">Код із 4 цифр</div>`}
            <div id="pin-dots" class="pin-dots">
              ${[0, 1, 2, 3].map((i) => `<div class="pin-dot ${ui.pinBuffer[i] ? "filled" : ""}"></div>`).join("")}
            </div>
            <div id="pin-error" class="pin-error"></div>
            <div class="pin-keypad">
              ${keypadKeys
                .map((item) =>
                  item.action
                    ? `<button class="pin-key action" data-key="${item.k}" type="button">${item.label}</button>`
                    : `<button class="pin-key" data-key="${item.k}" type="button"><span class="pin-key-num">${item.k}</span>${item.abc ? `<span class="pin-key-abc">${item.abc}</span>` : ""}</button>`
                )
                .join("")}
            </div>
          </div>
        </div>
      </div>
    `;

    screen.querySelector("#p-back-notes").addEventListener("click", () => {
      state.phoneSubId = null;
      ui.pinBuffer = "";
      SLID.saveState();
      renderPhone();
    });

    screen.querySelectorAll("[data-key]").forEach((btn) => {
      btn.addEventListener("click", () => handlePinKey(btn.dataset.key, note));
    });
  }

  function handlePinKey(key, note) {
    const state = ctx.state;
    if (!state) return;
    const errEl = document.getElementById("pin-error");
    if (key === "C") {
      SLID.SFX.pinKey();
      ui.pinBuffer = "";
      renderPhone();
      return;
    }
    if (key === "⌫") {
      SLID.SFX.pinKey();
      ui.pinBuffer = ui.pinBuffer.slice(0, -1);
      renderPhone();
      return;
    }
    if (ui.pinBuffer.length >= 4) return;
    SLID.SFX.pinKey();
    ui.pinBuffer += key;

    const dots = document.querySelectorAll("#pin-dots .pin-dot");
    dots.forEach((d, idx) => {
      d.classList.toggle("filled", idx < ui.pinBuffer.length);
    });

    if (ui.pinBuffer.length === 4) {
      if (ui.pinBuffer === note.pin) {
        if (!state.unlockedNotes.includes(note.id)) {
          state.unlockedNotes.push(note.id);
        }
        SLID.SFX.pinUnlock();
        SLID.collectEvidence(note.evidenceId, true);
        ui.pinBuffer = "";
        SLID.saveState();
        SLID.showToast("НОТАТКУ РОЗБЛОКОВАНО", "Захищений запис додано до Блокнота.");
        renderPhone();
      } else {
        SLID.SFX.pinError();
        const dotsWrap = document.getElementById("pin-dots");
        if (dotsWrap) dotsWrap.classList.add("shake");
        if (errEl) errEl.textContent = "Неправильний код допуску";
        setTimeout(() => {
          ui.pinBuffer = "";
          renderPhone();
        }, 550);
      }
    }
  }

  function goPhoneHome() {
    const state = ctx.state;
    if (!state) return;
    if (!state.phonePasscodeUnlocked) {
      if (ui.lockStep === "notifications") {
        openLockPasscode("home");
      } else {
        handleLockPinKey("BACK");
      }
      return;
    }
    SLID.stopVoicePlayback();
    state.phoneView = "home";
    state.phoneSubId = null;
    ui.pinBuffer = "";
    SLID.saveState();
    renderPhone();
  }

  function renderPhoneGuideProgress() {
    const box = document.getElementById("phone-progress-box");
    const state = ctx.state;
    const phone = ctx.data && ctx.data.phone;
    if (!box || !state || !phone) return;
    const escapeHtml = SLID.escapeHtml;

    const chatEvIds = (phone.chats || []).map((c) => c.evidenceId).filter(Boolean);
    const noteEvIds = (phone.notes || []).map((n) => n.evidenceId).filter(Boolean);
    const chatsDone = chatEvIds.filter((id) => SLID.hasEvidence(id)).length;
    const notesDone = noteEvIds.filter((id) => SLID.hasEvidence(id)).length;
    const galDone = Boolean(phone.galleryEvidenceId && SLID.hasEvidence(phone.galleryEvidenceId));
    const smartDone = Boolean(phone.smartHome && phone.smartHome.evidenceId && SLID.hasEvidence(phone.smartHome.evidenceId));
    const relockLabel = (phone.deviceMeta && phone.deviceMeta.relockBtnLabel) || "🔒 Заблокувати екран";

    const items = [
      {
        label: "Доступ до пристрою",
        status: state.phonePasscodeUnlocked ? "🔓 Відкрито" : "🔒 Заблоковано",
        ok: state.phonePasscodeUnlocked
      },
      {
        label: "Повідомлення (збережено діалогів)",
        status: `${chatsDone} / ${chatEvIds.length}`,
        ok: chatsDone === chatEvIds.length
      },
      {
        label: "Фото (архів знімків)",
        status: galDone ? "✓" : "0 / 1",
        ok: galDone
      },
      ...(phone.smartHome
        ? [
            {
              label: "Дім (журнал пристроїв)",
              status: smartDone ? "✓" : "0 / 1",
              ok: smartDone
            }
          ]
        : []),
      {
        label: "Захищені нотатки",
        status: `${notesDone} / ${noteEvIds.length}`,
        ok: notesDone === noteEvIds.length
      }
    ];

    box.innerHTML =
      items
        .map(
          (it) =>
            `<div class="progress-item ${it.ok ? "ok" : ""}"><span>${escapeHtml(it.label)}</span><strong>${it.status}</strong></div>`
        )
        .join("") +
      (state.phonePasscodeUnlocked
        ? `<button id="relock-phone-btn" class="btn btn-secondary btn-sm phone-relock-btn" type="button">${escapeHtml(relockLabel)}</button>`
        : "");

    const relockBtn = box.querySelector("#relock-phone-btn");
    if (relockBtn) {
      relockBtn.addEventListener("click", lockPhone);
    }
  }

  SLID.views.phone = renderPhone;

  Object.assign(SLID, {
    IOS_ICONS,
    renderPhone,
    openLockPasscode,
    unlockPhone,
    lockPhone,
    renderPhoneLockScreen,
    renderPhonePasscodeScreen,
    handleLockPinKey,
    renderPhoneChats,
    toggleVoiceMessage,
    renderPhoneCalls,
    renderPhoneGallery,
    renderPhoneCalendar,
    renderPhoneSmartHome,
    renderPhoneNotes,
    handlePinKey,
    goPhoneHome,
    renderPhoneGuideProgress
  });
})((window.SLID = window.SLID || {}));
