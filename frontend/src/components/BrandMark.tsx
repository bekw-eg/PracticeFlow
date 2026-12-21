import { PaperAirplaneIcon } from "@heroicons/react/24/solid";

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="brand-mark" translate="no">
      <PaperAirplaneIcon aria-hidden="true" />
      {!compact && "PracticeFlow"}
    </span>
  );
}
