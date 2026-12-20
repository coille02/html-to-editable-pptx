#!/usr/bin/env python3
"""Check an actual visual review. Optionally stage a reviewed replacement in a new folder."""
import argparse
import hashlib
import json
from pathlib import Path
import sys


def digest(path):
    with path.open('rb') as f:
        h = hashlib.sha256()
        for block in iter(lambda: f.read(1 << 20), b''):
            h.update(block)
        return h.hexdigest()


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def comment(value):
    return isinstance(value, str) and value.strip().lower() not in ('', 'ok', 'pending', 'pass', 'todo', '-')


def check(folder, candidate, baseline=None, stage=None):
    # No inferred design approval. Each review is bound to the pair of rendered files.
    report_file = folder/'report.json'
    report = json.loads(report_file.read_text(encoding='utf8'))
    review = json.loads((folder/'review.json').read_text(encoding='utf8'))
    require(report['schema'] == 1 and review['reportSha256'] == digest(report_file), 'Review and report do not match.')
    require(not report['errors'], 'Fix render errors first.')
    require(report['candidate']['sha256'] == digest(candidate), 'Candidate changed. Render and review again.')
    require(bool(baseline) == bool(report['baseline']), 'Provide the exact baseline used to render this comparison.')
    if baseline:
        require(report['baseline']['sha256'] == digest(baseline), 'Baseline changed. Compare against the current reference.')
    count = report['candidate']['pages']
    require(count and count == len(report['slides']) == len(review['slides']), 'Missing review pages.')
    for i, (render, result) in enumerate(zip(report['slides'], review['slides']), 1):
        require(render['page'] == result['page'] == i, 'Review page order differs.')
        for key in ('candidate', 'baseline') if baseline else ('candidate',):
            item = render[key]
            require(digest(folder/item['image']) == item['imageSha256'], f'Render changed on page {i}.')
        if baseline:
            require(digest(folder/render['comparison']) == render['pairSha256'], f'Comparison changed on page {i}.')
        require(result['verdict'] in (('better', 'equivalent') if baseline else ('pass',)),
                f'Page {i} still requires review or revision.')
        require(comment(result['reason']), f'Page {i} requires a specific observation.')
    require(len(review['warnings']) == len(report['warnings']), 'Review every warning.')
    for note, warning in zip(review['warnings'], report['warnings']):
        require(all(note[k] == warning[k] for k in ('page', 'code')) and comment(note['resolution']),
                f"Unresolved warning on page {warning['page']}, {warning['code']}.")
    require(review['verdict'] == 'accept' and comment(review['rationale']), 'Deck decision still pending.')
    if stage:
        require(baseline and candidate.suffix.lower() == baseline.suffix.lower() == '.pptx',
                'Staging requires a PPTX candidate and a PPTX baseline.')
        require(baseline.resolve() != candidate.resolve(), 'Keep the original reference separate.')
        # A new staging directory protects the current reference and unrelated files.
        data = candidate.read_bytes()
        require(hashlib.sha256(data).hexdigest() == report['candidate']['sha256'], 'Candidate changed during review.')
        stage.mkdir(exist_ok=False)
        with (stage/baseline.name).open('xb') as f:
            f.write(data)
    return count


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('review_dir', type=Path)
    parser.add_argument('candidate', type=Path)
    parser.add_argument('--baseline', type=Path)
    parser.add_argument('--stage', type=Path, help='New staging folder, for a replacement PPTX only')
    a = parser.parse_args()
    try:
        n = check(a.review_dir, a.candidate, a.baseline, a.stage)
    except (OSError, ValueError, TypeError, KeyError) as exc:
        sys.exit('Design review blocked: ' + str(exc))
    print(f'Visual review recorded for {n} pages. Current reference unchanged.')


if __name__ == '__main__':
    main()
