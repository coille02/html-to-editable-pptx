import assert from 'node:assert/strict';
import test from 'node:test';
import { launchChromium } from './browser-options.mjs';
import { buildBrief } from './build-brief.mjs';

const lead = { kind: 'lead', title: 'Release', label: 'Operations', body: 'Open the window',
  caption: 'Duration', value: '30 days' };
const actions = { kind: 'actions', title: 'Decision', label: 'Operations', note: 'Scope',
  items: [['Review', 'Log recovery'], ['Assign', 'Notify staff']] };
const identifier = 'customer_region_monthly_service_authorization_snapshot_warehouse_' +
  'allocation_reservations_offline_import_archive_backups_january';
const build = (...slides) => buildBrief({ lang: 'en', source: 'Service report', slides }, { design: 'adaptive' });

test('a command and its caption both fit after adaptive fallback', async () => {
  const value = 'kubectl get pods --all-namespaces';
  const html = await build({ ...lead, value });
  const browser = await launchChromium();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.setContent(html);
    const result = await page.evaluate(() => {
      const main = document.querySelector('main').getBoundingClientRect();
      const measure = id => {
        const el = document.querySelector(`[data-deck-id="s1-${id}"]`);
        const range = document.createRange();
        range.selectNodeContents(el);
        const { left, right } = range.getBoundingClientRect();
        return { left, right, text: el.textContent };
      };
      return { value: measure('value'), caption: measure('caption'), right: main.right };
    });
    assert.equal(result.value.text, value);
    assert.equal(result.caption.text, lead.caption);
    assert.ok(result.value.right <= result.caption.left);
    assert.ok(result.caption.right <= result.right + 1);
  } finally {
    await browser.close();
  }
});

test('impossible commands and identifiers report the source field after all retries', async () => {
  await assert.rejects(build({ ...lead, value: 'kubectl get pods --namespace=customer_service_delivery_staging' }),
    { briefField: 'slide 1.value' });
  await assert.rejects(build({ ...actions, note: identifier }, lead), { briefField: 'slide 1.note' });
  await assert.rejects(build({ ...actions, items: [['Monitor', identifier], ['Notify', 'Staff']] }, lead),
    { briefField: 'slide 1.items[0][1]' });
});
