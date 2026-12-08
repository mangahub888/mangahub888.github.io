"""
Shared SmartStitch utility ported from MangaToolPlus_TEST (app/services/image_service.py).
Provides pixel-comparison safe-cut detection so vertical webtoon strips are never sliced
through speech bubbles or sharp text strokes.
"""

from __future__ import annotations

from pathlib import Path
import numpy as np
from PIL import Image

SMARTSTITCH_SENSITIVITY_DEFAULT = 90
SMARTSTITCH_IGNORABLE_BORDER_PX = 5
SMARTSTITCH_SCAN_STEP_DEFAULT = 5
BUBBLE_CUT_MARGIN = 15

_KOHARU_SESS = None
_KOHARU_FAILED = False
_KOHARU_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
_KOHARU_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)


DEFAULT_KOHARU_GDRIVE_ID = "1XEQgvhqvJm4wDY1xhDN4lV7Rm60jo2en"


def _download_koharu_model(dest_path: Path) -> bool:
    """Auto-download koharu-768px/model.onnx when missing using env URL or Google Drive ID."""
    import os
    import urllib.request

    gdrive_id = os.environ.get("KOHARU_GDRIVE_ID", DEFAULT_KOHARU_GDRIVE_ID).strip()
    model_url = os.environ.get("KOHARU_MODEL_URL", "").strip()
    if not gdrive_id and not model_url:
        return False

    dest_path.parent.mkdir(parents=True, exist_ok=True)
    try:
        if gdrive_id:
            print(f"   📥 Downloading koharu-768px/model.onnx from Google Drive ({gdrive_id})...")
            try:
                import gdown
                gdown.download(id=gdrive_id, output=str(dest_path), quiet=False)
            except ImportError:
                url = f"https://drive.google.com/uc?export=download&id={gdrive_id}"
                urllib.request.urlretrieve(url, str(dest_path))
        elif model_url:
            print(f"   📥 Downloading koharu-768px/model.onnx from URL...")
            urllib.request.urlretrieve(model_url, str(dest_path))
        return dest_path.exists() and dest_path.stat().st_size > 10_000_000
    except Exception as e:
        print(f"   ⚠️ Auto-download koharu-768px failed: {e}")
        return False


def _get_koharu_session():
    global _KOHARU_SESS, _KOHARU_FAILED
    if _KOHARU_SESS is not None:
        return _KOHARU_SESS
    if _KOHARU_FAILED:
        return None
    repo_model = Path(__file__).resolve().parent.parent / "models" / "koharu-768px" / "model.onnx"
    candidates = [
        Path("models/koharu-768px/model.onnx"),
        repo_model,
    ]
    model_path = next((p for p in candidates if p.exists() and p.stat().st_size > 10_000_000), None)
    if model_path is None:
        if _download_koharu_model(repo_model):
            model_path = repo_model
        else:
            _KOHARU_FAILED = True
            return None
    try:
        import onnxruntime as ort
        so = ort.SessionOptions()
        so.enable_cpu_mem_arena = False
        so.enable_mem_pattern = False
        avail = ort.get_available_providers()
        providers = ["CUDAExecutionProvider", "CPUExecutionProvider"] if "CUDAExecutionProvider" in avail else ["CPUExecutionProvider"]
        _KOHARU_SESS = ort.InferenceSession(str(model_path), sess_options=so, providers=providers)
        print(f"   ✓ SmartStitch AI detector ready ({model_path.parent.name}, providers={_KOHARU_SESS.get_providers()})")
    except Exception as e:
        _KOHARU_FAILED = True
        print(f"   ⚠️ SmartStitch AI detector unavailable, using pixel-scan only: {e}")
        return None
    return _KOHARU_SESS


def detect_bubble_boxes_around_cuts(
    stitched_img: Image.Image,
    split_height: int,
    band_half_height: int = 1800,
    score_thresh: float = 0.30,
) -> list[dict]:
    """Scan +-band_half_height bands around candidate cut lines with koharu-768px ONNX."""
    sess = _get_koharu_session()
    if sess is None:
        return []
    w, h = stitched_img.size
    if h <= split_height:
        return []

    # Build merged Y bands around candidate cut lines k * split_height
    bands = []
    cut = int(split_height)
    while cut < h:
        y0 = max(0, cut - band_half_height)
        y1 = min(h, cut + band_half_height)
        if bands and y0 <= bands[-1][1]:
            bands[-1] = (bands[-1][0], max(bands[-1][1], y1))
        else:
            bands.append((y0, y1))
        cut += int(split_height)

    inp_name = sess.get_inputs()[0].name
    step, win = 950, 1152
    boxes = []

    for b0, b1 in bands:
        band_h = b1 - b0
        y_starts = list(range(b0, max(b0 + 1, b1 - win + 1), step))
        if not y_starts or y_starts[-1] + win < b1:
            y_starts.append(max(b0, b1 - win))
        for y0 in y_starts:
            y1 = min(b1, y0 + win)
            sl = stitched_img.crop((0, y0, w, y1)).convert("RGB")
            sw, sh = sl.size
            if sw < 16 or sh < 16:
                continue
            arr = np.asarray(sl.resize((768, 768), Image.Resampling.BILINEAR), dtype=np.float32) / 255.0
            inp = ((arr - _KOHARU_MEAN) / _KOHARU_STD).transpose(2, 0, 1)[None]
            dets, logits = sess.run(None, {inp_name: inp})
            probs = 1.0 / (1.0 + np.exp(-logits[0]))
            keep = (probs.max(axis=-1) > score_thresh) & (probs.argmax(axis=-1) == 0)
            for cx, cy, bw, bh in dets[0][keep]:
                x1_b = max(0, int((cx - bw / 2.0) * sw))
                y1_b = max(0, int((cy - bh / 2.0) * sh)) + y0
                x2_b = min(sw, int((cx + bw / 2.0) * sw))
                y2_b = min(h, int((cy + bh / 2.0) * sh) + y0)
                if (x2_b - x1_b) >= 8 and (y2_b - y1_b) >= 8:
                    boxes.append({"box": [x1_b, y1_b, x2_b - x1_b, y2_b - y1_b]})

    return boxes


