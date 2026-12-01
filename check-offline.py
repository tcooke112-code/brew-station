#!/usr/bin/env python3
"""
Checks that the service worker will actually have everything it needs.

    python3 check-offline.py

WHY THIS EXISTS

The service worker keeps a copy of every file listed in its APP_FILES. If a
file the app loads is missing from that list, the app works perfectly while
online and breaks the moment the Wi-Fi goes — which is the worst way for it
to break, because you will not notice until you are standing in the barn.

This compares the list against what the app really loads, in both
directions, and says plainly if they have drifted apart. It reads the
<link> and <script> tags in index.html, the imports in every js file, and
the data files those fetch at run time.

Run it after adding any new .js, .css, .json or image file.
"""

import json
import pathlib
import re
import sys


def listed_files():
    """The files named in the service worker's APP_FILES."""
    sw = pathlib.Path("service-worker.js").read_text()
    start = sw.index("APP_FILES = [")
    block = sw[start:sw.index("];", start)]
    return [f for f in re.findall(r"^\s*'([^']+)',", block, re.M) if f != "."]


def needed_files():
    """The files the app actually loads."""
    needed = set()

    html = pathlib.Path("index.html").read_text()
    needed.update(re.findall(r'(?:href|src)="([^"]+)"', html))

    for js in pathlib.Path("js").glob("*.js"):
        text = js.read_text()

        for imported in re.findall(r"from '\./([^']+)'", text):
            needed.add("js/" + imported)

        # Files fetched at run time rather than imported — the recipe
        # library is one. These are the easiest kind to forget, because
        # nothing fails until the Wi-Fi does: the app looks perfect, and
        # the feature that needs the file is simply missing in the barn.
        for path in re.findall(r"'(\./[^']+\.(?:json|css|png|svg|webmanifest))'", text):
            needed.add(path.removeprefix("./"))

    # The service worker is fetched by the browser directly, never cached
    # by itself, and index.html is cached under "." as well as by name.
    skip = {"service-worker.js", "index.html"}
    return {
        n for n in needed
        if not n.startswith(("http", "data:", "#")) and n not in skip
    }


def main():
    problems = []

    listed = listed_files()
    needed = needed_files()

    for f in listed:
        if not pathlib.Path(f).exists():
            problems.append(f"Listed for caching but not on disk: {f}")

    for f in sorted(needed):
        if f not in listed:
            problems.append(
                f"The app loads this but it is NOT cached, so it will be "
                f"missing offline: {f}"
            )

    # The manifest has to be valid JSON, and its icons have to exist.
    try:
        manifest = json.loads(pathlib.Path("manifest.webmanifest").read_text())
        for icon in manifest.get("icons", []):
            if not pathlib.Path(icon["src"]).exists():
                problems.append(f"Manifest names a missing icon: {icon['src']}")
    except json.JSONDecodeError as err:
        problems.append(f"manifest.webmanifest is not valid JSON: {err}")

    if problems:
        print("Problems found:\n")
        for p in problems:
            print(f"  - {p}")
        print(f"\n{len(problems)} problem(s). Fix these before testing offline.")
        return 1

    print(f"All good — {len(listed)} files cached, manifest valid.")
    print("The app has everything it needs to run with the Wi-Fi off.")
    print()
    print("Reminder: if you changed any of those files, bump CACHE_NAME in")
    print("service-worker.js, or browsers will keep serving the old copies.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
