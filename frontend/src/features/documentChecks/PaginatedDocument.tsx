import { ArrowsRightLeftIcon, DocumentTextIcon, InformationCircleIcon, MinusIcon, PlusIcon } from "@heroicons/react/24/outline";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { DocumentCheckFinding, DocumentPageLayout, ParagraphType, TeacherDocumentPreview } from "../../types/api";
import { paginateDocx, type PreviewPage } from "./paginateDocx";
import { collectPageLayout } from "./pageLayout";

export interface FindingPosition {
  pages: number[];
  excerpt: string;
}

type Props = {
  preview: TeacherDocumentPreview;
  findings: DocumentCheckFinding[];
  selectedId: string | null;
  selectionKey?: number;
  onSelect: (id: string) => void;
  onPositions: (positions: Record<string, FindingPosition>) => void;
  excludeFirstPage: boolean;
  excludedPages?: number[];
  onLayout?: (layout: DocumentPageLayout[]) => void;
  paragraphTypes?: Record<number, ParagraphType>;
  selectedParagraphIndex?: number;
  paragraphSelectionEnabled?: boolean;
  onParagraphSelect?: (paragraph: { index: number; text: string }) => void;
};

const rank = { INFO: 1, WARNING: 2, ERROR: 3 };
const EMPTY_PAGES: number[] = [];
const positiveIndex = (value: unknown) => {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : null;
};

