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

  // Device color-scheme detection
  const lightMQ = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
  function getEffectiveTheme() {
    const manual = document.documentElement.dataset.theme;
    if (manual === 'light' || manual === 'dark') return manual;
    return lightMQ && lightMQ.matches ? 'light' : 'dark';
  }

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

  function syncThemeUI(theme) {
    const toggleBtn = document.getElementById('themeToggle');
    if (toggleBtn) {
      toggleBtn.textContent = theme === 'light' ? '🌙' : '☀️';
      toggleBtn.setAttribute('aria-label', theme === 'light' ? 'Включить тёмную тему' : 'Включить светлую тему');
    }
    state.theme = theme;
  }
  syncThemeUI(getEffectiveTheme());

  const themeToggleBtn = document.getElementById('themeToggle');
  if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', () => {
      const next = getEffectiveTheme() === 'light' ? 'dark' : 'light';
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem('racion_site_theme', next); } catch (_) {}
      syncThemeUI(next);
    });
  }
  if (lightMQ && typeof lightMQ.addEventListener === 'function') {
    lightMQ.addEventListener('change', (e) => {
      if (!document.documentElement.dataset.theme) {
        syncThemeUI(e.matches ? 'light' : 'dark');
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

  function setSex(val) {
    state.sex = val === 'male' ? 'male' : 'female';
    const sexRow = document.querySelector('.seg-row[data-radio="sex"]');
    if (sexRow) {
      sexRow.querySelectorAll('.seg-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.val === state.sex);
      });
    }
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

  // Hero & CTA start quiz triggers
  document.querySelectorAll('[data-start-quiz]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      track('quiz_start', {}, true);
      goStep(1, true);
    });
  });

  // Hero quick-start sex buttons (foot-in-the-door)
  document.querySelectorAll('[data-quick-sex]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setSex(btn.dataset.quickSex);
      track('quiz_start', { quick_sex: state.sex }, true);
      goStep(1, true);
      const panel = document.getElementById('planForm');
      if (panel) {
        panel.classList.add('quiz-flash');
        setTimeout(() => panel.classList.remove('quiz-flash'), 900);
      }
      const ageEl = document.getElementById('age');
      if (ageEl) setTimeout(() => ageEl.focus({ preventScroll: true }), 420);
    });
  });

  // Sticky bottom CTA visibility (shown after Hero, hidden on Quiz & Result)
  const stickyCta = document.getElementById('stickyCta');
  const heroSec = document.getElementById('top');
  if (stickyCta && heroSec && quizSec && 'IntersectionObserver' in window) {
    let heroVisible = true;
    let quizVisible = false;
    let resultVisible = false;

    const updateSticky = () => {
      const resultShown = resultSec && resultSec.classList.contains('show');
      const shouldShow = !heroVisible && !quizVisible && !(resultShown && resultVisible);
      stickyCta.classList.toggle('visible', shouldShow);
      stickyCta.setAttribute('aria-hidden', shouldShow ? 'false' : 'true');
    };

    const obs = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.target === heroSec) heroVisible = entry.isIntersecting;
        if (entry.target === quizSec) quizVisible = entry.isIntersecting;
        if (entry.target === resultSec) resultVisible = entry.isIntersecting;
      });
      updateSticky();
    }, { threshold: 0.08 });

    obs.observe(heroSec);
    obs.observe(quizSec);
    if (resultSec) obs.observe(resultSec);
  }

  // Radio segmented buttons
  document.querySelectorAll('.seg-row').forEach((row) => {
    const key = row.dataset.radio;
    row.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (key === 'sex') {
          setSex(btn.dataset.val);
          return;
        }
        row.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state[key] = btn.dataset.val;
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
    const nameEl = document.getElementById('name');
    return {
      name: nameEl ? nameEl.value.trim() : '',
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
      theme: state.theme || getEffectiveTheme(),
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
      return 'Подтверди, что тебе 18+, нет противопоказаний и ты соглашаешься на обработку данных.';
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
    editQuizBtn.addEventListener('click', () => {
      if (resultSec) resultSec.classList.remove('show');
      goStep(1, true);
    });
  }

  // Tape-less anthropometric estimator for Step 2
  const estTapeBtn = document.getElementById('btnEstimateTape');
  const estTapeNote = document.getElementById('estTapeNote');
  if (estTapeBtn) {
    estTapeBtn.addEventListener('click', () => {
      const p = collectProfile();
      const age = Number.isFinite(p.age) ? p.age : 32;
      const w = Number.isFinite(p.weight_kg) ? p.weight_kg : (state.sex === 'male' ? 86 : 72);
      const h = Number.isFinite(p.height_cm) ? p.height_cm : (state.sex === 'male' ? 178 : 166);
      const bmi = w / ((h / 100) ** 2);
      const clampVal = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
      const r05 = (v) => Math.round(v * 2) / 2;

      if (state.sex === 'male') {
        const estBf = clampVal(1.2 * bmi + 0.23 * age - 16.2, 12, 42);
        const neck = r05(clampVal(33 + (bmi - 20) * 0.52 + (h - 175) * 0.08, 33, 47));
        const denom = 495 / (estBf + 450);
        const diff = 10 ** ((1.0324 + 0.15456 * Math.log10(h) - denom) / 0.19077);
        const waist = r05(clampVal(neck + diff, Math.max(66, neck + 10), 155));
        document.getElementById('neck_cm').value = String(neck);
        document.getElementById('waist_cm').value = String(waist);
      } else {
        const estBf = clampVal(1.2 * bmi + 0.23 * age - 5.4, 19, 48);
        const neck = r05(clampVal(29.5 + (bmi - 20) * 0.34 + (h - 165) * 0.05, 28.5, 41));
        const denom = 495 / (estBf + 450);
        const whSum = neck + (10 ** ((1.29579 + 0.221 * Math.log10(h) - denom) / 0.35004));
        const waist = r05(clampVal(whSum * 0.445, 58, 142));
        const hips = r05(clampVal(whSum - waist, Math.max(82, waist + 12), 165));
        document.getElementById('neck_cm').value = String(neck);
        document.getElementById('waist_cm').value = String(waist);
        document.getElementById('hips_cm').value = String(hips);
      }
      showError('');
      if (estTapeNote) estTapeNote.classList.add('show');
      track('tape_est', {}, true);
    });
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
      if (resultSec) resultSec.classList.remove('show');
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
        const codeHint = document.getElementById('orderCodeHint');
        if (codeSpan) codeSpan.textContent = data.plan_id;
        if (codeHint) codeHint.textContent = data.plan_id;
        if (tgLink) {
          tgLink.href = data.bot_url;
          tgLink.textContent = '📲 Открыть Telegram-бот →';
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
