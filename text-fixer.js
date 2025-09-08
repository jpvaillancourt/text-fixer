/**
 * TextFixer v2.3 (debug + fuzzy) — safe for SPA hydration
 * - Regex-style placeholders: [name] keep dynamic parts
 * - Fuzzy: straight vs curly apostrophes; spaces vs NBSP/narrow NBSP
 * - URL wildcards on pathname; SPA-safe; works on text nodes and input/button values
 * - Debug logging via window.__textFixerDebug = true
 */
(function () {
  const DEFAULT_SELECTORS = [
    "h1","h2","h3","h4","h5","h6",
    "p","span","small","strong","em","b","i","label","li",
    "a","button",
    'input[type="submit"]','input[type="button"]','input[type="reset"]'
  ].join(",");

  const state = { observer: null, debouncer: null };
  const textOriginals = new WeakMap();
  const valueOriginals = new WeakMap();

  const DBG = () => !!window.__textFixerDebug;
  const log  = (...a) => DBG() && console.log("[TextFixer]", ...a);
  const grp  = (t) => DBG() && console.groupCollapsed("%c[TextFixer]%c " + t, "color:#5b9cf6", "color:inherit");
  const grpEnd = () => DBG() && console.groupEnd();

  function getRules() {
    const list = Array.isArray(window.__textFixerRules) ? window.__textFixerRules : [];
    const norm = list
      .map(r => ({
        target: String(r?.target ?? ""),
        value: String(r?.value ?? ""),
        partial: Boolean(r?.partial),
        cssSelector: r?.cssSelector ? String(r.cssSelector) : null,
        url: r?.url ? String(r.url) : null
      }))
      .filter(r => r.target && r.value);

    if (DBG()) { grp("Loaded rules"); console.table(norm); grpEnd(); }
    return norm;
  }

  // --- utils
  function debounce(fn, wait){ clearTimeout(state.debouncer); state.debouncer = setTimeout(fn, wait); }
  function escapeRe(s){ return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  function pathname(){ return (location && location.pathname) || "/"; }
  function globToRegExp(glob){ return new RegExp("^" + String(glob).split("*").map(escapeRe).join(".*") + "$"); }
  function urlMatches(ruleUrl){
    if (!ruleUrl) return true;
    const p = pathname();
    return ruleUrl.split(",").map(s=>s.trim()).filter(Boolean).some(g=>globToRegExp(g).test(p));
  }

  // --- fuzzy helpers
  function fuzzifyLiteral(lit) {
    return lit
      .replace(/'/g, "['’]")                       // straight or curly apostrophe
      .replace(/\s+/g, "[ \\u00A0\\u202F]+");      // normal space, NBSP, narrow NBSP
  }
  function buildLiteralChunk(lit) {
    const fz = window.__textFixerFuzzy !== false;
    return fz ? fuzzifyLiteral(escapeRe(lit)).replace(/\\\[/g,"[").replace(/\\\]/g,"]") : escapeRe(lit);
  }

  function buildPattern(template, isGlobal) {
    const reParts = [];
    let last = 0, m;
    const ph = /\[([^\]\s]+)\]/g;
    while ((m = ph.exec(template)) !== null) {
      reParts.push(buildLiteralChunk(template.slice(last, m.index)));
      const name = m[1];
      reParts.push("(?<" + name + ">[\\s\\S]+?)"); // placeholder
      last = m.index + m[0].length;
    }
    reParts.push(buildLiteralChunk(template.slice(last)));
    const flags = isGlobal ? "g" : "";
    const re = new RegExp(reParts.join(""), flags);
    if (DBG()) log("Pattern built:", { template, source: re.source, flags: re.flags, partial: !!isGlobal });
    return re;
  }
  function buildReplacement(value){
    return value.replace(/\[([^\]\s]+)\]/g, (_,n)=>"$<"+n+">");
  }

  // --- candidate collection
  const BLOCKED_TAGS = new Set(["SCRIPT","STYLE","NOSCRIPT","IFRAME","OBJECT","CANVAS","SVG"]);
  function isValueEl(el){ return el.matches('input[type="submit"],input[type="button"],input[type="reset"],button'); }

  function* iterateTextNodes(root, selector) {
    const scopeNodes = selector ? root.querySelectorAll(selector) : root.querySelectorAll(DEFAULT_SELECTORS);
    for (const host of scopeNodes) {
      if (host.id === "app" || host.getAttribute("role") === "application") continue;
      if (BLOCKED_TAGS.has(host.tagName)) continue;

      const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          const parent = node.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;
          if (BLOCKED_TAGS.has(parent.tagName)) return NodeFilter.FILTER_REJECT;
          const text = node.nodeValue;
          if (!text || !text.trim()) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      });
      let n; while ((n = walker.nextNode())) yield n;
    }
  }

  function collectValueElements(root, selector) {
    const sel = selector ? selector : 'input[type="submit"],input[type="button"],input[type="reset"],button';
    try { return Array.from(root.querySelectorAll(sel)); } catch { return []; }
  }

  function countMatches(str, re) {
    const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : (re.flags + "g"));
    let c = 0; while (g.exec(str)) c++;
    return c;
  }

  function applyRulesToString(baseText, rules) {
    let out = baseText;
    for (const rule of rules) {
      if (!urlMatches(rule.url)) continue;

      const pattern = buildPattern(rule.target, !!rule.partial);
      const replacement = buildReplacement(rule.value);

      if (rule.partial) {
        const hits = countMatches(out, pattern);
        if (DBG() && hits) log("Partial match", { target: rule.target, hits, before: out });
        let prev;
        do { prev = out; out = out.replace(pattern, replacement); } while (out !== prev);
        if (DBG() && hits) log("After partial replace", { after: out, value: rule.value });
      } else {
        const leading = out.match(/^\s*/)?.[0] ?? "";
        const trailing = out.match(/\s*$/)?.[0] ?? "";
        const inner = out.slice(leading.length, out.length - trailing.length);

        const anchored = new RegExp("^" + pattern.source + "$");
        if (anchored.test(inner)) {
          if (DBG()) log("Exact match", { target: rule.target, before: inner, value: rule.value });
          const replaced = inner.replace(anchored, replacement);
          out = leading + replaced + trailing;
          if (DBG()) log("After exact replace", { after: out });
        } else {
          if (DBG()) log("No exact match", { target: rule.target, text: inner });
        }
      }
    }
    return out;
  }

  function processOnce() {
    const rules = getRules();
    if (!rules.length) return;

    const root = document.body || document.documentElement;

    grp("Process pass @ " + new Date().toLocaleTimeString() + " on " + pathname());

    // --- Text nodes
    const selectorsUsed = new Set(rules.map(r => r.cssSelector).filter(Boolean));
    selectorsUsed.add(null);
    let textNodeCount = 0, changedTextNodes = 0;

    for (const sel of selectorsUsed) {
      for (const textNode of iterateTextNodes(root, sel)) {
        textNodeCount++;
        const orig = textOriginals.has(textNode) ? textOriginals.get(textNode) : textNode.nodeValue;
        if (!textOriginals.has(textNode)) textOriginals.set(textNode, orig);
        const next = applyRulesToString(orig, rules);
        if (next !== textNode.nodeValue) {
          if (DBG()) log("Updating text node", { from: textNode.nodeValue, to: next, parent: textNode.parentElement?.tagName });
          textNode.nodeValue = next;
          changedTextNodes++;
        }
      }
    }

    // --- Value elements
    const valueScopeSelectors = new Set();
    for (const r of rules) if (r.cssSelector) valueScopeSelectors.add(r.cssSelector);
    valueScopeSelectors.add(null);

    function anyRuleMatches(text, rules) {
      return rules.some(r => {
        if (!urlMatches(r.url)) return false;
        const re = buildPattern(r.target, !!r.partial);
        return r.partial ? re.test(text) : new RegExp("^" + re.source + "$").test(text.trim());
      });
    }

    let valueElCount = 0, changedValues = 0;

    for (const sel of valueScopeSelectors) {
      for (const el of collectValueElements(root, sel)) {
        if (el.id === "app") continue;
        valueElCount++;

        const current = el.tagName === "INPUT"
          ? (el.value ?? "")
          : (el.textContent ?? "");

        if (!current && !anyRuleMatches("", rules)) continue;

        const next = applyRulesToString(current, rules);

        // garde-fou : ne JAMAIS écraser un texte non-vide par vide
        if (current.trim() && !next.trim()) continue;

        if (next !== current) {
          if (el.tagName === "INPUT") {
            el.value = next;
            if (el.hasAttribute("value")) el.setAttribute("value", next);
          } else {
            el.textContent = next;
          }
          changedValues++;
          if (DBG()) log("Value updated", { el: el.tagName, from: current, to: next });
        }

        valueOriginals.set(el, next);
      }
    }

    log("Pass summary:", { textNodesScanned: textNodeCount, textNodesChanged: changedTextNodes, valueElsScanned: valueElCount, valueElsChanged: changedValues });
    grpEnd();
  } // <-- fermeture processOnce

  function startObserver() {
    if (state.observer) return;
    state.observer = new MutationObserver(() => debounce(processOnce, 80));
    state.observer.observe(document.documentElement || document.body, {
      childList: true,
      subtree: true,
      characterData: true
    });
    log("Observer started");
  }

  // Public API
  window.TextFixer = {
    setRules(next) { window.__textFixerRules = Array.isArray(next) ? next : []; processOnce(); },
    process: processOnce
  };

  // Kickoff
  const kickoff = () => { log("Kickoff on", pathname()); processOnce(); startObserver(); };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => requestAnimationFrame(() => requestAnimationFrame(kickoff)));
  } else {
    requestAnimationFrame(() => requestAnimationFrame(kickoff));
  }
})();
