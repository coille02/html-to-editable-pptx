#!/usr/bin/env python3
"""Prepare page-by-page review of rendered slide decks. Requires PyMuPDF and, for PPTX, LibreOffice."""
import argparse
import hashlib
import json
from pathlib import Path
import runpy
import shutil
import struct
import sys
import tempfile
import unicodedata
from xml.etree import ElementTree
from zipfile import ZipFile

import fitz

convert = runpy.run_path(str(Path(__file__).with_name('office_render.py')))['convert']


def compact(s):
    return ''.join(unicodedata.normalize('NFKC', s).split())


def native_vectors(slide, width, height):
    if not width or not height:
        return []
    vectors = []
    # Native shapes paint in document order. A later opaque rectangle can
    # hide an SVG even if other visible paths remain in its box.
    for shape in slide.findall('./{*}cSld/{*}spTree/*'):
        kind = shape.tag.rsplit('}', 1)[-1]
        svg = kind == 'pic' and shape.find('.//{*}svgBlip') is not None
        if not svg and not (kind == 'sp' and vectors):
            continue
        props = shape.find('{*}spPr')
        meta = shape.find('./*/{*}cNvPr')
        if props is None or (meta is not None and meta.get('hidden') in ('1', 'true')):
            continue
        off = props.find('./{*}xfrm/{*}off')
        ext = props.find('./{*}xfrm/{*}ext')
        if off is None or ext is None:
            continue
        x, y = int(off.get('x')) / width, int(off.get('y')) / height
        box = fitz.Rect(x, y, x + int(ext.get('cx')) / width, y + int(ext.get('cy')) / height)
        if svg:
            vectors.append(box)
        elif (props.find('{*}prstGeom[@prst="rect"]') is not None and props.find('{*}xfrm').get('rot', '0') == '0'
              and props.find('{*}solidFill') is not None):
            alpha = props.find('./{*}solidFill/*/{*}alpha')
            if alpha is None or alpha.get('val') in ('100000', '100%'):
                vectors = [v for v in vectors if not box.contains(v)]
    return vectors


def native_runs(source):
    # Use presentation order rather than assuming slide1.xml appears first.
    from posixpath import normpath
    with ZipFile(source) as z:
        parts = {r.get('Id'): normpath('ppt/' + r.get('Target')).lstrip('/')
                 if not r.get('Target').startswith('/') else r.get('Target').lstrip('/')
                 for r in ElementTree.fromstring(z.read('ppt/_rels/presentation.xml.rels'))}
        pres = ElementTree.fromstring(z.read('ppt/presentation.xml'))
        size = pres.find('{*}sldSz')
        width, height = (int(size.get(k)) for k in ('cx', 'cy')) if size is not None else (0, 0)
        pages = []
        for ref in pres.findall('./{*}sldIdLst/{*}sldId'):
            xml = parts[next(v for k, v in ref.items() if k.endswith('}id'))]
            slide = ElementTree.fromstring(z.read(xml))
            if slide.get('show') not in ('0', 'false'):
                text = [compact(t.text) for t in slide.findall('.//{*}t') if t.text and t.text.strip()]
                pages.append((text, native_vectors(slide, width, height)))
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
        report.setdefault('conversions', {})[key] = convert(office, work, 'pdf', path)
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


def luminance(rgb):
    def channel(c):
        v = c / 255
        return v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4
    return sum(weight * channel(c) for weight,c in zip((.2126,.7152,.0722),rgb))


