#!/usr/bin/env python3
"""Build speakers.json, sessions.json, bonuses.json, sponsors.json,
learn-blocks.html (copy-ready HTML for each presentation's ThriveCart Learn
lesson) and fcp-claim-blocks.html (copy-ready HTML for each contributor's First
Class Pass bonus lesson) from Airtable.

Run by .github/workflows/publish-page-data.yml, which is triggered by the
"Run workflow" button on the repo's Actions tab (or on a schedule).

Needs one environment variable: AIRTABLE_TOKEN, a personal access token with
data.records:read on the Summit '27 base. It is stored as a repository secret,
never in this file.

NOT written here: schedule.json. That is hand-maintained config - day themes,
live call headings and topics, CTA labels, directory grouping. This script
must never touch it.

Keep in step with:
  - the full-name-slug formula in Presenter RSVP
  - the headshot filenames in images/speakers/
  - slugify() below
All three must produce the same slug for the same person.
"""

import json
import os
import re
import sys
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, timezone, datetime

BASE_ID = "appdsDc03ICCZXKIk"

TABLES = {
    "speakers": "tbl3Rd8YmbRulsT0I",   # Summit Speakers
    "rsvp": "tbl3GUUz1HoTZ8wPR",       # Presenter RSVP
    "topics": "tblECEvjfx8E5DG84",     # Presentation Topics
    "bonuses": "tbljyR77IdURVWOwX",    # Contributor Submission
    "submissions": "tbldNdYTqiyPoUgyb",  # Video Submissions
}

# Sponsors is fetched separately (see main), filtered to ticked records only,
# because the table also holds every outreach prospect ever pitched.
SPONSORS_TABLE = "tblSbKXbeJh6qnANH"

CYCLE = "2027"
REGION = "Asia"

# Michelle and Jedd. Their own live calls are left off their talk lists.
HOSTS = {"recs6qFPPvjw2cINp", "recjZz5yacXn1lxss"}

DAY_FROM_THEME = {"Dream (Day 1)": 1, "Plan (Day 2)": 2, "Go (Day 3)": 3}
ROLE_RANK = {"host": 0, "sponsor": 1, "expert": 2, "speaker": 2}
KIND_RANK = {"single": 0, "compilation": 1, "live_panel": 2}

# How a session's kind is spotted in the Presentation Topic title. These are
# per-summit conventions, not fixed rules - confirm them with Michelle at the
# start of a cycle rather than assuming last year's. Set them here, and nowhere
# else: the renderer reads "kind" out of sessions.json and never re-derives it.
GROUP_MARKERS = ["\U0001F465"]                       # 👥 = multi-speaker session
LIVE_SESSION_PREFIXES = ["live panel:", "live call:"]  # + a marker = that day's Zoom call

# First Class Pass bonuses (Contributor Submission). A bonus is published when
# Product Test Status says it is approved, unless its Category is one of the
# excluded values (Michelle's own bonuses get their own feature on the page).
BONUS_APPROVED = "Approved for First Class Pass"
BONUS_EXCLUDED_CATEGORIES = {"Separate callout on page"}
BONUS_SPONSOR_FIELD = "Sponsor?"   # checkbox; ticked = SPONSOR label
# Bonus images keep the filename of the Product Img attachment in Airtable,
# so whoever uploads them to the repo never has to rename anything.
BONUS_IMAGE_DIR = "images/bonuses"

# Claim blocks: one copy-ready lesson block per contributor bonus, for the
# First Class Pass course in ThriveCart Learn (Academy from the next summit).
# Same Contributor Submission records as the sales page, minus Not usable, and
# shown before approval so descriptions can be reviewed early. Our own bonuses
# (the excluded categories above) are duplicated by hand each cycle instead.
PAGES_URL = "https://mcmeeshi.github.io/diy-summit-assets"
CLAIM_FILE = "fcp-claim-blocks.html"
CLAIM_SKIPPED_STATUS = {"Not usable"}
# Shown on "Deadline for this offer:" when Expires? is blank. Blank usually
# means no expiration, so this stays empty and the line is left out.
CLAIM_DEFAULT_DEADLINE = ""
CLAIM_INTRO = ("To access First Class Pass premium resources, please sign up "
               "individually for each offer that interests you.")
CLAIM_BUTTON = "CLAIM THIS OFFER &gt;"

# Sponsor logo strip (Sponsors table). Only records whose Status is Paid are
# published, so the outreach prospects in the same table never reach the site.
# In-kind sponsors must be set to Paid too, and last cycle's sponsors who are
# not returning must be moved off Paid at the start of a new cycle.
SPONSOR_STATUS_FIELD = "Status"
SPONSOR_STATUS_SHOWN = "Paid"
SPONSOR_LINK_FIELD = "Website"                      # URL the logo opens
SPONSOR_ORDER_FIELD = "\u2699\ufe0f Order On Website"  # ⚙️ Order On Website; blank sorts alphabetically after the numbered ones
# Logos go in images/sponsors/<slug>.png - slug from Company, same rule as
# speakers ("Vim & Vigr" -> vim-vigr). PNG so transparent backgrounds survive.
SPONSOR_LOGO_DIR = "images/sponsors"


# Session pages (one Squarespace page per presentation, plus its Learn lesson).
# The video comes from this Presentation Topics field: paste the Screenpal embed
# code or watch link, only the video ID is kept.
VIDEO_FIELD = "Screenpal Video"


# --------------------------------------------------------------- fetching --

class FieldMissing(Exception):
    """The formula named a field the table does not have (Airtable 422)."""


def fetch_table(token, table_id, formula=None):
    """Every record in one table, following pagination. With formula, only
    the matching records - and FieldMissing if the formula names a field the
    table does not have, so the caller can report it instead of failing."""
    records, offset = [], None
    while True:
        params = {"pageSize": "100"}
        if formula:
            params["filterByFormula"] = formula
        if offset:
            params["offset"] = offset
        url = (
            f"https://api.airtable.com/v0/{BASE_ID}/{table_id}"
            f"?{urllib.parse.urlencode(params)}"
        )
        req = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}"})
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                payload = json.load(resp)
        except urllib.error.HTTPError as err:
            body = err.read().decode("utf-8", "replace")[:400]
            if formula and err.code == 422 and "UNKNOWN_FIELD_NAME" in body:
                raise FieldMissing(body)
            raise SystemExit(
                f"Airtable returned {err.code} for table {table_id}.\n{body}\n\n"
                "401 or 403 usually means the token is missing, expired, or has no "
                "access to this base. Check the AIRTABLE_TOKEN repository secret."
            )
        records.extend(payload.get("records", []))
        offset = payload.get("offset")
        if not offset:
            return records


# ---------------------------------------------------------------- helpers --

def clean_name(n):
    return re.sub(r"\s*\(host\)\s*$", "", str(n or "").strip(), flags=re.I)


def slugify(name):
    """Strip accents, drop "(host)", remove anything that is not a letter,
    number, space or hyphen, then collapse whitespace to hyphens.
    "Tyke & Tina" -> "tyke-tina"."""
    s = unicodedata.normalize("NFKD", str(name or "")).encode("ascii", "ignore").decode()
    s = re.sub(r"\(host\)", "", s, flags=re.I)
    s = re.sub(r"[^\w\s-]", "", s).strip().lower()
    s = re.sub(r"[\s_]+", "-", s)
    return re.sub(r"-+", "-", s).strip("-")


def clean_title(t):
    t = re.sub(r"^[^\w(]+", "", str(t or ""))              # leading emoji / marker
    t = re.sub(r"\s*\(Destination Experts\)\s*$", "", t)   # group suffix
    return re.sub(r"\s+", " ", t).strip()


def session_kind(raw_title):
    """A marker in the title decides this, never the number of speakers -
    counting breaks on co-presented sessions. Markers are configured above."""
    raw = str(raw_title or "")
    clean = clean_title(raw).lower()
    marked = any(m in raw for m in GROUP_MARKERS)
    if not marked:
        return "single"
    if any(clean.startswith(p) for p in LIVE_SESSION_PREFIXES):
        return "live_panel"
    return "compilation"


def role_of(record_id, types):
    if record_id in HOSTS:
        return "host"
    if "Sponsor speaker" in types:
        return "sponsor"
    if "Destination clip" in types:
        return "expert"
    return "speaker"


