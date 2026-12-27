// Explainable route safety score (PRD 4.7): a weighted sum of area-level features, re-weighted by time of day.

export type TimeBucket = "day" | "evening" | "night";
/** Each feature is 0..1. `incidents` and `reports` are densities (higher is worse); the others are higher-is-better. */
export type RouteFeatures = { incidents: number; lighting: number; footfall: number; reports: number };

const weights: Record<TimeBucket, RouteFeatures> = {
  day: { incidents: 0.4, lighting: 0.1, footfall: 0.25, reports: 0.25 },
  evening: { incidents: 0.35, lighting: 0.25, footfall: 0.2, reports: 0.2 },
  night: { incidents: 0.3, lighting: 0.35, footfall: 0.2, reports: 0.15 },
};

export function timeBucket(hour: number): TimeBucket {
  if (hour >= 6 && hour < 18) return "day";
  if (hour >= 18 && hour < 21) return "evening";
  return "night";
}

const clamp = (n: number) => Math.min(1, Math.max(0, n));

/** How much each feature adds to the score, in points out of 100. */
export function contributions(f: RouteFeatures, bucket: TimeBucket): RouteFeatures {
  const w = weights[bucket];
  return {
    incidents: 100 * w.incidents * (1 - clamp(f.incidents)),
    lighting: 100 * w.lighting * clamp(f.lighting),
    footfall: 100 * w.footfall * clamp(f.footfall),
    reports: 100 * w.reports * (1 - clamp(f.reports)),
  };
}

export function safetyScore(f: RouteFeatures, bucket: TimeBucket): number {
  const c = contributions(f, bucket);
  return Math.round(c.incidents + c.lighting + c.footfall + c.reports);
}

const good: Record<keyof RouteFeatures, string> = {
  incidents: "few past incidents",
  lighting: "well-lit roads",
  footfall: "busy streets",
  reports: "few community reports",
};
const bad: Record<keyof RouteFeatures, string> = {
  incidents: "more past incidents",
  lighting: "poorly lit stretches",
  footfall: "quiet streets",
  reports: "recent community reports",
};

/** The two things that matter most for this route right now, in plain words. */
export function explain(f: RouteFeatures, bucket: TimeBucket): string {
  const w = weights[bucket];
  const quality: RouteFeatures = { incidents: 1 - clamp(f.incidents), lighting: clamp(f.lighting), footfall: clamp(f.footfall), reports: 1 - clamp(f.reports) };
  const keys = (Object.keys(w) as (keyof RouteFeatures)[]).sort(
    (a, b) => w[b] * Math.abs(quality[b] - 0.5) - w[a] * Math.abs(quality[a] - 0.5),
  );
  return keys.slice(0, 2).map((k) => (quality[k] >= 0.5 ? good[k] : bad[k])).join(", ");
}