def typography(page, pix, spans):
    # Occupancy is the union of visible span bounds. Exclude headers and footers
    # from the coarser grid used to compare slide bodies.
    rect = page.rect
    grid = fitz.Matrix(160 / rect.width, 90 / rect.height)
    to_pixels = fitz.Matrix(pix.width / rect.width, pix.height / rect.height)
    occupied, contrasts = set(), []
    text_sizes, families = {}, set()
    lines = 0
    peak = focus = hidden = 0
    for s in spans:
        box = (fitz.Rect(s['bbox']) * page.rotation_matrix) & rect
        if box.is_empty:
            continue
        clip = box * to_pixels
        share, rgb = pix.color_topusage(clip=clip)
        # PDF text can be invisible or painted over. A single solid color in
        # the entire rendered box cannot substantiate contrast or text area.
        if share >= 1 or s.get('alpha') == 0:
            hidden += 1
            continue
        if box.y0 < rect.height * (650 / 720):
            size = round(s['size'] * 540 / rect.height, 2)
            characters = len(compact(s['text']))
            if characters:
                text_sizes[size] = text_sizes.get(size, 0) + characters
                families.add(s['font'])
                lines += 1
        peak = max(peak, s['size'])
        if (box.y0 + box.y1) / 2 < rect.height * (650 / 720):
            focus = max(focus, s['size'])
        cells = (box * grid).irect
        occupied.update((x,y) for x in range(cells.x0,cells.x1) for y in range(cells.y0,cells.y1))
        # Estimate the background only when one actual color dominates this region.
        if share < .55:
            colors = pix.color_count(colors=True,clip=clip)
            total = sum(colors.values())
            if total:
                share = sum(n for c,n in colors.items() if max(abs(a-b) for a,b in zip(rgb,c)) <= 10) / total
        if share >= .55 and len(rgb) == 3 and s.get('alpha', 255) == 255:
            bg = luminance(rgb)
            fg = luminance(s['color'].to_bytes(3, 'big'))
            contrasts.append((max(fg,bg)+.05)/(min(fg,bg)+.05))
    body = {(x//8,y//6) for x,y in occupied if 18 <= y < 81}
    return dict(pageText=dict(nonSpaceCharacters=sum(text_sizes.values()), spans=lines,
                              fonts=sorted(families), sizes=[dict(ptAtWideScreen=k, characters=v)
                                                           for k,v in sorted(text_sizes.items())]),
                textAreaPct=round(100*len(occupied)/(160*90),2),
                focusTypePct=round(100 * focus / rect.height, 2),
                peakTypePct=round(100 * peak / rect.height, 2), hiddenTextSpans=hidden,
                contrastSamples=len(contrasts), minContrast=round(min(contrasts),2) if contrasts else None,
                _body=body)


def visible_pictures(page):
    # A PDF may contain an image that contributes nothing to the final render.
    # Remove each image on a private page copy and compare its rendered region.
    rect = page.rect
    regions = {}
    for item in page.get_image_info():
        box = (fitz.Rect(item['bbox']) * page.rotation_matrix) & rect
        if .08 <= box.get_area() / rect.get_area() <= .65:
            regions[item['number']] = box
    if not regions:
        return
    scale = 1280 / max(rect.width, rect.height)
    matrix = fitz.Matrix(scale, scale)
    with fitz.open() as scratch:
        scratch.insert_pdf(page.parent, from_page=page.number, to_page=page.number)
        probe = scratch[0]
        by_image = {}
        for item in probe.get_image_info(xrefs=True):
            if item['number'] in regions:
                by_image.setdefault(item['xref'], []).append(regions[item['number']])
        for xref, boxes in by_image.items():
            if not xref or not hasattr(probe, 'delete_image'):
                # Inline images have no independently removable PDF object.
                for box in boxes:
                    if probe.get_pixmap(matrix=matrix, clip=box + (-1, -1, 1, 1)).color_count() > 1:
                        yield box
                continue
            before = [probe.get_pixmap(matrix=matrix, clip=b).digest for b in boxes]
            probe.delete_image(xref)
            for box, digest in zip(boxes, before):
                if probe.get_pixmap(matrix=matrix, clip=box).digest != digest:
                    yield box


def visible_vectors(page, vectors, pictures):
    # LibreOffice can expand a native SVG into PDF paths instead of an image XObject.
    if not vectors or not hasattr(fitz, 'PDF_REDACT_TEXT_NONE'):
        return
    for bounds in vectors:
        box = (fitz.Rect(bounds) * fitz.Matrix(page.rect.width, page.rect.height)) & page.rect
        if not .08 <= box.get_area() / page.rect.get_area() <= .65 or any(box.intersects(pic) for pic in pictures):
            continue
        with fitz.open() as scratch:
            scratch.insert_pdf(page.parent, from_page=page.number, to_page=page.number)
            probe = scratch[0]
            before = probe.get_pixmap(clip=box)
            if before.color_count() == 1 or not any(box.contains(d['rect']) for d in probe.get_drawings()):
                continue
            probe.add_redact_annot(box, fill=False, cross_out=False)
            probe.apply_redactions(images=fitz.PDF_REDACT_IMAGE_NONE, graphics=fitz.PDF_REDACT_LINE_ART_REMOVE_IF_COVERED,
                                   text=fitz.PDF_REDACT_TEXT_NONE)
            # Redaction also removes unrelated decorations inside the SVG bounds.
            after = probe.get_pixmap(clip=box)
            pixels = zip(struct.iter_unpack('3s', before.samples), struct.iter_unpack('3s', after.samples))
            if sum(a != b for a, b in pixels) >= .001 * before.width * before.height:
                yield box


def rendered_regions(page, spans, vectors):
    rect = page.rect
    boxes = [(fitz.Rect(s['bbox']) * page.rotation_matrix) & rect for s in spans if s.get('alpha', 255)]
    boxes = sorted((b for b in boxes if not b.is_empty), key=lambda b: b.y0)
    pictures = list(visible_pictures(page))
    pictures.extend(visible_vectors(page, vectors, pictures))
    for i, a in enumerate(boxes):
        for j in range(i + 1, len(boxes)):
            b = boxes[j]
            if b.y0 >= a.y1:
                break
            overlap = a & b
            if overlap.width > .35 * min(a.width, b.width) and overlap.height > .55 * min(a.height, b.height):
                return True, pictures, boxes
    return False, pictures, boxes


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
    vectors = []
    if source and n <= len(source):
        runs, vectors = source[n-1]
        missing = sum(run not in text for run in runs)
        if missing:
            warnings.append(issue(n, 'check-rendered-text', f'{key} has {missing} unmatched text run(s), check clipping and extraction order'))
    if any(not (rect + (-2, -2, 2, 2)).contains(fitz.Rect(s['bbox']) * page.rotation_matrix) for s in spans):
        warnings.append(issue(n, 'text-edge', key + ' has text bounds outside the page'))
    area = pix.width * pix.height
    metrics = typography(page,pix,spans)
    overlap, pictures, boxes = rendered_regions(page, spans, vectors)
    if key == 'candidate' and overlap:
        warnings.append(issue(n, 'rendered-text-overlap', 'Text regions overlap in the exported page. Inspect line breaks and font substitution.'))
    metrics['visibleCharacters'] = len(text)
    metrics['separatePictures'] = len(pictures)
    metrics['pictureTextOverlap'] = any((pic & b).get_area() > .15 * b.get_area() for pic in pictures for b in boxes)
    if len(colors) == 1:
        warnings.append(issue(n,'blank-render',f'{key} renders as one solid color. Check hidden or covered content.'))
    elif metrics['hiddenTextSpans']:
        warnings.append(issue(n,'hidden-text',f"{key} has {metrics['hiddenTextSpans']} transparent or uniformly covered text region(s)."))
    if key == 'candidate' and metrics['minContrast'] is not None and metrics['minContrast'] < 3:
        warnings.append(issue(n,'low-text-contrast',
                              f"Estimated contrast {metrics['minContrast']}:1. Inspect foreground and background."))
    return dict(image=image, imageSha256=hashlib.sha256((out/image).read_bytes()).hexdigest(),
                darkPct=round(100 * dark / area, 2), yellowPct=round(100 * yellow / area, 2),
                blankRender=len(colors) == 1, aspect=round(rect.width / rect.height, 4), **metrics)


def review_storyboard(report, path):
    slides, warnings = report['slides'], report['warnings']
    catalog, plan = {}, [{} for slide in slides]
    if path:
        try:
            storyboard = json.loads(path.read_text(encoding='utf-8'))
            data = storyboard['slides']
            if not isinstance(data,list) or len(data) != len(slides) or not all(
                    isinstance(s,dict) and s.get('page',i)==i for i,s in enumerate(data,1)):
                raise ValueError()
            plan = data
            story = storyboard.get('story',{})
            if isinstance(story,dict) and story:
                report['story']=story
                for finding in story['issues']:
                    warnings.append(issue(finding['page'],finding['code'],finding['detail']))
        except (OSError,ValueError,KeyError,TypeError):
            warnings.append(issue(0,'storyboard-unavailable','Verify the storyboard and its page order.'))
    try:
        catalog = json.loads(Path(__file__).with_name('design-benchmarks.json').read_text(encoding='utf-8'))['pages']
        if not isinstance(catalog,dict):
            catalog = {}
    except (OSError,ValueError,KeyError,TypeError):
        if any('referencePage' in s for s in plan):
            warnings.append(issue(0,'reference-unavailable','No local reference metrics. Compare the deck manually.'))
    layouts, pairs, last_body, rendered = [], [], set(), {}
    longest = run = matched = similar = 0
    previous = None
    for slide,s in zip(slides,plan):
        n, candidate = slide['page'], slide['candidate']
        if s.get('kind') == 'cover':
            if candidate.get('visibleCharacters', 0) > 72:
                warnings.append(issue(n, 'cover-density', 'Move supporting copy to the next page.'))
            image = s.get('image')
            expected = not image.get('skipped') if isinstance(image, dict) else bool(image)
            if s.get('layout') == 'art-cover' or expected:
                if not candidate.get('separatePictures'):
                    warnings.append(issue(n, 'cover-picture-missing', 'Verify the independent cover illustration in the exported file.'))
                elif candidate.get('pictureTextOverlap'):
                    warnings.append(issue(n, 'cover-picture-overlap', 'Keep the title outside the illustration in the exported file.'))
        elif n == 1 and s.get('kind') == 'lead' and candidate.get('visibleCharacters', 0) > 110:
            warnings.append(issue(n, 'opening-density', 'Consider a separate cover and a shorter summary.'))
        layout = s.get('layout') if isinstance(s.get('layout'),str) else None
        # The catalog layout supplies comparison metrics. The rendered
        # composition determines whether pages actually repeat.
        actual = s.get('composition') if isinstance(s.get('composition'), str) and s['composition'] else layout
        if layout:
            layouts.append(actual)
        run = run+1 if actual and actual == previous else int(bool(actual))
        previous = actual
        longest = max(longest,run)
        if run == 3:
            warnings.append(issue(n,'repeated-layout', f'Pages {n-2}–{n} use {actual}. Check intentional continuity.'))
        body = candidate.pop('_body')
        if slide['baseline']:
            slide['baseline'].pop('_body')
        if len(body) >= 8 and len(body & last_body) >= .8 * len(body | last_body):
            pairs.append([n-1,n])
            similar += 1
            if similar == 2:
                warnings.append(issue(n,'repeated-body', f'Pages {n-2}–{n} repeat the same text regions.'))
        else:
            similar = 0
        last_body = body
        # Track exact renders throughout the deck, including alternating pages
        # and image-only slides. Link successive occurrences in linear space.
        digest = candidate.get('imageSha256')
        if digest:
            group = rendered.setdefault(digest, [])
            if group:
                pair = [group[-1], n]
                if not pairs or pairs[-1] != pair:
                    pairs.append(pair)
                warnings.append(issue(n,'duplicate-page',f'The render repeats page {group[0]}. Check the intended sequence.'))
            group.append(n)
        slide['reference'] = None
        ref = s.get('referencePage')
        if ref is None or not catalog or candidate['blankRender']:
            continue
        item = catalog.get(str(ref)) if type(ref) is int else None
        if not isinstance(item,dict) or layout != item.get('layout') or not all(
                isinstance(item.get(k),(int,float)) for k in ('textAreaPct','peakTypePct')):
            warnings.append(issue(n,'reference-mismatch','Verify the catalog page for this layout.'))
            continue
        matched += 1
        slide['reference'] = dict(page=ref,layout=layout,metrics={k:v for k,v in item.items() if k!='layout'})
        minimum = round(.65 * item['peakTypePct'], 4)
        measured = candidate['focusTypePct']
        slide['reference']['focus'] = dict(measuredPct=measured, minimumPct=minimum)
        if measured < minimum:
            warnings.append(issue(n, 'reference-focus',
                                  f'Largest non-footer text is {measured}% of page height. '
                                  f'Expected at least {minimum}% based on reference page {ref}.'))
        area, typical = candidate['textAreaPct'], item['textAreaPct']
        if area > max(typical * 1.8, typical + 12) or area < min(typical * .35, typical - 8):
            warnings.append(issue(n,'reference-density',f'Text covers {area}% of the page vs {typical}% on reference page {ref}.'))
        contrast, reference = candidate['minContrast'], item.get('minContrast')
        if contrast is not None and isinstance(reference,(int,float)) and 3 <= contrast < min(4.5,reference/2):
            warnings.append(issue(n,'reference-contrast',f'Estimated minimum contrast {contrast}:1 vs {reference}:1 on reference page {ref}.'))
    report['references'] = dict(availablePages=len(catalog),matchedPages=matched)
    report['diversity'] = dict(pages=len(slides),plannedPages=len(layouts),distinctLayouts=len(set(layouts)),
                               duplicatePageGroups=[g for g in rendered.values() if len(g)>1],
                               longestLayoutRun=longest,similarPagePairs=pairs)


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
    review_storyboard(report,args.storyboard)
    facts = args.candidate.with_name('facts-report.json')
    evidence = None
    if facts.is_file() and args.candidate.suffix.lower() == '.pptx':
        raw = facts.read_bytes()
        evidence = json.loads(raw)
        if evidence['pptxSha256'] != report['candidate']['sha256']:
            raise ValueError('Source report belongs to a different PPTX.')
        report['factsSha256'] = hashlib.sha256(raw).hexdigest()
    (out / 'report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    draft = dict(reportSha256=hashlib.sha256((out/'report.json').read_bytes()).hexdigest(),
                 slides=[dict(page=p['page'], verdict='pending', reason='') for p in report['slides']],
                 warnings=[dict(page=w['page'], code=w['code'], resolution='') for w in warns],
                 verdict='pending', rationale='')
    if evidence:
        draft['content'] = dict(verdict='pending', rationale='', checks=[
            dict(issue=w,resolution='') for w in evidence['warnings']+evidence.get('editorial',[])])
    (out / 'review.json').write_text(json.dumps(draft, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f"{out / 'report.json'} — {len(current)} pages, {len(warns)} warnings, {len(report['errors'])} errors. Visual review pending.")
    return int(bool(report['errors']))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('candidate', type=Path)
    parser.add_argument('--baseline', type=Path)
    parser.add_argument('--storyboard', type=Path, help='Optional layout and reference-page map for this deck')
    parser.add_argument('--out', type=Path, required=True, help='New directory for PNGs and report.json')
    parser.add_argument('--charcoal', action='store_true', help='Flag loss of yellow emphasis or light/dark pacing for charcoal decks')
    try:
        sys.exit(prepare(parser.parse_args()))
    except Exception as exc:
        sys.exit('Design review could not run: ' + str(exc))
