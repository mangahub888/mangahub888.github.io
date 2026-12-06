"""
Shared SmartStitch utility ported from MangaToolPlus_TEST (app/services/image_service.py).
Provides pixel-comparison safe-cut detection so vertical webtoon strips are never sliced
through speech bubbles or sharp text strokes.
"""

from __future__ import annotations

import numpy as np
from PIL import Image

SMARTSTITCH_SENSITIVITY_DEFAULT = 90
SMARTSTITCH_IGNORABLE_BORDER_PX = 5
SMARTSTITCH_SCAN_STEP_DEFAULT = 5
BUBBLE_CUT_MARGIN = 15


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
) -> list[Image.Image]:
    """Slice a vertically stitched PIL Image using SmartStitch safe-cut locations.

    If `split_height` is omitted and `target_slices` is given, computes
    `split_height = max(1000, round(total_height / target_slices))`.
    """
    w, h = stitched_img.size
    if split_height is None:
        if target_slices and target_slices > 0:
            split_height = max(1000, int(round(h / float(target_slices))))
        else:
            split_height = 6000

    gray = np.asarray(stitched_img.convert("L"), dtype=np.uint8)
    locs = find_smartstitch_slice_locations(
        gray,
        split_height=split_height,
        sensitivity=sensitivity,
        ignorable_pixels=ignorable_pixels,
        scan_step=scan_step,
    )
    pages = []
    for y0, y1 in zip(locs[:-1], locs[1:]):
        if y1 > y0:
            pages.append(stitched_img.crop((0, y0, w, y1)))
    return pages
