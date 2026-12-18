/*!
 * Delivery cutoff bar: a top bar for an online shop that changes its own text as shipping
 * deadlines pass ("order by Monday 10:00 to get it before Christmas" -> "only express now"
 * -> "deadline over, we ship again on the 28th") and hides itself after the last date.
 * No dependencies, no requests, no cookies. MIT licence.
 *
 * Use: set window.CUTOFF_BAR before this script, or edit DEFAULT_CONFIG below, then add the
 * script to the page header (most shop platforms have a "header code" field for this).
 */
(function (root) {
  "use strict";

  var DEFAULT_CONFIG = {
    // Each step is shown until its "until" moment. Write times with an offset (+01:00) or Z,
    // never without: a bare time is read in the visitor's own time zone.
    steps: [
      { until: "2027-12-20T10:00:00+01:00",
        html: "Order by <strong>20&nbsp;Dec, 10:00</strong> with standard delivery and it arrives before Christmas. <b>Dates &rarr;</b>" },
      { until: "2027-12-21T10:00:00+01:00",
        html: "Still in time with <strong>express</strong>: order by 21&nbsp;Dec, 10:00. <b>Dates &rarr;</b>" },
      { until: "2027-12-28T00:00:00+01:00",
        html: "The Christmas deadline has passed. Orders placed now ship from 28&nbsp;Dec." }
    ],
    link: "/shipping/",           // whole bar is a link; "" for none
    insertAfter: "",              // CSS selector of an existing bar to sit under; "" = top of <body>
    className: "cutoff-bar",
    colors: { background: "#2b2d42", text: "#ffffff" },
    allowPreview: false           // true only while testing: ?cutoff-preview=<time> then works for everyone
  };

  var ISO = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

  // Strict ISO time with zone. Returns ms, or NaN for anything else (including 30 Feb or 24:00).
  function parseTime(value) {
    var m = ISO.exec(String(value || ""));
    if (!m) return NaN;
    var y = +m[1], mo = +m[2], d = +m[3], h = +m[4], mi = +m[5], se = +(m[6] || 0);
    var probe = new Date(Date.UTC(y, mo - 1, d));
    if (probe.getUTCMonth() !== mo - 1 || probe.getUTCDate() !== d || h > 23 || mi > 59 || se > 59) return NaN;
    return Date.parse(value);
  }

  // Pure: which step is current at time `now` (ms). Returns the step or null when all passed.
  // Steps are checked in the order given; a step whose "until" cannot be read is skipped.
  function pickStep(steps, now) {
    for (var i = 0; i < (steps || []).length; i++) {
      var s = steps[i];
      var t = s && parseTime(s.until);
      if (!isNaN(t) && now < t) return s;
    }
    return null;
  }

  // Pure: problems in a config, as human-readable strings. Empty array = fine.
  function checkConfig(cfg) {
    var out = [];
    var steps = cfg && cfg.steps;
    if (!Array.isArray(steps)) return steps ? ["steps must be a list"] : ["no steps"];
    if (!steps.length) return ["no steps"];
    var prev = -Infinity;
    for (var i = 0; i < steps.length; i++) {
      var s = steps[i] || {};
      var label = "step " + (i + 1);
      var t = parseTime(s.until);
      if (isNaN(t)) {
        out.push(label + ": 'until' must look like 2027-12-20T10:00:00+01:00 (a real date and time, with Z or +01:00)");
        continue;
      }
      if (t <= prev) out.push(label + ": 'until' is not later than the step before, it will never show");
      prev = t;
      if (!String(s.html || "").trim()) out.push(label + ": empty text");
    }
    return out;
  }

  function merge(base, over) {
    var out = {}, k;
    for (k in base) out[k] = base[k];
    for (k in (over || {})) out[k] = over[k];
    return out;
  }

  function attr(value) {
    return String(value).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function find(doc, selector) {
    try { return selector ? doc.querySelector(selector) : null; } catch (e) { return null; }  // bad selector
  }

  function mount(doc, cfg, now) {
    var existing = doc.querySelector("." + cfg.className);
    var step = pickStep(cfg.steps, now);
    if (existing && existing.getAttribute("data-until") === null) return null;  // not ours: leave it alone
    if (existing) {                                                    // already there: keep its text current
      if (!step) existing.parentNode.removeChild(existing);
      else if (existing.getAttribute("data-until") !== step.until) existing.innerHTML = inner(cfg, step);
      if (step) existing.setAttribute("data-until", step.until);
      return null;
    }
    if (!step) return null;                                            // season over: show nothing
    var css = doc.getElementById ? doc.getElementById(cfg.className + "-style") : null;
    if (css) css.parentNode.removeChild(css);
    css = doc.createElement("style");
    css.id = cfg.className + "-style";
    css.textContent =
      "." + cfg.className + "{background:" + cfg.colors.background + ";color:" + cfg.colors.text +
      ";font:500 14px/1.4 system-ui,Arial,sans-serif;text-align:center;padding:9px 14px}" +
      "." + cfg.className + " a{color:inherit;text-decoration:none}" +
      "." + cfg.className + " b{display:inline-block;background:" + cfg.colors.text + ";color:" +
      cfg.colors.background + ";border-radius:20px;padding:2px 12px;margin-left:10px}" +
      "@media (max-width:640px){." + cfg.className + "{font-size:13px;padding:8px 10px}." +
      cfg.className + " b{margin:4px 0 0}}";
    doc.head.appendChild(css);
    var bar = doc.createElement("div");
    bar.className = cfg.className;
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "Delivery dates");
    bar.setAttribute("data-until", step.until);
    bar.innerHTML = inner(cfg, step);
    var anchor = find(doc, cfg.insertAfter);
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(bar, anchor.nextSibling);
    else doc.body.insertBefore(bar, doc.body.firstChild);
    return bar;
  }

  // html comes from your own config, never from visitors.
  function inner(cfg, step) {
    return cfg.link ? '<a href="' + attr(cfg.link) + '">' + step.html + "</a>" : step.html;
  }

  function settle(cfg) {
    var colors = merge(DEFAULT_CONFIG.colors, cfg.colors);
    cfg = merge(cfg, { colors: colors });
    if (!/^[A-Za-z_][\w-]*$/.test(String(cfg.className || ""))) cfg.className = DEFAULT_CONFIG.className;
    return cfg;
  }

  var api = { pickStep: pickStep, checkConfig: checkConfig, mount: mount, settle: settle, parseTime: parseTime, DEFAULT_CONFIG: DEFAULT_CONFIG };

  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }

  try {
    var cfg = settle(merge(DEFAULT_CONFIG, root.CUTOFF_BAR));
    // With allowPreview: ?cutoff-preview=2027-12-20T11:00:00%2B01:00 shows the bar as it will be then.
    var preview = NaN;
    if (cfg.allowPreview === true) {
      var m = /[?&]cutoff-preview=([^&]+)/.exec(root.location ? root.location.search : "");
      if (m) { try { preview = parseTime(decodeURIComponent(m[1]).replace(" ", "+")); } catch (e) { /* bad % */ } }
    }
    var go = function () {
      try { mount(root.document, cfg, isNaN(preview) ? Date.now() : preview); } catch (e) { /* never break the shop */ }
    };
    if (root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", go);
    else go();
    // A tab left open past a deadline: check again every minute and when the page comes back from cache.
    if (isNaN(preview) && root.setInterval) root.setInterval(go, 60000);
    if (root.addEventListener) root.addEventListener("pageshow", go);
  } catch (e) { /* never break the shop */ }
})(typeof window !== "undefined" ? window : this);
