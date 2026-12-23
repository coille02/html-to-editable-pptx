// No external imports. Preparation and verification must work before npm ci.
import {createHash} from 'node:crypto';
import {lstatSync, readFileSync, readdirSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const version = '0.6.9';
export const catalogVersion = 6;
export const layoutCount = 27;
export const runtime = [
  'assets/benchmarks.json', 'references/office-check.md','references/benchmark.md',
  'LICENSE', 'references/visualize/LICENSE', 'references/offline.md',
  'references/internal-llm.md','references/svg-art.md','references/replay.md', 'references/fact-review.md',
  ...[
    'claim-checks.mjs','check-claims.mjs','design-benchmarks.json','office-check.py','chart_recovery.py','office_render.py','benchmark.mjs','score-runs.mjs',
    'adaptive.css','adaptive.mjs','architecture.css','authored-deck.mjs',
    'brief-evidence.mjs','brief-repair.mjs','brief-validation.mjs','brief.css',
    'browser-options.mjs','build-brief.mjs','capture-png.mjs','check-design.py',
    'editorial-covers.mjs','editorial-covers.css','editorial-figures.mjs','editorial-figures.css',
    'editorial.mjs','editorial.css','quality-comparison.mjs',
    'studio-direction.mjs','studio-direction.css','studio-flow.mjs','studio-flow.css','studio-evidence.mjs','studio-evidence.css',
    'audience-plan.mjs','compare-audiences.mjs','diversity-audit.mjs','reference-sequences.json','stage-styles.mjs','stage-styles.css',
    'create-presentation.mjs','deck-page.mjs','design-review.mjs','evidence-layout.css',
    'evidence-layout.mjs','export-html-editable-deck.mjs','internal-llm.mjs',
    'draft-engine.mjs','copy-flow.mjs','draft-format.mjs','grounding.mjs','replay-responses.mjs',
    'korean-slide-copy.mjs','native-evidence.mjs','native-evidence.py',
    'preflight.mjs','preflight-kit.mjs','qa-design.py','qa-export-manifest.mjs','qa-facts.mjs',
    'qa-html-deck.mjs','qa-korean-copy.mjs','qa-layout.mjs','qa-pptx-package.mjs',
    'reference-layouts.mjs','reference-layouts.css','visualize.css','visualize-palette.mjs','reference-layout-charts.mjs','month-plan.mjs','month-plan.css',
    'design-selector.mjs','theme-art.mjs','cover-direction.mjs','presentation-meaning.mjs','presentation-edit.mjs','vector-art.mjs','art-infrastructure.mjs','art-payments.mjs','art-systems.mjs',
    'art-parts.mjs','art-finance.mjs','art-hardware.mjs','art-network.mjs',
    'art-operations.mjs','art-development.mjs','art-everyday.mjs',
    'delivery.mjs','svg-art.mjs','svg-validate.py','image-input.mjs','topic-art.mjs','theme.css','compare-designs.mjs',
    'body-layouts.mjs','body-layouts.css','fact-bindings.mjs','story-review.mjs','blind-review.mjs',
    'source-facts.mjs','evidence-terms.mjs','restore-scope.mjs','training.css','training.mjs'
  ].map(file => 'scripts/' + file)
];

export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
export const json = file => JSON.parse(readFileSync(join(root, file), 'utf8'));
export function ensure(ok, reason) {
  if (!ok) throw Error(reason);
}

// Allow only regular files at fixed paths, never links to unrelated documents.
export function readLocal(base, file) {
  let current = resolve(base);
  for (const part of file.split('/')) {
    current = join(current,part);
    const info = lstatSync(current,{throwIfNoEntry:false});
    ensure(info && !info.isSymbolicLink() && (info.isDirectory() || info.isFile()), 'Missing or unsafe input: ' + file);
  }
  return readFileSync(current);
}

export function release(pkg, lock, catalog) {
  ensure(pkg.name === 'create-editable-presentations' && pkg.private === true &&
    lock.name === pkg.name && lock.lockfileVersion === 3 && lock.packages['']?.name === pkg.name &&
    [pkg.version,lock.version,lock.packages[''].version].every(v => v === version) &&
    catalog === catalogVersion, 'Check package, shrinkwrap and catalog versions.');
  ensure(JSON.stringify(pkg.dependencies) === JSON.stringify(lock.packages[''].dependencies) &&
    Object.keys(pkg.dependencies).sort().join() === 'jszip,playwright,pptxgenjs', 'Dependency declarations differ.');
  return {version,catalogVersion};
}

// npm's content-addressed cache stores the original tarballs separately from
// user-specific request indexes, registry metadata and diagnostics.
export function packages(lock) {
  return Object.entries(lock.packages).filter(([path]) => path).map(([path,p]) => {
    const match = /^node_modules\/((?:@[\w.-]+\/)?[\w.-]+)$/.exec(path);
    ensure(match && /^\d+\.\d+\.\d+$/.test(p.version) && /^sha512-[a-zA-Z0-9+/]{86}==$/.test(p.integrity),
      'Require flat, integrity-pinned npm packages.');
    const name = match[1];
    const file = 'packages/' + name.replace('/','-') + '-' + p.version + '.tgz';
    const hash = Buffer.from(p.integrity.slice(7),'base64').toString('hex');
    const cached = ['_cacache/content-v2/sha512',hash.slice(0,2),hash.slice(2,4),hash.slice(4)].join('/');
    return {name,file,cached,path,version:p.version,integrity:p.integrity,optional:p.optional};
  });
}

export function tarball(base, item, fromCache) {
  let bytes;
  try { bytes = readLocal(base, fromCache ? item.cached : item.file); }
  catch { throw Error('Missing offline archive: ' + item.name + '@' + item.version); }
  ensure('sha512-' + createHash('sha512').update(bytes).digest('base64') === item.integrity,
    'Invalid archive: ' + item.name);
  return bytes;
}

export function sums(files) {
  return Object.keys(files).sort().map(name => digest(files[name]) + '  ' + name + '\n').join('');
}

export function verifyKit(kit, lock, beforeInstall = false) {
  ensure(kit.private === true && kit.version === version && kit.catalogVersion === catalogVersion &&
    kit.layoutCount === layoutCount && typeof kit.archives === 'boolean', 'Invalid offline manifest.');
  const names = [...runtime, 'offline.json', 'package.json', 'npm-shrinkwrap.json'];
  for (const item of packages(lock)) {
    ensure(lock.packages[item.path].resolved === 'file:' + item.file,'Require file-based shrinkwrap.');
    if (kit.archives && !item.optional) names.push(item.file);
  }
  if (kit.references) {
    const index = 'scripts/public-references.json';
    names.push(index);
    for (const [name,sha] of Object.entries(json(index))) {
      ensure(/^(?:assets|references|scripts)\/[a-zA-Z0-9_./-]+$/.test(name) &&
        !name.split('/').some(part=>part.startsWith('.')||!part) && !names.includes(name),
        'Invalid reference path.');
      ensure(digest(readLocal(root,name))===sha,'Changed reference file: ' + name);
      names.push(name);
    }
  }
  if (beforeInstall) {
    const allowed = new Set([...names,'SHA256SUMS']);
    function inspect(prefix = '') {
      for (const entry of readdirSync(join(root,prefix),{withFileTypes:true})) {
        const name = prefix + entry.name;
        if (entry.isDirectory() && names.some(path=>path.startsWith(name+'/'))) inspect(name+'/');
        else ensure(entry.isFile() && allowed.has(name),'Install from a fresh kit without extra files.');
      }
    }
    inspect();
  }
  const expected = sums(Object.fromEntries(names.map(name => [name,readLocal(root, name)])));
  ensure(readLocal(root,'SHA256SUMS').toString() === expected,'Offline checksums differ.');
  return {files:names.length,sha256:digest(expected)};
}
