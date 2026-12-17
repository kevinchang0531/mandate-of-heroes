# 把 art/raw/ 的 Codex 原圖轉成遊戲用的小圖：
#   portrait_<id>.png → art/portraits/<id>.jpg（512×768）
#   icons_<id>.png    → art/icons/<id>_0..3.jpg（2×2 裁切，每張 128×128）
#   keyart.png        → art/keyart.jpg（寬 1600）
# 用法：python tools/process_images.py
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
RAW, ART = ROOT / "art" / "raw", ROOT / "art"
(ART / "portraits").mkdir(exist_ok=True)
(ART / "icons").mkdir(exist_ok=True)
n = 0
for f in sorted(RAW.glob("*.png")):
    im = Image.open(f).convert("RGB")
    if f.stem.startswith("portrait_"):
        out = ImageOps.fit(im, (512, 768), Image.LANCZOS, centering=(0.5, 0.3))
        out.save(ART / "portraits" / f"{f.stem[9:]}.jpg", quality=84, optimize=True)
    elif f.stem.startswith("icons_"):
        hid = f.stem[6:]
        sq = ImageOps.fit(im, (min(im.size),) * 2, Image.LANCZOS)
        W = sq.size[0] // 2
        inset = int(W * 0.04)  # 去掉格線
        for i, (cx, cy) in enumerate([(0, 0), (1, 0), (0, 1), (1, 1)]):
            box = (cx * W + inset, cy * W + inset, (cx + 1) * W - inset, (cy + 1) * W - inset)
            sq.crop(box).resize((128, 128), Image.LANCZOS).save(ART / "icons" / f"{hid}_{i}.jpg", quality=86, optimize=True)
    elif f.stem == "keyart":
        w = 1600
        im.resize((w, round(im.size[1] * w / im.size[0])), Image.LANCZOS).save(ART / "keyart.jpg", quality=82, optimize=True)
    else:
        continue
    n += 1
print(f"processed {n} images")
