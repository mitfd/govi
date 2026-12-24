"""Traffic to one strip. No Home Assistant dependency, so it can be tested.

The strip never acknowledges and may drop a frame. Each command is sent once
right away, then replayed in the background when things are quiet.
"""

from __future__ import annotations

import asyncio

try:
    from . import protocol
except ImportError:  # tests import this module directly
    import protocol

# The strip loses datagrams sent close together: group the frames instead.
FRAMES_PER_DATAGRAM = 8
DATAGRAM_GAP = 0.1
BATCH_DELAY = 0.02
# The strip ignores commands for stretches of about ten seconds: keep replaying
# the last ones until such a stretch is over.
REPLAY_WAITS = (0.3, 2.0, 4.0, 8.0)
REPLAY_LIMIT = 40


class Sender:
    """Serialise traffic and group simultaneous zone changes."""

    def __init__(self, host: str) -> None:
        self._host = host
        self._lock = asyncio.Lock()
        self._pending: dict = {}
        self._flush: asyncio.Task | None = None
        self._unconfirmed: list[bytes] = []
        self._replay: asyncio.Task | None = None

    async def _write(self, frames) -> None:
        loop = asyncio.get_running_loop()
        async with self._lock:
            for start in range(0, len(frames), FRAMES_PER_DATAGRAM):
                if start:
                    await asyncio.sleep(DATAGRAM_GAP)
                chunk = frames[start : start + FRAMES_PER_DATAGRAM]
                await loop.run_in_executor(None, protocol.send, self._host, chunk)

    async def send(self, frames) -> None:
        """Send now and schedule the safety replay."""
        frames = list(frames)
        if self._replay is not None:
            self._replay.cancel()
        # Replayed in order, so the last command still wins.
        self._unconfirmed = (self._unconfirmed + frames)[-REPLAY_LIMIT:]
        await self._write(frames)
        if self._replay is not None:
            self._replay.cancel()
        self._replay = asyncio.create_task(self._replay_later())

    async def _replay_later(self) -> None:
        for wait in REPLAY_WAITS:
            await asyncio.sleep(wait)
            await self._write(self._unconfirmed)
        self._unconfirmed = []

    async def set_zone(
        self, zone: int, rgb, percent: int | None, kelvin: int | None = None
    ) -> None:
        self._pending[zone] = (rgb, percent, kelvin)
        if self._flush is None:
            self._flush = asyncio.create_task(self._flush_pending())
        await asyncio.shield(self._flush)

    async def _flush_pending(self) -> None:
        await asyncio.sleep(BATCH_DELAY)
        changes, self._pending, self._flush = self._pending, {}, None
        await self.send(protocol.zone_frames(changes))
