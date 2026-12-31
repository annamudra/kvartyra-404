// ============================================================================
// СПРАВА № 01 «КВАРТИРА № 404» v4.0.0 — Сюжетні правила, підводки та підказки
// ============================================================================

(function (SLID) {
  "use strict";

  // Міграція старих збережень (v1 та ранніх v2) без втрати прогресу
  function migrateState(merged, parsed, inferredSuspects) {
    if (inferredSuspects && merged.phonePasscodeUnlocked) {
      inferredSuspects.add("daryna");
    }
    if (
      (merged.collectedEvidence || []).includes("ev_chat_marko") ||
      (merged.openedChats || []).includes("chat_marko")
    ) {
      merged.markoAddressKnown = true;
    }
    if (merged.detectiveLocation === "surveillance") {
      merged.detectiveLocation = "apt_404";
    }
    // Прибираємо видалені експонати зі старих сейвів без втрати прогресу
    const removedEvidence = [
      "ev_blister_trash",
      "ev_pharmacy_receipt",
      "ev_smart_speaker",
      "ev_box_note",
      "ev_cctv_marko_in",
      "ev_cctv_roman_in",
      "ev_fridge_plans",
      "ev_bathroom_meds"
    ];
    const removedBoardLinks = ["link_zopiclone", "link_no_escape", "link_guest_drug"];
    if (merged.phoneView === "smarthome") {
      merged.phoneView = "home";
    }
    if (Array.isArray(merged.collectedEvidence)) {
      merged.collectedEvidence = merged.collectedEvidence.filter((id) => !removedEvidence.includes(id));
    }
    if (Array.isArray(merged.unseenEvidence)) {
      merged.unseenEvidence = merged.unseenEvidence.filter((id) => !removedEvidence.includes(id));
    }
    if (Array.isArray(merged.inspectedZones)) {
      merged.inspectedZones = merged.inspectedZones.filter((id) => id !== "sofa_cushion");
    }
    if (Array.isArray(merged.boardLinksFound)) {
      merged.boardLinksFound = merged.boardLinksFound.filter((id) => !removedBoardLinks.includes(id));
    }
    if (merged.presentedTo && typeof merged.presentedTo === "object") {
      for (const key of Object.keys(merged.presentedTo)) {
        if (Array.isArray(merged.presentedTo[key])) {
          merged.presentedTo[key] = merged.presentedTo[key].filter((id) => !removedEvidence.includes(id));
        }
      }
    }
  }

  function onEvidenceCollected(evId, ctx) {
    if (evId === "ev_chat_marko" && ctx.state) {
      ctx.state.markoAddressKnown = true;
    }
  }

  function onChatOpened(chat, ctx) {
    if (chat && chat.id === "chat_marko" && ctx.state && !ctx.state.markoAddressKnown) {
      ctx.state.markoAddressKnown = true;
      return true;
    }
    return false;
  }

  function resolveLocationAddress(loc, ctx) {
    const state = ctx.state;
    if (
      loc &&
      loc.id === "marko" &&
      state &&
      (state.markoAddressKnown || (state.openedChats || []).includes("chat_marko"))
    ) {
      return (loc.addressAfterEvidence && loc.addressAfterEvidence.ev_chat_marko) || loc.address;
    }
    return null;
  }

  function getInvestigationStyle(eventsList, total) {
    const ids = new Set((eventsList || []).map((e) => e.id));
    if (!eventsList || eventsList.length === 0) {
      return { label: "Тиха операція", icon: "🛡️", detail: "без єдиного витоку", tone: "success" };
    }
    if (total > 0 && eventsList.length >= total) {
      return { label: "Повний шторм", icon: "⚡", detail: `усі ${total} повороти справи`, tone: "amber" };
    }
    if (ids.has("ev_twist_marko_spooked")) {
      return { label: "На межі зриву", icon: "🚨", detail: "нічне перехоплення перед мостом", tone: "danger" };
    }
    if (ids.has("ev_twist_olena_scoop")) {
      return { label: "Гучний резонанс", icon: "📰", detail: "розкриття під тиском преси", tone: "amber" };
    }
    if (ids.has("ev_twist_daryna_exposed")) {
      return { label: "Ризикована гра", icon: "⚠️", detail: "ціною витоку інформації", tone: "danger" };
    }
    return { label: "Польова розвідка", icon: "📸", detail: "з ризикованою допомогою Дарини", tone: "amber" };
  }

  function onQuestionAsked(suspect, qid) {
    if (qid === "d_q1") {
      SLID.discoverSuspect("roman", "свідчення Дарини про чоловіка з «Атлант-Буд»");
    } else if (qid === "m_q3") {
      SLID.discoverSuspect("daryna", "згадка Марка про сусідку з кв. 405");
    }
  }

  function onEvidencePresented(suspect, evidenceId, match, ctx) {
    const state = ctx.state;
    if (suspect.id === "roman" && match && match.id === "r_b1") {
      SLID.discoverSuspect("daryna", "свідчення Кривоноса про сусідку з кв. 405");
    }
    if (suspect.id === "daryna" && match && match.id === "d_b1") {
      SLID.discoverSuspect("roman", "свідчення Дарини про чоловіка з «Атлант-Буду»");
    }
    if (suspect.id === "daryna" && match && match.id === "d_b2") {
      SLID.discoverSuspect("roman", "згадка Дарини про Романа Кривоноса");
    }
    if (
      suspect.id === "marko" &&
      match &&
      match.id === "m_b2" &&
      !state.brokenConfrontations["m_b3"] &&
      evidenceId === "ev_wine_glasses"
    ) {
      SLID.discoverSuspect("daryna", "згадка Марка про сусідку з кв. 405");
    }
    if (suspect.id === "olena" && evidenceId === "ev_dvr_log") {
      SLID.discoverSuspect("marko", `згадка компанії з кібербезпеки на Подолі (${suspect.name})`);
    }
  }

  function buildDetectivePresentLine(suspect, ev, formal, ctx) {
    const state = ctx.state;
    const cleanTitle = ev.title.replace(/[.!?]+$/, "");
    const knowsOlenaNightSms =
      SLID.hasEvidence("ev_police_report") || Boolean(state.askedQuestions && state.askedQuestions.o_q1);

    const customFormal = {
      ev_police_report: "Ось поліцейський рапорт: за офіційною версією Соломія сама поїхала у Варшаву о 00:42. Ви справді в це вірите?",
      ev_dossier_skhidnyi: "У квартирі Соломії лежала папка по ЖК «Східний» і загибелі інженера Гнатюка. Як ви це прокоментуєте?",
      ev_usb_adapter: "Системний журнал ноутбука Соломії показав, що 14 листопада о 22:09:04 з нього видалили папку S_BACKUP і від’єднали зовнішній носій. Вам це про щось говорить?",
      ev_wine_glasses: "У недопитому келиху вина у вітальні Соломії виявили снодійне — зопіклон. Що ви про це думаєте?",
      ev_torn_note:
        suspect.id === "roman"
          ? "Ви казали, що просто заїхали поговорити й поїхали ні з чим — а в передпокої 404-ї біля порога лежала просунута під двері рукописна погроза на бланку «Атлант-Буду». Прокоментуєте?"
          : "У передпокої квартири № 404 біля порога знайшлася просунута під двері записка з погрозою на бланку «Атлант-Буду». Що скажете?",
      ev_orthosis_shoes: "Соломія 13 листопада купила жорсткий ортез на праву ногу, але він залишився в передпокої. Як вона могла кудись поїхати без нього?",
      ev_passport_home: "Закордонний паспорт Соломії залишився вдома у спальні. Як вона могла виїхати до Варшави без паспорта?",
      ev_balcony_recorder: "На лоджії під пледом знайшли заховану коробку з паперовим дублікатом матеріалів по «Східному». Що скажете?",
      ev_chat_marko: "Я бачила листування Соломії з Марком: 14 листопада о 21:40 вони домовилися зустрітися в неї, а її пропуск у паркінг лишився в нього. Вам щось про це відомо?",
      ev_chat_olena_sms:
        suspect.id === "olena"
          ? knowsOlenaNightSms
            ? "У всіх чатах Соломія називала вас «Лєна», а в нічному SMS о 01:22 раптом написала офіційне «Олено». Вас це не насторожило?"
            : "Я переглянула ваше листування із Соломією за 12–14 листопада: ви просили відкласти статтю, а вона скрізь називала вас «Лєна». Що саме вона написала вам уночі?"
          : knowsOlenaNightSms
          ? "Я переглянула листування Соломії з Оленою: вони сперечалися про статтю, але зверталася вона до неї завжди «Лєна», а не «Олено»."
          : "Я переглянула листування Соломії з Оленою за 12–14 листопада: вони гостро сперечалися через статтю про «Атлант-Буд». Що ви про це знаєте?",
      ev_chat_daryna: "У листуванні з сусідкою з 405-ї Соломія активувала якийсь «План В» на 22:25. Ви знаєте, про що йдеться?",
      ev_gallery_clues:
        suspect.id === "olena"
          ? "У галереї Соломії є вечірнє фото від 11 листопада: ви сидите біля ресторану з юристом «Атлант-Буду». Як ви це поясните?"
          : "У галереї Соломії знайшлися довідка з травмпункту, креслення датчика S-4827 і фото Олени з юристом «Атлант-Буду». Що скажете?",
      ev_vault_1910: "Я розшифрувала захищену нотатку Соломії: сусідка Дарина виявилася сестрою загиблого інженера Гнатюка, і вони готували «План В».",
      ev_vault_4827: "Я розшифрувала серверний лог датчика S-4827: 19 жовтня під логіном m.dorosh_sys підробили показники й стерли відео за $80 000.",
      ev_cctv_impostor:
        state.brokenConfrontations["o_b2"] || state.brokenConfrontations["d_b2"] || state.boardLinksFound.includes("link_impostor")
          ? "Подивіться ще раз на кадр під’їзду о 00:42: жінка в червоному пальті Соломії з капюшоном і валізою виходить швидким рівним кроком. Що тепер скажете?"
          : "Подивіться на цей кадр під’їзду о 00:42: жінка в червоному пальті з капюшоном і валізою виходить на вулицю. Це Соломія — ви впізнаєте її одяг і речі?",
      ev_cctv_fake: "Подивіться на кадр о 22:14: у ту ніч лила злива й у холі стояв жовтий знак, а тут сухо й підлога порожня. Як ви це поясните?",
      ev_parking_log: "Ось журнал шлагбаума: о 21:36 за перепусткою кв. 404 заїхав сірий седан, о 22:21 виїхав, а о 22:45 заїхав чорний Land Cruiser.",
      ev_olena_alibi:
        suspect.id === "olena"
          ? "Ось ваша квитанція з OKKO на Житомирській трасі о 00:28. Це остаточно знімає питання по кадру 00:42?"
          : "У мене є банківський чек Олени Савченко з АЗС на 42-му км Житомирської траси о 00:28. Вона фізично не могла бути під під’їздом о 00:42.",
      ev_dvr_log:
        suspect.id === "roman"
          ? "Повернімося до журналу камер ЖК, який ви дістали: віддалений вхід о 22:09 під логіном contractor_net_04. Хто саме мав доступ?"
          : "Ось журнал сервера камер ЖК: о 22:09 хтось віддалено зайшов під сервісним логіном contractor_net_04 (підрядник із кібербезпеки на Подолі) і підмінив запис під’їзду.",
      ev_traffic_cam:
        suspect.id === "roman"
          ? "Щодо витягу «Безпечного міста», який ви дістали: сірий седан о 22:44 пішов через Південний міст на Осокорки, а потім ще двічі повертався."
          : "Камери «Безпечного міста» зафіксували той сірий седан о 22:44 на Південному мосту в бік Осокорків, а потім ще 15 і 17 листопада ввечері."
    };

    const customInformal = {
      ev_police_report: "Ось поліцейський рапорт: офіційно Соломія сама поїхала у Варшаву о 00:42. Ти справді в це віриш?",
      ev_dossier_skhidnyi: "У квартирі Соломії лежала папка по ЖК «Східний» і смерті інженера Гнатюка. Що ти про це знаєш?",
      ev_usb_adapter: "Системний журнал ноутбука Соломії зафіксував, що 14 листопада о 22:09:04 з нього видалили папку S_BACKUP і від’єднали зовнішній носій. Що ти про це скажеш?",
      ev_wine_glasses: "У недопитому келиху вина у вітальні Соломії виявили зопіклон — сильне снодійне. Як ти це поясниш?",
      ev_torn_note: "У передпокої 404-ї біля порога лежала просунута під двері записка з погрозою на бланку «Атлант-Буду». Бачиш?",
      ev_orthosis_shoes: "Соломія 13 листопада купила жорсткий ортез на праву ногу, але він лишився в передпокої. Як вона могла кудись поїхати без нього?",
      ev_passport_home: "Закордонний паспорт Соломії залишився вдома у спальні. Як вона могла виїхати до Варшави без паспорта?",
      ev_balcony_recorder: "На лоджії під пледом знайшли заховану коробку з паперовим дублікатом матеріалів по «Східному». Що скажеш?",
      ev_chat_marko:
        suspect.id === "marko"
          ? "Я прочитала ваш чат: ти не просто «зайшов поговорити про Атлант-Буд» — Соломія прямо питала, чи ти сам замішаний у «Східному», ти вимагав нікому не казати про візит, а о 21:34 вона ще й нагадала тобі про свій брелок від паркінгу."
          : "У листуванні Соломії з Марком є зустріч 14 листопада о 21:40 і згадка, що її пропуск у паркінг лишився в нього.",
      ev_chat_olena_sms: knowsOlenaNightSms
        ? "Я бачила листування Соломії з Оленою: вони сперечалися через статтю, але зверталася Соломія до неї завжди «Лєна», а не «Олено»."
        : "Я бачила листування Соломії з Оленою за 12–14 листопада: вони гостро сперечалися через статтю про «Атлант-Буд». Що ти про це скажеш?",
      ev_chat_daryna:
        suspect.id === "daryna"
          ? "Я прочитала ваш чат із Соломією: 14 листопада о 17:10 ви запустили «План В» і домовилися на 22:25. Розповідай."
          : "У чаті Соломії з сусідкою з 405-ї вони 14 листопада домовилися про якийсь «План В» на 22:25. Ти чув про це?",
      ev_gallery_clues: "У галереї Соломії знайшлися довідка з травмпункту, креслення датчика S-4827 і фото Олени з юристом «Атлант-Буду». Що скажеш?",
      ev_vault_1910:
        suspect.id === "daryna"
          ? "Я розшифрувала захищену нотатку Соломії про «План В» і твоє справжнє прізвище — Гнатюк. Досить ховатися, Дарино."
          : "У захищеній нотатці Соломії написано, що сусідка Дарина — сестра загиблого інженера Гнатюка, і вони готували «План В».",
      ev_vault_4827:
        suspect.id === "marko"
          ? "Подивись на цей серверний лог датчика S-4827: 19 жовтня під твоїм логіном m.dorosh_sys підробили показники й стерли відео за $80 000."
          : "Я розшифрувала серверний лог датчика S-4827: 19 жовтня під логіном m.dorosh_sys Марко підробив показники й стер відео за $80 000.",
      ev_cctv_impostor:
        state.brokenConfrontations["o_b2"] || state.brokenConfrontations["d_b2"] || state.boardLinksFound.includes("link_impostor")
          ? "Подивись ще раз на кадр під’їзду о 00:42: жінка в червоному пальті Соломії з капюшоном і валізою виходить швидким рівним кроком. Що тепер скажеш?"
          : "Подивись на цей кадр під’їзду о 00:42: жінка в червоному пальті з капюшоном і валізою виходить із під’їзду. Це Соломія — ти впізнаєш її одяг і речі?",
      ev_cctv_fake: "Подивись на кадр о 22:14: у ту ніч лила злива й у холі стояв жовтий знак, а тут сухо й порожньо. Як ти це поясниш?",
      ev_parking_log: "Ось журнал шлагбаума: о 21:36 за перепусткою кв. 404 заїхав сірий седан, а о 22:21 виїхав. Що ти на це скажеш?",
      ev_olena_alibi: "Олена Савченко о 00:28 заправлялася на 42-му км Житомирської траси — вона не могла бути під під’їздом о 00:42.",
      ev_dvr_log: "Ось журнал сервера камер ЖК: о 22:09 хтось віддалено зайшов під сервісним логіном contractor_net_04 (підрядник із кібербезпеки на Подолі) і підмінив відео під’їзду.",
      ev_traffic_cam: "Камери «Безпечного міста» зафіксували сірий седан о 22:44 на Південному мосту в бік Осокорків, а потім ще двічі — 15 і 17 листопада ввечері."
    };

    const map = formal ? customFormal : customInformal;
    if (map[ev.id]) return map[ev.id];
    return formal
      ? `Подивіться на це: «${cleanTitle}». Як ви можете це прокоментувати?`
      : `Подивись на це: «${cleanTitle}». Як ти це поясниш?`;
  }

  // Розумна безспойлерна підказка Справи № 01 (збережено всі антиспойлерні правки Кроку 1)
  function getDynamicHint(ctx) {
    const state = ctx.state;
    const DATA = ctx.data;
    const hasEvidence = SLID.hasEvidence;
    const isSuspectDiscovered = SLID.isSuspectDiscovered;

    if (state.activeTab === "phone" && !state.phonePasscodeUnlocked) {
      return {
        title: "Як розблокувати резервний iPhone?",
        text: "Зазирни у «🛏️ Спальню» квартири № 404: у блокноті на книжковій полиці зберігся старий стікер із підказкою щодо коду від старого iPhone, а точну дату народження знайдеш у її закордонному паспорті в тумбочці або в «Поліцейському рапорті № 404/11» на столі в офісі детектива (формат ДДММ)."
      };
    }
    const allZones = SLID.getAllApartmentHotspots();
    const keyZones = allZones.filter((z) => Boolean(z.evidenceId || z.passcodeHint));
    const inspectedKeyCount = keyZones.filter((z) => state.inspectedZones.includes(z.id)).length;
    if (inspectedKeyCount < keyZones.length) {
      const unfinished = SLID.getApartmentRooms()
        .filter((r) =>
          r.hotspots.some(
            (z) => Boolean(z.evidenceId || z.passcodeHint) && !state.inspectedZones.includes(z.id)
          )
        )
        .map((r) => `${r.icon} ${r.name}`);
      return {
        title: "Оглянь усі кімнати квартири № 404",
        text: `Оглянуто ${inspectedKeyCount} із ${keyZones.length} ключових точок у квартирі. Неперевірені місця ще є в кімнатах: ${unfinished.join(", ")}. Якщо знадобиться допомога, скористайся кнопкою «🔦 Ліхтарик» у потрібній кімнаті.`
      };
    }
    if (!state.phonePasscodeUnlocked) {
      return {
        title: "Розблокуй резервний iPhone Соломії",
        text: "Зайди в «🕵️ Офіс детектива» на карті Києва та візьми зі столу резервний iPhone. Згадай старий стікер із блокнота на книжковій полиці у спальні: код допуску складається з дня і місяця народження Соломії (ДДММ), які є в її закордонному паспорті та «Поліцейському рапорті № 404/11» на столі в офісі."
      };
    }
    if (!hasEvidence("ev_chat_marko") || !hasEvidence("ev_chat_olena_sms") || !hasEvidence("ev_chat_daryna")) {
      return {
        title: "Уважно перечитай Повідомлення й прослухай голосові",
        text: "У «🕵️ Офісі детектива» візьми зі столу резервний iPhone → «Повідомлення» і зафіксуй ключові листування. Зверни увагу на дрібні деталі: адреси, перепустки та стиль звертання Соломії."
      };
    }
    if (!hasEvidence("ev_gallery_clues")) {
      return {
        title: "Зазирни в «Фото» на iPhone",
        text: "У резервному iPhone є не лише переписки: у додатку «Фото» зберігаються документи, технічне креслення й важливий вечірній знімок."
      };
    }
    if (!hasEvidence("ev_vault_1910")) {
      return {
        title: "Розблокуй першу захищену нотатку в iPhone",
        text: "У додатку «Нотатки» є замкнений файл про ЖК «Східний». Пароль складається з 4 цифр дати трагедії (ДДММ): знайдеш її в додатку «Календар» на цьому ж iPhone або на газетній вирізці на столі у квартирі."
      };
    }
    if (!hasEvidence("ev_vault_4827")) {
      return {
        title: "Розблокуй другу захищену нотатку в iPhone",
        text: "Для файлу «Телеметрія_Оригінал» у «Нотатках» потрібен 4-значний номер аварійного датчика фундаменту. Відкрий «Фото» на iPhone й збільш технічне креслення."
      };
    }
    if (!hasEvidence("ev_cctv_impostor")) {
      return {
        title: "Зафіксуй кадр виходу о 00:42",
        text: "Відкрий точку «📹 Камери ЖК» на карті Києва, вибери кадр 00:42 і клікни прямо по фігурі в червоному пальті, щоб додати запис до справи."
      };
    }
    if (!hasEvidence("ev_cctv_fake") || !hasEvidence("ev_parking_log")) {
      return {
        title: "Порівняй кадри під’їзду поруч",
        text: "У точці «📹 Камери ЖК» на карті натисни «⚖️ Порівняти 2 кадри поруч» і постав 21:40 та 22:14 (або 22:48). Потім повернися на кадр 22:14 і клікни прямо по аномалії на зображенні, а також зафіксуй дані шлагбаума."
      };
    }
    if (!hasEvidence("ev_olena_alibi")) {
      if (isSuspectDiscovered("olena")) {
        return {
          title: "Звір деталі ночі з Оленою Савченко",
          text: "Відкрий допит Олени й пред’яви їй факти, що суперечать версії про від’їзд: залишений удома ортез, закордонний паспорт або нестиковку стилю прощального SMS."
        };
      }
      return {
        title: "Звір деталі ночі з відкритими контактами",
        text: "Дочитай матеріали у квартирі № 404, офісі та резервному iPhone і звір знайдені факти (ортез, паспорт, стиль прощального SMS) із тими, хто вже доступний для розмови на карті."
      };
    }
    if (!hasEvidence("ev_dvr_log")) {
      if (isSuspectDiscovered("roman")) {
        if (!state.brokenConfrontations["r_b1"]) {
          return {
            title: "Притисни Романа Кривоноса фактами",
            text: "Кривоніс визнає лише короткий візит пізно ввечері й ховається за версією поліції про втечу. Пред’яви йому записку-погрозу з-під дверей або доказ, що втеча Соломії фальшива (ортез, паспорт, зопіклон у келиху чи сухий кадр 22:14)."
          };
        }
        return {
          title: "Розпитай Романа Кривоноса про сервер камер ЖК",
          text: "Ти вже знаєш про аномалію на кадрі 22:14, а в Кривоноса є зв’язки в цьому ЖК — постав йому нове запитання про технічний журнал камер."
        };
      }
      return {
        title: "Знайди зачіпку про події біля під’їзду",
        text: "Перевір, чи всі нотатки та документи у квартирі, офісі й iPhone вже зафіксовано, або покажи кадр із під’їзду та записи проїзду тим фігурантам, які вже відкриті на карті."
      };
    }
    if (!hasEvidence("ev_traffic_cam")) {
      if (isSuspectDiscovered("roman")) {
        return {
          title: "Простеж маршрут автомобіля після 22:21",
          text: "Після розмови про технічний слід на камері у Романа Кривоноса відкрилася нова тема. Повернися до його допиту й розпитай про дорожні камери «Безпечного міста»."
        };
      }
      return {
        title: "Опрацюй технічні записи зі справи",
        text: "Переглянь свіжі докази про пересування біля ЖК, дочитай документи в офісі й iPhone та поговори з тими, хто вже відкритий на карті."
      };
    }
    if (!state.brokenConfrontations["d_b2"]) {
      if (isSuspectDiscovered("daryna")) {
        return {
          title: "Поклади на стіл Дарині розшифровану нотатку",
          text: "Перейди до допиту Дарини Коваль і пред’яви їй розшифровану особисту нотатку з резервного iPhone. На тебе чекає важлива розмова."
        };
      }
      return {
        title: "Дочитай матеріали в резервному iPhone",
        text: "Перевір листування, фото та захищені нотатки в резервному iPhone або покажи вже знайдені кадри з під’їзду тим фігурантам, які вже відкриті на карті."
      };
    }
    if (!state.brokenConfrontations["m_b3"]) {
      if (isSuspectDiscovered("marko")) {
        return {
          title: "Останній допит перед вердиктом",
          text: "Збери все докупи й поклади Марку Дорошу на стіл один із вагомих доказів: аномалію на кадрі 22:14, журнал камер ЖК, витяг дорожніх камер або розшифрований лог датчика."
        };
      }
      return {
        title: "Знайди останнього фігуранта справи",
        text: "Перевір листування, фото й захищену телеметрію в iPhone, а також обговори кадри під’їзду та розбіжності в часі з тими, хто вже відкритий на карті."
      };
    }
    if (state.boardLinksFound.length < DATA.board.links.length) {
      return {
        title: "З’єднай червоні нитки на Дошці зв’язків",
        text: `Усі головні докази вже зібрано! Натисни «🧵 Дошка» вгорі (${state.boardLinksFound.length}/${DATA.board.links.length}) і поєднай парні факти, щоб закріпити повну картину перед вердиктом.`
      };
    }
    return {
      title: "Усі ключові докази й нитки зібрано!",
      text: "Перевір «Хронологію ночі» й сміливо переходь у «⚖️ Фінальний вердикт»!"
    };
  }

  SLID.registerCase("case-01", {
    rules: {
      migrateState,
      onEvidenceCollected,
      onChatOpened,
      resolveLocationAddress,
      getInvestigationStyle,
      onQuestionAsked,
      onEvidencePresented,
      buildDetectivePresentLine,
      getDynamicHint
    }
  });
})((window.SLID = window.SLID || {}));
