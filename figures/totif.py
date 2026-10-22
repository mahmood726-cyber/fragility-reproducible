"""PNG -> TIFF (LZW, RGB, 300 dpi) and verification with PIL. usage: python -I figures/totif.py <png> [<png> ...]
Each TIFF is reopened and checked: format TIFF, mode RGB, compression tiff_lzw, dpi >= 300. Prints one line per file."""
import sys
from PIL import Image

ok = True
for png in sys.argv[1:]:
    tif = png[:-4] + ".tif"
    im = Image.open(png).convert("RGB")
    if im.width > 3600:  # keep within journal upload sizes; never upscale
        im = im.resize((3600, round(im.height * 3600 / im.width)), Image.LANCZOS)
    im.save(tif, format="TIFF", compression="tiff_lzw", dpi=(300, 300))
    chk = Image.open(tif)
    dpi = chk.info.get("dpi", (0, 0))
    good = chk.format == "TIFF" and chk.mode == "RGB" and chk.info.get("compression") == "tiff_lzw" and min(dpi) >= 299.5
    ok &= good
    print(f"{tif}: {chk.format} {chk.mode} {chk.size[0]}x{chk.size[1]} compression={chk.info.get('compression')} "
          f"dpi={tuple(round(d) for d in dpi)} width_at_300dpi={chk.size[0] / 300:.1f}in -> {'PASS' if good else 'FAIL'}")
sys.exit(0 if ok else 1)
