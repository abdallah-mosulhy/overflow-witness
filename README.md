# Overflow Witness · Playwright horizontal overflow diagnostics

**A Playwright helper and Agent Skill for horizontal scrolling bugs.** Identify pseudo-elements, file inputs and equally wide siblings that can defeat a simple bounding-box scan.

[Try the live lab](https://abdallah-mosulhy.github.io/overflow-witness/) · [Offline HTML](https://github.com/abdallah-mosulhy/overflow-witness/releases/download/v1.0.0/overflow-witness.html) · [Agent Skill ZIP](https://github.com/abdallah-mosulhy/overflow-witness/releases/download/v1.0.0/overflow-witness-skill.zip) · [العربية](README.ar.md) · [More examples](https://abdallah-mosulhy.github.io/kitfold-html/examples.html)

[![Narrow viewport → Measure scroll width → Find excess width](walkthrough.gif)](https://abdallah-mosulhy.github.io/overflow-witness/)

<details>
<summary>View the original still image</summary>

![A 780px viewport with 170 extra pixels and zero rectangle hits. Overflow Witness identifies an after pseudo-element.](preview.png)

</details>

A hidden file input added 40 pixels of scroll width in WebKit while every measured element fit the page. This tool came out of reproducing that bug. At 780px, open **File control** in the lab and compare engines. The five examples run in a local frame, work offline and never load a URL you supply.

## Try it in a test

Use a disposable Playwright page. Temporary CSS forces layout and may change page behavior. Copy [probe.mjs](probe.mjs) next to an ESM test in your Playwright project. It has no runtime dependencies.

```js
import { test, expect } from "@playwright/test";
import { diagnose, assertFits } from "./probe.mjs";

test("the divider stays inside its viewport", async ({ page }) => {
  await page.setViewportSize({ width: 780, height: 570 });
  await page.setContent(`<!doctype html>
    <style>
      body { margin: 0 }
      i::after { content: ""; position: absolute; left: 0; width: 950px; height: 1px }
    </style><i></i>`);

  const r = await diagnose(page);
  expect(r.original.extra).toBe(170);
  expect(r.rectHits).toBe(0);
  expect(r.witness[0].kind).toBe("after");

  await page.addStyleTag({ content: "i::after { max-width: 100% }" });
  await assertFits(page);
});
```

Prefer a package? Install the [release tarball](https://github.com/abdallah-mosulhy/overflow-witness/releases/download/v1.0.0/overflow-witness-1.0.0.tgz) with `npm install -D ./overflow-witness-1.0.0.tgz` and import from `"overflow-witness"`. No registry publication is required.

## Use with a coding agent

Extract the skill ZIP into your agent's skills directory. Keep the files together under `overflow-witness/`. The [skill](SKILL.md) includes instructions for reproducing the issue, inspecting the CSS and proving the fix. Try this prompt in a project with a local test fixture.

> Use overflow-witness on our disposable upload view in WebKit at 780px. Find the smallest targeted CSS change you can verify. Preserve keyboard activation and the intended horizontal carousel. Check 390px, 780px and 1024px and report the actual widths.

## How a witness works

1. Measure the root's [scrollWidth](https://developer.mozilla.org/en-US/docs/Web/API/Element/scrollWidth) and client width. If the document fits, skip the scan. Legitimate nested scroll areas are common.
2. Walk the body in document order. Collect overflowing boxes, file controls and generated content. Use structural selectors without copying text, class names, URLs or form values.
3. Temporarily suppress candidates through a constructed stylesheet. Restore ancestors first whenever the remaining set still makes the page fit. Check the original dimensions after clearing each trial.
4. Confirm that bringing back **any single member** of the final set makes overflow return with the others still hidden. See `necessaryChecks`. Remove the temporary sheet in a finally block.

This gives one locally irreducible set. Other sets may exist, and removing boxes can alter the whole layout. Check whether the viewport changed between `original` and `reduced`. Verify the actual fix independently.

## API

`await diagnose(page, options)` returns a plain object. `await assertFits(page, options)` returns the same report on success and throws an error with `error.report` on detected overflow. Unsupported documents or evaluation failures throw directly. You can also pass `probe` to [page.evaluate](https://playwright.dev/docs/evaluating).

| State | Interpretation |
| --- | --- |
| `fits` | Excess is within the tolerance. The rectangle scan did not run. |
| `isolated` | The suppression set fits and each individual restoration fails. |
| `unresolved` | The original document overflows. No set was confirmed. |
| `unstable` | Baseline dimensions drifted. Reproduce with motion and dynamic changes controlled. |

| Integer option | Default | Allowed |
| --- | ---: | ---: |
| `tolerance` in CSS pixels | 0 | 0–100 |
| `maxTests` suppression trials | 160 | 1–1000 |
| `maxNodes` body elements | 1800 | 1–10000 |

`limited` flags truncated work, including candidate paths deeper than 96 levels. `restored` only checks root dimensions. It cannot verify focus, scroll position or application state. Use modern standards-mode pages supporting constructed stylesheets. Shadow trees, nested documents, root pseudo-elements, cascade overrides, dynamic CSS and subpixel differences can prevent a diagnosis. Synchronous layout can be costly. Start with a small, stable reproduction.

## Reproduce the measurements

Using Node.js 20+ and the Playwright version in [package.json](package.json), run the following in a checkout.

```sh
npm install
npx playwright install chromium firefox webkit
npm test
```

Set `CHROME_CHANNEL=chrome` to use installed Chrome for the Chromium run. The live demo tests require no external website. Run `node build.mjs` after changing the demo or probe and `python pack_skill.py` to produce the skill archive.

Observed document excess at 780 CSS pixels in the [fixtures](fixtures.mjs), before applying the included CSS change.

| Fixture | Chrome 159 | Firefox 153 | WebKit 26.5 | After change |
| --- | ---: | ---: | ---: | ---: |
| Generated line | 170 | 170 | 170 | 0 |
| Two tied siblings | 120 | 120 | 120 | 0 |
| Native file control | 0 | 0 | 40 | 0 |
| RTL block | 270 | 270 | 270 | 0 |
| Contained inner scroll | 0 | 0 | 0 | Already fits |

Browser and platform versions can change these numbers. The [suite](lab.cjs) checks 18 cases per engine, including exceptions, unstable dimensions and preserving existing stylesheets. These results measure CSS behavior. Agent performance has not been benchmarked.

## Contributing

A useful bug report includes an anonymized minimal fixture, engine, viewport, expected width and the report. Remove private content before sharing. [MIT](LICENSE).

## Related tools

- [Sticky Sweep](https://github.com/abdallah-mosulhy/sticky-sweep) — Compare sticky headers at the same scroll positions across browsers.
- [Screenshot Lanes](https://github.com/abdallah-mosulhy/screenshot-lanes) — Find the tiny visual change hidden by a large layout shift.
