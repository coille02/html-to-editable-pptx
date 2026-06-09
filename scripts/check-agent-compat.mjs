#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const root = process.cwd();
const requiredFiles = [
  'AGENTS.md',
  '.github/copilot-instructions.md',
  '.github/instructions/html-to-editable-pptx.instructions.md',
  'CLAUDE.md',
  '.claude/skills/html-to-editable-pptx/SKILL.md',
  'docs/agent-compatibility.md',
];

const missing = [];
for (const relativePath of requiredFiles) {
  const fullPath = path.join(root, relativePath);
  if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
    missing.push(relativePath);
  }
}

if (missing.length) {
  console.error('Agent compatibility check failed. Missing files:');
  for (const file of missing) console.error(`- ${file}`);
  process.exit(1);
}

console.log('Agent compatibility check passed.');
for (const file of requiredFiles) console.log(`- ${file}`);
