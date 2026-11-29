"use client";

/**
 * Points / badge toast. The live region stays mounted (so screen readers announce each change);
 * GameProvider clears its lines after 3 s.
 */
export function PointsToast({ lines }: { lines: string[] }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[max(16px,env(safe-area-inset-bottom))] z-[60] flex justify-center px-4"
    >
      {lines.length > 0 && (
        <div className="max-w-[420px] rounded-2xl border border-gold/50 bg-ink px-5 py-3 text-center font-ui text-[16px] font-extrabold text-white shadow-[0_14px_30px_-14px_rgba(43,33,24,.8)]">
          {lines.map((l, i) => (
            <p key={i} className="m-0">
              {l}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
