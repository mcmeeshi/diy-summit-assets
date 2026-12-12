"""Render DIY Trip Summit speaker graphics for one summit day as PNGs.

Run by hand (not by the publish workflow). Ask Claude to "render the Day N
graphics" after the publish workflow has refreshed the JSON files.

Reads the Airtable-published data in the diy-summit-assets repo
(schedule.json, sessions.json, speakers.json, images/speakers/*.jpg)
and writes, for that day:
  feed/story speaker cards for every single session,
  one experts card per compilation session,
  the day lineup, and the all-speakers grid.

Usage: python3 scripts/render_graphics.py --day 1 [--out DIR] [--repo PATH]
  --repo defaults to this repo; --out defaults to "Day N graphics" in the
  current folder. Output PNGs are NOT committed to the repo.

Needs: pip install playwright (plus Chrome, or `playwright install chromium`),
and the Montserrat and Aleo fonts installed locally (Google Fonts).

Hardcoded per-cycle values: SUMMIT_DATES and the ASIA 2027 header text below.
Hosts' brand always shows as HOST_BRAND.
"""
import argparse, html, json, os, re
from playwright.sync_api import sync_playwright

HOST_BRAND = "Intentional Travelers"
# Graphics-only brand names, by speaker slug. Used over the Airtable brand.
BRAND_OVERRIDES = {
    "daniel-burnham": "Daily Drop",
    "john-and-kate": "Full-time travelers",
}
SUMMIT_DATES = "Jan 12–14, 2027"
CTA = "Save your free seat at diytripsummit.com ›"
BLUE, LIME, GOLD, INK, OFF = "#4e6180", "#D4E17D", "#F2C181", "#313D41", "#f6f5f3"
FONTS = "body{margin:0} *{box-sizing:border-box}"

e = html.escape


