import { describe, it, expect } from 'vitest';
import { computeScore, SEVERITY_WEIGHTS } from './scoring';
import type { Severity } from './types';

describe('computeScore', () => {
  it('clean manifest scores 100 and grades A', () => {
    const { score, grade } = computeScore([]);
    expect(score).toBe(100);
    expect(grade).toBe('A');
  });

  it('one low finding: 100 - 1 = 99, A', () => {
    const { score, grade } = computeScore(['low']);
    expect(score).toBe(99);
    expect(grade).toBe('A');
  });

  it('boundary A/B — score 90 = A', () => {
    // Need 10 penalty = 1 high
    const { score, grade } = computeScore(['high']); // 100-10=90
    expect(score).toBe(90);
    expect(grade).toBe('A');
  });

  it('boundary B — score 89 = B (one high + one low penalty = 11, score 89)', () => {
    const { score, grade } = computeScore(['high', 'low']); // 100-10-1=89
    expect(score).toBe(89);
    expect(grade).toBe('B');
  });

  it('boundary B/C — score 75 = B', () => {
    // 100 - 25 = 75 (one critical) → B
    const { score, grade } = computeScore(['critical']); // 100-25=75
    expect(score).toBe(75);
    expect(grade).toBe('B');
  });

  it('score 74 = C (one critical + one low)', () => {
    const { score, grade } = computeScore(['critical', 'low']); // 100-25-1=74
    expect(score).toBe(74);
    expect(grade).toBe('C');
  });

  it('score 55 = C', () => {
    // 100 - 45 = 55: need 45 penalty. 1 critical (25) + 2 high (20) = 45
    const { score, grade } = computeScore(['critical', 'high', 'high']);
    expect(score).toBe(55);
    expect(grade).toBe('C');
  });

  it('score 54 = D', () => {
    // 100-46=54: 1 critical (25) + 2 high (20) + 1 low (1) = 46
    const { score, grade } = computeScore(['critical', 'high', 'high', 'low']);
    expect(score).toBe(54);
    expect(grade).toBe('D');
  });

  it('score 35 = D', () => {
    // 100-65=35: 2 critical (50) + 1 high (10) + 1 medium (4) + 1 low (1) = 65
    const { score, grade } = computeScore(['critical', 'critical', 'high', 'medium', 'low']);
    expect(score).toBe(35);
    expect(grade).toBe('D');
  });

  it('score 34 = F', () => {
    // 100-66=34: 2 critical (50) + 1 high (10) + 1 medium (4) + 2 low (2) = 66
    const { score, grade } = computeScore(['critical', 'critical', 'high', 'medium', 'low', 'low']);
    expect(score).toBe(34);
    expect(grade).toBe('F');
  });

  it('multi-critical manifest floors at 0, not negative', () => {
    const crits: Severity[] = Array(10).fill('critical'); // penalty = 250
    const { score, grade } = computeScore(crits);
    expect(score).toBe(0);
    expect(grade).toBe('F');
  });

  it('SEVERITY_WEIGHTS has all four levels', () => {
    expect(SEVERITY_WEIGHTS.critical).toBe(25);
    expect(SEVERITY_WEIGHTS.high).toBe(10);
    expect(SEVERITY_WEIGHTS.medium).toBe(4);
    expect(SEVERITY_WEIGHTS.low).toBe(1);
  });
});
