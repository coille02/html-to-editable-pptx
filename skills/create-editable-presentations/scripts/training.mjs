// Operational training. Select the diagram from the relationship between items.
// No case-specific labels, actions, quantities or commands are added to the copy.
const isStop = label => /중단|정지 조건|\b(?:stop|halt)\b/i.test(label);
const isHold = label => /대기|보류|연기|\b(?:hold|wait|defer)\b/i.test(label);
const isProceed = label => /진행|계속|재개|\b(?:go|proceed|continue|resume)\b/i.test(label);
const isRisk = row => row.some(s => /차단 가능|중단 위험|위험 단계|\b(?:critical|may block)\b/i.test(s));

function trainingLayout({ kind, items, rows, compare }, last) {
  if (kind === 'table') {
    if (compare) return 'comparison';
    if (rows[0].length === 4 && /실행 전|작업 전|변경 전|\bbefore\b/i.test(rows[0][2]) &&
        /실행 후|작업 후|변경 후|\bafter\b/i.test(rows[0][3])) return 'before-after';
    return rows.slice(1).some(isRisk) ? 'severity' : 'lookup';
  }
  if (kind !== 'actions') {
    return { lead: 'opening', steps: 'sequence', architecture: 'branch', metrics: 'metrics' }[kind];
  }
  if (items.length === 3) {
    const labels = items.map(row => row[0]);
    if (/^(공통|기본 점검|common|shared)/i.test(labels[0])) return 'shared-check';
    if (labels.some(isStop) && labels.some(isHold) && labels.some(isProceed)) return 'decision';
    if (isStop(labels[2]) && !labels.slice(0, 2).some(isHold)) return 'stop-condition';
  }
  return last ? 'handoff' : 'checklist';
}

function trainingTable(rows, layout, { attrs, escape }) {
  const n = rows[0].length;
  const widths = {
    comparison: [29, 19, 19, 33], 'before-after': [19, 23, 27, 31],
  }[layout] ?? { 2: [36, 64], 3: [25, 36, 39], 4: [22, 26, 26, 26] }[n] ?? Array(n).fill(100 / n);
  const row = (cells, tag) => {
    const risk = layout === 'severity' && tag === 'td' && isRisk(cells);
    const html = cells.map(cell => `<${tag}>${escape(cell)}</${tag}>`).join('');
    return `<tr${risk ? ' class="tr-risk"' : ''}>${html}</tr>`;
  };
  return `<table ${attrs('table', 'table')} data-rows="${rows.length}" data-cols="${n}" data-pptx-table-mode="native" data-pptx-preview-native="true">
    <colgroup>${widths.map(w => `<col style="width:${w}%">`).join('')}</colgroup>
    <thead>${row(rows[0], 'th')}</thead><tbody>${rows.slice(1).map(c => row(c, 'td')).join('\n')}</tbody></table>`;
}

export function renderTraining(slide, index, brief, helpers) {
  const { text, shape, escape, source, folio, compareRows } = helpers;
  const items = slide.items ?? [];
  const layout = trainingLayout(slide, index === brief.slides.length - 1);
  const opening = layout === 'opening', side = layout === 'handoff';
  const title = text('title', 'tr-title', slide.title, opening || side ? 3 : 2, 'h1');
  const bar = (id, cls) => shape(id, cls, ' data-pptx-shape="line"');
  const box = id => shape(id + '-fill', 'tr-fill');
  const unit = ([topic, detail], i, cls) => {
    const id = 'item-' + (i + 1);
    return `<div class="tr-unit ${cls}">${box(id)}
      ${text(id + '-topic', 'tr-term', topic, 2)}${text(id + '-detail', 'tr-desc', detail, 3)}</div>`;
  };
  const fork = () => {
    const parts = ['root', 'joint', 'top', 'bottom'].map(k => bar('fork-' + k, 'tr-' + k));
    return `<div class="tr-fork">${parts.join('')}</div>`;
  };
  let content;
  if (opening) {
    content = `<div>${title}${text('body', 'tr-body', slide.body, 4)}</div>
      <div class="tr-command">${box('command')}${text('value', 'tr-command-value', slide.value, 2)}
      ${text('caption', 'tr-command-caption', slide.caption, 2)}</div>`;
  } else if (slide.kind === 'table') {
    const rows = slide.compare ? compareRows(slide.rows, brief.lang) : slide.rows;
    content = trainingTable(rows, layout, helpers);
  } else if (layout === 'branch' || layout === 'stop-condition') {
    const primary = layout === 'branch' ? 0 : 2;
    content = items.map((item, i) => unit(item, i, i === primary ? 'tr-primary' : 'tr-secondary')).join('') + fork();
  } else if (layout === 'sequence' || layout === 'metrics') {
    content = items.map(([phase, action, detail], i) => {
      const id = 'item-' + (i + 1);
      const dot = layout === 'sequence' ? shape(id + '-dot', 'tr-dot', ' data-pptx-shape="ellipse"') : '';
      return `<div class="tr-stage">${text(id + '-period', 'tr-stage-label', phase, 1)}
        <div class="tr-track">${shape(id + '-rule', 'tr-guide')}${dot}</div>
        ${text(id + '-action', 'tr-term', action, 2)}${text(id + '-detail', 'tr-desc', detail, 3)}</div>`;
    }).join('');
  } else if (layout === 'shared-check') {
    content = items.map((item, i) => unit(item, i, i ? 'tr-specific' : 'tr-common')).join('') + fork();
  } else {
    content = items.map(([topic, detail], i) => {
      const id = 'item-' + (i + 1);
      const state = layout === 'decision' ? (isStop(topic) ? 'tr-stop' : isHold(topic) ? 'tr-wait' : 'tr-go') : '';
      return `<div class="tr-entry ${state}">${shape(id + '-rule', 'tr-guide')}
        <div class="tr-key">${state ? box(id) : ''}${text(id + '-topic', 'tr-term', topic, 2)}</div>
        ${text(id + '-detail', 'tr-desc', detail, 2)}</div>`;
    }).join('');
  }
  return `<section class="slide training tr-${layout}" data-pptx-slide data-layout="training-${layout}" data-size="${items.length}" aria-label="${escape(slide.title)}">
    ${side ? shape('side', 'tr-side') : ''}
    <header><div class="tr-kicker">${shape('marker', 'tr-marker')}${text('label', 'tr-label', slide.label, 1)}</div>${opening ? '' : title}</header>
    <main style="--n:${items.length || 1}">${content}</main>
    ${opening ? '' : `<div class="tr-note">${shape('note-mark', 'tr-note-mark')}${text('note', 'tr-note-copy', slide.note, 2)}</div>`}
    ${shape('footer-rule', 'rule foot-rule')}
    <footer>${text('source', 'source-note', source, 1)}${text('page', 'page-num', folio, 1)}</footer>
  </section>`;
}
