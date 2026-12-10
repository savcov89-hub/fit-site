"""Собирает статичный сайт из content/ в public/.

Запуск: python3 build.py
Cloudflare Pages: Build command `pip install -r requirements.txt && python3 build.py`,
Build output directory `public`.
"""
import datetime as dt
import hashlib
import html
import json
import re
import shutil
from pathlib import Path

import markdown

ROOT = Path(__file__).parent
CONTENT = ROOT / "content"
OUT = ROOT / "public"
SITE = json.loads((ROOT / "site.json").read_text(encoding="utf-8"))
BASE = SITE["base_url"].rstrip("/")
PORTRAIT = SITE.get("portrait", "")
# темы статей: страница /stati/<slug>/, метка на карточке
CATEGORIES = {c["slug"]: c for c in SITE.get("categories", [])}
# версия стилей в ссылке: после правки style.css браузер не берёт старый файл из кэша
CSS_VERSION = hashlib.md5((ROOT / "static" / "style.css").read_bytes()).hexdigest()[:8]

MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля",
          "августа", "сентября", "октября", "ноября", "декабря"]


def parse_front_matter(text):
    """Front matter — JSON между строками '---' в начале файла."""
    if not text.startswith("---\n"):
        return {}, text
    head, body = text[4:].split("\n---\n", 1)
    return json.loads(head), body


def ru_date(iso):
    d = dt.date.fromisoformat(iso)
    return f"{d.day} {MONTHS[d.month - 1]} {d.year}"


def esc(s):
    return html.escape(str(s), quote=True)


def placeholder(value):
    return not value or value.startswith("[")


def portrait(cls, width, height, eager=False, small=False):
    """Портрет Михаила: webp с запасным jpg; small — квадрат с лицом (файл <имя>-face)."""
    if not PORTRAIT:
        return ""
    stem = PORTRAIT.rsplit(".", 1)[0] + ("-face" if small else "")
    loading = 'fetchpriority="high"' if eager else 'loading="lazy"'
    return (f'<picture class="{cls}"><source srcset="{esc(stem)}.webp" type="image/webp">'
            f'<img src="{esc(stem)}.jpg" alt="{esc(SITE["author"])}, {esc(SITE["author_role"])}" '
            f'width="{width}" height="{height}" {loading} decoding="async"></picture>')


def logo_mark():
    """Значок у имени в шапке и подвале: фото лица, без портрета — буквы МС."""
    if not PORTRAIT:
        return '<span class="mark">МС</span>'
    stem = PORTRAIT.rsplit(".", 1)[0] + "-face"
    return (f'<picture class="mark mark-photo"><source srcset="{esc(stem)}.webp" type="image/webp">'
            f'<img src="{esc(stem)}.jpg" alt="" width="80" height="80" decoding="async"></picture>')


def head(title, description, path, extra="", image=None):
    verif = ""
    if SITE.get("yandex_verification"):
        verif += f'<meta name="yandex-verification" content="{esc(SITE["yandex_verification"])}">'
    if SITE.get("google_verification"):
        verif += f'<meta name="google-site-verification" content="{esc(SITE["google_verification"])}">'
    metrika = ""
    if SITE.get("yandex_metrika_id"):
        mid = esc(SITE["yandex_metrika_id"])
        metrika = (
            '<script>(function(m,e,t,r,i,k,a){m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};'
            'm[i].l=1*new Date();k=e.createElement(t),a=e.getElementsByTagName(t)[0],k.async=1,k.src=r,'
            'a.parentNode.insertBefore(k,a)})(window,document,"script","https://mc.yandex.ru/metrika/tag.js","ym");'
            f'ym({mid},"init",{{clickmap:true,trackLinks:true,accurateTrackBounce:true,webvisor:true}});</script>'
        )
    if SITE.get("google_analytics_id"):
        gid = esc(SITE["google_analytics_id"])
        metrika += (f'<script async src="https://www.googletagmanager.com/gtag/js?id={gid}"></script>'
                    '<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}'
                    f'gtag("js",new Date());gtag("config","{gid}");</script>')
    return f"""<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)}</title>
<meta name="description" content="{esc(description)}">
<link rel="canonical" href="{BASE}{path}">
<meta property="og:type" content="website">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(description)}">
<meta property="og:url" content="{BASE}{path}">
<meta property="og:locale" content="ru_RU">
{f'<meta property="og:image" content="{BASE}{esc(image)}">' if image else ""}
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta name="theme-color" content="#121214" media="(prefers-color-scheme: dark)">
<meta name="theme-color" content="#f6f5f1" media="(prefers-color-scheme: light)">
<link rel="preload" href="/fonts/montserrat-cyrillic.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/style.css?v={CSS_VERSION}">
<script>document.documentElement.classList.add("js")</script>
{verif}{extra}{metrika}
</head>
<body>
<header class="top"><div class="wrap">
<a class="logo" href="/" aria-label="{esc(SITE["author"])}, на главную">{logo_mark()}<span class="logo-name">{esc(SITE["author"])}</span></a>
<nav><a href="/#formaty">Форматы</a><a href="/#obo-mne">Обо мне</a><a href="/stati/">Статьи</a><a class="nav-cta" href="/start/?s=nav" data-goal="nav_start">Начать</a></nav>
</div></header>
<main>
"""


