import { Link, useSearchParams } from "react-router-dom";
import { useMyGroups } from "./api";
import { ArrowRightIcon, UserGroupIcon } from "@heroicons/react/24/outline";
import { EmptyState, ErrorState, LoadingState } from "../../components/ui/StateViews";
import { PaginationControls } from "../../components/ui/PaginationControls";
import { useTranslation } from "react-i18next";
import { useLocaleFormatters } from "../../i18n/formatters";

export function MyGroupsPage() {
  const { t } = useTranslation("groups");
  const { formatCount } = useLocaleFormatters();
  const [searchParams, setSearchParams] = useSearchParams();
  const offset = Math.max(0, Number(searchParams.get("offset") ?? "0") || 0);
  const { data: page, isLoading, isFetching, isError, error, refetch } = useMyGroups(offset);
  const groups = page?.items ?? [];
  const changePage = (nextOffset: number) => {
    const next = new URLSearchParams(searchParams);
    if (nextOffset === 0) next.delete("offset");
    else next.set("offset", String(nextOffset));
    setSearchParams(next);
  };

  return (
    <div>
      <header className="workspace-intro intro-mint mb-6">
        <h1 className="page-title">{t("myGroups")}</h1><p className="page-description">{t("teacherWorkspaceDescription")}</p>
      </header>

      {isLoading && <LoadingState label={t("loadingGroups")} />}
      {isError && <ErrorState error={error} onRetry={() => void refetch()} />}

      {!isLoading && !isError && groups?.length === 0 && (
        <EmptyState title={t("groupsNotAssigned")} description={t("groupsNotAssignedDescription")} />
      )}

      {groups.length > 0 && <div className="section-panel divide-y divide-[var(--color-border)] overflow-hidden">
        {!isError && groups?.map((group) => (
          <Link
            key={group.id}
            to={`/groups/${group.id}`}
            className="workspace-group group grid gap-4 bg-white p-5 transition-colors hover:bg-brand-50 focus-visible:-outline-offset-4 lg:grid-cols-[minmax(180px,1fr)_minmax(140px,0.55fr)_auto] lg:items-center"
          >
            <div className="flex min-w-0 items-center gap-4">
              <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600 group-hover:bg-white">
                <UserGroupIcon className="size-6" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="text-lg font-semibold break-words">{group.name}</h2>
                {group.academic_year && <p className="mt-1 break-words text-sm text-muted">{group.academic_year}</p>}
              </div>
            </div>
            <div className="text-sm text-ink-soft">
              {formatCount(group.student_count, (values) => t("studentCount", values))}
            </div>
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-brand-600)] group-hover:text-[var(--color-brand-700)]">{t("openGroup")}<ArrowRightIcon className="size-4 transition-transform group-hover:translate-x-0.5" /></span>
          </Link>
        ))}
      </div>}
      {!isError && page && <PaginationControls pagination={page} onPageChange={changePage} isFetching={isFetching} label={t("myGroups")} />}
    </div>
  );
}
