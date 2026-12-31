"""Build a portable Agent Skill with a reproducible browser regression suite."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

if __name__ == "__main__":
    Path("dist").mkdir(exist_ok=True)
    with ZipFile("dist/overflow-witness-skill.zip", "w") as archive:
        for name in ("SKILL.md", "LICENSE", "probe.mjs", "fixtures.mjs", "lab.cjs"):
            entry = ZipInfo("overflow-witness/" + name, (2026, 1, 1, 0, 0, 0))
            entry.compress_type = ZIP_DEFLATED
            archive.writestr(entry, Path(name).read_text(encoding="utf8"))
