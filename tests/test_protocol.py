import base64
import json
import pathlib
import socket
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).parents[1] / "custom_components" / "govi"))
import protocol


class ProtocolTest(unittest.TestCase):
    def test_power_frame(self):
        self.assertEqual(protocol.power(True).hex(), "330101" + "00" * 16 + "33")

    def test_every_frame_is_20_bytes_and_xors_to_zero(self):
        for item in (protocol.brightness(50), protocol.segment_color([1, 56], (1, 2, 3)),
                     protocol.segment_brightness([20], 100)):
            self.assertEqual(len(item), 20)
            total = 0
            for byte in item:
                total ^= byte
            self.assertEqual(total, 0)

    def test_segment_layout(self):
        colour = protocol.segment_color([1, 9], (255, 16, 0))
        self.assertEqual(colour[:12].hex(), "33051501ff10000000000000")
        self.assertEqual(colour[12:19].hex(), "01010000000000")
        level = protocol.segment_brightness([2], 40)
        self.assertEqual(level[:12].hex(), "330515022802000000000000")

    def test_rejects_bad_segment(self):
        with self.assertRaises(ValueError):
            protocol.segment_mask([0])

    def test_zones_are_grouped(self):
        changes = {zone: ((255, 0, 0), 100, None) for zone in range(1, 11)}
        self.assertEqual(protocol.zone_frames(changes), [
            protocol.power(True),
            protocol.segment_color(range(1, 11), (255, 0, 0)),
            protocol.segment_brightness(range(1, 11), 100),
        ])
        off = protocol.zone_frames({3: ((0, 0, 0), None, None)})
        self.assertEqual(off, [protocol.segment_color([3], (0, 0, 0))])

    def test_white_frame(self):
        white = protocol.segment_white([1], 2700)
        self.assertEqual(white[:12].hex(), "33051501ffffff0a8cffae54")
        self.assertEqual(white[12:19].hex(), "01000000000000")
        self.assertEqual(protocol.zone_frames({1: ((0, 0, 0), 50, 2700)})[1], white)

    def test_pale_colours_use_white_leds(self):
        self.assertEqual(protocol.white_for_rgb((255, 255, 255)), 6500)
        self.assertEqual(protocol.white_for_rgb((255, 213, 161)), 4000)
        for rgb in ((255, 0, 0), (255, 97, 1), (0, 0, 0)):
            self.assertIsNone(protocol.white_for_rgb(rgb))
        self.assertEqual(protocol.segment_light([1], (0, 0, 0)),
                         protocol.segment_color([1], (0, 0, 0)))

    def test_warmest_white(self):
        self.assertEqual(protocol.segment_white([1], 1500)[7:12].hex(), "07d0ff8d0b")

    def test_udp_message(self):
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as server:
            server.bind(("127.0.0.1", 0))
            server.settimeout(2)
            protocol.send("127.0.0.1", [protocol.power(False)], server.getsockname()[1])
            data = json.loads(server.recv(4096))
        self.assertEqual(data["msg"]["cmd"], "ptReal")
        self.assertEqual(base64.b64decode(data["msg"]["data"]["command"][0]), protocol.power(False))


if __name__ == "__main__":
    unittest.main()
