(() => {
  'use strict';

  // PLACEHOLDER: после деплоя Worker в Cloudflare заменить/подтвердить боевой URL
  const API_BASE = window.ZAL_API_BASE || 'https://savtsov-zal-bot.savcov89.workers.dev';
  const BOT_USERNAME = window.ZAL_BOT_USERNAME || 'savtsov_zal_bot';
  const VARIANT = window.ZAL_VARIANT === '490' ? '490' : '1490';
  const PRICE = VARIANT === '490' ? 490 : 1490;
  // В локальном QA или до деплоя Worker отключаем висящие сетевые запросы и считаем локально через ZAL_ENGINE
  const IS_LOCAL = location.hostname === '127.0.0.1' || location.hostname === 'localhost' || location.protocol === 'file:';

  let sessionId = '';
  try {
    sessionId = localStorage.getItem('trenirovki_sid') || '';
    if (!sessionId) {
      sessionId = 'z' + Math.random().toString(36).slice(2) + Date.now().toString(36);
      localStorage.setItem('trenirovki_sid', sessionId);
    }
  } catch (_) {
    sessionId = 'z' + Date.now().toString(36);
  }

  const firedEvents = new Set();
  function track(eventName, extra = {}, once = false, skipApi = false) {
    if (once) {
      if (firedEvents.has(eventName)) return;
      firedEvents.add(eventName);
    }
    try {
      if (typeof window.ym === 'function') {
        window.ym(113764360, 'reachGoal', `trenirovki_${eventName}_${VARIANT}`);
        window.ym(113764360, 'reachGoal', `trenirovki_${eventName}`);
      }
    } catch (_) {}
    try {
      if (typeof window.gtag === 'function') {
        window.gtag('event', `trenirovki_${eventName}_${VARIANT}`, { value: PRICE, currency: 'RUB' });
      }
    } catch (_) {}
    if (skipApi || IS_LOCAL) return;
    fetch(`${API_BASE}/api/v2/event`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ variant: VARIANT, event: eventName, session_id: sessionId, ...extra }),
      keepalive: true,
    }).catch(() => {});
  }

  try {
    if (!sessionStorage.getItem('trenirovki_viewed_' + VARIANT)) {
      sessionStorage.setItem('trenirovki_viewed_' + VARIANT, '1');
      track('view', {}, true);
    }
  } catch (_) {
    track('view', {}, true);
  }

  // Scroll depth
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

  // Theme toggle
  const lightMQ = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
  function getEffectiveTheme() {
    const manual = document.documentElement.dataset.theme;
    if (manual === 'light' || manual === 'dark') return manual;
    return lightMQ && lightMQ.matches ? 'light' : 'dark';
  }

  const state = {
    sex: 'male',
    level: 'middle',
    goal: 'hypertrophy',
    days: 3,
    sessionMinutes: 60,
    accents: new Set(), // empty = равномерно на всё тело
    restrictions: new Set(), // empty = без ограничений
    theme: getEffectiveTheme(),
  };

  function syncThemeUI(theme) {
    const btn = document.getElementById('themeToggle');
    if (btn) {
      btn.textContent = theme === 'light' ? '🌙' : '☀️';
      btn.setAttribute('aria-label', theme === 'light' ? 'Включить тёмную тему' : 'Включить светлую тему');
    }
    state.theme = theme;
  }
  syncThemeUI(getEffectiveTheme());
  const themeBtn = document.getElementById('themeToggle');
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const next = getEffectiveTheme() === 'light' ? 'dark' : 'light';
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem('trenirovki_site_theme', next); } catch (_) {}
      syncThemeUI(next);
    });
  }

  // Quiz navigation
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

  function syncSexCopy() {
    const isFemale = state.sex === 'female';
    document.querySelectorAll('[data-male][data-female]').forEach((el) => {
      el.textContent = isFemale ? el.dataset.female : el.dataset.male;
    });
  }

  function setSex(val) {
    state.sex = val === 'female' ? 'female' : 'male';
    const row = document.querySelector('.seg-row[data-radio="sex"]');
    if (row) {
      row.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.val === state.sex));
    }
    syncSexCopy();
  }
  syncSexCopy();

  document.querySelectorAll('[data-start-quiz]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      track('quiz_start', {}, true);
      goStep(1, true);
    });
  });

  document.querySelectorAll('[data-quick-sex]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setSex(btn.dataset.quickSex);
      track('quiz_start', { quick_sex: state.sex }, true);
      goStep(1, true);
      const panel = document.getElementById('planForm');
      if (panel) {
        panel.classList.add('quiz-flash');
        setTimeout(() => panel.classList.remove('quiz-flash'), 800);
      }
    });
  });

  // Sticky bottom CTA
  const stickyCta = document.getElementById('stickyCta');
  const heroSec = document.getElementById('top');
  if (stickyCta && heroSec && quizSec && 'IntersectionObserver' in window) {
    let heroVis = true, quizVis = false, resVis = false;
    const upd = () => {
      const shown = resultSec && resultSec.classList.contains('show');
      const show = !heroVis && !quizVis && !(shown && resVis);
      stickyCta.classList.toggle('visible', show);
      stickyCta.setAttribute('aria-hidden', show ? 'false' : 'true');
    };
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.target === heroSec) heroVis = en.isIntersecting;
        if (en.target === quizSec) quizVis = en.isIntersecting;
        if (en.target === resultSec) resVis = en.isIntersecting;
      });
      upd();
    }, { threshold: 0.08 });
    obs.observe(heroSec);
    obs.observe(quizSec);
    if (resultSec) obs.observe(resultSec);
  }

  // Radio buttons
  document.querySelectorAll('.seg-row[data-radio]').forEach((row) => {
    const key = row.dataset.radio;
    row.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        row.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        if (key === 'days' || key === 'sessionMinutes') state[key] = Number(btn.dataset.val);
        else state[key] = btn.dataset.val;
        if (key === 'sex') syncSexCopy();
      });
    });
  });

  // Accent chips (max 2 or "even")
  const evenChip = document.getElementById('chipEven');
  const accentChips = Array.from(document.querySelectorAll('#accentChips .chip[data-accent]'));
  function syncAccentChips() {
    if (evenChip) evenChip.classList.toggle('ok-on', state.accents.size === 0);
    accentChips.forEach((c) => c.classList.toggle('on', state.accents.has(c.dataset.accent)));
  }
  if (evenChip) {
    evenChip.addEventListener('click', () => {
      state.accents.clear();
      syncAccentChips();
      showError('');
    });
  }
  accentChips.forEach((c) => {
    c.addEventListener('click', () => {
      const id = c.dataset.accent;
      if (state.accents.has(id)) {
        state.accents.delete(id);
      } else {
        if (state.accents.size >= 2) {
          const oldest = state.accents.values().next().value;
          state.accents.delete(oldest);
        }
        state.accents.add(id);
      }
      syncAccentChips();
      showError('');
    });
  });

  // Joint restriction chips ("none" clears others)
  const noRestrChip = document.getElementById('chipNoRestr');
  const restrChips = Array.from(document.querySelectorAll('#restrChips .chip[data-restr]'));
  function syncRestrChips() {
    if (noRestrChip) noRestrChip.classList.toggle('ok-on', state.restrictions.size === 0);
    restrChips.forEach((c) => c.classList.toggle('bad-on', state.restrictions.has(c.dataset.restr)));
  }
  if (noRestrChip) {
    noRestrChip.addEventListener('click', () => {
      state.restrictions.clear();
      syncRestrChips();
    });
  }
  restrChips.forEach((c) => {
    c.addEventListener('click', () => {
      const id = c.dataset.restr;
      if (state.restrictions.has(id)) state.restrictions.delete(id);
      else state.restrictions.add(id);
      syncRestrChips();
    });
  });

  document.querySelectorAll('[data-next]').forEach((btn) => {
    btn.addEventListener('click', () => goStep(currentStep + 1, true));
  });
  document.querySelectorAll('[data-prev]').forEach((btn) => {
    btn.addEventListener('click', () => goStep(currentStep - 1, true));
  });
  const editBtn = document.getElementById('editQuizBtn');
  if (editBtn) {
    editBtn.addEventListener('click', () => {
      if (resultSec) resultSec.classList.remove('show');
      goStep(1, true);
    });
  }

  function collectProfile() {
    return {
      sex: state.sex,
      level: state.level,
      goal: state.goal,
      days: state.days,
      sessionMinutes: state.sessionMinutes,
      accents: Array.from(state.accents),
      restrictions: Array.from(state.restrictions),
      theme: state.theme || getEffectiveTheme(),
      safety_confirmed: Boolean(document.getElementById('safety_confirmed')?.checked),
    };
  }

  function esc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function renderResult(data) {
    const s = data.summary;
    const d1 = data.day1 || data.days[0];
    document.getElementById('outSplit').textContent = s.split.short;
    document.getElementById('outSplitSub').textContent = s.split.label;
    document.getElementById('outSets').textContent = `${s.weeklyWorkingSets} подх.`;
    document.getElementById('outSetsSub').textContent = `${s.daysPerWeek} дн./нед. · ${s.levelLabel}`;
    document.getElementById('outReps').textContent = s.goal === 'strength_tone' ? '5–12 повт.' : '6–15 повт.';
    document.getElementById('outRepsSub').textContent = s.repSummary;
    document.getElementById('outTime').textContent = `~${s.avgSessionMin} мин`;
    document.getElementById('outTimeSub').textContent = `Акцент: ${s.accentLabels.join(', ')}`;

    const restrEl = document.getElementById('restrAlert');
    if (restrEl) {
      if (s.restrictionLabels && s.restrictionLabels.length) {
        restrEl.style.display = 'block';
        restrEl.innerHTML = `<b>Учтены ограничения (${esc(s.restrictionLabels.join(', '))}):</b> ${esc(s.restrictionNotes[0] || '')}`;
      } else {
        restrEl.style.display = 'none';
      }
    }

    document.getElementById('previewVolumeMap').innerHTML = data.volumeRows
      .slice(0, 12)
      .map((r) => {
        const w = r.plan === 0 ? 3 : Math.max(8, r.pct);
        const fCls = r.plan === 0 ? 'zero' : (r.isAccent ? 'acc' : '');
        const vCls = r.isAccent ? ' acc' : '';
        return `<div class="vm-row">
          <div class="vm-top">
            <span class="vm-name">${esc(r.name)}${r.isAccent ? '<span class="acc">★ АКЦЕНТ</span>' : ''}</span>
            <span class="vm-val${vCls}"><b>${esc(r.planLabel)}</b> / ${r.target} подх.</span>
          </div>
          <div class="vm-bar"><div class="vm-fill ${fCls}" style="width:${w}%"></div></div>
        </div>`;
      })
      .join('');

    document.getElementById('previewSplitStrip').innerHTML = data.days
      .map((d, i) => `<div class="sp-day${i === 0 ? ' first' : ''}"><small>${esc(d.weekday)}</small><b>${esc(d.name)}</b><span>${d.exercises.length} упр. · ~${d.estMinutes} мин</span></div>`)
      .join('');

    document.getElementById('d1Title').innerHTML = `🏋️ Пример 1-й тренировки: ${esc(d1.name)} <span style="white-space:nowrap">(~${d1.estMinutes} мин)</span>`;
    document.getElementById('previewDay1').innerHTML = d1.exercises
      .map((e) => `<div class="d1-row">
        <div class="d1-n">${e.order}</div>
        <div class="d1-i">
          <div class="d1-name">${esc(e.exerciseName)}${e.swapReason ? `<span class="d1-swap">${esc(e.swapReason)}</span>` : ''}</div>
          <div class="d1-meta"><b>${e.sets} × ${e.repMin}–${e.repMax}</b> · RIR ${e.targetRir} · отдых ${esc(e.restLabel)}</div>
        </div>
      </div>`)
      .join('');
  }

  let enginePromise = null;
  function ensureLocalEngine() {
    if (window.ZAL_ENGINE && typeof window.ZAL_ENGINE.buildPreviewPayload === 'function') {
      return Promise.resolve(window.ZAL_ENGINE);
    }
    if (enginePromise) return enginePromise;
    enginePromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = '../engine.bundle.js?v=2';
      s.async = true;
      s.onload = () => resolve(window.ZAL_ENGINE);
      s.onerror = () => reject(new Error('Не удалось загрузить движок расчёта.'));
      document.head.appendChild(s);
    });
    return enginePromise;
  }

  async function computePreview(profile) {
    if (!IS_LOCAL) {
      try {
        const res = await fetch(`${API_BASE}/api/v2/preview`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(profile),
        });
        if (res.ok) return await res.json();
      } catch (_) {}
    }
    const eng = await ensureLocalEngine();
    if (eng && typeof eng.buildPreviewPayload === 'function') {
      return eng.buildPreviewPayload(profile);
    }
    throw new Error('Движок расчёта ещё загружается, попробуй через пару секунд.');
  }

  const form = document.getElementById('planForm');
  const calcBtn = document.getElementById('btnCalculate');
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const prof = collectProfile();
      if (!prof.safety_confirmed) {
        return showError('Подтверди согласие на обработку данных и отсутствие острых травм / запретов врача.');
      }
      showError('');
      const orig = calcBtn.textContent;
      calcBtn.disabled = true;
      calcBtn.textContent = 'Считаю объём и сплит...';
      try {
        const data = await computePreview(prof);
        renderResult(data);
        track('calc', {}, true);
        if (resultSec) {
          resultSec.classList.add('show');
          const hb = document.getElementById('handoffBox');
          if (hb) hb.style.display = 'none';
          resultSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      } catch (err) {
        showError(err.message || 'Не удалось выполнить расчёт.');
      } finally {
        calcBtn.disabled = false;
        calcBtn.textContent = orig;
      }
    });
  }

  const claimBtn = document.getElementById('btnClaimBot');
  if (claimBtn) {
    claimBtn.addEventListener('click', async () => {
      const orig = claimBtn.textContent;
      claimBtn.disabled = true;
      claimBtn.textContent = 'Готовлю ссылку в Telegram...';
      showError('');
      let pid = 'T16-DEMO01';
      let botUrl = `https://t.me/${BOT_USERNAME}?start=plan_${pid}`;
      try {
        if (!IS_LOCAL) {
          const res = await fetch(`${API_BASE}/api/v2/order`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ profile: collectProfile(), variant: VARIANT, session_id: sessionId }),
          });
          if (!res.ok) throw new Error('order_failed');
          const data = await res.json();
          pid = data.plan_id;
          botUrl = data.bot_url;
        }
        track('bot_click', { plan_id: pid }, true, true);
        const hb = document.getElementById('handoffBox');
        const cs = document.getElementById('orderCodeSpan');
        const ch = document.getElementById('orderCodeHint');
        const lk = document.getElementById('btnOpenTgFallback');
        if (cs) cs.textContent = pid;
        if (ch) ch.textContent = pid;
        if (lk) lk.href = botUrl;
        if (hb) hb.style.display = 'block';
        if (!IS_LOCAL) window.location.href = botUrl;
      } catch (_) {
        showError('Не удалось сохранить анкету — попробуй ещё раз.');
      } finally {
        claimBtn.disabled = false;
        claimBtn.textContent = orig;
      }
    });
  }
})();
