import { useEffect, useState } from "react";
import { ChevronDownIcon, ChevronUpIcon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";
import { ErrorState, LoadingState } from "../../components/ui/StateViews";
import { PaginationControls } from "../../components/ui/PaginationControls";
import type { DocumentCheckFinding, TeacherDocumentSubmission } from "../../types/api";
import { useSubmissionFindings } from "./submissionApi";
import { CheckScopeNotice } from "./CheckScopeNotice";

const severityClasses: Record<DocumentCheckFinding["severity"], string> = {
  ERROR: "bg-[var(--color-danger-50)] text-[var(--color-danger-500)]",
  WARNING: "bg-amber-50 text-amber-800",
  INFO: "bg-[var(--color-brand-50)] text-[var(--color-brand-600)]",
};

function metric(value: Record<string, unknown>): string {
  if (Array.isArray(value.allowed)) return value.allowed.join(", ");
  if (value.name && "width_mm" in value && "height_mm" in value) return `${value.name} (${value.width_mm} × ${value.height_mm} mm)`;
  if ("width_mm" in value && "height_mm" in value) return `${value.width_mm} × ${value.height_mm} mm`;
  if (value.min !== undefined || value.max !== undefined) return `${value.min ?? "…"}–${value.max ?? "…"}${value.unit ? ` ${value.unit}` : ""}`;
  if ("value" in value) return `${value.value ?? "—"}${value.unit ? ` ${value.unit}` : ""}`;
  return "—";
}

export function SubmissionResult({ submission }: {
  submission: Pick<TeacherDocumentSubmission, "id" | "job" | "latest_completed_job">;
}) {
  const { t } = useTranslation(["documentChecks", "common"]);
  const [open, setOpen] = useState(false);
  const [offset, setOffset] = useState(0);
  const resultJob = submission.latest_completed_job ?? submission.job;
  useEffect(() => { setOffset(0); }, [resultJob.id]);
  const findings = useSubmissionFindings(
    submission.id, open && resultJob.status === "COMPLETED", offset, 25, resultJob.id,
  );
  const summary = resultJob.result_summary;
  const formatMetric = (value: Record<string, unknown>) => {
    if (typeof value.value === "boolean") return t(value.value ? "ruleValues.YES" : "ruleValues.NO");
    if (typeof value.value === "string" && ["LEFT", "CENTER", "RIGHT", "JUSTIFY", "PORTRAIT", "LANDSCAPE", "UNKNOWN"].includes(value.value)) return t(`ruleValues.${value.value}` as never);
    return metric(value).replace(/\bmm\b/g, t("unitMm")).replace(/\bpt\b/g, t("unitPt")).replace(/\bmultiple\b/g, t("unitMultiple"));
  };
  const findingLocation = (value: Record<string, unknown>): string => {
    if (value.paragraph_index) {
      const paragraph = t("findingParagraph", { number: Number(value.paragraph_index) });
      return value.run_index ? `${paragraph}, ${t("findingRun", { number: Number(value.run_index) })}` : paragraph;
    }
    if (value.section_index) return t("findingSection", { number: Number(value.section_index) });
    return t("findingDocument");
  };

  if (resultJob.status !== "COMPLETED" || !summary) return null;
  if (summary.first_page_exclusion === "BOUNDARY_UNKNOWN" || summary.first_page_exclusion === "NO_CONTENT") {
    return <div className="check-count"><CheckScopeNotice summary={summary} /></div>;
  }
  if (summary.rules_evaluated === 0) return (
    <div className="check-count">
      <p className="font-semibold text-[var(--color-danger-500)]">{t("noRulesEvaluated")}</p>
      <p className="mt-1 text-xs text-muted">{t("rulesChecked", { checked: 0, total: summary.rules_total })}</p>
    </div>
  );
  const count = summary.findings_count ? t("findingsCount", { count: summary.findings_count }) : t("noFindings");
  return <>
    <div className="check-count">
      {resultJob.id !== submission.job.id && <p className="mb-1 text-xs text-muted">{t("latestResult")} · {t("runNumber", { number: resultJob.run_number ?? 1 })}</p>}
      <button
        type="button" className="inline-flex min-h-10 items-center gap-1 text-left font-semibold text-brand-600"
        title={open ? t("hideFindings") : t("showFindings")} aria-expanded={open}
        onClick={() => { setOpen(value => !value); setOffset(0); }}
      >
        {count}
        {open ? <ChevronUpIcon className="size-4 shrink-0" aria-hidden="true" /> : <ChevronDownIcon className="size-4 shrink-0" aria-hidden="true" />}
      </button>
      {summary.first_page_exclusion !== "APPLIED" && <CheckScopeNotice summary={summary} />}
      {summary.rules_skipped > 0 && <p className="text-xs font-semibold text-amber-800">{t("rulesSkipped", { count: summary.rules_skipped })}</p>}
      {summary.findings_truncated && <p className="text-xs font-semibold text-amber-800">{t("findingsTruncated")}</p>}
    </div>
    {open && <div className="check-details space-y-3">
      <div className="text-xs text-muted">
        {t("rulesChecked", { checked: summary.rules_evaluated, total: summary.rules_total })}
        {summary.first_page_exclusion === "APPLIED" && <CheckScopeNotice summary={summary} />}
      </div>
      {findings.isLoading && <LoadingState label={t("loadingFindings")} />}
      {findings.isError && <ErrorState compact error={findings.error} onRetry={() => void findings.refetch()} />}
      {findings.data?.items.map((finding) => <article key={finding.id} className="rounded-xl border border-[var(--color-border)] p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${severityClasses[finding.severity]}`}>{t(`severities.${finding.severity}` as never)}</span>
          <strong>{t(`findingCodes.${finding.code}` as never, { defaultValue: finding.code })}</strong>
        </div>
        <p className="mt-1 text-xs text-[var(--color-muted)]">{findingLocation(finding.location)}</p>
        <dl className="mt-2 grid grid-cols-2 gap-2 text-xs"><div><dt className="font-semibold">{t("expected")}</dt><dd>{formatMetric(finding.expected)}</dd></div><div><dt className="font-semibold">{t("actual")}</dt><dd>{formatMetric(finding.actual)}{finding.actual.inherited === true && <span className="mt-0.5 block font-normal text-[var(--color-muted)]">{t("inheritedFromStyle")}</span>}</dd></div></dl>
      </article>)}
      {findings.data && (findings.data.hasMore || offset > 0) && <PaginationControls pagination={findings.data} onPageChange={setOffset} isFetching={findings.isFetching} label={t("checkFindings")} />}
    </div>}
  </>;
}
