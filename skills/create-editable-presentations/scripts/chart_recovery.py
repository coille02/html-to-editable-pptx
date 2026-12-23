"""Rebuild missing chart links on a copy of a resaved deck using its current numeric caches."""
import copy
from io import BytesIO
from pathlib import Path
import re
import runpy
from xml.dom import minidom
from xml.etree import ElementTree as ET
from zipfile import ZipFile

native = runpy.run_path(str(Path(__file__).with_name('native-evidence.py')))
NS, RID, xml, require, one = [native[k] for k in ('NS', 'RID', 'xml', 'require', 'one')]


def copy_parts(source, output, changes):
    with ZipFile(output, 'x') as dest:
        for info in source.infolist():
            data = changes.get(info.filename)
            if data is None:
                data = source.read(info)
            elif isinstance(data, ET.Element):
                data = ET.tostring(data, encoding='utf-8')
            dest.writestr(copy.copy(info), data)
        for name in sorted(changes.keys() - set(source.namelist())):
            dest.writestr(name, changes[name])


def excel_number(text, ref):
    number = native['number'](text, ref)
    require(not number or (-307 <= number.adjusted() <= 307 and len(number.as_tuple().digits) <= 15),
            'Use at most 15 significant digits within the Excel numeric range')
    return number


def write_values(deck, part, book, data, updates, changes):
    if not updates:
        changes[part], changes[book] = deck.read(part), data
        return
    chart = minidom.parseString(deck.read(part))
    for i, series in enumerate(chart.getElementsByTagNameNS(NS['c'], 'ser')):
        values = series.getElementsByTagNameNS(NS['c'], 'val')[0]
        for j, point in enumerate(values.getElementsByTagNameNS(NS['c'], 'pt')):
            ref = native['column'](i + 2) + str(j + 2)
            if ref in updates:
                point.getElementsByTagNameNS(NS['c'], 'v')[0].firstChild.data = str(updates[ref])
    changes[part] = chart.toxml(encoding='utf-8')
    sheet = 'xl/worksheets/sheet1.xml'
    output = BytesIO()
    with ZipFile(BytesIO(data)) as wb:
        worksheet = minidom.parseString(wb.read(sheet))
        for cell in worksheet.getElementsByTagNameNS(NS['x'], 'c'):
            ref = cell.getAttribute('r')
            if ref in updates:
                cell.getElementsByTagNameNS(NS['x'], 'v')[0].firstChild.data = str(updates[ref])
        copy_parts(wb, output, {sheet: worksheet.toxml(encoding='utf-8')})
    changes[book] = output.getvalue()


def checked_links(deck, owner):
    rels = native['relationships'](deck, owner)
    ids = [r.get('Id', '') for r in rels]
    require(all(i and not re.search(r'\s', i) for i in ids) and len(set(ids)) == len(ids),
            f'Ambiguous relationship IDs for {owner}')
    return rels


def chart_parts(deck):
    require(len(deck.namelist()) == len(set(deck.namelist())), 'Duplicate package entries')
    pres = 'ppt/presentation.xml'
    slides = xml(deck, pres).findall('p:sldIdLst/p:sldId', NS)
    rels = checked_links(deck, pres)
    parts = {}
    for page, slide in enumerate(slides, 1):
        name = native['target'](rels, 'slide', r'slides/slide[0-9]+\.xml', slide.attrib[RID])
        path = 'ppt/slides/' + name
        slide_rels = checked_links(deck, path)
        for slot, obj in enumerate(xml(deck, path).findall('.//c:chart', NS), 1):
            filename = native['target'](slide_rels, 'chart',
                                        r'(?:/ppt|\.\.)/charts/chart[0-9]+\.xml', obj.attrib[RID])
            parts[page, slot] = 'ppt/charts/' + filename
    found = {p for p in deck.namelist() if re.fullmatch(r'ppt/charts/chart[0-9]+\.xml', p)}
    require(parts and len(parts) == len(found) and set(parts.values()) == found, 'Missing or shared chart')
    return len(slides), parts