def foot():
    year = dt.date.today().year
    insta = ""
    if not placeholder(SITE.get("instagram")):
        insta = f'<a href="{esc(SITE["instagram"])}" rel="noopener">Instagram* @fitness_savtsov</a>'
    return f"""</main>
<footer class="bottom"><div class="wrap">
<div class="foot-brand">{logo_mark()}<div><b>{esc(SITE["author"])}</b><br>Тренер 17 лет · онлайн и {esc(SITE["city"])}</div></div>
<nav class="foot-nav"><a href="/#formaty">Форматы работы</a><a href="/#obo-mne">Обо мне</a><a href="/stati/">Статьи</a><a href="/#kontakty">Контакты</a>{insta}</nav>
<p class="muted">© {year} {esc(SITE["author"])}. Статьи на сайте не заменяют консультацию врача. Если что-то болит вне зала, сначала к врачу.{META_NOTE if insta else ""}</p>
</div></footer>
<script>
document.addEventListener("click",function(e){{var a=e.target.closest&&e.target.closest("[data-goal]");if(!a)return;var g=a.getAttribute("data-goal");
if(window.ym){{ym({esc(SITE.get("yandex_metrika_id") or 0)},"reachGoal",g)}}if(window.gtag){{gtag("event",g,{{link_url:a.href}})}}}});
(function(){{var els=document.querySelectorAll(".reveal");if(!("IntersectionObserver" in window)){{els.forEach(function(e){{e.classList.add("in")}});return}}
var io=new IntersectionObserver(function(es){{es.forEach(function(e){{if(e.isIntersecting){{e.target.classList.add("in");io.unobserve(e.target)}}}})}},{{rootMargin:"0px 0px -8% 0px"}});
els.forEach(function(e){{io.observe(e)}})}})();
(function(){{var on=document.querySelector(".cats .on");if(!on)return;var n=on.parentNode;
n.scrollLeft+=on.getBoundingClientRect().left-n.getBoundingClientRect().left-16}})();
</script>
</body>
</html>
"""


META_NOTE = " *Instagram принадлежит компании Meta, признанной в России экстремистской и запрещённой."


def contacts_html():
    rows = []
    if not placeholder(SITE.get("phone")):
        rows.append(("Телефон", f'<a data-goal="click_phone" href="tel:{esc(re.sub(r"[^+0-9]", "", SITE["phone"]))}">{esc(SITE["phone"])}</a>'))
    if not placeholder(SITE.get("instagram")):
        rows.append(("Instagram*", f'<a href="{esc(SITE["instagram"])}" rel="noopener">@fitness_savtsov</a>'))
    place = SITE["club"]
    if not placeholder(SITE.get("address")):
        place += f", {SITE['address']}"
    rows.append(("Где тренирую", f"{esc(place)}, {esc(SITE['city'])}"))
    if SITE.get("club_hours"):
        rows.append(("Клуб работает", esc(SITE["club_hours"])))
    if SITE.get("club_phone"):
        rows.append(("Ресепшн клуба", f'<a href="tel:{esc(re.sub(r"[^+0-9]", "", SITE["club_phone"]))}">{esc(SITE["club_phone"])}</a>'))
    if SITE.get("club_url"):
        rows.append(("Страница клуба", f'<a href="{esc(SITE["club_url"])}" rel="noopener">hammer-fit.ru/kontinent</a>'))
    return "<ul class=\"contacts\">" + "".join(
        f"<li><span class=\"label\">{label}</span><span>{value}</span></li>" for label, value in rows
    ) + "</ul>"


