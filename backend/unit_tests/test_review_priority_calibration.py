from pathlib import Path

import pytest

from app.models.enums import DocumentCheckJobStatus
from app.services.review_priority import PriorityLevel, assess_priority
from app.services.review_priority_calibration import (
    DEFAULT_RULES,
    WorkMetrics,
    agreement,
    build_rules,
    level_of,
    quantile,
    read_labels,
    suggest_red_thresholds,
)
from scripts.calibrate_review_priority import main
from test_document_headings import package


def work(name, paragraphs, errors, warnings):
    return WorkMetrics(name=name, paragraph_count=paragraphs, errors=errors, warnings=warnings, truncated=False)


def test_quantile_interpolates_and_handles_empty_and_single_values():
    assert quantile([], 50) is None
    assert quantile([7], 90) == 7
    assert quantile([1, 2, 3, 4], 50) == 2.5
    assert quantile([0, 10], 25) == 2.5
    assert quantile([5, 1, 3], 100) == 5


def test_density_thresholds_can_be_overridden_without_changing_defaults():
    kwargs = dict(job_status=DocumentCheckJobStatus.COMPLETED, error_count=10, warning_count=0, findings_truncated=False,
                  paragraph_count=100, similarity_percent=None)
    assert assess_priority(**kwargs).level == PriorityLevel.YELLOW  # 10 errors/100 < default 15
    assert assess_priority(**kwargs, red_errors_per_100=10.0).level == PriorityLevel.RED
    assert assess_priority(**kwargs, red_errors_per_100=10.01).level == PriorityLevel.YELLOW


def test_suggested_thresholds_separate_urgent_works_from_the_rest():
    works = [work("a", 100, 0, 0), work("b", 100, 0, 30), work("c", 100, 2, 60), work("d", 100, 20, 150), work("e", 100, 40, 300)]
    labels = {"a": "clean", "b": "remarks", "c": "remarks", "d": "urgent", "e": "urgent"}
    suggestion = suggest_red_thresholds(works, labels)
    assert suggestion["misclassified_red"] == 0
    never = float("inf")
    red_errors = suggestion["red_errors_per_100"] if suggestion["red_errors_per_100"] is not None else never
    red_issues = suggestion["red_issues_per_100"] if suggestion["red_issues_per_100"] is not None else never
    for item in works:  # RED exactly where the teacher said "urgent"
        assert (level_of(item, red_errors, red_issues) == PriorityLevel.RED) == (labels[item.name] == "urgent")
    assert agreement(works, labels, red_errors, red_issues)["red_false_positive"] == 0


def test_inseparable_labels_report_the_unavoidable_errors_and_none_without_labels():
    works = [work("a", 100, 30, 0), work("b", 100, 30, 0)]
    suggestion = suggest_red_thresholds(works, {"a": "urgent", "b": "clean"})
    assert suggestion["misclassified_red"] == 1
    assert suggest_red_thresholds(works, {}) is None
    assert suggest_red_thresholds([work("x", 0, 0, 0)], {"x": "clean"}) is None  # no paragraphs: density unknown


def test_label_file_is_validated(tmp_path):
    good = tmp_path / "labels.csv"
    good.write_text("file,label\nOne.docx, Urgent \ntwo.docx,clean\n", encoding="utf-8")
    assert read_labels(good) == {"One.docx": "urgent", "two.docx": "clean"}
    bad = tmp_path / "bad.csv"
    bad.write_text("file,label\nx.docx,maybe\n", encoding="utf-8")
    with pytest.raises(ValueError, match="Unknown label"):
        read_labels(bad)


def test_default_rules_build_into_analyzer_rules():
    assert [rule.rule_type.value for rule in build_rules(DEFAULT_RULES)] == [
        "PAGE_FORMAT_MARGINS", "FONTS_SIZES", "PARAGRAPH_SPACING_INDENTS"]


def _write_docx(path: Path, body: str) -> None:
    path.write_bytes(package(body).read())


GOOD = ('<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="360" w:lineRule="auto"/><w:ind w:left="0" w:firstLine="709"/>'
        '<w:jc w:val="both"/></w:pPr><w:r><w:t>Normal body paragraph.</w:t></w:r></w:p>')
BAD = '<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:t>Badly formatted paragraph.</w:t></w:r></w:p>'


def test_cli_prints_distribution_agreement_and_writes_csv(tmp_path, capsys):
    folder = tmp_path / "works"
    folder.mkdir()
    _write_docx(folder / "clean.docx", GOOD * 5)
    _write_docx(folder / "bad.docx", BAD * 5)
    (tmp_path / "labels.csv").write_text("file,label\nclean.docx,clean\nbad.docx,urgent\n", encoding="utf-8")

    code = main([str(folder), "--labels", str(tmp_path / "labels.csv"), "--csv", str(tmp_path / "out.csv")])

    output = capsys.readouterr().out
    assert code == 0
    assert "clean.docx" in output and "bad.docx" in output
    assert "Works: 2" in output and "p90=" in output
    assert "Suggested:" in output and "Similarity is not calibrated here" in output
    rows = (tmp_path / "out.csv").read_text(encoding="utf-8").splitlines()
    assert rows[0].startswith("file,paragraphs,errors,warnings") and len(rows) == 3


def test_cli_rejects_empty_folder_and_unknown_label_files(tmp_path, capsys):
    assert main([str(tmp_path)]) == 2
    folder = tmp_path / "works"
    folder.mkdir()
    _write_docx(folder / "a.docx", GOOD)
    (tmp_path / "labels.csv").write_text("file,label\nmissing.docx,clean\n", encoding="utf-8")
    assert main([str(folder), "--labels", str(tmp_path / "labels.csv")]) == 2
    assert "missing.docx" in capsys.readouterr().err
