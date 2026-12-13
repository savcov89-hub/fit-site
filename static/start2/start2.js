(() => {
  'use strict';

  const $ = (s, root = document) => root.querySelector(s);
  const all = (s, root = document) => Array.from(root.querySelectorAll(s));
  const BOT_USER = 'savtsov_pitanie_bot';
  const PRODAMUS_URL = 'https://link.payform.ru/?paymentLinkId=3602cbd5-c975-4f73-b1a6-e6af099bb66c';

  const params = new URLSearchParams(location.search);
  const source = (params.get('s') || params.get('utm_source') || 'direct').replace(/[^a-z0-9_-]/gi, '').slice(0, 35) || 'direct';

  function track(eventName, extra = {}) {
    const detail = { page: 'start2', source, ...extra };
    if (typeof window.ym === 'function') {
      try { window.ym(113764360, 'reachGoal', 'start2_' + eventName, detail); } catch {}
    }
    if (typeof window.gtag === 'function') {
      try { window.gtag('event', 'start2_' + eventName, detail); } catch {}
    }
  }

  track('view');
  if ('IntersectionObserver' in window) {
    const priceEl = $('#offer');
    if (priceEl) {
      const io = new IntersectionObserver((entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            track('price_view');
            io.unobserve(e.target);
          }
        }
      }, { threshold: 0.35 });
      io.observe(priceEl);
    }
  }

  all('[data-track]').forEach((el) => {
    el.addEventListener('click', () => track(el.dataset.track, { label: el.dataset.label || '' }));
  });

  async function copyText(text, outEl) {
    try {
      await navigator.clipboard.writeText(text);
      outEl.textContent = '✓ Список скопирован — можно вставлять в Заметки или Telegram';
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.readOnly = true;
      ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px;';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch {}
      ta.remove();
      outEl.textContent = ok ? '✓ Список скопирован' : 'Скопируй список вручную';
    }
  }

  const mealsLunch = [
    ['Картофель', 250, 'г'],
    ['Филе индейки', 150, 'г'],
    ['Капуста свежая', 150, 'г'],
    ['Масло для обеда', 7, 'г'],
  ];
  const restProducts = [
    ['Творог 5%', 150, 'г'],
    ['Яйцо куриное', 1, 'шт.'],
    ['Овсяные хлопья', 20, 'г'],
    ['Масло для сырников', 5, 'г'],
    ['Ягоды (свежие или заморозка)', 50, 'г'],
    ['Банан (без кожуры)', 120, 'г'],
    ['Кефир 1%', 200, 'мл'],
    ['Фарш индейки', 150, 'г'],
    ['Лук репчатый', 30, 'г'],
    ['Томатная паста', 20, 'г'],
    ['Кабачок', 200, 'г'],
    ['Рис сухой', 20, 'г'],
    ['Сметана 15%', 20, 'г'],
  ];
  const additions = [
    ['Гречка (сухая)', 60, 'г'],
    ['Грецкие орехи', 30, 'г'],
    ['Цельнозерновой хлеб', 50, 'г'],
    ['Сыр 30%', 30, 'г'],
  ];

  let servings = 2;
  let currentExtras = [];
  const basket = $('#basket');

  function updateBasketCount() {
    if (!basket) return;
    const total = all('.shopping-row', basket).length;
    const checked = all('.shopping-row input:checked', basket).length;
    const cnt = $('#shoppingCount');
    if (cnt) cnt.textContent = `Уже дома: ${checked} из ${total}`;
    const fb = $('#copyResult');
    if (fb) fb.textContent = '';
  }

  function renderList(selector, rows, mult) {
    const target = $(selector);
    if (!target) return;
    target.replaceChildren();
    rows.forEach(([name, val, unit]) => {
      const label = document.createElement('label');
      label.className = 'shopping-row';
      const box = document.createElement('input');
      box.type = 'checkbox';
      const span = document.createElement('span');
      span.textContent = name;
      const b = document.createElement('b');
      b.textContent = `${val * mult} ${unit}`;
      label.append(box, span, b);
      target.append(label);
    });
  }

  if (basket) {
    renderList('#lunchList', mealsLunch, servings);
    renderList('#restList', restProducts, 1);
    updateBasketCount();

    basket.addEventListener('change', updateBasketCount);

    all('[data-portions]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const n = Number(btn.dataset.portions);
        if (servings === n) return;
        servings = n;
        all('[data-portions]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
        renderList('#lunchList', mealsLunch, servings);
        updateBasketCount();
        track('servings', { count: n });
      });
    });

    const copyBtn = $('#copyListBtn');
    if (copyBtn) {
      copyBtn.addEventListener('click', () => {
        const toBuy = all('.shopping-row', basket)
          .filter((r) => !$('input', r).checked)
          .map((r) => `${$('span', r).textContent} — ${$('b', r).textContent}`);
        const fb = $('#copyResult');
        if (!toBuy.length) {
          fb.textContent = 'Всё уже есть дома — покупать ничего не нужно!';
          return;
        }
        copyText(`День 10 · ${servings === 2 ? 'два обеда' : 'один обед'}\n` + toBuy.join('\n'), fb);
        track('list_copy');
      });
    }
  }

  const tasteBtns = all('[data-taste]');
  function showTaste(btn) {
    tasteBtns.forEach((b) => {
      const active = b === btn;
      b.setAttribute('aria-pressed', String(active));
      const target = document.getElementById(b.getAttribute('aria-controls'));
      if (target) target.hidden = !active;
    });
  }
  if (tasteBtns.length) {
    showTaste(tasteBtns[0]);
    tasteBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        showTaste(btn);
        track('taste', { choice: btn.textContent.trim() });
      });
    });
  }

  const calcForm = $('#calculator');
  const demoByLevel = {
    1400: [1488, 120, 50, 132],
    1600: [1673, 127, 52, 166],
    1800: [1869, 132, 72, 168],
    2000: [2073, 145, 79, 190],
  };

  function setBotLinks(level) {
    const code = level ? `M${level}` : '';
    const ruCode = level ? `М-${level}` : '';
    const botHref = level
      ? `https://t.me/${BOT_USER}?start=buy_${code}`
      : `https://t.me/${BOT_USER}?start=buy`;

    all('[data-bot-buy]').forEach((a) => {
      a.href = botHref;
      if (level && a.dataset.botLabel === 'main') {
        a.textContent = `Забрать меню ${ruCode} в Telegram · 1 490 ₽`;
      }
    });

    const chosenPill = $('#chosenPill');
    if (chosenPill) {
      if (level) {
        chosenPill.hidden = false;
        chosenPill.textContent = `✓ Подобран твой уровень: ${ruCode} (~${level.toLocaleString('ru-RU')} ккал/день)`;
      } else {
        chosenPill.hidden = true;
      }
    }

    const payDirect = $('#payDirectBtn');
    if (payDirect) {
      payDirect.href = PRODAMUS_URL;
      if (level) {
        payDirect.textContent = `Оплатить ${ruCode} напрямую на Prodamus · 1 490 ₽`;
      }
    }
  }

  if (calcForm) {
    const outBox = $('#calcOutcome');
    const extrasBox = $('#dayExtras');
    const mealHeading = $('#mealHeading');
    const mealInfo = $('#mealInfo');
    const baseHeading = mealHeading ? mealHeading.textContent : '';
    const baseInfo = mealInfo ? mealInfo.innerHTML : '';

    const readNum = (sel) => {
      const s = $(sel, calcForm).value.trim().replace(',', '.');
      return /^\d{1,3}(\.\d)?$/.test(s) ? Number(s) : NaN;
    };

    const showWarn = (title, body, showAlternatives = false) => {
      outBox.className = 'calc-result show warn';
      outBox.innerHTML = '';
      const st = document.createElement('strong');
      st.textContent = title;
      const p = document.createElement('p');
      p.textContent = body;
      outBox.append(st, p);

      if (showAlternatives) {
        const links = document.createElement('div');
        links.className = 'calc-links';
        links.innerHTML = `
          <a class="btn btn-gold" href="https://t.me/${BOT_USER}?start=waitlist" target="_blank" rel="noopener noreferrer">Записаться на персональную 16-недельную версию</a>
          <a class="btn btn-ghost" href="https://fitness-savtsov.ru/start/#audit">Разовый разбор с Михаилом (4 990 ₽)</a>
          <a class="btn btn-ghost" href="https://fitness-savtsov.ru/start/#coaching">Личное ведение онлайн</a>
        `;
        outBox.append(links);
      }
    };

    calcForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const sex = $('#sex', calcForm).value;
      const age = readNum('#years');
      const height = readNum('#height');
      const weight = readNum('#weight');
      const activity = Number($('#activity', calcForm).value);

      if (!Number.isInteger(age) || !Number.isFinite(height) || !Number.isFinite(weight) || ![1.2, 1.375, 1.55].includes(activity)) {
        return showWarn('Проверь поля формы', 'Укажи возраст, рост в сантиметрах, вес в килограммах и выбери свой обычный уровень активности.');
      }
      if (!$('#eligible', calcForm).checked) {
        return showWarn(
          'Важно по здоровью',
          'Поставь галочку об отсутствии противопоказаний. При беременности, ГВ, РПП или назначенной врачом диете питание нужно подбирать индивидуально.',
          true
        );
      }
      if (sex === 'male') {
        track('calc_out', { reason: 'male' });
        return showWarn(
          'Текущий набор «100 меню» собран под женскую калорийность (1 400–2 000 ккал)',
          'Прямо сейчас мы доделываем универсальную 16-недельную версию для мужчин и женщин с расчётом % жира. Запишись в лист ожидания в боте или выбери личный разбор с Михаилом:',
          true
        );
      }
      if (age < 19 || age > 64 || height < 120 || height > 225 || weight < 35 || weight > 220) {
        track('calc_out', { reason: 'range' });
        return showWarn(
          'Твои параметры выходят за рамки стандартного готового набора',
          'Чтобы не рисковать здоровьем и не подгонять цифры «на глаз», лучше разобрать питание персонально или дождаться новой 16-недельной анкеты:',
          true
        );
      }

      const bmi = weight / ((height / 100) ** 2);
      const daily = (10 * weight + 6.25 * height - 5 * age - 161) * activity;
      const target = daily * 0.8;

      if (bmi < 25 || bmi >= 40 || target < 1400 || target > 2000) {
        track('calc_out', { reason: bmi < 25 ? 'bmi_low' : 'bounds' });
        const msg = bmi < 25
          ? `Твой расчётный ориентир — около ${Math.round(target)} ккал (ИМТ ${bmi.toFixed(1)}). Когда вес уже в норме и нужно мягко убрать последние 3–5 кг без срывов, лучше работает точечная подстройка под состав тела.`
          : `Расчётный ориентир — около ${Math.round(target)} ккал. Чтобы не округлять до крайнего значения, лучше подобрать рацион индивидуально или записаться на новую персональную 16-недельную версию.`;
        return showWarn('Здесь лучше персональная настройка, а не шаблон', msg, true);
      }

      const level = Math.round(target / 200) * 200;
      const ruCode = `М-${level}`;
      const [kcal, prot, fat, carb] = demoByLevel[level];
      const extraCount = [0, 1, 2, 4][(level - 1400) / 200];
      currentExtras = additions.slice(0, extraCount);

      outBox.className = 'calc-result show ok';
      outBox.innerHTML = `
        <span>Ориентир по твоим параметрам — ~${Math.round(target).toLocaleString('ru-RU')} ккал/день</span>
        <strong>Твой идеальный комплект: ${ruCode} (${level.toLocaleString('ru-RU')} ккал)</strong>
        <p>100 готовых вариантов меню, рецепты и списки покупок уже адаптированы под этот уровень. Пример дня и список покупок ниже обновились под тебя.</p>
        <div class="calc-links">
          <a class="btn btn-gold" href="https://t.me/${BOT_USER}?start=buy_M${level}" target="_blank" rel="noopener noreferrer" data-bot-buy="1">Забрать ${ruCode} в Telegram · 1 490 ₽ →</a>
          <a class="btn btn-ghost" href="#sample">Смотреть свой день ниже ↓</a>
        </div>
      `;

      if (mealHeading) mealHeading.textContent = `Твой день (${ruCode}) · ${kcal.toLocaleString('ru-RU')} ккал`;
      if (mealInfo) {
        mealInfo.textContent = `Пример из комплекта ${ruCode}: белки ${prot} г · жиры ${fat} г · углеводы ${carb} г. Открой любое блюдо, чтобы увидеть рецепт.`;
      }

      if (extrasBox) {
        if (currentExtras.length) {
          extrasBox.hidden = false;
          extrasBox.innerHTML = `<h4>Дополнения под твой уровень ${ruCode}:</h4>` +
            currentExtras.map(([n, v, u]) => `<p>+ ${n} — <b>${v} ${u}</b></p>`).join('');
        } else {
          extrasBox.hidden = true;
          extrasBox.replaceChildren();
        }
      }

      if (basket) {
        renderList('#restList', restProducts.concat(currentExtras), 1);
        updateBasketCount();
      }

      setBotLinks(level);
      track('calc_ok', { level });
    });

    calcForm.addEventListener('reset', () => {
      outBox.className = 'calc-result';
      if (mealHeading) mealHeading.textContent = baseHeading;
      if (mealInfo) mealInfo.innerHTML = baseInfo;
      if (extrasBox) { extrasBox.hidden = true; extrasBox.replaceChildren(); }
      if (basket) { renderList('#restList', restProducts, 1); updateBasketCount(); }
      setBotLinks(null);
    });
  }
})();
