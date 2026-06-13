import { describe, it, expect, vi, afterEach } from 'vitest';
import { getCurrentWeekRange } from '../week-range';

describe('getCurrentWeekRange', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('should return the correct week range for a given date', () => {
    // Set system time to a specific date (e.g., Wednesday, 2023-10-25)
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2023-10-25T12:00:00Z'));

    const range = getCurrentWeekRange();

    // Monday should be 2023-10-23
    expect(range.weekStart).toBe('2023-10-23');
    // Sunday should be 2023-10-29
    expect(range.weekEnd).toBe('2023-10-29');
  });

  it('should correctly handle when the current date is Monday', () => {
    // Set system time to Monday, 2023-10-23
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2023-10-23T12:00:00Z'));

    const range = getCurrentWeekRange();

    // Monday should be 2023-10-23
    expect(range.weekStart).toBe('2023-10-23');
    // Sunday should be 2023-10-29
    expect(range.weekEnd).toBe('2023-10-29');
  });

  it('should correctly handle when the current date is Sunday', () => {
    // Set system time to Sunday, 2023-10-29
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2023-10-29T12:00:00Z'));

    const range = getCurrentWeekRange();

    // Monday should be 2023-10-23
    expect(range.weekStart).toBe('2023-10-23');
    // Sunday should be 2023-10-29
    expect(range.weekEnd).toBe('2023-10-29');
  });

  it('should correctly handle transitions across months', () => {
    // Set system time to Wednesday, 2023-11-01
    // The previous Monday is 2023-10-30
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2023-11-01T12:00:00Z'));

    const range = getCurrentWeekRange();

    expect(range.weekStart).toBe('2023-10-30');
    expect(range.weekEnd).toBe('2023-11-05');
  });

  it('should correctly handle transitions across years', () => {
    // Set system time to Tuesday, 2024-01-02
    // The previous Monday is 2024-01-01
    // Sunday is 2024-01-07
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2024-01-02T12:00:00Z'));

    const range = getCurrentWeekRange();

    expect(range.weekStart).toBe('2024-01-01');
    expect(range.weekEnd).toBe('2024-01-07');

    // Set system time to Sunday, 2023-12-31
    // Monday should be 2023-12-25
    vi.setSystemTime(new Date('2023-12-31T12:00:00Z'));
    const range2 = getCurrentWeekRange();
    expect(range2.weekStart).toBe('2023-12-25');
    expect(range2.weekEnd).toBe('2023-12-31');
  });
});
