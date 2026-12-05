import { useId } from "react";

/** Қошқар мүйіз (ram's horn): the prototype's `motif()` canvas path, centred on (0, 0), about 60×50 units. */
const MOTIF =
  "M0 24V2M0 2C0-22-26-26-28-10C-30 4-14 8-10-2M0 2C0-22 26-26 28-10C30 4 14 8 10-2";

/** Thin section divider: the ram's-horn motif repeated across the width, in `currentColor`. */
export function OrnamentRule({ className = "" }: { className?: string }) {
  const id = `ornament-${useId().replace(/[^\w-]/g, "")}`;
  return (
    <div role="presentation" aria-hidden="true" className={className}>
      <svg width="100%" height="20" focusable="false" className="block">
        <defs>
          <pattern id={id} width="24" height="20" patternUnits="userSpaceOnUse">
            <path
              d={MOTIF}
              transform="translate(12 10.5) scale(.3)"
              fill="none"
              stroke="currentColor"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </pattern>
        </defs>
        <rect width="100%" height="20" fill={`url(#${id})`} />
      </svg>
    </div>
  );
}
