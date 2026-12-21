import { useEffect, useRef, useState, type ComponentType, type SVGProps } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ArrowRightStartOnRectangleIcon,
  Bars3Icon,
  ClipboardDocumentCheckIcon,
  BookOpenIcon,
  AdjustmentsHorizontalIcon,
  UserGroupIcon,
  ChevronRightIcon,
  ShieldCheckIcon,
  Squares2X2Icon,
  UsersIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { useAuth } from "../features/auth/useAuth";
import { BrandMark } from "../components/BrandMark";
import { NotificationBell } from "../components/NotificationBell";
import { OrganizationSwitcher } from "../components/OrganizationSwitcher";
import { LanguageSwitcher } from "../components/LanguageSwitcher";

type HeroIcon = ComponentType<SVGProps<SVGSVGElement>>;
type NavigationItem = { to: string; label: string; icon: HeroIcon };
type NavigationSection = { label: string; items: NavigationItem[] };

export function AppShell() {
  const { user, logout } = useAuth();
  const { t } = useTranslation(["common", "groups", "admin", "audit", "auth", "documentChecks", "disciplines"]);
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const menuToggle = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (mobileOpen) closeButton.current?.focus();
  }, [mobileOpen]);

  if (!user) return null;

  const documentCheckEnabled = user.features?.document_check_enabled ?? true;
  const teacherWorkflowNav: NavigationItem[] = documentCheckEnabled
    ? [
        { to: "/review-groups", label: t("documentChecks:reviewGroups.title"), icon: UsersIcon },
        { to: "/document-checks", label: t("documentChecks:directChecks"), icon: ClipboardDocumentCheckIcon },
        { to: "/check-profiles", label: t("documentChecks:profiles"), icon: AdjustmentsHorizontalIcon },
      ]
    : [];
  const teacherAcademicNav: NavigationItem[] = [
    { to: "/disciplines", label: t("disciplines:title"), icon: BookOpenIcon },
    { to: "/groups", label: t("groups:myGroups"), icon: UserGroupIcon },
  ];
  const navSections: NavigationSection[] = user.role === "TEACHER"
    ? [
        { label: t("common:workflows"), items: teacherWorkflowNav },
        { label: t("common:academicManagement"), items: teacherAcademicNav },
      ]
    : user.role === "STUDENT"
      ? []
      : [{
          label: t("common:accountAndAccess"),
          items: [
            { to: "/admin", label: t("admin:administration"), icon: Squares2X2Icon },
            ...(user.role === "SUPER_ADMIN" ? [{ to: "/audit", label: t("audit:auditLog"), icon: ShieldCheckIcon }] : []),
          ],
        }];

  const closeMobile = () => {
    if (!mobileOpen) return;
    setMobileOpen(false);
    menuToggle.current?.focus();
  };
  const pageTitle = (pathname: string) => {
    if (pathname.startsWith("/disciplines")) return t("disciplines:title");
    if (pathname.startsWith("/review-groups")) return t("documentChecks:reviewGroups.title");
    if (pathname === "/document-checks") return t("documentChecks:directChecks");
    if (pathname.startsWith("/document-checks/")) return t("documentChecks:documentReview");
    if (pathname.includes("/check-profiles/")) return t("documentChecks:ruleConfiguration");
    if (pathname === "/check-profiles") return t("documentChecks:profiles");
    if (pathname.includes("/groups/")) return t("groups:group");
    if (pathname === "/groups") return t("groups:myGroups");
    if (pathname === "/admin") return t("admin:adminPanel");
    if (pathname === "/audit") return t("audit:auditLog");
    return t("common:appName");
  };

  const sideContent = (
    <>
      <div className="flex min-h-20 items-center justify-between px-5">
        <BrandMark inverse />
        <button ref={closeButton} type="button" onClick={closeMobile} className="icon-button text-white hover:bg-white/10 hover:text-white md:hidden" aria-label={t("common:closeMenu")}>
          <XMarkIcon className="size-5" />
        </button>
      </div>
      <nav className="flex-1 overflow-y-auto overscroll-contain px-3 py-4" aria-label={t("common:workspace")}>
        {navSections.filter((section) => section.items.length > 0).map((section, index) => (
          <div key={section.label} className={index > 0 ? "mt-8" : ""}>
            <p className="px-3 pb-2 text-xs font-medium text-slate-400">{section.label}</p>
            <div className="space-y-1">
              {section.items.map((item) => {
                const NavIcon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={closeMobile}
                    className={({ isActive }) => `flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                      isActive ? "bg-brand-600 text-white" : "text-slate-200 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <NavIcon className="size-5 shrink-0" aria-hidden="true" />
                    <span className="break-words">{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
      <div className="border-t border-white/10 p-4">
        <div className="px-1">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-teal-100 text-sm font-bold text-teal-900">{user.full_name.slice(0, 1).toUpperCase()}</div>
            <div className="min-w-0"><p className="truncate text-sm font-semibold text-white">{user.full_name}</p><p className="truncate text-xs text-slate-300">{user.email}</p></div>
          </div>
          <button onClick={() => void logout()} className="mt-3 flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white">
            <ArrowRightStartOnRectangleIcon className="size-4" />{t("auth:signOut")}
          </button>
        </div>
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-[var(--color-surface)] md:flex">
      <a href="#workspace-content" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-white focus:p-3">
        {t("common:skipToContent")}
      </a>
      {mobileOpen && <button type="button" aria-label={t("common:closeMenu")} onClick={closeMobile} className="fixed inset-0 z-40 bg-[var(--color-ink)]/40 md:hidden" />}
      <aside
        id="workspace-menu"
        onKeyDown={event => {
          if (event.key === "Escape") closeMobile();
        }}
        className={`fixed inset-y-0 left-0 z-50 w-[min(86vw,288px)] shrink-0 flex-col bg-navy md:sticky md:top-0 md:flex md:h-dvh md:w-[244px] lg:w-[264px] ${mobileOpen ? "flex" : "hidden"}`}
      >
        {sideContent}
      </aside>
      <main className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-[64px] items-center justify-between border-b border-[var(--color-border)] bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              ref={menuToggle}
              type="button"
              aria-controls="workspace-menu"
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen(true)}
              className="icon-button -ml-2 md:hidden"
              aria-label={t("common:openMenu")}
            >
              <Bars3Icon className="size-6" aria-hidden="true" />
            </button>
            <div className="hidden min-w-0 items-center gap-2 text-sm sm:flex">
              <span className="hidden shrink-0 text-muted xl:inline">{t("common:workspace")}</span>
              <ChevronRightIcon aria-hidden="true" className="hidden size-4 text-muted xl:block" />
              <span className="truncate font-medium">{pageTitle(location.pathname)}</span>
            </div>
            <div className="hidden min-[380px]:flex sm:hidden"><BrandMark compact /></div>
          </div>
          <div className="flex items-center gap-1 sm:gap-2">
            <LanguageSwitcher /><OrganizationSwitcher /><NotificationBell />
            <span className="ml-2 hidden border-l border-border pl-4 text-sm font-medium text-ink-soft lg:block">
              {t(`common:roles.${user.role}`)}
            </span>
          </div>
        </header>
        <div id="workspace-content" tabIndex={-1} className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8"><Outlet /></div>
      </main>
    </div>
  );
}