def messengers_html():
    """Кнопки связи: звонок и мессенджеры. Пустые и [заглушки] пропускаются."""
    links = []
    if not placeholder(SITE.get("phone")):
        links.append(("btn-primary", f'tel:{re.sub(r"[^+0-9]", "", SITE["phone"])}', "Позвонить", "click_phone"))
    # WhatsApp последним: с февраля 2026 в России открывается в основном через VPN
    for key, name in (("telegram", "Telegram"), ("max", "Max"), ("whatsapp", "WhatsApp")):
        if not placeholder(SITE.get(key)):
            links.append(("btn-ghost", SITE[key], name, f"click_{key}"))
    if not links:
        return ""
    return '<div class="actions messengers">' + "".join(
        f'<a class="btn {cls}" href="{esc(url)}" data-goal="{goal}"{"" if url.startswith("tel:") else " rel=\"noopener\""}>{label}</a>'
        for cls, url, label, goal in links
    ) + "</div>"


def reviews_html():
    """Отзывы клиентов из site.json (reviews: name, text, необязательно goal). Пусто — блока нет."""
    items = [r for r in SITE.get("reviews", []) if r.get("text") and not placeholder(r["text"])]
    if not items:
        return ""
    cards = "".join(
        f'<li class="review reveal"><p>{esc(r["text"])}</p>'
        f'<span class="review-who"><b>{esc(r.get("name", ""))}</b>'
        f'{" · " + esc(r["goal"]) if r.get("goal") else ""}</span></li>'
        for r in items
    )
    return (f'<section class="block reviews" id="otzyvy"><div class="wrap"><h2>Отзывы</h2>'
            f'<ul class="review-list">{cards}</ul></div></section>')


def offers_html():
    """Продающий блок форматов работы на главной: 4 онлайн-формата + офлайн в Новосибирске."""
    cards = [
        ("", "offer-featured", "Лично · разово", "", "Починить программу и технику за один раз",
         "Ходишь в зал, а прогресс встал или ноют плечи, спина, колени? Присылаешь план и 5–7 видео упражнений — разбираю ошибки на видео и собираю рабочую программу под тебя.",
         "4 990 ₽", "Выбрать →", "/start/?s=home_audit#audit", "home_card_audit"),
        ("", "", "Подписка · для себя", "mint", "Клуб без лишней возни: план + разбор техники",
         "Чтобы приходить в зал и не гадать, что делать. Готовые программы на 2–3 дня в неделю, еженедельный разбор твоих видео техники и длинные разборы тем.",
         "1 990 ₽ / мес", "Выбрать →", "/start/?s=home_club#club", "home_card_club"),
        ("", "", "Для тренеров", "", "Закрытый чат и разборы для тренеров",
         "Сложные клиенты с болями, плато, техника и перевод свежих данных на язык зала — чтобы не тратить вечера на статьи и спокойно объяснять клиентам, что к чему.",
         "2 990 ₽ / мес", "Выбрать →", "/start/?s=home_trainers#trainers", "home_card_trainers"),
        ("", "", "Лично · онлайн", "", "Личное ведение онлайн",
         "Полное персональное сопровождение под твою цель и ограничения: индивидуальный план, корректировки по ходу недели, разбор видео техники, питание и прямая связь со мной.",
         "от 15 000 ₽ / мес", "Выбрать →", "/start/?s=home_coaching#coaching", "home_card_coaching"),
        ("offer-wide", "", f"{SITE['city']} · офлайн", "muted-b", "Персональные тренировки в зале",
         f"Личная работа в {SITE['club']} ({SITE['address']}): постановка техники, подбор нагрузок и ведение в зале.",
         "Лично в клубе", "Контакты →", "/#kontakty", "home_card_offline"),
    ]
    parts = []
    for li_cls, cls, badge, bcls, title, desc, price, go, url, goal in cards:
        li_attr = f' class="{li_cls}"' if li_cls else ""
        parts.append(
            f'<li{li_attr}><a class="offer-card reveal {cls}" href="{url}" data-goal="{goal}">'
            f'<span class="offer-badge {bcls}">{esc(badge)}</span>'
            f'<span class="offer-title">{esc(title)}</span>'
            f'<span class="offer-desc">{esc(desc)}</span>'
            f'<span class="offer-foot"><span class="offer-price">{esc(price)}</span>'
            f'<span class="offer-go">{go}</span></span></a></li>'
        )
    li = "".join(parts)
    return (
        '<section class="block" id="formaty"><div class="wrap">'
        '<h2>Форматы работы</h2>'
        '<p class="offers-lead">Выбери, что тебе сейчас нужно — онлайн-форматы сейчас в наборе в список первых без предоплаты, для Новосибирска доступна личная работа в зале.</p>'
        f'<ul class="offers-grid">{li}</ul>'
        '</div></section>'
    )


