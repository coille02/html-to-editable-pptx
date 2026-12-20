"""Run with python3 scripts/test_qa_design.py in a writable package copy."""
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

import fitz


CLI = Path(__file__).resolve().with_name('qa-design.py')
SAMPLE = CLI.parent.parent / 'assets/kakaopay/KakaoPay-Log-Pilot.pptx'


class RenderChecks(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)

    def deck(self, name, count=1, dark=False, size=40, outside=False):
        with fitz.open() as pdf:
            for _ in range(count):
                page = pdf.new_page(width=640, height=360)
                area = page.rect if dark else fitz.Rect(0, 0, 200, 360)
                page.draw_rect(area, color=None, fill=(0.1, 0.1, 0.1) if dark else (1, 0.87, 0))
                page.insert_text((615 if outside else 220, 90), 'Review', fontsize=size,
                                 color=(1, 1, 1) if dark else (0, 0, 0))
            pdf.save(self.root / name)
        return name

    def check(self, *args, out='out', expected=0):
        cmd = [sys.executable, str(CLI), *args, '--out', out]
        result = subprocess.run(cmd, cwd=self.root, text=True, capture_output=True, timeout=100)
        self.assertEqual(result.returncode, expected, result.stderr + result.stdout)
        path = self.root / out / 'report.json'
        return json.loads(path.read_text(encoding='utf-8')) if path.is_file() else None

    def test_compare_and_scope_style_warnings(self):
        old, new = self.deck('old.pdf', 3), self.deck('new.pdf', 3, dark=True, size=20)
        args = [new, '--baseline', old]
        data = self.check(*args, '--charcoal')
        self.assertEqual(data['review'], 'pending')
        self.assertEqual(data['candidate']['sha256'], hashlib.sha256((self.root/new).read_bytes()).hexdigest())
        self.assertEqual(len(data['slides']), 3)
        page = data['slides'][0]
        self.assertTrue((self.root / 'out' / page['comparison']).is_file())
        self.assertAlmostEqual(page['baseline']['yellowPct'], 31.25, delta=.05)
        self.assertGreater(page["candidate"]["darkPct"], 95)
        self.assertEqual({w['code'] for w in data['warnings']},
                         {'all-dark', 'yellow-emphasis-lost', 'light-to-dark', 'smaller-focal-type'})
        generic = self.check(*args, out='general')
        self.assertEqual({w['code'] for w in generic['warnings']}, {'smaller-focal-type'})

    def test_mismatched_counts(self):
        data = self.check(self.deck('a.pdf', 2), '--baseline', self.deck('b.pdf'), expected=1)
        self.assertEqual(data['errors'][0]['code'], 'slide-count-mismatch')
        self.assertIsNone(data['slides'][1]['comparison'])

    def test_clipped_text_no_baseline_and_no_overwrite(self):
        path = self.deck('case.pdf', outside=True)
        data = self.check(path)
        self.assertIsNone(data['baseline'])
        self.assertIn('text-edge', {w['code'] for w in data['warnings']})
        self.assertEqual(self.check(path, expected=1), data)

    @unittest.skipUnless(SAMPLE.exists() and (shutil.which('soffice') or shutil.which('libreoffice')),
                         'Requires LibreOffice and the four-slide reference')
    def test_real_pptx(self):
        data = self.check(str(SAMPLE), '--charcoal')
        self.assertEqual(data['candidate']['pages'], 4)
        self.assertEqual(data['errors'], [])
        for obj in data['slides']:
            self.assertTrue((self.root / 'out' / obj['candidate']['image']).is_file())

    def verify(self, *args, blocked=False):
        result = subprocess.run([sys.executable, str(CLI.with_name('check-design.py')), 'out', *args],
                                cwd=self.root, text=True, capture_output=True, timeout=25)
        self.assertEqual(result.returncode, 1 if blocked else 0, result.stderr + result.stdout)
        if blocked:
            self.assertIn('Design review blocked', result.stderr)
        return result.stderr

    def test_require_review_and_exact_inputs(self):
        args = [self.deck('new.pdf', dark=True), '--baseline', self.deck('prior.pdf')]
        self.check(*args, '--charcoal')
        self.assertIn('requires review', self.verify(*args, blocked=True))
        review = self.root/'out'/'review.json'
        data = json.loads(review.read_text())
        data.update(verdict='accept', rationale='Same reading order on the paired render.')
        data['slides'][0].update(verdict='revise', reason='Review the new contrast.')
        review.write_text(json.dumps(data))
        self.assertIn('requires review', self.verify(*args, blocked=True))
        data['slides'][0]['verdict'] = 'equivalent'
        review.write_text(json.dumps(data))
        self.assertIn('Unresolved warning', self.verify(*args, blocked=True))
        for issue in data['warnings']:
            issue['resolution'] = 'Fixture deliberately changes to white type on black.'
        review.write_text(json.dumps(data))
        self.verify(*args)
        self.assertIn('requires a PPTX', self.verify(*args, '--stage', 'dest', blocked=True))
        self.assertFalse((self.root/'dest').exists())
        with (self.root/'new.pdf').open('ab') as f:
            f.write(b'changed')
        self.assertIn('Candidate changed', self.verify(*args, blocked=True))

    def test_standalone_and_replaced_preview(self):
        name = self.deck('new.pdf')
        self.check(name)
        review = self.root/'out'/'review.json'
        data = json.loads(review.read_text())
        data['slides'][0].update(verdict='pass', reason='The single title is fully visible.')
        data.update(verdict='accept', rationale='The title reads clearly at presentation size.')
        review.write_text(json.dumps(data))
        self.verify(name)
        self.verify(name, '--stage', 'dest', blocked=True)
        (self.root/'out'/'candidate-01.png').write_bytes(b'edited')
        self.assertIn('Render changed', self.verify(name, blocked=True))


if __name__ == '__main__':
    unittest.main()