def read_cache(chart):
    plot = one(chart, 'c:chart/c:plotArea')
    groups = [group for group in plot if group.findall('c:ser', NS)]
    require(len(groups) == 1, 'Unsupported combination chart')
    group = groups[0]
    identity = [group.tag]
    for field in ('barDir', 'grouping'):
        identity.append(tuple(node.get('val') for node in group.findall('c:' + field, NS)))
    values, formulas, local = {}, [], []
    for i, series in enumerate(group.findall('c:ser', NS)):
        for field in ('idx', 'order'):
            require(one(series, 'c:' + field).get('val') == str(i), 'Reordered series')
        for field, kind in [('tx', 'str'), ('cat', 'str'), ('val', 'num')]:
            source = one(series, 'c:' + field)
            require(len(source) == 1, 'Ambiguous chart data')
            formulas.append(one(source, f'c:{kind}Ref/c:f').text)
            local.append({'tx': f'label {i}', 'cat': 'categories', 'val': str(i)}[field])
            cache = one(source, f'c:{kind}Ref/c:{kind}Cache')
            points = cache.findall('c:pt', NS)
            require(points and one(cache, 'c:ptCount').get('val') == str(len(points)),
                    'Incomplete chart data')
            labels = []
            for j, point in enumerate(points):
                require(point.get('idx') == str(j), 'Missing or reordered chart points')
                text = one(point, 'c:v').text or ''
                if kind == 'num':
                    ref = native['column'](i + 2) + str(j + 2)
                    values[ref] = excel_number(text, ref)
                else:
                    labels.append(text)
            if labels:
                identity.append(tuple(labels))
    return tuple(identity), values, formulas, local


def recover(original, saved, pending):
    changes, expected, report = {}, {}, []
    with ZipFile(original) as source, ZipFile(saved) as deck:
        pages, template = chart_parts(source)
        count, current = chart_parts(deck)
        require(pages == count and template.keys() == current.keys(), 'Changed slide or chart positions')
        require(not any(p.lower().endswith('.xlsx') for p in deck.namelist()), 'Saved deck still has workbooks')
        namespace = 'http://schemas.openxmlformats.org/package/2006/content-types'
        ET.register_namespace('', namespace)
        types = xml(deck, '[Content_Types].xml')
        require(types.tag == '{' + namespace + '}Types', 'Missing package type declarations')
        identities = set()
        for (page, slot), part in current.items():
            base = template[page, slot]
            require(part == base, 'Changed chart part order')
            _, book, data, cells, fmt = native['read_chart'](source, Path(base).name)
            require(book not in changes, 'Shared workbook')
            chart = xml(deck, part)
            require(not chart.findall('c:externalData', NS), 'Saved chart still has a data link')
            if fmt:
                formats = {node.get('formatCode') for node in chart.findall('.//c:dLbls//c:numFmt', NS)}
                escaped = re.sub(r'"([^"])"$', lambda m: '\\' + m[1], fmt)
                require(formats and formats <= {fmt, escaped}, f'Changed chart label format at {part}')
            key, numbers, formulas, local = read_cache(chart)
            old_key, before, original_formulas, _ = read_cache(xml(source, base))
            require(formulas == local or formulas == original_formulas, f'Changed chart references at {part}')
            require(key == old_key and numbers.keys() == before.keys(), f'Chart structure changed at {part}')
            require((page, key) not in identities, 'Ambiguous matching charts')
            identities.add((page, key))
            updates = {ref: v for ref, v in numbers.items() if v != before[ref]}
            expected[part] = {**cells, **updates}
            write_values(source, part, book, data, updates, changes)
            rels = 'ppt/charts/_rels/' + Path(part).name + '.rels'
            require(len(native['relationships'](source, part)) == 1, 'Unexpected source chart links')
            changes[rels] = source.read(rels)
            mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            overrides = [node for node in types if node.get('PartName') == '/' + book]
            require(len(overrides) <= 1 and all(node.get('ContentType') == mime for node in overrides),
                    'Workbook content type conflict')
            if not overrides:
                ET.SubElement(types, '{' + namespace + '}Override', PartName='/' + book, ContentType=mime)
            report.append(dict(page=page, position=slot, chartPart=part, workbookPart=book,
                               changes={k:dict(before=str(cells[k]), after=str(v)) for k,v in updates.items()},
                               **native['display_evidence'](fmt, updates)))
        changes['[Content_Types].xml'] = types
        copy_parts(deck, pending, changes)
    with ZipFile(pending) as result:
        require(chart_parts(result) == (count, current), 'Changed chart links')
        for part, cells in expected.items():
            verified = native['read_chart'](result, Path(part).name)
            require(verified[3] == cells, f'Workbook verification failed at {part}')
    return report
