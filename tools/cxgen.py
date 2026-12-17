# 用 ChatGPT 訂閱的 Codex CLI 生圖（介面同 gen_image.py）：python cxgen.py "提示詞" --name 01_xxx --outdir ../images
import argparse, subprocess, sys, os, tempfile, time
from pathlib import Path
import glob as _g
import shutil as _sh
_B = os.path.join(os.environ.get("LOCALAPPDATA", ""), "OpenAI", "Codex", "bin")
_c = sorted(_g.glob(os.path.join(_B, "*", "codex.exe")), key=os.path.getmtime)  # 版本資料夾名稱會隨 Codex 更新改變，取最新的
CODEX = _c[-1] if _c else (_sh.which("codex.exe") or _sh.which("codex") or "codex")  # 優先用桌面版附的 codex.exe
ap = argparse.ArgumentParser()
ap.add_argument("prompt"); ap.add_argument("--name", required=True); ap.add_argument("--outdir", default=".")
ap.add_argument("--no-style", action="store_true"); ap.add_argument("--size", default="landscape, about 3:2 aspect ratio")
a = ap.parse_args()
out = (Path(a.outdir).resolve() / f"{a.name}.png")
work = Path(tempfile.mkdtemp(prefix="cx_"))
instr = (f"Use your image generation tool exactly once to create this image ({a.size}, no text, no letters, no watermark unless the prompt asks):\n\n{a.prompt}\n\n"
         f"Then copy the generated PNG file to this exact path: {out}\nDo not modify the image. Reply DONE when the file exists.")
t0 = time.time()
r = subprocess.run([CODEX, "exec", "--skip-git-repo-check", "--sandbox", "danger-full-access", "-C", str(work), "-"],
                   input=instr, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=600)
# 平行生圖時 Codex 有時會把「別的工作剛生好的圖」複製過來（取全域最新檔），
# 所以優先用這次 session 自己資料夾 ~/.codex/generated_images/<session id>/ 裡的圖，找不到才相信 out。
import re, shutil
m = re.search(r"session id:\s*([0-9a-f-]{20,})", (r.stderr or "") + (r.stdout or ""))
if m:
    gd = Path.home() / ".codex" / "generated_images" / m.group(1)
    pngs = sorted(gd.glob("*.png"), key=lambda p: p.stat().st_mtime) if gd.exists() else []
    if pngs:
        shutil.copy(pngs[-1], out); print(f"OK {out} (session {m.group(1)[:8]}/{pngs[-1].name})"); sys.exit(0)
if out.exists() and out.stat().st_mtime >= t0 - 1:
    print(f"OK {out} (codex copied; session dir not found)"); sys.exit(0)
print("Error: codex image not produced"); print((r.stdout or "")[-1500:]); print((r.stderr or "")[-1500:]); sys.exit(1)
