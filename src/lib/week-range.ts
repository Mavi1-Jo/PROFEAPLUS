export type WeekRange = { weekStart: string; weekEnd: string };

function formatLocalDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getCurrentWeekRange(referenceDate: Date = new Date()): WeekRange {
  const day = referenceDate.getDay(); // 0=Sunday
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(referenceDate);
  monday.setDate(referenceDate.getDate() + diffToMonday);
  monday.setHours(0, 0, 0, 0);

  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);

  return { weekStart: formatLocalDate(monday), weekEnd: formatLocalDate(sunday) };
}

export function getPreviousWeekRange(referenceDate: Date = new Date()): WeekRange {
  const current = getCurrentWeekRange(referenceDate);
  const curMonday = new Date(current.weekStart + "T00:00:00");
  const prevMonday = new Date(curMonday);
  prevMonday.setDate(curMonday.getDate() - 7);
  prevMonday.setHours(0, 0, 0, 0);

  const prevSunday = new Date(prevMonday);
  prevSunday.setDate(prevMonday.getDate() + 6);
  prevSunday.setHours(23, 59, 59, 999);

  return { weekStart: formatLocalDate(prevMonday), weekEnd: formatLocalDate(prevSunday) };
}
