/** Format whole seconds as quiet minute-oriented copy for Home / activity (D109). */
export function formatReadingMinutes(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds / 60));
  if (total < 60) {
    return total === 1 ? "1 min" : `${total} min`;
  }
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (minutes === 0) {
    return hours === 1 ? "1 hr" : `${hours} hr`;
  }
  return `${hours} hr ${minutes} min`;
}
