#!/usr/bin/env python3
"""Compare native objects, speaker notes and rendered changes on disposable PPTX copies."""
import argparse
import copy
from decimal import Decimal
import hashlib
from io import BytesIO
import json
from pathlib import Path
import posixpath
import re
import runpy
import shutil
import subprocess
import sys
import tempfile
import unicodedata
from xml.dom import minidom
from xml.etree import ElementTree as ET
from zipfile import ZipFile

import fitz

native = runpy.run_path(str(Path(__file__).with_name('native-evidence.py')))
NS, RID, xml, require = [native[k] for k in ('NS', 'RID', 'xml', 'require')]
for prefix in ('p', 'a', 'r', 'c'):
    ET.register_namespace(prefix, NS[prefix])
MARK = {'texts': 'Q5X', 'cells': 'Z5Q'}


def clean(text):
    return ' '.join(unicodedata.normalize('NFKC', text).split())


def digest(path):
    return digest_bytes(path.read_bytes())


def target(z, owner, kind, rid=None):
    links = [r for r in native['relationships'](z, owner)
             if r.get('Type') == NS['r'] + '/' + kind and (not rid or r.get('Id') == rid)]
    require(len(links) == 1 and links[0].get('TargetMode', 'Internal') == 'Internal',
            'Missing or invalid ' + kind + ' relationship')
    return posixpath.normpath(posixpath.join(posixpath.dirname(owner), links[0].get('Target'))).lstrip('/')


def copy_parts(source, output, changes):
    with ZipFile(output, 'x') as dest:
        for info in source.infolist():
            data = changes.get(info.filename)
            if data is None:
                data = source.read(info)
            elif isinstance(data, ET.Element):
                data = ET.tostring(data, encoding='utf-8')
            dest.writestr(copy.copy(info), data)


def chart_edit(z, name, book, data, cells, request, changes):
    # Only the exporter's checked dense Sheet1 grid is supported.
    if request:
        ref, value = request
        require(isinstance(cells.get(ref), Decimal), 'Expected a numeric chart cell at ' + ref)
        new = native['number'](value, 'requested value')
        require(not new or (-307 <= new.adjusted() <= 307 and len(new.as_tuple().digits) <= 15),
                'Use at most 15 significant digits within the Excel numeric range')
    else:
        ref = 'B2'
        peak = max((v for v in cells.values() if isinstance(v, Decimal)), key=abs)
        new = Decimal(format(peak / 2, '.6g')) if peak else Decimal(1)
        if new == cells[ref]:
            new = Decimal(0)
    require(new != cells[ref], 'Chart value did not change')
    col, row = re.fullmatch(r'([A-Z]+)([0-9]+)', ref).groups()
    # DOM preserves namespace declarations used only by mc:Ignorable.
    chart = minidom.parseString(z.read(name))
    series = next(item for i, item in enumerate(chart.getElementsByTagNameNS(NS['c'], 'ser'))
                  if native['column'](i + 2) == col)
    values = series.getElementsByTagNameNS(NS['c'], 'val')[0]
    points = values.getElementsByTagNameNS(NS['c'], 'pt')
    point = points[int(row) - 2]
    point.getElementsByTagNameNS(NS['c'], 'v')[0].firstChild.data = str(new)
    changes[name] = chart.toxml(encoding='utf-8')
    sheet = 'xl/worksheets/sheet1.xml'
    output = BytesIO()
    with ZipFile(BytesIO(data)) as wb:
        worksheet = minidom.parseString(wb.read(sheet))
        cell = next(c for c in worksheet.getElementsByTagNameNS(NS['x'], 'c') if c.getAttribute('r') == ref)
        cell.getElementsByTagNameNS(NS['x'], 'v')[0].firstChild.data = str(new)
        copy_parts(wb, output, {sheet: worksheet.toxml(encoding='utf-8')})
    changes[book] = output.getvalue()
    return dict(sheet='Sheet1', cell=ref, before=str(cells[ref]), after=str(new),
                chartPart=name, workbookPart=book)


