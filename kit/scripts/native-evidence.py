"""Read this exporter's finalized OOXML directly, independently of HTML and the manifest."""
from decimal import Decimal
from io import BytesIO
import json
import math
import posixpath
import re
import sys
from xml.etree import ElementTree as ET
from zipfile import BadZipFile, ZipFile

BASE = "http://schemas.openxmlformats.org/"
NS = {"p": BASE + "presentationml/2006/main", "a": BASE + "drawingml/2006/main",
      "c": BASE + "drawingml/2006/chart", "x": BASE + "spreadsheetml/2006/main",
      "r": BASE + "officeDocument/2006/relationships"}
RID = "{" + NS["r"] + "}id"


def require(ok, message):
    if not ok:
        raise ValueError(message)


def one(node, path):
    matches = node.findall(path, NS)
    require(len(matches) == 1, f"Expected one {path}, found {len(matches)}")
    return matches[0]


def xml(package, part):
    data = package.read(part).decode("utf-8-sig")
    require("<!DOCTYPE" not in data, f"Unsupported document type in {part}")
    try:
        return ET.fromstring(data)
    except ET.ParseError as exc:
        raise ValueError(f"Invalid XML in {part}: {exc}") from exc


def relationships(package, owner):
    directory, filename = posixpath.split(owner)
    return xml(package, f"{directory}/_rels/{filename}.rels")


def target(rels, kind, pattern, rid=None):
    # Match only the exporter's package-internal names. Never follow a URI,
    # open a relationship target on disk, or evaluate a workbook formula.
    links = [r for r in rels if r.get("Type") == NS["r"] + "/" + kind
             and (rid is None or r.get("Id") == rid)]
    require(len(links) == 1, f"Expected one {kind} relationship ({rid})")
    link = links[0]
    name = link.get("Target", "")
    require(link.get("TargetMode", "Internal") == "Internal" and re.fullmatch(pattern, name),
            f"Unexpected or external {kind} target {name!r}")
    return posixpath.basename(name)


def number(value, where):
    require(re.fullmatch(r"[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?", value)
            and math.isfinite(float(value)), f"Invalid numeric data at {where}: {value!r}")
    return Decimal(value)


def workbook_cells(book):
    sheet = one(xml(book, "xl/workbook.xml"), "x:sheets/x:sheet")
    require(sheet.get("name") == "Sheet1", "Expected the embedded worksheet Sheet1")
    rels = relationships(book, "xl/workbook.xml")
    target(rels, "worksheet", r"worksheets/sheet1\.xml", sheet.attrib[RID])
    target(rels, "sharedStrings", r"sharedStrings\.xml")
    strings = ["".join(t.text or "" for t in item.findall(".//x:t", NS))
               for item in xml(book, "xl/sharedStrings.xml").findall("x:si", NS)]
    rows = one(xml(book, "xl/worksheets/sheet1.xml"), "x:sheetData")
    cells = {}
    for i, row in enumerate(rows.findall("x:row", NS), 1):
        require(row.get("r") == str(i), f"Missing or reordered XLSX row {i}")
        for cell in row.findall("x:c", NS):
            ref = cell.get("r", "")
            require(re.fullmatch(r"[A-Z]+" + str(i), ref) and ref not in cells,
                    f"Invalid or duplicate XLSX cell {ref} in row {i}")
            require(cell.find("x:f", NS) is None, f"Expected a literal XLSX value at {ref}")
            value = one(cell, "x:v").text or ""
            if cell.get("t") == "s":
                require(value.isdecimal() and int(value) < len(strings), f"Invalid shared string at {ref}")
                cells[ref] = strings[int(value)]
            else:
                require(cell.get("t", "n") == "n", f"Unsupported XLSX type at {ref}")
                cells[ref] = number(value, "XLSX " + ref)
    return cells


def column(n):
    name = ""
    while n:
        n, digit = divmod(n - 1, 26)
        name = chr(65 + digit) + name
    return name


