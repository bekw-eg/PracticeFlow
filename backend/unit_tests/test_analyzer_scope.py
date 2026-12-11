"""Body-text layout rules must not judge table cells, captions or headings."""
from app.models.enums import CheckRuleType
from app.services.document_analyzer import analyze_document
from app.services.document_paragraphs import auxiliary_kind
from test_document_analyzer import _rule
from test_document_headings import HEADING_STYLES, package

LAYOUT = {"line_spacing": 1.5, "space_before_pt": 0.0, "space_after_pt": 0.0, "first_line_indent_mm": 12.5,
          "left_indent_mm": 0.0, "right_indent_mm": 0.0, "alignment": "JUSTIFY"}
FONTS = {"allowed_fonts": ["Times New Roman"], "min_size_pt": 14.0, "max_size_pt": 14.0}
GOOD_PPR = '<w:pPr><w:spacing w:before="0" w:after="0" w:line="360" w:lineRule="auto"/><w:ind w:left="0" w:firstLine="709"/><w:jc w:val="both"/></w:pPr>'
BAD_PPR = '<w:pPr><w:spacing w:before="0" w:after="0" w:line="360" w:lineRule="auto"/><w:ind w:left="0"/><w:jc w:val="center"/></w:pPr>'


def para(text, ppr=GOOD_PPR, rpr=""):
    return f'<w:p>{ppr}<w:r>{rpr}<w:t>{text}</w:t></w:r></w:p>'


def layout(body, styles="", overrides=None):
    findings, _ = analyze_document(package(body, styles), [_rule(CheckRuleType.PARAGRAPH_SPACING_INDENTS, LAYOUT)],
                                   max_findings=100, paragraph_overrides=overrides)
    return findings


def flagged(findings):
    return sorted({finding.location["paragraph_index"] for finding in findings})


def test_table_cell_paragraphs_are_not_judged_as_body_text():
    table = f'<w:tbl><w:tr><w:tc>{para("1.1", BAD_PPR)}</w:tc><w:tc>{para("Page 5", BAD_PPR)}</w:tc></w:tr></w:tbl>'
    body = table + para("Ordinary paragraph that is badly aligned", BAD_PPR)
    assert flagged(layout(body)) == [4]  # cover=1, table cells=2-3, body=4


def test_captions_by_text_and_by_style_are_skipped():
    styles = HEADING_STYLES + ('<w:style w:type="paragraph" w:styleId="Caption"><w:name w:val="caption"/></w:style>')
    caption_by_style = '<w:p><w:pPr><w:pStyle w:val="Caption"/></w:pPr><w:r><w:t>Some label</w:t></w:r></w:p>'
    body = "".join([para("Сурет 2.1. Жобаның құрылымы", BAD_PPR), para("Table 3 - Results", BAD_PPR),
                    para("Рисунок 4 - Схема", BAD_PPR), caption_by_style, para("Not a caption, badly aligned", BAD_PPR)])
    assert flagged(layout(body, styles)) == [6]


def test_headings_are_skipped_even_without_a_heading_rule():
    body = para("Chapter title", '<w:pPr><w:pStyle w:val="Heading1"/><w:jc w:val="center"/></w:pPr>') + para("Body", BAD_PPR)
    assert flagged(layout(body, HEADING_STYLES)) == [3]


def test_manual_body_override_makes_auxiliary_paragraphs_count_again():
    table = f'<w:tbl><w:tr><w:tc>{para("1.1", BAD_PPR)}</w:tc></w:tr></w:tbl>'
    body = table + para("Сурет 2.1. Подпись", BAD_PPR) + para("Chapter", '<w:pPr><w:pStyle w:val="Heading1"/></w:pPr>')
    assert flagged(layout(body, HEADING_STYLES)) == []
    assert flagged(layout(body, HEADING_STYLES, {"2": "BODY", "3": "BODY", "4": "BODY"})) == [2, 3, 4]


def test_fonts_rule_still_covers_tables_and_captions_but_not_headings():
    comic = '<w:rPr><w:rFonts w:ascii="Comic Sans MS" w:hAnsi="Comic Sans MS"/></w:rPr>'
    big = '<w:rPr><w:sz w:val="48"/></w:rPr>'
    body = (f'<w:tbl><w:tr><w:tc>{para("cell", rpr=comic)}</w:tc></w:tr></w:tbl>'
            + para("Сурет 1. Caption", rpr=comic)
            + para("Heading in 24pt", '<w:pPr><w:pStyle w:val="Heading1"/></w:pPr>', big))
    findings, _ = analyze_document(package(body, HEADING_STYLES), [_rule(CheckRuleType.FONTS_SIZES, FONTS)], max_findings=100)
    assert {f.code for f in findings} == {"FONT_NOT_ALLOWED"}
    assert flagged(findings) == [2, 3]  # table cell and caption, not the heading


def test_inherited_values_are_marked_and_direct_values_are_not():
    styles = HEADING_STYLES + ('<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/>'
                               '<w:pPr><w:spacing w:before="0" w:after="0" w:line="360" w:lineRule="auto"/>'
                               '<w:ind w:left="113"/><w:jc w:val="left"/></w:pPr></w:style>')
    direct = '<w:pPr><w:ind w:left="113" w:firstLine="709"/><w:jc w:val="left"/></w:pPr>'
    findings = layout(para("Inherits everything", '<w:pPr><w:ind w:firstLine="709"/></w:pPr>') + para("Direct", direct), styles)
    by_paragraph = {}
    for finding in findings:
        by_paragraph.setdefault(finding.location["paragraph_index"], {})[finding.property_name] = finding.actual
    inherited_paragraph, direct_paragraph = by_paragraph[2], by_paragraph[3]
    assert inherited_paragraph["left_indent"] == {"value": 1.993, "unit": "mm", "inherited": True}
    assert inherited_paragraph["alignment"]["inherited"] is True
    assert "inherited" not in direct_paragraph["left_indent"]
    assert "inherited" not in direct_paragraph["alignment"]
    assert "first_line_indent" not in inherited_paragraph  # 709 twips is exactly the expected 12.5 mm


def test_auxiliary_kind_classifies_table_cells_captions_and_plain_text():
    import io
    import zipfile

    from app.services.document_analyzer import NS, _Styles, _xml
    source = package(f'<w:tbl><w:tr><w:tc>{para("cell")}</w:tc></w:tr></w:tbl>{para("Кесте 1")}{para("plain text")}')
    with zipfile.ZipFile(io.BytesIO(source.read())) as archive:
        document = _xml(archive.read("word/document.xml"))
        resolver = _Styles(_xml(archive.read("word/styles.xml")), None)
    kinds = [auxiliary_kind(p, resolver) for p in document.findall(".//w:p", NS)]
    assert kinds == [None, "TABLE_CELL", "CAPTION", None]


def test_singular_appendix_titles_are_recognized_as_headings():
    from app.services.document_paragraphs import inspect_paragraphs
    for title in ("ҚОСЫМША", "ПРИЛОЖЕНИЕ", "APPENDIX"):
        types = {item["paragraph_index"]: item["paragraph_type"] for item in inspect_paragraphs(package(para(title) + para("Body text")))}
        assert types[2] == "HEADING_1", title
        assert types[3] == "BODY"
