"""Run with python3 scripts/test_qa_design.py in a writable package copy."""
import hashlib
import json
from pathlib import Path
import runpy
import shutil
import subprocess
import sys
import tempfile
import unittest
from zipfile import ZipFile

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

    def test_presentation_type_profile_excludes_footer_and_scales_to_widescreen(self):
        with fitz.open() as pdf:
            page = pdf.new_page(width=640, height=360)
            page.insert_text((40,65), 'Main title', fontsize=20)
            page.insert_text((40,160), 'One line', fontsize=12)
            page.insert_text((40,350), 'Page 1', fontsize=8)
            pdf.save(self.root/'profile.pdf')
        info=self.check('profile.pdf')['slides'][0]['candidate']['pageText']
        self.assertEqual(info['nonSpaceCharacters'],16)
        self.assertEqual(info['sizes'],[dict(ptAtWideScreen=18,characters=7),dict(ptAtWideScreen=30,characters=9)])
        self.assertIn('Helvetica',info['fonts'])

    def test_exported_cover_separation_and_geometry(self):
        with fitz.open() as pdf:
            for x in (32, 380, None):
                page = pdf.new_page(width=640, height=360)
                if x:
                    pix = fitz.Pixmap(fitz.csRGB, fitz.IRect(0, 0, 20, 20), False)
                    pix.clear_with(200)
                    page.insert_image(fitz.Rect(x, 70, x+200, 270), pixmap=pix)
                page.insert_text((40, 160), 'Ceph Storage', fontsize=24)
            page.insert_text((42, 161), 'Wrong layer', fontsize=24)
            pdf.save(self.root/'cover.pdf')
        plan = dict(slides=[dict(kind='cover', image=dict(origin='local')) for _ in range(3)])
        (self.root/'plan.json').write_text(json.dumps(plan))
        report = self.check('cover.pdf', '--storyboard', 'plan.json')
        flags = {(w['page'], w['code']) for w in report['warnings']}
        self.assertIn((1,'cover-picture-overlap'), flags)
        self.assertFalse(any(page==2 for page, code in flags))
        self.assertIn((3,'cover-picture-missing'), flags)
        self.assertIn((3,'rendered-text-overlap'), flags)

    @unittest.skipUnless(hasattr(fitz, 'PDF_REDACT_TEXT_NONE'), 'Requires PyMuPDF vector redaction')
    def test_native_svg_must_contribute_visible_paths_inside_its_bounds(self):
        inspect = runpy.run_path(str(CLI))['inspect']
        boxes = [(0.5, 0.2, 0.9, 0.8)]
        with fitz.open() as pdf:
            for mode in ('visible', 'missing', 'covered', 'overlap', 'no-native-picture'):
                page = pdf.new_page(width=640, height=360)
                page.insert_text((340 if mode == 'overlap' else 30, 140), 'Title', fontsize=22)
                if mode != 'missing':
                    page.draw_circle((460, 180), 45, fill=(1, 0.8, 0))
                if mode == 'covered':
                    page.draw_rect(fitz.Rect(315, 68, 580, 290), color=None, fill=(1, 1, 1))
                page.draw_rect(fitz.Rect(410, 110, 413, 113), color=None, fill=(1, 0, 0))
                vectors = [] if mode == 'no-native-picture' else boxes
                info = inspect(page, [(['Title'], vectors)] * len(pdf), self.root, 'candidate', [])
                self.assertEqual(info['separatePictures'], int(mode in ('visible', 'overlap')), mode)
                self.assertEqual(info['pictureTextOverlap'], mode == 'overlap', mode)

    @unittest.skipUnless(hasattr(fitz, 'PDF_REDACT_TEXT_NONE'), 'Requires PyMuPDF vector redaction')
    def test_opaque_rectangle_hides_only_earlier_svg(self):
        qa = runpy.run_path(str(CLI))
        bounds = '<xfrm><off x="320" y="72"/><ext cx="256" cy="216"/></xfrm>'
        pic = f'<pic><svgBlip/><spPr>{bounds}</spPr></pic>'
        rect = f'<sp><spPr>{bounds}<prstGeom prst="rect"/><solidFill><srgbClr val="FFFFFF"/></solidFill></spPr></sp>'
        translucent = rect.replace('/></solidFill>', '><alpha val="50000"/></srgbClr></solidFill>')
        for shapes, expected in ((pic + rect, 0), (rect + pic, 1), (pic + translucent, 1)):
            with ZipFile(self.root / 'layers.pptx', 'w') as z:
                z.writestr('ppt/_rels/presentation.xml.rels', '<rels><rel Id="s" Target="slides/slide1.xml"/></rels>')
                z.writestr('ppt/presentation.xml', '<pres xmlns:r="rel"><sldSz cx="640" cy="360"/>'
                           '<sldIdLst><sldId r:id="s"/></sldIdLst></pres>')
                z.writestr('ppt/slides/slide1.xml', f'<sld><cSld><spTree>{shapes}</spTree></cSld></sld>')
            with fitz.open() as pdf:
                page = pdf.new_page(width=640, height=360)
                page.draw_circle((460, 180), 45, fill=(1, 0.8, 0))
                if shapes.startswith(pic):
                    page.draw_rect(fitz.Rect(320, 72, 576, 288), color=None, fill=(1, 1, 1),
                                   fill_opacity=0.5 if shapes.endswith(translucent) else 1)
                page.draw_rect(fitz.Rect(410, 110, 440, 140), color=None, fill=(1, 0, 0))
                source = qa['native_runs'](self.root / 'layers.pptx')
                info = qa['inspect'](page, source, self.root, 'candidate', [])
                self.assertEqual(info['separatePictures'], expected, shapes)

    def test_cover_checks_use_visible_art_and_allow_optional_metadata(self):
        cases = [
            ('missing', {}, 'cover-picture-missing'),
            ('missing', {'image': 'cover.jpg'}, 'cover-picture-missing'),
            ('white', {'image': {'skipped': False}}, 'cover-picture-missing'),
            ('covered', {'image': {'skipped': False}}, 'cover-picture-missing'),
            ('overlay', {}, 'cover-picture-overlap'),
            ('overlay', {'image': 'cover.jpg'}, 'cover-picture-overlap'),
            ('separate', {}, None),
            ('missing', {'layout': 'type-cover', 'image': {'skipped': 'size'}}, None),
        ]
        with fitz.open() as pdf:
            for mode, _, _ in cases:
                page = pdf.new_page(width=640, height=360)
                if mode != 'missing':
                    pix = fitz.Pixmap(fitz.csRGB, fitz.IRect(0, 0, 20, 20), False)
                    pix.clear_with(255 if mode == 'white' else 160)
                    x = 30 if mode == 'overlay' else 380
                    box = fitz.Rect(x, 70, x + 200, 270)
                    page.insert_image(box, pixmap=pix)
                    if mode == 'covered':
                        page.draw_rect(box, fill=(1, 1, 1), color=None)
                page.insert_text((40, 160), 'Ceph Storage', fontsize=24)
            pdf.save(self.root / 'covers.pdf')
        slides = [{'kind': 'cover', 'layout': 'art-cover', **meta} for _, meta, _ in cases]
        (self.root / 'plan.json').write_text(json.dumps(dict(slides=slides)))
        report = self.check('covers.pdf', '--storyboard', 'plan.json')
        self.assertEqual([(w['page'], w['code']) for w in report['warnings'] if w['code'].startswith('cover-')],
                         [(i, code) for i, (_, _, code) in enumerate(cases, 1) if code])
        self.assertEqual([s['candidate']['separatePictures'] for s in report['slides']], [0, 0, 0, 0, 1, 1, 1, 0])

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
                         {'all-dark', 'yellow-emphasis-lost', 'light-to-dark', 'smaller-focal-type', 'duplicate-page'})
        generic = self.check(*args, out='general')
        self.assertEqual({w['code'] for w in generic['warnings']}, {'smaller-focal-type', 'duplicate-page'})

    def test_duplicate_renders_anywhere_in_deck(self):
        with fitz.open() as pdf:
            for label in ['Start', 'End'] * 3:
                p = pdf.new_page(width=640, height=360)
                p.insert_text((35, 50), label, fontsize=18)
            pdf.save(self.root / 'alternating.pdf')
        data = self.check('alternating.pdf')
        self.assertEqual(data['diversity']['duplicatePageGroups'], [[1,3,5], [2,4,6]])
        self.assertEqual(data['diversity']['similarPagePairs'], [[1,3], [2,4], [3,5], [4,6]])
        self.assertEqual([w['page'] for w in data['warnings'] if w['code']=='duplicate-page'], [3,4,5,6])

    def test_hidden_text_is_not_evidence_of_design_quality(self):
        with fitz.open() as pdf:
            for mode in ('blank', 'covered', 'hidden'):
                p = pdf.new_page(width=640, height=360)
                p.insert_text((35, 90), 'Invisible item', fontsize=40, render_mode=3 if mode=='hidden' else 0)
                if mode!='hidden':
                    p.draw_rect(p.rect, color=None, fill=(1,1,1), overlay=True)
                if mode!='blank':
                    p.insert_text((35, 230), 'Visible item', fontsize=16)
            pdf.save(self.root / 'hidden.pdf')
        plan = [dict(page=i+1, layout='number-table', referencePage=2) for i in range(3)]
        (self.root/'plan.json').write_text(json.dumps(dict(slides=plan)))
        data = self.check('hidden.pdf', '--storyboard', 'plan.json')
        self.assertEqual(data['references']['matchedPages'], 2)
        self.assertIsNone(data['slides'][0]['reference'])
        blank = data['slides'][0]['candidate']
        self.assertTrue(blank['blankRender'])
        self.assertEqual(blank['textAreaPct'], 0)
        self.assertIsNone(blank['minContrast'])
        self.assertIn('blank-render', {w['code'] for w in data['warnings']})
        self.assertEqual([w['page'] for w in data['warnings'] if w['code']=='hidden-text'], [2,3])
        for slide in data['slides'][1:]:
            self.assertEqual(slide['candidate']['peakTypePct'], 4.44)
            self.assertEqual(slide['candidate']['contrastSamples'], 1)

    def test_mismatched_counts(self):
        data = self.check(self.deck('a.pdf', 2), '--baseline', self.deck('b.pdf'), expected=1)
        self.assertEqual(data['errors'][0]['code'], 'slide-count-mismatch')
        self.assertIsNone(data['slides'][1]['comparison'])

    def test_repeated_layout_uses_composition_and_retains_reference(self):
        plan = [dict(page=i+1, layout='number-table', referencePage=2, composition=c)
                for i,c in enumerate(['side-table','rate-table','number-table'])]
        (self.root/'plan.json').write_text(json.dumps({'slides':plan}))
        result = self.check(self.deck('varied.pdf', 3), '--storyboard', 'plan.json')
        self.assertEqual(result['references']['matchedPages'], 3)
        self.assertEqual(result['diversity']['longestLayoutRun'], 1)
        self.assertNotIn('repeated-layout', [w['code'] for w in result['warnings']])
        self.assertIn('duplicate-page', [w['code'] for w in result['warnings']])

    def test_repeated_body_and_weak_contrast_need_review_without_approval(self):
        with fitz.open() as pdf:
            for i in range(3):
                p = pdf.new_page(width=640, height=360)
                for row in range(3):
                    p.insert_text((50, 110+row*75), f'Observation {i} / {row}', fontsize=26,
                                  color=(.85,.85,.85) if row == 1 else (0,0,0))
            pdf.save(self.root/'repeat.pdf')
        slides = [dict(page=i+1, layout='number-table', referencePage=2) for i in range(3)]
        (self.root/'plan.json').write_text(json.dumps({'slides':slides}))
        data = self.check('repeat.pdf', '--storyboard', 'plan.json')
        self.assertEqual(data['references'], {'availablePages':60, 'matchedPages':3})
        self.assertEqual(data['diversity']['longestLayoutRun'],3)
        self.assertEqual(data['diversity']['distinctLayouts'],1)
        self.assertEqual(data['diversity']['similarPagePairs'],[[1,2],[2,3]])
        self.assertEqual(data['slides'][0]['reference']['layout'],'number-table')
        self.assertLess(data['slides'][0]['candidate']['minContrast'],2)
        codes = {w['code'] for w in data['warnings']}
        self.assertTrue({'low-text-contrast','repeated-layout','repeated-body'} <= codes)
        self.assertEqual(data['review'],'pending')
        self.assertFalse(data['errors'])

    def test_wrong_reference_page_and_missing_plan_never_count_as_matches(self):
        name = self.deck('case.pdf')
        (self.root/'plan.json').write_text(json.dumps({'slides':[
            dict(page=1, layout='art-cover', referencePage=2)]}))
        for plan in ('plan.json','missing.json'):
            data = self.check(name, '--storyboard', plan, out=plan+'-review')
            self.assertEqual(data['references']['matchedPages'],0)
            self.assertIsNone(data['slides'][0]['reference'])
            self.assertTrue(data['warnings'])
            self.assertFalse(data['errors'])

    def test_catalog_matches_the_60_indexed_reference_pages(self):
        assets = CLI.parent.parent / 'assets'
        source = assets / 'Reference-Decks-v6.pdf'
        catalog = json.loads(CLI.with_name('design-benchmarks.json').read_text())
        self.assertEqual(catalog['pdfSha256'],hashlib.sha256(source.read_bytes()).hexdigest())
        index = (assets / 'pages.md').read_text(encoding='utf-8').splitlines()
        with fitz.open(source) as pdf:
            self.assertEqual(len(pdf), 60)
            self.assertEqual([r[2] for r in pdf.get_toc() if r[0]==1], [1,5,9,21,32,43,49,55])
        self.assertEqual(set(catalog['pages']),{str(n) for n in range(1,61)})
        for n,item in catalog['pages'].items():
            line = next(row for row in index if row.startswith(f'| [{n}]('))
            self.assertIn(f'(Reference-Decks-v6.pdf#page={n})',line)
            self.assertIn(item['layout'],line)
            self.assertTrue(0 < item['textAreaPct'] < 100)

    def test_large_footer_cannot_mask_a_small_heading(self):
        with fitz.open() as pdf:
            # Retain both original samples and bracket the current type cover's
            # focus threshold. A large folio should never count as the heading.
            catalog = json.loads(CLI.with_name('design-benchmarks.json').read_text())
            minimum = round(.65 * catalog['pages']['5']['peakTypePct'], 4)
            sizes = [24, 40, (minimum - .3) * 3.6, (minimum + .3) * 3.6]
            for size in sizes:
                page = pdf.new_page(width=640, height=360)
                page.insert_text((45, 120), 'Release review', fontsize=size)
                page.insert_text((480, 358), '24', fontsize=44)
            pdf.save(self.root/'focus.pdf')
        plan = dict(slides=[dict(kind='lead', layout='type-cover', referencePage=5)] * len(sizes))
        (self.root/'plan.json').write_text(json.dumps(plan))
        data = self.check('focus.pdf', '--storyboard', 'plan.json')
        warnings = [w['page'] for w in data['warnings'] if w['code'] == 'reference-focus']
        self.assertEqual(warnings, [i for i, size in enumerate(sizes, 1) if round(size / 3.6, 2) < minimum])
        self.assertIn(1, warnings)
        self.assertIn(3, warnings)
        self.assertNotIn(4, warnings)
        self.assertEqual(data['slides'][0]['reference']['focus']['minimumPct'], minimum)
        self.assertEqual(data['slides'][0]['reference']['focus']['measuredPct'], 6.67)
        self.assertEqual(data['slides'][1]['reference']['focus']['measuredPct'], 11.11)
        self.assertGreater(data['slides'][0]['candidate']['peakTypePct'], 12)

    def test_focus_and_text_density_outliers_are_advisory(self):
        with fitz.open() as pdf:
            page = pdf.new_page(width=640, height=360)
            for i in range(20):
                page.insert_text((20,20+16*i), 'word ' * 19, fontsize=12)
            pdf.save(self.root/'dense.pdf')
        (self.root/'plan.json').write_text(json.dumps({'slides':[
            dict(page=1, layout='art-cover', referencePage=1)]}))
        data = self.check('dense.pdf', '--storyboard', 'plan.json')
        self.assertTrue({'reference-focus','reference-density'} <= {w['code'] for w in data['warnings']})
        self.assertGreater(data['slides'][0]['candidate']['textAreaPct'],60)
        self.assertFalse(data['errors'])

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

    @unittest.skipUnless(SAMPLE.exists() and (shutil.which('soffice') or shutil.which('libreoffice')),
                         'Requires LibreOffice and the four-slide reference')
    def test_stage_requires_current_source(self):
        source = self.root / 'input.txt'
        source.write_bytes('234건 97.5%\r\n'.encode())
        candidate = self.root / 'new.pptx'
        shutil.copyfile(SAMPLE, candidate)
        facts = dict(scope='source', notesCompared=True, warnings=[],
                     sourceSha256=hashlib.sha256(source.read_bytes()).hexdigest(),
                     pptxSha256=hashlib.sha256(candidate.read_bytes()).hexdigest(),
                     approval=dict(status='pending', blockers=[]))
        (self.root/'facts-report.json').write_text(json.dumps(facts))
        args = [candidate, '--baseline', SAMPLE]
        self.check(*args)
        review = self.root/'out'/'review.json'
        data = json.loads(review.read_text())
        for page in data['slides']:
            page.update(verdict='equivalent', reason='Same fixture on both sides.')
        for warning in data['warnings']:
            warning['resolution'] = 'The fixture uses identical pages.'
        for decision in [data, data['content']]:
            decision.update(verdict='accept', rationale='Matched the fixture to the reference.')
        review.write_text(json.dumps(data))
        self.verify(*args)
        args.extend(['--stage', 'dest'])
        self.assertIn('--source', self.verify(*args, blocked=True))
        self.verify(*args, '--source', 'absent.txt', blocked=True)
        original = source.read_bytes()
        source.write_bytes('210건 87.5%\r\n'.encode())
        self.assertIn('Source changed', self.verify(*args, '--source', source, blocked=True))
        self.assertFalse((self.root/'dest').exists())
        source.write_bytes(original)
        self.verify(*args, '--source', source)
        self.assertEqual((self.root/'dest'/SAMPLE.name).read_bytes(), candidate.read_bytes())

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