def inventory(path, edited_copy=None, chart_request=None):
    pages, edits, replacements = [], {}, {}
    chart_target = None
    with ZipFile(path) as z:
        pres = 'ppt/presentation.xml'
        presentation = xml(z, pres)
        size = presentation.find('p:sldSz', NS)
        for i, ref in enumerate(presentation.findall('p:sldIdLst/p:sldId', NS)):
            part = target(z, pres, 'slide', ref.attrib[RID])
            slide = xml(z, part)
            require(slide.get('show') not in ('0', 'false'), 'Hidden slide')
            notes = xml(z, target(z, part, 'notesSlide'))
            note = [s.find('p:txBody', NS) for s in native['shapes'](notes.find('p:cSld/p:spTree', NS))
                    if s.find('.//p:ph[@type="body"]', NS) is not None]
            require(len(note) == 1, 'Missing speaker notes body')
            page = dict(texts=[], cells=[], tables=[], charts=[], chartLabels=[], workbooks=[],
                        notes=clean(native['text'](note[0])))
            pages.append(page)

            def record(body, kind):
                text = clean(native['text'](body))
                if not text and kind == 'texts':
                    return
                slot = len(page[kind])
                page[kind].append(text)
                if edited_copy and not chart_request and text and kind not in edits:
                    runs = body.findall('.//a:t', NS)
                    for n, run in enumerate(runs):
                        run.text = MARK[kind] if n == 0 else ''
                    edits[kind] = (i, slot)
                    replacements[part] = slide

            for shape in native['shapes'](slide.find('p:cSld/p:spTree', NS)):
                record(shape.find('p:txBody', NS), 'texts')
                for table in shape.findall('.//a:tbl', NS):
                    page['tables'].append([len(row.findall('a:tc', NS)) for row in table.findall('a:tr', NS)])
                    for body in table.findall('a:tr/a:tc/a:txBody', NS):
                        record(body, 'cells')
                for obj in shape.findall('.//c:chart', NS):
                    name = target(z, part, 'chart', obj.attrib[RID])
                    try:
                        require(posixpath.dirname(name) == 'ppt/charts', 'Unexpected chart directory')
                        _, book, data, cells, fmt = native['read_chart'](z, posixpath.basename(name))
                    except Exception as error:
                        raise ValueError(f'Slide {i+1}, {name}: {error}') from error
                    page['charts'].append(cells)
                    page['chartLabels'].append(fmt)
                    page['workbooks'].append(digest_bytes(data))
                    position = len(page['charts'])
                    if edited_copy and not chart_target and (
                            not chart_request or chart_request[:2] == (i+1, position)):
                        selection = chart_request[2:] if chart_request else None
                        chart_target = chart_edit(z, name, book, data, cells, selection, replacements)
                        chart_target.update(page=i+1, position=position)
                        if not chart_request:
                            offset = native['one'](shape, 'p:xfrm/a:off')
                            extent = native['one'](shape, 'p:xfrm/a:ext')
                            chart_target['bounds'] = [int(node.get(attr)) / int(size.get(dim))
                                for node, attr, dim in [(offset,'x','cx'), (offset,'y','cy'),
                                                        (extent,'cx','cx'), (extent,'cy','cy')]]
        require(pages, 'Empty presentation')
        if edited_copy:
            if chart_request:
                require(chart_target, 'No chart at requested slide and position')
            else:
                require('texts' in edits, 'No editable text')
                require(not any(marker in str(pages) for marker in MARK.values()), 'Reserved test marker in original')
            copy_parts(z, edited_copy, replacements)
    return pages, edits, chart_target


def digest_bytes(data):
    return hashlib.sha256(data).hexdigest()


def compare_native(path, expected):
    actual, _, _ = inventory(path)
    require(len(actual) == len(expected), 'Slide count changed')
    for i, (old, new) in enumerate(zip(expected, actual), 1):
        for field in old:
            if field == 'workbooks':
                # A manual PowerPoint data edit may repack the target workbook.
                # All its cells were compared above. Keep byte checks elsewhere.
                for index, sha in enumerate(old[field]):
                    require(sha is None or sha == new[field][index],
                            f'Slide {i} changed untouched workbook {index+1}')
                continue
            require(old[field] == new[field], f'Slide {i} changed native {field} beyond the edit')


def check_pdf(path, pages, edits, after, supplied):
    output = []
    with fitz.open(path) as doc:
        require(doc.is_pdf and not doc.needs_pass and len(doc) == len(pages), 'Invalid PDF or page count')
        metadata = (doc.metadata.get('creator', '') + ' ' + doc.metadata.get('producer', '')).lower()
        if supplied:
            require('libreoffice' not in metadata and 'impress' not in metadata, 'Expected PowerPoint export')
        for i, (page, native_page) in enumerate(zip(doc, pages)):
            # PDF text can split words across lines. Keep word boundaries for native edits.
            text = clean(page.get_text()).replace(' ', '')
            anchors = [s.replace(' ', '') for s in native_page['texts'] + native_page['cells']]
            require(any(token and token in text for token in sorted(anchors, key=len, reverse=True)[:4]),
                    f'PDF page {i + 1} has no matching native text')
            for kind, (index, slot) in edits.items():
                require((MARK[kind] in text) == (after and index == i), 'Wrong marker in PDF for ' + kind)
                if index == i:
                    require(native_page[kind][slot].replace(' ', '') in text, 'PDF does not show selected ' + kind)
            output.append(digest_bytes(page.get_pixmap(matrix=fitz.Matrix(1, 1), alpha=False).samples))
    return dict(sha256=digest(path), pagePixels=output, powerpointMetadata='powerpoint' in metadata)


