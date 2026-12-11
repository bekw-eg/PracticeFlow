"""Deterministic paragraph classification using source OOXML, never target rules."""
from __future__ import annotations

import re
from collections import Counter
from typing import BinaryIO
from pathlib import Path
import zipfile

from app.services.document_analyzer import NS, W, _Styles, _attr, _xml, first_page_scope

SECTION_NAMES = {
    "введение", "заключение", "содержание", "оглавление", "список литературы",
    "список использованных источников", "список использованной литературы", "приложения",
    "кіріспе", "қорытынды", "мазмұны", "пайдаланылған әдебиеттер", "әдебиеттер тізімі",
    "пайдаланылған әдебиеттер тізімі", "қосымшалар", "қосымша", "приложение", "appendix",
    "introduction", "conclusion", "conclusions", "contents", "table of contents",
    "references", "bibliography", "appendices", "abstract",
}
CAPTION = re.compile(r"^(?:(?:рисунок|рис\.?|таблица|табл\.?|figure|fig\.?|table|сурет|кесте)\s*[\dIVX]|\d+(?:[.\-]\d+)*\s*[-–—]?\s*(?:сурет|кесте)\b)", re.I)
NUMBERED = re.compile(r"^(\d{1,3}(?:\.\d{1,3}){0,5})([.)]?)\s+(.+)$")
CHAPTER = re.compile(r"^(?:глава|раздел|chapter|тарау|бөлім)\s+[\dIVX]+\b|^\d+\s*[-–—]?\s*(?:тарау|бөлім)\b", re.I)


TOC_TITLES = {"мазмұны", "мазмұн", "содержание", "оглавление", "contents", "table of contents"}
PLAIN_NUMBER = re.compile(r"^\d{1,3}(?:\.\d{1,3}){0,5}\.?$")
PAGE_NUMBER = re.compile(r"^\d{1,4}(?:\s*[-–—]\s*\d{1,4})?$")
TRAILING_PAGE = re.compile(r"[\s.\u2026_\-–—]*\t?\s*\d{1,4}$")
TOC_STYLE = re.compile(r"toc\s*\d|оглавление|table\s*of\s*contents", re.I)


def _flat(text):
    return " ".join(text.replace("\u00a0", " ").split())


def _title_key(text):
    return _flat(text).casefold().strip(" .:\t")


def table_of_contents(document, resolver):
    """Titles listed in the document's own table of contents -> heading level.

    The TOC title is followed by table rows ("1.1 | Title | 5") or by lines
    ("1.1 Title<tab>5"). Returns ({title key: level}, set of TOC paragraphs).
    Only the first table of contents is read; nothing is returned when no
    TOC title is found.
    """
    body = document.find("w:body", NS)
    if body is None:
        return {}, set()
    children = list(body)
    start = next((i for i, child in enumerate(children)
                  if child.tag == f"{{{W}}}p" and _title_key("".join(child.itertext())) in TOC_TITLES), None)
    if start is None:
        return {}, set()
    titles: dict[str, int] = {}
    region: set = set()

    def add(number, title):
        key = _title_key(title)
        if len(key) >= 6 and key not in TOC_TITLES:
            level = min(number.rstrip(".").count(".") + 1, 6) if number else 1
            titles.setdefault(key, level)

    for child in children[start + 1:]:
        if child.tag == f"{{{W}}}tbl":
            for row in child.findall("w:tr", NS):
                region.update(row.findall(".//w:p", NS))
                cells = [_flat("".join(cell.itertext())) for cell in row.findall("w:tc", NS)]
                cells = [cell for cell in cells if cell]
                number = next((cell for cell in cells if PLAIN_NUMBER.match(cell) and "." in cell.rstrip(".")), "")
                if not number and len(cells) > 2 and PLAIN_NUMBER.match(cells[0]):
                    number = cells[0]
                titles_in_row = [cell for cell in cells if cell != number and not PAGE_NUMBER.match(cell)]
                if titles_in_row:
                    title = max(titles_in_row, key=len)
                    prefixed = NUMBERED.match(title)
                    if prefixed and not number:
                        number, title = prefixed[1], prefixed[3]
                    add(number, title)
            continue
        if child.tag != f"{{{W}}}p":
            break
        text = _flat("".join(child.itertext()))
        if not text:
            continue
        ppr = child.find("w:pPr", NS)
        style_id = _attr(ppr.find("w:pStyle", NS), "val") if ppr is not None else None
        names = " ".join((_attr(style, "styleId") or "") + " " + (_attr(style.find("w:name", NS), "val") or "")
                         for style in resolver._chain(style_id))
        is_line = child.find(".//w:tab", NS) is not None or TOC_STYLE.search(names)
        if not (is_line and TRAILING_PAGE.search(text)):
            if titles:
                break
            continue
        region.add(child)
        entry = TRAILING_PAGE.sub("", text).strip()
        numbered = NUMBERED.match(entry)
        add(numbered[1] if numbered else "", numbered[3] if numbered else entry)
    return titles, region


