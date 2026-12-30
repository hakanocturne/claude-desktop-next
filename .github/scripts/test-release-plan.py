"""Offline cases for Next's GitHub tag selection, including inherited release tags."""
from pathlib import Path
import runpy
import unittest
from unittest.mock import patch


planner = runpy.run_path(str(Path(__file__).with_name('release-plan.py')))
plan = planner['plan']


class ReleasePlan(unittest.TestCase):
    def test_first_release(self):
        self.assertEqual(plan('20.3155.2', '20.3155.2', set(), set()), (1, 'v20.3155.2', True))

    def test_do_not_replace_an_existing_tag(self):
        tags = {'v1.2.3', 'v1.2.3-8', 'v1.2.3-10', 'v1.2.32', 'nightly'}
        self.assertEqual(plan('1.2.3', '1.2.3', tags, set()), (11, 'v1.2.3-11', True))

    @patch.dict('os.environ', GITHUB_REPOSITORY='example/next')
    @patch('subprocess.check_output')
    def test_drafts_and_prereleases_reserve_a_number_only(self, gh):
        gh.side_effect = [
            'v1.2.3\nv1.2.3-2\n',
            'v1.2.3\tfalse\tfalse\nv1.2.3-3\tfalse\ttrue\nv1.2.4\ttrue\tfalse\n',
        ]
        tags, published = planner['release_history']()
        self.assertEqual(published, {'v1.2.3'})
        self.assertEqual(plan('1.2.3', '1.2.3', tags, published), (4, 'v1.2.3-4', True))

    def test_older_than_pin(self):
        self.assertEqual(plan('1.9.0', '1.10.0', set(), set()), (1, 'v1.9.0', False))

    def test_older_than_published(self):
        published = {'v1.9.0-3', 'v1.10.0', 'v2.0.0-preview'}
        self.assertEqual(plan('1.9.0', '1.9.0', set(), published), (4, 'v1.9.0-4', False))
        self.assertEqual(plan('1.10.0', '1.9.0', set(), published), (2, 'v1.10.0-2', True))
        self.assertEqual(plan('1.11.0', '1.9.0', set(), published), (1, 'v1.11.0', True))

    def test_invalid_input(self):
        for bad in ('latest', '1.2.3-1', '1.2', '1.2.3\npkgrel=5'):
            with self.subTest(version=bad), self.assertRaises(ValueError):
                plan(bad, '1.2.3', set(), set())


if __name__ == '__main__':
    unittest.main()
