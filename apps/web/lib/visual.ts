/**
 * Computes opacity for a topic node based on how recently it was practiced.
 *
 * Full brightness for things practiced in the last week. Fades to 0.4 over
 * 60 days of inactivity. Topics never practiced sit at 0.6 — visible but
 * clearly not part of "what you know."
 *
 * This is the cheap version of spaced repetition. v2 can replace with a
 * proper forgetting curve.
 */
export function fadeFromLastPracticed(lastPracticedAt: string | null): number {
  if (!lastPracticedAt) return 0.6;

  const last = new Date(lastPracticedAt).getTime();
  const daysAgo = (Date.now() - last) / (1000 * 60 * 60 * 24);

  if (daysAgo < 7) return 1.0;
  if (daysAgo > 60) return 0.4;

  // Linear fade between 7 and 60 days.
  const t = (daysAgo - 7) / (60 - 7);
  return 1.0 - t * 0.6;
}

/** Color intensity from confidence score (0-100). Returns a hex-ish string. */
export function colorFromConfidence(score: number): string {
  // Dark navy at low confidence → bright teal at high confidence.
  // Replace with your design system's accent ramp once Claude Design has run.
  if (score < 25) return '#1A2B4A';
  if (score < 50) return '#2D4A7A';
  if (score < 75) return '#1D9E75';
  return '#0F6E56';
}
