"""
Generate a reel's music bed with ElevenLabs Music from a composition plan. COSTS CREDITS: ask first.

  python <skill>/engine/music.py <project>/reels/music/<id>.json <project>/reels/assets/music/<id>.mp3

Key: ELEVENLABS_API_KEY / XI_API_KEY env var, else ~/.elevenlabs.env. The key is never printed or stored.
"""
import os
import re
import sys
import time
import urllib.error
import urllib.request


def api_key():
    for var in ("ELEVENLABS_API_KEY", "XI_API_KEY"):
        if os.environ.get(var):
            return os.environ[var]
    path = os.path.expanduser("~/.elevenlabs.env")
    if os.path.exists(path):
        for line in open(path, encoding="utf8"):
            m = re.match(r"\s*(?:export\s+)?(ELEVENLABS_API_KEY|XI_API_KEY)\s*=\s*['\"]?([^'\"\s]+)", line)
            if m:
                return m.group(2)
    raise SystemExit("no ElevenLabs key: set ELEVENLABS_API_KEY or put it in ~/.elevenlabs.env")


def main():
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    plan, out = sys.argv[1], sys.argv[2]
    body = open(plan, "rb").read()
    for attempt in range(6):  # 429 "system_busy" = ElevenLabs overloaded: back off and retry
        req = urllib.request.Request("https://api.elevenlabs.io/v1/music?output_format=mp3_44100_192", data=body, method="POST")
        req.add_header("xi-api-key", api_key())
        req.add_header("Content-Type", "application/json")
        try:
            with urllib.request.urlopen(req, timeout=600) as res:
                data = res.read()
            break
        except urllib.error.HTTPError as e:
            msg = e.read().decode(errors="replace")[:400]
            if e.code == 429 and attempt < 5:
                wait = 15 * (attempt + 1)
                print(f"busy (429), retrying in {wait}s")
                time.sleep(wait)
                continue
            raise SystemExit(f"music request failed: {e.code} {msg}")
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    open(out, "wb").write(data)
    print("wrote", os.path.abspath(out))


if __name__ == "__main__":
    main()