AUXILIARY_STYLE = re.compile(r"caption|подпись|toc\s*\d|оглавление|table\s*of\s*contents", re.I)


def auxiliary_kind(paragraph, resolver):
    """Why a paragraph is not running body text: "TABLE_CELL" or "CAPTION", else None.

    Table cells (including a table-based table of contents) and figure/table
    captions have their own conventional formatting, so layout rules written
    for body text must not judge them.
    """
    if paragraph.xpath("ancestor::w:tc", namespaces=NS):
        return "TABLE_CELL"
    ppr = paragraph.find("w:pPr", NS)
    style_id = _attr(ppr.find("w:pStyle", NS), "val") if ppr is not None else None
    names = " ".join((_attr(style, "styleId") or "") + " " + (_attr(style.find("w:name", NS), "val") or "")
                     for style in resolver._chain(style_id))
    if AUXILIARY_STYLE.search(names):
        return "CAPTION"
    text = " ".join("".join(node.text or "" for node in paragraph.findall(".//w:t", NS)).split())
    return "CAPTION" if text and CAPTION.match(text) else None


def paragraph_structure(paragraph, resolver):
    properties = resolver.paragraph_properties(paragraph)
    outline = resolver.property_node(properties, "outlineLvl")
    if outline is not None:
        value = _attr(outline, "val")
        if value is not None and value.isdigit():
            level = int(value)
            # Word 9 explicitly marks body text, overriding a heading ancestor.
            return (f"HEADING_{level + 1}" if level < 6 else "BODY"), "STRUCTURE"
    ppr = paragraph.find("w:pPr", NS)
    style_id = _attr(ppr.find("w:pStyle", NS), "val") if ppr is not None else None
    for style in resolver._chain(style_id or resolver.default_paragraph_style):
        for value in (_attr(style, "styleId"), _attr(style.find("w:name", NS), "val")):
            match = re.fullmatch(r"(?:heading|заголовок|тақырып)\s*([1-6])", value or "", re.I)
            if match:
                return f"HEADING_{match[1]}", "STRUCTURE"
    return None


