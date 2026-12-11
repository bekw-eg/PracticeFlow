"""A paragraph that repeats a title from the document's own table of contents is a heading."""
from app.services.document_analyzer import NS
from app.services.document_paragraphs import inspect_paragraphs
from test_document_headings import package

CENTERED = '<w:pPr><w:jc w:val="center"/></w:pPr>'


def para(text, ppr=""):
    return f"<w:p>{ppr}<w:r><w:t>{text}</w:t></w:r></w:p>"


def cell(text):
    return f"<w:tc>{para(text)}</w:tc>"


def row(*cells):
    return "<w:tr>" + "".join(cell(c) for c in cells) + "</w:tr>"


def types_by_text(body):
    """{paragraph text: [types]} for every non-empty paragraph after the cover page."""
    import io
    import zipfile

    from app.services.document_analyzer import _xml
    source = package(body)
    data = source.read()
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        document = _xml(archive.read("word/document.xml"))
    texts = ["".join(p.itertext()).strip() for p in document.findall(".//w:p", NS)]
    result: dict[str, list[str]] = {}
    for item in inspect_paragraphs(io.BytesIO(data)):
        text = texts[item["paragraph_index"] - 1]
        if text:
            result.setdefault(text, []).append(item["paragraph_type"])
    return result


def test_unnumbered_centered_heading_matching_a_table_toc_entry_gets_its_level():
    toc = ("<w:tbl>" + row("1.1", "Веб-портфолио ұғымы және оның маңызы", "5") + row("2", "Жобалау әдістемесі", "10")
           + row("2.3.1", "Деректер қорының құрылымы", "12") + "</w:tbl>")
    body = (para("МАЗМҰНЫ") + toc + para("Веб-портфолио ұғымы және оның маңызы", CENTERED)
            + para("Жобалау әдістемесі") + para("Деректер қорының құрылымы") + para("Бұл жай ғана мәтін абзацы."))
    types = types_by_text(body)
    # The first occurrence is the table cell (stays BODY), the second the real heading.
    assert types["Веб-портфолио ұғымы және оның маңызы"] == ["BODY", "HEADING_2"]
    assert types["Жобалау әдістемесі"] == ["BODY", "HEADING_1"]
    assert types["Деректер қорының құрылымы"] == ["BODY", "HEADING_3"]
    assert types["Бұл жай ғана мәтін абзацы."] == ["BODY"]


def test_line_style_toc_entries_are_read_and_toc_lines_themselves_stay_body():
    line = ('<w:p><w:r><w:t>1.2 Тақырып атауы мысалы</w:t></w:r><w:r><w:tab/></w:r><w:r><w:t>8</w:t></w:r></w:p>')
    body = para("Содержание") + line + para("Тақырып атауы мысалы") + para("Мәтін абзацы.")
    types = types_by_text(body)
    assert types["Тақырып атауы мысалы"] == ["HEADING_2"]
    assert types["1.2 Тақырып атауы мысалы8"] == ["BODY"]
    assert types["Мәтін абзацы."] == ["BODY"]


def test_text_that_only_contains_a_toc_title_or_has_no_toc_stays_body():
    toc = "<w:tbl>" + row("1.1", "Жобалау әдістемесі", "5") + "</w:tbl>"
    with_toc = types_by_text(para("МАЗМҰНЫ") + toc + para("Біз жобалау әдістемесі туралы айтамыз."))
    assert with_toc["Біз жобалау әдістемесі туралы айтамыз."] == ["BODY"]
    without_toc = types_by_text(para("Жобалау әдістемесі") + para("Басқа мәтін."))
    assert without_toc["Жобалау әдістемесі"] == ["BODY"]


def test_very_short_toc_entries_and_page_numbers_are_ignored():
    toc = "<w:tbl>" + row("1", "Кіші", "3") + row("", "12", "") + "</w:tbl>"
    types = types_by_text(para("МАЗМҰНЫ") + toc + para("Кіші") + para("12"))
    assert set(types["Кіші"]) == {"BODY"}  # shorter than 6 characters: too weak a signal
    assert set(types["12"]) == {"BODY"}


def test_manual_override_still_wins_over_the_toc_match():
    import io
    toc = "<w:tbl>" + row("1.1", "Жобалау әдістемесі", "5") + "</w:tbl>"
    source = package(para("МАЗМҰНЫ") + toc + para("Жобалау әдістемесі"))
    data = source.read()
    automatic = [i for i in inspect_paragraphs(io.BytesIO(data)) if i["paragraph_type"] == "HEADING_2"]
    assert len(automatic) == 1
    index = automatic[0]["paragraph_index"]
    forced = inspect_paragraphs(io.BytesIO(data), {str(index): "BODY"})
    assert next(i for i in forced if i["paragraph_index"] == index)["paragraph_type"] == "BODY"
