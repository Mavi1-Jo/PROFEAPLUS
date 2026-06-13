import { describe, it, expect } from 'vitest';
import { getCurrentCreditPeriod } from '../ai-credits-plan-bridge';

describe('getCurrentCreditPeriod', () => {
  it('should return correct period for a given date in the middle of the year', () => {
    const testDate = new Date(2024, 5, 15); // June 15, 2024
    const result = getCurrentCreditPeriod(testDate);

    expect(result).toEqual({
      periodStart: new Date(2024, 5, 1),
      periodEnd: new Date(2024, 6, 1),
      periodYear: 2024,
      periodMonth: 6,
    });
  });

  it('should handle year rollover correctly (December)', () => {
    const testDate = new Date(2024, 11, 20); // December 20, 2024
    const result = getCurrentCreditPeriod(testDate);

    expect(result).toEqual({
      periodStart: new Date(2024, 11, 1),
      periodEnd: new Date(2025, 0, 1), // Jan 1 of next year! (Date handles this overflow automatically)
      periodYear: 2024,
      periodMonth: 12,
    });
  });

  it('should handle January correctly', () => {
    const testDate = new Date(2025, 0, 5); // January 5, 2025
    const result = getCurrentCreditPeriod(testDate);

    expect(result).toEqual({
      periodStart: new Date(2025, 0, 1),
      periodEnd: new Date(2025, 1, 1),
      periodYear: 2025,
      periodMonth: 1,
    });
  });

  it('should default to current date when no date is provided', () => {
    const beforeDate = new Date();
    const result = getCurrentCreditPeriod();


    // We can't strictly compare dates because of execution time,
    // but we can check if it falls into the right year and month
    expect(result.periodYear).toBe(beforeDate.getFullYear());
    expect(result.periodMonth).toBe(beforeDate.getMonth() + 1);
  });
});
