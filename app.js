/* Weekend Whats archive: plain JS, no build. Reads data/whats.json (produced by `python -m ndx.whats run`).
   Everything lives under #ww-app with ww- prefixed classes so it can be embedded in a WordPress page as-is.
   Layout: search, Dave's "What to X" labels as filters, then one big heading per year with a numbered list. */
(function () {
  "use strict";
  var DATA_URL = (document.currentScript && document.currentScript.dataset.src) || "data/whats.json";
  var MIN_LABEL = 7;          // labels Dave used fewer times than this are grouped under "Other"
  var OTHER = "Other";
  var PER_YEAR = 10;          // lines shown per year before "View more"
  var $ = function (id) { return document.getElementById(id); };
  var state = { q: "", labels: [] };
  var all = [], filtered = [], byId = {}, labelTotals = {};
  var shown = {};             // year -> lines shown; reset whenever the search or labels change

  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function fmtDate(iso) { var p = iso.split("-"); return MONTHS[+p[1] - 1] + " " + (+p[2]) + ", " + p[0]; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function norm(s) { return (s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’‘]/g, "'"); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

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
    state.labels = h.get("label") ? h.get("label").split("|") : [];
  }
  function writeHash() {
    var h = new URLSearchParams();
    if (state.q) h.set("q", state.q);
    if (state.labels.length) h.set("label", state.labels.join("|"));
    var s = h.toString();
    history.replaceState(null, "", s ? "#" + s : location.pathname + location.search);
  }

  function matches(r, labels, terms) {
    if (labels.length && labels.indexOf(r._label) < 0) return false;
    for (var i = 0; i < terms.length; i++) if (r._hay.indexOf(terms[i]) < 0) return false;
    return true;
  }

  function apply() {
    var terms = norm(state.q).split(/\s+/).filter(Boolean);
    filtered = all.filter(function (r) { return matches(r, state.labels, terms); });
    shown = {};
    renderLabels(terms);
    renderList();
    var n = state.labels.length + (state.q ? 1 : 0);
    $("ww-clear").hidden = !n;
    writeHash();
  }

  // Chip counts follow the search, so you can see what each label would give.
  function renderLabels(terms) {
    var counts = {};
    all.forEach(function (r) { if (matches(r, [], terms)) counts[r._label] = (counts[r._label] || 0) + 1; });
    var names = Object.keys(labelTotals).sort(function (a, b) {
      if (a === OTHER || b === OTHER) return a === OTHER ? 1 : -1;
      return labelTotals[b] - labelTotals[a];
    });
    $("ww-labels").innerHTML = names.map(function (l) {
      var on = state.labels.indexOf(l) >= 0, n = counts[l] || 0;
      return '<button type="button" class="ww-chip" aria-pressed="' + on + '" data-v="' + esc(l) + '"' +
        (n === 0 && !on ? " disabled" : "") + ">" + esc(l) + ' <span class="ww-n">' + n + "</span></button>";
    }).join("");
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

  function item(r) {
    return '<li class="ww-item" data-id="' + esc(r.id) + '">' +
      '<button type="button" class="ww-item-h" aria-expanded="false">' + esc(headline(r)) + "</button>" +
      '<span class="ww-item-meta">' + esc(r.label || "Weekend Whats") + " · " + fmtDate(r.date) + "</span>" +
      '<div class="ww-item-more" hidden></div></li>';
  }

  function renderList() {
    var n = filtered.length;
    $("ww-count").textContent = n === all.length ? n.toLocaleString() + " recommendations"
      : n.toLocaleString() + " of " + all.length.toLocaleString() + " recommendations";
    var years = {};
    filtered.forEach(function (r) { (years[r.year] = years[r.year] || []).push(r); });
    var ys = Object.keys(years).map(Number).sort(function (a, b) { return b - a; });
    $("ww-years").innerHTML = ys.map(function (y) { return '<a href="#" data-year="' + y + '">' + y + "</a>"; }).join("");
    $("ww-list").innerHTML = ys.length ? ys.map(function (y) {
      var rs = years[y];
      return '<section class="ww-year" id="ww-y' + y + '" data-year="' + y + '"><p class="ww-kicker">' + rs.length +
        (rs.length === 1 ? " recommendation" : " recommendations") + '</p><h2 class="ww-year-h">' + y + "</h2>" +
        yearBody(y, rs) + "</section>";
    }).join("") : '<p class="ww-empty">Nothing matches. Try a different word or fewer labels.</p>';
    yearsCache = years;
  }

  var yearsCache = {};
  function yearBody(y, rs) {
    var n = Math.min(shown[y] || PER_YEAR, rs.length), left = rs.length - n;
    return '<ol class="ww-items">' + rs.slice(0, n).map(item).join("") + "</ol>" +
      (left > 0 ? '<p class="ww-year-more"><button type="button" class="ww-more-btn" data-more="' + y + '">View more</button>' +
        '<button type="button" class="ww-link" data-all="' + y + '">View all ' + rs.length + "</button></p>"
        : rs.length > PER_YEAR ? '<p class="ww-year-more"><button type="button" class="ww-link" data-less="' + y +
          '">Show fewer</button></p>' : "");
  }
  function redrawYear(y, n) {
    shown[y] = n;
    var sec = $("ww-y" + y), open = {};
    sec.querySelectorAll('.ww-item-h[aria-expanded="true"]').forEach(function (b) { open[b.closest(".ww-item").dataset.id] = 1; });
    sec.querySelectorAll(".ww-items, .ww-year-more").forEach(function (el) { el.remove(); });
    sec.insertAdjacentHTML("beforeend", yearBody(y, yearsCache[y]));
    sec.querySelectorAll(".ww-item").forEach(function (li) { if (open[li.dataset.id]) toggle(li, true); });
  }

  function toggle(li, open) {
    var more = li.querySelector(".ww-item-more"), btn = li.querySelector(".ww-item-h");
    open = open == null ? more.hidden : open;
    if (open && !more.innerHTML) more.innerHTML = details(byId[li.dataset.id]);
    more.hidden = !open;
    btn.setAttribute("aria-expanded", String(open));
  }

  function randomPick() {
    var pool = filtered.length ? filtered : all;
    var r = pool[Math.floor(Math.random() * pool.length)];
    var box = $("ww-pick");
    box.innerHTML = '<button type="button" class="ww-x" data-act="close" aria-label="Close">×</button>' +
      '<p class="ww-kicker">A random pick' + (pool.length === all.length ? "" : " from your results") +
      ' · <button type="button" class="ww-link" data-act="again">Another one</button></p>' +
      '<h3 class="ww-pick-h">' + esc(headline(r)) + '</h3><p class="ww-item-meta">' + esc(r.label || "Weekend Whats") +
      " · " + fmtDate(r.date) + "</p>" + details(r);
    box.hidden = false;
    box.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  var timer;
  function init(data) {
    var raw = {};
    data.recommendations.forEach(function (r) { var l = r.label || OTHER; raw[l] = (raw[l] || 0) + 1; });
    all = data.recommendations.map(function (r, i) {
      r._i = i;
      r._label = r.label && raw[r.label] >= MIN_LABEL ? r.label : OTHER;
      r._hay = norm([r.title, r.label, r.category, r.text, r.link_text, r.section].join(" "));
      labelTotals[r._label] = (labelTotals[r._label] || 0) + 1;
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
    $("ww-clear").addEventListener("click", function () { state.q = ""; state.labels = []; $("ww-q").value = ""; apply(); });
    $("ww-labels").addEventListener("click", function (e) {
      var b = e.target.closest(".ww-chip"); if (!b) return;
      var i = state.labels.indexOf(b.dataset.v);
      if (i >= 0) state.labels.splice(i, 1); else state.labels.push(b.dataset.v);
      apply();
    });
    $("ww-years").addEventListener("click", function (e) {
      var a = e.target.closest("[data-year]"); if (!a) return;
      e.preventDefault();
      $("ww-y" + a.dataset.year).scrollIntoView({ behavior: "smooth" });
    });
    $("ww-list").addEventListener("click", function (e) {
      var b = e.target.closest(".ww-item-h"); if (b) return toggle(b.closest(".ww-item"));
      var m = e.target.closest("[data-more]"); if (m) return redrawYear(m.dataset.more, (shown[m.dataset.more] || PER_YEAR) + PER_YEAR);
      var a = e.target.closest("[data-all]"); if (a) return redrawYear(a.dataset.all, Infinity);
      var l = e.target.closest("[data-less]");
      if (l) { redrawYear(l.dataset.less, PER_YEAR); $("ww-y" + l.dataset.less).scrollIntoView({ behavior: "smooth" }); }
    });
    $("ww-pick").addEventListener("click", function (e) {
      var a = e.target.closest("[data-act]"); if (!a) return;
      if (a.dataset.act === "again") randomPick(); else { $("ww-pick").hidden = true; $("ww-pick").innerHTML = ""; }
    });
    window.addEventListener("hashchange", function () { readHash(); $("ww-q").value = state.q; apply(); });
  }

  fetch(DATA_URL).then(function (r) {
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  }).then(init).catch(function (e) {
    $("ww-list").innerHTML = '<p class="ww-empty">Couldn’t load the archive data (' + esc(e.message) + ").</p>";
  });
})();
