"use strict";
// node --test   (Node 18+, no dependencies)
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const bar = require("../cutoff-bar.js");

const steps = bar.DEFAULT_CONFIG.steps;
const at = (iso) => Date.parse(iso);

test("the default config is valid", () => {
  assert.deepStrictEqual(bar.checkConfig(bar.DEFAULT_CONFIG), []);
});

test("text switches exactly at each deadline", () => {
  assert.strictEqual(bar.pickStep(steps, at("2027-12-01T12:00:00+01:00")), steps[0]);
  assert.strictEqual(bar.pickStep(steps, at("2027-12-20T09:59:59+01:00")), steps[0]);
  assert.strictEqual(bar.pickStep(steps, at("2027-12-20T10:00:00+01:00")), steps[1]);
  assert.strictEqual(bar.pickStep(steps, at("2027-12-21T10:00:00+01:00")), steps[2]);
  assert.strictEqual(bar.pickStep(steps, at("2027-12-27T23:59:59+01:00")), steps[2]);
});

test("after the last date nothing is shown", () => {
  assert.strictEqual(bar.pickStep(steps, at("2027-12-28T00:00:00+01:00")), null);
  assert.strictEqual(bar.pickStep([], Date.now()), null);
  assert.strictEqual(bar.pickStep(undefined, Date.now()), null);
});

test("the same moment written in UTC gives the same step", () => {
  // 10:00 in UTC+1 is 09:00Z: a visitor anywhere in the world sees the switch at the same instant
  assert.strictEqual(bar.pickStep(steps, at("2027-12-20T08:59:59Z")), steps[0]);
  assert.strictEqual(bar.pickStep(steps, at("2027-12-20T09:00:00Z")), steps[1]);
});

test("a step with an unreadable date is skipped, not shown forever", () => {
  const s = [{ until: "20. 12. 2027", html: "bad" }, { until: "2027-12-21T10:00:00Z", html: "good" }];
  assert.strictEqual(bar.pickStep(s, at("2027-12-01T00:00:00Z")).html, "good");
});

test("impossible dates and times are not dates", () => {
  for (const v of ["2027-02-30T10:00:00Z", "2027-12-20T24:00:00Z", "2027-12-20T10:60:00Z", "2027-12-20", "2027-12-20T10:00:00"]) {
    assert.ok(Number.isNaN(bar.parseTime(v)), v);
  }
  assert.strictEqual(bar.parseTime("2027-12-20T10:00+01:00"), Date.parse("2027-12-20T09:00:00Z"));
  assert.strictEqual(bar.parseTime("2027-12-20T09:00:00.000Z"), Date.parse("2027-12-20T09:00:00Z"));
});

test("checkConfig names every problem", () => {
  const probs = bar.checkConfig({ steps: [
    { until: "2027-12-20T10:00:00Z", html: "fine" },
    { until: "2027-12-19T10:00:00Z", html: "earlier than the one before" },
    { until: "soon", html: "x" },
    { until: "2027-12-30T10:00:00Z", html: "" },
    { until: "2027-12-31T10:00:00", html: "no zone" },
  ] });
  assert.match(probs.join("\n"), /step 5: 'until' must look like/);
  assert.match(probs.join("\n"), /step 2: 'until' is not later/);
  assert.match(probs.join("\n"), /step 3: 'until' must look like/);
  assert.match(probs.join("\n"), /step 4: empty text/);
  assert.deepStrictEqual(bar.checkConfig({}), ["no steps"]);
  assert.deepStrictEqual(bar.checkConfig({ steps: "abc" }), ["steps must be a list"]);
  assert.match(bar.checkConfig({ steps: [{ until: "2027-12-20T10:00:00Z", html: "   " }] })[0], /empty text/);
});

// ---- a tiny fake DOM, enough for mount()
function fakeDoc(existing = []) {
  const made = [];
  const el = (tag) => {
    const e = { tag, className: "", attrs: {}, children: [], parentNode: null, innerHTML: "", textContent: "",
      setAttribute(k, v) { this.attrs[k] = v; },
      getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
      removeChild(c) { this.children.splice(this.children.indexOf(c), 1); made.splice(made.indexOf(c), 1); c.parentNode = null; },
      appendChild(c) { c.parentNode = this; this.children.push(c); },
      insertBefore(c, ref) { c.parentNode = this; const i = ref ? this.children.indexOf(ref) : -1;
        if (i < 0) this.children.push(c); else this.children.splice(i, 0, c); },
      get firstChild() { return this.children[0] || null; },
      get nextSibling() { const p = this.parentNode; if (!p) return null; return p.children[p.children.indexOf(this) + 1] || null; } };
    made.push(e); return e;
  };
  const doc = { head: el("head"), body: el("body"), createElement: el,
    getElementById(id) { return made.find((e) => e.id === id) || null; },
    querySelector(sel) { if (/[[\]]/.test(sel)) throw new SyntaxError("bad selector"); return made.find((e) => (sel.startsWith(".") ? e.className.split(" ").includes(sel.slice(1)) : false)) || null; } };
  for (const cls of existing) { const e = el("div"); e.className = cls; doc.body.appendChild(e); }
  return doc;
}