def inject_mid_cta(body_html):
    """Вставляет ненавязчивую врезку со ссылкой на /start/ после 2-го раздела H2 в длинных статьях."""
    matches = list(re.finditer(r"<h2\b", body_html))
    if len(matches) < 4:
        return body_html
    pos = matches[2].start()
    box = (
        '<aside class="mid-cta">'
        '<p><b>Хочешь применить это к своим тренировкам?</b> Разбор твоей программы и техники, готовые планы и закрытый клуб — онлайн по всей России.</p>'
        '<a class="btn btn-primary" href="/start/?s=article_mid" data-goal="article_mid_start">Выбрать формат →</a>'
        '</aside>'
    )
    return body_html[:pos] + box + body_html[pos:]


def cta_html():
    """Продающий блок в конце статьи: онлайн-форматы (/start/) + Telegram + офлайн в Новосибирске."""
    tg = SITE.get("telegram")
    tg_btn = (f'<a class="btn btn-ghost" href="{esc(tg)}" data-goal="click_telegram" rel="noopener">Написать в Telegram</a>'
              if not placeholder(tg) else "")
    return (
        '<aside class="cta-box">'
        '<p class="cta-title">Хочешь применить это к своим тренировкам?</p>'
        '<p>Разберу твою программу и технику на видео, соберу понятный план на 2–3 дня в неделю или добавлю в закрытый клуб — онлайн по всей России.</p>'
        '<div class="actions messengers">'
        '<a class="btn btn-primary" href="/start/?s=article" data-goal="article_cta_start">Выбрать формат работы →</a>'
        f'{tg_btn}'
        '<a class="btn btn-ghost" href="/#kontakty">Офлайн в Новосибирске</a>'
        '</div>'
        f'<p class="cta-sub">В {esc(SITE["city"])}е также тренирую лично в {esc(SITE["club"])}.</p>'
        '</aside>'
    )


def load_articles():
    items = []
    for f in sorted((CONTENT / "articles").glob("*.md")):
        meta, body = parse_front_matter(f.read_text(encoding="utf-8"))
        if meta.get("draft"):
            continue
        meta.setdefault("slug", f.stem)
        if meta["slug"] in CATEGORIES:
            raise SystemExit(f"{f.name}: адрес статьи совпадает с темой /stati/{meta['slug']}/")
        if meta.get("category") not in CATEGORIES:
            print(f"Внимание: у {f.name} нет темы или тема неизвестна ({meta.get('category')!r})")
            meta["category"] = None
        meta["body"] = body
        items.append(meta)
    items.sort(key=lambda a: a["date"], reverse=True)
    return items


def article_jsonld(a, url):
    data = {
        "@context": "https://schema.org",
        "@type": "Article",
        "headline": a["title"],
        "description": a["description"],
        "datePublished": a["date"],
        "dateModified": a.get("updated", a["date"]),
        "inLanguage": "ru",
        "mainEntityOfPage": url,
        **({"articleSection": CATEGORIES[a["category"]]["name"]} if a.get("category") else {}),
        **({"image": BASE + a["image"]} if a.get("image") else {}),
        "author": {"@type": "Person", "name": SITE["author"], "jobTitle": SITE["author_role"],
                   "url": BASE + "/"},
    }
    blocks = [f'<script type="application/ld+json">{json.dumps(data, ensure_ascii=False)}</script>']
    if a.get("faq"):
        faq = {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "mainEntity": [{"@type": "Question", "name": q["q"],
                            "acceptedAnswer": {"@type": "Answer", "text": q["a"]}} for q in a["faq"]],
        }
        blocks.append(f'<script type="application/ld+json">{json.dumps(faq, ensure_ascii=False)}</script>')
    return "".join(blocks)


