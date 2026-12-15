const SIZE = 20;
const RADIUS = 8;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function PlanRing({ done, total }: { done: number; total: number }) {
  const share = total > 0 ? Math.min(1, done / total) : 0;
  return (
    <svg aria-hidden="true" width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} data-plan-ring={Math.round(share * 100)}
      className="shrink-0 -rotate-90">
      <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="none" strokeWidth={2.5} className="stroke-ink/15" />
      {share > 0 && (
        <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="none" strokeWidth={2.5} strokeLinecap="round"
          strokeDasharray={`${CIRCUMFERENCE * share} ${CIRCUMFERENCE}`}
          className="stroke-success transition-[stroke-dasharray] duration-200 ease-out motion-reduce:transition-none" />
      )}
    </svg>
  );
}
