# 依 art/manifest.json 用 Codex CLI 生圖到 art/raw/，已存在的跳過。
# 用法：python tools/gen_images.py [平行數，預設 3]
# 任何一張連續失敗 2 次就記錄下來；若出現 401／額度用完字樣就整批停止（不改走 API）。
import json, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import threading

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "art" / "raw"
RAW.mkdir(parents=True, exist_ok=True)
items = json.loads((ROOT / "art" / "manifest.json").read_text(encoding="utf-8"))
todo = [it for it in items if not (RAW / f"{it['name']}.png").exists()]
workers = int(sys.argv[1]) if len(sys.argv) > 1 else 3
stop = threading.Event()
lock = threading.Lock()
failed = []
print(f"total {len(items)}, todo {len(todo)}, workers {workers}", flush=True)

def run(it):
    if stop.is_set():
        return
    for attempt in range(2):
        t = time.time()
        r = subprocess.run([sys.executable, str(ROOT / "tools" / "cxgen.py"), it["prompt"], "--name", it["name"],
                            "--outdir", str(RAW), "--size", it["size"]],
                           capture_output=True, text=True, encoding="utf-8", errors="replace")
        out = (r.stdout or "") + (r.stderr or "")
        if r.returncode == 0:
            with lock:
                print(f"OK  {it['name']}  {time.time()-t:.0f}s", flush=True)
            return
        low = out.lower()
        if any(k in low for k in ("401", "token_revoked", "usage limit", "rate limit", "quota", "unauthorized")):
            with lock:
                print(f"STOP {it['name']}: quota/auth problem\n{out[-800:]}", flush=True)
            stop.set()
            return
    with lock:
        failed.append(it["name"])
        print(f"FAIL {it['name']}\n{out[-600:]}", flush=True)

with ThreadPoolExecutor(workers) as ex:
    list(ex.map(run, todo))
done = sum(1 for it in items if (RAW / f"{it['name']}.png").exists())
print(f"DONE {done}/{len(items)} failed={failed} stopped={stop.is_set()}", flush=True)
