import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ArrowPathIcon, ArrowRightIcon, ArrowUpIcon, ArrowUpRightIcon, ChevronDownIcon,
  DocumentTextIcon, GlobeAltIcon, PlusIcon,
} from "@heroicons/react/24/outline";
import { PaperAirplaneIcon, PauseIcon, PlayIcon } from "@heroicons/react/24/solid";
import { changeLocale } from "../../i18n";
import { isLocale, supportedLocales } from "../../i18n/types";
import { ReportExplorer, ReviewDecisions, GroupSlides } from "./ReviewStories";
import graduate from "./graduate.webp";
import "./landing.css";

const steps = ["upload", "check", "summary"] as const;
const actions = ["run", "result", "replay"] as const;

function Logo() {
  return <a href="#home" className="flight-logo" translate="no">
    <PaperAirplaneIcon aria-hidden="true" />PracticeFlow
  </a>;
}

function Hero({ paused, onToggle }: { paused: boolean; onToggle: () => void }) {
  const { t, i18n } = useTranslation(["landing", "common", "auth"]);

  return (
    <header id="home" className="flight-sky">
      <div className="flight-wrap">
        <div className="flight-bar">
          <Logo />
          <nav aria-label={t("common:appName")}>
            <a href="#features">{t("features")}</a>
            <a href="#demo">{t("demo")}</a>
            <a href="#slides">{t("reports")}</a>
            <a href="#questions">{t("faq")}</a>
          </nav>
          <div className="flight-actions">
            <label className="flight-language">
              <GlobeAltIcon aria-hidden="true" />
              <select
                aria-label={t("common:languageSelector")}
                value={i18n.resolvedLanguage}
                onChange={event => {
                  const locale = event.target.value;
                  if (isLocale(locale)) void changeLocale(locale);
                }}
              >
                {supportedLocales.map(locale => (
                  <option key={locale} value={locale}>{locale.toUpperCase()}</option>
                ))}
              </select>
              <ChevronDownIcon aria-hidden="true" />
            </label>
            <Link className="flight-button flight-signin" to="/login">
              {t("auth:signIn")}<ArrowUpRightIcon aria-hidden="true" />
            </Link>
          </div>
        </div>
        <div className="flight-hero">
          <div className="flight-copy">
            <h1>{t("title")} <span>{t("subject")}</span></h1>
            <p>{t("intro")}</p>
            <div className="flight-actions">
              <Link className="flight-button" to="/login">
                {t("start")} <ArrowRightIcon aria-hidden="true" />
              </Link>
              <a className="flight-watch" href="#demo">
                <PlayIcon aria-hidden="true" />{t("watch")}
              </a>
            </div>
          </div>
          <div className="flight-scene" aria-hidden="true">
            <i /><i /><i />
            <div className="flight-path">
              <img src={graduate} alt="" width="1312" height="1199" fetchPriority="high" />
            </div>
          </div>
        </div>
        <button
          type="button"
          className="flight-motion"
          aria-label={t(paused ? "resume" : "pause")}
          onClick={onToggle}
        >
          {paused ? <PlayIcon aria-hidden="true" /> : <PauseIcon aria-hidden="true" />}
        </button>
      </div>
    </header>
  );
}

function SampleReview() {
  const { t } = useTranslation("landing");
  const [index, setIndex] = useState(0);
  const step = steps[index];

  return (
    <section id="demo" className="flight-demo">
      <div className="flight-wrap">
        <h2>{t("example")}</h2>
        <div className="flight-steps" role="group" aria-label={t("demo")}>
          {steps.map((name, position) => (
            <button key={name} type="button" aria-pressed={step === name} onClick={() => setIndex(position)}>
              <span>{position + 1}</span> {t(name)}
            </button>
          ))}
        </div>
        <div className="flight-preview">
          <div className="flight-paper" key={step}>
            <div className="flight-file">
              <DocumentTextIcon aria-hidden="true" />
              {t(step === "summary" ? "group" : "file")}
            </div>
            {step === "upload" && <>
              <div className="flight-lines" aria-hidden="true" />
              <p>{t("profile")}</p>
              <strong>{t("profileName")}</strong>
            </>}
            {step === "check" && <>
              <p>{t("page")}</p>
              <strong>{t("margin")}</strong>
              <div className="flight-margins">
                <span>{t("actual")}</span>
                <span>{t("expected")}</span>
              </div>
            </>}
            {step === "summary" && <>
              <strong>{t("reviewed")}</strong>
              <div className="flight-chart" aria-hidden="true" />
              <div className="flight-counts"><span>{t("clear")}</span><b>9</b></div>
              <div className="flight-counts"><span>{t("issues")}</span><b>3</b></div>
            </>}
          </div>
          <div className="flight-explanation" aria-live="polite">
            <p>{t("sample")}</p>
            <h3>{t(step)}</h3>
            <p>{t(`${step}Text`)}</p>
            <button type="button" className="flight-button" onClick={() => setIndex((index + 1) % steps.length)}>
              {t(actions[index])}
              {step === "summary" ? <ArrowPathIcon aria-hidden="true" /> : <ArrowRightIcon aria-hidden="true" />}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

export function LandingPage() {
  const [paused, setPaused] = useState(false);
  const { t } = useTranslation("landing");

  useEffect(() => {
    // The session check can finish after the browser tries to follow the fragment.
    const section = window.location.hash.slice(1);
    if (section) document.getElementById(section)?.scrollIntoView({ behavior: "instant" });

    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) return;
    const previous = canonical.getAttribute("href") ?? "/login";
    canonical.href = "/";
    return () => { canonical.href = previous; };
  }, []);

  return (
    <div className="flight" data-paused={paused}>
      <Hero paused={paused} onToggle={() => setPaused(!paused)} />
      <main>
        <section id="features" className="flight-wrap">
          <h2>{t("tools")}</h2>
          <div className="flight-features">
            {(["rules", "courses", "reports"] as const).map(key => (
              <article key={key}>
                <div aria-hidden="true" />
                <h3>{t(key)}</h3>
                <p>{t(`${key}Text`)}</p>
              </article>
            ))}
          </div>
        </section>
        <ReportExplorer />
        <SampleReview />
        <ReviewDecisions />
        <GroupSlides />
        <section id="questions" className="flight-wrap">
          <h2>{t("questions")}</h2>
          <div>
            {(["audience", "format", "grade", "questionSkip", "questionPrivacy", "questionArchive", "access"] as const).map(key => (
              <details key={key}>
                <summary>{t(`${key}Q`)}<PlusIcon aria-hidden="true" /></summary>
                <p>{t(`${key}A`)}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <footer>
        <div className="flight-wrap">
          <Logo />
          <Link className="flight-button" to="/login">{t("enter")}<ArrowUpRightIcon aria-hidden="true" /></Link>
          <a href="#home">{t("top")}<ArrowUpIcon aria-hidden="true" /></a>
        </div>
      </footer>
    </div>
  );
}