def classify_paragraphs(document, resolver, overrides=None):
    overrides = overrides or {}
    scope = first_page_scope(document, resolver)
    paragraphs = document.findall(".//w:p", NS)
    records = []
    sizes = Counter()
    for paragraph in paragraphs:
        text = " ".join("".join(node.text or "" for node in paragraph.findall(".//w:t", NS)
                                if node in scope.texts).split())
        runs = [run for run in paragraph.findall(".//w:r", NS) if run in scope.runs]
        formats = [(resolver.size(resolver.run_properties(paragraph, run)), resolver.bold(paragraph, run),
                    sum(len(node.text or "") for node in run.findall(".//w:t", NS) if node in scope.texts))
                   for run in runs]
        structural = paragraph_structure(paragraph, resolver)
        if not structural or structural[0] == "BODY":
            for size, _, count in formats:
                if size:
                    sizes[size] += count
        records.append((paragraph, text, formats, structural))
    body_size = sizes.most_common(1)[0][0] if sizes else 14
    toc_titles, toc_region = table_of_contents(document, resolver)
    output = []
    for index, (paragraph, text, formats, structural) in enumerate(records, 1):
        kind, source = structural or ("BODY", "BODY")
        if structural is None and text and len(text) <= 160 and len(text.split()) <= 18 and paragraph not in toc_region:
            props = resolver.paragraph_properties(paragraph)
            ppr = paragraph.find("w:pPr", NS)
            style_id = _attr(ppr.find("w:pStyle", NS), "val") if ppr is not None else ""
            chain_names = " ".join((_attr(s, "styleId") or "") + " " + (_attr(s.find("w:name", NS), "val") or "")
                                   for s in resolver._chain(style_id))
            excluded_style = re.search(r"caption|подпись|toc\s*\d|оглавление", chain_names, re.I)
            in_table = bool(paragraph.xpath("ancestor::w:tc", namespaces=NS))
            listing = resolver.property_node(props, "numPr")
            numbered = NUMBERED.match(text)
            characters = sum(count for _, _, count in formats) or 1
            bold = sum(count for _, bold, count in formats if bold) / characters >= 0.8
            larger = sum(count for size, _, count in formats if size and size > body_size + 0.5) / characters >= 0.8
            keep = resolver.property_node(props, "keepNext")
            kept = keep is not None and (_attr(keep, "val") or "1") not in {"0", "false", "off"}
            centered = resolver.property_attr(props, "jc", "val") == "center"
            # Alignment only adds evidence; it never vetoes other heading signals.
            emphasis = bold or larger or kept or (text.isupper() and len(text) > 4)
            if not excluded_style and not in_table and not CAPTION.match(text):
                normalized = text.casefold().strip(" .:\t")
                toc_level = toc_titles.get(_title_key(numbered[3] if numbered else text))
                if normalized in SECTION_NAMES and listing is None:
                    kind, source = "HEADING_1", "HEURISTIC"
                elif CHAPTER.match(text) and not text.endswith((".", ";", ":", "?", "!")):
                    kind, source = "HEADING_1", "HEURISTIC"
                elif numbered and not text.endswith((".", ";", ":", "?", "!")):
                    level = numbered[1].count(".") + 1
                    # Bare "1. item" / automatic numbered lists need multiple
                    # heading signals; ordinary short list items stay body text.
                    list_like = listing is not None or numbered[2] in {".", ")"}
                    if (not list_like and (level > 1 or emphasis)) or (list_like and bold and (larger or kept)):
                        kind, source = f"HEADING_{min(level, 6)}", "HEURISTIC"
                elif listing is not None and bold and (larger or kept) and not text.endswith((".", ";", ":", "?", "!")):
                    # Word-generated numbering is not part of w:t. Require two
                    # additional signals to avoid promoting ordinary list items.
                    level = _attr(listing.find("w:ilvl", NS), "val") or "0"
                    if level.isdigit() and int(level) < 6 and _attr(listing.find("w:numId", NS), "val") not in {None, "0"}:
                        kind, source = f"HEADING_{int(level) + 1}", "HEURISTIC"
                elif (listing is None and len(text.split()) <= 12
                      and ((bold and larger) or (centered and kept and (bold or larger)))
                      and not text.endswith((".", ";", ":", "?", "!"))):
                    # Short custom titles need multiple signals. Centering alone,
                    # or with bold alone, cannot promote an ordinary paragraph.
                    kind, source = "HEADING_1", "HEURISTIC"
                if kind == "BODY" and toc_level is not None:
                    # The document's own table of contents lists this exact title.
                    kind, source = f"HEADING_{toc_level}", "HEURISTIC"
        automatic = kind
        if (manual := overrides.get(str(index))) is not None:
            kind, source = manual, "MANUAL"
        output.append({"paragraph_index": index, "automatic_type": automatic,
                       "paragraph_type": kind, "source": source,
                       "excluded": paragraph not in scope.paragraphs})
    return output


def inspect_paragraphs(source: str | Path | BinaryIO, overrides=None):
    with zipfile.ZipFile(source) as package:
        document = _xml(package.read("word/document.xml"))
        styles = _xml(package.read("word/styles.xml")) if "word/styles.xml" in package.namelist() else None
        theme = _xml(package.read("word/theme/theme1.xml")) if "word/theme/theme1.xml" in package.namelist() else None
    return classify_paragraphs(document, _Styles(styles, theme), overrides)
