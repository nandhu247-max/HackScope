export function exportJson(events, assess) {
  return JSON.stringify(events.map(event=>({...event,eligibilityAssessment:assess(event)})),null,2);
}

const escapeText = value => String(value).replace(/\\/g,'\\\\').replace(/\r?\n|\r/g,'\\n').replace(/[,;]/g,'\\$&');
const dateValue = value => value.replaceAll('-','');
export function nextDay(value) {
  return dateValue(new Date(Date.parse(value)+86_400_000).toISOString().slice(0,10));
}

function fold(line) {
  const encoder = new TextEncoder();
  let output = '';
  let bytes = 0;
  for (const character of line) {
    const size = encoder.encode(character).length;
    if (bytes+size > 75) {
      output += '\r\n ';
      bytes = 1;
    }
    output += character;
    bytes += size;
  }
  return output;
}

export function exportCalendar(events) {
  const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//HackScope//Events//EN','CALSCALE:GREGORIAN'];
  for (const event of events) {
    const timestamp = new Date(event.retrievedAt).toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z');
    function addEntry(kind,title,start,end) {
      lines.push('BEGIN:VEVENT',
        'UID:'+kind+'-'+encodeURIComponent(event.eventUrl)+'@hackscope.local',
        'DTSTAMP:'+timestamp, 'DTSTART;VALUE=DATE:'+dateValue(start),
        'DTEND;VALUE=DATE:'+nextDay(end),'SUMMARY:'+escapeText(title),
        'URL:'+event.eventUrl,'END:VEVENT');
    }
    if (event.start && !event.scheduleNotice && !event.conflicts?.start && !event.conflicts?.end) {
      addEntry('event',event.title,event.start,event.end || event.start);
    }
    if (event.deadline && !event.conflicts?.deadline && event.status !== 'closed') {
      addEntry('deadline','Registration deadline: '+event.title,event.deadline,event.deadline);
    }
  }
  lines.push('END:VCALENDAR','');
  return lines.map(fold).join('\r\n');
}
