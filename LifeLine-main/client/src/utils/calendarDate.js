const displayCalendar = new Intl.DateTimeFormat('en-PK', { dateStyle: 'medium', timeZone: 'UTC' });
const pakistanDateTime = new Intl.DateTimeFormat('en-PK', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Karachi',
});

export function formatCalendarDate(date) {
  return displayCalendar.format(new Date(`${date}T00:00:00Z`));
}

export function formatPakistanDateTime(timestamp) {
  return pakistanDateTime.format(new Date(timestamp));
}
