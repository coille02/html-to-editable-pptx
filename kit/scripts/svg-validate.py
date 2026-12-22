"""Read an untrusted SVG on stdin. Emit only a bounded, static drawing."""

import math
import re
import sys
import xml.etree.ElementTree as ET

NS = "{http://www.w3.org/2000/svg}"
SHAPES = {"path", "rect", "circle", "ellipse", "polygon", "polyline", "line"}
GRADIENTS = {"linearGradient", "radialGradient"}
TAGS = SHAPES | GRADIENTS | {"g", "defs", "stop", "filter", "feGaussianBlur"}
GEOMETRY = {
    "viewBox", "width", "height", "rx", "ry", "cx", "cy", "r", "x", "y", "x1", "x2", "y1", "y2", "fx", "fy", "fr",
    "d", "points", "transform", "opacity", "fill-rule", "fill-opacity", "stroke-opacity", "stroke-width", "stroke-linecap",
    "stroke-linejoin", "stroke-miterlimit", "stroke-dasharray", "stroke-dashoffset", "offset", "stop-opacity",
    "gradientTransform", "gradientUnits",
}
NUMBER = re.compile(r"[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?")
PAINT = re.compile(r"(?:#[0-9a-fA-F]{3,8}|[a-zA-Z]+|rgba?\([\d., %]+\))")
REF = re.compile(r"url\(#([A-Za-z_][\w.-]{0,63})\)")


def require(ok):
    if not ok:
        raise ValueError("Unsupported SVG")


def drawing(source):
    require(len(source) <= 128 * 1024 and "<!" not in source.replace("<!--", "") and "<?" not in source)
    root = ET.fromstring(source)
    require(root.tag == NS + "svg")
    box = [float(v) for v in re.split(r"[\s,]+", root.get("viewBox", "").strip())]
    require(len(box) == 4 and all(math.isfinite(v) for v in box))
    require(min(box[2:]) >= 1 and max(box[2:]) <= 2 * min(box[2:]))
    ids, refs = {}, []
    total = blurs = 0
    stack = [(root, 1)]
    while stack:
        node, depth = stack.pop()
        total += 1
        require(total <= 400 and depth <= 16 and node.tag.startswith(NS))
        tag = node.tag[len(NS):]
        require((node is root or tag in TAGS) and not (node.text or "").strip() and not (node.tail or "").strip())
        if tag == "filter":
            require(len(node) == 1 and node[0].tag == NS + "feGaussianBlur")
        if tag == "feGaussianBlur":
            require(len(node) == 0 and node.get("in", "SourceGraphic") == "SourceGraphic")
            require(0 <= float(node.get("stdDeviation", "0")) <= 12)
        for name, value in node.attrib.items():
            if name == "id":
                require(re.fullmatch(r"[A-Za-z_][\w.-]{0,63}", value) and value not in ids)
                ids[value] = tag
            elif name in ("fill", "stroke", "stop-color", "filter"):
                ref = REF.fullmatch(value)
                if name == "filter":
                    blurs += 1
                    require(tag in SHAPES and ref and blurs <= 4)
                    refs.append((ref[1], {"filter"}))
                elif ref:
                    require(tag in SHAPES | {"g", "svg"} and name != "stop-color")
                    refs.append((ref[1], GRADIENTS))
                else:
                    require(PAINT.fullmatch(value))
            elif tag == "feGaussianBlur" and name in ("in", "stdDeviation"):
                continue
            else:
                require(name in GEOMETRY and re.fullmatch(r"[a-zA-Z0-9.,%+()\s-]+", value) and "url" not in value.lower())
                require(all(abs(float(v)) <= 100000 for v in NUMBER.findall(value)))
                if tag == "filter":
                    require(name in {"x", "y", "width", "height"} and value.endswith("%") and abs(float(value[:-1])) <= 200)
        stack.extend((child, depth + 1) for child in node)
    require(all(ids.get(key) in allowed for key, allowed in refs))
    root.set("width", "1024")
    root.set("height", "1024")
    ET.register_namespace("", NS[1:-1])
    return ET.tostring(root, encoding="utf-8")


if __name__ == "__main__":
    try:
        sys.stdout.buffer.write(drawing(sys.stdin.buffer.read(128 * 1024 + 1).decode("utf-8")))
    except (ET.ParseError, ValueError, OverflowError):
        sys.exit(1)