export function PaginatedDocument({ preview, findings, selectedId, selectionKey = 0, onSelect, onPositions, excludeFirstPage,
  excludedPages = EMPTY_PAGES, onLayout, paragraphTypes, selectedParagraphIndex, paragraphSelectionEnabled, onParagraphSelect }: Props) {
  const { t } = useTranslation("documentChecks");
  const root = useRef<HTMLDivElement>(null);
  const [pages, setPages] = useState<PreviewPage[]>([]);
  const [building, setBuilding] = useState(true);
  const [failed, setFailed] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<number | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0, available: 0 });
  const fit = size.width ? Math.min(1, size.available / size.width) : 1;
  const scale = building ? 1 : zoom ?? fit;

  // Scale the finished sheets only. Layout, tab stops and page exclusions use
  // the original Word dimensions independently of the available screen width.
  useLayoutEffect(() => {
    const scroller = viewport.current;
    const sheets = root.current;
    if (building || !scroller || !sheets) return;
    const measure = () => setSize({
      width: sheets.offsetWidth,
      height: sheets.offsetHeight,
      available: scroller.clientWidth,
    });
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    observer.observe(sheets);
    return () => observer.disconnect();
  }, [building, pages]);

  const targets = useRef(new Map<string, HTMLElement[]>());

  useEffect(() => {
    const controller = new AbortController();
    if (!root.current) return;
    setBuilding(true);
    setFailed(false);
    setPages([]);
    void paginateDocx(root.current, preview, (number) => t("previewPage", { number }), t("oversizedBlock"), controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) { setPages(result); setBuilding(false); }
      }).catch(() => {
        if (!controller.signal.aborted) { setFailed(true); setBuilding(false); }
      });
    return () => controller.abort();
  }, [preview, t]);

  useEffect(() => { onLayout?.(building ? [] : collectPageLayout(pages)); }, [pages, building, onLayout]);

  useEffect(() => {
    if (building) return;
    for (const image of Array.from(root.current?.querySelectorAll<HTMLImageElement>("img[data-preview-label]") ?? [])) {
      const key = image.dataset.previewLabel;
      image.alt = key === "imageUnavailable" ? t("imageUnavailable", { defaultValue: "Image unavailable" }) : t("embeddedImage", { defaultValue: "Embedded image" });
    }
    const positions: Record<string, FindingPosition> = {};
    const targetMap = new Map<string, HTMLElement[]>();
    const groups = new Map<HTMLElement, { page: PreviewPage; items: DocumentCheckFinding[]; side?: string }>();
    const paragraphs = new Map<number, Array<{ node: HTMLElement; page: PreviewPage }>>();
    const checkedText = (node: HTMLElement) => Array.from(node.querySelectorAll<HTMLElement>('[data-check-text]:not([data-check-excluded="true"])'))
      .filter((text) => text.textContent?.trim());
    const hasCheckedContent = (node: HTMLElement) => checkedText(node).length > 0
      || !!node.querySelector('[data-check-image]:not([data-check-excluded="true"])');
    for (const page of pages) {
      page.annotations.replaceChildren();
      if (excludedPages.includes(page.number)) {
        const label = document.createElement("div");
        label.className = "pf-docx-excluded-label";
        label.textContent = t("pageExcluded");
        page.annotations.append(label);
      }
      if (excludeFirstPage && !hasCheckedContent(page.body) && page.body.querySelector('[data-check-excluded="true"]')) {
        const label = document.createElement("div");
        label.className = "pf-docx-excluded-label";
        label.textContent = t("titlePageExcluded");
        page.annotations.append(label);
      }
      page.body.querySelectorAll<HTMLElement>("[data-paragraph-index]").forEach((node) => {
        const key = Number(node.dataset.paragraphIndex);
        paragraphs.set(key, [...(paragraphs.get(key) ?? []), { node, page }]);
      });
      page.body.querySelectorAll<HTMLElement>(".pf-docx-error-location").forEach((node) => {
        node.classList.remove("pf-docx-error-location");
        delete node.dataset.severity;
        delete node.dataset.findingIds;
        node.removeAttribute("title");
        node.removeAttribute("aria-label");
      });
    }
    for (const finding of findings) {
      const paragraph = positiveIndex(finding.location.paragraph_index);
      const run = positiveIndex(finding.location.run_index);
      const section = positiveIndex(finding.location.section_index);
      const located: Array<{ node: HTMLElement; page: PreviewPage; side?: string }> = [];
      // Unknown locations never fall back to page one.
      if ((!finding.location.part || finding.location.part === "word/document.xml") && paragraph) {
        for (const item of paragraphs.get(paragraph) ?? []) {
          if (Array.isArray(finding.location.pages) && !finding.location.pages.includes(item.page.number)) continue;
          if (run) {
            item.node.querySelectorAll<HTMLElement>(`[data-run-index="${run}"]`).forEach((node) => {
              const matches = excludeFirstPage ? checkedText(node) : [node];
              for (const match of matches) if (match.textContent?.trim()) located.push({ node: match, page: item.page });
            });
          } else if (!excludeFirstPage || checkedText(item.node).length) {
            if (excludeFirstPage && item.node.querySelector('[data-check-excluded="true"]')) {
              for (const node of checkedText(item.node)) located.push({ node, page: item.page });
            } else located.push(item);
          }
        }
      } else if (section && (!finding.location.part || finding.location.part === "word/document.xml")) {
        const side = /^margin_(top|right|bottom|left)$/.exec(finding.property_name)?.[1];
        for (const page of pages.filter((page) => page.section === section)) {
          if (Array.isArray(finding.location.pages) && !finding.location.pages.includes(page.number)) continue;
          if (excludeFirstPage && !hasCheckedContent(page.body)) continue;
          const region = document.createElement("div");
          region.className = `pf-docx-page-issue ${side ? `pf-docx-margin-${side}` : "pf-docx-format-issue"}`;
          if (side) region.style.setProperty("--margin-size", getComputedStyle(page.element).getPropertyValue(`padding-${side}`));
          page.annotations.append(region);
          located.push({ node: region, page, side });
        }
      }
      positions[finding.id] = {
        pages: [...new Set(located.map((item) => item.page.number))],
        excerpt: paragraph ? (located.map((item) => item.node.textContent ?? "").join(" ").replace(/\s+/g, " ").trim().slice(0, 140)) : "",
      };
      targetMap.set(finding.id, located.map((item) => item.node));
      for (const item of located) {
        const group = groups.get(item.node) ?? { page: item.page, items: [], side: item.side };
        group.items.push(finding);
        groups.set(item.node, group);
      }
    }
    const removers: Array<() => void> = [];
    const markerRows = new Map<PreviewPage, Map<number, { nodes: HTMLElement[]; items: DocumentCheckFinding[] }>>();
    const connect = (element: HTMLElement, items: DocumentCheckFinding[]) => {
      let next = 0;
      const title = items.map((finding) => `№${finding.sequence} · ${t(`findingCodes.${finding.code}` as never, { defaultValue: finding.code })}`).join("\n");
      element.title = title;
      element.setAttribute("aria-label", title);
      element.dataset.findingIds = items.map((item) => item.id).join(" ");
      const click = (event: MouseEvent) => { event.stopPropagation(); onSelect(items[next % items.length].id); next++; };
      element.addEventListener("click", click);
      removers.push(() => element.removeEventListener("click", click));
    };
    for (const [node, group] of groups) {
      const severity = group.items.reduce((value, finding) => rank[finding.severity] > rank[value] ? finding.severity : value, "INFO" as DocumentCheckFinding["severity"]);
      node.classList.add("pf-docx-error-location");
      node.dataset.severity = severity;
      connect(node, group.items);
      const page = group.page;
      if (node.classList.contains("pf-docx-page-issue")) {
        const marker = document.createElement("button");
        marker.type = "button";
        marker.className = "pf-docx-margin-label";
        marker.textContent = `№${group.items[0].sequence} · ${t(`findingProperties.${group.items[0].property_name}` as never, { defaultValue: t("pageSettingsIssue") })}`;
        node.append(marker);
        continue;
      }
      const pageRect = page.element.getBoundingClientRect();
      const pageScale = pageRect.width / page.element.offsetWidth || 1;
      const row = Math.round((node.getBoundingClientRect().top - pageRect.top) / pageScale / 22) * 22;
      const rows = markerRows.get(page) ?? new Map();
      const entry: { nodes: HTMLElement[]; items: DocumentCheckFinding[] } = rows.get(row) ?? { nodes: [], items: [] };
      entry.nodes.push(node);
      for (const item of group.items) if (!entry.items.some((existing) => existing.id === item.id)) entry.items.push(item);
      rows.set(row, entry);
      markerRows.set(page, rows);
    }
    for (const [page, rows] of markerRows) for (const [row, entry] of rows) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "pf-docx-error-badge";
      button.style.top = `${Math.max(2, Math.min(page.element.clientHeight - 28, row))}px`;
      button.textContent = `${entry.items[0].sequence}${entry.items.length > 1 ? ` +${entry.items.length - 1}` : ""}`;
      connect(button, entry.items);
      page.annotations.append(button);
    }
    targets.current = targetMap;
    onPositions(positions);
    return () => removers.forEach((remove) => remove());
  }, [pages, findings, building, onPositions, onSelect, excludeFirstPage, excludedPages, t]);

  useEffect(() => {
    if (building) return;
    root.current?.querySelectorAll(".pf-docx-selected").forEach((node) => node.classList.remove("pf-docx-selected"));
    const matches = selectedId ? targets.current.get(selectedId) ?? [] : [];
    for (const node of matches) node.classList.add("pf-docx-selected");
    root.current?.querySelectorAll<HTMLElement>(".pf-docx-error-badge").forEach(badge => {
      const selected = !!selectedId && badge.dataset.findingIds?.split(" ").includes(selectedId);
      badge.setAttribute("aria-pressed", String(!!selected));
    });
    const scroller = viewport.current;
    const target = matches[0];
    if (!scroller || !target) return;
    const bounds = scroller.getBoundingClientRect();
    const rect = target.getBoundingClientRect();
    scroller.scrollTo({
      top: scroller.scrollTop + rect.top - bounds.top - Math.min(120, bounds.height * .2),
      left: scroller.scrollLeft + rect.left - bounds.left - Math.max(12, (bounds.width - rect.width) / 2),
      behavior: selectionKey ? "auto" : "instant",
    });
  }, [selectedId, selectionKey, pages, findings, building, excludeFirstPage, excludedPages, scale]);

  useEffect(() => {
    if (building || !root.current) return;
    const container = root.current;
    const nodes = Array.from(container.querySelectorAll<HTMLElement>("[data-paragraph-index]"));
    const findingLabels = new Map(findings.map(finding => [finding.id,
      `№${finding.sequence} · ${t(`findingCodes.${finding.code}` as never, { defaultValue: finding.code })}`]));
    for (const node of nodes) {
      const index = Number(node.dataset.paragraphIndex);
      const kind = paragraphTypes?.[index];
      node.classList.toggle("pf-docx-paragraph-selected", !!paragraphSelectionEnabled && index === selectedParagraphIndex);
      node.classList.toggle("pf-docx-paragraph-selectable", !!paragraphSelectionEnabled);
      if (kind) node.dataset.paragraphType = kind;
      if (paragraphSelectionEnabled) {
        node.tabIndex = 0;
        node.setAttribute("role", "button");
        const label = `${t("findingParagraph", { number: index })}: ${kind ? t(`paragraphTypes.${kind}`) : t("paragraphType")}`;
        node.setAttribute("aria-label", label);
        node.title = label;
      } else {
        node.removeAttribute("tabindex");
        node.removeAttribute("role");
        const label = (node.dataset.findingIds?.split(" ") ?? []).map(id => findingLabels.get(id)).filter(Boolean).join("\n");
        if (label) { node.title = label; node.setAttribute("aria-label", label); }
        else { node.removeAttribute("title"); node.removeAttribute("aria-label"); }
      }
    }
    const select = (event: MouseEvent | KeyboardEvent) => {
      if (!paragraphSelectionEnabled || !onParagraphSelect) return;
      if (event instanceof KeyboardEvent && event.key !== "Enter" && event.key !== " ") return;
      const node = (event.target as HTMLElement).closest<HTMLElement>("[data-paragraph-index]");
      if (!node || !container.contains(node)) return;
      event.preventDefault();
      event.stopPropagation();
      const index = Number(node.dataset.paragraphIndex);
      const text = nodes.filter(p => Number(p.dataset.paragraphIndex) === index).map(p => p.textContent ?? "").join(" ").replace(/\s+/g, " ").trim().slice(0, 300);
      onParagraphSelect({ index, text });
    };
    container.addEventListener("click", select, true);
    container.addEventListener("keydown", select, true);
    return () => {
      container.removeEventListener("click", select, true);
      container.removeEventListener("keydown", select, true);
    };
  }, [pages, building, findings, paragraphTypes, selectedParagraphIndex, paragraphSelectionEnabled, onParagraphSelect, t]);

  const percent = Math.round(scale * 100);
  return <>
    <div className="document-toolbar">
      <h2><DocumentTextIcon aria-hidden="true" />{t("documentPreview")}</h2>
      <details onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
      }} onKeyDown={event => {
        if (event.key === "Escape") event.currentTarget.open = false;
      }}>
        <summary aria-label={t("previewGuide")} title={t("previewGuide")}><InformationCircleIcon aria-hidden="true" /></summary>
        <div>{t("previewHint")} {t("previewPaginationHint")}</div>
      </details>
      {!building && !failed && <div className="document-zoom">
        <button type="button" aria-label={t("zoomOut")} title={t("zoomOut")} disabled={percent <= 25}
          onClick={() => setZoom(Math.max(25, percent - 10) / 100)}><MinusIcon /></button>
        <button type="button" className="zoom-reset" title="100%" aria-label="100%" onClick={() => setZoom(1)}>{percent}%</button>
        <button type="button" aria-label={t("zoomIn")} title={t("zoomIn")} disabled={percent >= 160}
          onClick={() => setZoom(Math.min(160, percent + 10) / 100)}><PlusIcon /></button>
        <button type="button" aria-label={t("fitWidth")} title={t("fitWidth")} aria-pressed={zoom === null}
          onClick={() => setZoom(null)}><ArrowsRightLeftIcon /></button>
      </div>}
    </div>
    <div ref={viewport} className="pf-docx-scroll" aria-busy={building}>
      <div className="document-canvas" style={building ? undefined : {
        width: Math.floor(size.width * scale), height: Math.ceil(size.height * scale),
      }}>
        <div ref={root} className="pf-docx-pages" style={{
          visibility: building || failed ? "hidden" : "visible",
          transform: building ? undefined : `scale(${scale})`,
        }} />
      </div>
    </div>
    <div className="pf-docx-pagination-note" role="status">
      {building ? t("paginatingPreview") : failed ? t("paginationFailed") : t("previewPageCount", { count: pages.length })}
    </div>
  </>;
}
