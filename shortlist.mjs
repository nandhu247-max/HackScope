const dayMs = 86_400_000;
const shift = (date, days) => new Date(Date.parse(date)+days*dayMs).toISOString().slice(0,10);

export function weekendShortlist(events, today) {
  const weekday = new Date(today).getUTCDay();
  const saturday = shift(today, weekday === 0 ? -1 : 6-weekday);
  const sunday = shift(saturday,1);
  const dated = events.filter(event=>event.start && !event.scheduleNotice && !event.conflicts?.start && !event.conflicts?.end &&
    event.start<=sunday && (event.end || event.start)>=saturday);
  const entries = dated.map(event=>({
    event,
    overlaps:dated.filter(other=>other!==event &&
      Math.max(Date.parse(event.start),Date.parse(other.start),Date.parse(saturday)) <=
      Math.min(Date.parse(event.end || event.start),Date.parse(other.end || other.start),Date.parse(sunday)))
      .map(other=>other.title)
  }));
  const deadlines = events.filter(event=>event.deadline && !event.conflicts?.deadline &&
    event.status!=='closed' && event.deadline>=today && event.deadline<=sunday);
  return {saturday,sunday,entries,deadlines};
}
