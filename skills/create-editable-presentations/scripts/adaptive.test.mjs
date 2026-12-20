import test from 'node:test';
import assert from 'node:assert/strict';
import {buildBrief} from './build-brief.mjs';

const lead = {kind:'lead',label:'Ops',title:'Release window',body:'Internal traffic only',
  value:'30 days', caption:'Proposed duration'};
const deck = (slides, source='Pilot memo') => ({lang:'en',source,slides});
const make = b => buildBrief(b, {design:'adaptive'});
const layouts = html => [...html.matchAll(/ data-layout="([^"]+)"/g)].map(m => m[1]);
const rows = [['Metric','Before','After'],['Duration','8s','4s'],['Loss','5%','4%']];
const table = {kind:'table',label:'Logs',title:'Pilot',rows,note:'Retries excluded'};

test('adaptive routing preserves question, shape and explicit comparison consent', async () => {
  const source = deck([
    lead, {...lead,title:'First check', value:'ceph -s', caption:'Cluster status'},
    {...lead,title:'Spend ceiling',value:'$250',caption:'Daily limit'},
    {...lead,title:'Service scope',value:'AWS EBS',caption:'Storage service'},
    table, {...table,title:'Measured deltas', compare:true},
    {...table, title:'Zero baseline', compare:true, rows:[rows[0],['Duration','0s','4s'],rows[2]]},
    {kind:'metrics',label:'Capacity',title:'Independent measures',note:'Peak hours',
      items:[['Read rate','2 GB/s','Hot pool'],['Latency','12 ms','Warm pool']]},
    {kind:'steps',label:'Migration',title:'Schedule',note:'Subject to approval',
      items:[['Day 1','Prepare','Snapshot'],['Day 2','Move','Split traffic'],['Day 3','Verify','Read back']]},
    {kind:'architecture',label:'Topology',title:'Dual writes',note:'Compare requests',
      items:[['Ingress','Router'],['Old','Current queue'],['New','Trial queue']]},
    {kind:'actions',label:'Gate',title:'Next step',note:'Check traffic',
      items:[['Proceed','If stable'],['Hold','If uncertain'],['Stop','If unavailable']]}
  ]);
  const original = structuredClone(source);
  const html = await make(source);
  assert.deepEqual(source, original);
  assert.deepEqual(layouts(html), ['figure-poster','training-opening','figure-poster','proposal-first',
    'short-table','paired-bars',
    'comparison-table','figure-pair','training-sequence','vertical-fork','training-decision']);
  assert.equal(html.match(/data-deck-native="table"/g).length,2);
  assert.ok([...html.matchAll(/data-layout-candidates="([^"]+)"/g)].every(m => m[1].includes(' ')));
  assert.equal(html.match(/data-layout-reason="/g).length, source.slides.length);
  assert.match(html,/−1 pp/);
});

test('an unfitting focal panel falls back without dropping or duplicating source copy', async () => {
  const source = 'Operations review group annual audit and service transition schedule, weekly progress appendix';
  const html = await make(deck([lead],source));
  assert.match(html,/data-layout-candidates="figure-poster proposal-first/);
  assert.deepEqual(layouts(html),['proposal-first']);
  assert.equal(html.split(source).length,2);
  assert.equal(html.split('data-deck-id="s1-title"').length,2);
});

test('adaptive mode cannot bypass grounding or make up a comparison', async () => {
  await assert.rejects(buildBrief(deck([lead]), {design:'adaptive',sourceText:'Plan for 15 days.'}),/absent/);
  const bad = {...table, compare:true, rows:[rows[0], rows[1], ['Rate','8%','6s']]};
  await assert.rejects(make(deck([bad])), /unit/);
});
