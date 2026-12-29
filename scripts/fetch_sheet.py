#!/usr/bin/env python3
"""
Download the active-agents tab as CSV into agents-source.csv.

Private mode: when SHEET_FEED_URL and SHEET_FEED_TOKEN are set (GitHub Actions
secrets), fetch from the Apps Script feed in scripts/sheet_feed.gs.
Otherwise use the legacy link in LEGACY_SHEET_CSV_URL.

If private mode is on and the feed fails, this exits non-zero instead of using
the legacy link, so a broken feed is visible. The map keeps its last good data.

Logs carry row counts only, never cell contents.
"""
import csv, io, os, sys, time, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "agents-source.csv")
TIMEOUT = 50


def download(url, token=None):
    data = urllib.parse.urlencode({"token": token}).encode() if token else None
    for attempt in range(2):
        try:
            # urllib follows Apps Script's redirect to the response body.
            with urllib.request.urlopen(url, data=data, timeout=TIMEOUT) as r:
                return r.read().decode("utf-8")
        except (OSError, ValueError) as e:
            # The exception text can include the URL, so log the type only.
            print(f"Attempt {attempt + 1} failed: {type(e).__name__} {getattr(e, 'code', '')}", flush=True)
            if attempt == 0:
                time.sleep(5)
    return None


def count_agents(text):
    """Named rows below the 'Agent Name' header, or None if this isn't the roster.
    Apps Script reports errors as HTTP 200 pages, so the body must be checked."""
    rows = list(csv.reader(io.StringIO(text, newline="")))
    for i, r in enumerate(rows):
        if r and r[0].strip() == "Agent Name":
            return sum(1 for x in rows[i + 1:] if x and x[0].strip())
    return None


def main():
    feed = os.environ.get("SHEET_FEED_URL", "").strip()
    token = os.environ.get("SHEET_FEED_TOKEN", "").strip()
    legacy = os.environ.get("LEGACY_SHEET_CSV_URL", "").strip()

    if bool(feed) != bool(token):
        sys.exit("Set both SHEET_FEED_URL and SHEET_FEED_TOKEN, or neither.")
    if feed:
        print("Source: private feed")
        text = download(feed, token)
    elif legacy:
        print("Source: legacy link")
        text = download(legacy)
    else:
        sys.exit("No sheet source configured.")

    if text is None:
        sys.exit("Could not download the sheet.")
    n = count_agents(text)
    if not n:
        sys.exit("The response is not the agent roster (wrong token, wrong tab, or feed error).")

    with open(OUT, "w", newline="", encoding="utf-8") as f:
        f.write(text)
    print(f"Agent rows: {n}")


if __name__ == "__main__":
    main()
