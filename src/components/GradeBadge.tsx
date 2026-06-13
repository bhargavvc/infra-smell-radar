'use client';

import type { Grade } from '../lib/types';

/** Per-grade color tokens (resolved from globals.css custom properties). */
const GRADE_COLOR: Record<Grade, string> = {
  A: 'var(--grade-a)',
  B: 'var(--grade-b)',
  C: 'var(--grade-c)',
  D: 'var(--grade-d)',
  F: 'var(--grade-f)',
};

export function gradeColor(grade: Grade): string {
  return GRADE_COLOR[grade];
}

/**
 * Compact grade chip — used in the app bar / collapsed contexts.
 * The large hero grade is rendered directly in GradeCard for finer layout control.
 */
export default function GradeBadge({
  grade,
  score,
  large = false,
}: {
  grade: Grade;
  score?: number;
  large?: boolean;
}) {
  const color = GRADE_COLOR[grade];
  const size = large ? 56 : 34;
  const fontSize = large ? 30 : 17;

  return (
    <div
      className="flex items-center justify-center font-bold select-none"
      style={{
        width: size,
        height: size,
        backgroundColor: 'color-mix(in srgb, ' + color + ' 14%, transparent)',
        border: `1.5px solid color-mix(in srgb, ${color} 55%, transparent)`,
        color,
        fontSize,
        borderRadius: large ? 14 : 9,
        flexShrink: 0,
        lineHeight: 1,
      }}
      title={score !== undefined ? `Score: ${score}/100` : undefined}
      aria-label={score !== undefined ? `Grade ${grade}, score ${score} of 100` : `Grade ${grade}`}>
      {grade}
    </div>
  );
}
