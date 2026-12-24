/**
 * Date helpers using local device timezone (e.g., WITA / UTC+8 for Pohuwato)
 * instead of UTC to avoid off-by-one dates around Subuh / early morning.
 */

export function getLocalToday(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/**
 * Returns inclusive startDate and exclusive endDate (YYYY-MM-DD) for a given
 * 0-indexed month (0 = January, 11 = December), properly rolling over the year.
 */
export function getMonthRange(year, monthIndex) {
  const startMonth = String(monthIndex + 1).padStart(2, '0')
  const startDate = `${year}-${startMonth}-01`

  const isDecember = monthIndex === 11
  const endYear = isDecember ? year + 1 : year
  const endMonth = String(isDecember ? 1 : monthIndex + 2).padStart(2, '0')
  const endDate = `${endYear}-${endMonth}-01`

  return { startDate, endDate }
}

/**
 * Parses a YYYY-MM-DD string as a local Date (avoids UTC shift).
 */
export function parseLocalDate(dateStr) {
  if (!dateStr) return new Date()
  const [year, month, day] = String(dateStr).split('T')[0].split('-').map(Number)
  return new Date(year, (month || 1) - 1, day || 1)
}

/**
 * Generates dynamic year dropdown options around the current year.
 */
export function getYearOptions(yearsBefore = 2, yearsAfter = 1) {
  const currentYear = new Date().getFullYear()
  const years = []
  for (let y = currentYear - yearsBefore; y <= currentYear + yearsAfter; y++) {
    years.push(y)
  }
  return years
}
