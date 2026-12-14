import {assessEligibility} from './eligibility.mjs';
import {exportCalendar,exportJson,nextDay} from './exports.mjs';
import {weekendShortlist} from './shortlist.mjs';
import {rankEvent} from './ranking.mjs';

const el = id => document.getElementById(id);
let events = [];
let calendarActive = false;
let weekendActive = false;
let selectedDay = null;
let searchState = 'idle';
let knownCards = new Set();
const pendingBrowserChecks = new Set();
const browserErrors = new Map();
const todayInIndia = () => new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const displayDate = date => date ? new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(date+'T00:00:00Z')) : 'Not stated';
let shownMonth = todayInIndia().slice(0,7);
function verdict(event) {
  return assessEligibility(event, {
    team: Number(el('team').value),
    institution: el('institution').value,
    year: el('year').value
  });
}
function append(parent, tag, value, css) {
  const node = document.createElement(tag);
  node.textContent = value;
  if (css) node.className = css;
  parent.append(node);
  return node;
}
function link(parent, title, href) {
  const node = append(parent,'a',title);
  node.href = href; node.target = '_blank'; node.rel = 'noopener noreferrer';
  return node;
}
function visible() {
  return events.filter(e=> !el('filter').value || (el('filter').value==='open' ? e.status==='open' : verdict(e)[0]==='Team size blocker'))
    .map(event=>({event,ranking:rankingFor(event)}))
    .sort((a,b)=>b.ranking.score-a.ranking.score || a.event.title.localeCompare(b.event.title))
    .map(({event,ranking})=>({...event,ranking}));
}
function rankingFor(event) {
  return rankEvent(event,{interests:el('interests').value,today:todayInIndia(),eligibility:verdict(event)[0],mode:el('mode').value,region:el('region').value});
}
async function checkRegistrationInBrowser(event) {
  if (pendingBrowserChecks.size) return;
  pendingBrowserChecks.add(event.eventUrl);
  browserErrors.delete(event.eventUrl);
  draw();
  try {
    const response=await fetch('/api/verify?'+new URLSearchParams({event:event.eventUrl}),{method:'POST'});
    const result=await response.json();
    if (!response.ok) throw new Error(result.error);
    events=events.map(row=>row.eventUrl===event.eventUrl ?
      {...row,...result,browserCheckAvailable:false} : row);
  } catch(error) {
    browserErrors.set(event.eventUrl,error instanceof TypeError ? 'The local server could not be reached. Try again.' : error.message);
  } finally {
    pendingBrowserChecks.delete(event.eventUrl);
    draw();
  }
}
function renderCalendar(results) {
  const grid = el('month-grid');
  grid.replaceChildren();
  const first = new Date(shownMonth+'-01T00:00:00Z');
  el('month-title').textContent = first.toLocaleDateString('en-IN',{month:'long',year:'numeric',timeZone:'UTC'});
  const startOffset = (first.getUTCDay()+6)%7;
  const days = new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
  for (const label of ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']) append(grid,'div',label,'weekday');
  for (let offset=0;offset<startOffset;offset++) append(grid,'div','','calendar-spacer').setAttribute('aria-hidden','true');
  let monthHasResults = false;
  const today = todayInIndia();
  for (let number=1;number<=days;number++) {
    const date = shownMonth+'-'+String(number).padStart(2,'0');
    const deadlines = results.filter(event=>event.deadline===date);
    const eventsThatDay = results.filter(event=>event.start && !event.scheduleNotice && event.start<=date && date<=(event.end || event.start));
    if (deadlines.length || eventsThatDay.length) monthHasResults = true;
    const cell = append(grid,'button','','calendar-day');
    cell.type = 'button';
    cell.setAttribute('aria-label',date+', '+eventsThatDay.length+' events, '+deadlines.length+' registration deadlines');
    cell.setAttribute('aria-pressed',String(date===selectedDay));
    if (date===today) cell.setAttribute('aria-current','date');
    append(cell,'span',String(number),'day-number');
    if (eventsThatDay.length) append(cell,'span',eventsThatDay.length+' event'+(eventsThatDay.length===1?'':'s'),'day-event');
    if (deadlines.length) append(cell,'span',deadlines.length+' due','day-deadline');
    cell.disabled = !deadlines.length && !eventsThatDay.length;
    cell.onclick = ()=>{ selectedDay = selectedDay===date ? null : date; draw(); grid.querySelector('[aria-label^="'+date+',"]')?.focus(); };
  }
  const undated = results.filter(event=>!event.start && !event.deadline).length;
  el('calendar-note').textContent = (selectedDay ? 'Showing events and deadlines for '+selectedDay+'. Select the day again to clear.' :
    monthHasResults ? 'Select a day to see its events and registration deadlines. Dates are shown in IST.' : 'No events or registration deadlines in this month.') +
    (undated ? ' '+undated+' results have no published dates and appear in List.' : '');
}
function changeMonth(offset) {
  const first = new Date(shownMonth+'-01T00:00:00Z');
  first.setUTCMonth(first.getUTCMonth()+offset);
  shownMonth = first.toISOString().slice(0,7);
  selectedDay = null;
  draw();
}
el('previous-month').onclick = ()=>changeMonth(-1);
el('next-month').onclick = ()=>changeMonth(1);
function showView(view) {
  calendarActive = view === 'calendar';
  weekendActive = view === 'weekend';
  selectedDay = null;
  el('calendar-panel').hidden = !calendarActive;
  el('weekend-panel').hidden = !weekendActive;
  for (const name of ['list','calendar','weekend']) el(name+'-view').setAttribute('aria-pressed',String(view===name));
  draw();
}
el('list-view').onclick = ()=>showView('list');
el('calendar-view').onclick = ()=>showView('calendar');
el('weekend-view').onclick = ()=>showView('weekend');
function draw() {
  const root = el('cards');
  const openDetails = new Set([...root.querySelectorAll('details[open]')].map(node=>node.dataset.panel));
  const priorCards = knownCards;
  root.replaceChildren();
  const allResults = visible();
  if (calendarActive) renderCalendar(allResults);
  let results = calendarActive && selectedDay ? allResults.filter(event=>
    event.deadline===selectedDay || (event.start && !event.scheduleNotice && event.start<=selectedDay && selectedDay<=(event.end || event.start))) : allResults;
  const overlaps = new Map();
  if (weekendActive) {
    const panel = el('weekend-panel');
    panel.replaceChildren();
    const {saturday,sunday,entries,deadlines} = weekendShortlist(allResults,todayInIndia());
    append(panel,'h2','Weekend shortlist');
    append(panel,'p',saturday+' to '+sunday+' (IST). Date overlaps may still allow both events if their times differ.');
    append(panel,'p',entries.length+' events this weekend · '+deadlines.length+' registration deadlines by Sunday');
    for (const entry of entries) if (entry.overlaps.length) overlaps.set(entry.event.eventUrl,entry.overlaps);
    const included = new Set([...entries.map(entry=>entry.event.eventUrl),...deadlines.map(event=>event.eventUrl)]);
    results = allResults.filter(event=>included.has(event.eventUrl));
  }
  for (const e of results) {
    const card = append(root,'article','');
    if (!priorCards.has(e.eventUrl)) card.classList.add('enter');
    const meta = append(card,'div','','card-meta');
    append(meta,'small',e.source);
    append(meta,'span',e.status==='open'?'Verified open':e.status==='closed'?'Registration closed':e.signup && e.registrationUrl?'Registration offered · Unverified':'Registration unverified','badge '+e.status);
    if (e.approvalRequired) append(meta,'span','Host approval required','badge unclear');
    append(card,'h3',e.title);
    const dates = append(card,'dl','','event-dates');
    const eventDate = append(dates,'div','');
    append(eventDate,'dt','Event date');
    append(eventDate,'dd',displayDate(e.start)+(e.end && e.end!==e.start?' – '+displayDate(e.end):''));
    const deadline = append(dates,'div','');
    append(deadline,'dt','Apply by');
    append(deadline,'dd',displayDate(e.deadline));
    if (e.scheduleNotice) append(card,'p',e.scheduleNotice,'event-note');
    if (overlaps.has(e.eventUrl)) append(card,'p','Dates overlap with '+overlaps.get(e.eventUrl).join(', ')+'. Check the event times before committing.','event-note');
    if (e.conflicts || e.statusConflict) append(card,'p','Sources disagree. Check the organizer’s page before relying on these dates or registration status.','event-note');
    else if (e.registrationReason && e.status!=='closed') append(card,'p',e.registrationReason,'registration-note');
    const assessment = append(card,'div','','eligibility');
    const [label, reason] = verdict(e);
    const tone = /blocker|restriction|not eligible/i.test(label) ? 'blocked' : /unclear/i.test(label) ? 'unclear' : 'fit';
    append(assessment,'strong',label,'badge '+tone);
    append(assessment,'p',reason);
    const actions = append(card,'div','','card-actions');
    if (e.registrationUrl && e.status !== 'closed') {
      const onDevfolio = new URL(e.registrationUrl).hostname.endsWith('.devfolio.co');
      link(actions,e.approvalRequired?'View join request':e.status==='open'?'View registration':onDevfolio?'Check on Devfolio':'Check registration',e.registrationUrl).className = 'action primary';
    }
    if (e.browserCheckAvailable && e.status==='unverified') {
      const check=append(actions,'button',pendingBrowserChecks.has(e.eventUrl)?'Checking with TinyAgent…':'Verify with TinyAgent (paid)');
      check.type='button';
      check.disabled=!!pendingBrowserChecks.size;
      check.onclick=()=>checkRegistrationInBrowser(e);
      if (browserErrors.has(e.eventUrl)) append(card,'p',browserErrors.get(e.eventUrl),'event-note').setAttribute('role','status');
    }
    link(actions,'Event source',e.eventUrl).className = 'action';
    if (e.start && !e.scheduleNotice && !e.conflicts?.start && !e.conflicts?.end) {
      const calendarDates = e.start.replaceAll('-','')+'/'+nextDay(e.end || e.start);
      const calendar = new URL('https://calendar.google.com/calendar/render');
      calendar.search = new URLSearchParams({action:'TEMPLATE',text:e.title,dates:calendarDates,details:e.eventUrl});
      link(actions,'Add to Google Calendar',calendar.href).className = 'action';
    }
    const ranking = append(card,'details','');
    ranking.dataset.panel = e.eventUrl+'#rank';
    ranking.open = openDetails.has(ranking.dataset.panel);
    append(ranking,'summary','Why this ranked here');
    const reasons = append(ranking,'ul','');
    for (const reason of e.ranking.reasons) append(reasons,'li',reason);
    const details = append(card,'details','');
    details.dataset.panel = e.eventUrl+'#evidence';
    details.open = openDetails.has(details.dataset.panel);
    append(details,'summary','Published evidence');
    append(details,'p','Checked '+new Date(e.retrievedAt).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST','checked');
    if (e.themes?.length) append(details,'p','Published tracks: '+e.themes.join(', '));
    for (const detail of [e.modeEvidence || e.mode,e.venue,e.prize,e.fee].filter(Boolean)) append(details,'p',detail);
    for (const evidence of [...e.eligibility,e.eventEvidence,e.deadlineEvidence].filter(Boolean)) append(details,'p',evidence);
    for (const [field,values] of Object.entries(e.conflicts || {})) append(details,'p','Different '+field+' dates: '+values.join(', '));
    const refs = append(details,'ul','');
    for (const ref of e.sources) link(append(refs,'li',''),ref.name,ref.url);
    if (e.registrationSource) link(append(refs,'li',''),'Organizer’s application link source',e.registrationSource);
  }
  knownCards = new Set(events.map(event=>event.eventUrl));
  el('empty-state').hidden = !!results.length;
  const empty = searchState==='running' ? ['Checking event pages','Results appear here as each source finishes.'] :
    searchState==='error' ? ['Couldn’t finish the search','Check the message above. You can try again when you’re ready.'] :
    searchState==='idle' ? ['Start with your interests','Search live events to see deadlines and entry requirements in one place.'] :
    events.length && weekendActive ? ['Nothing on this weekend','Switch to List to see other dates.'] :
    events.length ? ['No events in this view','Try another date or change the filter.'] :
    ['No upcoming events found','Check source coverage to see which sites responded.'];
  el('empty-title').textContent = empty[0];
  el('empty-note').textContent = empty[1];
  for (const id of ['json','calendar','digest']) el(id).disabled = results.length===0;
}
for (const id of ['interests','institution','year','team','mode','region','filter']) el(id).addEventListener('input',draw);
const chips = [...document.querySelectorAll('[data-interest]')];
const teamButtons = [...document.querySelectorAll('[data-team]')];
const teamMore = document.querySelector('[data-team-more]');
function syncTeam() {
  const number = Number(el('team').value);
  el('team-summary').textContent = number===1 ? 'Solo (1)' : number>1 ? 'Team of '+number : 'Enter team size';
  for (const button of teamButtons) button.setAttribute('aria-pressed',String(Number(button.dataset.team)===number));
  teamMore.setAttribute('aria-pressed',String(number>=4));
}
function setProfileOpen(open) {
  el('profile-panel').classList.toggle('is-open',open);
  el('mobile-profile').setAttribute('aria-expanded',String(open));
}
el('mobile-profile').onclick = ()=>setProfileOpen(el('mobile-profile').getAttribute('aria-expanded')!=='true');
for (const button of teamButtons) button.onclick = ()=>{
  el('team').value = button.dataset.team;
  el('team').dispatchEvent(new Event('input'));
};
teamMore.onclick = ()=>{
  setProfileOpen(true);
  if (Number(el('team').value)<4) {
    el('team').value='4';
    el('team').dispatchEvent(new Event('input'));
  }
  el('team').focus();
  el('team').select();
};
el('team').addEventListener('input',syncTeam);
el('mobile-search').onclick = ()=>{
  if (!el('search').checkValidity()) setProfileOpen(true);
  el('search').requestSubmit();
};
function syncChips() {
  const current = el('interests').value.toLowerCase().split(',').map(term=>term.trim());
  for (const chip of chips) chip.setAttribute('aria-pressed',String(current.includes(chip.dataset.interest.toLowerCase())));
}
el('reset-profile').onclick = ()=>{
  el('search').reset();
  syncTeam();
  syncChips();
  draw();
};
el('interests').addEventListener('input',syncChips);
for (const chip of chips) chip.onclick = ()=>{
  const terms = el('interests').value.split(',').map(term=>term.trim()).filter(Boolean);
  const index = terms.findIndex(term=>term.toLowerCase()===chip.dataset.interest.toLowerCase());
  if (index===-1) terms.push(chip.dataset.interest);
  else terms.splice(index,1);
  el('interests').value = terms.join(', ');
  syncChips();
  draw();
};
function updateStatus(state, text) {
  searchState = state;
  el('status').dataset.state = state;
  el('status').textContent = text;
}
function showSearchIssue(message) {
  el('search-error-message').textContent=message;
  el('search-error').hidden=false;
}
const exportMenu = document.querySelector('.export-menu');
document.addEventListener('pointerdown', event=>{
  if (exportMenu.open && !exportMenu.contains(event.target)) exportMenu.open=false;
});
document.addEventListener('focusin', event=>{
  if (exportMenu.open && !exportMenu.contains(event.target)) exportMenu.open=false;
});
exportMenu.addEventListener('keydown',event=>{
  if (event.key!=='Escape' || !exportMenu.open) return;
  event.preventDefault();
  exportMenu.open=false;
  exportMenu.querySelector('summary').focus();
});
exportMenu.addEventListener('click',event=>{
  if (event.target.closest('.export-options button:not(:disabled)')) {
    exportMenu.open=false;
    exportMenu.querySelector('summary').focus();
  }
});
el('retry-search').onclick = ()=>el('search').requestSubmit();
el('search').addEventListener('submit',async event=>{
  event.preventDefault();
  if (el('submit').disabled) return;
  const scope = el('scope').value;
  const total = scope==='all' ? el('scope').options.length-1 : 1;
  let checked = 0;
  const issues = [];
  el('submit').disabled=true; el('mobile-search').disabled=true;
  el('mobile-search').textContent='Searching…'; el('search').dataset.running='true'; el('submit-label').textContent='Searching…';
  if (matchMedia('(max-width:860px)').matches) setProfileOpen(false);
  selectedDay=null; el('search-error').hidden=true;
  updateStatus('running','Checking '+total+' source'+(total===1?'':'s')+'…');
  el('sources').replaceChildren(); el('coverage').open=true; el('coverage-empty').hidden=true;
  el('source-meter').textContent='0 / '+total+' checked';
  el('header-progress').hidden=false;
  el('header-progress').textContent='Checking '+total+' source'+(total===1?'':'s');
  draw();
  const params = new URLSearchParams({days:el('days').value,q:el('interests').value,scope});
  try {
    const response = await fetch('/api/search?'+params,{headers:{Accept:'application/x-ndjson'}});
    if (!response.ok) {
      const payload = await response.json().catch(()=>null);
      throw new Error(payload?.error || 'The local server could not start this search. Try again.');
    }
    if (!response.body || !response.headers.get('content-type')?.includes('application/x-ndjson')) {
      throw new Error('The dashboard could not read the search response. Refresh the page and try again.');
    }
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer=''; let finished=false;
    while (true) {
      const {value,done} = await reader.read();
      if (done) break;
      buffer+=value;
      const records=buffer.split('\n'); buffer=records.pop();
      for (const line of records) {
        const item=JSON.parse(line);
        if (item.type==='source') {
          checked++;
          if (item.error || (item.attempted>0 && item.checked===0)) issues.push(item.source);
          const entry = append(el('sources'),'li','');
          entry.dataset.state = item.error ? 'error' : 'complete';
          append(entry,'strong',item.source);
          append(entry,'span',item.error || item.found+' events · '+item.checked+' / '+item.attempted+' pages read');
          el('source-meter').textContent=checked+' / '+total+' checked';
          el('header-progress').textContent=checked+' of '+total+' sources checked';
          updateStatus('running','Checked '+checked+' of '+total+' sources…');
        }
        if (item.type==='error') throw new Error(item.message);
        if (item.type==='results' && item.events.length) { events=item.events; draw(); }
        if (item.type==='complete') {
          finished=true;
          if (!item.count) events=[];
          const suffix = scope!=='all' ? ' · '+scope : item.count<15 ? ' · See source coverage' : '';
          updateStatus('done',item.count+' distinct event'+(item.count===1?'':'s')+suffix);
          if (issues.length) showSearchIssue('Could not read event pages on '+issues.join(', ')+'. Results from responding sources are shown.');
        }
      }
    }
    if (!finished) throw new Error('Search ended early. Results already received are shown.');
  } catch(error) {
    const message = error instanceof TypeError ? 'Lost contact with the local search server. Check that HackScope is running and try again.' : error.message;
    updateStatus('error',events.length ? 'Search interrupted · Showing available results' : 'Search interrupted');
    showSearchIssue(message);
  }
  finally {
    el('submit').disabled=false;
    el('mobile-search').disabled=false;
    el('mobile-search').textContent='Search live';
    el('search').dataset.running='false';
    el('submit-label').textContent='Search live events';
    if (!events.length) draw();
    const neutralFocus = [document.body,el('submit'),el('mobile-search')].includes(document.activeElement);
    if (neutralFocus && events.length && matchMedia('(max-width: 860px)').matches) {
      el('results-title').focus({preventScroll:true});
      el('results-title').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    }
  }
});
function download(filename,type,body) {
  const url=URL.createObjectURL(new Blob([body],{type}));
  const a=document.createElement('a'); a.href=url; a.download=filename; a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
el('json').onclick=()=>download('hackscope.json','application/json',exportJson(visible(),verdict));
el('calendar').onclick=()=>download('hackscope.ics','text/calendar;charset=utf-8',exportCalendar(visible()));
el('digest').onclick=async ()=>{
  try {
    await navigator.clipboard.writeText(visible().map(e=>e.title+' | '+verdict(e)[0]+' | '+e.status+' | Deadline '+(e.deadline||'unknown')+'\n'+(e.registrationUrl || e.eventUrl)).join('\n\n'));
    el('status').textContent='Digest copied.';
  } catch { el('status').textContent='Clipboard unavailable in this browser.'; }
};