def compute_smartstitch_row_diff(
    region_gray: np.ndarray,
    ignorable_pixels: int = SMARTSTITCH_IGNORABLE_BORDER_PX,
) -> np.ndarray:
    """Compute SmartStitch neighbouring-pixel max absolute difference per row."""
    if region_gray.ndim != 2 or region_gray.shape[0] == 0:
        return np.zeros((0,), dtype=np.int16)
    w = region_gray.shape[1]
    ig = max(0, int(ignorable_pixels))
    if w > ig * 2 + 2:
        inner = region_gray[:, ig : w - ig].astype(np.int16)
    else:
        inner = region_gray.astype(np.int16)
    if inner.shape[1] < 2:
        return np.zeros((region_gray.shape[0],), dtype=np.int16)
    return np.max(np.abs(np.diff(inner, axis=1)), axis=1)


def find_smartstitch_slice_locations(
    gray_array: np.ndarray,
    split_height: int,
    bubble_boxes=None,
    sensitivity: int = SMARTSTITCH_SENSITIVITY_DEFAULT,
    ignorable_pixels: int = SMARTSTITCH_IGNORABLE_BORDER_PX,
    scan_step: int = SMARTSTITCH_SCAN_STEP_DEFAULT,
    bubble_margin: int = BUBBLE_CUT_MARGIN,
) -> list[int]:
    """Bubble-aware port of SmartStitch's PixelComparisonDetector.run."""
    last_row = int(gray_array.shape[0])
    split_height = max(100, int(split_height))
    if last_row <= split_height:
        return [0, last_row]

    threshold = int(255 * (1 - (max(1, min(100, int(sensitivity))) / 100.0)))
    step = max(1, int(scan_step))

    forbidden_zones = []
    for bubble in bubble_boxes or []:
        box = bubble.get("box", []) if isinstance(bubble, dict) else []
        if len(box) >= 4:
            _, by, _, bh = box[:4]
            z0 = max(0, int(by) - bubble_margin)
            z1 = min(last_row, int(by + bh) + bubble_margin)
            forbidden_zones.append((z0, z1))

    if forbidden_zones:
        forbidden_zones.sort(key=lambda z: z[0])
        merged = [forbidden_zones[0]]
        for z in forbidden_zones[1:]:
            if z[0] <= merged[-1][1]:
                merged[-1] = (merged[-1][0], max(merged[-1][1], z[1]))
            else:
                merged.append(z)
        forbidden_zones = merged

    def _in_forbidden(r: int) -> bool:
        for z0, z1 in forbidden_zones:
            if z0 <= r <= z1:
                return True
        return False

    row_diffs = compute_smartstitch_row_diff(gray_array, ignorable_pixels=ignorable_pixels)

    slice_locations = [0]
    row = int(split_height)
    move_up = True
    max_y_limit = int(last_row)

    while row < last_row:
        can_slice = (int(row_diffs[row]) <= threshold) and (not _in_forbidden(row))
        if can_slice:
            slice_locations.append(row)
            row += split_height
            move_up = True
            continue

        if row - slice_locations[-1] <= int(0.4 * split_height):
            row = slice_locations[-1] + split_height
            move_up = False

        if not move_up and row - slice_locations[-1] >= int(1.6 * split_height):
            win_start = max(slice_locations[-1] + int(0.5 * split_height), 1)
            win_end = min(last_row - 1, slice_locations[-1] + int(1.5 * split_height))
            best_r = min(last_row - 1, slice_locations[-1] + split_height)
            best_val = float("inf")
            for cand in range(win_start, win_end + 1):
                if not _in_forbidden(cand) and float(row_diffs[cand]) < best_val:
                    best_val = float(row_diffs[cand])
                    best_r = cand
            slice_locations.append(best_r)
            row = best_r + split_height
            move_up = True
            continue

        if move_up:
            row -= step
        else:
            row += step

    if slice_locations[-1] != max_y_limit:
        slice_locations.append(max_y_limit)
    return slice_locations


def smartstitch_slice_pil(
    stitched_img: Image.Image,
    split_height: int | None = None,
    target_slices: int | None = None,
    sensitivity: int = SMARTSTITCH_SENSITIVITY_DEFAULT,
    ignorable_pixels: int = SMARTSTITCH_IGNORABLE_BORDER_PX,
    scan_step: int = SMARTSTITCH_SCAN_STEP_DEFAULT,
    use_ai_detector: bool = True,
) -> list[Image.Image]:
    """Slice a vertically stitched PIL Image using SmartStitch + optional AI bubble detector."""
    w, h = stitched_img.size
    if split_height is None:
        if target_slices and target_slices > 0:
            split_height = max(1000, int(round(h / float(target_slices))))
        else:
            split_height = 6000

    bubble_boxes = detect_bubble_boxes_around_cuts(stitched_img, split_height) if use_ai_detector else None
    gray = np.asarray(stitched_img.convert("L"), dtype=np.uint8)
    locs = find_smartstitch_slice_locations(
        gray,
        split_height=split_height,
        bubble_boxes=bubble_boxes,
        sensitivity=sensitivity,
        ignorable_pixels=ignorable_pixels,
        scan_step=scan_step,
    )
    pages = []
    for y0, y1 in zip(locs[:-1], locs[1:]):
        if y1 > y0:
            pages.append(stitched_img.crop((0, y0, w, y1)))
    return pages