def visible_marker(before, after, marker):
    # Text extraction also includes hidden PDF text. Look for painted glyphs
    # and require both local contrast and local change on each glyph.
    painted = [(chr(code), fitz.Rect(box) * after.rotation_matrix)
               for span in after.get_texttrace()
               if span['type'] in (0, 1) and span['opacity'] > 0
               for code, _, _, box in span['chars'] if not chr(code).isspace()]
    start = ''.join(c for c, _ in painted).find(marker)
    if start < 0 or before.rect != after.rect:
        return False
    for _, box in painted[start:start + len(marker)]:
        a, b = (p.get_pixmap(clip=box, alpha=False).samples for p in (before, after))
        if not b or len(a) != len(b):
            return False
        bands = [b[channel::3] for channel in range(3)]
        if max(max(band) - min(band) for band in bands) < 20:
            return False
        changed = sum(any(abs(a[j] - b[j]) >= 20 for j in range(i, i + 3)) for i in range(0, len(b), 3))
        if changed < max(3, len(b) / 300):
            return False
    return True


def changed_chart_pixels(before, after, bounds):
    require(before.rect == after.rect, 'Chart page dimensions changed')
    x, y, width, height = bounds
    rect = before.rect
    region = fitz.Rect(x * rect.width, y * rect.height,
                       (x + width) * rect.width, (y + height) * rect.height) & rect
    require(not region.is_empty, 'Chart area is outside the page')
    a, b = (p.get_pixmap(clip=region, alpha=False).samples for p in (before, after))
    return sum(any(abs(a[j] - b[j]) >= 20 for j in range(i, i + 3)) for i in range(0, len(b), 3))


def convert(program, profile, dest, fmt, *files):
    subprocess.run([program, '-env:UserInstallation=' + profile.as_uri(), '--headless', '--convert-to',
                    fmt, '--outdir', str(dest), *map(str, files)], check=True, capture_output=True, timeout=180)
    require(all((dest / f.with_suffix('.' + fmt).name).is_file() for f in files), 'Conversion produced no output')


def run(args, report):
    path, out = args.deck.resolve(), args.out.resolve()
    report['inputSha256'] = digest(path)
    supplied = bool(args.powerpoint_pdf)
    original = out / 'original.pptx'
    edited = out / ('editable.pptx' if args.edit_chart else 'probe.pptx')
    shutil.copyfile(path, original)
    # Publish a marker-free copy only after reopening and verifying it.
    pending = out / 'candidate.tmp' if args.edit_chart else edited
    pages, edits, chart = inventory(original, pending, args.edit_chart)
    expected = copy.deepcopy(pages)
    for kind, (index, slot) in edits.items():
        expected[index][kind][slot] = MARK[kind]
    report['counts'] = dict(slides=len(pages), notes=sum(bool(p['notes']) for p in pages),
                            **{key:sum(len(p[key]) for p in pages) for key in ('texts','tables','cells','charts')})
    report['editTargets'] = {k:dict(page=i+1, position=slot+1, marker=MARK[k]) for k,(i,slot) in edits.items()}
    if chart:
        report['editTargets']['charts'] = chart
        page, position = expected[chart['page'] - 1], chart['position'] - 1
        page['charts'][position][chart['cell']] = Decimal(chart['after'])
        page['workbooks'][position] = None
        display = native['display_evidence'](page['chartLabels'][position], {chart['cell']: Decimal(chart['after'])})
        if 'displayWarning' in display:
            report['warnings'] = [display['displayWarning']]
    compare_native(pending, expected)
    report['nativeEdits'] = 'verified'
    report['chartData'] = 'xlsx-cache-verified' if chart else 'not-applicable'
    if args.edit_chart:
        require(digest(path) == report['inputSha256'] == digest(original), 'Original changed')
        pending.rename(edited)
        report.update(status='edited', editedSha256=digest(edited), output=edited.name)
        return
    report['probeSha256'] = digest(edited)
    if args.prepare_only:
        require(digest(path) == report['inputSha256'] == digest(original), 'Original changed')
        report['status'] = 'prepared'
        return
    if supplied:
        compare_native(args.powerpoint_edited, expected)
        report['renderCheck'] = 'checking'
        before, after = args.powerpoint_pdf, args.powerpoint_edited_pdf
        report['editedSha256'] = digest(args.powerpoint_edited)
    else:
        program = shutil.which('soffice') or shutil.which('libreoffice')
        require(program, 'LibreOffice required for local run')
        with tempfile.TemporaryDirectory() as work:
            profile = Path(work).resolve() / 'lo'
            version = subprocess.check_output([program, '-env:UserInstallation=' + profile.as_uri(), '--version'],
                                               timeout=30, text=True).strip()
            require('LibreOffice' in version, 'For other renderers supply the PowerPoint exports')
            report['renderer'] = version
            report['renderCheck'] = 'checking'
            convert(program, profile, out, 'pdf', original, edited)
            before, after = original.with_suffix('.pdf'), edited.with_suffix('.pdf')
    a = check_pdf(before, pages, edits, False, supplied)
    b = check_pdf(after, expected, edits, True, supplied)
    changed = [i+1 for i,(x,y) in enumerate(zip(a['pagePixels'], b['pagePixels'])) if x != y]
    report.update(before=a, after=b, changedPages=changed)
    planned = {i+1 for i,_ in edits.values()}
    if chart:
        planned.add(chart['page'])
    require(set(changed) == planned, 'Unexpected pages changed in render')
    with fitz.open(before) as base, fitz.open(after) as result:
        if chart:
            page = chart['page'] - 1
            count = changed_chart_pixels(base[page], result[page], chart['bounds'])
            report['changedChartPixels'] = count
            require(count >= 12, f'No visible chart change on slide {page+1}')
        for kind, (index, _) in edits.items():
            require(visible_marker(base[index], result[index], MARK[kind]),
                    f'No visible marker change for {kind} on slide {index + 1}')
    require(digest(path) == report['inputSha256'] == digest(original), 'Original changed')
    report['renderCheck'] = 'passed'
    if args.resave:
        report['resave'] = 'checking'
        with tempfile.TemporaryDirectory() as work:
            directory = Path(work).resolve()
            convert(program, directory / 'lo', directory, 'pptx', edited)
            saved = directory / edited.name
            report['resaveSha256'] = digest(saved)
            compare_native(saved, expected)
            report['resave'] = 'passed'
    if supplied:
        report['powerpoint'] = ('export-pair-verified' if a['powerpointMetadata'] and b['powerpointMetadata']
                                else 'export-pair-matched-app-unverified')
    report['status'] = 'passed'


