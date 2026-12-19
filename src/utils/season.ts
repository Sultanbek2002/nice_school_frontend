// Зимнее оформление включается само: с 1 декабря по конец февраля (по времени Бишкека).
export function isWinter(date: Date = new Date()): boolean {
  const month = Number(
    new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Bishkek', month: 'numeric' }).format(date),
  )
  return month === 12 || month <= 2
}
