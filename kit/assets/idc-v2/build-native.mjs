// Rebuild this fixed 11-page sample from the native PowerPoint template and layout data.
// All geometry in layout.json uses the original 1280 × 720 canvas. Panels sit behind
// their labels, and connector edges deliberately touch at junctions.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { strict as assert } from 'node:assert';
import {existsSync} from 'node:fs';
import {prepareDesignReview} from '../../scripts/design-review.mjs';
import JSZip from 'jszip';

const json = async name => JSON.parse(await readFile(new URL(name, import.meta.url), 'utf8'));
const slides = await json('layout.json');
const parts = await json('native-shell.json');
const dir = new URL('../../dist/idc-v2/', import.meta.url);
const output = new URL('IDC-Operations-v2.pptx', dir);
const esc = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const emu = px => Math.round(px * 9525);
const sum = values => values.reduce((a, b) => a + b, 0);
const xy = (x, y, w, h) => '<a:off x="' + emu(x) + '" y="' + emu(y) + '"/><a:ext cx="' + emu(w) + '" cy="' + emu(h) + '"/>';
const hex = value => {
  assert.match(value, /^#[a-f0-9]{6}$/i);
  return value.slice(1);
};
const ink = color => color ? '<a:solidFill><a:srgbClr val="' + hex(color) + '"/></a:solidFill>' : '<a:noFill/>';
const font = ['latin', 'ea', 'cs'].map(key => '<a:' + key + ' typeface="Noto Sans CJK KR"/>').join('');
const align = {left:'l', center:'ctr', right:'r'};
function paragraph(text, size, bold, color, alignment) {
  const props = '<a:rPr sz="' + Math.round(size * 75) + '" b="' + Number(bold) + '">' + ink(color) + font + '</a:rPr>';
  return '<a:p><a:pPr algn="' + align[alignment] + '"/><a:r>' + props + '<a:t>' + esc(text) + '</a:t></a:r></a:p>';
}

function shape([name, x, y, w, h, geom, radius, bg, border, line, text, size, bold, color, alignment], index) {
  assert(x >= 0 && y >= 0 && x + w <= 1280 && y + h <= 720 && w > 0 && h > 0, name);
  const nv = '<p:nvSpPr><p:cNvPr id="' + (index + 2) + '" name="' + esc(name) + '"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>';
  const adj = radius ? '<a:gd name="adj" fmla="val ' + Math.min(50000, Math.round(radius * 100000 / Math.min(w, h))) + '"/>' : '';
  const geometry = '<a:prstGeom prst="' + geom + '"><a:avLst>' + adj + '</a:avLst></a:prstGeom>';
  const style = ink(bg) + '<a:ln w="' + emu(line) + '">' + ink(border) + '</a:ln>';
  const body = text ? '<p:txBody><a:bodyPr wrap="none" lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr"><a:noAutofit/></a:bodyPr><a:lstStyle/>' +
    paragraph(text, size, bold, color, alignment) + '</p:txBody>' : '';
  return '<p:sp>' + nv + '<p:spPr><a:xfrm>' + xy(x, y, w, h) + '</a:xfrm>' + geometry + style + '</p:spPr>' + body + '</p:sp>';
}

function frame(id, name, box, type, data) {
  const nv = '<p:nvGraphicFramePr><p:cNvPr id="' + id + '" name="' + esc(name) + '"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr>';
  const uri = 'http://schemas.openxmlformats.org/drawingml/2006/' + type;
  return '<p:graphicFrame>' + nv + '<p:xfrm>' + xy(...box) + '</p:xfrm><a:graphic><a:graphicData uri="' + uri + '">' +
    data + '</a:graphicData></a:graphic></p:graphicFrame>';
}

function nativeTable({geometry: [x, y, widths, heights], rows}, id) {
  assert.equal(heights.length, rows.length);
  const grid = widths.map(w => '<a:gridCol w="' + emu(w) + '"/>').join('');
  const border = ['L','R','T','B'].map(dir => '<a:ln' + dir + ' w="9525">' + ink('#DCE3EC') + '</a:ln' + dir + '>').join('');
  const body = rows.map((row, i) => {
    assert.equal(row.length, widths.length);
    const cells = row.map(([value, fill, color, bold]) => '<a:tc><a:txBody><a:bodyPr wrap="square"><a:noAutofit/></a:bodyPr><a:lstStyle/>' +
      paragraph(value, 20, bold, color, 'left') + '</a:txBody><a:tcPr marL="142875" marR="123825" marT="47625" marB="47625" anchor="ctr">' +
      border + ink(fill) + '</a:tcPr></a:tc>').join('');
    return '<a:tr h="' + emu(heights[i]) + '">' + cells + '</a:tr>';
  }).join('');
  return frame(id, rows[0].map(cell => cell[0]).join(' · '), [x,y,sum(widths),sum(heights)], 'table',
    '<a:tbl><a:tblPr/><a:tblGrid>' + grid + '</a:tblGrid>' + body + '</a:tbl>');
}

const zipOptions = {type:'nodebuffer', compression:'DEFLATE'};
const add = (zip, path, value) => zip.file(path, value, {createFolders:false, date:new Date('2000-01-01T00:00:00Z')});
async function nativeChart({series, labels, values}, id, n) {
  const base = 'ppt/charts/';
  const chart = base + 'chart1.xml';
  const embed = 'ppt/embeddings/package.xlsx';
  const sheet = 'xl/worksheets/sheet1.xml';
  assert.equal(labels.length, 5);
  assert.equal(values.length, 5);
  assert.equal(sum(values), 41);
  assert.equal(values[1] + values[2], 24);
  const cache = [series, ...labels, ...values];
  parts[chart] = parts[chart].replace(/\{\{(\d+)\}\}/g, (_, idx) => esc(cache[idx]));
  const textCell = (ref, value, style) => '<c r="' + ref + '" s="' + style + '" t="inlineStr"><is><t>' + esc(value) + '</t></is></c>';
  const rows = '<row r="1">' + textCell('A1','구축 단계',1) + textCell('B1',series,1) + '</row>' +
    labels.map((label, i) => '<row r="' + (i+2) + '">' + textCell('A' + (i+2), label, 2) + '<c r="B' + (i+2) +
      '" s="2" t="n"><v>' + values[i] + '</v></c></row>').join('');
  const book = new JSZip();
  parts[embed][sheet] = parts[embed][sheet].replace('{{ROWS}}', () => rows);
  for (const [path, text] of Object.entries(parts[embed])) add(book, path, text);
  parts[embed] = await book.generateAsync(zipOptions);
  const relId = parts['ppt/slides/_rels/slide' + n + '.xml.rels'].match(/Type="[^"]+\/chart"[^>]* Id="([^"]+)"/)[1];
  return frame(id, series, [88,276,620,330], 'chart', '<c:chart r:id="' + relId +
    '" xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/>');
}

function notesBody(cues, sources) {
  assert(cues.length && sources.length && sources.every(link => link.startsWith('https://')));
  const heading = label => '<a:p><a:r><a:rPr b="1"/><a:t>' + label + '</a:t></a:r></a:p>';
  const lines = items => items.map(value => '<a:p><a:pPr marL="228600" indent="-114300"><a:buChar char="•"/></a:pPr><a:r><a:t>' +
    esc(value) + '</a:t></a:r></a:p>').join('');
  return '<a:bodyPr/><a:lstStyle/>' + heading('Notes') + lines(cues) + '<a:p/><a:p/>' + heading('Sources') + lines(sources);
}

assert.equal(slides.length, 11);
for (const [index, slide] of slides.entries()) {
  const {slide:n, shapes, table, chart, notes, sources, background} = slide;
  assert.equal(n, index + 1);
  const page = 'ppt/slides/slide' + n + '.xml';
  const speaker = 'ppt/notesSlides/notesSlide' + n + '.xml';
  let content = shapes.map(shape).join('');
  if (table) content += nativeTable(table, shapes.length + 2);
  if (chart) content += await nativeChart(chart, shapes.length + 2, n);
  parts[page] = parts[page].replace('{{BG}}', hex(background)).replace('{{SHAPES}}', () => content);
  parts[speaker] = parts[speaker].replace('{{NOTES}}', () => notesBody(notes, sources));
}
const deck = new JSZip();
for (const [key, value] of Object.entries(parts)) {
  if (typeof value === 'string') assert(!value.includes('{{'), 'Unresolved template value in ' + key);
  add(deck, key, value);
}
await mkdir(dir, {recursive:true});
await writeFile(output, await deck.generateAsync(zipOptions));
const previous = fileURLToPath(new URL('IDC-Operations-v2.pptx',import.meta.url));
prepareDesignReview(fileURLToPath(output), {baseline:existsSync(previous)?previous:undefined, optionalTools:true});
console.log(fileURLToPath(output));
