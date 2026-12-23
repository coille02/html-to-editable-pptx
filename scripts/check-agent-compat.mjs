#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const root = process.cwd();
const skillName = 'create-editable-presentations';
const retiredSkillName = ['html', 'to', 'editable', 'pptx'].join('-');

const requiredFiles = [
  'AGENTS.md',
  `skills/${skillName}/SKILL.md`,
  `skills/${skillName}/agents/openai.yaml`,
  `.agents/skills/${skillName}/SKILL.md`,
  'CLAUDE.md',
  `.claude/skills/${skillName}/SKILL.md`,
  '.github/copilot-instructions.md',
  `.github/instructions/${skillName}.instructions.md`,
  '.codex-plugin/plugin.json',
  'docs/agent-compatibility.md',
  'package.json',
  'package-lock.json',
];

const retiredPaths = [
  `skills/${retiredSkillName}`,
  `.agents/skills/${retiredSkillName}`,
  `.claude/skills/${retiredSkillName}`,
  `.github/instructions/${retiredSkillName}.instructions.md`,
];

const errors = [];
const checked = [];
const absolute = (relativePath) => path.join(root, relativePath);

function read(relativePath) {
  return fs.readFileSync(absolute(relativePath), 'utf8');
}

function addError(message) {
  errors.push(message);
}

function frontmatterName(text) {
  const frontmatter = text.match(/^---\s*\r?\n([\s\S]*?)\r?\n---/);
  return frontmatter?.[1].match(/^name:\s*([^\r\n]+)\s*$/m)?.[1]?.trim() || '';
}

function expectContains(relativePath, token, label = token) {
  const text = read(relativePath);
  if (!text.includes(token)) addError(`${relativePath} is missing ${label}`);
}

function readJson(relativePath) {
  try {
    return JSON.parse(read(relativePath));
  } catch (error) {
    addError(`${relativePath} is not valid JSON: ${error.message}`);
    return null;
  }
}

for (const relativePath of requiredFiles) {
  const fullPath = absolute(relativePath);
  if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
    addError(`Missing required compatibility file: ${relativePath}`);
  } else {
    checked.push(relativePath);
  }
}

for (const relativePath of retiredPaths) {
  if (fs.existsSync(absolute(relativePath))) addError(`Retired skill path still exists: ${relativePath}`);
}

if (!errors.length) {
  const skillFiles = [
    `skills/${skillName}/SKILL.md`,
    `.agents/skills/${skillName}/SKILL.md`,
    `.claude/skills/${skillName}/SKILL.md`,
  ];
  for (const relativePath of skillFiles) {
    const actualName = frontmatterName(read(relativePath));
    if (actualName !== skillName) {
      addError(`${relativePath} frontmatter name is ${JSON.stringify(actualName)}, expected ${JSON.stringify(skillName)}`);
    }
  }

  const openaiYaml = `skills/${skillName}/agents/openai.yaml`;
  expectContains(openaiYaml, 'display_name: "Editable Presentation Studio"', 'the Editable Presentation Studio display name');
  expectContains(openaiYaml, `$${skillName}`, `the $${skillName} default-prompt invocation`);

  const packageJson = readJson('package.json');
  const packageLock = readJson('package-lock.json');
  const pluginJson = readJson('.codex-plugin/plugin.json');
  if (packageJson?.name !== skillName) addError(`package.json name must be ${skillName}`);
  if (packageLock?.name !== skillName || packageLock?.packages?.['']?.name !== skillName) {
    addError(`package-lock.json root package names must be ${skillName}`);
  }
  if (pluginJson?.name !== skillName) addError(`.codex-plugin/plugin.json name must be ${skillName}`);
  const skillPackage = readJson(`skills/${skillName}/package.json`);
  const shrinkwrap = readJson(`skills/${skillName}/npm-shrinkwrap.json`);
  const versions = [pluginJson?.version, packageLock?.version, packageLock?.packages?.['']?.version,
    skillPackage?.version, shrinkwrap?.version, shrinkwrap?.packages?.['']?.version];
  if (!packageJson?.version || versions.some(value => value !== packageJson.version)) {
    addError('Root, plugin, skill and locked package versions must agree.');
  }
  for (const shippedPath of ['.agents/', '.claude/', '.github/', '.codex-plugin/', 'skills/']) {
    if (!packageJson?.files?.includes(shippedPath)) addError(`package.json files must include ${shippedPath}`);
  }

  expectContains('CLAUDE.md', `/create-editable-presentations`, 'the Claude slash invocation');
  expectContains('CLAUDE.md', `.claude/skills/${skillName}/SKILL.md`, 'the Claude project-skill path');

  const policyEntrypoints = [
    `.agents/skills/${skillName}/SKILL.md`,
    `.claude/skills/${skillName}/SKILL.md`,
    '.github/copilot-instructions.md',
    `.github/instructions/${skillName}.instructions.md`,
  ];
  for (const relativePath of policyEntrypoints) {
    expectContains(relativePath, 'powerpoint-editable', 'the primary PowerPoint profile');
    expectContains(relativePath, 'google-slides-native', 'the direct Google Slides profile');
    expectContains(relativePath, 'qa-export-manifest.mjs', 'manifest QA');
  }

  const scanRoots = ['.agents', '.claude', '.github', '.codex-plugin', 'docs', 'scripts', 'skills'];
  const rootFiles = ['AGENTS.md', 'CLAUDE.md', 'README.md', 'package.json', 'package-lock.json'];
  const textExtensions = new Set(['.css', '.html', '.js', '.json', '.md', '.mjs', '.yaml', '.yml']);
  const scanFiles = [...rootFiles.map(absolute)];
  const walk = (directory) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) walk(fullPath);
      else if (textExtensions.has(path.extname(entry.name).toLowerCase())) scanFiles.push(fullPath);
    }
  };
  for (const directory of scanRoots.map(absolute)) walk(directory);
  for (const fullPath of scanFiles) {
    if (fs.readFileSync(fullPath, 'utf8').includes(retiredSkillName)) {
      addError(`Retired slug remains in active source: ${path.relative(root, fullPath)}`);
    }
  }
}

if (errors.length) {
  console.error('Agent compatibility check failed.');
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log(`Agent compatibility check passed for ${skillName}.`);
for (const file of checked) console.log(`- ${file}`);
