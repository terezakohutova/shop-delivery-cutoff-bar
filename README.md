# Delivery cutoff bar

Before Christmas every online shop needs the same thing: a bar at the top that says until when an order still arrives in time. Then the standard deadline passes and the text must change to "express only", then to "too late, we ship again on the 28th", and once shipping restarts the bar must go. Someone has to remember to log in at 10:00 on the right day, four times.

This script does the switching itself. You write the steps and their deadlines once; every visitor sees the text that is right at that moment by their device's clock, an open tab updates itself within a minute of each deadline, and after the last date the bar does not appear at all.

One file, plain JavaScript, no dependencies, no requests, no cookies. Built with Claude Code for a real shop in December 2026; this is the cleaned-up, brand-free version.

## Use it

1. Copy [cutoff-bar.js](cutoff-bar.js) to your site.
2. Set your steps before it, then load it in the page header:

```html
<script>
  window.CUTOFF_BAR = {
    steps: [
      { until: "2027-12-20T10:00:00+01:00", html: "Order by <strong>20 Dec, 10:00</strong> and it arrives before Christmas." },
      { until: "2027-12-21T10:00:00+01:00", html: "Still in time with <strong>express</strong>: order by 21 Dec, 10:00." },
      { until: "2027-12-28T00:00:00+01:00", html: "The Christmas deadline has passed. Orders now ship from 28 Dec." }
    ],
    link: "/shipping/",
    insertAfter: ".promo-bar"
  };
</script>
<script src="/cutoff-bar.js"></script>
```

Each step shows until its `until` moment. Write every time in the form `2027-12-20T10:00:00+01:00` (or with `Z`): then the switch happens at the same instant for every visitor, wherever they are. A time without a zone, or a date that does not exist (30 Feb, 24:00), is not read at all and that step is skipped. End the last step when its promise stops being true (above: the day shipping restarts), not at some later date.

Options: `steps`, `link` (the whole bar links there, `""` for none), `insertAfter` (CSS selector of an existing bar to sit under; empty, invalid or not on the page = top of the page), `className` (one plain class name), `colors` (`{background, text}`), `allowPreview` (see below, default off; only `true` turns it on). If your platform limits the size of inline header code, upload the file and add only the `<script src>` line.

## Check before it goes live

- **Every stage, today:** set `allowPreview: true`, then add `?cutoff-preview=2027-12-20T11:00:00%2B01:00` to a page URL to see the bar as it will be at that moment. [demo.html](demo.html) has a link for each stage. Turn it off again before the season: while it is on, anyone can make a link that shows your shop promising an old deadline.
- **The config:** the script adds no globals to the page, so check the steps in Node:

```
node -e "const b=require('./cutoff-bar.js'); console.log(b.checkConfig({steps:[/* your steps */]}))"
```

It reports a time it cannot read (no zone, impossible date), a step that is not later than the one before (it would never show) and an empty text. In PowerShell, put the script in a file instead of `-e`; the quotes differ.

- **The texts:** the bar promises a delivery date. Use the carriers' published cutoffs, and say "order by", not "guaranteed", unless you really guarantee it.
- **Phones:** look at the narrowest screen you support. The bar wraps; make sure the button does not overflow.

## Behaviour

- Never two bars: if the script's own bar is already on the page (the header included twice), it updates that one. An element of yours that happens to use the same class is left alone, and no bar is added.
- Checks the time again every minute and when the page comes back from the browser's cache, so a tab left open does not keep an expired promise.
- Uses the visitor's device clock. A wrong clock shows the wrong step; for a promise that must be exact, render the bar on the server.
- Shows nothing after the last step.
- Any error inside the script is caught: it never breaks the shop.
- The `html` of a step is inserted as HTML. It comes from your own config; never put visitor input there. `link` is escaped.

## Tests

```
node --test
```

Covers the switch at each exact deadline, the same moment written in UTC, impossible dates, every config problem, placing the bar under another one, no duplicates, an open tab following the deadline, nothing after the season, escaping, a bad selector, and the browser path with `window.CUTOFF_BAR` and the preview switch. CI runs them on Linux and Windows with Node 18 and 22.

## License

MIT, see [LICENSE](LICENSE).

---

## Česky

Lišta „objednejte do…, ať to stihnete pod stromeček“, která se sama přepíná podle uzávěrek dopravců a po svátcích zmizí. Kroky a termíny napíšete jednou, každý návštěvník vidí text platný v tu chvíli a nikdo nemusí v 10:00 do adminu.

- Časy vždy s časovou zónou (`+01:00`), aby se lišta přepnula ve stejný okamžik pro každého.
- Náhled libovolného okamžiku: `?cutoff-preview=…` za adresou stránky, jen po zapnutí `allowPreview` (před sezónou zase vypnout).
- Otevřená karta se po uzávěrce do minuty sama přepne.
- `checkConfig` v Node najde chybějící zónu, nečitelné datum, krok, který by se nikdy neukázal, a prázdný text.
- Žádné závislosti, žádné požadavky ven, žádné cookies. Při chybě skript nic nerozbije.

Vzniklo s Claude Code pro skutečný e-shop v prosinci 2026; tohle je obecná verze bez značky.

---

<sub>Part of <a href="https://github.com/terezakohutova">Tereza Kohutová's collection</a> of tested tools for marketing work with Claude Code.</sub>
