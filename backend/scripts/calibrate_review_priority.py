"""Calibrate the priority-queue density thresholds on a folder of DOCX works.

Usage (from the backend directory):
    python -m scripts.calibrate_review_priority DOCX_DIR [--labels labels.csv] [--rules rules.json] [--csv out.csv]

``labels.csv`` has the header ``file,label`` (label: urgent, remarks or clean).
Without labels only the distribution is printed. Works never leave this machine:
nothing is uploaded and no database is used. See docs/REVIEW_PRIORITY_QUEUE.md.
"""
from __future__ import annotations

import argparse
import csv
import sys
from pathlib import Path

from app.services.review_priority import RED_ERRORS_PER_100_PARAGRAPHS, RED_ISSUES_PER_100_PARAGRAPHS
from app.services.review_priority_calibration import (
    agreement,
    level_of,
    load_rules,
    measure,
    quantile,
    read_labels,
    suggest_red_thresholds,
)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("docx_dir", type=Path)
    parser.add_argument("--labels", type=Path)
    parser.add_argument("--rules", type=Path, help="JSON list of rules; defaults to a typical college profile")
    parser.add_argument("--csv", type=Path, help="write the per-work table to this CSV file")
    args = parser.parse_args(argv)

    files = sorted(args.docx_dir.glob("*.docx"))
    if not files:
        print(f"No .docx files in {args.docx_dir}", file=sys.stderr)
        return 2
    rules = load_rules(args.rules)
    works = [measure(path, rules) for path in files]
    labels = read_labels(args.labels) if args.labels else {}
    unknown = sorted(set(labels) - {w.name for w in works})
    if unknown:
        print(f"Labels without a file: {', '.join(unknown)}", file=sys.stderr)
        return 2

    print(f"{'file':40} {'par':>5} {'err':>5} {'warn':>5} {'err/100':>8} {'iss/100':>8} {'level':>7} {'label':>8}")
    for work in works:
        print(f"{work.name[:40]:40} {work.paragraph_count:5d} {work.errors:5d} {work.warnings:5d} "
              f"{work.errors_per_100 if work.errors_per_100 is not None else '-':>8} "
              f"{work.issues_per_100 if work.issues_per_100 is not None else '-':>8} "
              f"{level_of(work).value:>7} {labels.get(work.name, ''):>8}")
    errors = [w.errors_per_100 for w in works if w.errors_per_100 is not None]
    issues = [w.issues_per_100 for w in works if w.issues_per_100 is not None]
    print(f"\nWorks: {len(works)}")
    for name, values in (("errors/100", errors), ("issues/100", issues)):
        print(f"{name:11} " + "  ".join(f"p{p}={quantile(values, p)}" for p in (25, 50, 75, 90)))
    print(f"Current RED thresholds: errors/100 >= {RED_ERRORS_PER_100_PARAGRAPHS}, issues/100 >= {RED_ISSUES_PER_100_PARAGRAPHS}")

    if labels:
        current = agreement(works, labels, RED_ERRORS_PER_100_PARAGRAPHS, RED_ISSUES_PER_100_PARAGRAPHS)
        print(f"\nWith current thresholds ({current['matched']} labelled): falsely RED={current['red_false_positive']}, "
              f"missed urgent={current['red_false_negative']}")
        for label, levels in current["confusion"].items():
            print(f"  {label:8} -> {levels or '-'}")
        suggestion = suggest_red_thresholds(works, labels)
        if suggestion:
            print(f"\nSuggested: errors/100 >= {suggestion['red_errors_per_100']}, issues/100 >= {suggestion['red_issues_per_100']} "
                  f"(None = never) -> misclassified RED: {suggestion['misclassified_red']} of {suggestion['matched']}")
        print("Similarity is not calibrated here: it needs a corpus of works uploaded to the system.")
    if args.csv:
        with args.csv.open("w", encoding="utf-8", newline="") as handle:
            writer = csv.writer(handle)
            writer.writerow(["file", "paragraphs", "errors", "warnings", "errors_per_100", "issues_per_100", "label"])
            for work in works:
                writer.writerow([work.name, work.paragraph_count, work.errors, work.warnings,
                                 work.errors_per_100, work.issues_per_100, labels.get(work.name, "")])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
