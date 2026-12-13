(() => {
  const API_BASE = 'https://savtsov-pitanie-bot.savcov89.workers.dev';
  const VARIANT = window.RACION_VARIANT === '490' ? '490' : '1490';
  const PRICE = VARIANT === '490' ? 490 : 1490;
  const PRICE_LABEL = VARIANT === '490' ? '490 ₽' : '1 490 ₽';

  // Устойчивый session_id для чистой статистики A/B-теста
  let sessionId = localStorage.getItem('racion_sid');
  if (!sessionId) {
    sessionId = 's' + Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem('racion_sid', sessionId);
  }

  function track(eventName, extra = {}) {
    try {
      if (typeof window.ym === 'function') window.ym(113764360, 'reachGoal', `racion_${eventName}_${VARIANT}`);
    } catch (_) {}
    try {
      if (typeof window.gtag === 'function') window.gtag('event', `racion_${eventName}_${VARIANT}`, { value: PRICE, currency: 'RUB' });
    } catch (_) {}
    if (eventName === 'view' || eventName === 'calc') {
      fetch(`${API_BASE}/api/v2/event`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ variant: VARIANT, event: eventName, session_id: sessionId, ...extra }),
        keepalive: true,
      }).catch(() => {});
    }
  }

  // Трекаем просмотр варианта сплит-теста (1 раз за сессию вкладки)
  if (!sessionStorage.getItem('racion_viewed_' + VARIANT)) {
    sessionStorage.setItem('racion_viewed_' + VARIANT, '1');
    track('view');
  }

  const state = {
    sex: 'female',
    cook_mode: '2x',
    diet: 'standard',
    gluten_free: false,
    lactose_free: false,
    theme: 'dark',
    exclusions: new Set(),
  };

  const slotNames = { breakfast: 'ЗАВТРАК', lunch: 'ОБЕД', dinner: 'УЖИН', snack: 'ПЕРЕКУС' };
  let calcLogged = false;

  document.querySelectorAll('.seg-row').forEach((row) => {
    const key = row.dataset.radio;
    row.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        row.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state[key] = btn.dataset.val;
        if (key === 'sex') {
          document.getElementById('hipsField').style.display = state.sex === 'female' ? 'flex' : 'none';
          if (state.sex === 'male') {
            document.getElementById('name').value = 'Алексей';
            document.getElementById('weight_kg').value = 92;
            document.getElementById('height_cm').value = 180;
            document.getElementById('neck_cm').value = 40;
            document.getElementById('waist_cm').value = 98;
          } else {
            document.getElementById('name').value = 'Анна';
            document.getElementById('weight_kg').value = 74;
            document.getElementById('height_cm').value = 166;
            document.getElementById('neck_cm').value = 34;
            document.getElementById('waist_cm').value = 84;
            document.getElementById('hips_cm').value = 104;
          }
        }
        fetchPreview(true);
      });
    });
  });

  const chipGF = document.getElementById('chipGF');
  const chipLF = document.getElementById('chipLF');
  chipGF.addEventListener('click', () => {
    state.gluten_free = !state.gluten_free;
    chipGF.classList.toggle('diet-on', state.gluten_free);
    fetchPreview(true);
  });
  chipLF.addEventListener('click', () => {
    state.lactose_free = !state.lactose_free;
    chipLF.classList.toggle('diet-on', state.lactose_free);
    fetchPreview(true);
  });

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
      fetchPreview(true);
    });
  });

  function collectProfile() {
    return {
      name: document.getElementById('name').value.trim(),
      sex: state.sex,
      age: parseInt(document.getElementById('age').value, 10),
      weight_kg: parseFloat(document.getElementById('weight_kg').value),
      height_cm: parseFloat(document.getElementById('height_cm').value),
      neck_cm: parseFloat(document.getElementById('neck_cm').value),
      waist_cm: parseFloat(document.getElementById('waist_cm').value),
      hips_cm: state.sex === 'female' ? parseFloat(document.getElementById('hips_cm').value) : null,
      activity: document.getElementById('activity').value,
      cook_mode: state.cook_mode,
      diet: state.diet,
      gluten_free: state.gluten_free,
      lactose_free: state.lactose_free,
      exclusions: Array.from(state.exclusions),
      theme: state.theme,
      safety_confirmed: document.getElementById('safety_confirmed').checked,
    };
  }

  function showError(msg) {
    const box = document.getElementById('errorBox');
    box.style.display = msg ? 'block' : 'none';
    box.textContent = msg || '';
  }

  async function fetchPreview(userInitiated = false) {
    showError('');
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
      renderPreview(data);
      if (userInitiated && !calcLogged) {
        calcLogged = true;
        track('calc');
      }
    } catch (err) {
      showError('Сервер расчёта временно недоступен — попробуй обновить страницу.');
    }
  }

  function renderPreview(data) {
    const t = data.targets;
    const s = data.summary;
    const w1 = data.week1;

    document.getElementById('previewSummaryTag').textContent = `${s.unique_weeks}/16 уникальных недель · ${s.unique_recipes_used} блюд`;
    document.getElementById('outKcal').textContent = `${t.target_kcal} ккал`;
    document.getElementById('outMacros').textContent = `Б ${t.protein_g} · Ж ${t.fat_g} · У ${t.carbs_g} (дефицит ${t.deficit_pct}%)`;
    document.getElementById('outBf').textContent = `${t.body_fat_pct}%`;
    document.getElementById('outLbm').textContent = `${t.body_fat_category} · LBM ${t.lbm_kg} кг`;
    document.getElementById('outTreat').textContent = `${t.treat_kcal} ккал`;
    document.getElementById('outLoss').textContent = `−${t.loss_16w_min}…${t.loss_16w_max} кг`;
    document.getElementById('outPool').textContent = `BMR ${t.bmr} / TDEE ${t.tdee} · ${t.cook_mode_short}`;
    document.getElementById('bfPin').style.left = `${t.body_fat_scale_pos}%`;

    document.getElementById('previewMeals').innerHTML = w1.block1.meals
      .map((m) => {
        const media = m.image
          ? `<img src="/racion/assets/dishes/${m.image}" alt="${m.name}" loading="lazy" />`
          : `<div class="p-meal-ph">№${m.book_num}</div>`;
        return `
          <div class="p-meal">
            ${media}
            <div style="min-width:0;flex:1">
              <div style="font-size:0.64rem;font-weight:900;color:var(--key)">${slotNames[m.slot]} · ${m.prep_label.toUpperCase()}</div>
              <div style="font-size:0.81rem;font-weight:800;color:var(--fg);line-height:1.25">${m.name}</div>
              <div style="font-size:0.71rem;color:var(--muted);margin-top:2px"><b style="color:var(--fg)">${m.kcal} ккал</b> · Б ${m.protein} · Ж ${m.fat} · У ${m.carbs}</div>
            </div>
          </div>`;
      })
      .join('');

    const stamp = document.getElementById('microStamp');
    stamp.textContent = w1.no_supplements_badge ? '12/12 · БЕЗ БАДОВ' : `${w1.micros_closed}/12 ЗАКРЫТО ЕДОЙ`;
    const cmap = { ok: 'var(--ok)', mid: 'var(--key)', low: 'var(--bad)' };
    document.getElementById('previewMicros').innerHTML = w1.micros
      .map((mc) => `
        <div class="m-cell">
          <div class="m-top"><span>${mc.short}</span><span style="color:${cmap[mc.status]}">${mc.pct}%</span></div>
          <div class="m-bar"><div style="width:${mc.bar_pct}%;background:${cmap[mc.status]}"></div></div>
        </div>`)
      .join('');

    document.getElementById('previewMicroNote').textContent =
      w1.micro_notes && w1.micro_notes.length
        ? w1.micro_notes[0]
        : 'Все 12 ключевых микронутриентов (Омега-3, Витамин D, магний, железо, кальций, клетчатка и йод) закрыты едой на каждой неделе.';
  }

  let debounce = null;
  document.querySelectorAll('#planForm input, #planForm select').forEach((el) => {
    el.addEventListener('change', () => {
      clearTimeout(debounce);
      debounce = setTimeout(() => fetchPreview(true), 200);
    });
  });

  document.getElementById('planForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btnOrder');
    const orig = btn.textContent;
    showError('');
    btn.disabled = true;
    btn.textContent = 'Сохраняю твой 16-недельный план...';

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

      track('pay_click', { plan_id: data.plan_id });

      const readyBox = document.getElementById('orderReadyBox');
      document.getElementById('orderPlanCode').textContent = data.plan_id;
      const tgBtn = document.getElementById('btnGoTelegram');
      tgBtn.href = data.bot_url;
      tgBtn.textContent = `💬 Забрать в Telegram-боте · ${PRICE_LABEL}`;

      const directBtn = document.getElementById('btnDirectPay');
      if (data.payment_url) {
        directBtn.style.display = 'inline-flex';
        directBtn.href = data.payment_url;
        directBtn.textContent = `💳 Оплатить сразу картой / СБП · ${PRICE_LABEL}`;
      } else {
        directBtn.style.display = 'none';
      }

      readyBox.style.display = 'block';
      readyBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (err) {
      showError('Ошибка соединения — попробуй ещё раз.');
    } finally {
      btn.disabled = false;
      btn.textContent = orig;
    }
  });

  fetchPreview(false);
})();
