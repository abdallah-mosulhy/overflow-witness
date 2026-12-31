import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { probe } from "./probe.mjs";
import { fixtures, fixtureHTML } from "./fixtures.mjs";
const read = (p) => readFileSync(p, "utf8").replaceAll("\r\n", "\n");
const script = [
  '"use strict";',
  probe.toString(),
  "const fixtures=" + JSON.stringify(fixtures) + ";",
  fixtureHTML.toString(),
  read("demo.mjs").replace(/^import .*$/gm, ""),
].join("\n");
const source = read("demo.html")
  .replace("/* CSS */", () => read("demo.css"))
  .replace("/* SCRIPT */", () => script);
if (process.argv.includes("--check")) {
  if (read("index.html") !== source)
    throw new Error("Rebuild with node build.mjs");
} else {
  mkdirSync("dist", { recursive: true });
  for (const file of ["index.html", "dist/overflow-witness.html"])
    writeFileSync(file, source);
}
