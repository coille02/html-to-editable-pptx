import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const extract = promisify(execFile);
const reader = fileURLToPath(new URL('./native-evidence.py', import.meta.url));
const lines = text => text.replace(/\r\n?/g, '\n');

// Compare the complete body, including the separator, source order and line breaks.
// Source citations are deliberately excluded from claims in the returned talk.
export async function readNativeEvidence(pptxPath, { notes } = {}) {
  const path = pptxPath instanceof URL ? fileURLToPath(pptxPath) : pptxPath;
  const { stdout } = await extract(process.env.PYTHON || 'python3', [reader, path],
    { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }).catch(error => {
      if (error.code === 'ENOENT') throw Error('Native evidence checks require Python 3. Set PYTHON to its executable.');
      throw Error(error.stderr?.trim() || error.message);
    });
  const slides = JSON.parse(stdout);
  if (notes !== undefined && (!Array.isArray(notes) || notes.length !== slides.length))
    throw Error('Native notes check requires one note per slide (' + slides.length + ').');
  for (const slide of slides) {
    if (notes === undefined) {
      slide.notes = slide.notes.split(/\n\n(?:참고 자료|Sources)\n/, 1)[0];
      continue;
    }
    const note = notes[slide.page - 1];
    if (typeof note?.talk !== 'string' || !Array.isArray(note.sources) || !note.sources.length ||
        !note.sources.every(source => typeof source === 'string')) {
      throw Error('Slide ' + slide.page + ' needs speaker text and sources.');
    }
    const talk = lines(note.talk);
    const sources = note.sources.map(lines).join('\n');
    if (!['참고 자료', 'Sources'].some(title => slide.notes === [talk, '', title, sources].join('\n')))
      throw Error('Slide ' + slide.page + ' speaker notes or sources differ from the supplied notes.');
    slide.notes = slide.notes.slice(0, talk.length);
  }
  return slides;
}
