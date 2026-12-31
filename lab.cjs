const { chromium, firefox, webkit } = require("playwright");
const assert = require("node:assert/strict");
async function test(engine) {
  const { diagnose, assertFits } = await import("./probe.mjs");
  const { fixtures, fixtureHTML } = await import("./fixtures.mjs");
  const b = await engine.launch(
    engine === chromium && process.env.CHROME_CHANNEL
      ? { channel: process.env.CHROME_CHANNEL }
      : {},
  );
  try {
    const page = await b.newPage({ viewport: { width: 780, height: 570 } });
    const results = [];
    let checks = 0;
    for (const item of fixtures) {
      const label = item.key;
      const [state, kind] = {
        pseudo: ["isolated", "after"],
        both: ["isolated", "element"],
        file: [null, null],
        clip: ["fits", null],
        rtl: ["isolated", "element"],
      }[label];
      await page.setContent(fixtureHTML(item));
      const content = await page.content();
      const r = await diagnose(page);
      results.push([
        label,
        r.state,
        r.original.extra,
        r.rectHits,
        r.witness.map((x) => x.kind),
      ]);
      if (state) assert.equal(r.state, state, label + JSON.stringify(r));
      if (kind) assert.equal(r.witness[0].kind, kind);
      if (label === "file" && r.original.extra > 0) {
        assert.equal(r.rectHits, 0);
        assert.equal(r.witness[0].kind, "file-control");
      }
      if (label === "both") assert.equal(r.witness.length, 2);
      assert.ok(r.restored);
      assert.equal(await page.content(), content);
      assert.equal(
        await page.evaluate(() => document.adoptedStyleSheets.length),
        0,
      );
      if (label === "pseudo") {
        assert.equal(r.rectHits, 0);
        assert.equal(r.original.extra, 170);
        assert.equal(
          r.witness[0].path,
          "body > :nth-child(1) > :nth-child(1)::after",
        );
      }
      if (r.original.extra) {
        assert.equal(r.reduced.extra, 0);
        assert.equal(r.witness.length, r.necessaryChecks.length);
        assert.ok(r.necessaryChecks.every((x) => x.extra === r.original.extra));
        await assert.rejects(
          assertFits(page),
          (e) => e.report.state === "isolated",
        );
      }
      checks++;
      if (item.fix) {
        await page.setContent(fixtureHTML(item, true));
        assert.equal((await assertFits(page)).tests, 0);
        checks++;
      }
    }
    async function run(id, fn) {
      await fn();
      console.log("OK", id);
      checks++;
    }
    const set = (html) =>
      page.setContent(
        "<!doctype html><body style='margin:0'>" + html + "</body>",
      );
    await run("budget", async () => {
      await page.setContent(fixtureHTML(fixtures[1]));
      await assert.rejects(
        assertFits(page, { maxTests: 1 }),
        (e) =>
          e.report.state === "unresolved" &&
          e.report.limited &&
          e.report.tests === 1,
      );
      const r = await diagnose(page, { maxNodes: 1 });
      assert.equal(r.state, "unresolved");
      assert.ok(r.limited);
    });
    await run("single probe exact budget", async () => {
      await set("<div style='width:781px'>A</div>");
      const r = await diagnose(page, { maxTests: 1 });
      assert.equal(r.state, "isolated");
      assert.equal(r.limited, false);
      assert.equal((await assertFits(page, { tolerance: 1 })).state, "fits");
    });
    await run("limits", async () => {
      for (const options of [
        { tolerance: -1 },
        { maxNodes: 0 },
        { maxTests: 1001 },
        { tolerance: 1.5 },
      ])
        await assert.rejects(diagnose(page, options), /Invalid probe limit/);
    });
    await run("nested before and inherited styles", async () => {
      await set(
        "<style>b::before{content:'X';display:block;width:980px}</style><section><article><b></b></article></section>",
      );
      await page.evaluate(() => {
        const sheet = (window.initialSheet = new CSSStyleSheet());
        sheet.replaceSync("b { display: block; transition: color 1s }");
        document.adoptedStyleSheets = [sheet];
      });
      const r = await diagnose(page);
      assert.equal(r.witness[0].kind, "before");
      assert.ok(
        await page.evaluate(
          () =>
            document.adoptedStyleSheets.length === 1 &&
            document.adoptedStyleSheets[0] === window.initialSheet,
        ),
      );
      await page.evaluate(() => (document.adoptedStyleSheets = []));
    });
    await run("unstable baseline", async () => {
      await set("<div style='width:981px'>A</div>");
      await page.evaluate(() => {
        const root = document.documentElement;
        const get = Object.getOwnPropertyDescriptor(
          Element.prototype,
          "scrollWidth",
        ).get;
        let seen = false;
        Object.defineProperty(root, "scrollWidth", {
          configurable: true,
          get() {
            if (document.adoptedStyleSheets.length) seen = true;
            return get.call(this) + (seen ? 1 : 0);
          },
        });
      });
      const r = await diagnose(page);
      assert.equal(r.state, "unstable");
      assert.ok(!r.restored && !r.witness.length);
      await page.evaluate(() => delete document.documentElement.scrollWidth);
    });
    await run("cleanup after exception", async () => {
      await set("<div style='width:981px'>A</div>");
      await page.evaluate(() => {
        const root = document.documentElement;
        const get = Object.getOwnPropertyDescriptor(
          Element.prototype,
          "scrollWidth",
        ).get;
        Object.defineProperty(root, "scrollWidth", {
          configurable: true,
          get() {
            if (document.adoptedStyleSheets.length) throw Error("interrupted");
            return get.call(this);
          },
        });
      });
      await assert.rejects(diagnose(page), /interrupted/);
      assert.equal(
        await page.evaluate(() => {
          delete document.documentElement.scrollWidth;
          return document.adoptedStyleSheets.length;
        }),
        0,
      );
    });
    await run("mobile and partial scope", async () => {
      await page.setViewportSize({ width: 320, height: 550 });
      await set(
        "<script></script><div style='width:400px'>A</div><span>footer</span>",
      );
      const r = await diagnose(page, { maxNodes: 3 });
      assert.equal(r.original.extra, 80);
      assert.ok(r.limited);
      assert.equal(r.witness[0].path, "body > :nth-child(2)");
      for (const item of fixtures) {
        await page.setContent(fixtureHTML(item, true));
        await assertFits(page);
      }
    });
    await run("depth cap", async () => {
      await set(
        "<div>".repeat(99) +
          "<i style='display:block;width:400px'>A</i>" +
          "</div>".repeat(99),
      );
      const r = await diagnose(page);
      assert.ok(r.limited);
      assert.ok(r.restored);
    });
    await run("unsupported document", async () => {
      await page.setContent("<body>quirks</body>");
      await assert.rejects(diagnose(page), /doctype/);
    });
    console.log(engine.name(), b.version(), results, checks, "checks");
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