def normalize_url(raw):
    """(url, notes). Adds a missing scheme, upgrades http, lowercases the host,
    leaves the path alone because @handles are case sensitive. Never guesses at
    a spelling - suspicious values are reported, not corrected."""
    notes, u = [], str(raw or "").strip()
    if not u:
        return "", notes
    m = re.search(r"https?://\S+", u, flags=re.I)
    if m:
        if m.group(0) != u:
            notes.append("URL extracted from surrounding text")
        u = m.group(0)
    else:
        u = u.split(",")[0].strip()
        notes.append("added https:// (no scheme submitted)")
        u = "https://" + u
    parts = urllib.parse.urlsplit(u)
    scheme = parts.scheme.lower()
    if scheme == "http":
        scheme = "https"
        notes.append("http upgraded to https")
    host = parts.netloc.lower()
    if host != parts.netloc:
        notes.append("host lowercased")
    return urllib.parse.urlunsplit((scheme, host, parts.path, parts.query, parts.fragment)), notes


def f(record, name, default=""):
    """One field out of a REST API record."""
    return record.get("fields", {}).get(name, default)


# ------------------------------------------------------------------ build --

def build(speaker_rows, rsvp_rows, topic_rows):
    """Pure transform, so it can be tested without touching the network."""
    link_report = []

    # RSVP keyed by the Summit Speakers record it links to. RSVP wins for brand
    # and link, because that is what the speaker submitted about themselves.
    rsvp_by_speaker = {}
    for r in rsvp_rows:
        for linked_id in f(r, "Full Name", []) or []:
            rsvp_by_speaker[linked_id] = r

    speakers, by_id = [], {}
    for row in speaker_rows:
        if not f(row, "Confirmed '27?", False):
            continue

        raw_name = f(row, "Name")
        name = clean_name(raw_name)
        types = f(row, "Speaker Type", []) or []
        rsvp = rsvp_by_speaker.get(row["id"])

        brand = (f(rsvp, "Brand") if rsvp else "").strip() or str(f(row, "Brand")).strip()
        raw_link = (f(rsvp, "Link") if rsvp else "").strip() or str(f(row, "Website")).strip()
        url, notes = normalize_url(raw_link)
        if notes:
            link_report.append({"who": name, "raw": raw_link, "url": url, "notes": notes})

        rec = {
            "slug": slugify(name),
            "name": name,
            "brand": brand,
            "role": role_of(row["id"], types),
            "country": str(f(row, "Topic to pitch")).strip() if "Destination clip" in types else "",
            "link": url,
            "photo": "",
            "bio": (f(rsvp, "Bio") if rsvp else "").strip(),
            "has_rsvp": rsvp is not None,
            "has_headshot": bool(rsvp and (f(rsvp, "Headshot", []) or [])),
            "airtable_id": row["id"],
            "talk_titles": [],
        }
        by_id[row["id"]] = rec
        speakers.append(rec)

    sessions = []
    for row in topic_rows:
        raw_title = f(row, "Presentation Topic")
        day = DAY_FROM_THEME.get(str(f(row, "Theme")))
        if not day:
            continue                                  # no theme yet, no day to place it on
        cast = [by_id[s] for s in (f(row, "Speaker", []) or []) if s in by_id]
        if not cast:
            continue                                  # unclaimed topic

        page_url = ""
        raw_page = str(f(row, "Squarespace Page")).strip()
        if raw_page:
            page_url, page_notes = normalize_url(raw_page)
            if page_notes:
                link_report.append({
                    "who": clean_title(raw_title), "raw": raw_page,
                    "url": page_url, "notes": page_notes,
                })

        ord_raw = f(row, "Display Order for Schedule", None)
        try:
            display_order = int(ord_raw) if ord_raw not in (None, "") else None
        except (TypeError, ValueError):
            display_order = None

        sessions.append({
            "id": row["id"],
            "title": clean_title(raw_title),
            "day": day,
            "kind": session_kind(raw_title),
            "sort_rank": min(ROLE_RANK[p["role"]] for p in cast),
            "display_order": display_order,
            "page_url": page_url,
            "speakers": [p["slug"] for p in cast],
        })

    sessions.sort(key=lambda s: (
        s["day"],
        s["display_order"] if s["display_order"] is not None else 9999,
        KIND_RANK[s["kind"]],
        s["sort_rank"],
        s["title"],
    ))

    # Talk titles on the directory card: a host's own live call is left off,
    # and any other panelist shows "Expert Panelist" rather than the panel
    # title, because a panel has no individual topic.
    by_slug = {p["slug"]: p for p in speakers}
    for s in sessions:
        for slug in s["speakers"]:
            p = by_slug.get(slug)
            if not p:
                continue
            if s["kind"] == "live_panel":
                if p["role"] == "host":
                    continue
                label = "Expert Panelist"
            else:
                label = s["title"]
            if label not in p["talk_titles"]:
                p["talk_titles"].append(label)

    speakers.sort(key=lambda p: p["name"].lower())
    return speakers, sessions, link_report


# ---------------------------------------------------------------- bonuses --

_ESCAPABLE = r"\\`*_{}\[\]()#+\-.!~>|"