def slugify(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def load(repo, day):
    sched = json.load(open(os.path.join(repo, "schedule.json")))
    sessions = json.load(open(os.path.join(repo, "sessions.json")))["sessions"]
    speakers = {s["slug"]: s for s in json.load(open(os.path.join(repo, "speakers.json")))["speakers"]}
    d = next(x for x in sched["days"] if x["n"] == day)
    ss = [s for s in sessions if s["day"] == day]
    ss.sort(key=lambda s: (s["display_order"] is None, s["display_order"] or 0, s["sort_rank"]))
    return sched, d, ss, speakers


def person(speakers, slug, repo):
    p = speakers.get(slug, {"name": slug, "brand": "", "role": "speaker", "country": ""})
    photo = os.path.join(repo, "images", "speakers", slug + ".jpg")
    brand = HOST_BRAND if p.get("role") == "host" else BRAND_OVERRIDES.get(slug, p.get("brand", ""))
    return {"slug": slug, "name": p["name"], "brand": brand, "role": p.get("role", ""),
            "country": p.get("country", ""),
            "photo": "file://" + photo if os.path.exists(photo) else ""}


def avatar(p, size, border):
    style = (f"width:{size}px;height:{size}px;border-radius:50%;border:{border}px solid #fff;"
             f"flex-shrink:0;box-shadow:0 6px 16px rgba(49,61,65,.13);background:{LIME};")
    if p["photo"]:
        return f'<img src="{p["photo"]}" style="{style}object-fit:cover;display:block">'
    initials = "".join(w[0] for w in p["name"].split()[:2]).upper()
    return (f'<div style="{style}display:flex;align-items:center;justify-content:center;'
            f'font-size:{size//3}px;font-weight:800;color:{INK}">{e(initials)}</div>')


def page(w, h, body):
    return (f'<!doctype html><html><head><meta charset="utf-8"><style>{FONTS}</style></head>'
            f'<body><div id="card" style="width:{w}px;height:{h}px;background:{OFF};display:flex;'
            f'flex-direction:column;font-family:Montserrat,sans-serif;color:{INK};overflow:hidden">'
            f'{body}</div></body></html>')


def top_bar():
    return (f'<div style="height:110px;flex-shrink:0;background:{BLUE};display:flex;align-items:center;'
            f'justify-content:space-between;padding:0 64px">'
            f'<div style="font-size:28px;font-weight:800;letter-spacing:.12em;color:#fff">D.I.Y. TRIP SUMMIT '
            f'<span style="color:{LIME}">· ASIA 2027</span></div>'
            f'<div style="font-size:20px;font-weight:700;letter-spacing:.14em;color:#fff">FREE ONLINE EVENT</div></div>')


def bottom_band(line1, h=150, s1=28, s2=26):
    return (f'<div style="height:{h}px;flex-shrink:0;background:{LIME};display:flex;flex-direction:column;'
            f'align-items:center;justify-content:center;gap:8px">'
            f'<div style="font-size:{s1}px;font-weight:800;letter-spacing:.04em">{e(line1)}</div>'
            f'<div style="font-size:{s2}px;font-weight:600">{e(CTA)}</div></div>')


def pill(text, size=26, pad="14px 34px"):
    return (f'<div style="background:{GOLD};font-size:{size}px;font-weight:800;letter-spacing:.16em;'
            f'padding:{pad};border-radius:999px;flex-shrink:0">{e(text)}</div>')


def title_size(t, sizes):
    n = len(t)
    return sizes[0] if n <= 40 else sizes[1] if n <= 72 else sizes[2]


def speaker_card(s, ppl, day, theme, story=False):
    names = " & ".join(p["name"] for p in ppl)
    brands = " · ".join(dict.fromkeys(p["brand"] for p in ppl if p["brand"]))
    t = s["title"]
    if story:
        head = (f'<div style="height:300px;flex-shrink:0;background:{BLUE};display:flex;flex-direction:column;'
                f'align-items:center;justify-content:flex-end;gap:10px;padding-bottom:44px">'
                f'<div style="font-size:38px;font-weight:800;letter-spacing:.12em;color:#fff">D.I.Y. TRIP SUMMIT</div>'
                f'<div style="font-size:24px;font-weight:700;letter-spacing:.18em;color:{LIME}">ASIA 2027 · FREE ONLINE EVENT</div></div>')
        size, photo, ts, ns, bs, gap, pad = (30, 560, title_size(t, (76, 62, 50)), 38, 30, 28, "40px 80px")
        foot = (f'<div style="height:340px;flex-shrink:0;background:{LIME};display:flex;flex-direction:column;'
                f'align-items:center;gap:12px;padding-top:50px">'
                f'<div style="font-size:32px;font-weight:800;letter-spacing:.04em">{SUMMIT_DATES}</div>'
                f'<div style="font-size:30px;font-weight:600">{e(CTA)}</div></div>')
        w, h = 1080, 1920
    else:
        head = top_bar()
        size, photo, ts, ns, bs, gap, pad = (26, 480, title_size(t, (66, 54, 44)), 32, 26, 28, "40px 72px")
        foot = bottom_band(f"{SUMMIT_DATES} · Free online summit")
        w, h = 1080, 1350
    body = (f'{head}<div id="fit" style="flex:1;min-height:0;display:flex;flex-direction:column;align-items:center;'
            f'justify-content:center;gap:{gap}px;padding:{pad}">'
            f'{pill(f"DAY {day} · {theme}", size, "16px 40px" if story else "14px 34px")}'
            f'{avatar(ppl[0], photo, 14 if story else 12)}'
            f'<div style="font-family:Aleo,serif;font-weight:500;font-size:{ts}px;line-height:1.12;text-align:center;'
            f'max-width:920px">{e(t)}</div>'
            f'<div style="display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center">'
            f'<div style="font-size:{ns}px;font-weight:700">with {e(names)}</div>'
            f'<div style="font-size:{bs}px;font-weight:600;color:{BLUE}">{e(brands)}</div></div></div>{foot}')
    return page(w, h, body)


def label_for(p):
    if p["role"] == "host":
        return "Your Host"
    if p["role"] == "expert" and p["country"]:
        return f'{p["country"]} Expert'
    return p["brand"]


def grid_card(heading, sub, ppl, day, theme, cols, photo, name_px, label_px, brand_line=False):
    cells = ""
    for p in ppl:
        extra = (f'<div style="font-size:15px;font-weight:500;line-height:1.2">{e(p["brand"])}</div>'
                 if brand_line and p["role"] != "host" else "")
        cells += (f'<div style="display:flex;flex-direction:column;align-items:center;text-align:center;gap:2px">'
                  f'<div style="margin-bottom:6px">{avatar(p, photo, 5)}</div>'
                  f'<div style="font-size:{name_px}px;font-weight:700;line-height:1.2">{e(p["name"])}</div>'
                  f'<div style="font-size:{label_px}px;font-weight:700;color:{BLUE};line-height:1.2">{e(label_for(p))}</div>'
                  f'{extra}</div>')
    subhtml = f'<div style="font-size:24px;font-weight:500">{e(sub)}</div>' if sub else ""
    body = (f'{top_bar()}<div id="fit" style="flex:1;min-height:0;display:flex;flex-direction:column;align-items:center;'
            f'justify-content:center;gap:26px;padding:24px 56px">'
            f'<div style="display:flex;flex-direction:column;align-items:center;gap:14px;text-align:center">'
            f'{pill(f"DAY {day} · {theme}", 22, "12px 28px")}'
            f'<div style="font-family:Aleo,serif;font-weight:500;font-size:50px;line-height:1.12;max-width:920px">{e(heading)}</div>'
            f'{subhtml}</div>'
            f'<div style="display:grid;grid-template-columns:repeat({cols},minmax(0,1fr));gap:18px 14px;width:100%">'
            f'{cells}</div></div>{bottom_band(f"{SUMMIT_DATES} · Free online summit", 120, 26, 24)}')
    return page(1080, 1350, body)


def lineup_card(rows, day, theme, sub, live_line):
    items = ""
    for i, (s, ppl, kind) in enumerate(rows):
        last = i == len(rows) - 1
        border = "" if last else "border-bottom:2px solid #e9e7e4;"
        if kind == "compilation":
            experts = [p for p in ppl if p["role"] == "expert"]
            av = (f'<div style="width:64px;height:64px;border-radius:50%;background:{BLUE};color:#fff;display:flex;'
                  f'flex-direction:column;align-items:center;justify-content:center;flex-shrink:0;border:3px solid #fff">'
                  f'<div style="font-size:24px;font-weight:800;line-height:1">{len(experts)}</div>'
                  f'<div style="font-size:9px;font-weight:700;letter-spacing:.1em">EXPERTS</div></div>')
            hosts = [p["name"].split()[0] for p in ppl if p["role"] == "host"]
            who = (" + ".join(hosts) + " + " if hosts else "") + f"{len(experts)} Destination Experts"
        else:
            p0 = dict(ppl[0])
            av = avatar(p0, 64, 3).replace("box-shadow:0 6px 16px rgba(49,61,65,.13);", "")
            names = " & ".join(p["name"] for p in ppl)
            brands = " · ".join(dict.fromkeys(p["brand"] for p in ppl if p["brand"]))
            who = f"{names} · {brands}" if brands else names
        items += (f'<div style="display:flex;align-items:center;gap:22px;padding:8px 0;{border}">{av}'
                  f'<div style="display:flex;flex-direction:column;gap:3px">'
                  f'<div style="font-size:24px;font-weight:700;line-height:1.2">{e(s["title"])}</div>'
                  f'<div style="font-size:19px;font-weight:600;color:{BLUE}">{e(who)}</div></div></div>')
    body = (f'{top_bar()}<div style="padding:40px 64px 20px;display:flex;align-items:center;gap:24px">'
            f'{pill(f"DAY {day}", 22, "12px 26px")}<div style="display:flex;flex-direction:column;gap:4px">'
            f'<div style="font-family:Aleo,serif;font-weight:500;font-size:60px;line-height:1.05">{e(theme)}</div>'
            f'<div style="font-size:21px;font-weight:500">{e(sub)}</div></div></div>'
            f'<div id="fit" style="flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;padding:0 64px">'
            f'{items}</div>'
            f'<div style="height:130px;flex-shrink:0;background:{LIME};display:flex;flex-direction:column;align-items:center;'
            f'justify-content:center;gap:8px">'
            + (f'<div style="font-size:24px;font-weight:700">{e(live_line)}</div>'
               f'<div style="font-size:24px;font-weight:600">{e(SUMMIT_DATES)} · {e(CTA)}</div>' if live_line else
               f'<div style="font-size:26px;font-weight:800;letter-spacing:.04em">{e(SUMMIT_DATES)} · Free online summit</div>'
               f'<div style="font-size:24px;font-weight:600">{e(CTA)}</div>')
            + '</div>')
    return page(1080, 1350, body)


def build(repo, day):
    sched, d, ss, speakers = load(repo, day)
    theme = d["theme"]
    cards = {}
    rows, singles_people, experts, hosts, panelists = [], [], [], [], []
    for s in ss:
        ppl = [person(speakers, x, repo) for x in s["speakers"]]
        for p in ppl:
            if p["role"] == "host" and p["slug"] not in [h["slug"] for h in hosts]:
                hosts.append(p)
        if s["kind"] == "single":
            cards[f"day{day}-feed-{s['speakers'][0]}"] = speaker_card(s, ppl, day, theme)
            cards[f"day{day}-story-{s['speakers'][0]}"] = speaker_card(s, ppl, day, theme, story=True)
            rows.append((s, ppl, "single"))
            singles_people += [p for p in ppl if p["role"] != "host"]
        elif s["kind"] == "compilation":
            cards[f"day{day}-experts-{slugify(s['title'])[:50].strip('-')}"] = grid_card(
                s["title"], f"Short, actionable tips from {sum(p['role'] == 'expert' for p in ppl)} Destination Experts in one session",
                sorted(ppl, key=lambda p: p["role"] != "host"), day, theme, 4, 124, 20, 17, brand_line=True)
            rows.append((s, ppl, "compilation"))
            experts += [p for p in ppl if p["role"] == "expert"]
        elif s["kind"] == "live_panel":
            for p in ppl:
                if p["role"] != "host":
                    p["panel"] = True
                    panelists.append(p)
    sub = d["blurb"].split(". ")[0].split(" with ")[0].rstrip(".") + "."
    live = d.get("live_call", {})
    # Day 1's kickoff call is named; panel days leave the live session off the lineup.
    live_line = "Plus a live kickoff call on Zoom with Jedd & Michelle" if day == 1 else ""
    cards[f"day{day}-lineup"] = lineup_card(rows, day, theme, sub, live_line)
    seen, everyone = set(), []
    for p in hosts + singles_people + experts + panelists:
        if p["slug"] not in seen:
            seen.add(p["slug"]); everyone.append(p)
    n = len(everyone)
    cols, photo = (4, 150) if n <= 12 else (5, 128) if n <= 20 else (6, 96)
    cards[f"day{day}-all-speakers"] = grid_card(f"Meet your Day {day} speakers", "", everyone, day, theme,
                                                cols, photo, 17 if cols < 6 else 15, 14 if cols < 6 else 13)
    return cards


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", default=os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    ap.add_argument("--day", type=int, required=True)
    ap.add_argument("--out")
    a = ap.parse_args()
    a.out = a.out or f"Day {a.day} graphics"
    os.makedirs(a.out, exist_ok=True)
    cards = build(a.repo, a.day)
    with sync_playwright() as pw:
        chrome = "/usr/bin/google-chrome"
        kw = {"executable_path": chrome} if os.path.exists(chrome) else {}
        b = pw.chromium.launch(args=["--allow-file-access-from-files"], **kw)
        pg = b.new_page(viewport={"width": 1080, "height": 1920})
        for name, doc in cards.items():
            f = os.path.join(a.out, name + ".html")
            open(f, "w").write(doc)
            pg.goto("file://" + f)
            pg.wait_for_load_state("networkidle")
            over = pg.evaluate("() => { const el = document.getElementById('fit'); return el ? el.scrollHeight - el.clientHeight : 0 }")
            pg.locator("#card").screenshot(path=os.path.join(a.out, name + ".png"))
            os.remove(f)
            print(("OVERFLOW %dpx  " % over if over > 0 else "ok  ") + name)
        b.close()


if __name__ == "__main__":
    main()
