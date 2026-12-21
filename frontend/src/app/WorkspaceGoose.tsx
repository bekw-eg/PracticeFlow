import { useState } from "react";
import { matchPath, useLocation } from "react-router-dom";
import reviewer from "../features/documentChecks/reviewer.webp";
import binoculars from "./poses/binoculars.webp";
import books from "./poses/books.webp";
import cards from "./poses/cards.webp";
import chart from "./poses/chart.webp";
import hourglass from "./poses/hourglass.webp";
import idea from "./poses/idea.webp";
import key from "./poses/key.webp";
import plane from "./poses/plane.webp";
import reading from "./poses/reading.webp";
import roster from "./poses/roster.webp";
import sliders from "./poses/sliders.webp";
import trophy from "./poses/trophy.webp";
import wave from "./poses/wave.webp";

const poses = [
  ["/review-groups", chart],
  ["/review-groups/:groupId", trophy],
  ["/document-checks", plane],
  ["/document-checks/:submissionId", reviewer],
  ["/check-profiles", cards],
  ["/check-profiles/:profileId/versions/:versionId", sliders],
  ["/disciplines", books],
  ["/disciplines/:disciplineId", reading],
  ["/disciplines/:disciplineId/topics/:topicId", idea],
  ["/groups", wave],
  ["/groups/:groupId", roster],
  ["/admin", key],
  ["/audit", binoculars],
  ["/student-unavailable", hourglass],
] as const;

export function WorkspaceGoose({ compact = false }: { compact?: boolean }) {
  const { pathname } = useLocation();
  const pose = poses.find(([path]) => matchPath(path, pathname))?.[1] ?? wave;
  const [current, setCurrent] = useState(pose);
  const [outgoing, setOutgoing] = useState<string>();
  // Keep the last loaded pose in view while the next one downloads.
  const pending = current !== pose;
  const backdrop = pending ? current : outgoing;

  return (
    <div className={compact ? "workspace-goose goose-badge" : "workspace-goose workspace-clouds"} aria-hidden="true">
      {backdrop && (
        <img
          key={backdrop} src={backdrop} alt=""
          className={pending ? undefined : "goose-out"}
          onAnimationEnd={() => setOutgoing(undefined)}
        />
      )}
      <img
        key={pose} src={pose} alt="" draggable={false}
        className={pending ? "goose-loading" : "goose-in"}
        onLoad={event => {
          if (!pending) return;
          const animate = event.currentTarget.getClientRects().length > 0
            && window.matchMedia("(prefers-reduced-motion: no-preference)").matches;
          setOutgoing(animate ? current : undefined);
          setCurrent(pose);
        }}
      />
    </div>
  );
}
