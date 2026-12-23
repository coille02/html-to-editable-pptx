// Render from original HTML or a source-checked brief. The distributed
// presentation is used only for comparing rendered slides, never as input data.
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { planStory } from '../scripts/plan-story.mjs';

const entry = fileURLToPath(import.meta.url);
const assets = dirname(entry);
const root = dirname(assets);
const read = async f => JSON.parse(await readFile(f, 'utf8'));
const { version, examples } = await read(join(assets, 'examples.json'));

export async function rebuild(key, directory) {
  if (!Object.hasOwn(examples, key)) {
    throw Error('Choose an example: ' + Object.keys(examples).join(', '));
  }
  const item = examples[key];
  const home = join(assets, item.directory);
  const dest = directory ? resolve(directory) : join(root, 'dist', key === 'idc' ? 'idc-v2' : key);
  const storyInput = await read(join(home, item.story));
  const plan = item.brief ? storyInput : planStory(storyInput);
  if (plan.direction !== item.direction || plan.slides.length !== item.pages) {
    throw Error('Example outline changed. Review the direction and length against examples.json.');
  }
  const work = await mkdtemp(join(tmpdir(), 'story-'));
  try {
    const story = join(work, 'plan.json');
    await writeFile(story, JSON.stringify(plan));
    const mode = item.brief ? ['--design=reference', '--theme=auto'] : ['--plan=' + story];
    mode.push(item.evidence ? '--source=' + join(home, item.evidence) : '--conversion-only');
    execFileSync(process.execPath, [
      join(root, 'scripts/create-presentation.mjs'), join(home, item.brief ?? item.source), dest,
      ...mode, '--notes=' + join(home, 'notes.json'),
      '--expected-slides=' + item.pages, '--baseline=' + join(home, item.deck),
      ...(key === 'kakaopay' ? ['--charcoal-review'] : [])
    ], { stdio:'inherit', cwd:root });
  } finally {
    await rm(work, { recursive:true, force:true });
  }
  const result = join(dest, 'deck.hybrid.pptx');
  await copyFile(result, join(dest, item.output));
  // Compatibility names for existing automation using the default directory.
  if (!directory) {
    if (key === 'idc') await copyFile(result, join(dest, item.deck));
    else {
      const name = item.deck.replace(/(-v2)?\.pptx$/, '');
      await copyFile(join(dest,'deck.html'), join(dest,name + '.html'));
      for (const suffix of ['.hybrid.pptx','.hybrid.manifest.json']) {
        await copyFile(join(dest,'deck' + suffix), join(dest,name.replaceAll('.','-') + suffix));
      }
    }
  }
  console.log('Reference v' + version + ' · ' + join(dest, item.output));
}

if (process.argv[1] && resolve(process.argv[1]) === entry) {
  if (process.argv.length > 4) throw Error('Usage: node assets/rebuild-example.mjs <key> [new-directory]');
  await rebuild(process.argv[2], process.argv[3]);
}
