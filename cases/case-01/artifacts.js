// ============================================================================
// СПРАВА № 01 «КВАРТИРА № 404» v4.0.0 — Візуальні прев’ю та Lightbox-артефакти
// ============================================================================

(function (SLID) {
  "use strict";

  const presentThumbs = {
    ev_chat_marko: `<img loading="lazy" decoding="async" src="assets/portrait-marko.jpg" alt="" class="present-thumb-img" />`,
    ev_chat_olena_sms: `<img loading="lazy" decoding="async" src="assets/portrait-olena.jpg" alt="" class="present-thumb-img" />`,
    ev_chat_daryna: `<img loading="lazy" decoding="async" src="assets/portrait-daryna.jpg" alt="" class="present-thumb-img" />`,
    ev_olena_alibi: `<img loading="lazy" decoding="async" src="assets/portrait-olena.jpg" alt="" class="present-thumb-img" />`,
    ev_dvr_log: `<img loading="lazy" decoding="async" src="assets/portrait-roman.jpg" alt="" class="present-thumb-img" />`,
    ev_traffic_cam: `<img loading="lazy" decoding="async" src="assets/portrait-roman.jpg" alt="" class="present-thumb-img" />`,
    ev_cctv_marko_in: `<img loading="lazy" decoding="async" src="assets/cctv-2140.jpg" alt="" class="present-thumb-img" />`,
    ev_cctv_roman_in: `<img loading="lazy" decoding="async" src="assets/cctv-2248.jpg" alt="" class="present-thumb-img" />`,
    ev_cctv_impostor: `<img loading="lazy" decoding="async" src="assets/cctv-0042.jpg" alt="" class="present-thumb-img" />`,
    ev_cctv_fake: `<img loading="lazy" decoding="async" src="assets/cctv-2214.jpg" alt="" class="present-thumb-img" />`,
    ev_gallery_clues: `<img loading="lazy" decoding="async" src="assets/photo-restaurant.jpg" alt="" class="present-thumb-img" />`
  };

  function renderPreview(ev) {
    switch (ev.id) {
      case "ev_box_note":
        return `
          <div class="ev-preview ev-prev-kraft">
            <div class="ev-prev-stamp">ПОСИЛКА · 18.11 · ПОДІЛ</div>
            <div class="ev-prev-quote">«Вона не поїхала у Варшаву. Поліція не дивилася в деталі…»</div>
            <div class="ev-prev-chips"><span>🔑 Ключі 404</span><span>📱 iPhone SE</span></div>
          </div>`;

      case "ev_police_report":
        return `
          <div class="ev-preview ev-prev-police">
            <div class="ev-prev-paper-head">НПУ · РАПОРТ № 404/11</div>
            <div class="ev-prev-police-stamp">ЗАКРИТО</div>
            <div class="ev-prev-paper-sub">Версія: від’їзд до Варшави о 00:42</div>
            <div class="ev-prev-paper-meta">Кравчук С.І. · 27.03.1994 · без авто</div>
          </div>`;

      case "ev_dossier_skhidnyi":
        return `
          <div class="ev-preview ev-prev-news">
            <div class="ev-prev-news-head">КИЇВСЬКИЙ ВІСНИК · 20 ЖОВТНЯ</div>
            <div class="ev-prev-news-title">Трагедія на ЖК «Східний» · Віктор Гнатюк</div>
            <div class="ev-prev-red-note">✏️ 19.10 — підробили датчики й стерли відео</div>
          </div>`;

      case "ev_usb_adapter":
        return `
          <div class="ev-preview ev-prev-term">
            <div class="ev-prev-term-line">[22:09:04] RM -RF /S_BACKUP/* (FORCE)</div>
            <div class="ev-prev-term-row">
              <span class="ev-prev-metal">🔌 USB-C «M.D.»</span>
              <span class="ev-prev-term-warn">UNSAFE_EJECT</span>
            </div>
          </div>`;

      case "ev_wine_glasses":
        return `
          <div class="ev-preview ev-prev-lab">
            <div class="ev-prev-lab-top"><span>ХІМІЧНИЙ ЕКСПРЕС-ТЕСТ</span><span class="ev-prev-alert-dot">● ПОЗИТИВНО</span></div>
            <div class="ev-prev-lab-bar"><span>Келих № 2 · вино + осад</span><strong>ЗОПІКЛОН</strong></div>
          </div>`;

      case "ev_pharmacy_receipt":
        return `
          <div class="ev-preview ev-prev-receipt">
            <div class="ev-prev-stub">
              <div class="stub-title">АПТЕКА «ФАРМАЦІЯ» № 12</div>
              <div class="stub-row"><span>14.11 · 18:40</span><strong>ZOP-7.5</strong></div>
              <div class="stub-sub">вул. Сагайдачного, 24 · ГОТІВКА</div>
            </div>
            <div class="ev-prev-side-tag">💍 Зламана<br/>сережка</div>
          </div>`;

      case "ev_torn_note":
        return `
          <div class="ev-preview ev-prev-threat">
            <div class="ev-prev-threat-quote">«Завтра о 10:00 оригінали мають бути в мене, інакше пошкодуєш, що взагалі влізла в цю історію.»</div>
            <div class="ev-prev-threat-mark">ТИСНЕННЯ: АТЛАНТ-БУД</div>
          </div>`;

      case "ev_orthosis_shoes":
        return `
          <div class="ev-preview ev-prev-receipt">
            <div class="ev-prev-stub">
              <div class="stub-title">АПТЕКА ДОБРОГО ДНЯ</div>
              <div class="stub-row"><span>13.11 · 15:05</span><strong>ОРТЕЗ (R)</strong></div>
              <div class="stub-sub">Картка *8841 · 1 420.00 грн</div>
            </div>
            <div class="ev-prev-side-tag">👟 37 р.<br/>удома</div>
          </div>`;

      case "ev_passport_home":
        return `
          <div class="ev-preview ev-prev-passport">
            <div class="ev-prev-pass-book">
              <div class="pass-top">УКРАЇНА · PASSPORT</div>
              <div class="pass-num">FH 409218</div>
              <div class="pass-sub">27.03.1994 · до 2031</div>
            </div>
            <div class="ev-prev-side-tag">🛏️ Лежить<br/>у спальні</div>
          </div>`;

      case "ev_blister_trash":
        return `
          <div class="ev-preview ev-prev-foil">
            <div class="ev-prev-foil-top">
              <span>БЛІСТЕР ZOP-7.5</span>
              <span class="foil-dots"><i></i><i></i> 2/2 ПОРОЖНІ</span>
            </div>
            <div class="ev-prev-foil-bar">
              <span>2 порожні чарунки · ZOP-7.5</span>
              <strong>🥄 Порошок на ложці</strong>
            </div>
          </div>`;

      case "ev_fridge_plans":
        return `
          <div class="ev-preview ev-prev-fridge">
            <div class="ev-prev-sticky-row">
              <span class="ev-sticky"><strong>14.11 · 21:40</strong><br/>розмова з М.</span>
              <span class="ev-sticky alt"><strong>15.11 · 10:00</strong><br/>текст Лєні</span>
            </div>
            <div class="ev-prev-fridge-foot">🛒 Свіжі продукти · чек 14.11 о 17:45</div>
          </div>`;

      case "ev_bathroom_meds":
        return `
          <div class="ev-preview ev-prev-meds">
            <div class="ev-prev-meds-head"><span>✚ ДОМАШНЯ АПТЕЧКА</span><span class="meds-ok">ОГЛЯД ШАФКИ</span></div>
            <div class="ev-prev-meds-items"><span>Ібупрофен</span><span>Бинт 13.11</span><span>Гель</span><span>Вітамін D</span></div>
          </div>`;

      case "ev_balcony_recorder":
        return `
          <div class="ev-preview ev-prev-recorder">
            <div class="ev-prev-rec-head"><span class="rec-led">● REC 14.11 · 16:40</span><span>ЛОДЖІЯ · АРХІВ</span></div>
            <div class="ev-prev-rec-quote">«Не вірте версії про втечу. О 21:40 прийде людина…»</div>
            <div class="ev-prev-rec-wave" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span></div>
          </div>`;

      case "ev_chat_marko":
        return `
          <div class="ev-preview ev-prev-chat">
            <img loading="lazy" decoding="async" src="assets/portrait-marko.jpg" alt="Марко Дорош" class="ev-prev-avatar" />
            <div class="ev-prev-chat-body">
              <div class="ev-prev-chat-name">Марко Дорош <span>13–14.11</span></div>
              <div class="ev-prev-bubble">«Прийду завтра о 21:40. Тільки нікому ні слова…»</div>
              <div class="ev-prev-voice-chip">🎙️ Голосове 0:15 · Паркінг · Осокорки</div>
            </div>
          </div>`;

      case "ev_chat_olena_sms":
        return `
          <div class="ev-preview ev-prev-chat">
            <img loading="lazy" decoding="async" src="assets/portrait-olena.jpg" alt="Олена Савченко" class="ev-prev-avatar" />
            <div class="ev-prev-chat-body">
              <div class="ev-prev-chat-name">Лєна (Редакція) <span>12–14.11</span></div>
              <div class="ev-prev-bubble">«Дай мені 48 годин, я тягну час і рятую редакцію.»</div>
              <div class="ev-prev-voice-chip">🎙️ Голосове 0:12 · Звертається «Лєна»</div>
            </div>
          </div>`;

      case "ev_chat_daryna":
        return `
          <div class="ev-preview ev-prev-chat">
            <img loading="lazy" decoding="async" src="assets/portrait-daryna.jpg" alt="Дарина Коваль" class="ev-prev-avatar" />
            <div class="ev-prev-chat-body">
              <div class="ev-prev-chat-name">Дарина (кв. 405) <span>5–14.11</span></div>
              <div class="ev-prev-bubble">«Запускаємо “План В”. Зайдеш о 22:25…»</div>
              <div class="ev-prev-voice-chip">🎙️ Голосове 0:12 · Запасний ключ</div>
            </div>
          </div>`;

      case "ev_smart_speaker":
        return `
          <div class="ev-preview ev-prev-iot">
            <div class="ev-prev-iot-row"><span>📶 Marko-iPhone</span><strong>21:41 → 22:12</strong></div>
            <div class="ev-prev-iot-row accent"><span>🔊 Marshall «Нічний джаз»</span><strong>22:16 · 75% Loop</strong></div>
            <div class="ev-prev-iot-row"><span>📱 Solomiya-Main</span><span>вихід 00:39</span></div>
          </div>`;

      case "ev_gallery_clues":
        return `
          <div class="ev-preview ev-prev-photo">
            <img loading="lazy" decoding="async" src="assets/photo-restaurant.jpg" alt="Знімок біля ресторану" class="ev-prev-bg-img" />
            <div class="ev-prev-photo-scrim"></div>
            <div class="ev-prev-photo-top"><span>🖼️ АРХІВ iPHONE</span><span>3 ЗНІМКИ</span></div>
            <div class="ev-prev-photo-chips"><span>🏥 Травма 13.11</span><span>📐 S-4827</span><span>🍽️ Прага</span></div>
          </div>`;

      case "ev_vault_1910":
        return `
          <div class="ev-preview ev-prev-vault">
            <div class="ev-prev-vault-top"><span>🔓 СЕЙФ РОЗШИФРОВАНО</span><span>PIN 1910</span></div>
            <div class="ev-prev-vault-title">«Східний: Особисте» — План В (22:25)</div>
            <div class="ev-prev-vault-sub">Дарина Гнатюк · сестра інженера · червоне пальто</div>
          </div>`;

      case "ev_vault_4827":
        return `
          <div class="ev-preview ev-prev-vault alert">
            <div class="ev-prev-vault-top"><span>⚠️ АРХІВ ДАТЧИКА S-4827</span><span>PIN 4827</span></div>
            <div class="ev-prev-vault-title">m.dorosh_sys · 14.8mm → 0.4mm</div>
            <div class="ev-prev-vault-sub">CAMERA_FLOOR_9 WIPED · Переказ $80,000</div>
          </div>`;

      case "ev_cctv_marko_in":
        return `
          <div class="ev-preview ev-prev-cctv">
            <img loading="lazy" decoding="async" src="assets/cctv-2140.jpg" alt="Камера 21:40" class="ev-prev-bg-img" />
            <div class="ev-prev-cctv-scan"></div>
            <div class="ev-prev-cctv-hud">
              <span class="cctv-rec">● REC 21:40:12</span>
              <span class="cctv-tag">ВХІД · 21:40</span>
            </div>
            <div class="ev-prev-cctv-foot">CAM_ENTRANCE_01 · Чоловік у чорній куртці</div>
          </div>`;

      case "ev_cctv_roman_in":
        return `
          <div class="ev-preview ev-prev-cctv">
            <img loading="lazy" decoding="async" src="assets/cctv-2248.jpg" alt="Камера 22:48" class="ev-prev-bg-img" />
            <div class="ev-prev-cctv-scan"></div>
            <div class="ev-prev-cctv-hud">
              <span class="cctv-rec">● REC 22:48:31</span>
              <span class="cctv-tag">ВХІД · 22:48</span>
            </div>
            <div class="ev-prev-cctv-foot">CAM_ENTRANCE_01 · Чоловік у темному пальті</div>
          </div>`;

      case "ev_cctv_impostor":
        return `
          <div class="ev-preview ev-prev-cctv">
            <img loading="lazy" decoding="async" src="assets/cctv-0042.jpg" alt="Камера 00:42" class="ev-prev-bg-img" />
            <div class="ev-prev-cctv-scan"></div>
            <div class="ev-prev-cctv-hud">
              <span class="cctv-rec">● REC 00:42:19</span>
              <span class="cctv-tag">ВИХІД · 00:42</span>
            </div>
            <div class="ev-prev-cctv-foot">CAM_ENTRANCE_01 · Червоне пальто, рівний крок</div>
          </div>`;

      case "ev_cctv_fake":
        return `
          <div class="ev-preview ev-prev-cctv">
            <img loading="lazy" decoding="async" src="assets/cctv-2214.jpg" alt="Камера 22:14" class="ev-prev-bg-img" />
            <div class="ev-prev-cctv-scan"></div>
            <div class="ev-prev-cctv-hud">
              <span class="cctv-rec danger">● REC 22:14:05</span>
              <span class="cctv-tag danger">СУХО · БЕЗ ЗНАКА</span>
            </div>
            <div class="ev-prev-cctv-foot">CAM_ENTRANCE_01 · Розбіжність із погодою</div>
          </div>`;

      case "ev_parking_log":
        return `
          <div class="ev-preview ev-prev-ledger">
            <div class="ev-prev-ledger-head">КПП ПІДЗЕМНОГО ПАРКІНГУ · 14–15.11</div>
            <div class="ev-prev-ledger-row"><span>21:36 В’ЇЗД</span><strong>Сірий седан · кв. 404</strong></div>
            <div class="ev-prev-ledger-row hot"><span>22:21 ВИЇЗД</span><strong>Сірий седан · кв. 404</strong></div>
          </div>`;

      case "ev_olena_alibi":
        return `
          <div class="ev-preview ev-prev-chat interro">
            <img loading="lazy" decoding="async" src="assets/portrait-olena.jpg" alt="Олена Савченко" class="ev-prev-avatar" />
            <div class="ev-prev-chat-body">
              <div class="ev-prev-chat-name">АЗС OKKO · Квитанція <span>15.11 · 00:28</span></div>
              <div class="ev-prev-bubble">42-й км Житомирської траси · оплата карткою</div>
              <div class="ev-prev-voice-chip ok">✓ Підтверджено чеком банку</div>
            </div>
          </div>`;

      case "ev_dvr_log":
        return `
          <div class="ev-preview ev-prev-chat interro">
            <img loading="lazy" decoding="async" src="assets/portrait-roman.jpg" alt="Роман Кривоніс" class="ev-prev-avatar" />
            <div class="ev-prev-chat-body">
              <div class="ev-prev-chat-name">Сервер камер ЖК <span>14.11 · 22:09:44</span></div>
              <div class="ev-prev-bubble mono">LOGIN contractor_net_04 → LOOP CAM_01</div>
              <div class="ev-prev-voice-chip warn">💻 Передав Роман Кривоніс</div>
            </div>
          </div>`;

      case "ev_traffic_cam":
        return `
          <div class="ev-preview ev-prev-chat interro">
            <img loading="lazy" decoding="async" src="assets/portrait-roman.jpg" alt="Роман Кривоніс" class="ev-prev-avatar" />
            <div class="ev-prev-chat-body">
              <div class="ev-prev-chat-name">«Безпечне місто» <span>14 / 15 / 17.11</span></div>
              <div class="ev-prev-bubble">22:44 Південний міст → Осокорки (повтор ×2)</div>
              <div class="ev-prev-voice-chip warn">🛣️ Повернення о 00:55 · 1 водій</div>
            </div>
          </div>`;

      default:
        return null;
    }
  }

  function renderCustomLightbox(ev) {
    if (ev.id === "ev_box_note") {
      return {
        artifactBody: `
          <div class="doc-artifact ev-sheet-parcel">
            <div class="parcel-label-top">
              <span>КУР’ЄРСЬКА ПОСИЛКА · БЕЗ ВІДПРАВНИКА</span>
              <span>18 ЛИСТОПАДА · ПОДІЛ (ГОТІВКА)</span>
            </div>
            <div class="parcel-contents">
              <div>🔑 Зв’язка ключів від кв. № 404</div>
              <div>📱 Резервний iPhone SE Соломії</div>
              <div>📝 Аркуш із друкованим текстом</div>
            </div>
            <blockquote class="parcel-quote">
              «Вона не поїхала у Варшаву. Поліція не дивилася в деталі. Перевір ніч 14 листопада з 21:00 до 01:30. Не довіряй нікому на слово.»
            </blockquote>
          </div>`,
        jumpBtn: null
      };
    }

    if (ev.id === "ev_police_report") {
      return {
        artifactBody: `
          <div class="police-dossier-sheet">
            <div class="police-sheet-head">
              <div>
                <div class="police-sheet-org">НАЦІОНАЛЬНА ПОЛІЦІЯ УКРАЇНИ · м. КИЇВ</div>
                <h2>Поліцейський рапорт № 404/11</h2>
              </div>
              <span class="police-closed-stamp">ПЕРЕВІРКУ ЗАКРИТО</span>
            </div>
            <div class="police-meta-grid">
              <div class="police-meta-item"><span>Особа</span><strong>Кравчук Соломія Ігорівна</strong></div>
              <div class="police-meta-item"><span>Дата народження</span><strong>27.03.1994 (31 рік)</strong></div>
              <div class="police-meta-item"><span>Статус перевірки</span><strong>Добровільний від’їзд (закрито за 48 год)</strong></div>
              <div class="police-meta-item"><span>Транспорт / адреса</span><strong>Без авто · ЖК «Берковецький Двір», кв. 404</strong></div>
            </div>
            <div class="police-facts-block">
              <div class="police-facts-label">ПІДСТАВИ ДЛЯ ЗАКРИТТЯ ПЕРЕВІРКИ (15 ЛИСТОПАДА):</div>
              <ul>
                <li><strong>00:42</strong> — камера під’їзду зафіксувала жінку в червоному пальті Соломії з дорожньою валізою, яка сіла в таксі до вокзалу.</li>
                <li><strong>01:18</strong> — з картки Соломії оплачено квиток «Київ — Варшава» (безконтактна оплата NFC через смартфон, PIN не вводився).</li>
                <li><strong>01:22</strong> — Олені Савченко надійшло SMS: <em>«Олено, я не витримала тиску. Купила квиток на Варшаву. Не шукай мене.»</em> Після цього телефон вимкнувся.</li>
              </ul>
            </div>
            <div class="police-verdict-line"><strong>Висновок слідчого:</strong> ознак кримінального правопорушення не встановлено. Справу закрито за 48 годин.</div>
          </div>`,
        jumpBtn: null
      };
    }

    if (ev.id === "ev_olena_alibi") {
      return {
        artifactBody: `
          <div class="doc-artifact doc-receipt">
            <div class="receipt-brand">АЗК «OKKO» № 042 · ЖИТОМИРСЬКА ТРАСА</div>
            <div class="receipt-sub">42-й км автодороги М-06 Київ — Чоп</div>
            <div class="receipt-line">--------------------------------</div>
            <div class="receipt-row"><span>Дата / час оплати:</span><span><strong>15.11 · 00:28:14</strong></span></div>
            <div class="receipt-row"><span>Пальне PULLS 95 (38.0 л):</span><span>2 356.00 ГРН</span></div>
            <div class="receipt-row"><span>Американо XL:</span><span>79.00 ГРН</span></div>
            <div class="receipt-row"><span>Оплата карткою:</span><span>САВЧЕНКО О. (PIN OK)</span></div>
            <div class="receipt-line">--------------------------------</div>
            <div class="receipt-foot">ПІДТВЕРДЖЕНО БАНКІВСЬКОЮ ВИПИСКОЮ · ФІЗИЧНО НЕ В КИЄВІ О 00:42</div>
          </div>`,
        jumpBtn: null
      };
    }

    if (ev.id === "ev_dvr_log") {
      return {
        artifactBody: `
          <div class="doc-artifact doc-terminal">
            <div class="doc-head">СЕРВЕР ВІДЕОНАГЛЯДУ ЖК «БЕРКОВЕЦЬКИЙ ДВІР» · AUDIT LOG</div>
            <pre>[14.11 · 22:09:41] REMOTE_SSH_AUTH: IP=185.220.xx.xx (VPN_EXIT)
[14.11 · 22:09:44] LOGIN_SUCCESS: user="contractor_net_04" (сервісний ключ підрядника)
[14.11 · 22:09:52] CMD: INJECT_ARCHIVE_STREAM(target=CAM_ENTRANCE_01, duration=30m)
[14.11 · 22:10:03] STATUS: STREAM_REPLACED · TIMESTAMP_OVERLAY=ON
[14.11 · 22:40:00] STATUS: LIVE_FEED_RESTORED</pre>
            <div class="clue-callout">💻 За свідченням Романа Кривоноса, систему відеонагляду цього ЖК два роки тому встановлювала ІТ-компанія Марка Дороша.</div>
          </div>`,
        jumpBtn: null
      };
    }

    if (ev.id === "ev_traffic_cam") {
      return {
        artifactBody: `
          <div class="doc-artifact doc-terminal">
            <div class="doc-head">СИСТЕМА «БЕЗПЕЧНЕ МІСТО» · ВИТЯГ РУХУ ТРАНСПОРТУ (СІРИЙ СЕДАН)</div>
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr><th>Дата і час</th><th>Камера / рубіж</th><th>Напрямок і примітка</th></tr>
                </thead>
                <tbody>
                  <tr><td><code>14.11 · 22:44</code></td><td>Південний міст (схід)</td><td>Рух на Лівий берег (після виїзду з паркінгу о 22:21)</td></tr>
                  <tr><td><code>14.11 · 22:57</code></td><td>вул. Центральна</td><td>З’їзд у бік дачного масиву <strong>Осокорки</strong> (далі камер немає)</td></tr>
                  <tr><td><code>15.11 · 00:55</code></td><td>Південний міст (захід)</td><td>Повернення до центру · у салоні лише водій</td></tr>
                  <tr><td><code>15.11 · 19:15–19:58</code></td><td>Південний міст ↔ Осокорки</td><td>Повторна вечірня поїздка (~40 хв на місці)</td></tr>
                  <tr><td><code>17.11 · 20:05–20:42</code></td><td>Південний міст ↔ Осокорки</td><td>Третя поїздка того самого авто (~40 хв на місці)</td></tr>
                </tbody>
              </table>
            </div>
          </div>`,
        jumpBtn: null
      };
    }

    return null;
  }

  SLID.registerCase("case-01", {
    artifacts: {
      presentThumbs,
      renderPreview,
      renderCustomLightbox
    }
  });
})((window.SLID = window.SLID || {}));
