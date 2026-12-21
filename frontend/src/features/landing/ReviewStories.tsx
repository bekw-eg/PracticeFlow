import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowLeftIcon, ArrowRightIcon, ArrowsUpDownIcon, Bars3BottomLeftIcon,
  CheckIcon, MagnifyingGlassIcon, PencilSquareIcon,
} from "@heroicons/react/24/outline";
import lecturer from "./lecturer.webp";
import "./stories.css";

const findings = ["font", "margin", "spacing"] as const;
type Finding = typeof findings[number];

function Comparison({ finding }: { finding: Finding }) {
  const { t } = useTranslation("landing");
  return (
    <dl className="story-values">
      <div><dt>{t("found")}</dt><dd>{t(`${finding}Value`)}</dd></div>
      <div><dt>{t("required")}</dt><dd>{t(`${finding}Target`)}</dd></div>
    </dl>
  );
}

export function ReportExplorer() {
  const { t } = useTranslation("landing");
  const [selected, setSelected] = useState<Finding>("font");

  return (
    <section className="flight-wrap story-split story-review" aria-labelledby="report-title">
      <div>
        <h2 id="report-title">{t("inside")}</h2>
        <p>{t("look")}</p>
        <div className="story-options" role="group" aria-label={t("inside")}>
          {findings.map(name => (
            <button type="button" key={name} onClick={() => setSelected(name)} aria-pressed={selected === name}>
              {name === "font" && <span aria-hidden="true">Aa</span>}
              {name === "margin" && <Bars3BottomLeftIcon aria-hidden="true" />}
              {name === "spacing" && <ArrowsUpDownIcon aria-hidden="true" />}
              {t(name)}
              <ArrowRightIcon aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>
      <div className="story-desk">
        <div className="story-sheet" data-selection={selected}>
          <div className="story-page"><span>{t("sample")}</span><span>{t("page")}</span></div>
          <div className="story-excerpt" aria-hidden="true">
            <strong>{t("fragment")}</strong>
            <p>{t("sentence")}</p>
            <div className="story-lines" />
            <div key={selected} className="story-marker"><MagnifyingGlassIcon /></div>
          </div>
          <div aria-live="polite" aria-atomic="true">
            <div key={selected} className="story-result">
              <strong>{t(selected)}</strong>
              <Comparison finding={selected} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function ReviewDecisions() {
  const { t } = useTranslation("landing");
  return (
    <section className="flight-wrap story-split story-teacher" aria-labelledby="decision-title">
      <div className="story-illustration">
        <img src={lecturer} alt="" width="1254" height="1254" loading="lazy" />
      </div>
      <div>
        <h2 id="decision-title">{t("reviewTitle")}</h2>
        <ul>
          {(["exclude", "classify", "decide"] as const).map(item => (
            <li key={item}>
              <CheckIcon aria-hidden="true" />
              <div>
                <h3>{t(item)}</h3>
                <p>{t(`${item}Body`)}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const slides = ["issuesTitle", "problem", "advice"] as const;

export function GroupSlides() {
  const { t } = useTranslation("landing");
  const [index, setIndex] = useState(0);
  const title = slides[index];

  return (
    <section id="slides" className="story-slides" aria-labelledby="slides-title">
      <div className="flight-wrap story-split">
        <div>
          <h2 id="slides-title">{t("slidesTitle")}</h2>
          <p>{t("slidesBody")}</p>
          <p>{t("slideHint")}</p>
        </div>
        <div className="story-deck">
          <div aria-live="polite" aria-atomic="true">
            <div className="story-slide" key={title}>
              <div className="story-page"><span>{t("group")}</span><span>{t("sample")}</span></div>
              <h3>{t(title)}</h3>
              {index === 0 && <>
                {findings.map((finding, i) => (
                  <div className="story-bar" key={finding}>
                    {t(finding)} <span><i /></span><b>{3 - i}</b>
                  </div>
                ))}
                <p>{t("countHint")}</p>
              </>}
              {index === 1 && <>
                <p>{t("margin")}</p>
                <Comparison finding="margin" />
              </>}
              {index === 2 && <blockquote><PencilSquareIcon aria-hidden="true" />{t("tip")}</blockquote>}
            </div>
          </div>
          <div className="story-controls">
            <button type="button" aria-label={t("prev")} onClick={() => setIndex((index + slides.length - 1) % slides.length)}>
              <ArrowLeftIcon aria-hidden="true" />
            </button>
            <span>{index + 1} / {slides.length}</span>
            <button type="button" aria-label={t("next")} onClick={() => setIndex((index + 1) % slides.length)}>
              <ArrowRightIcon aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
