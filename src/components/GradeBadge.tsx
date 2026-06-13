'use client';

import type { Grade } from '../lib/types';

const GRADE_COLORS: Record<Grade, { color: string; bg: string; border: string }> = {
  A: { color: '#22C55E', bg: '#0D2D1A', border: '#22C55E' },
  B: { color: '#84CC16', bg: '#1A2D0D', border: '#84CC16' },
  C: { color: '#EAB308', bg: '#2D2200', border: '#EAB308' },
  D: { color: '#F97316', bg: '#2D1500', border: '#F97316' },
  F: { color: '#EF4444', bg: '#2D0D0D', border: '#EF4444' },
};

export default function GradeBadge({
  grade,
  score,
  large = false,
}: {
  grade: Grade;
  score?: number;
  large?: boolean;
}) {
  const { color, bg, border } = GRADE_COLORS[grade];
  const size = large ? 64 : 40;
  const fontSize = large ? 28 : 18;

  return (
    <div
      className="flex items-center justify-center rounded-xl font-bold select-none"
      style={{
        width: size,
        height: size,
        backgroundColor: bg,
        border: `2px solid ${border}`,
        color,
        fontSize,
        flexShrink: 0,
      }}
      title={score !== undefined ? `Score: ${score}/100` : undefined}
      aria-label={score !== undefined ? `Grade ${grade}, score ${score} of 100` : `Grade ${grade}`}>
      {grade}
    </div>
  );
}
