/** The time in Serui, written the way the page shows it: 21.14. */
export const jamSerui = (now: Date) =>
  new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jayapura',
  }).format(now)