def parse_chart(value):
    match = re.fullmatch(r'([1-9][0-9]*):([1-9][0-9]*):([A-Z]+[1-9][0-9]*)=(.+)', value)
    if not match:
        raise argparse.ArgumentTypeError('Expected SLIDE:CHART:CELL=VALUE, e.g. 2:1:B2=42')
    return int(match[1]), int(match[2]), match[3], match[4]


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('deck', type=Path)
    p.add_argument('--out', required=True, type=Path)
    p.add_argument('--prepare-only', action='store_true', help='Prepare edit targets for a manual PowerPoint round trip')
    p.add_argument('--edit-chart', type=parse_chart, metavar='SLIDE:CHART:CELL=VALUE',
                   help='Write a verified editable.pptx without test markers or a renderer save')
    p.add_argument('--resave', action='store_true', help='Also test a LibreOffice save-as on a disposable copy')
    for name in ['pdf', 'edited', 'edited-pdf']:
        p.add_argument('--powerpoint-' + name, type=Path)
    args = p.parse_args()
    supplied = [args.powerpoint_pdf, args.powerpoint_edited, args.powerpoint_edited_pdf]
    if args.edit_chart and (args.prepare_only or args.resave or any(supplied)):
        p.error('--edit-chart is a standalone edit, without rendering or other probes')
    if args.prepare_only and (args.resave or any(supplied)):
        p.error('--prepare-only takes no renderer or comparison options')
    if any(supplied) and (not all(supplied) or args.resave):
        p.error('Supply both PowerPoint PDFs and edited PPTX together, without --resave')
    try:
        args.out.mkdir(mode=0o700, parents=True)
    except OSError:
        p.error('Choose a fresh output directory')
    report = dict(schema=2, status='failed', renderCheck='not-run', powerpoint='pending', humanReview='pending', resave='not-run',
                  renderer='operator-supplied' if all(supplied) else 'pending')
    try:
        run(args, report)
    except Exception as e:
        report['error'] = str(e)
        if report['renderCheck'] == 'checking':
            report['renderCheck'] = 'failed'
        if report['resave'] == 'checking':
            report['resave'] = 'failed'
            report['resaveError'] = str(e)
            report['guidance'] = ('Keep the source PPTX. Use --edit-chart on the source to write a separate '
                                  'verified copy. The marked probe is for testing only.')
    result = json.dumps(report, ensure_ascii=False, indent=2)
    (args.out / 'report.json').write_text(result + '\n', encoding='utf-8')
    print(result)
    return int(report['status'] == 'failed')


if __name__ == '__main__':
    sys.exit(main())
