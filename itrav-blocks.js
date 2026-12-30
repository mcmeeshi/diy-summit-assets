/* ============================================================
   DIY TRIP SUMMIT - SHARED PAGE BLOCK RENDERERS
   One file, loaded by every summit page. Bug fixes happen here.

   Usage on a page (script tag omitted here on purpose - see
   paste-snippets for the exact markup):
     div.itrav-block with data-block="schedule" data-cta="on"

   Blocks available:
     schedule  - day-by-day lineup (registration page + schedule overview)
     directory - speaker directory
     day       - one day's session list (data-day="1|2|3")
     bonuses   - First Class Pass bonuses on the ThriveCart sales pages
                 (data-featured="4" overrides how many get full cards;
                  data-cta-href="#id" overrides where the buttons scroll;
                  data-cta="off" hides the buttons)
     sponsors  - sponsor logo strip, same on every page it is pasted on
     session   - one presentation page: title, video, presenter, free
                 gift, description, feedback link, their FCP bonus. Finds
                 its session by matching the page address to Squarespace
                 Page in Airtable, so every page carries the same snippet.
                 data-session="rec..." names the session instead. Learn
                 lessons do not use this block: they get static HTML from
                 learn-blocks.html, built by the publish workflow.

   Data attributes:
     data-cta="off"        hides all CTA buttons
     data-cta="waitlist"   schedule buttons use schedule.json -> ctas.waitlist
                           (any name in ctas works) instead of the main cta
     data-fullbleed="off"  day bands stay at content width

   Content sources (served from GitHub Pages; edits appear within ~1 min):
     speakers.json  - the people directory
     sessions.json  - what is presented, by whom, on which day
     schedule.json  - day themes, live calls, CTA config, bonus labels
     bonuses.json   - approved First Class Pass bonuses
     sponsors.json  - Sponsors table records with Status = Paid
   ============================================================ */
