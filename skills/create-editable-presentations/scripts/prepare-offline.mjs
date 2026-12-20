#!/usr/bin/env node
import {mkdirSync, rmSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {digest, ensure, layoutCount, packages, readLocal, release, root, runtime, sums, tarball} from './preflight-kit.mjs';

const usage = 'node scripts/prepare-offline.mjs NEW_FOLDER [--cache=EXISTING_NPM_CACHE] [--with-references]';
const encode = value => JSON.stringify(value, null, 2) + '\n';
const localJSON = file => JSON.parse(readLocal(root, file));
function prepare() {
  const {positionals,values} = parseArgs({allowPositionals:true,options:{'with-references':{type:'boolean'},cache:{type:'string'},help:{type:'boolean',short:'h'}}});
  if (values.help) return {usage};
  ensure(positionals.length === 1 && positionals[0].trim() && values.cache !== '', usage);
  const out = resolve(positionals[0]);
  const original = localJSON('package.json');
  const {name,version,license,type,dependencies} = original;
  const pkg = {name,version,license,type,dependencies,private:true};
  const lock = localJSON('npm-shrinkwrap.json');
  const versions = release(original, lock, localJSON('assets/examples.json').version);
  const kit = {...versions,private:true,layoutCount,archives:!!values.cache};
  const files = {'offline.json':encode(kit),'package.json':encode(pkg)};
  // Project only dependency metadata. Discard registry locations and npm configuration.
  for (const [key,entry] of Object.entries(lock.packages)) {
    lock.packages[key] = Object.fromEntries(['name','version','integrity','license','dependencies','optionalDependencies',
      'bin','engines','optional','os','hasInstallScript'].filter(k=>Object.hasOwn(entry,k)).map(k=>[k,entry[k]]));
  }
  for (const item of packages(lock)) {
    lock.packages[item.path].resolved = 'file:' + item.file;
    if (kit.archives && !item.optional) files[item.file] = tarball(values.cache, item, true);
  }
  files['npm-shrinkwrap.json'] = encode({name,version,lockfileVersion:3,requires:true,packages:lock.packages});
  for (const file of runtime) files[file] = readLocal(root,file);
  // Full-source tests and authoring guides intentionally stay behind.
  files['references/internal-llm.md'] = files['references/internal-llm.md'].toString()
    .replaceAll('(guided-authoring.md)','(offline.md#로컬-브리프-작성)')
    .replaceAll('(design-review.md)','(offline.md)').split('\n## 실제 서버 없이 점검')[0].trimEnd() + '\n';
  // Allow standard XML namespace identifiers, never configured network destinations.
  for (const [name,data] of Object.entries(files)) {
    if (name.endsWith('.tgz')) continue;
    const content = data.toString();
    ensure(!/(?:https?|wss?):\/\/(?!(?:www\.w3\.org|schemas\.(?:openxmlformats|microsoft)\.org|schemas\.microsoft\.com)\/)[\w\[]|(?:\/(?:workspace|home|Users|mnt\/data)\/)|-----BEGIN [\w ]*PRIVATE KEY-----|(?:api[_-]?key|password|token|_auth)["']?\s*[:=]\s*["'][^"'\s]{6,}["']/i.test(content),
      'Review potential local configuration or credentials in ' + name);
  }

  if (values['with-references']) {
    // Copy only published, review-pinned files. Never recursively include local outputs.
    const index = 'scripts/public-references.json';
    const pins = localJSON(index);
    files[index] = readLocal(root,index);
    for (const [name,sha] of Object.entries(pins)) {
      ensure(/^(?:assets|references|scripts)\/[a-zA-Z0-9_./-]+$/.test(name) &&
        !name.split('/').some(part=>part.startsWith('.')||!part) && !Object.hasOwn(files,name),
        'Invalid reference path.');
      const data = readLocal(root,name);
      ensure(digest(data) === sha,'Changed reference file: ' + name);
      files[name] = data;
    }
    kit.references = true;
    files['offline.json'] = encode(kit);
  }
  const manifest = sums(files);
  mkdirSync(out,{mode:0o700});
  try {
    for (const [file,data] of Object.entries({...files,SHA256SUMS:manifest})) {
      const target = join(out,file);
      mkdirSync(dirname(target),{recursive:true,mode:0o700});
      writeFileSync(target,data,{flag:'wx',mode:0o600});
    }
  } catch (error) {
    rmSync(out,{recursive:true,force:true});
    throw error;
  }
  return {ok:true,...kit,files:Object.keys(files).length,sha256:digest(manifest)};
}
try { console.log(encode(prepare()).trim()); }
catch (error) {
  console.log(encode({ok:false,error:error.code || (error instanceof SyntaxError ? 'Check input JSON.' : error.message),usage}).trim());
  process.exitCode = 1;
}
