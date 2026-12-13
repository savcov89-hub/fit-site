(() => {
  'use strict';

  const API_BASE = 'https://savtsov-pitanie-bot.savcov89.workers.dev';
  const VARIANT = window.RACION_VARIANT === '490' ? '490' : '1490';
  const PRICE = VARIANT === '490' ? 490 : 1490;

  let sessionId = localStorage.getItem('racion_sid');
  if (!sessionId) {
    sessionId = 's' + Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem('racion_sid', sessionId);
  }

  const firedEvents = new Set();

  function track(eventName, extra = {}, once = false, skipApi = false) {
    if (once) {
      if (firedEvents.has(eventName)) return;
      firedEvents.add(eventName);
    }
    try {
      if (typeof window.ym === 'function') {
        window.ym(113764360, 'reachGoal', `racion_${eventName}_${VARIANT}`);
        window.ym(113764360, 'reachGoal', `racion_${eventName}`);
      }
    } catch (_) {}
    try {
      if (typeof window.gtag === 'function') {
        window.gtag('event', `racion_${eventName}_${VARIANT}`, { value: PRICE, currency: 'RUB' });
      }
    } catch (_) {}

    if (skipApi) return;
    fetch(`${API_BASE}/api/v2/event`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ variant: VARIANT, event: eventName, session_id: sessionId, ...extra }),
      keepalive: true,
    }).catch(() => {});
  }

  // Track view once per tab session
  if (!sessionStorage.getItem('racion_viewed_' + VARIANT)) {
    sessionStorage.setItem('racion_viewed_' + VARIANT, '1');
    track('view', {}, true);
  }

  // Scroll depth map milestones (25 / 50 / 75 / 90%) -> Yandex Metrika + D1 funnel
  const scrollMilestones = [25, 50, 75, 90];
  let scrollTicking = false;
  function checkScrollDepth() {
    scrollTicking = false;
    const docH = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
    const pct = Math.min(100, Math.round((window.scrollY / docH) * 100));
    for (const m of scrollMilestones) {
      if (pct >= m) track(`scroll_${m}`, {}, true);
    }
  }
  window.addEventListener('scroll', () => {
    if (!scrollTicking) {
      scrollTicking = true;
      requestAnimationFrame(checkScrollDepth);
    }
  }, { passive: true });

  // Results carousel arrows & tap-to-zoom lightbox
  const resTrack = document.getElementById('resultsTrack');
  const resPrev = document.getElementById('resPrev');
  const resNext = document.getElementById('resNext');
  if (resTrack && resPrev && resNext) {
    const stepPx = () => Math.min(320, Math.round(resTrack.clientWidth * 0.85));
    resPrev.addEventListener('click', () => resTrack.scrollBy({ left: -stepPx(), behavior: 'smooth' }));
    resNext.addEventListener('click', () => resTrack.scrollBy({ left: stepPx(), behavior: 'smooth' }));
  }

  const lightbox = document.getElementById('resLightbox');
  const lightboxImg = document.getElementById('resLightboxImg');
  const lightboxClose = document.getElementById('resLightboxClose');
  function closeLightbox() {
    if (lightbox) lightbox.classList.remove('open');
  }
  if (lightbox && lightboxImg) {
    document.querySelectorAll('.res-card img').forEach((img) => {
      img.addEventListener('click', () => {
        lightboxImg.src = img.src;
        lightboxImg.alt = img.alt || 'Результат клиента';
        lightbox.classList.add('open');
      });
    });
    lightbox.addEventListener('click', (e) => {
      if (e.target === lightbox || e.target === lightboxClose) closeLightbox();
    });
    if (lightboxClose) lightboxClose.addEventListener('click', closeLightbox);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeLightbox();
    });
  }

  // Device color-scheme detection + site/PDF theme sync
  const lightMQ = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
  function getEffectiveTheme() {
    const manual = document.documentElement.dataset.theme;
    if (manual === 'light' || manual === 'dark') return manual;
    return lightMQ && lightMQ.matches ? 'light' : 'dark';
  }
  let userPickedPdfTheme = false;

  // Quiz state
  const state = {
    sex: 'female',
    trains: 'no',
    cook_mode: '2x',
    diet: 'standard',
    gluten_free: false,
    lactose_free: false,
    theme: getEffectiveTheme(),
    exclusions: new Set(),
  };

  function syncThemeUI(theme, syncPdf = true) {
    const toggleBtn = document.getElementById('themeToggle');
    if (toggleBtn) {
      toggleBtn.textContent = theme === 'light' ? '🌙' : '☀️';
      toggleBtn.setAttribute('aria-label', theme === 'light' ? 'Включить тёмную тему' : 'Включить светлую тему');
    }
    if (syncPdf && !userPickedPdfTheme) {
      state.theme = theme;
      const themeRow = document.querySelector('.seg-row[data-radio="theme"]');
      if (themeRow) {
        themeRow.querySelectorAll('.seg-btn').forEach((b) => {
          b.classList.toggle('active', b.dataset.val === theme);
        });
      }
    }
  }
  syncThemeUI(getEffectiveTheme(), true);

  const themeToggleBtn = document.getElementById('themeToggle');
  if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', () => {
      const next = getEffectiveTheme() === 'light' ? 'dark' : 'light';
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem('racion_site_theme', next); } catch (_) {}
      userPickedPdfTheme = false;
      syncThemeUI(next, true);
    });
  }
  if (lightMQ && typeof lightMQ.addEventListener === 'function') {
    lightMQ.addEventListener('change', (e) => {
      if (!document.documentElement.dataset.theme) {
        syncThemeUI(e.matches ? 'light' : 'dark', true);
      }
    });
  }

  let currentStep = 1;
  const totalSteps = 4;
  const steps = Array.from(document.querySelectorAll('.quiz-step'));
  const stepLabel = document.getElementById('quizStepLabel');
  const stepPct = document.getElementById('quizPct');
  const progressFill = document.getElementById('progressFill');
  const errorBox = document.getElementById('errorBox');
  const resultSec = document.getElementById('resultSec');
  const quizSec = document.getElementById('calc');

  function showError(msg) {
    if (!errorBox) return;
    errorBox.style.display = msg ? 'block' : 'none';
    errorBox.textContent = msg || '';
  }

  function goStep(n, shouldScroll = true) {
    currentStep = Math.max(1, Math.min(totalSteps, n));
    steps.forEach((el, idx) => el.classList.toggle('active', idx + 1 === currentStep));
    const pct = Math.round((currentStep / totalSteps) * 100);
    if (stepLabel) stepLabel.textContent = `Шаг ${currentStep} из ${totalSteps}`;
    if (stepPct) stepPct.textContent = `${pct}%`;
    if (progressFill) progressFill.style.width = `${pct}%`;
    showError('');
    track(`step_${currentStep}`, {}, true);
    if (shouldScroll && quizSec) {
      quizSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  // Hero & CTA start quiz triggers
  document.querySelectorAll('[data-start-quiz]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      track('quiz_start', {}, true);
      goStep(1, true);
    });
  });

  // Radio segmented buttons
  document.querySelectorAll('.seg-row').forEach((row) => {
    const key = row.dataset.radio;
    row.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        row.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state[key] = btn.dataset.val;
        if (key === 'theme') {
          userPickedPdfTheme = true;
          document.documentElement.dataset.theme = btn.dataset.val;
          try { localStorage.setItem('racion_site_theme', btn.dataset.val); } catch (_) {}
          syncThemeUI(btn.dataset.val, false);
        }
        if (key === 'sex') {
          const hipsField = document.getElementById('hipsField');
          if (hipsField) hipsField.style.display = state.sex === 'female' ? 'flex' : 'none';
          if (state.sex === 'male') {
            document.getElementById('weight_kg').placeholder = '90';
            document.getElementById('height_cm').placeholder = '180';
            document.getElementById('neck_cm').placeholder = '40';
            document.getElementById('waist_cm').placeholder = '96';
          } else {
            document.getElementById('weight_kg').placeholder = '74';
            document.getElementById('height_cm').placeholder = '166';
            document.getElementById('neck_cm').placeholder = '34';
            document.getElementById('waist_cm').placeholder = '84';
            document.getElementById('hips_cm').placeholder = '104';
          }
        }
      });
    });
  });

  // Chips (GF / LF / Exclusions)
  const chipGF = document.getElementById('chipGF');
  const chipLF = document.getElementById('chipLF');
  if (chipGF) {
    chipGF.addEventListener('click', () => {
      state.gluten_free = !state.gluten_free;
      chipGF.classList.toggle('diet-on', state.gluten_free);
    });
  }
  if (chipLF) {
    chipLF.addEventListener('click', () => {
      state.lactose_free = !state.lactose_free;
      chipLF.classList.toggle('diet-on', state.lactose_free);
    });
  }
  document.querySelectorAll('#exclusionsChips .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const tag = chip.dataset.excl;
      if (state.exclusions.has(tag)) {
        state.exclusions.delete(tag);
        chip.classList.remove('on');
      } else {
        state.exclusions.add(tag);
        chip.classList.add('on');
      }
    });
  });

  function collectProfile() {
    return {
      name: document.getElementById('name').value.trim() || 'Твой рацион',
      sex: state.sex,
      age: parseInt(document.getElementById('age').value, 10),
      weight_kg: parseFloat(String(document.getElementById('weight_kg').value).replace(',', '.')),
      height_cm: parseFloat(String(document.getElementById('height_cm').value).replace(',', '.')),
      neck_cm: parseFloat(String(document.getElementById('neck_cm').value).replace(',', '.')),
      waist_cm: parseFloat(String(document.getElementById('waist_cm').value).replace(',', '.')),
      hips_cm: state.sex === 'female' ? parseFloat(String(document.getElementById('hips_cm').value).replace(',', '.')) : null,
      activity: document.getElementById('activity').value,
      trains: state.trains === 'yes',
      cook_mode: state.cook_mode,
      diet: state.diet,
      gluten_free: state.gluten_free,
      lactose_free: state.lactose_free,
      exclusions: Array.from(state.exclusions),
      theme: state.theme,
      safety_confirmed: document.getElementById('safety_confirmed').checked,
    };
  }

  function validateStep(stepNum) {
    const p = collectProfile();
    const fail = (id, msg) => {
      const el = document.getElementById(id);
      if (el) el.focus();
      return msg;
    };
    if (stepNum === 1) {
      if (!(p.age >= 18 && p.age <= 75)) return fail('age', 'Укажи возраст от 18 до 75 лет.');
      if (!(p.weight_kg >= 40 && p.weight_kg <= 200)) return fail('weight_kg', 'Укажи вес от 40 до 200 кг.');
      if (!(p.height_cm >= 135 && p.height_cm <= 220)) return fail('height_cm', 'Укажи рост от 135 до 220 см.');
    }
    if (stepNum === 2) {
      if (!(p.neck_cm >= 25 && p.neck_cm <= 60)) return fail('neck_cm', 'Окружность шеи должна быть от 25 до 60 см.');
      if (!(p.waist_cm >= 50 && p.waist_cm <= 170)) return fail('waist_cm', 'Окружность талии должна быть от 50 до 170 см.');
      if (p.sex === 'male' && p.waist_cm <= p.neck_cm + 5) return fail('waist_cm', 'Талия должна быть больше шеи минимум на 5 см.');
      if (p.sex === 'female') {
        if (!(p.hips_cm >= 70 && p.hips_cm <= 175)) return fail('hips_cm', 'Укажи окружность бёдер от 70 до 175 см.');
        if (p.waist_cm + p.hips_cm <= p.neck_cm + 20) return fail('waist_cm', 'Перепроверь замеры талии, бёдер и шеи.');
      }
    }
    if (stepNum === 4 && !p.safety_confirmed) {
      return 'Подтверди отсутствие медицинских противопоказаний (18+, без беременности/ГВ/РПП/лечебных диет).';
    }
    return '';
  }

  // Next / Back buttons
  document.querySelectorAll('[data-next]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const err = validateStep(currentStep);
      if (err) return showError(err);
      goStep(currentStep + 1, true);
    });
  });
  document.querySelectorAll('[data-prev]').forEach((btn) => {
    btn.addEventListener('click', () => goStep(currentStep - 1, true));
  });

  const editQuizBtn = document.getElementById('editQuizBtn');
  if (editQuizBtn) {
    editQuizBtn.addEventListener('click', () => goStep(1, true));
  }

  // Render Day 1 result after quiz completion
  const slotNames = { breakfast: 'ЗАВТРАК', lunch: 'ОБЕД', dinner: 'УЖИН', snack: 'ПЕРЕКУС / ДЕСЕРТ' };

  function renderResult(data) {
    const t = data.targets;
    const s = data.summary;
    const w1 = data.week1;

    document.getElementById('outKcal').textContent = `${t.target_kcal} ккал`;
    document.getElementById('outMacros').textContent = `Еда ${t.meals_kcal} + сладкое ${t.treat_kcal} · Б ${t.protein_g} · Ж ${t.fat_g} · У ${t.carbs_g}`;
    document.getElementById('outBf').textContent = `${t.body_fat_pct}%`;
    document.getElementById('outLbm').textContent = `${t.body_fat_category} · Сухая масса ${t.lbm_kg} кг`;
    document.getElementById('outTreat').textContent = `до ${t.treat_kcal} ккал`;
    document.getElementById('outLoss').textContent = `−${t.loss_16w_min}…${t.loss_16w_max} кг`;
    document.getElementById('outPool').textContent = `${s.unique_weeks} уникальных недель · ${t.cook_mode_short}`;
    document.getElementById('bfPin').style.left = `${t.body_fat_scale_pos}%`;

    document.getElementById('previewMeals').innerHTML = w1.block1.meals
      .map((m) => {
        const media = m.image
          ? `<img src="/racion/assets/dishes/${m.image}" alt="${m.name}" loading="lazy" />`
          : `<div class="p-meal-ph">№${m.book_num}</div>`;
        const addonLine = m.addons && m.addons.length
          ? `<div style="font-size:11.5px;color:var(--ok-text);margin-top:3px">+ к приёму: ${m.addons.map((a) => `${a.name.split('(')[0].trim()} ${a.qty}`).join(', ')}</div>`
          : '';
        return `
          <div class="p-meal">
            ${media}
            <div class="p-meal-info">
              <div class="p-meal-slot">${slotNames[m.slot] || m.slot} · ${m.prep_label}</div>
              <div class="p-meal-name">${m.name}</div>
              <div class="p-meal-kcal"><b>${m.kcal} ккал</b> · Б ${m.protein} · Ж ${m.fat} · У ${m.carbs}</div>
              ${addonLine}
            </div>
          </div>`;
      })
      .join('');

    const dayTotalEl = document.getElementById('previewDayTotal');
    if (dayTotalEl && w1.block1 && w1.block1.totals) {
      const bt = w1.block1.totals;
      const mealsKcal = bt.meals_kcal || w1.block1.meals.reduce((acc, m) => acc + (m.kcal || 0), 0);
      dayTotalEl.innerHTML = `<b>Итого за 1-й день:</b> 4 блюда — <b>${mealsKcal} ккал</b> (Б ${bt.protein} · Ж ${bt.fat} · У ${bt.carbs}) + сладкое к чаю до <b>${t.treat_kcal} ккал</b> ≈ <b>${bt.total_kcal} ккал</b>.`;
    }

    const microSummary = document.getElementById('microSummary');
    if (microSummary) {
      microSummary.textContent = w1.no_supplements_badge
        ? '🧬 За 1-ю неделю (в среднем): 12/12 витаминов и минералов закрыто едой без БАДов (посмотреть)'
        : `🧬 За 1-ю неделю (в среднем): ${w1.micros_closed}/12 микроэлементов закрыто едой (посмотреть)`;
    }
    const cmap = { ok: 'var(--ok)', mid: 'var(--key)', low: 'var(--bad)' };
    document.getElementById('previewMicros').innerHTML = w1.micros
      .map((mc) => `
        <div class="m-cell">
          <div class="m-top"><span>${mc.short}</span><span style="color:${cmap[mc.status]}">${mc.pct}%</span></div>
          <div class="m-bar"><div style="width:${mc.bar_pct}%;background:${cmap[mc.status]}"></div></div>
        </div>`)
      .join('');

    const noteEl = document.getElementById('previewMicroNote');
    if (noteEl) {
      const baseNote = w1.micro_notes && w1.micro_notes.length
        ? w1.micro_notes[0]
        : 'Омега-3, Витамин D, магний, железо, кальций, клетчатка и йод закрываются обычными продуктами без БАДов.';
      noteEl.textContent = `Показано среднее за 7 дней 1-й недели (блюда разных дней дополняют друг друга). ${baseNote}`;
    }
  }

  // Step 4 Submit -> Calculate & Reveal Free Day 1 + Offer
  const form = document.getElementById('planForm');
  const calcBtn = document.getElementById('btnCalculate');
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = validateStep(4);
      if (err) return showError(err);

      showError('');
      const orig = calcBtn.textContent;
      calcBtn.disabled = true;
      calcBtn.textContent = 'Считаю твой рацион...';

      try {
        const res = await fetch(`${API_BASE}/api/v2/preview`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(collectProfile()),
        });
        const data = await res.json();
        if (!res.ok) {
          showError(data.error || 'Проверь введённые замеры.');
          return;
        }
        renderResult(data);
        track('calc', {}, true);
        if (resultSec) {
          resultSec.classList.add('show');
          const hb = document.getElementById('handoffBox');
          if (hb) hb.style.display = 'none';
          resultSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      } catch (_) {
        showError('Сервер расчёта временно недоступен — попробуй ещё раз.');
      } finally {
        calcBtn.disabled = false;
        calcBtn.textContent = orig;
      }
    });
  }

  // Final single button -> Save plan & hand off to Telegram bot (@savtsov_pitanie_bot)
  const claimBtn = document.getElementById('btnClaimBot');
  if (claimBtn) {
    claimBtn.addEventListener('click', async () => {
      const orig = claimBtn.textContent;
      claimBtn.disabled = true;
      claimBtn.textContent = 'Сохраняю твой рацион...';
      showError('');

      try {
        const res = await fetch(`${API_BASE}/api/v2/order`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            profile: collectProfile(),
            variant: VARIANT,
            session_id: sessionId,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          showError(data.error || 'Не удалось сохранить анкету.');
          return;
        }
        track('bot_click', { plan_id: data.plan_id }, true, true);

        const hb = document.getElementById('handoffBox');
        const tgLink = document.getElementById('btnOpenTgFallback');
        const codeSpan = document.getElementById('orderCodeSpan');
        if (codeSpan) codeSpan.textContent = data.plan_id;
        if (tgLink) {
          tgLink.href = data.bot_url;
          tgLink.textContent = '💬 Открыть Telegram-бот →';
        }
        if (hb) hb.style.display = 'block';

        // Direct seamless handoff to Telegram bot
        window.location.href = data.bot_url;
      } catch (_) {
        showError('Ошибка соединения — попробуй ещё раз.');
      } finally {
        claimBtn.disabled = false;
        claimBtn.textContent = orig;
      }
    });
  }
})();
