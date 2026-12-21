# Review the rendered presentation

## 1. Keep the previous version

Work in a new directory. For a revision, keep the actual previous PPTX as a baseline. For replacing a reference, use the current bundled file and the same source, page order and content scope. When a design has changed repeatedly, also compare with the last approved design that established the intended style. Evaluate a genuinely new story on its own. Never substitute a different topic or a new export of the candidate for the baseline.

## 2. Render the final file

Use the same fonts and rendering engine for every version. Use Python 3 with PyMuPDF (the `fitz` module) and LibreOffice on PATH for the check below. The presentation command and sample builders prepare a new `visual-review` folder beside the PPTX when available. For a revision pass `--baseline=previous.pptx` to the presentation command. Reuse the resulting review folder. For separately authored decks or another comparison, run this from a working copy with a fresh output path.

```sh
python3 scripts/qa-design.py new.pptx --baseline=previous.pptx --out=review --charcoal
```

Omit `--baseline` for a new story. Use `--charcoal` only for the charcoal design. Check `report.json` for page count, unmatched text, possible glyph issues, off-slide text, large changes to headline size and aspect ratio. In charcoal, also check warnings about lost yellow emphasis, light pages turning dark or every page turning dark. The percentages describe the rendered pixels. They are diagnostic clues. A warning requires inspection, and zero warnings still requires inspection.

If LibreOffice is unavailable, inspect a PowerPoint export and run the check on the exported PDFs if possible. PDF review cannot certify a PPTX for replacement. If rendering is unavailable, retain the previous reference, state exactly what could be checked and label the candidate unreviewed. Do not claim PowerPoint validation from another renderer.

## 3. Inspect every page

Compare at presentation and thumbnail size. A topic should outrank counts of topics and pending statuses. Check adjacent slides for repeated color fields, competing accents and chart contrast. Keep product names intact and leave room between headings and rules. Check each role, period, credit and decision against the source, including the displayed copy and notes in presented.json. Test both the narrow preview and the full-size export.

Read the complete sequence once at thumbnail size, then open each `candidate-*.png` at presentation size. For a revision open each `compare-*.png` with the baseline on the left, candidate on the right. Review each slide against the source, including notes. Seek a separate review with version names hidden for a disputed redesign.

- Can a viewer see the main point and the evidence before the background draws attention? Does each slide serve its own purpose? Keep useful changes in pace across the deck.
- Check reading order, Korean word breaks, type size, alignment, spacing, contrast, clipping and font substitution. Read the smallest meaningful labels at the intended viewing distance.
- Check scope, units, sign, time period, chart scales, direction of arrows, comparison bases and unmeasured cases. Distinguish a result from a target and a proposal from a decision.
- Inspect the exported objects. Keep labels, data tables and charts editable as requested. Verify that the visible result agrees with the HTML and notes. Preserve necessary qualifications when shortening a title.
- If any page is weaker, mark it `revise`, fix the cause, rerender into a new folder and inspect the full deck again. Do not offset a weaker page with a stronger cover.

### Review structure across the deck

Run `node scripts/qa-layout.mjs deck.html --json` for a measured check. When the previous HTML has the same scope, also use `--compare=previous.html`. Inspect repeated title and subtitle positions (`uniform-heading`), recurring content geometry (`recurring-body`) and repeated card groups (`recurring-panels`). A one-word change or recoloring can leave a repetitive pattern. Keep stable coordinates for period comparisons. Compare the actual meaning, scale and reading order. Resolve unnecessary repetition by choosing a more consequential visual or removing a redundant line. Leave a sound slide alone when its layout serves the audience.

## 4. Record a decision

Edit only the draft `review.json` in the review folder. Keep the report, page order, images and warning IDs intact. For each page enter a concrete `reason` describing what the viewer can see and a `verdict` of `better` or `equivalent` against a baseline, or `pass` for a new presentation. Record a specific `resolution` for each warning. Page 0 refers to the whole deck. Only after inspection, set the overall `verdict` to `accept` and explain the `rationale`. A script checks completeness and file identity. The reviewer makes the design judgment.

## 5. Verify before delivery or replacement

```sh
python3 scripts/check-design.py review new.pptx --baseline=previous.pptx
```

For a new deck omit `--baseline`. For an authorized reference replacement, provide the current source file with `--source=source.txt --stage=approved` to this command with both PPTX files. Use a fresh folder. The command blocks incomplete reviews, unresolved warnings, render errors and changed files, then copies the reviewed candidate into that folder under the previous filename. It leaves the original intact. Replace the reference only from this approved copy, update its preview from the same rendered pages and verify regeneration from the matching source. A changed input or preview needs a fresh review.

## Evidence signoff

Run the fact check before rendering. Keep facts-report.json beside the deck. A blocking finding requires a corrected rebuild. For a pending draft, review each issue in review.json content.checks and enter its resolution. Set content.verdict to accept with a written rationale only after checking the source. Check slide roles and transitions, then assess visual quality separately. A standalone rendering without evidence is for diagnosis only.