def cached(series, field, col, cells):
    """Check a title cell or a contiguous category/value column, with no skipped points."""
    kind = "num" if field == "val" else "str"
    # Before normalizeChartBooks, PptxGenJS wraps even a single level in c:lvl.
    if field == "cat" and series.find("c:cat/c:multiLvlStrRef", NS) is not None:
        kind = "multiLvlStr"
    ref = one(series, f"c:{field}/c:{kind}Ref")
    cache = one(ref, f"c:{kind}Cache")
    level = one(cache, "c:lvl") if kind == "multiLvlStr" else cache
    points = level.findall("c:pt", NS)
    n = len(points)
    require(n and one(cache, "c:ptCount").get("val") == str(n), f"Missing chart {field} cache points")
    if field == "tx":
        require(n == 1, "Expected one cached series name")
        formula = f"Sheet1!${col}$1"
    else:
        formula = f"Sheet1!${col}$2:${col}${n + 1}"
    require(one(ref, "c:f").text == formula, f"Expected chart {field} reference {formula}")
    values = []
    for idx, point in enumerate(points):
        cell = col + str(idx + (1 if field == "tx" else 2))
        require(point.get("idx") == str(idx), f"Wrong chart point index for {cell}")
        value = one(point, "c:v").text or ""
        if kind == "num":
            value = number(value, "chart " + cell)
        require(cell in cells and value == cells[cell],
                f"Chart {field} cache differs from embedded XLSX cell {cell}: {value!r} vs {cells.get(cell)!r}")
        values.append(float(value) if kind == "num" else value)
    return values


def display_format(chart, series):
    """Only trust the exporter's explicit, matching labels on a bar or line plot and every series."""
    plots = [p for kind in ("barChart", "lineChart")
             for p in chart.findall("c:chart/c:plotArea/c:" + kind, NS)]
    if len(plots) != 1 or len(plots[0].findall("c:ser", NS)) != len(series):
        return None
    formats = set()
    for owner in [plots[0], *plots[0].findall("c:ser", NS)]:
        groups = owner.findall("c:dLbls", NS)
        if len(groups) != 1:
            return None
        labels = groups[0]
        shown = labels.findall("c:showVal", NS)
        fmt = labels.findall("c:numFmt", NS)
        if (len(shown) != 1 or shown[0].get("val") not in ("1", "true")
                or len(fmt) != 1 or fmt[0].get("sourceLinked") not in ("0", "false")
                or any(labels.find(path, NS) is not None for path in (
                    "c:dLbl", "c:delete", "c:extLst", "c:txPr//a:noFill", "c:txPr//a:alpha"))
                or any(n.get("val") not in ("0", "false") for n in labels.findall("c:showPercent", NS))):
            return None
        formats.add(fmt[0].get("formatCode", ""))
    return formats.pop() if len(formats) == 1 else None


def display_evidence(fmt, cells):
    # Compare the Excel decimals before conversion to floats. A % label
    # shifts the decimal point two places, a quoted unit does not.
    sections = (fmt or "").split(";")
    # Support a negative section with the same scale and precision as the
    # positive one. Never infer percentage scaling from one branch alone.
    if len(sections) > 1:
        sections[1] = re.sub(r'^(?:\[(?:Red|Green|Blue|Black|White|Cyan|Magenta|Yellow)\])?-', '', sections[1], flags=re.I)
        if len(sections) > 3 or len(set(sections)) != 1:
            require("%" not in fmt, "Mixed or unsupported percentage label sections")
            return {}
    match = re.fullmatch(r'(?:#,##)?0(?:\.([0#]{1,6}))?(?: ?(%)|" ?(ms|s|h|초|분|시간|건|개|대|회|명|[억만] ?원|원|MB|GB|TB)")?', sections[0])
    if not match:
        require("%" not in re.sub(r'"[^"]*"|\\.', "", sections[0]), "Unsupported percentage label format")
        return {}
    digits = len(match[1] or "")
    precision = digits + (2 if match[2] == "%" else 0)
    result = {}
    if match[3]:
        result["unit"] = match[3]
        if digits:
            result["decimalPlaces"] = digits
    for ref, value in cells.items():
        if isinstance(value, Decimal) and value.normalize().as_tuple().exponent < -precision:
            result["displayWarning"] = f"{ref} ({value}) is rounded by chart label format {fmt}."
            break
    return result


