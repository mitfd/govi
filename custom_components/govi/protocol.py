"""Govee 20-byte frames, sent over the LAN API with the ``ptReal`` command.

This module has no Home Assistant dependency so it can be tested alone.
"""

from __future__ import annotations

import base64
import json
import socket
from collections.abc import Iterable

CONTROL_PORT = 4003
FRAME_SIZE = 20


def frame(*payload: int) -> bytes:
    """Zero-pad to 19 bytes and append the XOR checksum."""
    if len(payload) >= FRAME_SIZE:
        raise ValueError("payload too long")
    body = bytes(payload).ljust(FRAME_SIZE - 1, b"\x00")
    checksum = 0
    for byte in body:
        checksum ^= byte
    return body + bytes([checksum])


def segment_mask(segments: Iterable[int]) -> bytes:
    """Return the 7-byte LSB-first mask; segments are numbered from 1."""
    mask = 0
    for segment in segments:
        if not 1 <= segment <= 56:
            raise ValueError(f"segment out of range: {segment}")
        mask |= 1 << (segment - 1)
    return mask.to_bytes(7, "little")


def power(on: bool) -> bytes:
    return frame(0x33, 0x01, int(on))


def brightness(percent: int) -> bytes:
    return frame(0x33, 0x04, max(0, min(100, percent)))


def segment_color(segments: Iterable[int], rgb: tuple[int, int, int]) -> bytes:
    # kelvin (2 bytes) and preview colour (3 bytes) stay at zero for plain RGB
    return frame(0x33, 0x05, 0x15, 0x01, *rgb, 0, 0, 0, 0, 0, *segment_mask(segments))


MIN_KELVIN = 2000
MAX_KELVIN = 6500
# RGB rendering the strip stores next to a white temperature
_WHITES = ((2000, (255, 141, 11)), (2700, (255, 174, 84)), (3600, (255, 203, 141)), (4000, (255, 213, 161)),
           (5600, (255, 239, 225)), (6500, (255, 249, 251)))


def white_preview(kelvin: int) -> tuple[int, int, int]:
    for (low, a), (high, b) in zip(_WHITES, _WHITES[1:]):
        if kelvin <= high:
            share = max(0, kelvin - low) / (high - low)
            return tuple(round(x + (y - x) * share) for x, y in zip(a, b))
    return _WHITES[-1][1]


def segment_white(segments: Iterable[int], kelvin: int) -> bytes:
    """Light the white LEDs of the zones at the given colour temperature."""
    kelvin = max(MIN_KELVIN, min(MAX_KELVIN, (kelvin + 50) // 100 * 100))
    return frame(
        0x33, 0x05, 0x15, 0x01, 255, 255, 255, *kelvin.to_bytes(2, "big"),
        *white_preview(kelvin), *segment_mask(segments),
    )


# Below this saturation a colour is rendered by the white LEDs.
PALE_SATURATION = 0.4


def white_for_rgb(rgb: tuple[int, int, int]) -> int | None:
    """Return the kelvin to use for a white or pale colour, else None.

    A zone lights either its colour LEDs or its white LED, never both.
    """
    top = max(rgb)
    if not top or (top - min(rgb)) / top > PALE_SATURATION:
        return None
    scaled = [channel * 255 / top for channel in rgb]
    return min(
        range(MIN_KELVIN, MAX_KELVIN + 1, 100),
        key=lambda k: sum((a - b) ** 2 for a, b in zip(scaled, white_preview(k))),
    )


def segment_light(segments: Iterable[int], rgb: tuple[int, int, int]) -> bytes:
    """Paint a colour, switching to the white LEDs when it is pale."""
    kelvin = white_for_rgb(rgb)
    return segment_white(segments, kelvin) if kelvin else segment_color(segments, rgb)


def segment_brightness(segments: Iterable[int], percent: int) -> bytes:
    percent = max(0, min(100, percent))
    return frame(0x33, 0x05, 0x15, 0x02, percent, *segment_mask(segments))


def zone_frames(changes: dict) -> list[bytes]:
    """Turn ``{zone: (rgb, percent, kelvin)}`` into as few frames as possible.

    ``percent`` is None for a zone being switched off. A ``kelvin`` value
    selects the white LEDs instead of ``rgb``.
    """
    colours: dict = {}
    levels: dict = {}
    for zone, (rgb, percent, kelvin) in sorted(changes.items()):
        if percent is None:
            colours.setdefault(((0, 0, 0), None), []).append(zone)
        else:
            colours.setdefault((None, kelvin) if kelvin else (tuple(rgb), None), []).append(zone)
            levels.setdefault(percent, []).append(zone)
    frames = [power(True)] if levels else []
    frames += [
        segment_white(zones, kelvin) if kelvin else segment_light(zones, rgb)
        for (rgb, kelvin), zones in colours.items()
    ]
    frames += [segment_brightness(zones, level) for level, zones in levels.items()]
    return frames


def message(frames: Iterable[bytes]) -> bytes:
    """Wrap frames in the LAN ``ptReal`` JSON message."""
    commands = [base64.b64encode(item).decode() for item in frames]
    return json.dumps(
        {"msg": {"cmd": "ptReal", "data": {"command": commands}}}
    ).encode()


def send(host: str, frames: Iterable[bytes], port: int = CONTROL_PORT) -> None:
    """Send frames to the strip. UDP: the strip does not acknowledge."""
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
        sock.sendto(message(frames), (host, port))
