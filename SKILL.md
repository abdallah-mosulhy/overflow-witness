---
name: overflow-witness
description: Diagnose and regression-test unwanted horizontal document scrolling in a disposable Playwright page. Use for responsive CSS bugs, RTL layouts, hidden file inputs, pseudo-elements, tied widths or a mobile or WebKit-only overflow that a rectangle scan misses.
license: MIT
---

# Overflow Witness

Locate the adjacent `probe.mjs` using the directory of this file. Use an existing authorized Playwright test setup. If the reproduction or browser is unavailable, give the user the exact missing step and mark the result unverified.

## Capture

1. Reproduce the user's state, writing direction, viewport and engine on an isolated local page in a fresh context. Avoid live user sessions. The probe temporarily hides boxes, which can affect focus, scrolling, animations, observers and scripts.
2. Wait for the app-specific ready signal, images and `await page.evaluate(() => document.fonts.ready.then(() => true))`. Freeze moving content in the fixture. Take a baseline screenshot if appropriate. Keep private page contents out of reports.
3. Import `diagnose` and `assertFits` from the absolute path to this skill's `probe.mjs` using an ESM file URL, or use a project-local copy. Call `const r = await diagnose(page)`. Do not run the probe inside retrying assertions. Each run triggers synchronous layout.
4. Record engine and version, viewport, `r.original`, `direction`, `state`, `limited`, `restored` and `witness`. When fitting pages skip scanning, mark rectangle hits as unmeasured.

## Explain the failure

- **fits** means this document has no excess beyond the chosen tolerance. Check the failing state, browser, font and inner scroller. Do not change CSS based solely on a wide inner box.
- **unstable** means width drifted. Rebuild the fixture with deterministic content. Discard that run.
- **unresolved** means overflow exists but the trials could not isolate it. Check root sizing, shadow trees, specificity, animations and the scan budget. Reduce the fixture before increasing limits.
- **isolated** means suppressing the set fit the viewport. Inspect `reduced` and each `necessaryChecks` result. A changed viewport or hidden ancestor can reflow unrelated content. Treat each member as a hypothesis. Follow structural selectors in the same DOM. Remove any trailing pseudo-element from a selector before locating its owner. Inspect the authored rule, containing block and computed styles. Check all members, even when their widths match.
- Report `limited: true` as a partial search, even if a witness was found.

## Verify a targeted fix

Change the narrowest relevant authored rule. Preserve intentional scroll regions, hit targets, focus outlines and keyboard access. Avoid blanket root clipping or hiding the witness as a fix. Test the original failing page with the real change in a fresh context. Call `await assertFits(page)` at the failing width, a narrower width and a wider width. Verify the affected interaction and compare screenshots. Check the engine that failed first, then other available engines. Report the measurement before and after, the rule changed, checks run and remaining gaps.

## Calibrate on synthetic cases

From this directory with Playwright and its three browsers available, run `node lab.cjs`. At width 780 the generated line should add 170 pixels with zero rectangle hits. The sibling fixture should require two boxes. The inner scroller should fit. Native input behavior depends on the engine. These are tool checks. To evaluate an agent, give it fresh variants with hidden expected causes, run with and without the skill in independent contexts, and score correct rule identification, restored width, preserved interaction and absence of global clipping.
