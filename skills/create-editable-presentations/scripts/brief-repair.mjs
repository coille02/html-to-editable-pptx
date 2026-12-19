import { execFileSync } from 'node:child_process';
import path from 'node:path';

export function repairField(brief, error, command, attempt, sourceText) {
  const match = /^slide (\d+)\.((?:label|title|body|value|caption|note)|(items|rows)\[(\d+)\]\[(\d+)\])$/.exec(error.briefField);
  if (!match) throw error;
  const [, number, field, list, row, column] = match;
  const slideNumber = Number(number);
  const slide = brief.slides[slideNumber - 1];
  const owner = list ? slide[list]?.[row] : slide;
  const key = column ?? field;
  if (!owner || !Object.hasOwn(owner, key) || typeof owner[key] !== 'string') throw error;

  const input = JSON.stringify({ lang: brief.lang, slideNumber, slide, field, value: owner[key],
    error: error.fieldError ?? error.message, attempt, sourceText });
  const executable = path.resolve(command);
  const nodeScript = /\.[cm]?js$/i.test(executable);
  let output;
  try {
    output = execFileSync(nodeScript ? process.execPath : executable, nodeScript ? [executable] : [], {
      input, timeout: 30_000, killSignal: 'SIGKILL', maxBuffer: 64 * 1024, windowsHide: true, stdio: 'pipe',
    });
  } catch (failure) {
    throw new Error(`Repair command failed for ${error.briefField} (${failure.code ?? failure.status}).`);
  }
  let value;
  try {
    value = JSON.parse(output);
  } catch {
    throw new Error('The repair command must return one JSON string.');
  }
  if (typeof value !== 'string' || !value.trim()) throw new Error('The repair command must return one non-empty JSON string.');
  owner[key] = value;
  console.warn(`[repair] Attempt ${attempt} replaced ${error.briefField}. Rechecking the deck.`);
}
