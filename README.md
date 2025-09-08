# TextFixer – Quick User Guide

## 1) What it does
TextFixer finds text in the page and replaces it safely—even in SPAs (Vue/React), modals, and lazy-loaded UIs. It works on:
- text nodes in common elements (`h1…h6`, `p`, `span`, `label`, `a`, etc.)
- button labels and input/button values

It’s hydration-safe and keeps reapplying changes as the DOM updates.

---

## 2) Install
Place **both** blocks anywhere in the page (ideally **before** the app JS, or at the very end of `<body>`).

```html
<!-- 1) config: turn on debug and declare your rules -->
<script>
  window.__textFixerDebug = true;   // optional: logs to console
  window.__textFixerFuzzy = true;   // optional: match curly quotes / NBSP automatically

  // rules go here
  window.__textFixerRules = [
    // examples below in section 3
  ];
</script>

<!-- 2) the TextFixer script -->
<script>
/* … paste the full TextFixer v2.3 script here … */
</script>
```

> **iframes**: the script only affects the document where it runs. If your content is inside an iframe on another origin, inject the script inside that iframe too (you can’t cross the origin boundary from the parent).

---

## 3) Rules: the 80% you’ll use

### a) Simplest replace (exact match)
```js
{ target: "Autoriser", value: "Test" }
```

### b) Partial replace (substring search)
```js
{ target: "OpportunitéS", value: "Opportunités", partial: true }
```

### c) Fuzzy matching (smart quotes/spaces)
```js
{ target: "l'entreprise", value: "l’organisation", partial: true }
```

### d) Placeholders (keep dynamic parts)
```js
{ target: "Bonjour, [who]!", value: "Salut, [who]!" }
```

### e) Limit to specific areas (selectors)
```js
{ target: "OpportunitéS", value: "Opportunités", partial: true, cssSelector: ".topmenu-navtitle" }
```

### f) Limit by URL (wildcards)
```js
{ target: "Calendriers", value: "Agendas", partial: true, url: "/v2/location/*/settings/calendars/*" }
```

---

## 4) Buttons & inputs
Handled automatically. Example:

```js
{ target: "Enregistrer", value: "Sauvegarder", partial: true, cssSelector: "button.ui-button" }
```

---

## 5) Divs aren’t changing
Use `cssSelector` or add `"div"` to `DEFAULT_SELECTORS`.

---

## 6) SPA friendliness
- Waits for DOM ready, runs one pass, then observes changes.
- Force a rerun: `window.TextFixer.process();`
- Update rules: `window.TextFixer.setRules([...])`

---

## 7) Troubleshooting
1. Enable debug logs: `window.__textFixerDebug = true`.
2. If nothing changes, try `partial: true`.
3. Add `cssSelector` for more precision.
4. If text appears later, observer will catch it or call `.process()`.
5. For iframes, inject inside the iframe document.

---

## 8) Example configs

### French UI cleanup
```js
window.__textFixerRules = [
  { target: "OpportunitéS", value: "Opportunités", partial: true },
  { target: "OpportunitéS", value: "Opportunités", partial: true, cssSelector: ".topmenu-navtitle" },
  { target: "Autoriser", value: "Test" }
];
```

### Route-specific + placeholders
```js
window.__textFixerRules = [
  { target: "Bonjour, [who]!", value: "Salut, [who]!", url: "/welcome*" },
  { target: "Créer une opportunité", value: "Nouvelle opportunité", partial: true, cssSelector: "button.ui-button" }
];
```

---

## 9) Production notes
- Keep the full “TextFixer v2.3” block intact.
- Only edit `DEFAULT_SELECTORS` if needed.

---

## 10) Copy-ready minimal bundle
```html
<script>
  window.__textFixerDebug = true;
  window.__textFixerFuzzy = true;

  window.__textFixerRules = [
    { target: "OpportunitéS", value: "Opportunités", partial: true, cssSelector: ".topmenu-navtitle" },
    { target: "OpportunitéS", value: "Opportunités", partial: true },
    { target: "Autoriser", value: "Test" }
  ];
</script>

<script>
/**
 * TextFixer v2.3 (debug + fuzzy) — safe for SPA hydration
 * (paste the full implementation you have here, unchanged)
 */
</script>
```