test("mount puts the bar at the top of the body with a link", () => {
  const doc = fakeDoc(["header"]);
  const b = bar.mount(doc, bar.DEFAULT_CONFIG, at("2027-12-10T00:00:00Z"));
  assert.strictEqual(doc.body.children[0], b);
  assert.match(b.innerHTML, /^<a href="\/shipping\/">Order by/);
  assert.strictEqual(doc.head.children.length, 1);
});

test("mount sits under an existing bar when asked", () => {
  const doc = fakeDoc(["promo-bar", "header"]);
  const cfg = Object.assign({}, bar.DEFAULT_CONFIG, { insertAfter: ".promo-bar", link: "" });
  const b = bar.mount(doc, cfg, at("2027-12-10T00:00:00Z"));
  assert.strictEqual(doc.body.children[1], b);
  assert.ok(!b.innerHTML.includes("<a "));
});

test("mount does nothing twice, or after the season", () => {
  const doc = fakeDoc();
  assert.ok(bar.mount(doc, bar.DEFAULT_CONFIG, at("2027-12-10T00:00:00Z")));
  assert.strictEqual(bar.mount(doc, bar.DEFAULT_CONFIG, at("2027-12-10T00:00:00Z")), null);
  const late = fakeDoc();
  assert.strictEqual(bar.mount(late, bar.DEFAULT_CONFIG, at("2028-02-01T00:00:00Z")), null);
  assert.strictEqual(late.head.children.length, 0);
});

function browser(search, config) {
  const src = fs.readFileSync(path.join(__dirname, "..", "cutoff-bar.js"), "utf8");
  const doc = fakeDoc();
  doc.readyState = "complete";
  const timers = [];
  const win = { document: doc, location: { search }, CUTOFF_BAR: config, setInterval: (f) => timers.push(f) };
  win.window = win;
  vm.runInNewContext(src, win);
  return { doc, timers };
}

test("in a browser it reads window.CUTOFF_BAR and, when allowed, the preview parameter", () => {
  const { doc, timers } = browser("?cutoff-preview=2027-12-20T11%3A00%3A00%2B01%3A00",
    { link: "/delivery/", allowPreview: true });
  assert.match(doc.body.children[0].innerHTML, /^<a href="\/delivery\/">Still in time with/);
  assert.strictEqual(timers.length, 0, "a frozen preview needs no timer");
});

test("preview is off unless allowed, and a broken preview value does not throw", () => {
  const steps = [{ until: "2999-01-01T00:00:00Z", html: "now" }];
  const off = browser("?cutoff-preview=2000-01-01T00%3A00%3A00Z", { steps });
  assert.match(off.doc.body.children[0].innerHTML, /now/);
  assert.doesNotThrow(() => browser("?cutoff-preview=%E0", { steps, allowPreview: true }));
});

test("an open tab follows the deadline: text changes, then the bar goes", () => {
  const doc = fakeDoc();
  const cfg = bar.settle(bar.DEFAULT_CONFIG);
  bar.mount(doc, cfg, at("2027-12-20T09:59:00+01:00"));
  bar.mount(doc, cfg, at("2027-12-20T10:01:00+01:00"));
  assert.strictEqual(doc.body.children.length, 1);
  assert.match(doc.body.children[0].innerHTML, /Still in time/);
  bar.mount(doc, cfg, at("2027-12-28T00:01:00+01:00"));
  assert.strictEqual(doc.body.children.length, 0);
});

test("a foreign element with the same class is left alone; one style tag only", () => {
  const doc = fakeDoc(["cutoff-bar"]);
  const cfg = bar.settle(bar.DEFAULT_CONFIG);
  assert.strictEqual(bar.mount(doc, cfg, at("2027-12-10T00:00:00Z")), null);
  assert.strictEqual(doc.body.children[0].innerHTML, "");
  const d2 = fakeDoc();
  const b = bar.mount(d2, cfg, at("2027-12-10T00:00:00Z"));
  d2.body.removeChild(b);
  bar.mount(d2, cfg, at("2027-12-10T00:01:00Z"));
  assert.strictEqual(d2.head.children.length, 1);
});

test("allowPreview must be exactly true", () => {
  const steps = [{ until: "2999-01-01T00:00:00Z", html: "now" }, { until: "3000-01-01T00:00:00Z", html: "later" }];
  const { doc } = browser("?cutoff-preview=2999-06-01T00%3A00%3A00Z", { steps, allowPreview: "false" });
  assert.match(doc.body.children[0].innerHTML, /now/);
});

test("link is escaped, a bad selector falls back to the top, odd settings are tamed", () => {
  const doc = fakeDoc(["header"]);
  const cfg = bar.settle(Object.assign({}, bar.DEFAULT_CONFIG,
    { link: '/x" onmouseover="alert(1)', insertAfter: "[[x", className: "my bar", colors: { background: "#000" } }));
  const b = bar.mount(doc, cfg, at("2027-12-10T00:00:00Z"));
  assert.strictEqual(doc.body.children[0], b);
  assert.ok(b.innerHTML.startsWith('<a href="/x&quot; onmouseover=&quot;alert(1)">'));
  assert.strictEqual(cfg.className, "cutoff-bar");
  assert.strictEqual(cfg.colors.text, "#ffffff");
  assert.strictEqual(cfg.colors.background, "#000");
});