def render_article(a, all_articles):
    path = f"/stati/{a['slug']}/"
    md = markdown.Markdown(extensions=["extra", "sane_lists", "toc"])
    body = md.convert(a["body"])
    body = re.sub(r"<table>", '<div class="table"><table>', body).replace("</table>", "</table></div>")
    body = inject_mid_cta(body)
    faq = ""
    if a.get("faq"):
        faq = "<section class=\"faq\"><h2>Частые вопросы</h2>" + "".join(
            f"<details><summary>{esc(q['q'])}</summary><p>{esc(q['a'])}</p></details>" for q in a["faq"]
        ) + "</section>"
    sources = ""
    if a.get("sources"):
        sources = "<section class=\"sources\"><h2>Источники</h2><ol>" + "".join(
            f'<li><a href="{esc(s["url"])}" rel="nofollow noopener" target="_blank">{esc(s["title"])}</a></li>'
            for s in a["sources"]
        ) + "</ol></section>"
    related = [x for x in all_articles if x["slug"] != a["slug"]]
    tags = set(a.get("tags", []))
    # сначала статьи той же темы, внутри — по общим тегам
    related.sort(key=lambda x: (x.get("category") != a.get("category") or not a.get("category"),
                                -len(tags & set(x.get("tags", [])))))
    rel_html = ""
    if related:
        rel_html = "<section class=\"related\"><h2>Ещё по теме</h2>" + article_list(related[:4]) + "</section>"
    cover = ""
    if a.get("image"):
        credit = ""
        if a.get("image_credit"):
            credit = f'<figcaption><a href="{esc(a.get("image_credit_url", "#"))}" rel="nofollow noopener" target="_blank">{esc(a["image_credit"])}</a></figcaption>'
        cover = f'<figure class="cover"><img src="{esc(a["image"])}" alt="{esc(a.get("image_alt", a["title"]))}" width="1200" height="800">{credit}</figure>'
    crumb_cat = ""
    if a.get("category"):
        c = CATEGORIES[a["category"]]
        crumb_cat = f'<span>/</span><a href="/stati/{esc(c["slug"])}/">{esc(c["name"])}</a>'
    words = len(a["body"].split())
    minutes = max(1, round(words / 180))
    page = head(a.get("seo_title", a["title"]), a["description"], path, article_jsonld(a, BASE + path),
                a.get("image") or PORTRAIT or None)
    page += f"""<article class="post wrap narrow">
<p class="crumbs"><a href="/">Главная</a><span>/</span><a href="/stati/">Статьи</a>{crumb_cat}</p>
<h1>{esc(a["title"])}</h1>
<div class="byline">{portrait("avatar", 240, 240, small=True)}<div><b>{esc(SITE["author"])}</b><br><span class="muted">Тренер 17 лет · {ru_date(a["date"])} · {minutes} мин чтения</span></div></div>
{cover}
<div class="prose">
{body}
</div>
{faq}
{cta_html()}
{sources}
<aside class="author-box">{portrait("avatar", 240, 240, small=True)}<p><b>{esc(SITE["author"])}</b> — тренер со стажем 17 лет (онлайн и {esc(SITE["club"])}, {esc(SITE["city"])}). {esc(". ".join(SITE.get("credentials", [])))}. <a href="/#obo-mne">Подробнее об авторе</a></p></aside>
{rel_html}
</article>
"""
    page += foot()
    out = OUT / "stati" / a["slug"] / "index.html"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(page, encoding="utf-8")
    return path


def card_meta(a):
    cat = ""
    if a.get("category"):
        cat = f'<span class="card-cat">{esc(CATEGORIES[a["category"]]["name"])}</span>'
    return f'<span class="card-meta">{cat}<span class="card-date">{ru_date(a["date"])}</span></span>'


def article_list(items):
    return "<ul class=\"cards\">" + "".join(
        f'<li class="card reveal"><a href="/stati/{esc(a["slug"])}/">'
        f'{card_meta(a)}'
        f'<span class="card-title">{esc(a["title"])}</span>'
        f'<span class="card-text">{esc(a["description"])}</span>'
        f'<span class="card-more">Читать →</span></a></li>'
        for a in items
    ) + "</ul>"


