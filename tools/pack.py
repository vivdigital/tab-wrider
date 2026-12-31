#!/usr/bin/env python3
"""Build the Tab Wrider zip."""
import os
import zipfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT = os.path.join(ROOT, "tab-wrider.zip")
INCLUDE = [
    "manifest.json", "background.js", "shared.js",
    "newtab.html", "newtab.js", "newtab.css", "review-prompt.js", "report.js",
    "popup.html", "popup.js", "popup.css",
    "icons/icon16.png", "icons/icon32.png", "icons/icon48.png", "icons/icon128.png",
    "README.md", "LICENSE", "CHANGELOG.md",
]


def main():
    if os.path.exists(OUT):
        os.remove(OUT)
    with zipfile.ZipFile(OUT, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for rel in INCLUDE:
            path = os.path.join(ROOT, rel)
            if not os.path.isfile(path):
                raise SystemExit(f"missing {rel}")
            zf.write(path, rel)
    print("wrote", OUT)


if __name__ == "__main__":
    main()