(function () {
  "use strict";

  /* GitHub Pages, not raw.githubusercontent. Pages serves .js with a real
     JavaScript content type and invalidates within about a minute of a push.
     raw.githubusercontent holds its own ~5 minute edge cache that no-store
     does not bypass, so JSON edits used to lag. Serves the images too. */
  var BASE = "https://mcmeeshi.github.io/diy-summit-assets/";
  var CSS_ID = "itrav-blocks-css";

  var CSS = [
    ".itrav-block{font-family:inherit;max-width:1000px;margin:0 auto;}",
    ".itrav-block *{box-sizing:border-box;}",

    ".itrav-day{margin:0 0 56px;}",
    ".itrav-day:last-child{margin-bottom:0;}",
    ".itrav-day-band{background:#657a9d;border-radius:0;padding:26px 24px;margin:0 0 28px;}",
    ".itrav-fullbleed .itrav-day-band{width:100vw;margin-left:calc(50% - 50vw);}",
    ".itrav-day-band-inner{max-width:1000px;margin:0 auto;}",
    ".itrav-day-band h3{font-family:inherit;margin:0 0 8px;font-size:25px;font-weight:700;color:#fff;line-height:1.2;letter-spacing:.5px;}",
    ".itrav-day-band h3 em{font-style:normal;color:#F2C181;}",
    ".itrav-day-band p{font-family:inherit;margin:0;font-size:16px;line-height:1.55;color:#fff;}",

    ".itrav-sub{margin:38px 0 18px;}",
    ".itrav-sub h4{font-family:inherit;margin:0 0 6px;font-size:20px;font-weight:700;color:#657a9d;line-height:1.3;}",
    ".itrav-sub p{font-family:inherit;margin:0;font-size:15px;line-height:1.55;color:#555;}",

    ".itrav-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:26px 12px;}",
    ".itrav-card{text-align:center;}",
    ".itrav-photo,.itrav-initials{width:100px;height:100px;border-radius:50%;margin:0 auto 12px;display:block;border:3px solid #657a9d;}",
    ".itrav-photo{object-fit:cover;object-position:center top;}",
    ".itrav-photo.itrav-photo-logo{object-fit:contain;object-position:center;border:0;border-radius:0;background:none;}",
    ".itrav-initials{background:#657a9d;color:#fff;font-family:inherit;font-size:30px;font-weight:700;line-height:94px;letter-spacing:1px;}",
    ".itrav-card-name{font-family:inherit;font-size:16px;font-weight:700;color:#657a9d;margin:0 0 2px;line-height:1.3;}",
    ".itrav-card-brand{font-family:inherit;font-size:13px;color:#888;margin:0 0 7px;line-height:1.3;}",
    ".itrav-card-session{font-family:inherit;font-size:18px;font-weight:600;color:#1a1a1a;margin:0;line-height:1.35;}",
    ".itrav-card-session.itrav-tba{color:#999;font-style:italic;}",

    ".itrav-live{background:#f6f5f3;border-left:5px solid #D4E17D;border-radius:4px;padding:22px 24px;margin:38px 0 0;display:flex;gap:28px;align-items:center;justify-content:space-between;}",
    ".itrav-live-main{flex:1 1 auto;min-width:0;}",
    ".itrav-live-panel{flex:0 0 auto;display:flex;gap:16px;}",
    ".itrav-panelist{width:86px;text-align:center;}",
    ".itrav-live-panel .itrav-photo,.itrav-live-panel .itrav-initials{width:66px;height:66px;margin:0 auto 7px;border-width:2px;}",
    ".itrav-live-panel .itrav-initials{font-size:21px;line-height:62px;}",
    ".itrav-panelist-name{font-family:inherit;font-size:12px;font-weight:600;color:#444;margin:0;line-height:1.3;}",
    ".itrav-live h4{font-family:inherit;margin:0 0 8px;font-size:19px;font-weight:700;color:#657a9d;line-height:1.3;}",
    ".itrav-live .itrav-live-topic{font-family:inherit;margin:0 0 4px;font-size:17px;font-weight:600;color:#1a1a1a;line-height:1.4;}",
    ".itrav-live .itrav-live-time{font-family:inherit;margin:0 0 8px;font-size:15px;color:#444;}",
    ".itrav-live .itrav-live-with{font-family:inherit;margin:0 0 8px;font-size:15px;color:#444;}",
    ".itrav-live .itrav-live-with strong{font-weight:600;}",
    ".itrav-live .itrav-live-note{font-family:inherit;margin:0;font-size:14px;color:#666;font-style:italic;}",
    ".itrav-live .itrav-tba{color:#999;font-style:italic;font-weight:400;}",

    ".itrav-cta-wrap{text-align:center;margin:30px 0 0;}",

    /* sponsor logos: centred rows of five, so a short last row stays balanced */
    ".itrav-sp{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;row-gap:30px;}",
    ".itrav-sp-item{flex:0 0 20%;height:150px;padding:8px 18px;display:flex;align-items:center;justify-content:center;text-decoration:none;}",
    "a.itrav-sp-item:hover{opacity:.8;}",
    "a.itrav-sp-item:focus-visible{outline:2px solid #657a9d;outline-offset:2px;}",
    ".itrav-sp-logo{display:block;max-width:100%;max-height:100%;width:auto;height:auto;object-fit:contain;}",
    ".itrav-sp-name{font-family:inherit;font-size:18px;font-weight:700;color:#657a9d;text-align:center;line-height:1.3;}",
    ".itrav-cta{display:inline-block;font-family:inherit;background:#F2C181;color:#1A1A1A !important;",
    "font-size:16px;font-weight:700;letter-spacing:.8px;padding:16px 38px;border-radius:6px;",
    "text-transform:uppercase;text-decoration:none !important;line-height:1.2;",
    "transition:opacity .15s ease;cursor:pointer;}",
    ".itrav-cta:hover{opacity:.88;color:#1A1A1A !important;}",
    '.itrav-cta::after{content:" \\2192";margin-left:2px;}',

    ".itrav-empty{font-family:inherit;font-size:15px;color:#999;font-style:italic;text-align:center;margin:0;padding:14px 0;}",

    "@media (max-width:640px){",
    ".itrav-photo,.itrav-initials{width:84px;height:84px;}",
    ".itrav-initials{font-size:25px;line-height:78px;}",
    ".itrav-day-band{padding:22px 20px;}",
    ".itrav-day-band h3{font-size:21px;}",
    ".itrav-day-band p{font-size:15px;}",
    ".itrav-sub h4{font-size:18px;}",
    ".itrav-card-name{font-size:14px;}",
    ".itrav-card-session{font-size:16px;}",
    ".itrav-live{padding:18px;flex-direction:column;align-items:flex-start;gap:18px;}",
    ".itrav-live-panel{gap:12px;flex-wrap:wrap;}",
    ".itrav-panelist{width:74px;}",
    ".itrav-live-panel .itrav-photo,.itrav-live-panel .itrav-initials{width:58px;height:58px;}",
    ".itrav-live-panel .itrav-initials{font-size:18px;line-height:54px;}",
    ".itrav-cta{padding:15px 24px;font-size:15px;width:100%;max-width:340px;}",
    "}",

    "@media (max-width:900px){.itrav-grid{grid-template-columns:repeat(4,1fr);}}",
    "@media (max-width:700px){.itrav-grid{grid-template-columns:repeat(3,1fr);gap:24px 12px;}",
    ".itrav-photo,.itrav-initials{width:92px;height:92px;}",
    ".itrav-initials{font-size:27px;line-height:86px;}}",

    /* ---- speaker directory ---- */
    ".itrav-dir{display:grid;grid-template-columns:repeat(3,1fr);gap:34px 24px;}",
    ".itrav-dir-card{text-align:center;}",
    ".itrav-dir .itrav-photo,.itrav-dir .itrav-initials{width:150px;height:150px;}",
    ".itrav-dir .itrav-initials{font-size:44px;line-height:144px;}",
    ".itrav-dir-name{font-family:inherit;font-size:19px;font-weight:700;color:#1a1a1a;margin:0 0 3px;line-height:1.3;}",
    ".itrav-dir-session{font-family:inherit;font-size:16px;font-weight:600;color:#657a9d;margin:0 0 4px;line-height:1.4;}",
    ".itrav-dir-brand{font-family:inherit;font-size:15px;color:#777;margin:0;line-height:1.4;}",
    ".itrav-dir-link{font-family:inherit;color:#657a9d;text-decoration:underline;}",
    ".itrav-dir-link:hover{color:#4e6180;}",
    ".itrav-acc{margin:12px 0 0;text-align:left;}",
    ".itrav-acc-btn{font-family:inherit;width:100%;background:#f6f5f3;border:0;border-left:4px solid #D4E17D;",
    "padding:10px 14px;font-size:14px;font-weight:600;color:#1a1a1a;cursor:pointer;text-align:left;border-radius:3px;}",
    ".itrav-acc-btn:hover{background:#efeeeb;}",
    ".itrav-acc-btn::after{content:\" +\";float:right;color:#657a9d;font-weight:700;}",
    ".itrav-acc.open .itrav-acc-btn::after{content:\" \\2212\";}",
    ".itrav-acc-body{display:none;padding:12px 14px 2px;font-family:inherit;font-size:14.5px;line-height:1.6;color:#444;}",
    ".itrav-acc.open .itrav-acc-body{display:block;}",

    /* ---- day page ---- */
    ".itrav-sessions{margin:0;}",
    ".itrav-row{display:flex;gap:22px;align-items:center;padding:22px 0;border-bottom:1px solid #e9e7e4;}",
    ".itrav-row:last-child{border-bottom:0;}",
    ".itrav-row .itrav-photo,.itrav-row .itrav-initials{width:76px;height:76px;margin:0;flex:0 0 auto;}",
    ".itrav-row .itrav-initials{font-size:23px;line-height:70px;}",
    ".itrav-row-main{flex:1 1 auto;min-width:0;}",
    ".itrav-row-title{font-family:inherit;font-size:19px;font-weight:700;color:#1a1a1a;margin:0 0 3px;line-height:1.35;}",
    ".itrav-row-by{font-family:inherit;font-size:15px;color:#666;margin:0;line-height:1.4;}",
    ".itrav-row-by strong{color:#444;font-weight:600;}",
    ".itrav-watch{flex:0 0 auto;display:inline-block;font-family:inherit;background:#F2C181;color:#1A1A1A !important;",
    "font-size:14px;font-weight:700;letter-spacing:.6px;text-transform:uppercase;padding:12px 26px;border-radius:6px;",
    "text-decoration:none !important;line-height:1.2;}",
    ".itrav-watch:hover{opacity:.88;color:#1A1A1A !important;}",
    ".itrav-watch.itrav-soon{background:#ece9e4;color:#8a8a8a !important;pointer-events:none;}",

    /* Desktop (3 across): every card in a row shares the same five row
       tracks (photo, name, talk, brand, bio), so brands and "Get to know"
       boxes line up with the longest title in that row. Browsers without
       subgrid keep the plain stacked cards. */
    "@media (min-width:901px){@supports (grid-template-rows:subgrid){",
    ".itrav-dir{row-gap:0;}",
    ".itrav-dir-card{display:grid;grid-row:span 5;grid-template-rows:subgrid;row-gap:0;padding-bottom:34px;}",
    ".itrav-dir-card>*{align-self:start;}}}",
    "@media (max-width:900px){.itrav-dir{grid-template-columns:repeat(2,1fr);}}",
    "@media (max-width:560px){.itrav-dir{grid-template-columns:1fr;gap:30px;}",
    ".itrav-dir .itrav-photo,.itrav-dir .itrav-initials{width:130px;height:130px;}",
    ".itrav-dir .itrav-initials{font-size:38px;line-height:124px;}",
    ".itrav-row{flex-wrap:wrap;gap:14px;}",
    ".itrav-row-main{flex:1 1 60%;}",
    ".itrav-watch{width:100%;text-align:center;padding:13px 20px;}}",

    "@media (max-width:480px){.itrav-grid{grid-template-columns:repeat(2,1fr);gap:24px 10px;}",
    ".itrav-photo,.itrav-initials{width:84px;height:84px;}",
    ".itrav-initials{font-size:25px;line-height:78px;}}",

    /* ---- First Class Pass bonuses (ThriveCart pages) ----
       ThriveCart styles bare elements, so every property that matters is
       set explicitly here rather than inherited. */
    ".itrav-bn{max-width:1000px;margin:0 auto;text-align:left;color:#1a1a1a;}",
    /* Montserrat on the sales pages. !important because ThriveCart's own
       element styles (Inter) out-rank a plain class rule. */
    ".itrav-bn,.itrav-bn *{font-family:\"Montserrat\",\"Helvetica Neue\",Arial,sans-serif !important;}",
    ".itrav-bn-feat{display:grid;gap:22px;margin:0 0 44px;}",
    ".itrav-bn-card>.itrav-bn-img,.itrav-bn-card>.itrav-bn-ph{grid-area:img;}",
    ".itrav-bn-card>.itrav-bn-head{grid-area:head;min-width:0;}",
    ".itrav-bn-card>.itrav-bn-desc{grid-area:desc;min-width:0;}",
    ".itrav-bn-body[hidden]{display:none !important;}",
    ".itrav-bn-cta-wrap{text-align:center;margin:0 0 44px;}",
    "a.itrav-bn-cta{display:inline-block;background:#D4E17D;color:#4B6185 !important;",
    "font-size:18px;font-weight:700;padding:16px 34px;border-radius:4.5px;text-decoration:none !important;",
    "line-height:1.25;letter-spacing:normal;text-transform:none;border:0;box-shadow:none;transition:opacity .15s ease;}",
    "a.itrav-bn-cta:hover{opacity:.88;color:#4B6185 !important;}",
    "a.itrav-bn-cta:focus-visible{outline:2px solid #657a9d;outline-offset:3px;}",
    ".itrav-bn-card{display:grid;grid-template-columns:160px minmax(0,1fr);grid-template-areas:\"img head\" \"img desc\";",
    "column-gap:28px;row-gap:0;align-items:start;",
    "background:#f6f5f3;border-radius:8px;padding:26px;}",
    ".itrav-bn-img,.itrav-bn-ph{display:block;width:100%;max-width:100%;aspect-ratio:1/1;border-radius:4px;margin:0;}",
    ".itrav-bn-img{object-fit:cover;background:#fff;box-shadow:0 4px 12px rgba(26,26,26,.12);}",
    ".itrav-bn-ph{background:linear-gradient(160deg,#657a9d,#4e6180);color:#fff;",
    "display:flex;flex-direction:column;justify-content:space-between;padding:10%;overflow:hidden;font-size:15px;}",
    ".itrav-bn-ph-brand{font-size:.62em;letter-spacing:.06em;text-transform:uppercase;opacity:.9;line-height:1.3;}",
    ".itrav-bn-ph-title{font-weight:700;line-height:1.2;display:-webkit-box;-webkit-box-orient:vertical;",
    "-webkit-line-clamp:6;overflow:hidden;}",
    ".itrav-bn-row .itrav-bn-ph span{display:none;}",
    ".itrav-bn-title{font-size:21px;font-weight:700;color:#1a1a1a;margin:0 0 6px;line-height:1.3;text-transform:none;letter-spacing:normal;}",
    ".itrav-bn-by{font-size:14px;color:#777;margin:0 0 12px;line-height:1.4;}",
    ".itrav-bn-sponsor{display:inline-block;font-size:10px;font-weight:700;letter-spacing:1.2px;",
    "text-transform:uppercase;color:#657a9d;border:1.5px solid #657a9d;border-radius:3px;padding:3px 6px 2px;",
    "margin-left:8px;vertical-align:middle;line-height:1.2;}",
    ".itrav-bn-desc{font-size:16px;line-height:1.6;color:#444;}",
    ".itrav-bn-desc p{font-size:16px;line-height:1.6;color:#444;margin:0 0 10px;}",
    ".itrav-bn-desc ul,.itrav-bn-desc ol{margin:0 0 10px;padding:0 0 0 22px;}",
    ".itrav-bn-desc ul{list-style:disc outside;}",
    ".itrav-bn-desc ol{list-style:decimal outside;}",
    ".itrav-bn-desc li{font-size:16px;line-height:1.55;color:#444;margin:0 0 4px;padding:0;}",
    ".itrav-bn-desc strong{color:#1a1a1a;font-weight:700;}",
    ".itrav-bn-cat{margin:0 0 40px;}",
    ".itrav-bn-cat:last-child{margin-bottom:0;}",
    ".itrav-bn-cat-h{font-size:20px;font-weight:700;color:#1a1a1a;margin:0 0 4px;padding:0 0 8px;",
    "border-bottom:2px solid #1a1a1a;line-height:1.3;text-transform:none;letter-spacing:normal;}",
    ".itrav-bn-row{border-bottom:1px solid #e9e7e4;}",
    ".itrav-bn-top{display:grid;grid-template-columns:64px minmax(0,1fr) auto;gap:16px;align-items:center;padding:14px 0;}",
    ".itrav-bn-row .itrav-bn-img{box-shadow:0 2px 6px rgba(26,26,26,.12);}",
    ".itrav-bn-row .itrav-bn-title{font-size:17px;font-weight:600;margin:0 0 3px;}",
    ".itrav-bn-row .itrav-bn-by{margin:0;}",
    "button.itrav-bn-more{-webkit-appearance:none;appearance:none;font-size:15px;font-weight:600;",
    "color:#657a9d;background:none;border:0;box-shadow:none;padding:8px 0 8px 8px;margin:0;width:auto;min-height:0;",
    "cursor:pointer;white-space:nowrap;text-transform:none;letter-spacing:normal;line-height:1.3;}",
    "button.itrav-bn-more:hover{color:#4e6180;background:none;}",
    "button.itrav-bn-more:focus-visible{outline:2px solid #657a9d;outline-offset:2px;border-radius:3px;}",
    "button.itrav-bn-more::after{content:\" \\25BE\";display:inline-block;transition:transform .2s ease;}",
    "button.itrav-bn-more[aria-expanded=\"true\"]::after{transform:rotate(180deg);}",
    ".itrav-bn-body{padding:0 0 18px 80px;}",
    "@media (max-width:640px){",
    ".itrav-bn-card{grid-template-columns:88px minmax(0,1fr);grid-template-areas:\"img head\" \"desc desc\";",
    "column-gap:16px;row-gap:14px;padding:18px;align-items:center;}",
    ".itrav-bn-card .itrav-bn-ph{font-size:9px;}",
    ".itrav-bn-title{font-size:18px;}",
    ".itrav-bn-top{grid-template-columns:48px minmax(0,1fr);gap:12px;}",
    ".itrav-bn-row .itrav-bn-title{font-size:16px;}",
    "button.itrav-bn-more{grid-column:2;justify-self:start;padding:2px 0;}",
    ".itrav-bn-body{padding:0 0 16px;}",
    "a.itrav-bn-cta{display:block;font-size:17px;padding:15px 20px;}",
    ".itrav-bn-cta-wrap{margin:0 0 36px;}",
    "}",
    "@media (prefers-reduced-motion:reduce){button.itrav-bn-more::after{transition:none;}}",
    /* ---- session page ----
       Fonts are named here, not inherited: the site loads Aleo for headings
       and Montserrat for text, and a Code Block does not pass either on.
       Buttons follow the site's primary button (blue, white text); on the
       blue bonus band they invert. */
    ".itrav-ss{font-family:'Montserrat',sans-serif;}",
    ".itrav-ss .itrav-ss-title,.itrav-ss .itrav-ss-name,.itrav-ss .itrav-ss-bonus h3{font-family:'Aleo',serif;}",
    ".itrav-ss .itrav-ss-title,.itrav-ss .itrav-ss-name{font-weight:500;color:#313D41;}",
    ".itrav-ss .itrav-cta{background:#657a9d;color:#fff !important;}",
    ".itrav-ss .itrav-cta:hover{color:#fff !important;}",
    ".itrav-ss .itrav-ss-bonus .itrav-cta{background:#fff;color:#657a9d !important;}",
    ".itrav-ss .itrav-ss-bonus .itrav-cta:hover{color:#657a9d !important;}",
    ".itrav-ss-title{font-family:inherit;font-size:34px;font-weight:700;line-height:1.25;color:#1a1a1a;text-align:center;margin:0 0 26px;}",
    ".itrav-ss-video{position:relative;width:100%;aspect-ratio:16/9;background:#1a1a1a;border-radius:4px;overflow:hidden;margin:0 0 38px;}",
    ".itrav-ss-video iframe{position:absolute;top:0;left:0;width:100%;height:100%;border:0;}",
    ".itrav-ss-soon{display:flex;align-items:center;justify-content:center;background:#f6f5f3;color:#888;font-family:inherit;font-size:18px;font-style:italic;}",
    ".itrav-ss-person{display:grid;grid-template-columns:170px minmax(0,1fr) 250px;gap:28px;align-items:start;margin:0 0 30px;}",
    ".itrav-ss-person .itrav-photo,.itrav-ss-person .itrav-initials{width:170px;height:170px;margin:0;}",
    ".itrav-ss-person .itrav-initials{font-size:48px;line-height:164px;text-align:center;}",
    ".itrav-ss-name{font-family:inherit;font-size:26px;font-weight:700;color:#1a1a1a;margin:0 0 4px;line-height:1.25;}",
    ".itrav-ss-brand{font-family:inherit;font-size:15px;font-weight:700;letter-spacing:.8px;text-transform:uppercase;color:#657a9d;margin:0 0 8px;line-height:1.35;}",
    ".itrav-ss-links{font-family:inherit;font-size:15px;color:#666;margin:0;line-height:1.5;}",
    ".itrav-ss-links a{color:#657a9d;text-decoration:underline;}",
    ".itrav-ss-links a:hover{color:#4e6180;}",
    ".itrav-ss-gift{text-align:center;}",
    ".itrav-ss-gift-label{font-family:inherit;font-size:15px;font-weight:700;letter-spacing:.8px;color:#1a1a1a;margin:0 0 10px;}",
    ".itrav-ss-gift .itrav-cta{display:block;width:100%;padding:14px 16px;font-size:14px;white-space:normal;}",
    ".itrav-ss-desc{font-family:inherit;font-size:17px;line-height:1.65;color:#333;margin:0 0 34px;}",
    ".itrav-ss-desc p{margin:0 0 12px;}",
    ".itrav-ss-desc ul,.itrav-ss-desc ol{margin:0 0 12px;padding:0 0 0 24px;}",
    ".itrav-ss-desc ul{list-style:disc outside;}",
    ".itrav-ss-desc ol{list-style:decimal outside;}",
    ".itrav-ss-desc li{margin:0 0 4px;}",
    ".itrav-ss-desc a{color:#657a9d;text-decoration:underline;}",
    ".itrav-ss-meta{margin:18px 0 0;}",
    ".itrav-ss-meta p{margin:0 0 6px;font-size:16px;}",
    ".itrav-ss-expert-gift{font-family:inherit;font-size:14px;margin:6px 0 0;line-height:1.4;}",
    ".itrav-ss-expert-gift a{color:#657a9d;text-decoration:underline;}",
    ".itrav-ss-bonus{background:#657a9d;padding:46px 24px;margin:46px 0 0;}",
    ".itrav-fullbleed .itrav-ss-bonus{width:100vw;margin-left:calc(50% - 50vw);}",
    ".itrav-ss-bonus-item{max-width:1000px;margin:0 auto;display:grid;grid-template-columns:240px minmax(0,1fr);gap:34px;align-items:start;}",
    ".itrav-ss-bonus-item+.itrav-ss-bonus-item{margin-top:40px;}",
    ".itrav-ss-bonus .itrav-bn-img,.itrav-ss-bonus .itrav-bn-ph{width:100%;aspect-ratio:1/1;border-radius:4px;display:block;}",
    ".itrav-ss-bonus .itrav-bn-img{object-fit:cover;background:#fff;}",
    ".itrav-ss-bonus h3{font-family:inherit;font-size:26px;font-weight:700;color:#F2C181;margin:0 0 12px;line-height:1.25;}",
    ".itrav-ss-bonus-desc{font-family:inherit;font-size:16px;line-height:1.6;color:#fff;margin:0 0 22px;}",
    ".itrav-ss-bonus-desc p{margin:0 0 10px;color:#fff;}",
    ".itrav-ss-bonus-desc ul,.itrav-ss-bonus-desc ol{margin:0 0 10px;padding:0 0 0 22px;color:#fff;}",
    ".itrav-ss-bonus-desc ul{list-style:disc outside;}",
    ".itrav-ss-bonus-desc strong{color:#fff;}",
    ".itrav-ss-bonus .itrav-cta-wrap{text-align:left;margin:0 0 12px;}",
    ".itrav-ss-login{font-family:inherit;font-size:14px;color:#fff;margin:0;}",
    ".itrav-ss-login a{color:#fff;text-decoration:underline;}",
    "@media (max-width:760px){",
    ".itrav-ss-title{font-size:27px;}",
    ".itrav-ss-person{grid-template-columns:1fr;gap:16px;text-align:center;}",
    ".itrav-ss-person .itrav-photo,.itrav-ss-person .itrav-initials{width:140px;height:140px;margin:0 auto;}",
    ".itrav-ss-person .itrav-initials{font-size:40px;line-height:134px;}",
    ".itrav-ss-gift{max-width:340px;margin:0 auto;width:100%;}",
    ".itrav-ss-bonus{padding:34px 20px;}",
    ".itrav-ss-bonus-item{grid-template-columns:1fr;gap:20px;}",
    ".itrav-ss-bonus .itrav-bn-img,.itrav-ss-bonus .itrav-bn-ph{max-width:220px;}",
    ".itrav-ss-bonus .itrav-cta{width:100%;}",
    "}",
    "@media (max-width:900px){.itrav-sp-item{flex-basis:33.333%;height:130px;}}",
    "@media (max-width:480px){.itrav-sp-item{flex-basis:50%;height:105px;padding:6px 12px;}}",
  ].join("");

  function injectCSS() {
    if (document.getElementById(CSS_ID)) return;
    var s = document.createElement("style");
    s.id = CSS_ID;
    s.appendChild(document.createTextNode(CSS));
    document.head.appendChild(s);
  }

  function esc(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function initials(name) {
    var skip = { and: 1, "&": 1, the: 1, of: 1 };
    var words = String(name || "").split(/[\s&]+/).filter(function (w) {
      return w && !skip[w.toLowerCase()];
    });
    return words.slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join("");
  }

  /* A speaker's photo is either an explicit repo path, or - if none is set -
     images/speakers/<slug>.jpg by convention. Dropping a correctly named file
     into the repo is therefore the whole job; no JSON edit needed. If the file
     is missing the image errors and photoFallback() swaps in the initials. */
  function avatar(s) {
    var path = s.photo || (s.slug ? "images/speakers/" + s.slug + ".jpg" : "");
    if (!path) {
      return '<div class="itrav-initials" aria-hidden="true">' + esc(initials(s.name)) + "</div>";
    }
    /* logo: a summit logo standing in for a person (the compilation card).
       It is contained rather than cropped, and falls back to s.fallback
       (the host's headshot) if the logo file is not in the repo yet. */
    return '<img class="itrav-photo' + (s.logo ? " itrav-photo-logo" : "") + '" src="' + BASE + esc(path) +
           '" alt="' + esc(s.alt || s.name) + '" loading="lazy"' +
           (s.fallback ? ' data-fallback="' + BASE + esc(s.fallback) + '"' : "") +
           ' data-initials="' + esc(s.initials || initials(s.name)) + '">';
  }

  /* The stand-in "person" for a Destination Expert compilation when
     schedule.json -> compilation_card has an image: the summit logo, with
     the host's headshot as the fallback while the logo is not uploaded.
     Returns null when the card is not configured. */
  function compilationLogo(sess, people, compCard) {
    if (!compCard || !compCard.image) return null;
    var cast = (sess.speakers || []).map(function (sl) { return people[sl]; }).filter(Boolean);
    var hosts = cast.filter(function (p) { return p.role !== "expert"; });
    var n = cast.length - hosts.length;
    var name = String(compCard.name || "").replace("{count}", n ? String(n) : "").replace(/^\s+/, "");
    return {
      name: name,
      brand: compCard.brand || "",
      photo: compCard.image,
      logo: true,
      alt: compCard.alt || "DIY Trip Summit",
      fallback: hosts.length ? "images/speakers/" + hosts[0].slug + ".jpg" : "",
      initials: hosts.length ? initials(hosts[0].name) : initials(name)
    };
  }

  /* Image load errors do not bubble, but they do capture - so one listener on
     the block catches every missing headshot or bonus image without any
     inline handler. */
  function photoFallback(el) {
    el.addEventListener("error", function (ev) {
      var img = ev.target;
      if (!img || img.tagName !== "IMG") return;
      var next = img.getAttribute("data-fallback");
      if (next) {
        img.removeAttribute("data-fallback");
        img.classList.remove("itrav-photo-logo");
        img.src = next;
        return;
      }
      var div;
      if (img.classList.contains("itrav-photo")) {
        div = document.createElement("div");
        div.className = "itrav-initials";
        div.setAttribute("aria-hidden", "true");
        div.textContent = img.getAttribute("data-initials") || "";
      } else if (img.classList.contains("itrav-sp-logo")) {
        div = document.createElement("span");
        div.className = "itrav-sp-name";
        div.textContent = img.getAttribute("alt") || "";
      } else if (img.classList.contains("itrav-bn-img")) {
        var wrap = document.createElement("div");
        wrap.innerHTML = bonusTile(img.getAttribute("data-title"), img.getAttribute("data-brand"));
        div = wrap.firstChild;
      } else {
        return;
      }
      if (img.parentNode) img.parentNode.replaceChild(div, img);
    }, true);
  }

  /* Stand-in for a bonus image that is not in the repo yet: the product
     name on a blue tile, so the page still looks finished. */
  function bonusTile(title, brand) {
    return '<div class="itrav-bn-ph" aria-hidden="true">' +
             '<span class="itrav-bn-ph-brand">' + esc(brand || "") + "</span>" +
             '<span class="itrav-bn-ph-title">' + esc(title || "") + "</span></div>";
  }

  /* label = the talk title, or the country for a destination expert */
  function card(s, label, tba) {
    var text = label || tba || "";
    var isTba = !label;
    return '<div class="itrav-card">' +
             avatar(s) +
             '<p class="itrav-card-name">' + esc(s.name) + "</p>" +
             (s.brand ? '<p class="itrav-card-brand">' + esc(s.brand) + "</p>" : "") +
             '<p class="itrav-card-session' + (isTba ? " itrav-tba" : "") + '">' + esc(text) + "</p>" +
           "</div>";
  }

  function ctaButton(cta, on, labelOverride) {
    if (!on || !cta) return "";
    var label = labelOverride || cta.label;
    if (!label) return "";
    var toggle = cta.formkit_uid
      ? ' data-formkit-toggle="' + esc(cta.formkit_uid) + '"'
      : "";
    return '<div class="itrav-cta-wrap"><a class="itrav-cta" href="' +
             esc(cta.href || "#") + '"' + toggle + ">" + esc(label) + "</a></div>";
  }

  function renderSchedule(el, data) {
    var people = {};
    ((data.speakers && data.speakers.speakers) || []).forEach(function (s) {
      people[s.slug] = s;
    });
    var sessions = (data.sessions && data.sessions.sessions) || [];
    var sched = data.schedule || {};
    var days = sched.days || [];
    /* data-cta="on" uses the main cta; any other value except "off" picks a
       named alternative from schedule.json -> ctas (e.g. "waitlist"), so two
       pages can point at different forms at once. Unset fields fall back to
       the main cta. */
    var ctaMode = el.getAttribute("data-cta") || "on";
    var cta = sched.cta || {};
    if (ctaMode !== "on" && ctaMode !== "off") {
      var alt = (sched.ctas || {})[ctaMode];
      if (alt) {
        var merged = {};
        Object.keys(cta).forEach(function (k) { merged[k] = cta[k]; });
        Object.keys(alt).forEach(function (k) { merged[k] = alt[k]; });
        cta = merged;
      } else {
        console.warn("itrav-blocks: no ctas." + ctaMode + " in schedule.json; using the main cta");
      }
    }
    var ph = sched.placeholders || {};
    var intro = sched.compilation_intro || "";
    var ctaOn = ctaMode !== "off";
    var html = "";

    function lookup(slugs) {
      return (slugs || []).map(function (sl) { return people[sl]; }).filter(Boolean);
    }

    function panelFaces(panels, lc) {
      var people_ = [];
      panels.forEach(function (p) {
        lookup(p.speakers).forEach(function (sp) { people_.push(sp); });
      });
      if (!people_.length && lc && lc.panelists) people_ = lookup(lc.panelists);
      if (!people_.length) return "";
      return '<div class="itrav-live-panel">' +
        people_.map(function (sp) {
          return '<div class="itrav-panelist">' + avatar(sp) +
                 '<p class="itrav-panelist-name">' + esc(sp.name) + "</p></div>";
        }).join("") + "</div>";
    }

    days.forEach(function (day) {
      var mine = sessions.filter(function (s) { return Number(s.day) === Number(day.n); });
      var singles = mine.filter(function (s) { return s.kind === "single"; });
      var comps = mine.filter(function (s) { return s.kind === "compilation"; });
      var panels = mine.filter(function (s) { return s.kind === "live_panel"; });

      html += '<div class="itrav-day">';
      html += '<div class="itrav-day-band"><div class="itrav-day-band-inner">' +
                "<h3>DAY " + esc(day.n) + ": <em>" + esc(day.theme) + "</em></h3>" +
                (day.blurb ? "<p>" + esc(day.blurb) + "</p>" : "") +
              "</div></div>";

      /* One card per presenter. Compilation sessions contribute their
         NON-expert presenters here (the hosts who front the session); the
         destination experts stay in the sub-section below. */
      var entries = [];
      singles.forEach(function (sess) {
        lookup(sess.speakers).forEach(function (p) {
          entries.push({ person: p, title: sess.title, rank: sess.sort_rank, ord: sess.display_order });
        });
      });
      /* With schedule.json -> compilation_card set, the session shows as ONE
         card with the summit logo instead of a card per host, so a host who
         also gives a talk that day is not pictured twice in a row. */
      comps.forEach(function (sess) {
        var logo = compilationLogo(sess, people, sched.compilation_card);
        if (logo) {
          entries.push({ person: logo, title: sess.title, rank: sess.sort_rank, ord: sess.display_order });
          return;
        }
        lookup(sess.speakers).filter(function (p) { return p.role !== "expert"; }).forEach(function (p) {
          entries.push({ person: p, title: sess.title, rank: sess.sort_rank, ord: sess.display_order });
        });
      });
      /* Display Order from Airtable wins. Blank falls back to the old
         hosts-then-sponsors-then-alphabetical rule. */
      entries.sort(function (a, b) {
        var oa = a.ord == null ? 9999 : a.ord, ob = b.ord == null ? 9999 : b.ord;
        if (oa !== ob) return oa - ob;
        var ra = a.rank == null ? 2 : a.rank, rb = b.rank == null ? 2 : b.rank;
        if (ra !== rb) return ra - rb;
        return a.title.localeCompare(b.title);
      });
      html += entries.length
        ? '<div class="itrav-grid">' +
            entries.map(function (e) { return card(e.person, e.title, ph.topic_tba); }).join("") +
          "</div>"
        : '<p class="itrav-empty">' + esc(ph.speakers_tba || "") + "</p>";

      if (day.cta_after_speakers) html += ctaButton(cta, ctaOn);

      /* multi-speaker compilation sessions get their own sub-section */
      comps.forEach(function (sess) {
        html += '<div class="itrav-sub">' +
                  "<h4>Day " + esc(day.n) + ": " + esc(sess.title) + "</h4>" +
                  (intro ? "<p>" + esc(intro) + "</p>" : "") +
                "</div>";
        var experts = lookup(sess.speakers).filter(function (p) { return p.role === "expert"; });
        html += experts.length
          ? '<div class="itrav-grid">' +
              experts.map(function (p) { return card(p, p.country, ph.topic_tba); }).join("") +
            "</div>"
          : '<p class="itrav-empty">' + esc(ph.speakers_tba || "") + "</p>";
      });

      /* live Zoom session */
      if (day.live_call) {
        var lc = day.live_call;
        html += '<div class="itrav-live"><div class="itrav-live-main">' +
                  "<h4>Day " + esc(day.n) + ": " + esc(lc.heading) + "</h4>" +
                  '<p class="itrav-live-topic' + (lc.topic ? "" : " itrav-tba") + '">' +
                    esc(lc.topic || ph.topic_tba || "") + "</p>" +
                  '<p class="itrav-live-time' + (lc.time ? "" : " itrav-tba") + '">' +
                    esc(lc.time || ph.time_tba || "") + "</p>" +
                  (lc.note ? '<p class="itrav-live-note">' + esc(lc.note) + "</p>" : "") +
                "</div>" + panelFaces(panels, lc) + "</div>";
        if (lc.cta_after) html += ctaButton(cta, ctaOn, cta.label_live);
      }

      html += "</div>";
    });

    if (html) el.innerHTML = html;
  }


  /* ---------- block: directory ---------- */
  function renderDirectory(el, data) {
    var speakers = (data.speakers && data.speakers.speakers) || [];
    var cfg = (data.schedule && data.schedule.directory) || {};
    var expertLabel = cfg.expert_label || "{country} Expert";
    var bioLabel = cfg.bio_label || "Get to know {name}";
    var groups = cfg.groups || [
      { roles: ["host"], label: "Your Hosts" },
      { roles: ["sponsor"], label: "Our Sponsors" },
      { roles: ["speaker", "expert"], label: "Your Speakers" }
    ];
    /* Sponsor speakers follow the sponsor logo order ('⚙️ Order On Website'
       in the Sponsors table). A speaker is matched to a sponsor by brand
       (same slug, or brand starting with the sponsor's name, e.g.
       "Daily Drop Pro" -> Daily Drop), else by website domain. Unmatched
       sponsor speakers sort alphabetically after the matched ones. Hosts
       and everyone else are unaffected (rank 0 for all, so alphabetical). */
    var sponsorList = (data.sponsors && data.sponsors.sponsors) || [];
    function dirSlug(t) {
      return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .toLowerCase().replace(/[^a-z0-9\s-]/g, "").trim().replace(/[\s-]+/g, "-");
    }
    function dirDomain(u) {
      var m = String(u || "").toLowerCase().match(/^https?:\/\/(?:www\.)?([^\/?#]+)/);
      return m ? m[1] : "";
    }
    function sponsorRank(s) {
      if (s.role !== "sponsor") return 0;
      var b = dirSlug(s.brand), d = dirDomain(s.link), hit = null;
      sponsorList.forEach(function (sp) {
        if (hit) return;
        if (b && (b === sp.slug || b.indexOf(sp.slug + "-") === 0)) hit = sp;
      });
      sponsorList.forEach(function (sp) {
        if (hit) return;
        if (d && d === dirDomain(sp.link)) hit = sp;
      });
      if (!hit) return 1e6;
      return hit.order == null ? 1e5 : hit.order;
    }
    /* One continuous grid - no headings, no dividing rules. The groups
       config still sets the ORDER (hosts, then sponsors, then the rest);
       inside each group it stays alphabetical. Anyone whose role is not
       covered by a group goes last so nobody silently disappears. */
    var ordered = [];
    var placed = {};
    groups.forEach(function (g) {
      var mine = speakers.filter(function (s) {
        return g.roles.indexOf(s.role) > -1 && !placed[s.slug];
      });
      mine.sort(function (a, b) {
        var oa = sponsorRank(a), ob = sponsorRank(b);
        if (oa !== ob) return oa - ob;
        return a.name.localeCompare(b.name);
      });
      mine.forEach(function (s) { placed[s.slug] = true; ordered.push(s); });
    });
    var leftovers = speakers.filter(function (s) { return !placed[s.slug]; });
    leftovers.sort(function (a, b) { return a.name.localeCompare(b.name); });
    ordered = ordered.concat(leftovers);

    var html = ordered.length
      ? '<div class="itrav-dir">' + ordered.map(dirCard).join("") + "</div>"
      : "";

    function dirCard(s) {
      var line = s.role === "expert" && s.country
        ? expertLabel.replace("{country}", s.country)
        : (s.talk_titles && s.talk_titles.length ? s.talk_titles.join(" &middot; ") : "");
      var brandHtml = "";
      if (s.brand) {
        brandHtml = s.link
          ? '<p class="itrav-dir-brand"><a class="itrav-dir-link" href="' + esc(s.link) +
            '" target="_blank" rel="noopener">' + esc(s.brand) + "</a></p>"
          : '<p class="itrav-dir-brand">' + esc(s.brand) + "</p>";
      }
      return '<div class="itrav-dir-card">' +
               avatar(s) +
               '<p class="itrav-dir-name">' + esc(s.name) + "</p>" +
               (line ? '<p class="itrav-dir-session">' + line + "</p>" : "<div></div>") +
               (brandHtml || "<div></div>") +
               (s.bio
                 ? '<div class="itrav-acc"><button type="button" class="itrav-acc-btn">' +
                     esc(bioLabel.replace("{name}", s.name.split(" ")[0])) +
                   '</button><div class="itrav-acc-body">' + esc(s.bio) + "</div></div>"
                 : "<div></div>") +
             "</div>";
    }

    if (html) {
      el.innerHTML = html;
      el.addEventListener("click", function (ev) {
        var btn = ev.target.closest && ev.target.closest(".itrav-acc-btn");
        if (!btn) return;
        btn.parentNode.classList.toggle("open");
      });
    }
  }

  /* ---------- block: day ---------- */
  function renderDay(el, data) {
    var people = {};
    ((data.speakers && data.speakers.speakers) || []).forEach(function (s) { people[s.slug] = s; });
    var sessions = (data.sessions && data.sessions.sessions) || [];
    var sched = data.schedule || {};
    var cfg = sched.day_page || {};
    var dayNum = Number(el.getAttribute("data-day"));
    if (!dayNum) { console.warn("itrav-blocks: day block needs data-day"); return; }
    var showPhotos = el.getAttribute("data-photos") !== "off";


    var mine = sessions.filter(function (s) {
      return Number(s.day) === dayNum && s.kind !== "live_panel";
    }).sort(function (a, b) {
      var oa = a.display_order == null ? 9999 : a.display_order;
      var ob = b.display_order == null ? 9999 : b.display_order;
      return oa - ob;
    });
    if (!mine.length) {
      el.innerHTML = '<p class="itrav-empty">' +
        esc((sched.placeholders || {}).speakers_tba || "Sessions announced soon") + "</p>";
      return;
    }

    el.innerHTML = '<div class="itrav-sessions">' + mine.map(function (sess) {
      var cast = (sess.speakers || []).map(function (sl) { return people[sl]; }).filter(Boolean);
      var names = cast.map(function (p) { return p.name; });
      var joined = names.length <= 1 ? (names[0] || "")
        : names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
      /* Individual presentation rows are NOT time-gated. The button says
         Watch and links as soon as Airtable has a Squarespace Page, so the
         team can click through and test every link before launch. Access is
         controlled by the session page being inactive in Squarespace, which
         redirects to the expired/upgrade page. The time gate lives on the
         day-level button instead. */
      var btn = sess.page_url
        ? '<a class="itrav-watch" href="' + esc(sess.page_url) + '">' +
            esc(cfg.watch_label || "Watch") + "</a>"
        : '<span class="itrav-watch itrav-soon">' +
            esc(cfg.soon_label || "Coming soon") + "</span>";
      var face = sess.kind === "compilation" && compilationLogo(sess, people, sched.compilation_card);
      if (!face && cast.length) face = cast[0];
      return '<div class="itrav-row">' +
               (showPhotos && face ? avatar(face) : "") +
               '<div class="itrav-row-main">' +
                 '<p class="itrav-row-title">' + esc(sess.title) + "</p>" +
                 (joined ? '<p class="itrav-row-by">with <strong>' + esc(joined) + "</strong></p>" : "") +
               "</div>" + btn +
             "</div>";
    }).join("") + "</div>";
  }

  /* ---------- block: bonuses ----------
     Top-ranked bonuses get full cards; the rest sit in category lists with
     the description one tap away. Every contributor's title, brand and
     image stays visible without a click. Order is Display ranking from
     Airtable; category order and headings come from schedule.json. */
  /* Loads Montserrat once per page, unless the page already has it. */
  function loadMontserrat() {
    if (document.getElementById("itrav-montserrat")) return;
    var links = document.querySelectorAll('link[href*="fonts.googleapis.com"]');
    for (var i = 0; i < links.length; i++) {
      if (/family=Montserrat[^&]*wght@[^&]*400[^&]*600[^&]*700/.test(links[i].href)) return;
    }
    var l = document.createElement("link");
    l.id = "itrav-montserrat";
    l.rel = "stylesheet";
    l.href = "https://fonts.googleapis.com/css2?family=Montserrat:wght@400;600;700&display=swap";
    document.head.appendChild(l);
  }

  function renderBonuses(el, data) {
    var list = (data.bonuses && data.bonuses.bonuses) || [];
    if (!list.length) return;
    loadMontserrat();
    var cfg = (data.schedule && data.schedule.bonuses) || {};
    var cats = cfg.categories || [];
    var n = parseInt(el.getAttribute("data-featured"), 10);
    if (isNaN(n)) n = cfg.featured_count == null ? 4 : cfg.featured_count;
    var uid = "itrav-bn-" + Math.random().toString(36).slice(2, 8) + "-";
    var readMore = cfg.read_more || "Read more";
    var showLess = cfg.show_less || "Show less";

    var cta = cfg.cta || {};
    var ctaOn = el.getAttribute("data-cta") !== "off" && (cta.labels || []).length;
    var ctaHref = el.getAttribute("data-cta-href") || cta.href || "#checkout";
    var ctaCount = 0;

    function img(b) {
      if (!b.image) return bonusTile(b.title, b.brand);
      return '<img class="itrav-bn-img" src="' + BASE + "images/bonuses/" + encodeURIComponent(b.image) +
             '" alt="' + esc(b.title) + '" loading="lazy" data-title="' + esc(b.title) +
             '" data-brand="' + esc(b.brand) + '">';
    }
    /* Labels take turns in the order schedule.json lists them. */
    function ctaButton() {
      if (!ctaOn) return "";
      var label = cta.labels[ctaCount++ % cta.labels.length];
      return '<div class="itrav-bn-cta-wrap"><a class="itrav-bn-cta" href="' + esc(ctaHref) + '">' +
             esc(label) + "</a></div>";
    }
    function by(b) {
      return '<p class="itrav-bn-by">' + (b.brand ? esc(cfg.by_label || "by") + " " + esc(b.brand) : "") +
             (b.sponsor ? '<span class="itrav-bn-sponsor">' + esc(cfg.sponsor_label || "Sponsor") + "</span>" : "") +
             "</p>";
    }

    var featured = list.slice(0, Math.max(0, n));
    var rest = list.slice(featured.length);
    var html = "";

    if (featured.length) {
      html += '<div class="itrav-bn-feat">' + featured.map(function (b) {
        return '<div class="itrav-bn-card">' + img(b) +
                 '<div class="itrav-bn-head"><h3 class="itrav-bn-title">' + esc(b.title) + "</h3>" + by(b) + "</div>" +
                 '<div class="itrav-bn-desc">' + (b.description_html || "") + "</div>" +
               "</div>";
      }).join("") + "</div>";
    }

    /* Sections in the configured order, then anything whose category is
       not configured, so nobody silently disappears. */
    var sections = cats.map(function (c) { return { label: c.label, items: [], value: c.value }; });
    var other = { label: cfg.other_label || "More bonuses", items: [] };
    rest.forEach(function (b) {
      var hit = null;
      sections.forEach(function (sec) { if (sec.value === b.category) hit = sec; });
      (hit || other).items.push(b);
    });
    sections.push(other);

    /* A button after the featured cards and between category sections -
       not after the last one, where the page's own content takes over. */
    var filled = sections.filter(function (sec) { return sec.items.length; });
    if (featured.length && filled.length) html += ctaButton();

    var i = 0;
    filled.forEach(function (sec, k) {
      if (k > 0) html += ctaButton();
      html += '<div class="itrav-bn-cat"><h3 class="itrav-bn-cat-h">' + esc(sec.label) + "</h3>" +
        sec.items.map(function (b) {
          var id = uid + (i++);
          var hasDesc = !!b.description_html;
          return '<div class="itrav-bn-row"><div class="itrav-bn-top">' + img(b) +
                   '<div><p class="itrav-bn-title">' + esc(b.title) + "</p>" + by(b) + "</div>" +
                   (hasDesc ? '<button type="button" class="itrav-bn-more" aria-expanded="false" aria-controls="' +
                     id + '">' + esc(readMore) + "</button>" : "") +
                 "</div>" +
                 (hasDesc ? '<div class="itrav-bn-body itrav-bn-desc" id="' + id + '" hidden>' +
                   b.description_html + "</div>" : "") +
               "</div>";
        }).join("") + "</div>";
    });

    el.innerHTML = '<div class="itrav-bn">' + html + "</div>";
    fitHeight(el);
    el.addEventListener("click", function (ev) {
      var go = ev.target.closest && ev.target.closest(".itrav-bn-cta");
      if (go) {
        var href = go.getAttribute("href") || "";
        var target = href.charAt(0) === "#" ? document.getElementById(href.slice(1)) : null;
        if (target) {
          ev.preventDefault();
          target.scrollIntoView({ behavior: "smooth", block: "start" });
        } else if (href.charAt(0) === "#") {
          console.warn("itrav-blocks: no element with id '" + href.slice(1) + "' for the bonus buttons to scroll to");
        }
        return;
      }
      var btn = ev.target.closest && ev.target.closest(".itrav-bn-more");
      if (!btn) return;
      var open = btn.getAttribute("aria-expanded") === "true";
      var body = document.getElementById(btn.getAttribute("aria-controls"));
      btn.setAttribute("aria-expanded", open ? "false" : "true");
      btn.textContent = open ? readMore : showLess;
      if (body) body.hidden = open;
      if (el._itravFit) el._itravFit();
    });
  }

  /* Sponsor logos. Who shows, in what order and where each links all come
     from Airtable via sponsors.json, so one edit updates every page. The
     logo is images/sponsors/<slug>.png by convention - uploading a correctly
     named file is the whole job. A missing file shows the name as text. */
  function renderSponsors(el, data) {
    var list = (data.sponsors && data.sponsors.sponsors) || [];
    if (!list.length) return;
    el.innerHTML = '<div class="itrav-sp">' + list.map(function (s) {
      var img = '<img class="itrav-sp-logo" src="' + BASE + "images/sponsors/" + esc(s.slug) +
                '.png" alt="' + esc(s.name) + '" loading="lazy">';
      return s.link
        ? '<a class="itrav-sp-item" href="' + esc(s.link) + '" target="_blank" rel="sponsored noopener">' + img + "</a>"
        : '<div class="itrav-sp-item">' + img + "</div>";
    }).join("") + "</div>";
  }

  /* ---------- block: session ----------
     One presentation's page. Everything comes from Airtable through
     sessions.json; schedule.json -> session_page holds only wording and the
     two First Class Pass links. The page finds its own session by address,
     so duplicating the template page and filling Squarespace Page in
     Airtable is the whole per-page job. */
  function pagePath(url) {
    try {
      return new URL(url, window.location.href).pathname.replace(/\/+$/, "").toLowerCase();
    } catch (e) {
      return "";
    }
  }

  function renderSession(el, data) {
    var people = {};
    ((data.speakers && data.speakers.speakers) || []).forEach(function (s) { people[s.slug] = s; });
    var sessions = (data.sessions && data.sessions.sessions) || [];
    var sched = data.schedule || {};
    var cfg = sched.session_page || {};
    var wanted = el.getAttribute("data-session") || "";

    var sess = null;
    var here = pagePath(window.location.href);
    if (wanted) {
      sessions.forEach(function (s) { if (s.id === wanted) sess = s; });
    } else {
      sessions.forEach(function (s) {
        if (s.page_url && pagePath(s.page_url) === here) sess = s;
      });
    }
    /* The template page shows a sample session so layout changes can be
       checked without duplicating it: the first one with a video and a
       description, or schedule.json -> session_page.template_session. */
    if (!sess && cfg.template_path && here === pagePath(cfg.template_path)) {
      sessions.forEach(function (s) {
        if (!sess && cfg.template_session && s.id === cfg.template_session) sess = s;
      });
      sessions.forEach(function (s) {
        if (!sess && s.kind === "single" && s.video_id && s.description_html) sess = s;
      });
      sessions.forEach(function (s) { if (!sess && s.kind !== "live_panel") sess = s; });
    }
    if (!sess) {
      console.warn("itrav-blocks: no session for " + (wanted || window.location.pathname));
      el.innerHTML = '<p class="itrav-empty">' + esc(cfg.unlinked || "This page is not linked to a session yet.") +
        (wanted ? "" : "<br><strong>" + esc(window.location.origin + window.location.pathname) + "</strong>") + "</p>";
      return;
    }

    var pres = {};
    (sess.presenters || []).forEach(function (p) { pres[p.slug] = p; });
    var cast = (sess.speakers || []).map(function (sl) { return people[sl]; }).filter(Boolean);
    var isComp = sess.kind === "compilation";
    var leads = isComp ? cast.filter(function (p) { return p.role !== "expert"; }) : cast;
    var experts = isComp ? cast.filter(function (p) { return p.role === "expert"; }) : [];

    function ext(href, text, cls) {
      return '<a' + (cls ? ' class="' + cls + '"' : "") + ' href="' + esc(href) +
             '" target="_blank" rel="noopener">' + esc(text) + "</a>";
    }

    function giftBox(p, info) {
      var label, text, href;
      if (info.gift_url && info.gift_title) {
        label = cfg.free_gift_label || "FREE GIFT:"; text = info.gift_title; href = info.gift_url;
      } else if (info.website) {
        label = cfg.learn_more_label || "LEARN MORE:"; text = p.brand || p.name; href = info.website;
      } else {
        return "<div></div>";
      }
      return '<div class="itrav-ss-gift"><p class="itrav-ss-gift-label">' + esc(label) + "</p>" +
             ext(href, text, "itrav-cta") + "</div>";
    }

    function personBlock(p) {
      var info = pres[p.slug] || {};
      var links = [];
      if (info.website) links.push(ext(info.website, cfg.website_label || "Website"));
      if (info.social) links.push(ext(info.social, cfg.social_label || "Social Media"));
      return '<div class="itrav-ss-person">' +
               "<div>" + avatar(p) + "</div>" +
               "<div>" +
                 '<h2 class="itrav-ss-name">' + esc(p.name) + "</h2>" +
                 (p.brand ? '<p class="itrav-ss-brand">' + esc(p.brand) + "</p>" : "") +
                 (links.length ? '<p class="itrav-ss-links">' + links.join(" | ") + "</p>" : "") +
                 (p.bio
                   ? '<div class="itrav-acc"><button type="button" class="itrav-acc-btn">' +
                       esc(cfg.bio_label || "Speaker Bio") + '</button><div class="itrav-acc-body">' +
                       esc(p.bio) + "</div></div>"
                   : "") +
               "</div>" + giftBox(p, info) +
             "</div>";
    }

    function expertCard(p) {
      var info = pres[p.slug] || {};
      var label = ((sched.directory || {}).expert_label || "{country} Expert").replace("{country}", p.country || "");
      return '<div class="itrav-card">' + avatar(p) +
               '<p class="itrav-card-name">' + esc(p.name) + "</p>" +
               (p.country ? '<p class="itrav-card-brand">' + esc(label) + "</p>" : "") +
               (p.brand
                 ? '<p class="itrav-card-brand">' + (info.website ? ext(info.website, p.brand, "itrav-dir-link") : esc(p.brand)) + "</p>"
                 : "") +
               (info.gift_url && info.gift_title
                 ? '<p class="itrav-ss-expert-gift">' + esc(cfg.expert_gift_label || "Free gift") + ": " +
                     ext(info.gift_url, info.gift_title) + "</p>"
                 : "") +
             "</div>";
    }

    var html = "";
    if (el.getAttribute("data-title") !== "off") {
      html += '<h1 class="itrav-ss-title">' + esc(sess.title) + "</h1>";
    }
    var ratio = Number(sess.video_ratio) > 0 ? Number(sess.video_ratio) : 16 / 9;
    html += sess.video_id
      ? '<div class="itrav-ss-video" style="aspect-ratio:' + ratio + '"><iframe src="https://go.screenpal.com/player/' +
          encodeURIComponent(sess.video_id) + '?ff=1&title=0&dcc=1" title="' + esc(sess.title) +
          '" allowfullscreen="true" scrolling="no"></iframe></div>'
      : '<div class="itrav-ss-video itrav-ss-soon">' + esc(cfg.video_soon || "Video coming soon") + "</div>";

    /* Pre-filled with this session's record in the FORMS base Topics table
       (schedule.json -> session_page.feedback_topics); plain form otherwise. */
    var feedback = cfg.feedback_form_url || "";
    var topicRec = (cfg.feedback_topics || {})[sess.id];
    if (feedback && topicRec) {
      feedback += (feedback.indexOf("?") > -1 ? "&" : "?") + "prefill_" +
                  encodeURIComponent(cfg.feedback_prefill_field || "Presentation") + "=" +
                  encodeURIComponent(topicRec);
    }
    var meta = '<div class="itrav-ss-meta">' +
        (cfg.questions_href
          ? "<p><strong>" + esc(cfg.questions_lead || "") + "</strong> " +
              ext(cfg.questions_href, cfg.questions_link_text || "") + "</p>"
          : "") +
        (feedback
          ? "<p><strong>" + esc(cfg.feedback_lead || "") + "</strong> " +
              ext(feedback, cfg.feedback_link_text || "") + "</p>"
          : "") +
        "</div>";
    var desc = '<div class="itrav-ss-desc">' + (sess.description_html || "") + meta + "</div>";
    var persons = leads.map(personBlock).join("");

    /* Presenter first, then the description (the template's order). */
    html += persons + desc;

    if (experts.length) {
      var intro = sched.compilation_intro || "";
      html += (intro ? '<div class="itrav-sub"><p>' + esc(intro) + "</p></div>" : "") +
              '<div class="itrav-grid">' + experts.map(expertCard).join("") + "</div>";
    }

    if ((sess.bonuses || []).length) {
      html += '<div class="itrav-ss-bonus">' + sess.bonuses.map(function (b) {
        var pic = b.image
          ? '<img class="itrav-bn-img" src="' + BASE + "images/bonuses/" + encodeURIComponent(b.image) +
              '" alt="' + esc(b.title) + '" loading="lazy" data-title="' + esc(b.title) +
              '" data-brand="' + esc(b.brand) + '">'
          : bonusTile(b.title, b.brand);
        return '<div class="itrav-ss-bonus-item"><div>' + pic + "</div><div>" +
                 "<h3>" + esc(b.title) + "</h3>" +
                 '<div class="itrav-ss-bonus-desc">' + (b.description_html || "") + "</div>" +
                 (cfg.bonus_href
                   ? '<div class="itrav-cta-wrap">' + ext(cfg.bonus_href, cfg.bonus_button || "Upgrade to get this bonus", "itrav-cta") + "</div>"
                   : "") +
                 (cfg.login_href
                   ? '<p class="itrav-ss-login">' + esc(cfg.login_lead || "") + " " +
                       ext(cfg.login_href, cfg.login_text || "Log in here") + "</p>"
                   : "") +
               "</div></div>";
      }).join("") + "</div>";
    }

    el.innerHTML = '<div class="itrav-ss">' + html + "</div>";
    el.addEventListener("click", function (ev) {
      var btn = ev.target.closest && ev.target.closest(".itrav-acc-btn");
      if (btn) btn.parentNode.classList.toggle("open");
    });
  }

  /* Page builders put an HTML element in a box the editor sizes by hand,
     which clips the block whenever bonuses are added or Read more opens.
     So the block sizes its own container, in whichever form it finds:
       - inside a frame: set the frame to the content height, and let any
         wrapper that was exactly the frame's size grow with it;
       - on the page itself: let any ancestor that is clipping it grow;
       - either way, grow any ancestor the block now runs past. ThriveCart's
         Thrivepages sections are fixed-height grids holding the element in
         an absolutely positioned box, so the section never stretches on its
         own and the next section covers the end of the block.
     It re-fits on every size change (images loading, Read more, resizing)
     and logs which case applied, for debugging in the browser console. */
  function fitHeight(el) {
    var frame = null;
    try { frame = window.frameElement; } catch (e) { frame = null; }
    var sameOriginFrame = !!frame;
    /* Frame mode is only for a frame that holds just this block (an HTML
       element rendered in its own iframe). A page builder's editor shows the
       whole page inside a preview frame; resizing that frame to the page
       height breaks scrolling in the editor (seen in Squarespace and the
       Thrivepages mobile preview), so a frame holding a full page is
       treated as a normal page. */
    if (frame) {
      var pageH = document.documentElement.scrollHeight;
      if (frame.id === "sqs-site-frame" || pageH > el.offsetHeight + 600) frame = null;
    }
    var mode = frame ? "frame" : (window.self !== window.top && !sameOriginFrame ? "foreign-frame" : "page");
    /* A cross-origin frame that holds a whole page (the Thrivepages editor
       preview, served from another domain) can't be resized from in here,
       but nothing needs it to be: the page inside it can still grow its own
       sections, the same as on the live page. */
    var inEditor = false;
    if (mode === "foreign-frame" && document.documentElement.scrollHeight > el.offsetHeight + 600) {
      mode = "page";
      inEditor = true;
    }
    if (mode === "foreign-frame") {
      console.warn("itrav-blocks: inside a frame this page cannot resize; set the box height by hand");
      return;
    }
    console.log("itrav-blocks: fitting bonus block height (" + mode + ")");

    function unclip(node) {
      node.style.setProperty("height", "auto", "important");
      node.style.setProperty("max-height", "none", "important");
      node.style.setProperty("overflow-y", "visible", "important");
    }

    /* Gives each in-flow ancestor that ends above `bottom` a min-height
       that reaches it, nearest first. An ancestor that already contains it
       is skipped, not a stopping point: in Thrivepages the HTML element's
       own wrapper grows with the block but the box and section above it are
       sized by the section's grid and don't. Once a section grows, every
       ancestor above it contains the block, so nothing higher is touched.

       Phones fire resize whenever the browser toolbar slides in or out while
       scrolling, and Thrivepages rewrites its inline min-heights each time.
       So the heights live in a stylesheet rule (!important beats an inline
       value that isn't), and a grown ancestor is re-measured in place, never
       cleared first: even a momentary collapse shortens the page and makes
       the browser jump the visitor's scroll position. */
    function growToContain(node, bottom) {
      var doc = node.ownerDocument, win = doc.defaultView;
      var sheet = node._itravSheet;
      if (!sheet) {
        sheet = node._itravSheet = doc.createElement("style");
        doc.head.appendChild(sheet);
      }
      var heights = node._itravHeights || (node._itravHeights = {});
      var p = node.parentElement;
      for (var i = 0; p && i < 12 && p.tagName !== "BODY" && p.tagName !== "HTML"; i++, p = p.parentElement) {
        var pos = win.getComputedStyle(p).position;
        if (pos === "absolute" || pos === "fixed") continue;
        var r = p.getBoundingClientRect();
        var isGrown = p.getAttribute("data-itrav-grow") === String(i) && heights[i];
        if (!isGrown && r.bottom >= bottom - 1) continue;
        /* Thrivepages shrinks the page on phones with CSS zoom, so on-screen
           sizes are smaller than the CSS pixels min-height is set in.
           Divide by the zoom (on-screen height / CSS height) or the section
           only grows about half as much as it needs to. */
        var z = p.offsetHeight ? r.height / p.offsetHeight : 1;
        if (!(z > 0) || !isFinite(z)) z = 1;
        var want = Math.ceil((bottom - r.top) / z + 40);
        if (isGrown && Math.abs(want - heights[i]) < 3) continue;
        heights[i] = want;
        p.setAttribute("data-itrav-grow", String(i));
        sheet.textContent = Object.keys(heights).map(function (k) {
          return '[data-itrav-grow="' + k + '"]{min-height:' + heights[k] + "px !important}";
        }).join("");
      }
    }

    function fitFrame() {
      if (!el.offsetHeight) return;          // not laid out yet; never collapse the frame
      var doc = document.documentElement;
      var bottom = el.getBoundingClientRect().bottom + (window.pageYOffset || doc.scrollTop || 0);
      var want = Math.ceil(bottom + 16);
      var before = frame.getBoundingClientRect().height;
      if (Math.abs(before - want) >= 2) {
        frame.style.setProperty("height", want + "px", "important");
        frame.style.setProperty("max-height", "none", "important");
        var p = frame.parentElement;
        for (var i = 0; p && i < 6 && p.tagName !== "BODY"; i++, p = p.parentElement) {
          if (p.getBoundingClientRect().height > before + 4) break;   // a real section, not the box
          unclip(p);
        }
      }
      growToContain(frame, frame.getBoundingClientRect().bottom);
      fitEditorCanvas();
    }

    /* Thrivepages editor only: the page being edited sits in a canvas whose
       height the editor sets before the bonuses load, inside a wrapper that
       clips. Once the section grows, the end of the page (checkout, order
       bump) is cut off and can't be edited. Keep the canvas at least as tall
       as the page in it. Published pages have no .page-zoom-wrapper. */
    var canvasWatched = false;
    function fitEditorCanvas() {
      var wrap = frame.closest && frame.closest(".page-zoom-wrapper");
      var page = wrap && wrap.querySelector(".page-zoom-content");
      if (!page) return;
      var want = Math.ceil(page.getBoundingClientRect().height);
      if (want > 0 && Math.abs((parseFloat(wrap.style.minHeight) || 0) - want) >= 2) {
        wrap.style.setProperty("min-height", want + "px", "important");
      }
      if (!canvasWatched && window.ResizeObserver) {
        canvasWatched = true;
        new ResizeObserver(fitEditorCanvas).observe(page);
      }
    }

    /* The Thrivepages editor sets its phone preview's height once, before the
       bonuses load. Growing the section there pushes the checkout and order
       bump past the end of the preview, where they can't be edited. So in the
       editor's phone view only, leave the section at the editor's own height
       (the bonuses overlap the next section there). Published pages are never
       inside another site's frame, so this never applies to visitors. */
    function editorPhoneView() {
      return inEditor && window.innerWidth <= 767;
    }

    function fitPage() {
      if (editorPhoneView()) {
        if (el._itravSheet) el._itravSheet.textContent = "";
        el._itravHeights = {};
        return;
      }
      var p = el.parentElement;
      for (var i = 0; p && i < 10 && p.tagName !== "BODY" && p.tagName !== "HTML"; i++, p = p.parentElement) {
        if (p.scrollHeight > p.clientHeight + 2) unclip(p);
      }
      growToContain(el, el.getBoundingClientRect().bottom);
    }

    var fit = mode === "frame" ? fitFrame : fitPage;
    var queued = false;
    el._itravFit = function () {
      if (queued) return;
      queued = true;
      (window.requestAnimationFrame || setTimeout)(function () { queued = false; fit(); });
    };
    el._itravFit();
    el.addEventListener("load", el._itravFit, true);    // each image as it arrives
    if (window.ResizeObserver) new ResizeObserver(el._itravFit).observe(el);
    window.addEventListener("resize", el._itravFit);
    setTimeout(el._itravFit, 1500);
  }

  /* Which JSON files each block needs - a page only fetches what its own
     blocks use, so a ThriveCart sales page never loads the speaker data. */
  var RENDERERS = {
    schedule: { fn: renderSchedule, files: ["speakers", "sessions", "schedule"] },
    directory: { fn: renderDirectory, files: ["speakers", "schedule", "sponsors"] },
    day: { fn: renderDay, files: ["speakers", "sessions", "schedule"] },
    bonuses: { fn: renderBonuses, files: ["bonuses", "schedule"] },
    sponsors: { fn: renderSponsors, files: ["sponsors"] },
    session: { fn: renderSession, files: ["speakers", "sessions", "schedule"] }
  };

  /* One request per file per page, however many times boot() runs. */
  var cache = {};
  function getJSON(file) {
    if (!cache[file]) {
      cache[file] = fetch(BASE + file, { cache: "no-store" }).then(function (r) {
        if (!r.ok) throw new Error(file + ": HTTP " + r.status);
        return r.json();
      });
    }
    return cache[file];
  }

  /* ThriveCart's HTML element deletes any <script> on save, so on those
     pages the loader lives in the product's Tracking code field and the
     element holds only <div id="itrav-bonuses"></div> - an id survives
     ThriveCart's save where a class or data attribute might not. */
  var ID_BLOCKS = { "itrav-bonuses": "bonuses" };

  function blockType(el) {
    return el.getAttribute("data-block") || ID_BLOCKS[el.id] || "";
  }

  function findBlocks() {
    var sel = ".itrav-block[data-block]";
    Object.keys(ID_BLOCKS).forEach(function (id) { sel += ",#" + id; });
    return [].slice.call(document.querySelectorAll(sel)).filter(function (el) {
      return RENDERERS[blockType(el)] && !el.getAttribute("data-itrav-done");
    });
  }

  /* ScreenPal videos on Thrivepages phone layouts. Thrivepages shrinks the
     whole page with CSS zoom (0.8125 on a 390px iPhone). Safari applies that
     zoom to the video's own page as well as to its box, so the player only
     fills the top-left corner of the box. Giving the iframe the opposite zoom
     cancels it inside the player while the box keeps its size. Chrome draws
     these correctly either way, so the counter-zoom is harmless there. */
  function fixZoomedEmbeds() {
    var frames = document.querySelectorAll('iframe[src*="screenpal.com"]');
    for (var i = 0; i < frames.length; i++) {
      var f = frames[i], z = 1, p = f.parentElement;
      for (; p; p = p.parentElement) {
        var v = parseFloat(window.getComputedStyle(p).zoom);
        if (v > 0 && isFinite(v)) z *= v;
      }
      if (Math.abs(z - 1) > 0.01) f.style.setProperty("zoom", String(1 / z), "important");
      else f.style.removeProperty("zoom");
    }
  }

  function boot() {
    fixZoomedEmbeds();
    /* data-itrav-done stops a block rendering twice if the loader ends up on
       a page more than once. */
    var blocks = findBlocks();
    if (!blocks.length) return;
    blocks.forEach(function (el) { el.setAttribute("data-itrav-done", "1"); });
    injectCSS();

    var need = [];
    blocks.forEach(function (el) {
      RENDERERS[blockType(el)].files.forEach(function (f) {
        if (need.indexOf(f) === -1) need.push(f);
      });
    });

    Promise.all(need.map(function (f) { return getJSON(f + ".json"); }))
      .then(function (res) {
        var data = {};
        need.forEach(function (f, i) { data[f] = res[i]; });
        blocks.forEach(function (el) {
          var r = RENDERERS[blockType(el)];
          if (el.getAttribute("data-fullbleed") !== "off") el.className += " itrav-fullbleed";
          photoFallback(el);
          try { r.fn(el, data); }
          catch (e) { console.error("itrav-blocks render failed:", e); }
        });
      })
      .catch(function (err) {
        console.warn("itrav-blocks: live data unavailable, static fallback retained.", err);
      });
  }

  /* Page builders (ThriveCart included) may draw their content after the
     page has loaded, so keep looking for new blocks for a minute. */
  function watch() {
    if (!window.MutationObserver || !document.body) return;
    var pending = false;
    var obs = new MutationObserver(function () {
      if (pending) return;
      pending = true;
      setTimeout(function () { pending = false; boot(); }, 50);
    });
    obs.observe(document.body, { childList: true, subtree: true });
    setTimeout(function () { obs.disconnect(); }, 60000);
  }

  function start() {
    boot();
    watch();
    /* Rotating the phone changes the zoom, and Safari can fire resize before
       Thrivepages has applied the new zoom, so check again once it settles. */
    function refitEmbeds() {
      fixZoomedEmbeds();
      setTimeout(fixZoomedEmbeds, 300);
      setTimeout(fixZoomedEmbeds, 1000);
    }
    window.addEventListener("resize", refitEmbeds);
    window.addEventListener("orientationchange", refitEmbeds);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