def home_sections(html_text):
    """Делит home.md по заголовкам H2 на отдельные секции главной."""
    parts = re.split(r"(?=<h2)", html_text)
    out = []
    for part in parts:
        if not part.strip():
            continue
        m = re.match(r'<h2(?: id="([^"]+)")?>', part)
        sid = m.group(1) if m else ""
        cls = {"uslugi": "services", "obo-mne": "about"}.get(sid, "plain")
        if sid:
            part = part.replace(f' id="{sid}"', "", 1)
        id_attr = f' id="{sid}"' if sid else ""
        out.append(f'<section class="block {cls}"{id_attr}><div class="wrap">{part}</div></section>')
    return "\n".join(out)


def render_index(items):
    about = ""
    about_file = CONTENT / "pages" / "home.md"
    if about_file.exists():
        about = home_sections(markdown.markdown(about_file.read_text(encoding="utf-8"), extensions=["extra"]))
    person = {
        "@context": "https://schema.org",
        "@type": "Person",
        "name": SITE["author"],
        "jobTitle": SITE["author_role"],
        "url": BASE + "/",
        **({"image": BASE + PORTRAIT} if PORTRAIT else {}),
        **({"telephone": SITE["phone"]} if not placeholder(SITE.get("phone")) else {}),
        "address": {"@type": "PostalAddress", "addressLocality": SITE["city"], "addressCountry": "RU"},
        "sameAs": [u for u in (SITE.get("instagram"), SITE.get("club_trainer_url")) if not placeholder(u)],
        "hasCredential": SITE.get("credentials", []),
        "alumniOf": "Новосибирский государственный педагогический университет",
    }
    extra = f'<script type="application/ld+json">{json.dumps(person, ensure_ascii=False)}</script>'
    title = f"{SITE['author']} — тренер 17 лет | зал без мифов"
    first, last = SITE["author"].split(" ", 1)
    stats = "".join(
        f'<li class="stat reveal"><b>{esc(s["value"])}</b><span>{esc(s["label"])}</span></li>'
        for s in SITE.get("stats", [])
    )
    articles = ""
    if items:
        articles = (f'<section class="block" id="stati"><div class="wrap"><div class="block-head">'
                    f'<h2>Новые статьи</h2><a class="link-more" href="/stati/">Все статьи →</a></div>'
                    f'{article_list(items[:6])}</div></section>')
    page = head(title, SITE["tagline"], "/", extra, PORTRAIT or None)
    page += f"""<section class="hero"><div class="wrap hero-grid">
<div class="hero-text">
<p class="kicker">Тренер 17 лет · онлайн и {esc(SITE["city"])}</p>
<h1><span>{esc(first)}</span> <span class="accent">{esc(last)}</span></h1>
<p class="lead">{esc(SITE["tagline"])}</p>
<p class="club">Онлайн по всей России · лично в {esc(SITE["club"])}</p>
<div class="actions"><a class="btn btn-primary" href="/start/?s=home_hero" data-goal="home_hero_start">Выбрать формат работы →</a><a class="btn btn-ghost" href="/stati/">Читать статьи ({len(items)})</a></div>
</div>
<div class="hero-photo">
{portrait("photo", 960, 1280, eager=True)}
<span class="sticker">Мастер спорта России</span>
</div>
</div>
{f'<div class="wrap"><ul class="stats">{stats}</ul></div>' if stats else ""}
</section>
{offers_html()}
{about}
{reviews_html()}
<section class="block contacts-block" id="kontakty"><div class="wrap">
<h2>Контакты и личные тренировки в {esc(SITE["city"])}е</h2>
{messengers_html()}
{contacts_html()}
</div></section>
{articles}
"""
    page += foot()
    (OUT / "index.html").write_text(page, encoding="utf-8")


def category_nav(items, active=None):
    """Ряд тем над списком статей. Темы без статей не показываются."""
    counts = {}
    for a in items:
        if a.get("category"):
            counts[a["category"]] = counts.get(a["category"], 0) + 1
    if not counts:
        return ""
    links = [("/stati/", "Все", len(items), active is None)]
    links += [(f"/stati/{slug}/", c["name"], counts[slug], slug == active)
              for slug, c in CATEGORIES.items() if slug in counts]
    return '<nav class="cats" aria-label="Темы статей">' + "".join(
        f'<a href="{href}"{" class=\"on\" aria-current=\"page\"" if on else ""}>{esc(name)}<span>{n}</span></a>'
        for href, name, n, on in links
    ) + "</nav>"