def read_chart(deck, filename):
    """Return presentation evidence plus the same checked workbook for Office edits."""
    part = "ppt/charts/" + filename
    chart = xml(deck, part)
    rid = one(chart, "c:externalData").attrib[RID]
    bookname = target(relationships(deck, part), "package",
                      r"\.\./embeddings/Microsoft_Excel_Worksheet[0-9]+\.xlsx", rid)
    path = "ppt/embeddings/" + bookname
    data = deck.read(path)
    with ZipFile(BytesIO(data)) as book:
        cells = workbook_cells(book)
    labels, series = [], []
    for i, item in enumerate(chart.findall("c:chart/c:plotArea/*/c:ser", NS)):
        for field in ("idx", "order"):
            require(one(item, "c:" + field).get("val") == str(i), f"Wrong series {field} at index {i}")
        col = column(i + 2)
        name, = cached(item, "tx", col, cells)
        categories = cached(item, "cat", "A", cells)
        values = cached(item, "val", col, cells)
        require(len(values) == len(categories) and (not i or categories == labels),
                f"Category and numeric row mismatch for series {name!r}")
        labels = categories
        series.append(dict(name=name, values=values))
    require(series, "Expected native chart series")
    require(cells.get("A1") == "" and len(cells) == (len(labels) + 1) * (len(series) + 1),
            "Unexpected XLSX cells outside the chart grid or invalid A1 header")
    fmt = display_format(chart, series)
    formats = [node.get("formatCode", "") for node in chart.findall(".//c:dLbls/c:numFmt", NS)]
    # Quoted and escaped '%' signs are literal suffixes, not a scaling instruction.
    percent = any("%" in re.sub(r'"[^"]*"|\\.', "", code) for code in formats)
    require(not percent or fmt, "Hidden or inconsistent chart percentage labels")
    result = dict(labels=labels, series=series, percent=percent, **display_evidence(fmt, cells))
    return result, path, data, cells, fmt


def text(body):
    if body is None:
        return ""
    parts = {"{" + NS["a"] + "}br": "\n", "{" + NS["a"] + "}t": ""}
    return "\n".join("".join(parts[node.tag] or node.text or "" for node in para.iter()
                            if node.tag in parts) for para in body.findall("a:p", NS))


def shapes(tree):
    for item in tree:
        props = item.find("*/p:cNvPr", NS)
        if props is not None and props.get("hidden") in ("1", "true"):
            continue
        if item.tag == "{" + NS["p"] + "}grpSp":
            yield from shapes(item)
        elif item.tag in ("{" + NS["p"] + "}sp", "{" + NS["p"] + "}graphicFrame"):
            yield item


def read_slide(deck, page):
    part = f"ppt/slides/slide{page}.xml"
    rels = relationships(deck, part)
    slide = xml(deck, part)
    require(slide.get("show") not in ("0", "false"), "Cannot verify a hidden slide")
    texts, tables, charts, fills = [], [], [], []
    for shape in shapes(one(slide, "p:cSld/p:spTree")):
        content = text(shape.find("p:txBody", NS))
        if content.strip():
            texts.append(content)
        for table in shape.findall(".//a:tbl", NS):
            fills.append([[next((c.get("val", "").upper() for c in cell.findall("a:tcPr/a:solidFill/a:srgbClr", NS)), "")
                           for cell in row.findall("a:tc", NS)] for row in table.findall("a:tr", NS)])
            tables.append([[text(cell.find("a:txBody", NS)) for cell in row.findall("a:tc", NS)]
                           for row in table.findall("a:tr", NS)])
        for chart in shape.findall(".//c:chart", NS):
            filename = target(rels, "chart", r"(?:/ppt|\.\.)/charts/chart[0-9]+\.xml", chart.attrib[RID])
            try:
                charts.append(read_chart(deck, filename)[0])
            except (BadZipFile, KeyError, ValueError) as exc:
                raise ValueError(f"{filename}: {exc}") from exc
    target(rels, "notesSlide", rf"\.\./notesSlides/notesSlide{page}\.xml")
    notes = xml(deck, f"ppt/notesSlides/notesSlide{page}.xml")
    bodies = [s for s in shapes(one(notes, "p:cSld/p:spTree"))
              if s.find('.//p:ph[@type="body"]', NS) is not None]
    require(len(bodies) == 1, "Expected one visible speaker notes body")
    return dict(page=page, texts=texts, tables=tables, tableFills=fills, charts=charts, notes=text(one(bodies[0], "p:txBody")))


def read_deck(path):
    with ZipFile(path) as deck:
        rels = relationships(deck, "ppt/presentation.xml")
        slides = xml(deck, "ppt/presentation.xml").findall("p:sldIdLst/p:sldId", NS)
        require(slides, "Expected at least one slide")
        result = []
        for page, slide in enumerate(slides, 1):
            try:
                target(rels, "slide", rf"slides/slide{page}\.xml", slide.attrib[RID])
                result.append(read_slide(deck, page))
            except (BadZipFile, KeyError, ValueError) as exc:
                raise ValueError(f"Slide {page}: {exc}") from exc
        return result


if __name__ == "__main__":
    try:
        json.dump(read_deck(sys.argv[1]), sys.stdout, allow_nan=False)
    except (BadZipFile, KeyError, OSError, ValueError) as error:
        sys.exit(f"Native evidence check failed: {error}")
