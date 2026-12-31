/**
 * Run only on an authorized disposable page. Temporary CSS can reflow the entire layout.
 * This function is deliberately self-contained for Playwright page.evaluate.
 */
export function probe(options = {}, document = globalThis.document) {
  const win = document.defaultView;
  const { CSSStyleSheet, NodeFilter, scrollX } = win;
  const getComputedStyle = win.getComputedStyle.bind(win);
  const { maxTests = 160, maxNodes = 1800, tolerance = 0 } = options;
  for (const [value, lo, hi] of [
    [maxTests, 1, 1000],
    [maxNodes, 1, 10000],
    [tolerance, 0, 100],
  ]) {
    if (!Number.isInteger(value) || value < lo || value > hi)
      throw new RangeError("Invalid probe limit");
  }
  if (document.compatMode !== "CSS1Compat" || !document.body)
    throw Error("Use a document with an HTML doctype and body.");
  if (
    typeof CSSStyleSheet === "undefined" ||
    !CSSStyleSheet.prototype.replaceSync ||
    !("adoptedStyleSheets" in document)
  )
    throw Error("Constructable stylesheets are required.");
  const html = document.documentElement;
  const measure = () => ({
    viewport: html.clientWidth,
    content: html.scrollWidth,
    extra: Math.max(0, html.scrollWidth - html.clientWidth),
  });
  const same = (a, b) => a.viewport === b.viewport && a.content === b.content;
  const original = measure();
  const base = {
    original,
    tolerance,
    tests: 0,
    scanned: 0,
    limited: false,
    rectHits: 0,
    suspects: 0,
    restored: true,
    witness: [],
    reduced: null,
    necessaryChecks: [],
    direction: getComputedStyle(html).direction,
  };
  if (original.extra <= tolerance) return { ...base, state: "fits" };
  const candidates = [];
  const walker = document.createTreeWalker(
    document.body,
    NodeFilter.SHOW_ELEMENT,
  );
  const indices = new WeakMap();
  function address(el) {
    const parts = [];
    while (el !== document.body) {
      if (parts.length === 96) return null;
      parts.push(":nth-child(" + indices.get(el) + ")");
      el = el.parentElement;
    }
    return (
      "body" +
      parts
        .reverse()
        .map((p) => " > " + p)
        .join("")
    );
  }
  for (let node = walker.currentNode; node; node = walker.nextNode()) {
    if (base.scanned === maxNodes) {
      base.limited = true;
      break;
    }
    base.scanned++;
    indices.set(node, (indices.get(node.previousElementSibling) || 0) + 1);
    if (
      ["SCRIPT", "LINK", "STYLE", "META", "TEMPLATE", "NOSCRIPT"].includes(
        node.tagName,
      )
    )
      continue;
    const computed = getComputedStyle(node);
    if (computed.display === "none") continue;
    const rect = node.getBoundingClientRect();
    const outside =
      rect.left + scrollX < -tolerance ||
      rect.right + scrollX > original.viewport + tolerance;
    const internal = node.scrollWidth > node.clientWidth + tolerance;
    if (outside) base.rectHits++;
    const file = node.tagName === "INPUT" && node.type === "file";
    const pseudo = [];
    for (const side of ["::before", "::after"]) {
      const style = getComputedStyle(node, side);
      if (
        style.display !== "none" &&
        !["none", "normal", ""].includes(style.content)
      )
        pseudo.push(side);
    }
    if (!outside && !internal && !file && !pseudo.length) continue;
    const path = address(node);
    if (path === null) {
      base.limited = true;
      continue;
    }
    const info = { path, boxBeyondEdge: outside, internalOverflow: internal };
    if (node !== document.body)
      candidates.push({ ...info, kind: file ? "file-control" : "element" });
    for (const side of pseudo)
      candidates.push({ ...info, path: path + side, kind: side.slice(2) });
  }
  base.suspects = candidates.length;
  if (!candidates.length) return { ...base, state: "unresolved" };
  if (candidates.length > maxTests) base.limited = true;
  // Expand a broad suppression set back to a small set by restoring ancestors first.
  // A later check keeps a witness only if every member still matters in that set.
  let set = candidates.slice(0, Math.min(candidates.length, maxTests));
  const sheet = new CSSStyleSheet();
  let unstable = false,
    limit = false;
  function attempt(items) {
    if (base.tests >= maxTests) {
      limit = true;
      return null;
    }
    base.tests++;
    sheet.replaceSync(
      items.map((c) => c.path + "{display:none!important}").join("\n"),
    );
    const observed = measure();
    sheet.replaceSync("");
    if (!same(original, measure())) unstable = true;
    return observed;
  }
  const passes = (result) => !!result && result.extra <= tolerance;
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  try {
    let reduced = attempt(set);
    if (passes(reduced)) {
      let changed = true;
      while (changed && !unstable && !limit) {
        changed = false;
        const checks = [];
        for (const member of [...set]) {
          const remaining = set.filter((item) => item !== member);
          const attemptResult = remaining.length
            ? attempt(remaining)
            : original;
          if (!attemptResult || unstable) break;
          if (passes(attemptResult)) {
            set = remaining;
            changed = true;
            reduced = attemptResult;
          } else
            checks.push({ restored: member.path, extra: attemptResult.extra });
        }
        if (!changed && !limit && !unstable) {
          base.necessaryChecks = checks;
          base.reduced = reduced;
          base.witness = set;
        }
      }
    }
  } finally {
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter(
      (s) => s !== sheet,
    );
    base.restored = same(original, measure());
  }
  base.limited ||= limit;
  if (!base.restored || unstable)
    return {
      ...base,
      state: "unstable",
      witness: [],
      necessaryChecks: [],
      reduced: null,
    };
  return { ...base, state: base.witness.length ? "isolated" : "unresolved" };
}

export async function diagnose(page, options = {}) {
  return page.evaluate(probe, options);
}

/** Throw on every overflow, including ambiguous and unstable ones. */
export async function assertFits(page, options = {}) {
  const report = await diagnose(page, options);
  if (report.state !== "fits") {
    const details = report.witness.map((item) => item.path).join(", ");
    const error = new Error(
      "Horizontal overflow +" +
        report.original.extra +
        "px at " +
        report.original.viewport +
        "px (" +
        report.state +
        ")" +
        (details ? " → " + details : ""),
    );
    error.report = report;
    throw error;
  }
  return report;
}
