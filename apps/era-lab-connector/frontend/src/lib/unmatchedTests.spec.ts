import { describe, expect, it } from 'vitest';
import { unmatchedTestsFraction } from './unmatchedTests';

describe('unmatchedTestsFraction', () => {
  it('shows recognized over total', () => {
    expect(unmatchedTestsFraction({ sentCount: 5, remainingCount: 1 })).toBe('5/6');
  });
});
