export interface Holiday {
  id: number;
  name: string;
  date: string;
  day: string;
}

export const FIXED_HOLIDAYS_2026: Holiday[] = [
  { id: 1, name: 'New Year', date: '2026-01-01', day: 'Thursday' },
  { id: 2, name: 'Pongal', date: '2026-01-15', day: 'Thursday' },
  { id: 3, name: 'Republic Day', date: '2026-01-26', day: 'Monday' },
  { id: 4, name: 'Tamil New Year', date: '2026-04-14', day: 'Tuesday' },
  { id: 5, name: 'Labour Day', date: '2026-05-01', day: 'Friday' },
  { id: 6, name: 'Vinayagar Chaturthi', date: '2026-09-14', day: 'Monday' },
  { id: 7, name: 'Gandhi Jayanthi', date: '2026-10-02', day: 'Friday' },
  { id: 8, name: 'Ayudha Pooja', date: '2026-10-19', day: 'Monday' },
  { id: 9, name: 'Diwali', date: '2026-11-09', day: 'Monday' },
  { id: 10, name: 'Christmas', date: '2026-12-25', day: 'Friday' },
];
