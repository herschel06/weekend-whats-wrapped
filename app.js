/* Weekend Whats archive: plain JS, no build. Reads data/whats.json (produced by `python -m ndx.whats run`).
   Everything lives under #ww-app with ww- prefixed classes so it can be embedded in a WordPress page as-is.
   Layout: search, category filters, a By category / By date switch, then one big heading per section
   (category or year) with a numbered list, 10 lines per section until "View more". */
(function () {
  "use strict";
  var DATA_URL = (document.currentScript && document.currentScript.dataset.src) || "data/whats.json";
  var PER_SECTION = 10;
  var $ = function (id) { return document.getElementById(id); };
  var state = { q: "", cats: [], view: "category" };
  var moreOpen = false;      // whether the "More" category chips are showing
  var all = [], filtered = [], byId = {}, sections = {}, shown = {}, lastPickCat = null;

  // The sections, in page order. `from` lists the pipeline categories (from Dave's "What to X" labels) that
  // feed each one; "Film & TV" ("What to Watch") is split further by the words in Dave's note (see group()).
  // `name` is the plain word used on the filter chips and jump links; `heading` is the section title, in Dave's style.
  var GROUPS = [
    { name: "Books", heading: "What to Book", from: ["Books"] },
    { name: "Movies", heading: "What to Movie", from: ["Movies"] },
    { name: "TV Shows", heading: "What to Binge", from: ["TV & Streaming"] },
    { name: "Movies & TV", heading: "What to Watch", from: [],
      note: "Picks where Dave’s note doesn’t say whether it’s a film or a series" },
    { name: "Documentaries", heading: "What to Doc", from: ["Documentaries"] },
    // `label` (if set) is what the page shows; `name` stays the key used by the overrides file and links.
    { name: "Reading", label: "Reads", heading: "What to Read", from: ["Reading"] },
    { name: "Music & Audio", heading: "What to Hear", from: ["Audio", "Music"] },
    // `more`: the chip sits behind the "More" button (less important categories). The section still shows.
    { name: "Podcasts", heading: "What to Pod", from: ["Podcasts"], more: true },
    // Sections Dave added when hand-sorting the one-off labels; they hold only hand-sorted picks.
    { name: "Food", heading: "What to Eat", from: [], more: true },
    { name: "Clothes", heading: "What to Wear", from: [], more: true },
    { name: "Products", heading: "What to Buy", from: [], more: true },
    // Dave's call (Dec 2026): one-off labels ("What to Eggers", an NBA final…) get no chip and no section of
    // their own. They stay in the data and turn up only when a search matches them.
    { name: "Other", heading: "What Else", from: [], searchOnly: true,
      note: "Matches from Dave’s one-off labels, which only show up in search" }
  ];
  var LABEL = {};
  GROUPS.forEach(function (g) { LABEL[g.name] = g.label || g.name; });
  var SEARCH_ONLY = {};
  GROUPS.forEach(function (g) { if (g.searchOnly) SEARCH_ONLY[g.name] = true; });
  var FROM = {};
  GROUPS.forEach(function (g) { g.from.forEach(function (c) { FROM[c] = g.name; }); });
  var DOC = /\b(documentary|docuseries)\b/i;
  var TV = /\b(series|seasons?|episodes?|miniseries|sitcom|show|binge)\b/i;
  var FILM = /\b(films?|movies?|in theaters|theatres?|director|directed|biopic|rom-?com)\b/i;
  // Hand-sorted picks (data/category_overrides.json, from the sorting spreadsheets) win over everything below.
  var OVERRIDES = {};
  function group(r) {
    var o = OVERRIDES[r.id];
    if (o && GROUPS.some(function (g) { return g.name === o.section; })) return o.section;
    if (FROM[r.category]) return FROM[r.category];
    if (r.category !== "Film & TV") return "Other";
    var t = r.text || "";
    if (DOC.test(t)) return "Documentaries";
    var tv = TV.test(t), film = FILM.test(t);
    return tv && !film ? "TV Shows" : film && !tv ? "Movies" : "Movies & TV";
  }

  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function fmtDate(iso) { var p = iso.split("-"); return MONTHS[+p[1] - 1] + " " + (+p[2]) + ", " + p[0]; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function norm(s) { return (s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’‘]/g, "'"); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function slug(s) { return s.toLowerCase().replace(/[^a-z0-9]+/g, "-"); }

  // Dave's original HTML, reduced to links + emphasis by the pipeline; re-checked here before insertion.
  function safeHtml(html, deadUrls) {
    var t = document.createElement("template");
    t.innerHTML = html;
    t.content.querySelectorAll("*").forEach(function (el) {
      var tag = el.tagName.toLowerCase();
      if (["a", "em", "i", "strong", "b", "br"].indexOf(tag) < 0) { el.replaceWith.apply(el, el.childNodes); return; }
      var href = el.getAttribute("href");
      Array.from(el.attributes).forEach(function (a) { el.removeAttribute(a.name); });
      if (tag === "a" && href && /^https?:\/\//i.test(href)) {
        el.setAttribute("href", href); el.setAttribute("target", "_blank"); el.setAttribute("rel", "noopener");
        if (deadUrls[href]) { el.className = "ww-dead"; el.title = "This link no longer seems to work"; }
      }
    });
    // Dave's label ("What to Book:") is already shown on the line above.
    var first = t.content.firstChild;
    while (first && first.nodeType === 3 && !first.textContent.trim()) { first = first.nextSibling; }
    if (first && first.nodeType === 1 && /^(strong|b)$/i.test(first.tagName) && /^\s*what to/i.test(first.textContent)) {
      var nxt = first.nextSibling; first.remove();
      if (nxt && nxt.nodeType === 3) nxt.textContent = nxt.textContent.replace(/^\s*:?\s*/, "");
    }
    return t.innerHTML;
  }

  // The list line: Dave's title when there is one; else the words he linked, if they name something
  // (a capitalized word after the first that isn't just a streaming service); else his first sentence.
  var PLATFORM = /^(Netflix|Hulu|HBO|HBOGo|Max|Prime|Amazon|Apple|AppleTV|Peacock|Paramount|Disney|DisneyPlus|YouTube|Spotify|Showtime|PBS|NPR|I|I’m|I've|I’ve)$/;
  function names(t) {
    return t.split(/\s+/).slice(1).some(function (w) { w = w.replace(/^[“"‘'(]+|[”"’'),.:;!?]+$/g, ""); return /^[A-Z0-9]/.test(w) && !PLATFORM.test(w); });
  }
  function headline(r) {
    if (r.title) return r.title;
    var lt = (r.link_text || "").trim();
    if (lt.length >= 12 && names(lt)) return cap(lt);
    var t = (r.text || "").replace(/^Where to \w+:\s*/, "");
    var m = t.match(/^.*?[.!?…](?=\s|$)/), s = m ? m[0] : t;
    return s.length > 110 ? s.slice(0, 107).replace(/\s+\S*$/, "") + "…" : s;
  }

  function readHash() {
    var h = new URLSearchParams(location.hash.slice(1));
    state.q = h.get("q") || "";
    state.cats = (h.get("cat") ? h.get("cat").split("|") : []).filter(function (c) { return !SEARCH_ONLY[c]; });
    state.view = h.get("view") === "date" ? "date" : "category";
  }
  function writeHash() {
    var h = new URLSearchParams();
    if (state.q) h.set("q", state.q);
    if (state.cats.length) h.set("cat", state.cats.join("|"));
    if (state.view === "date") h.set("view", "date");
    var s = h.toString();
    history.replaceState(null, "", s ? "#" + s : location.pathname + location.search);
  }

  function matches(r, cats, terms) {
    if (!terms.length && SEARCH_ONLY[r._group]) return false;
    if (cats.length && cats.indexOf(r._group) < 0) return false;
    for (var i = 0; i < terms.length; i++) if (r._hay.indexOf(terms[i]) < 0) return false;
    return true;
  }

  function apply() {
    var terms = norm(state.q).split(/\s+/).filter(Boolean);
    filtered = all.filter(function (r) { return matches(r, state.cats, terms); });
    shown = {};
    renderChips(terms);
    renderList();
    $("ww-clear").hidden = !(state.cats.length || state.q);
    document.querySelectorAll("#ww-view [data-view]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.view === state.view));
    });
    writeHash();
  }

  // Chip counts follow the search, so you can see what each category would give.
  function renderChips(terms) {
    var counts = {};
    all.forEach(function (r) { if (matches(r, [], terms)) counts[r._group] = (counts[r._group] || 0) + 1; });
    var totals = {};  // categories with nothing in them at all (e.g. Movies & TV once hand-sorted) get no chip
    all.forEach(function (r) { totals[r._group] = (totals[r._group] || 0) + 1; });
    var shownGroups = GROUPS.filter(function (g) { return !g.searchOnly && totals[g.name]; });
    var main = shownGroups.filter(function (g) { return !g.more; }), extra = shownGroups.filter(function (g) { return g.more; });
    // Keep "More" open while one of its categories is selected, so the active filter stays visible.
    var open = moreOpen || extra.some(function (g) { return state.cats.indexOf(g.name) >= 0; });
    function chip(g) {
      var on = state.cats.indexOf(g.name) >= 0, n = counts[g.name] || 0;
      return '<button type="button" class="ww-chip" aria-pressed="' + on + '" data-v="' + esc(g.name) + '"' +
        (n === 0 && !on ? " disabled" : "") + ">" + esc(LABEL[g.name]) + ' <span class="ww-n">' + n + "</span></button>";
    }
    $("ww-cats").innerHTML = main.map(chip).join("") +
      (extra.length ? '<button type="button" class="ww-chip ww-more-chip" data-more-toggle aria-expanded="' + open + '">' +
        (open ? "Less ▴" : "More ▾") + "</button>" + (open ? extra.map(chip).join("") : "") : "");
  }

  function details(r) {
    var dead = {}; r.links.forEach(function (l) { if (l.dead) dead[l.url] = true; });
    var primaryDead = r.url && dead[r.url];
    var notes = [];
    if (r.first_date) notes.push("Dave first recommended this on " + fmtDate(r.first_date) + ".");
    if (r.again.length) notes.push("He recommended it again on " + r.again.map(fmtDate).join(", ") + ".");
    if (primaryDead) notes.push("The original link no longer seems to work.");
    return '<div class="ww-body">' + safeHtml(r.html, dead) + "</div>" +
      (notes.length ? '<p class="ww-note">' + notes.join(" ") + "</p>" : "") +
      '<p class="ww-actions">' +
      (r.url && !primaryDead ? '<a href="' + esc(r.url) + '" target="_blank" rel="noopener">Check it out ↗</a>' : "") +
      '<a href="' + esc(r.edition) + '" target="_blank" rel="noopener">Read the ' + fmtDate(r.date) + " newsletter ↗</a></p>";
  }

  // In the category view the date leads the grey line; in the date view the category does.
  function meta(r) {
    var label = r.label || "Weekend Whats";
    return state.view === "date" ? LABEL[r._group] + " · " + label + " · " + fmtDate(r.date)
                                 : fmtDate(r.date) + " · " + label;
  }
  function item(r) {
    return '<li class="ww-item" data-id="' + esc(r.id) + '">' +
      '<button type="button" class="ww-item-h" aria-expanded="false">' + esc(headline(r)) + "</button>" +
      '<span class="ww-item-meta">' + esc(meta(r)) + "</span>" +
      '<div class="ww-item-more" hidden></div></li>';
  }

  function buildSections() {
    var out = [], by = {};
    if (state.view === "date") {
      filtered.forEach(function (r) { (by[r.year] = by[r.year] || []).push(r); });
      Object.keys(by).map(Number).sort(function (a, b) { return b - a; }).forEach(function (y) {
        out.push({ key: "y" + y, title: String(y), nav: String(y), items: by[y] });
      });
    } else {
      filtered.forEach(function (r) { (by[r._group] = by[r._group] || []).push(r); });
      GROUPS.forEach(function (g) {
        var rs = by[g.name]; if (!rs) return;
        out.push({ key: "c-" + slug(g.name), title: g.heading, nav: g.name, items: rs, note: g.note,
                   span: rs[rs.length - 1].year + (rs[0].year !== rs[rs.length - 1].year ? "–" + rs[0].year : "") });
      });
    }
    return out;
  }

  function renderList() {
    var secs = buildSections();
    sections = {};
    secs.forEach(function (s) { sections[s.key] = s; });
    $("ww-list").innerHTML = secs.length ? secs.map(function (s) {
      var k = s.items.length + (s.items.length === 1 ? " recommendation" : " recommendations") + (s.span ? " · " + s.span : "");
      return '<section class="ww-sec" id="ww-' + s.key + '" data-key="' + s.key + '" data-name="' + esc(s.nav) + '"><p class="ww-kicker">' + k +
        '</p><h2 class="ww-sec-h">' + esc(s.title) + "</h2>" +
        (s.note ? '<p class="ww-sec-note">' + esc(s.note) + "</p>" : "") + sectionBody(s) + "</section>";
    }).join("") : '<p class="ww-empty">Nothing matches. Try a different word or fewer categories.</p>';
  }

  function sectionBody(s) {
    var rs = s.items, n = Math.min(shown[s.key] || PER_SECTION, rs.length), left = rs.length - n;
    return '<ol class="ww-items">' + rs.slice(0, n).map(item).join("") + "</ol>" +
      (left > 0 ? '<p class="ww-sec-more"><button type="button" class="ww-more-btn" data-more="' + s.key + '">View more</button>' +
        '<button type="button" class="ww-link" data-all="' + s.key + '">View all ' + rs.length + "</button></p>"
        : rs.length > PER_SECTION ? '<p class="ww-sec-more"><button type="button" class="ww-link" data-less="' + s.key +
          '">Show fewer</button></p>' : "");
  }
  function redraw(key, n) {
    shown[key] = n;
    var sec = $("ww-" + key), open = {};
    sec.querySelectorAll('.ww-item-h[aria-expanded="true"]').forEach(function (b) { open[b.closest(".ww-item").dataset.id] = 1; });
    sec.querySelectorAll(".ww-items, .ww-sec-more").forEach(function (el) { el.remove(); });
    sec.insertAdjacentHTML("beforeend", sectionBody(sections[key]));
    sec.querySelectorAll(".ww-item").forEach(function (li) { if (open[li.dataset.id]) toggle(li, true); });
  }

  function toggle(li, open) {
    var more = li.querySelector(".ww-item-more"), btn = li.querySelector(".ww-item-h");
    open = open == null ? more.hidden : open;
    if (open && !more.innerHTML) more.innerHTML = details(byId[li.dataset.id]);
    more.hidden = !open;
    btn.setAttribute("aria-expanded", String(open));
  }

  // Pick a category first, then a recommendation in it, so picks vary across books, shows, music and so on
  // (never the same category twice running, when there's a choice). "Other" only when nothing else is left.
  function randomPick() {
    var pool = filtered.length ? filtered : all, by = {};
    pool.forEach(function (r) { (by[r._group] = by[r._group] || []).push(r); });
    var cats = Object.keys(by), main = cats.filter(function (c) { return c !== "Other"; });
    if (main.length) cats = main;
    if (cats.length > 1) cats = cats.filter(function (c) { return c !== lastPickCat; });
    var c = cats[Math.floor(Math.random() * cats.length)], rs = by[c];
    var r = rs[Math.floor(Math.random() * rs.length)];
    lastPickCat = c;
    var box = $("ww-pick");
    box.innerHTML = '<button type="button" class="ww-x" data-act="close" aria-label="Close">×</button>' +
      '<p class="ww-kicker">A random pick' + (pool.length === all.length ? "" : " from your results") + "</p>" +
      '<h3 class="ww-pick-h">' + esc(headline(r)) + '</h3><p class="ww-item-meta">' + esc(LABEL[r._group] + " · " +
      (r.label || "Weekend Whats") + " · " + fmtDate(r.date)) + "</p>" + details(r);
    box.hidden = false;
    box.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  var timer;
  function init(data) {
    all = data.recommendations.map(function (r, i) {
      r._i = i;
      r._group = group(r);
      r._hay = norm([r.title, r.label, r.category, r._group, r.text, r.link_text, r.section].join(" "));
      byId[r.id] = r;
      return r;
    }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : a._i - b._i; });
    $("ww-span").textContent = "since " + all[all.length - 1].year;
    $("ww-foot").innerHTML = "Built from NextDraft's public archive · data updated " +
      fmtDate(data.generated_at.slice(0, 10)) + " · links checked: " + data.links_checked.toLocaleString() +
      " of " + data.links_total.toLocaleString();
    readHash();
    $("ww-q").value = state.q;
    apply();

    $("ww-q").addEventListener("input", function () {
      clearTimeout(timer);
      timer = setTimeout(function () { state.q = $("ww-q").value.trim(); apply(); }, 150);
    });
    $("ww-random").addEventListener("click", randomPick);
    $("ww-clear").addEventListener("click", function () { state.q = ""; state.cats = []; $("ww-q").value = ""; apply(); });
    $("ww-cats").addEventListener("click", function (e) {
      if (e.target.closest("[data-more-toggle]")) {
        var extraOn = GROUPS.some(function (g) { return g.more && state.cats.indexOf(g.name) >= 0; });
        moreOpen = !(moreOpen || extraOn);
        // Closing "More" also clears any of its categories that were selected.
        if (!moreOpen) state.cats = state.cats.filter(function (c) { return !GROUPS.some(function (g) { return g.more && g.name === c; }); });
        return apply();
      }
      var b = e.target.closest(".ww-chip"); if (!b) return;
      var i = state.cats.indexOf(b.dataset.v);
      if (i >= 0) state.cats.splice(i, 1); else state.cats.push(b.dataset.v);
      apply();
    });
    $("ww-view").addEventListener("click", function (e) {
      var b = e.target.closest("[data-view]"); if (!b || b.dataset.view === state.view) return;
      state.view = b.dataset.view; apply();
    });
    $("ww-list").addEventListener("click", function (e) {
      var b = e.target.closest(".ww-item-h"); if (b) return toggle(b.closest(".ww-item"));
      var m = e.target.closest("[data-more]"); if (m) return redraw(m.dataset.more, (shown[m.dataset.more] || PER_SECTION) + PER_SECTION);
      var a = e.target.closest("[data-all]"); if (a) return redraw(a.dataset.all, Infinity);
      var l = e.target.closest("[data-less]");
      if (l) { redraw(l.dataset.less, PER_SECTION); $("ww-" + l.dataset.less).scrollIntoView({ behavior: "smooth" }); }
    });
    $("ww-pick").addEventListener("click", function (e) {
      var a = e.target.closest("[data-act]"); if (!a) return;
      if (a.dataset.act === "close") { $("ww-pick").hidden = true; $("ww-pick").innerHTML = ""; }
    });
    window.addEventListener("hashchange", function () { readHash(); $("ww-q").value = state.q; apply(); });
  }

  // The overrides file is optional: if it's missing or broken, the page still works with the automatic sorting.
  var OVERRIDES_URL = DATA_URL.replace(/[^/]*$/, "category_overrides.json");
  var overrides = fetch(OVERRIDES_URL).then(function (r) { return r.ok ? r.json() : {}; })
    .then(function (j) { OVERRIDES = (j && j.overrides) || {}; }).catch(function () {});
  Promise.all([fetch(DATA_URL).then(function (r) {
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  }), overrides]).then(function (res) { init(res[0]); }).catch(function (e) {
    $("ww-list").innerHTML = '<p class="ww-empty">Couldn’t load the archive data (' + esc(e.message) + ").</p>";
  });
})();
