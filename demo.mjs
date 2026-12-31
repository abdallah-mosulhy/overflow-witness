import { probe } from "./probe.mjs";
import { fixtures, fixtureHTML } from "./fixtures.mjs";

const $ = (id) => document.getElementById(id);
const put = (id, value) => ($(id).textContent = value);
let current = fixtures[0],
  fixed = false;
for (const item of fixtures) {
  const button = document.createElement("button");
  button.id = item.key;
  button.textContent = item.label;
  const tag = document.createElement("span");
  tag.textContent = item.code;
  button.append(tag);
  button.onclick = () => {
    current = item;
    fixed = false;
    run();
  };
  $("cases").append(button);
}
$("apply").onclick = () => {
  fixed = !fixed;
  run();
};
$("width").onchange = run;
function run() {
  for (const item of fixtures)
    $(item.key).setAttribute("aria-pressed", String(item === current));
  const width = Number($("width").value);
  const frame = $("lab");
  frame.style.width = width + "px";
  const doc = frame.contentDocument;
  doc.open();
  doc.write(fixtureHTML(current, fixed));
  doc.close();
  put(
    "caseId",
    "0" + (1 + fixtures.indexOf(current)) + " / " + current.label.toUpperCase(),
  );
  put("intro", current.intro);
  put("why", current.why);
  put("rule", current.rule);
  put("markup", current.html);
  put("fix", current.fix || "This panel already contains its own overflow.");
  $("apply").hidden = !current.fix;
  put("apply", fixed ? "Undo fix" : "Apply fix");
  $("apply").setAttribute("aria-pressed", String(fixed));
  const r = probe({}, doc);
  const { viewport, content, extra } = r.original;
  put("state", r.state);
  $("state").classList.toggle("ok", !extra);
  put(
    "headline",
    extra ? "+" + extra + " px of overflow" : "The document fits",
  );
  put("start", "0");
  put("end", content + " px");
  $("edge").style.width = (100 * viewport) / content + "%";
  $("over").style.width = (100 * extra) / content + "%";
  $("bar").classList.toggle("reverse", r.direction === "rtl");
  put("direction", r.direction.toUpperCase());
  $("stats").replaceChildren();
  for (const [label, value] of [
    ["Viewport", viewport + " px"],
    ["Scroll width", content + " px"],
    ["Rect hits", extra ? r.rectHits : "Skipped"],
  ]) {
    const el = document.createElement("div"),
      num = document.createElement("strong");
    num.textContent = value;
    el.append(label, num);
    $("stats").append(el);
  }
  put("tests", r.tests + " CSS trials");
  put(
    "witness",
    extra
      ? r.witness.length
        ? ""
        : "No stable witness found."
      : "No suppression needed.",
  );
  for (const w of r.witness) {
    const path = document.createElement("div"),
      kind = document.createElement("strong");
    path.className = "path";
    kind.textContent = w.kind;
    path.append(kind, w.path);
    $("witness").append(path);
  }
  put(
    "outcome",
    (r.reduced ? "Suppressed → " + r.reduced.extra + " px extra\n" : "") +
      (r.restored ? "Baseline restored · " : "Baseline changed · ") +
      extra +
      " px extra",
  );
  $("outcome").style.whiteSpace = "pre-line";
  put("report", JSON.stringify(r, null, 2));
}
try {
  run();
} catch (err) {
  put("headline", "This browser cannot run the probe");
  put("intro", err.message);
}
