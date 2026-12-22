// Render only local output and trusted comparison files. Keep unreviewed builds separate.
import {execFileSync, spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {basename,dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

export function prepareDesignReview(pptx, {baseline, charcoal = false, optionalTools = false} = {}) {
  const check = fileURLToPath(new URL('./qa-design.py', import.meta.url));
  const python = process.env.PYTHON || 'python3';
  const probe = spawnSync(python, ['-c',
    'import fitz,shutil,sys;sys.exit(0 if shutil.which("soffice") or shutil.which("libreoffice") else 1)']);
  if (probe.status !== 0) {
    const reason = 'Design review pending. Use Python 3 with PyMuPDF and LibreOffice for a PPTX render, or inspect a PowerPoint export. Do not replace a reference.';
    if (baseline && !optionalTools) throw Error(reason);
    console.warn(reason);
    return;
  }
  const parent = dirname(pptx);
  let out = resolve(parent, 'visual-review');
  for (let n=2; existsSync(out); n++) out = resolve(parent, 'visual-review-' + n);
  const args = [check, resolve(pptx), '--out', out];
  const storyboard = resolve(parent, 'storyboard.json');
  if (existsSync(storyboard)) args.push('--storyboard', storyboard);
  if (baseline) args.push('--baseline', resolve(baseline));
  if (charcoal) args.push('--charcoal');
  execFileSync(python, args, {stdio:'inherit'});
  return basename(out)+'/report.json';
}
