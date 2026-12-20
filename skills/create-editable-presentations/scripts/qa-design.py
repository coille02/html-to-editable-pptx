#!/usr/bin/env python3
"""Prepare page-by-page review of rendered slide decks. Requires PyMuPDF and, for PPTX, LibreOffice."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unicodedata
from xml.etree import ElementTree
from zipfile import ZipFile

import fitz


def compact(s):
    return ''.join(unicodedata.normalize('NFKC', s).split())


def native_runs(source):
    # Use presentation order rather than assuming slide1.xml appears first.
    from posixpath import normpath
    with ZipFile(source) as z:
        parts = {r.get('Id'): normpath('ppt/' + r.get('Target')).lstrip('/')
                 if not r.get('Target').startswith('/') else r.get('Target').lstrip('/')
                 for r in ElementTree.fromstring(z.read('ppt/_rels/presentation.xml.rels'))}
        pres = ElementTree.fromstring(z.read('ppt/presentation.xml'))
        pages = []
        for ref in pres.findall('./{*}sldIdLst/{*}sldId'):
            xml = parts[next(v for k, v in ref.items() if k.endswith('}id'))]
            slide = ElementTree.fromstring(z.read(xml))
            if slide.get('show') not in ('0', 'false'):
                pages.append([compact(t.text) for t in slide.findall('.//{*}t') if t.text and t.text.strip()])
        return pages


def render(source, key, work, report):
    suffix = source.suffix.lower()
    if suffix not in ('.pdf', '.pptx'):
        raise ValueError('Use a .pptx file or a rendered .pdf.')
    path = work / (key + suffix)
    shutil.copyfile(source, path)
    with path.open('rb') as f:
        digest = hashlib.sha256(f.read()).hexdigest()
    runs = None
    if suffix == '.pptx':
        runs = native_runs(path)
        office = shutil.which('soffice') or shutil.which('libreoffice')
        if not office:
            raise ValueError('Install LibreOffice or supply an exported PDF.')
        subprocess.run([office, '-env:UserInstallation=' + (work / ('profile-' + key)).as_uri(),
                        '--headless', '--convert-to', 'pdf', '--outdir', str(work), str(path)],
                       capture_output=True, check=True, timeout=180)
        path = path.with_suffix('.pdf')
    doc = fitz.open(path)
    if not doc.is_pdf or doc.needs_pass or not len(doc):
        raise ValueError('An unencrypted, nonempty slide render is required.')
    if runs is not None and len(runs) != len(doc):
        report['errors'].append(issue(0, 'render-count-mismatch', f'{key} has {len(runs)} visible slides and {len(doc)} rendered pages'))
    report[key] = dict(file=source.name, sha256=digest, pages=len(doc))
    return doc, runs


def issue(page, code, detail):
    return dict(page=page, code=code, detail=detail)


def inspect(page, source, out, key, warnings):
    n = page.number + 1
    rect = page.rect
    scale = 1280 / max(rect.width, rect.height)
    pix = page.get_pixmap(matrix=fitz.Matrix(scale, scale), alpha=False)
    image = f'{key}-{n:02}.png'
    pix.save(out / image)
    # Sample the same RGB thresholds on all pages. These colors describe the render, not a target.
    colors = pix.color_count(colors=True)
    dark = sum(total for rgb, total in colors.items() if max(rgb) < 60)
    yellow = sum(total for (r, g, b), total in colors.items() if r >= 220 and g >= 180 and b <= 80)
    flags = fitz.TEXTFLAGS_DICT & ~fitz.TEXT_PRESERVE_IMAGES
    blocks = page.get_text('dict', clip=fitz.INFINITE_RECT(), flags=flags)['blocks']
    spans = [s for block in blocks for line in block.get('lines', []) for s in line['spans'] if s['text'].strip()]
    text = compact(page.get_text())
    if not text:
        warnings.append(issue(n, 'no-extracted-text', key + ' needs visual text review'))
    if '\ufffd' in text or '\x00' in text:
        warnings.append(issue(n, 'possible-missing-glyph', key + ' contains a replacement character'))
    if source and n <= len(source):
        missing = sum(run not in text for run in source[n-1])
        if missing:
            warnings.append(issue(n, 'check-rendered-text', f'{key} has {missing} unmatched text run(s), check clipping and extraction order'))
    if any(not (rect + (-2, -2, 2, 2)).contains(fitz.Rect(s['bbox']) * page.rotation_matrix) for s in spans):
        warnings.append(issue(n, 'text-edge', key + ' has text bounds outside the page'))
    peak = max((s['size'] for s in spans), default=0)
    area = pix.width * pix.height
    return dict(image=image, imageSha256=hashlib.sha256((out/image).read_bytes()).hexdigest(),
                darkPct=round(100 * dark / area, 2), yellowPct=round(100 * yellow / area, 2),
                peakTypePct=round(100 * peak / rect.height, 2), aspect=round(rect.width / rect.height, 4))


def pair(out, n, a, b):
    # Use the exact single-page previews in the comparison so changes can be inspected at full scale.
    with fitz.open() as sheet:
        pg = sheet.new_page(width=2608, height=792)
        pg.draw_rect(pg.rect, color=None, fill=(0.91, 0.92, 0.94))
        for x, label, obj in [(16, 'Baseline', a), (1312, 'Candidate', b)]:
            pg.insert_text((x, 38), f'{label}  /  {n:02}', fontsize=22, fontname='hebo')
            pg.insert_image(fitz.Rect(x, 56, x + 1280, 776), filename=str(out / obj['image']))
        name = f'compare-{n:02}.png'
        pg.get_pixmap().save(out / name)
        return name


def prepare(args):
    args.out.mkdir(parents=True, exist_ok=False)
    out = args.out.resolve()
    report = dict(schema=1, candidate=None, baseline=None, slides=[], warnings=[], errors=[],
                  charcoal=args.charcoal, review='pending')
    warns = report['warnings']
    with tempfile.TemporaryDirectory(dir=out) as tmp:
        rendered = {}
        for key in ('candidate', 'baseline'):
            path = getattr(args, key)
            if not path:
                continue
            doc, runs = render(path, key, Path(tmp), report)
            with doc:
                rendered[key] = [inspect(page, runs, out, key, warns) for page in doc]
    current, old = rendered['candidate'], rendered.get('baseline', [])
    if args.baseline and len(old) != len(current):
        report['errors'].append(issue(0, 'slide-count-mismatch', f'Baseline {len(old)}, candidate {len(current)}. Check page correspondence.'))
    for i, c in enumerate(current):
        n = i + 1
        b = old[i] if i < len(old) else None
        comparison = pair(out, n, b, c) if b else None
        report['slides'].append(dict(page=n, candidate=c, baseline=b, comparison=comparison))
        if not b:
            continue
        report['slides'][-1]['pairSha256'] = hashlib.sha256((out/comparison).read_bytes()).hexdigest()
        if abs(c['aspect'] - b['aspect']) > .01:
            warns.append(issue(n, 'aspect-changed', 'Check alignment and intended framing'))
        if c['peakTypePct'] < .8 * b['peakTypePct']:
            warns.append(issue(n, 'smaller-focal-type', 'Largest rendered type lost over 20% of relative height'))
        if args.charcoal and b['yellowPct'] >= 10 and c['yellowPct'] < .5 * b['yellowPct']:
            warns.append(issue(n, 'yellow-emphasis-lost', 'A large yellow focal area lost more than half its coverage'))
        if args.charcoal and b['darkPct'] < 30 and c['darkPct'] > 80:
            warns.append(issue(n, 'light-to-dark', 'Check the change in background and reading contrast'))
    if args.charcoal and len(current) >= 3 and all(s['darkPct'] > 80 for s in current):
        warns.append(issue(0, 'all-dark', 'Inspect pacing across the entire charcoal deck'))
    (out / 'report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    draft = dict(reportSha256=hashlib.sha256((out/'report.json').read_bytes()).hexdigest(),
                 slides=[dict(page=p['page'], verdict='pending', reason='') for p in report['slides']],
                 warnings=[dict(page=w['page'], code=w['code'], resolution='') for w in warns],
                 verdict='pending', rationale='')
    (out / 'review.json').write_text(json.dumps(draft, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f"{out / 'report.json'} — {len(current)} pages, {len(warns)} warnings, {len(report['errors'])} errors. Visual review pending.")
    return int(bool(report['errors']))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('candidate', type=Path)
    parser.add_argument('--baseline', type=Path)
    parser.add_argument('--out', type=Path, required=True, help='New directory for PNGs and report.json')
    parser.add_argument('--charcoal', action='store_true', help='Flag loss of yellow emphasis or light/dark pacing for charcoal decks')
    try:
        sys.exit(prepare(parser.parse_args()))
    except Exception as exc:
        sys.exit('Design review could not run: ' + str(exc))
