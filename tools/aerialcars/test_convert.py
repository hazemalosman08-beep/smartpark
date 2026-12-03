import unittest

from tools.aerialcars.convert import obb_line_to_box


class ConvertTest(unittest.TestCase):
    def test_rotated_box_becomes_its_upright_box(self):
        self.assertEqual(obb_line_to_box("2 0.1 0.1 0.2 0.12 0.19 0.2 0.09 0.18", 1920, 1080), [172.8, 108.0, 211.2, 108.0])

    def test_degenerate_or_malformed_lines_are_dropped(self):
        self.assertIsNone(obb_line_to_box("0 0.5 0.5 0.5 0.5 0.5 0.5 0.5 0.5", 1920, 1080))
        self.assertIsNone(obb_line_to_box("0 0.1 0.2", 1920, 1080))

    def test_box_is_kept_inside_the_picture(self):
        x, y, w, h = obb_line_to_box("1 -0.1 -0.1 0.1 -0.1 0.1 0.1 -0.1 0.1", 100, 100)
        self.assertEqual((x, y), (0.0, 0.0))
        self.assertLessEqual(x + w, 100)


if __name__ == "__main__":
    unittest.main()
