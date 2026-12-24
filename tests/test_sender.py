import asyncio
import pathlib
import sys
import time
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).parents[1] / "custom_components" / "govi"))
import protocol
import sender


class SenderTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.sent = []
        self.original = protocol.send
        protocol.send = lambda host, frames: self.sent.extend(frames)

    def tearDown(self):
        protocol.send = self.original

    async def test_zones_are_batched_fast_then_replayed(self):
        link = sender.Sender("strip")
        start = time.monotonic()
        await asyncio.gather(*(link.set_zone(n, (255, 0, 0), 100) for n in range(1, 11)))
        self.assertLess(time.monotonic() - start, 0.3)
        self.assertEqual(len(self.sent), 3)
        await asyncio.sleep(0.6)
        self.assertEqual(self.sent[3:], self.sent[:3])

    async def test_one_command_is_one_datagram(self):
        sizes = []
        protocol.send = lambda host, frames: sizes.append(len(frames))
        link = sender.Sender("strip")
        await asyncio.gather(*(link.set_zone(n, (0, 0, 0), 50, 2700) for n in range(1, 11)))
        self.assertEqual(sizes, [3])

    async def test_newer_command_wins_in_replay(self):
        link = sender.Sender("strip")
        await link.send([protocol.power(True)])
        await link.send([protocol.power(False)])
        await asyncio.sleep(0.6)
        self.assertEqual(self.sent[-1], protocol.power(False))


if __name__ == "__main__":
    unittest.main()