def render_list(items):
    page = head(f"Статьи о тренировках и питании — {SITE['author']}",
                "Разборы про мышцы, суставы, спину, технику и питание — без мифов и воды.",
                "/stati/")
    empty = '<p class="muted">Статьи скоро появятся.</p>' if not items else ""
    page += (f'<section class="block page-head"><div class="wrap"><p class="kicker">Блог тренера</p>'
             f'<h1>Статьи</h1><p class="lead">Разборы про мышцы, суставы, спину, технику и питание — без мифов и воды.</p>'
             f'{category_nav(items)}{article_list(items)}{empty}</div></section>')
    page += foot()
    (OUT / "stati").mkdir(parents=True, exist_ok=True)
    (OUT / "stati" / "index.html").write_text(page, encoding="utf-8")


def render_categories(items):
    """Страница каждой темы со статьями: /stati/<slug>/. Возвращает пути для sitemap."""
    paths = []
    for slug, c in CATEGORIES.items():
        own = [a for a in items if a.get("category") == slug]
        if not own:
            continue
        path = f"/stati/{slug}/"
        crumbs = {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": "Главная", "item": BASE + "/"},
                {"@type": "ListItem", "position": 2, "name": "Статьи", "item": BASE + "/stati/"},
                {"@type": "ListItem", "position": 3, "name": c["name"], "item": BASE + path},
            ],
        }
        extra = f'<script type="application/ld+json">{json.dumps(crumbs, ensure_ascii=False)}</script>'
        page = head(f"{c['name']}: статьи тренера — {SITE['author']}", c["description"], path, extra)
        page += (f'<section class="block page-head"><div class="wrap">'
                 f'<p class="crumbs"><a href="/">Главная</a><span>/</span><a href="/stati/">Статьи</a></p>'
                 f'<h1>{esc(c["name"])}</h1><p class="lead">{esc(c["description"])}</p>'
                 f'{category_nav(items, slug)}{article_list(own)}</div></section>')
        page += foot()
        out = OUT / "stati" / slug / "index.html"
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(page, encoding="utf-8")
        paths.append((path, max(a.get("updated", a["date"]) for a in own)))
    return paths


def render_sitemap(paths):
    today = dt.date.today().isoformat()
    urls = "".join(f"<url><loc>{BASE}{p}</loc><lastmod>{d or today}</lastmod></url>" for p, d in paths)
    (OUT / "sitemap.xml").write_text(
        f'<?xml version="1.0" encoding="UTF-8"?>\n'
        f'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{urls}</urlset>\n',
        encoding="utf-8")
    (OUT / "robots.txt").write_text(
        "User-agent: *\n"
        "Allow: /\n\n"
        "User-agent: Yandex\n"
        "Allow: /\n"
        "Clean-param: fbclid&s&utm_source&utm_medium&utm_campaign&utm_content&utm_term&yclid&gclid&etext\n\n"
        f"Sitemap: {BASE}/sitemap.xml\n",
        encoding="utf-8",
    )


def render_404():
    page = head("Страница не найдена", "Такой страницы нет.", "/404.html",
                extra='<meta name="robots" content="noindex">')
    page += ('<section class="block page-head"><div class="wrap"><p class="kicker">Ошибка 404</p>'
             '<h1>Такой страницы нет</h1><p><a class="btn btn-primary" href="/stati/">Все статьи</a></p>'
             '</div></section>')
    page += foot()
    (OUT / "404.html").write_text(page, encoding="utf-8")


def main():
    if OUT.exists():
        shutil.rmtree(OUT)
    shutil.copytree(ROOT / "static", OUT)
    photos = CONTENT / "photos"
    if photos.exists():
        shutil.copytree(photos, OUT / "photos", ignore=shutil.ignore_patterns("*.csv", "*.md"))
    items = load_articles()
    paths = [("/", None), ("/stati/", None)]
    for a in items:
        paths.append((render_article(a, items), a.get("updated", a["date"])))
    render_index(items)
    render_list(items)
    paths += render_categories(items)
    render_404()
    render_sitemap(paths)
    print(f"Готово: {len(items)} статей в {OUT}")


if __name__ == "__main__":
    main()
