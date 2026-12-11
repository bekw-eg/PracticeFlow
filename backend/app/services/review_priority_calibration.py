"""Offline calibration of the priority-queue thresholds on a folder of DOCX files.

Pure helpers plus a loader around the analyzer; no database. The CLI is
``backend/scripts/calibrate_review_priority.py``. Local similarity needs a
corpus of uploaded works, so only formatting density is calibrated here.
"""
from __future__ import annotations

import csv
import json
import math
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from app.models.enums import CheckRuleSeverity, CheckRuleType, DocumentCheckJobStatus
from app.services.document_analyzer import AnalyzerRule, analyze_document
from app.services.review_priority import (
    RED_ERRORS_PER_100_PARAGRAPHS,
    RED_ISSUES_PER_100_PARAGRAPHS,
    PriorityLevel,
    assess_priority,
)

# Teacher labels and the level each one is expected to produce.
LABEL_TO_LEVEL = {"urgent": PriorityLevel.RED, "remarks": PriorityLevel.YELLOW, "clean": PriorityLevel.GREEN}
MAX_FINDINGS = 20_000

# A typical college profile: margins and fonts are errors, paragraph layout a warning.
DEFAULT_RULES: list[dict[str, Any]] = [
    {"rule_type": "PAGE_FORMAT_MARGINS", "severity": "ERROR", "config": {
        "page_size": "A4", "orientation": "PORTRAIT",
        "margins": {"top_mm": 20.0, "right_mm": 15.0, "bottom_mm": 20.0, "left_mm": 30.0},
        "width_mm": None, "height_mm": None}},
    {"rule_type": "FONTS_SIZES", "severity": "ERROR", "config": {
        "allowed_fonts": ["Times New Roman"], "min_size_pt": 14.0, "max_size_pt": 14.0}},
    {"rule_type": "PARAGRAPH_SPACING_INDENTS", "severity": "WARNING", "config": {
        "line_spacing": 1.5, "space_before_pt": 0.0, "space_after_pt": 0.0, "first_line_indent_mm": 12.5,
        "left_indent_mm": 0.0, "right_indent_mm": 0.0, "alignment": "JUSTIFY"}},
]


@dataclass(frozen=True)
class WorkMetrics:
    name: str
    paragraph_count: int
    errors: int
    warnings: int
    truncated: bool

    @property
    def errors_per_100(self) -> float | None:
        return round(self.errors * 100 / self.paragraph_count, 2) if self.paragraph_count > 0 else None

    @property
    def issues_per_100(self) -> float | None:
        return round((self.errors + self.warnings) * 100 / self.paragraph_count, 2) if self.paragraph_count > 0 else None


def build_rules(items: list[dict[str, Any]]) -> list[AnalyzerRule]:
    rules = []
    for item in items:
        rules.append(AnalyzerRule(
            id=uuid.uuid4(), rule_type=CheckRuleType(item["rule_type"]), category=item.get("category", "formatting"),
            severity=CheckRuleSeverity(item["severity"]), config=item["config"]))
    return rules


def load_rules(path: Path | None) -> list[AnalyzerRule]:
    return build_rules(json.loads(path.read_text(encoding="utf-8")) if path else DEFAULT_RULES)


def measure(path: Path, rules: list[AnalyzerRule]) -> WorkMetrics:
    findings, summary = analyze_document(path, rules, max_findings=MAX_FINDINGS)
    return WorkMetrics(
        name=path.name,
        paragraph_count=int(summary.get("paragraph_count") or 0),
        errors=sum(1 for f in findings if f.severity == CheckRuleSeverity.ERROR),
        warnings=sum(1 for f in findings if f.severity == CheckRuleSeverity.WARNING),
        truncated=bool(summary["findings_truncated"]),
    )


def quantile(values: list[float], percent: float) -> float | None:
    """Linear-interpolated percentile; None for an empty sample."""
    if not values:
        return None
    ordered = sorted(values)
    position = (len(ordered) - 1) * percent / 100
    low, high = math.floor(position), math.ceil(position)
    return round(ordered[low] + (ordered[high] - ordered[low]) * (position - low), 2)


def read_labels(path: Path) -> dict[str, str]:
    """CSV with a header ``file,label``; labels: urgent, remarks or clean."""
    labels: dict[str, str] = {}
    with path.open(encoding="utf-8", newline="") as handle:
        for row in csv.DictReader(handle):
            label = (row.get("label") or "").strip().lower()
            if label not in LABEL_TO_LEVEL:
                raise ValueError(f"Unknown label {label!r} for {row.get('file')!r}; use urgent, remarks or clean")
            labels[(row.get("file") or "").strip()] = label
    return labels


def level_of(work: WorkMetrics, red_errors: float = RED_ERRORS_PER_100_PARAGRAPHS,
             red_issues: float = RED_ISSUES_PER_100_PARAGRAPHS) -> PriorityLevel:
    return assess_priority(
        job_status=DocumentCheckJobStatus.COMPLETED, error_count=work.errors, warning_count=work.warnings,
        findings_truncated=work.truncated, paragraph_count=work.paragraph_count, similarity_percent=None,
        red_errors_per_100=red_errors, red_issues_per_100=red_issues,
    ).level


def agreement(works: list[WorkMetrics], labels: dict[str, str], red_errors: float, red_issues: float) -> dict[str, Any]:
    """Compare levels with teacher labels; RED must appear exactly on "urgent" works."""
    confusion: dict[str, dict[str, int]] = {label: {} for label in LABEL_TO_LEVEL}
    red_false_positive = red_false_negative = matched = 0
    for work in works:
        label = labels.get(work.name)
        if label is None:
            continue
        matched += 1
        level = level_of(work, red_errors, red_issues)
        confusion[label][level.value] = confusion[label].get(level.value, 0) + 1
        is_red = level == PriorityLevel.RED
        red_false_positive += int(is_red and label != "urgent")
        red_false_negative += int(not is_red and label == "urgent")
    return {"matched": matched, "confusion": confusion, "red_false_positive": red_false_positive,
            "red_false_negative": red_false_negative}


def suggest_red_thresholds(works: list[WorkMetrics], labels: dict[str, str]) -> dict[str, Any] | None:
    """Grid-search the density thresholds that put RED exactly on the "urgent" works.

    Candidates are the observed densities (a threshold equal to a work's density
    includes it) plus "never". Ties prefer fewer false RED, then higher thresholds.
    """
    labelled = [w for w in works if w.name in labels and w.errors_per_100 is not None]
    if not labelled:
        return None
    never = float("inf")
    error_candidates = sorted({w.errors_per_100 for w in labelled if w.errors_per_100}) + [never]
    issue_candidates = sorted({w.issues_per_100 for w in labelled if w.issues_per_100}) + [never]
    best: tuple | None = None
    for red_errors in error_candidates:
        for red_issues in issue_candidates:
            result = agreement(labelled, labels, red_errors, red_issues)
            wrong = result["red_false_positive"] + result["red_false_negative"]
            key = (wrong, result["red_false_positive"], -min(red_errors, 1e9), -min(red_issues, 1e9))
            if best is None or key < best[0]:
                best = (key, red_errors, red_issues, result)
    assert best is not None
    _, red_errors, red_issues, result = best
    return {"red_errors_per_100": None if red_errors == never else red_errors,
            "red_issues_per_100": None if red_issues == never else red_issues,
            "misclassified_red": result["red_false_positive"] + result["red_false_negative"], **result}