def _inline(text, links=False):
    """Escape HTML, then apply the few inline marks Airtable rich text uses.
    By default links keep their text but lose the href: an outbound link on a
    checkout page sends buyers away before they pay. links=True keeps them
    (claim pages, which only buyers see), for http(s) and mailto only."""
    held = []

    def hold(m):
        held.append(m.group(1))
        return f"\x00{len(held) - 1}\x00"

    t = re.sub(r"\\([" + _ESCAPABLE + r"])", hold, text)
    t = t.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")
    def link(m):
        href = m.group(2).strip()
        if links and re.match(r"(https?://|mailto:)", href, flags=re.I):
            return (f'<a href="{href}" target="_blank" rel="noopener" '
                    f'style="color:#657a9d;text-decoration:underline;">{m.group(1)}</a>')
        return m.group(1)

    t = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", link, t)
    t = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", t)
    t = re.sub(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])", r"<em>\1</em>", t)
    t = re.sub(r"(?<!\w)_(?!\s)(.+?)(?<!\s)_(?!\w)", r"<em>\1</em>", t)
    t = re.sub(r"\x00(\d+)\x00", lambda m: held[int(m.group(1))]
               .replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;"), t)
    return t


def rich_to_html(md, links=False):
    """Airtable rich text (markdown) -> a small, safe HTML subset:
    p, ul/ol/li, strong, em. Each line is its own paragraph, because that is
    how contributors' line breaks read in Airtable. A line starting with a
    dash is a bullet even when Airtable escaped it as "\\-"."""
    out, items, kind = [], [], None

    def flush():
        nonlocal items, kind
        if items:
            out.append(f"<{kind}>" + "".join(f"<li>{i}</li>" for i in items) + f"</{kind}>")
        items, kind = [], None

    for raw in str(md or "").replace("\r", "").split("\n"):
        line = raw.replace("\u00a0", " ").strip()
        if not line:
            flush()
            continue
        bullet = re.match(r"^(?:\\?[-*\u2022\u00b7])\s+(.*)$", line)
        number = re.match(r"^\d+[.)]\s+(.*)$", line)
        if bullet or number:
            want = "ul" if bullet else "ol"
            if kind and kind != want:
                flush()
            kind = want
            items.append(_inline((bullet or number).group(1).strip(), links))
            continue
        flush()
        line = re.sub(r"^#+\s+", "", line)
        out.append(f"<p>{_inline(line, links)}</p>")
    flush()
    return "".join(out)


def build_bonuses(rows):
    """Approved, non-excluded Contributor Submission records, in Display
    ranking order (blank sinks to the bottom). Pure, so it can be tested."""
    bonuses, issues = [], {"no_title": [], "no_category": [], "no_brand": [],
                           "no_rank": [], "no_description": [], "no_image": [],
                           "shared_image": []}
    by_image = {}
    for r in rows:
        status = f(r, "Product Test Status") or ""
        if status != BONUS_APPROVED:
            continue
        category = str(f(r, "Category") or "").strip()
        if category in BONUS_EXCLUDED_CATEGORIES:
            continue
        title = str(f(r, "Product") or "").strip()
        if not title:
            issues["no_title"].append(r["id"])
            continue
        brand = str(f(r, "Brand") or "").strip()
        rank = f(r, "Display ranking", None)
        try:
            rank = int(rank) if rank not in (None, "") else None
        except (TypeError, ValueError):
            rank = None
        description = rich_to_html(f(r, "Product description"))

        attachments = f(r, "Product Img", []) or []
        image = str(attachments[0].get("filename", "")).strip() if attachments else ""
        if image:
            by_image.setdefault(image, []).append(title)
        else:
            issues["no_image"].append(title)

        if not category:
            issues["no_category"].append(title)
        if not brand:
            issues["no_brand"].append(title)
        if rank is None:
            issues["no_rank"].append(title)
        if not description:
            issues["no_description"].append(title)

        bonuses.append({
            "title": title,
            "image": image,
            "brand": brand,
            "category": category,
            "sponsor": bool(f(r, BONUS_SPONSOR_FIELD, False)),
            "rank": rank,
            "description_html": description,
            "airtable_id": r["id"],
        })

    # Two bonuses whose attachments share a filename (Canva's "1.png") would
    # both show whichever file is in the repo. Report it; rename in Airtable.
    issues["shared_image"] = [f"`{img}` ({' / '.join(t)})" for img, t in by_image.items() if len(t) > 1]

    bonuses.sort(key=lambda b: (b["rank"] if b["rank"] is not None else 99999, b["title"].lower()))
    return bonuses, issues


def build_sponsors(rows):
    """Paid Sponsors records, in website order then alphabetical. Pure."""
    sponsors, issues = [], {"no_link": [], "tracking": [], "no_order": [], "slug_clash": []}
    seen = {}
    for r in rows:
        if f(r, SPONSOR_STATUS_FIELD) != SPONSOR_STATUS_SHOWN:
            continue
        name = str(f(r, "Company") or "").strip()
        if not name:
            continue
        slug = slugify(name)
        seen.setdefault(slug, []).append(name)

        link, notes = normalize_url(f(r, SPONSOR_LINK_FIELD))
        if not link:
            issues["no_link"].append(name)
        elif re.search(r"[?&](srsltid|utm_[a-z]+|gclid|fbclid)=", link, flags=re.I):
            # Copied from a search result rather than the sponsor's own link.
            # Reported, never stripped - an affiliate link can look similar.
            issues["tracking"].append(f"{name} → `{link}`")

        order = f(r, SPONSOR_ORDER_FIELD, None)
        try:
            order = float(order) if order not in (None, "") else None
        except (TypeError, ValueError):
            order = None
        if order is None:
            issues["no_order"].append(name)

        sponsors.append({"name": name, "slug": slug, "link": link,
                         "order": order, "airtable_id": r["id"]})

    issues["slug_clash"] = [" / ".join(n) for n in seen.values() if len(n) > 1]
    sponsors.sort(key=lambda s: (s["order"] is None, s["order"] or 0, s["name"].lower()))
    return sponsors, issues


# ---------------------------------------------------------- session pages --

def screenpal_video(raw):
    """(video_id, aspect_ratio, problem) from whatever was pasted into the
    video field: the full embed code, just the iframe, or a watch/player link."""
    text = str(raw or "").strip()
    if not text:
        return "", None, ""
    m = (re.search(r'data-id="([A-Za-z0-9]+)"', text)
         or re.search(r"screenpal\.com/(?:player|watch|consumption/player_appearance)/([A-Za-z0-9]+)", text))
    ratio = None
    r = re.search(r'data-aspect-ratio="([\d.]+)"', text)
    if r:
        try:
            ratio = round(float(r.group(1)), 6)
        except ValueError:
            ratio = None
    if m:
        return m.group(1), ratio, ""
    if "somup.com" in text:
        return "", None, "short somup.com link - paste the embed code from Screenpal's Share tab instead"
    return "", None, "no Screenpal video ID found in what was pasted"


def normalize_social(raw):
    """normalize_url, plus Instagram links reduced to https://instagram.com/<handle>."""
    url, notes = normalize_url(raw)
    if url:
        parts = urllib.parse.urlsplit(url)
        if parts.netloc in ("instagram.com", "www.instagram.com"):
            handle = parts.path.strip("/").split("/")[0]
            clean = f"https://instagram.com/{handle}" if handle else url
            if clean != url:
                notes = notes + ["Instagram link reduced to the handle"]
                url = clean
    return url, notes


def _email(v):
    return str(v or "").strip().lower()


def bonus_owner_finder(speakers, speaker_rows, rsvp_rows):
    """Which confirmed speaker submitted a Contributor Submission record.
    The table has no link to the speaker, so match on email (Summit Speakers
    or RSVP), then name, then brand. Returns a function: record -> speaker
    record ID, or None for contributors who are not speakers."""
    by_airtable = {p["airtable_id"]: p for p in speakers}
    owner_by_email, owner_by_name, owner_by_brand = {}, {}, {}
    for row in speaker_rows:
        if row["id"] in by_airtable:
            if _email(f(row, "Email")):
                owner_by_email[_email(f(row, "Email"))] = row["id"]
            owner_by_name[by_airtable[row["id"]]["name"].lower()] = row["id"]
            if by_airtable[row["id"]]["brand"]:
                owner_by_brand[by_airtable[row["id"]]["brand"].lower()] = row["id"]
    for r in rsvp_rows:
        for linked in f(r, "Full Name", []) or []:
            if linked in by_airtable and _email(f(r, "Email")):
                owner_by_email[_email(f(r, "Email"))] = linked

    def owner_of(r):
        return (owner_by_email.get(_email(f(r, "Email")))
                or owner_by_name.get(str(f(r, "Full Name") or "").strip().lower())
                or owner_by_brand.get(str(f(r, "Brand") or "").strip().lower()))
    return owner_of


def build_session_pages(sessions, speakers, speaker_rows, rsvp_rows, topic_rows,
                        submission_rows, bonuses, bonus_rows):
    """Adds what each session page shows to the sessions, in place: video,
    description, each presenter's free gift and links, and their First Class
    Pass bonuses. Live panels are skipped - they run on Zoom, with no page.
    Returns (issues, link_report). Pure, so it can be tested."""
    issues = {k: [] for k in ("no_video", "bad_video", "no_submission", "no_description",
                              "description_note", "changes", "not_approved", "no_gift",
                              "unmatched_bonus")}
    link_report = []
    topic_by_id = {t["id"]: t for t in topic_rows}
    by_airtable = {p["airtable_id"]: p for p in speakers}

    owner_of = bonus_owner_finder(speakers, speaker_rows, rsvp_rows)
    raw_bonus = {r["id"]: r for r in bonus_rows}
    bonuses_by_speaker = {}
    for b in bonuses:
        owner = owner_of(raw_bonus.get(b["airtable_id"], {}))
        if owner:
            bonuses_by_speaker.setdefault(owner, []).append(b)
        else:
            issues["unmatched_bonus"].append(b["title"])

    for s in sessions:
        if s["kind"] == "live_panel":
            continue
        topic = topic_by_id.get(s["id"], {})
        title = s["title"]
        vid, ratio, problem = screenpal_video(f(topic, VIDEO_FIELD))
        s["video_id"] = vid
        s["video_ratio"] = ratio
        if problem:
            issues["bad_video"].append(f"{title} ({problem})")
        elif not vid:
            issues["no_video"].append(title)

        cast_ids = [sid for sid in (f(topic, "Speaker", []) or []) if sid in by_airtable]
        subs = [r for r in submission_rows if s["id"] in (f(r, "Presentation Topic", []) or [])]

        # The session description comes from a non-expert's submission (on a
        # compilation that is the host fronting it), else the first one.
        main = None
        for r in subs:
            people = [by_airtable[x] for x in (f(r, "Full Name", []) or []) if x in by_airtable]
            if any(p["role"] != "expert" for p in people):
                main = r
                break
        if main is None and s["kind"] == "single" and subs:
            main = subs[0]
        desc_raw = str(f(main, "Description") or "") if main else ""
        s["description_html"] = rich_to_html(desc_raw)
        if not subs:
            issues["no_submission"].append(title)
        elif not s["description_html"]:
            issues["no_description"].append(title)
        first_line = desc_raw.strip().split("\n")[0] if desc_raw.strip() else ""
        if re.search(r"description|words|here'?s|here’s", first_line, flags=re.I) and first_line.rstrip().endswith(":"):
            issues["description_note"].append(f"{title} (starts with \"{first_line.strip()}\")")
        for r in subs:
            if str(f(r, "Changes") or "").strip():
                who = ", ".join(by_airtable[x]["name"] for x in (f(r, "Full Name", []) or []) if x in by_airtable)
                issues["changes"].append(f"{title} - {who or 'unknown'}")
            if not f(r, "Approved", False):
                who = ", ".join(by_airtable[x]["name"] for x in (f(r, "Full Name", []) or []) if x in by_airtable)
                issues["not_approved"].append(f"{title} - {who or 'unknown'}")

        presenters, session_bonuses = [], []
        for sid in cast_ids:
            p = by_airtable[sid]
            own = next((r for r in subs if sid in (f(r, "Full Name", []) or [])), None)
            if own is None and s["kind"] == "single" and len(cast_ids) == 1 and subs:
                own = subs[0]
            gift_url, notes = normalize_url(f(own, "Freebie Link") if own else "")
            if notes:
                link_report.append({"who": f"{p['name']} (free gift)", "raw": f(own, "Freebie Link"),
                                    "url": gift_url, "notes": notes})
            website, notes = normalize_url(f(own, "Website") if own else "")
            if notes:
                link_report.append({"who": f"{p['name']} (website)", "raw": f(own, "Website"),
                                    "url": website, "notes": notes})
            social, notes = normalize_social(f(own, "Social Media") if own else "")
            if notes:
                link_report.append({"who": f"{p['name']} (social)", "raw": f(own, "Social Media"),
                                    "url": social, "notes": notes})
            # Optional short version for the button; the full Freebie title is
            # kept for the Virtual Gift Bag list.
            gift_title = (str(f(own, "Freebie button text") or "").strip()
                          or str(f(own, "Freebie title") or "").strip()) if own else ""
            if own and not (gift_url and gift_title) and p["role"] != "host":
                issues["no_gift"].append(p["name"])
            presenters.append({
                "slug": p["slug"],
                "gift_title": gift_title if gift_url else "",
                "gift_url": gift_url,
                "website": website or p["link"],
                "social": social,
            })
            for b in bonuses_by_speaker.get(sid, []):
                session_bonuses.append({k: b[k] for k in ("title", "image", "brand", "description_html")})
        s["presenters"] = presenters
        s["bonuses"] = session_bonuses
    return issues, link_report


def session_page_report(sessions, issues, schedule):
    def j(rows):
        return ", ".join(rows) or "none"

    pages = [s for s in sessions if s["kind"] != "live_panel"]
    cfg = (schedule or {}).get("session_page", {})
    fb = cfg.get("feedback_topics") or {}
    no_fb = [s["title"] for s in pages if not fb.get(s["id"])]
    by_url = {}
    for s in pages:
        if s.get("page_url"):
            by_url.setdefault(s["page_url"].rstrip("/").lower(), []).append(s["title"])
    clash = [f"`{u}` ({' / '.join(t)})" for u, t in by_url.items() if len(t) > 1]
    lines = [
        "", "## Session pages", "",
        f"**{len(pages)} session pages** - video: {sum(1 for s in pages if s.get('video_id'))}, "
        f"page URL: {sum(1 for s in pages if s.get('page_url'))}, "
        f"pre-filled feedback link: {len(pages) - len(no_fb)}",
        "", "### Worth a look", "",
        f"- **Two sessions share a Squarespace Page** - same first name on the same day; one page would "
        f"show the wrong session ({len(clash)}): {j(clash)}",
        f"- No pre-filled feedback link yet, the plain form is shown - ask Claude to build the feedback "
        f"links ({len(no_fb)}): {j(no_fb)}",
        f"- No video yet, the page shows \"coming soon\" ({len(issues['no_video'])}): {j(issues['no_video'])}",
        f"- **Video field filled but unreadable** ({len(issues['bad_video'])}): {j(issues['bad_video'])}",
        f"- No Video Submission linked to the topic ({len(issues['no_submission'])}): {j(issues['no_submission'])}",
        f"- Submission has no Description ({len(issues['no_description'])}): {j(issues['no_description'])}",
        f"- **Description looks like it starts with a note, not the description** - fix in Airtable "
        f"({len(issues['description_note'])}): {j(issues['description_note'])}",
        f"- Changes field filled in - check title and description ({len(issues['changes'])}): {j(issues['changes'])}",
        f"- Video Submission not ticked Approved yet ({len(issues['not_approved'])}): {j(issues['not_approved'])}",
        f"- No free gift (title + link), button says Learn more and goes to their website "
        f"({len(issues['no_gift'])}): {j(issues['no_gift'])}",
        f"- Approved bonus not matched to any speaker, so on no session page "
        f"({len(issues['unmatched_bonus'])}): {j(issues['unmatched_bonus'])}",
    ]
    for key, label in (("bonus_href", "upgrade button link"), ("login_href", "\"Log in here\" link")):
        if not str(cfg.get(key) or "").strip():
            lines.append(f"- **schedule.json → session_page.{key} is empty** - the bonus {label} is hidden until it is set")
    return "\n".join(lines)


# ---------------------------------------------------------- learn blocks --

LEARN_FILE = "learn-blocks.html"


def _h(t):
    return (str(t or "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
            .replace('"', "&quot;"))


def learn_block(session, speakers, schedule):
    """Static HTML for one ThriveCart Learn lesson: title, video, description,
    then each speaker with their brand and social links, free gift and bio.
    Destination experts get plain links instead of buttons. Inline styles only
    and no script, because Learn's HTML element may strip both."""
    cfg = (schedule or {}).get("session_page", {})
    expert_label = ((schedule or {}).get("directory", {}) or {}).get("expert_label", "{country} Expert")
    by_slug = {p["slug"]: p for p in speakers}
    pres = {p["slug"]: p for p in session.get("presenters", [])}
    cast = [by_slug[x] for x in session["speakers"] if x in by_slug]
    link = "color:#657a9d;text-decoration:underline;"
    button = ("display:inline-block;background:#F2C181;color:#1A1A1A;font-weight:700;font-size:15px;"
              "letter-spacing:.6px;text-transform:uppercase;text-decoration:none;padding:14px 26px;"
              "border-radius:6px;line-height:1.3;")

    def a(href, text, style=link):
        return f'<a href="{_h(href)}" target="_blank" rel="noopener" style="{style}">{_h(text)}</a>'

    out = ['<div style="font-family:inherit;max-width:900px;margin:0 auto;color:#1a1a1a;">',
           f'<h2 style="font-family:inherit;font-size:28px;font-weight:700;line-height:1.3;margin:0 0 18px;">'
           f'{_h(session["title"])}</h2>']
    if session.get("video_id"):
        ratio = session.get("video_ratio") or 16 / 9
        out.append(f'<div style="position:relative;width:100%;padding-top:{round(100 / ratio, 4)}%;margin:0 0 30px;">'
                   f'<iframe src="https://go.screenpal.com/player/{_h(session["video_id"])}?ff=1&amp;title=0&amp;dcc=1" '
                   f'title="{_h(session["title"])}" allowfullscreen="true" scrolling="no" '
                   'style="position:absolute;top:0;left:0;width:100%;height:100%;border:0;"></iframe></div>')
    else:
        out.append('<p style="background:#f6f5f3;padding:40px 20px;text-align:center;color:#888;margin:0 0 30px;">'
                   f'{_h(cfg.get("video_soon", "Video coming soon"))}</p>')
    if session.get("description_html"):
        out.append('<div style="font-family:inherit;font-size:16px;line-height:1.65;color:#333;margin:0 0 30px;">'
                   f'{session["description_html"]}</div>')

    for p in cast:
        info = pres.get(p["slug"], {})
        expert = p["role"] == "expert"
        out.append('<div style="margin:0 0 28px;">')
        out.append(f'<p style="font-family:inherit;font-size:20px;font-weight:700;margin:0 0 4px;">{_h(p["name"])}</p>')
        links = []
        if expert and p.get("country"):
            links.append(_h(expert_label.replace("{country}", p["country"])))
        if p.get("brand"):
            links.append(a(info["website"], p["brand"]) if info.get("website") else _h(p["brand"]))
        elif info.get("website"):
            links.append(a(info["website"], cfg.get("website_label", "Website")))
        if info.get("social"):
            links.append(a(info["social"], cfg.get("social_label", "Social Media")))
        if links:
            out.append(f'<p style="font-family:inherit;font-size:15px;margin:0 0 12px;">{" &middot; ".join(links)}</p>')
        if info.get("gift_url") and info.get("gift_title"):
            if expert:
                out.append(f'<p style="font-family:inherit;font-size:15px;margin:0 0 8px;">'
                           f'<strong>{_h(cfg.get("expert_gift_label", "Free gift"))}:</strong> '
                           f'{a(info["gift_url"], info["gift_title"])}</p>')
            else:
                out.append(f'<p style="font-family:inherit;font-size:14px;font-weight:700;letter-spacing:.8px;margin:0 0 8px;">'
                           f'{_h(cfg.get("free_gift_label", "FREE GIFT:"))}</p>'
                           f'<p style="margin:0;">{a(info["gift_url"], info["gift_title"] + " →", button)}</p>')
        if p.get("bio"):
            paras = "".join(f'<p style="margin:0 0 10px;">{_h(x.strip())}</p>'
                            for x in p["bio"].split("\n") if x.strip())
            out.append('<details style="margin:16px 0 0;border-left:4px solid #D4E17D;background:#f6f5f3;'
                       'padding:10px 14px;border-radius:3px;">'
                       f'<summary style="cursor:pointer;font-weight:600;">{_h(cfg.get("bio_label", "Speaker Bio"))}</summary>'
                       f'<div style="font-family:inherit;font-size:15px;line-height:1.6;color:#444;margin:10px 0 0;">{paras}</div>'
                       '</details>')
        out.append("</div>")
    out.append("</div>")
    return "\n".join(out)


def learn_page(sessions, speakers, schedule):
    """learn-blocks.html: one copy-ready block per presentation, for the
    ThriveCart Learn lessons. Regenerated on every publish run."""
    rows = []
    for s in sessions:
        if s["kind"] == "live_panel":
            continue
        block = learn_block(s, speakers, schedule)
        names = ", ".join(next((p["name"] for p in speakers if p["slug"] == x), x)
                          for x in s["speakers"][:3]) + (" and more" if len(s["speakers"]) > 3 else "")
        status = ('<span class="ok">Video added</span>' if s.get("video_id")
                  else '<span class="wait">No video yet - wait before copying</span>')
        rows.append(
            f'<section id="{s["id"]}"><h2>Day {s["day"]} &middot; {_h(s["title"])}</h2>'
            f'<p class="meta">{_h(names)} &middot; {status}</p>'
            f'<textarea readonly rows="6">{_h(block)}</textarea>'
            '<p><button type="button" class="copy">Copy HTML</button></p>'
            f'<details><summary>Preview</summary><div class="preview">{block}</div></details></section>')
    return (
        "<!doctype html>\n<html lang=\"en\"><head><meta charset=\"utf-8\">"
        "<meta name=\"robots\" content=\"noindex\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">"
        "<title>Learn lesson blocks</title><style>"
        "body{font-family:Arial,sans-serif;max-width:900px;margin:30px auto;padding:0 20px;color:#1a1a1a}"
        ".how{background:#f6f5f3;border-left:4px solid #D4E17D;padding:12px 16px;font-size:15px;line-height:1.5}"
        "section{border-bottom:1px solid #e9e7e4;padding:22px 0}h2{font-size:19px;margin:0 0 4px}"
        "section:target{background:#fffbea}.meta{color:#666;margin:0 0 10px;font-size:14px}.ok{color:#2e7d32;font-weight:700}.wait{color:#b26a00;font-weight:700}"
        "textarea{width:100%;font:12px/1.4 monospace}button{background:#F2C181;border:0;border-radius:6px;"
        "padding:9px 18px;font-weight:700;cursor:pointer}.preview{border:1px dashed #ccc;padding:20px;margin:10px 0}"
        "</style></head><body>\n"
        "<p class=\"how\"><strong>For each lesson:</strong> click <em>Copy HTML</em> and paste it into the "
        "lesson's HTML block in ThriveCart Learn. Everything comes from Airtable - fix mistakes there, run the "
        "Publish workflow, then copy again. Built by the Publish workflow; do not edit this page.</p>\n"
        + "\n".join(rows) +
        "\n<script>document.addEventListener('click',function(e){var b=e.target.closest('.copy');if(!b)return;"
        "var t=b.closest('section').querySelector('textarea');navigator.clipboard.writeText(t.value).then(function(){"
        "b.textContent='Copied';setTimeout(function(){b.textContent='Copy HTML';},1500);});});</script>"
        "\n</body></html>\n")


# ---------------------------------------------------------- claim blocks --

_NO_CODE = re.compile(r"^\s*(n/?a|none|no\b|not\b|-+$)", re.I)
# Wording that usually belongs in Claim instructions, not the description the
# sales page also uses. Reported for the per-cycle review, never moved.
_CLAIM_WORDING = re.compile(
    r"coupon|promo code|discount code|\bcode\b|automatically applied|use (the|this) link|"
    r"enrol+(ing)?\b|sign up (at|by|here)|offer ends|expires|valid (until|through)", re.I)


def _long_date(iso):
    try:
        d = date.fromisoformat(str(iso)[:10])
    except ValueError:
        return ""
    return f"{d:%B} {d.day}, {d.year}"


def _contact_html(text):
    """Help Contact is free text ("info@x.com or call 800..."): escape it and
    turn each email address into a mailto link."""
    return re.sub(r"[\w.+-]+@[\w-]+(\.[\w-]+)+",
                  lambda m: f'<a href="mailto:{m.group(0)}" style="color:#657a9d;">{m.group(0)}</a>',
                  _h(text))


def build_claims(rows, owner_of, speakers):
    """Contributor bonuses for the claim lessons, in Display ranking order.
    Pure. The contributor line prefers the confirmed speaker's display name
    (cleaner than what was typed on the form) and falls back to Full Name."""
    by_airtable = {p["airtable_id"]: p for p in speakers}
    today = date.today().isoformat()
    claims = []
    issues = {k: [] for k in ("no_link", "link_text", "claim_wording", "no_contact",
                              "no_expiry", "expired", "caps_name", "multi_image")}
    for r in rows:
        status = str(f(r, "Product Test Status") or "").strip()
        category = str(f(r, "Category") or "").strip()
        title = str(f(r, "Product") or "").strip()
        if status in CLAIM_SKIPPED_STATUS or category in BONUS_EXCLUDED_CATEGORIES or not title:
            continue
        brand = str(f(r, "Brand") or "").strip()
        owner = owner_of(r)
        name = by_airtable[owner]["name"] if owner in by_airtable else str(f(r, "Full Name") or "").strip()
        if name and name == name.upper() and any(c.isalpha() for c in name):
            issues["caps_name"].append(f"{title} ({name})")

        # A Link with anything besides the URL in it (contributors leave notes
        # there) gets no button: a guessed URL could skip a discount page.
        raw_link = str(f(r, "Link") or "").strip()
        link = ""
        if re.search(r"\s", raw_link):
            issues["link_text"].append(title)
        elif raw_link:
            link, _ = normalize_url(raw_link)
        else:
            issues["no_link"].append(title)

        description_md = str(f(r, "Product description") or "")
        hits = sorted({m.group(0).lower() for m in _CLAIM_WORDING.finditer(description_md)})
        if hits:
            issues["claim_wording"].append(f"{title} ({', '.join(hits)})")

        expires = str(f(r, "Expires?") or "")
        if not expires:
            issues["no_expiry"].append(title)
        elif expires[:10] < today:
            issues["expired"].append(f"{title} ({expires[:10]})")

        contact = str(f(r, "Help Contact") or "").strip()
        if not contact:
            issues["no_contact"].append(title)
        code = str(f(r, "Coupon code") or "").strip()
        images = [str(a.get("filename", "")).strip() for a in (f(r, "Product Img", []) or [])
                  if str(a.get("filename", "")).strip()]
        if len(images) > 1:
            issues["multi_image"].append(f"{title} ({len(images)})")

        rank = f(r, "Display ranking", None)
        claims.append({
            "id": r["id"],
            "title": title,
            "heading": title + (f" - Expires {_long_date(expires)}" if expires else ""),
            "byline": (name + (f", {brand}" if brand and brand.lower() != name.lower() else "")) if name else brand,
            "images": images,
            "description_html": rich_to_html(description_md, links=True),
            "instructions_html": rich_to_html(f(r, "Claim instructions"), links=True),
            "link": link,
            "deadline": _long_date(expires) if expires else CLAIM_DEFAULT_DEADLINE,
            "code": "None required" if not code or _NO_CODE.match(code) else code,
            "contact": contact,
            "approved": status == BONUS_APPROVED,
            "status": status or "(no Product Test Status)",
            "in_learn": bool(f(r, "Added to Thrivecart Learn?", False)),
            "rank": rank if isinstance(rank, (int, float)) else None,
        })
    claims.sort(key=lambda c: (c["rank"] if c["rank"] is not None else 99999, c["title"].lower()))
    return claims, issues


def claim_block(c):
    """Static HTML for one bonus lesson: title (with expiry), image, who it is
    from, description, claim instructions, claim button, then the reminder
    terms. Inline styles only and no script, same as the presentation blocks."""
    text = "font-family:inherit;font-size:16px;line-height:1.6;color:#333;"
    out = ['<div style="font-family:inherit;max-width:900px;margin:0 auto;color:#1a1a1a;">',
           '<h2 style="font-family:inherit;font-size:28px;font-weight:700;line-height:1.3;margin:0 0 22px;">'
           f'{_h(c["heading"])}</h2>',
           '<div style="display:flex;flex-wrap:wrap;gap:28px;align-items:flex-start;">']
    if c["images"]:
        out.append('<div style="flex:0 1 320px;min-width:220px;">' + "".join(
            f'<img src="{PAGES_URL}/{BONUS_IMAGE_DIR}/{urllib.parse.quote(img)}" alt="{_h(c["title"])}" '
            'style="width:100%;height:auto;display:block;border-radius:4px;margin:0 0 14px;">'
            for img in c["images"]) + '</div>')
    out.append('<div style="flex:1 1 320px;min-width:0;">')
    if c["byline"]:
        out.append(f'<p style="font-family:inherit;font-size:16px;font-weight:700;margin:0 0 14px;">By {_h(c["byline"])}</p>')
    if c["description_html"]:
        out.append(f'<div style="{text}">{c["description_html"]}</div>')
    if c["instructions_html"]:
        out.append(f'<div style="{text}font-size:15px;text-align:center;margin:26px 0 0;">{c["instructions_html"]}</div>')
    if c["link"]:
        out.append('<p style="text-align:center;margin:22px 0 0;">'
                   f'<a href="{_h(c["link"])}" target="_blank" rel="noopener" style="display:inline-block;'
                   'background:#657a9d;color:#ffffff;font-weight:700;font-size:15px;letter-spacing:.6px;'
                   'text-decoration:none;padding:13px 26px;border-radius:4.5px;line-height:1.3;">'
                   f'{CLAIM_BUTTON}</a></p>')
    out.append('</div></div>')
    terms = [_h(CLAIM_INTRO)]
    if c["deadline"]:
        terms.append(f'<strong>Deadline for this offer:</strong> {_h(c["deadline"])}')
    terms.append(f'<strong>Discount code:</strong> {_h(c["code"])}')
    if c["contact"]:
        terms.append(f'<strong>Customer support contact for this product:</strong> {_contact_html(c["contact"])}')
    out.append('<p style="font-family:inherit;font-size:14px;line-height:1.6;color:#333;margin:30px 0 0;">'
               + "<br>".join(terms) + '</p>')
    out.append('</div>')
    return "\n".join(out)


def claim_page(claims, repo_images):
    """fcp-claim-blocks.html: one copy-ready block per contributor bonus, anchored
    by its Contributor Submission record ID for the Airtable link field."""
    rows = []
    for c in claims:
        waits = []
        if not c["approved"]:
            waits.append(f"Not approved yet ({_h(c['status'])}) - don't add to Learn")
        if not c["link"]:
            waits.append("No claim link - fix in Airtable")
        missing = [img for img in c["images"] if img not in repo_images]
        if missing:
            waits.append("Image not uploaded to GitHub yet")
        if not c["images"]:
            waits.append("No Product Img in Airtable")
        status = ('<span class="wait">' + " · ".join(waits) + '</span>' if waits
                  else '<span class="ok">Ready to copy</span>')
        if c["in_learn"]:
            status += ' · <span class="done">Added to Learn</span>'
        block = claim_block(c)
        rows.append(
            f'<section id="{c["id"]}"><h2>{_h(c["title"])}</h2>'
            f'<p class="meta">Lesson name: <strong>{_h(c["heading"])}</strong></p>'
            f'<p class="meta">{status}</p>'
            f'<textarea readonly rows="6">{_h(block)}</textarea>'
            '<p><button type="button" class="copy">Copy HTML</button></p>'
            f'<details><summary>Preview</summary><div class="preview">{block}</div></details></section>')
    return (
        "<!doctype html>\n<html lang=\"en\"><head><meta charset=\"utf-8\">"
        "<meta name=\"robots\" content=\"noindex\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">"
        "<title>First Class Pass claim blocks</title><style>"
        "body{font-family:Arial,sans-serif;max-width:900px;margin:30px auto;padding:0 20px;color:#1a1a1a}"
        ".how{background:#f6f5f3;border-left:4px solid #D4E17D;padding:12px 16px;font-size:15px;line-height:1.5}"
        "section{border-bottom:1px solid #e9e7e4;padding:22px 0}h2{font-size:19px;margin:0 0 4px}"
        "section:target{background:#fffbea}.meta{color:#666;margin:0 0 8px;font-size:14px}.ok{color:#2e7d32;font-weight:700}"
        ".wait{color:#b26a00;font-weight:700}.done{color:#657a9d;font-weight:700}"
        "textarea{width:100%;font:12px/1.4 monospace}button{background:#F2C181;border:0;border-radius:6px;"
        "padding:9px 18px;font-weight:700;cursor:pointer}.preview{border:1px dashed #ccc;padding:20px;margin:10px 0}"
        "</style></head><body>\n"
        "<p class=\"how\"><strong>For each bonus:</strong> copy the lesson name into the lesson title, click "
        "<em>Copy HTML</em> and paste it into the lesson's HTML block in the First Class Pass course, then tick "
        "<em>Added to Thrivecart Learn?</em> in Airtable. Only copy bonuses marked <em>Ready to copy</em>. "
        "Everything comes from Airtable - fix mistakes there, run the Publish workflow, then copy again. "
        "Our own bonuses (Toolkit trial, destinations map, Country Confidence Briefs) are not here; they are "
        "duplicated from last cycle. Built by the Publish workflow; do not edit this page.</p>\n"
        + ("\n".join(rows) or "<p>No contributor bonuses yet.</p>") +
        "\n<script>document.addEventListener('click',function(e){var b=e.target.closest('.copy');if(!b)return;"
        "var t=b.closest('section').querySelector('textarea');navigator.clipboard.writeText(t.value).then(function(){"
        "b.textContent='Copied';setTimeout(function(){b.textContent='Copy HTML';},1500);});});</script>"
        "\n</body></html>\n")


def claim_report(claims, issues):
    def j(rows):
        return ", ".join(rows) or "none"

    ready = sum(1 for c in claims if c["approved"] and c["link"])
    return "\n".join([
        "", "## First Class Pass claim blocks", "",
        f"**{len(claims)} contributor bonuses on {CLAIM_FILE}** — {ready} approved with a claim link "
        f"(ready to copy), {sum(1 for c in claims if c['in_learn'])} already added to Learn.",
        "", "### Review before copying into Learn", "",
        f"- No claim Link ({len(issues['no_link'])}): {j(issues['no_link'])}",
        f"- **Link field holds more than a URL, so the block has no button** — put only the URL in "
        f"Airtable ({len(issues['link_text'])}): {j(issues['link_text'])}",
        f"- **Description may hold claim details** — move them to Claim instructions so the sales page "
        f"stays clean ({len(issues['claim_wording'])}): {j(issues['claim_wording'])}",
        f"- Expires? date already passed ({len(issues['expired'])}): {j(issues['expired'])}",
        f"- No Expires? date, treated as no expiration (no expiry in the title"
        + ("" if CLAIM_DEFAULT_DEADLINE else ", no deadline line")
        + f") ({len(issues['no_expiry'])}): {j(issues['no_expiry'])}",
        f"- No Help Contact, support line left out ({len(issues['no_contact'])}): {j(issues['no_contact'])}",
        f"- Contributor name in all caps, not a confirmed speaker ({len(issues['caps_name'])}): {j(issues['caps_name'])}",
        f"- More than one Product Img — all are shown; upload each to `{BONUS_IMAGE_DIR}/` "
        f"({len(issues['multi_image'])}): {j(issues['multi_image'])}",
    ])


def sponsor_report(sponsors, issues, field_missing):
    def j(rows):
        return ", ".join(rows) or "none"

    lines = ["", "## Sponsor logos", ""]
    if field_missing:
        lines += [f"> **Airtable rejected the filter on `{SPONSOR_STATUS_FIELD}`** - the field was probably "
                  "renamed. No logos were changed. Update SPONSOR_STATUS_FIELD in scripts/publish.py."]
        return "\n".join(lines)

    lines.append(f"**{len(sponsors)} logos published** (Status = {SPONSOR_STATUS_SHOWN}), in this order: "
                 + (", ".join(s["name"] for s in sponsors) or "none"))
    files = set(x for x in os.listdir(SPONSOR_LOGO_DIR) if not x.startswith(".")) \
        if os.path.isdir(SPONSOR_LOGO_DIR) else set()
    orphans = sorted(f"`{x}`" for x in files if x not in {s["slug"] + ".png" for s in sponsors})
    lines += ["", "### Logo filenames", "",
              f"Upload to `{SPONSOR_LOGO_DIR}/` as transparent PNGs named exactly:", ""]
    lines += [f"- `{s['slug']}.png` - {s['name']}"
              + ("" if s["slug"] + ".png" in files else " **(not uploaded yet)**") for s in sponsors]
    lines += [
        "", "### Worth a look", "",
        f"- No `{SPONSOR_LINK_FIELD}`, logo is not clickable ({len(issues['no_link'])}): {j(issues['no_link'])}",
        f"- Link carries search or ad tracking - probably not the link you meant "
        f"({len(issues['tracking'])}): {j(issues['tracking'])}",
        f"- No `{SPONSOR_ORDER_FIELD}`, sorted alphabetically after the numbered ones "
        f"({len(issues['no_order'])}): {j(issues['no_order'])}",
        f"- **Two sponsors share a slug** - one logo file would show for both "
        f"({len(issues['slug_clash'])}): {j(issues['slug_clash'])}",
        "", "### Logo files in the repo", "",
        f"- Files no current sponsor uses - harmless, last cycle's logos stay here for reuse "
        f"({len(orphans)}): {j(orphans)}",
    ]
    return "\n".join(lines)


# ---------------------------------------------------------------- reports --

IMAGE_DIR = "images/speakers"


def headshot_audit(speakers):
    """Cross-check the repo's headshots against the current slugs.

    Renaming a speaker in Airtable changes their slug, which orphans their
    image: no error, the card just quietly loses its face. So report both
    directions - speakers with no file, and files matching nobody - and when
    the counts line up, say so, because that pairing is almost always a
    rename rather than two unrelated problems.
    """
    if not os.path.isdir(IMAGE_DIR):
        return None

    files = sorted(f for f in os.listdir(IMAGE_DIR) if not f.startswith("."))
    stems = {}
    wrong_type = []
    for f in files:
        stem, ext = os.path.splitext(f)
        if ext.lower() != ".jpg":
            wrong_type.append(f)
            continue
        stems.setdefault(stem, f)

    slugs = {p["slug"] for p in speakers}
    missing = [p["name"] for p in speakers if p["slug"] not in stems]
    # -2, -3 suffixes are extra submissions from scenario 4, not orphans
    orphans = [f for stem, f in sorted(stems.items())
               if stem not in slugs and not re.search(r"-\d+$", stem)]
    extras = [f for stem, f in sorted(stems.items()) if re.search(r"-\d+$", stem)]

    return {
        "missing": missing,
        "orphans": orphans,
        "wrong_type": wrong_type,
        "extras": extras,
        "likely_rename": bool(missing and orphans),
    }


def report(speakers, sessions, link_report):
    def names(rows, key):
        return ", ".join(r[key] for r in rows) or "none"

    buckets = [
        ("No Display Order", [s for s in sessions if s["display_order"] is None], "title"),
        ("No Squarespace Page", [s for s in sessions if not s["page_url"]], "title"),
        ("No RSVP yet", [p for p in speakers if not p["has_rsvp"]], "name"),
        ("No bio", [p for p in speakers if not p["bio"]], "name"),
        ("No headshot in RSVP", [p for p in speakers if not p["has_headshot"]], "name"),
        ("Expert with no country",
         [p for p in speakers if p["role"] == "expert" and not p["country"]], "name"),
        ("No link at all", [p for p in speakers if not p["link"]], "name"),
    ]

    lines = [
        "## Built from Airtable", "",
        f"**{len(speakers)} speakers**, **{len(sessions)} sessions** — "
        + " · ".join(f"Day {d}: {sum(1 for s in sessions if s['day'] == d)}" for d in (1, 2, 3)),
        "", "### Worth a look", "",
    ]
    for label, rows, key in buckets:
        lines.append(f"- {label} ({len(rows)}): {names(rows, key)}")

    shots = headshot_audit(speakers)
    if shots:
        lines += ["", "### Headshots in the repo", ""]
        lines.append(f"- No image file (`{IMAGE_DIR}/<slug>.jpg`) ({len(shots['missing'])}): "
                     + (", ".join(shots["missing"]) or "none"))
        lines.append(f"- Image files matching nobody ({len(shots['orphans'])}): "
                     + (", ".join(shots["orphans"]) or "none"))
        if shots["wrong_type"]:
            lines.append(f"- Wrong file type, will never load ({len(shots['wrong_type'])}): "
                         + ", ".join(shots["wrong_type"]) + " — the renderer only loads `.jpg`")
        if shots["extras"]:
            lines.append(f"- Spare submissions ({len(shots['extras'])}): "
                         + ", ".join(shots["extras"]) + " — harmless, ignored by the page")
        if shots["likely_rename"]:
            lines += [
                "",
                "> **Someone was probably renamed in Airtable.** A speaker with no image "
                "plus an image matching nobody is usually the same person. Check whether "
                "one of the files above is one of the people above, and if so rename the "
                "file to `<new-slug>.jpg`. Until then that card shows initials.",
            ]

    lines += ["", f"### Links adjusted automatically ({len(link_report)})", ""]
    if link_report:
        lines += [f"- **{r['who']}**: `{r['raw']}` → `{r['url']}` ({'; '.join(r['notes'])})"
                  for r in link_report]
    else:
        lines.append("none")
    lines += [
        "",
        "_Adjustments are applied to the published JSON but NOT written back to "
        "Airtable. Fix anything wrong at the source so it stops recurring._",
    ]
    return "\n".join(lines)


def repo_bonus_images():
    return set(x for x in os.listdir(BONUS_IMAGE_DIR) if not x.startswith(".")) \
        if os.path.isdir(BONUS_IMAGE_DIR) else set()


def bonus_image_audit(bonuses, also_used=()):
    """Which Product Img files are not in images/bonuses/ yet, and which
    files there no bonus uses. Names must match exactly, capitals included.
    also_used: other filenames in use (claim pages show every attachment)."""
    files = repo_bonus_images()
    wanted = {b["image"] for b in bonuses if b["image"]} | set(also_used)
    missing = [f"`{b['image']}` ({b['title']})" for b in bonuses if b["image"] and b["image"] not in files]
    orphans = sorted(f"`{x}`" for x in files - wanted)
    return missing, orphans


def bonus_report(bonuses, issues, also_used=()):
    def j(rows):
        return ", ".join(rows) or "none"

    by_cat = {}
    for b in bonuses:
        by_cat[b["category"] or "(no category)"] = by_cat.get(b["category"] or "(no category)", 0) + 1
    lines = [
        "", "## First Class Pass bonuses", "",
        f"**{len(bonuses)} bonuses published** — "
        + (" · ".join(f"{k}: {v}" for k, v in by_cat.items()) or "none yet")
        + f" · Sponsor label: {sum(1 for b in bonuses if b['sponsor'])}",
        "",
        f"_Only records with Product Test Status = {BONUS_APPROVED} are published. "
        "Excluded categories: " + ", ".join(sorted(BONUS_EXCLUDED_CATEGORIES)) + "._",
        "", "### Worth a look", "",
        f"- Approved but no Product name, skipped ({len(issues['no_title'])}): {j(issues['no_title'])}",
        f"- No Category, shown in a section at the end ({len(issues['no_category'])}): {j(issues['no_category'])}",
        f"- No Display ranking, sinks to the bottom ({len(issues['no_rank'])}): {j(issues['no_rank'])}",
        f"- No Brand ({len(issues['no_brand'])}): {j(issues['no_brand'])}",
        f"- No description ({len(issues['no_description'])}): {j(issues['no_description'])}",
        f"- No Product Img in Airtable, shows a name tile ({len(issues['no_image'])}): {j(issues['no_image'])}",
        f"- **Two bonuses share an image filename** — rename one attachment in Airtable before uploading "
        f"({len(issues['shared_image'])}): {j(issues['shared_image'])}",
    ]
    missing, orphans = bonus_image_audit(bonuses, also_used)
    lines += ["", "### Bonus images in the repo", "",
              f"- Waiting to be uploaded to `{BONUS_IMAGE_DIR}/` — these show a name tile until then "
              f"({len(missing)}): {j(missing)}",
              f"- Files no bonus uses ({len(orphans)}): {j(orphans)}"]
    if missing and orphans:
        lines += ["", "> **A file name may not match exactly.** Names are case sensitive and must "
                  "match the Airtable attachment, spaces included. Compare the two lists above."]
    return "\n".join(lines)


# ------------------------------------------------------------------- main --

def main():
    token = os.environ.get("AIRTABLE_TOKEN", "").strip()
    if not token:
        raise SystemExit(
            "AIRTABLE_TOKEN is not set. Add it as a repository secret named "
            "AIRTABLE_TOKEN (Settings -> Secrets and variables -> Actions)."
        )

    rows = {k: fetch_table(token, tid) for k, tid in TABLES.items()}
    speakers, sessions, link_report = build(rows["speakers"], rows["rsvp"], rows["topics"])
    bonuses, bonus_issues = build_bonuses(rows["bonuses"])
    try:
        sponsor_rows = fetch_table(
            token, SPONSORS_TABLE,
            formula="{" + SPONSOR_STATUS_FIELD + "}='" + SPONSOR_STATUS_SHOWN + "'")
        sponsor_field_missing = False
    except FieldMissing:
        sponsor_rows, sponsor_field_missing = [], True
    sponsors, sponsor_issues = build_sponsors(sponsor_rows)

    if not speakers:
        raise SystemExit(
            "No confirmed speakers came back from Airtable. Refusing to publish an "
            "empty file over the live one. Check that Confirmed '27? is still ticked."
        )

    with open("schedule.json", encoding="utf-8") as fh:
        schedule = json.load(fh)
    page_issues, page_links = build_session_pages(
        sessions, speakers, rows["speakers"], rows["rsvp"], rows["topics"],
        rows["submissions"], bonuses, rows["bonuses"])
    link_report += page_links

    with open(LEARN_FILE, "w", encoding="utf-8") as fh:
        fh.write(learn_page(sessions, speakers, schedule))

    claims, claim_issues = build_claims(
        rows["bonuses"], bonus_owner_finder(speakers, rows["speakers"], rows["rsvp"]), speakers)
    with open(CLAIM_FILE, "w", encoding="utf-8") as fh:
        fh.write(claim_page(claims, repo_bonus_images()))

    today = date.today().isoformat()
    generated = "Generated from Airtable by .github/workflows/publish-page-data.yml - do not hand edit, it will be overwritten"

    write_json("speakers.json", {
        "updated": today, "cycle": CYCLE, "region": REGION,
        "_generated_by": generated,
        "_field_notes": {
            "source": "brand and link come from Presenter RSVP when the speaker has submitted one, else Summit Speakers",
            "role": "host | sponsor | expert | speaker - drives directory ordering and the expert label",
            "country": "Destination experts only, from Topic to pitch. Renders as '[country] Expert'.",
            "photo": "Always empty. The renderer looks for images/speakers/{slug}.jpg and falls back to initials.",
            "talk_titles": "Hosts' live calls are omitted; other live-panel speakers show 'Expert Panelist'.",
            "has_headshot": "Whether Presenter RSVP holds an attachment - not whether the repo has the image.",
            "day": "Not stored here - day lives on the session in sessions.json.",
        },
        "speakers": speakers,
    })

    write_json("sessions.json", {
        "updated": today, "cycle": CYCLE,
        "_generated_by": generated,
        "_field_notes": {
            "day": "1, 2 or 3, from the Theme field.",
            "kind": "single | compilation (multi-expert, own sub-section) | live_panel (that day's Zoom call).",
            "display_order": "From 'Display Order for Schedule' in Presentation Topics. Maintained by hand in Airtable and it is the ONLY thing to edit to reorder a day. Blank sinks to the bottom.",
            "detection": "kind comes from the 👥 marker plus a 'Live panel:'/'Live call:' title prefix, never from speaker count - counting breaks on co-presented sessions.",
            "page_url": "Squarespace Page from Airtable. Day-page rows link here as soon as it is filled.",
            "sort_rank": "0 host, 1 sponsor, 2 everyone else. Only a tiebreaker when display_order is blank.",
            "video_id": f"Screenpal video ID from '{VIDEO_FIELD}' in Presentation Topics. Empty = 'video coming soon'.",
            "video_ratio": "Aspect ratio from the pasted embed code, if it had one; the player defaults to 16:9.",
            "description_html": "Video Submissions Description, converted from rich text. On a compilation, the host's submission.",
            "presenters": "One per speaker: their free gift (Freebie button text, else Freebie title, + Freebie Link), Website and Social Media from their own Video Submission. No gift = a Learn more button to their website.",
            "bonuses": "Their approved First Class Pass bonuses, matched to the speaker by email, then name, then brand.",
        },
        "sessions": sessions,
    })

    write_json("bonuses.json", {
        "updated": today, "cycle": CYCLE,
        "_generated_by": generated,
        "_field_notes": {
            "source": f"Contributor Submission records with Product Test Status = {BONUS_APPROVED}, minus the excluded categories.",
            "rank": "Display ranking. Lowest numbers are featured first; blank sinks to the bottom.",
            "category": "Matched against schedule.json -> bonuses.categories for the section headings and order.",
            "sponsor": f"The '{BONUS_SPONSOR_FIELD}' checkbox. Ticked shows a SPONSOR label.",
            "image": f"Filename of the first Product Img attachment. The renderer loads {BONUS_IMAGE_DIR}/<image> and shows a name tile when it is missing.",
            "description_html": "Converted from the rich text field. Links keep their text but not the URL, so buyers are not sent off the checkout page.",
        },
        "bonuses": bonuses,
    })

    # An empty list is a valid result here (no sponsors ticked yet), unlike
    # speakers - but never overwrite live logos because the field went missing.
    if not sponsor_field_missing:
        write_json("sponsors.json", {
            "updated": today, "cycle": CYCLE,
            "_generated_by": generated,
            "_field_notes": {
                "source": f"Sponsors table records with {SPONSOR_STATUS_FIELD} = {SPONSOR_STATUS_SHOWN}.",
                "order": f"'{SPONSOR_ORDER_FIELD}', lowest first; blank sorts alphabetically after the numbered ones.",
                "link": f"'{SPONSOR_LINK_FIELD}'. Empty = logo not clickable.",
                "logo": f"Not stored. The renderer loads {SPONSOR_LOGO_DIR}/<slug>.png and shows the name as text when it is missing.",
            },
            "sponsors": sponsors,
        })

    summary = (report(speakers, sessions, link_report)
               + "\n" + session_page_report(sessions, page_issues, schedule)
               + "\n" + bonus_report(bonuses, bonus_issues, [i for c in claims for i in c["images"]])
               + "\n" + claim_report(claims, claim_issues)
               + "\n" + sponsor_report(sponsors, sponsor_issues, sponsor_field_missing))
    print(summary)
    path = os.environ.get("GITHUB_STEP_SUMMARY")
    if path:
        with open(path, "a", encoding="utf-8") as fh:
            fh.write(summary + "\n")


def write_json(path, payload):
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, indent=2, ensure_ascii=False)
        fh.write("\n")


if __name__ == "__main__":
    main()
