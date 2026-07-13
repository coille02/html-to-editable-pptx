#!/usr/bin/env node
import { runCli } from '../skills/create-editable-presentations/scripts/export-html-google-slides-plan.mjs';

runCli().catch((error) => {
  console.error(error instanceof Error ? error.stack : error);
  process.exit(1);
});
