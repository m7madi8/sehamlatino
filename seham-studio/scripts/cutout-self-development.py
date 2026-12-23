"""One-off: rembg birefnet-portrait + alpha matting for SLC portrait."""
from pathlib import Path

from PIL import Image
from rembg import new_session, remove

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "انا سهام.png"
OUT_DIR = ROOT / "seham-studio" / "img" / "content"
PREVIEW_DIR = OUT_DIR / "_preview"
PNG_OUT = OUT_DIR / "self-development-portrait-cutout.png"
WEBP_OUT = OUT_DIR / "self-development-portrait-cutout.webp"

CREAM = (251, 246, 240)
DARK = (90, 20, 40)


def main():
    if not SRC.is_file():
        raise SystemExit(f"Source not found: {SRC}")

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    PREVIEW_DIR.mkdir(parents=True, exist_ok=True)

    session = new_session("birefnet-portrait")
    input_bytes = SRC.read_bytes()
    output_bytes = remove(
        input_bytes,
        session=session,
        alpha_matting=True,
        alpha_matting_foreground_threshold=240,
        alpha_matting_background_threshold=12,
        alpha_matting_erode_size=8,
    )

    PNG_OUT.write_bytes(output_bytes)
    cutout = Image.open(PNG_OUT).convert("RGBA")

    cutout.save(WEBP_OUT, "WEBP", lossless=True, method=6)

    for name, bg in (("cream", CREAM), ("dark", DARK)):
        canvas = Image.new("RGB", cutout.size, bg)
        canvas.paste(cutout, mask=cutout.split()[3])
        canvas.save(PREVIEW_DIR / f"self-development-cutout-on-{name}.jpg", quality=92)

    # Alpha-edge QA crop: hair top-left quadrant of subject
    w, h = cutout.size
    crops = {
        "hair": (int(w * 0.32), int(h * 0.05), int(w * 0.62), int(h * 0.28)),
        "sneakers": (int(w * 0.18), int(h * 0.72), int(w * 0.55), int(h * 0.92)),
        "stool-gaps": (int(w * 0.08), int(h * 0.55), int(w * 0.42), int(h * 0.82)),
    }
    for label, box in crops.items():
        for name, bg in (("cream", CREAM), ("dark", DARK)):
            crop = cutout.crop(box)
            canvas = Image.new("RGB", (box[2] - box[0], box[3] - box[1]), bg)
            canvas.paste(crop, mask=crop.split()[3])
            canvas.save(PREVIEW_DIR / f"qa-{label}-on-{name}.jpg", quality=92)

    print(f"Wrote {PNG_OUT}")
    print(f"Wrote {WEBP_OUT}")
    print(f"Previews in {PREVIEW_DIR}")


if __name__ == "__main__":
    main()