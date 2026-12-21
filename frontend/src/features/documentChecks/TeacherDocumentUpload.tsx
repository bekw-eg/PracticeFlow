import { useRef, useState } from "react";
import { ChevronDownIcon, DocumentArrowUpIcon, DocumentCheckIcon } from "@heroicons/react/24/outline";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ErrorState, LoadingState } from "../../components/ui/StateViews";
import { usePublishedProfileOptions } from "./reviewGroupApi";
import { useUploadTeacherDocumentSubmission } from "./submissionApi";

export function TeacherDocumentUpload({ groupId }: { groupId?: string }) {
  const { t } = useTranslation(["documentChecks", "common"]);
  const [filename, setFilename] = useState("");
  const profiles = usePublishedProfileOptions();
  const upload = useUploadTeacherDocumentSubmission();
  const uploadKey = useRef<string | null>(null);
  const publishedVersions = (profiles.data?.items ?? []).flatMap((profile) =>
    profile.versions.filter((version) => version.state === "PUBLISHED" && version.executable_rule_count > 0).map((version) => ({
      id: version.id,
      label: `${profile.name} · ${t("version", { number: version.version_number })}`,
    })),
  );

  return (
      <section className="workspace-upload section-panel mb-7 overflow-hidden" aria-labelledby="upload-heading">
        <div className="grid xl:grid-cols-[minmax(275px,25%)_minmax(0,1fr)]">
          <div className="upload-guide p-5 xl:text-center">
            <div className="guide-illustration" aria-hidden="true" />
            <h2 id="upload-heading" className="text-lg font-semibold tracking-tight">{t("uploadForCheck")}</h2>
            <p className="mt-1 text-sm">{t("docxOnlyHint")}</p>
            <details className="mt-2 text-sm">
              <summary className="inline-flex cursor-pointer items-center gap-1 font-semibold text-brand-600">
                {t("prepareFile")} <ChevronDownIcon className="size-4" aria-hidden="true" />
              </summary>
              <div className="mt-3 space-y-2 text-left">
                <p>{t("firstPagePolicy")}</p>
                <p>{t(groupId ? "reviewGroups.groupUploadHint" : "teacherUploadHint")}</p>
              </div>
            </details>
          </div>
          <div className="min-w-0 p-4 sm:p-6">
            {upload.isError && <div className="mb-4"><ErrorState compact error={upload.error} /></div>}
            {profiles.isLoading && <LoadingState label={t("common:loading")} />}
            {profiles.isError && <ErrorState compact error={profiles.error} onRetry={() => void profiles.refetch()} />}
            {!profiles.isError && !profiles.isLoading && !publishedVersions.length && <p className="mb-5 rounded-xl bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-950">{t("publishedProfileNeeded")} <Link className="font-semibold underline underline-offset-2" to="/check-profiles">{t("profiles")}</Link></p>}
            <form onChange={() => { uploadKey.current = null; upload.reset(); }} onSubmit={(event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const file = (form.elements.namedItem("file") as HTMLInputElement | null)?.files?.[0];
              const profileVersionId = (form.elements.namedItem("profile_version_id") as HTMLSelectElement | null)?.value;
              if (!file || !profileVersionId) return;
              const studentLabel = (form.elements.namedItem("student_label") as HTMLInputElement | null)?.value;
              const disclosure = (form.elements.namedItem("plagiarism_source_disclosure_allowed") as HTMLInputElement | null)?.checked ?? false;
              uploadKey.current ??= crypto.randomUUID();
              upload.mutate({
                file,
                groupId,
                workTitle: (form.elements.namedItem("work_title") as HTMLInputElement | null)?.value,
                workType: (form.elements.namedItem("work_type") as HTMLSelectElement | null)?.value as "COURSEWORK" | "REPORT" | undefined,
                profileVersionId,
                studentLabel,
                plagiarismSourceDisclosureAllowed: disclosure,
                idempotencyKey: uploadKey.current,
              }, { onSuccess: () => { form.reset(); setFilename(""); uploadKey.current = null; } });
            }}><fieldset disabled={upload.isPending} className="grid min-w-0 gap-5 lg:grid-cols-2">
              <label className="min-w-0 text-sm font-medium text-ink-soft">{t("chooseProfile")}<select name="profile_version_id" className="input mt-1.5 w-full" required><option value="">{t("choosePublishedVersion")}</option>{publishedVersions.map((version) => <option key={version.id} value={version.id}>{version.label}</option>)}</select></label>
              <label className="min-w-0 text-sm font-medium text-ink-soft">{t(groupId ? "reviewGroups.student" : "studentLabel")}<input name="student_label" required={!!groupId} className="input mt-1.5 w-full" maxLength={255} placeholder={t(groupId ? "reviewGroups.studentPlaceholder" : "studentLabelPlaceholder")} /></label>
              {groupId && <>
                <label className="text-sm font-semibold">{t("reviewGroups.workTitle")}<input name="work_title" required maxLength={255} className="input mt-1.5 w-full" /></label>
                <label className="text-sm font-semibold">{t("reviewGroups.workType")}<select name="work_type" required className="input mt-1.5 w-full"><option value="COURSEWORK">{t("reviewGroups.coursework")}</option><option value="REPORT">{t("reviewGroups.report")}</option></select></label>
              </>}
              <div className="min-w-0 lg:col-span-2">
                <div className="upload-picker" data-selected={!!filename}>
                  <input
                    name="file"
                    type="file"
                    aria-label={t("chooseDocx")}
                    accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    required
                    onChange={event => setFilename(event.currentTarget.files?.[0]?.name ?? "")}
                  />
                  {filename ? <DocumentCheckIcon key={filename} aria-hidden="true" /> : <DocumentArrowUpIcon aria-hidden="true" />}
                  <span className="min-w-0 truncate" aria-live="polite">{filename}</span>
                  <span>{t(filename ? "replaceDocument" : "pickDocument")}</span>
                </div>
              </div>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between lg:col-span-2">
                <label className="flex cursor-pointer items-start gap-2.5 text-sm">
                  <input name="plagiarism_source_disclosure_allowed" className="mt-0.5 size-4 shrink-0" type="checkbox" />
                  <span>
                    <strong className="font-semibold">{t("shareSimilaritySource")}</strong>
                    <span className="mt-0.5 block text-[13px] leading-5 text-muted">{t("shareSimilaritySourceHint")}</span>
                  </span>
                </label>
                <button type="submit" className="btn btn-primary min-h-11 sm:min-w-40 sm:shrink-0" disabled={upload.isPending || !publishedVersions.length}>
                  {upload.isPending ? t("uploading") : t("startCheck")}
                </button>
              </div>
            </fieldset></form>
          </div>
        </div>
      </section>
  );
}
