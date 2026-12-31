const { chromium, firefox, webkit } = require("playwright");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { resolve } = require("node:path");
async function test(engine) {
  const b = await engine.launch(
    engine === chromium && process.env.CHROME_CHANNEL
      ? { channel: process.env.CHROME_CHANNEL }
      : {},
  );
  try {
    const p = await b.newPage({ viewport: { width: 1280, height: 965 } });
    p.setDefaultTimeout(3000);
    const errors = [],
      requests = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("request", (r) => {
      if (/^https?:/.test(r.url())) requests.push(r.url());
    });
    const report = async () =>
      JSON.parse(await p.locator("#report").textContent());
    const fits = async () =>
      assert.equal(
        await p.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        ),
        0,
      );
    await p.goto(pathToFileURL(resolve("index.html")).href);
    if (engine === chromium && process.env.SAVE_PREVIEW)
      await p.screenshot({ path: "preview.png", fullPage: true });
    assert.deepEqual(errors, []);
    let r = await report();
    assert.equal(r.original.extra, 170);
    assert.equal(r.rectHits, 0);
    assert.equal(r.witness[0].kind, "after");
    await p.click("#apply");
    assert.equal((await report()).state, "fits");
    await p.click("#apply");
    assert.deepEqual(await report(), r);
    await p.click("#both");
    assert.equal((await report()).witness.length, 2);
    await p.click("#file");
    r = await report();
    if (r.original.extra) assert.equal(r.witness[0].kind, "file-control");
    await p.click("#apply");
    assert.equal((await report()).state, "fits");
    await p.click("#rtl");
    assert.equal((await report()).direction, "rtl");
    await p.click("#clip");
    assert.equal((await report()).tests, 0);
    await p.locator("summary").last().click();
    for (const width of [1024, 780, 390, 320]) {
      await p.setViewportSize({ width, height: 690 });
      await p.selectOption("#width", String(width));
      for (const key of ["pseudo", "both", "file", "rtl", "clip"]) {
        await p.click("#" + key);
        r = await report();
        assert.equal(r.original.viewport, width);
        assert.ok(r.restored);
        await fits();
        if (key !== "clip") {
          await p.click("#apply");
          assert.equal((await report()).state, "fits");
          await fits();
        }
      }
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(requests, []);
    console.log(
      engine.name(),
      b.version(),
      "live demo, 5 layouts, toggle, 4 resizes, no network or page errors",
    );
  } finally {
    await b.close();
  }
}
(async () => {
  for (const engine of [chromium, firefox, webkit]) await test(engine);
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
