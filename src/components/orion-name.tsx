import lettering from "@/assets/orion-lettering-complete.png";
import { useId } from "react";

/** Preserve the original orbital O and R/I artwork; extend its geometric strokes to U/M. */
export function OrionName({ className = "" }: { className?: string }) {
  const id = useId().replace(/:/g, "");
  return <span role="img" aria-label="ORIUM" className={`orion-lettering pointer-events-none block max-w-full shrink-0 ${className}`}>
    <svg viewBox="0 0 1065 195" width="1065" height="195" aria-hidden="true" className="block !h-auto !w-full aspect-[1065/195]">
      <defs>
        <linearGradient id={`${id}-shade`}>
          <stop offset="0%" stopColor="white" /><stop offset="5%" stopColor="white" />
          <stop offset="6%" stopColor="white" stopOpacity="0.38" />
          <stop offset="35%" stopColor="white" stopOpacity="0.78" />
          <stop offset="40%" stopColor="white" /><stop offset="100%" stopColor="white" />
        </linearGradient>
        <mask id={`${id}-o`}><rect x="625" width="185" height="195" fill={`url(#${id}-shade)`} /></mask>
      </defs>
      <svg x="0" width="185" height="195" viewBox="625 0 185 195" overflow="hidden">
        <image href={lettering} width="1065" height="195" mask={`url(#${id}-o)`} />
      </svg>
      <svg x="270" width="113" height="195" viewBox="295 0 113 195" overflow="hidden"><image href={lettering} width="1065" height="195" /></svg>
      <svg x="480" width="18" height="195" viewBox="509 0 18 195" overflow="hidden"><image href={lettering} width="1065" height="195" /></svg>
      <g fill="none" stroke="currentColor" strokeWidth="18" strokeLinejoin="miter" className="orium-letter-strokes">
        <path d="M600 5V119C600 158 629 184 667 184S734 158 734 119V5" />
        <path d="M856 189V6L951 130L1046 6V189" />
      </g>
    </svg>
  </span>;
}
