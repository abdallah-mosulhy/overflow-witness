// Static documents shared by the interactive demo and regression suite.
export const fixtures = [
  {
    key: "pseudo",
    label: "Generated box",
    code: "::after",
    intro:
      "The decorative line extends past the page. The element that owns it still fits.",
    why: "Pseudo-elements have no DOM node of their own. A rectangle scan of the parent misses this line.",
    html: "<main><i></i></main>",
    rule: 'i::after { content: ""; position: absolute; top: 0; left: 0; width: 950px; height: 1px; }',
    fix: "i::after { max-width: 100%; }",
  },
  {
    key: "both",
    label: "Equal widths",
    code: "× 2",
    intro:
      "Two siblings extend equally far. Removing either one leaves exactly the same scroll width.",
    why: "Restore each box while the other is suppressed. Both independently bring back the overflow.",
    html: "<div></div><p></p>",
    rule: "div, p { width: 900px; height: 10px; }",
    fix: "div, p { max-width: 100%; }",
  },
  {
    key: "file",
    label: "File control",
    code: "WebKit",
    intro:
      "A file input in a right-aligned label looks one pixel wide. Its native contents can still reach past the page.",
    why: "In WebKit 26.5 this fixture added 40px at 780px. Chrome 159 and Firefox 153 fit. Your browser may differ.",
    html: '<label>Select<input type="file"></label>',
    rule: "label { float: right; margin-right: 38px; } input { position: absolute; width: 1px; height: 1px; opacity: 0; }",
    fix: "label { position: relative; } input { left: 0; top: 0; width: 100%; height: 100%; overflow: hidden; }",
  },
  {
    key: "rtl",
    label: "Right to left",
    code: "RTL",
    intro:
      "An oversized block extends past the left edge of a right-to-left document.",
    why: "A check of the right boundary alone misses the problem. The root scroll width captures both writing directions.",
    html: "<div>مرحبا</div>",
    rule: "div { width: 1050px; }",
    fix: "div { width: min(100%, 1050px); }",
  },
  {
    key: "clip",
    label: "Inner scroll",
    code: "auto",
    intro:
      "The wide table lives inside a scrollable panel. Only that panel should scroll sideways.",
    why: "The document already fits, so the probe skips all candidate scans and temporary styles.",
    html: "<section><div>Column</div></section>",
    rule: "section { overflow: auto; } div { width: 1200px; }",
    fix: "",
  },
];
export function fixtureHTML(item, fixed = false) {
  return (
    '<!doctype html><html dir="' +
    (item.key === "rtl" ? "rtl" : "ltr") +
    '"><head><meta charset="utf-8"><style>body { margin: 0; }' +
    item.rule +
    (fixed ? item.fix : "") +
    "</style></head><body>" +
    item.html +
    "</body></html>"
  );
}
