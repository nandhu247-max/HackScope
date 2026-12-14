const sources = [
  ['Devfolio','devfolio.co'], ['Unstop','unstop.com'], ['Luma','luma.com,lu.ma'],
  ['Hack Club','hackclub.com'], ['MLH','mlh.io'], ['HackIndia','hackindia.org']
];
export const sourceNames = sources.map(([name])=>name);
const dayMs = 86_400_000;
const day = value => new Date(value + 19_800_000).toISOString().slice(0,10);
const clean = text => String(text || '').replace(/\s+/g,' ').trim();
const linesOf = text => String(text || '').split(/\r?\n/).map(line => clean(line.replace(/[*#]/g,''))).filter(Boolean);
const openLabel = /^(?:register now|apply now|registration (?:is )?open|applications (?:are )?open|sign up now)\b/i;
const closedLabel = /registration (?:is |has )?closed|no longer accepting|event (?:has been )?cancell?ed|applications (?:are |have )?closed/i;
const scheduleNotice = lines => lines.find(line=>/^(?:[\s\-:!]*(?:event|hackathon)(?:\s+(?:is|has been|was))?\s+)?(?:cancelled|canceled|postponed)\b|^(?:event\s+)?status\s*:\s*(?:cancelled|canceled|postponed)\b/i.test(line));
function publicLink(value) {
  try { const u = new URL(value); if (u.protocol === 'https:' && !u.username && !u.password) return u.href; } catch {}
  return null;
}
function isDetailUrl(value) {
  const {pathname} = new URL(value);
  return pathname !== '/' &&
    !/^\/(?:news|blog|articles?)(?:\/|$)/i.test(pathname) &&
    !/^\/(?:hackathons?|events?|discover|calendar|search|competitions?|workshops?)\/?$/i.test(pathname);
}
function isHackIndiaIndex(url) {
  return isSourceUrl(url,'hackindia.org') && /^\/(?:hackathons\/?|tags\/[a-z0-9-]+\/?|)$/i.test(new URL(url).pathname);
}
export function isSourceUrl(value, domain) {
  const {hostname} = new URL(value);
  return domain.split(',').some(name => hostname === name || hostname.endsWith('.'+name));
}
function pageLinks(page) {
  return [
    ...[...String(page.text || '').matchAll(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g)].map(match=>[match[1],publicLink(match[2])]),
    ...(page.links || []).map(link=>typeof link === 'string' ? ['',publicLink(link)] :
      [link?.text || link?.anchor_text || link?.label || '',publicLink(link?.url || link?.href)])
  ].filter(([,url])=>url);
}
function applicationLink(page) {
  const listing = publicLink(page.final_url || page.url);
  const listingUrl = listing ? new URL(listing) : null;
  const unstopId = listingUrl && isSourceUrl(listing,'unstop.com') ?
    listingUrl.pathname.match(/^\/hackathons\/[^/]+-(\d+)(?:\/amp)?\/?$/)?.[1] : null;
  return pageLinks(page).find(([label,url])=>{
    const {hostname,pathname} = new URL(url);
    if (/\b(?:sign[ -]?in|log[ -]?in)\b/i.test(label) || /\/(?:signin|login)\b/i.test(pathname)) return false;
    return /\b(?:register|apply|sign up)\b/i.test(label) ||
      (unstopId && isSourceUrl(url,'unstop.com') && pathname.replace(/\/$/,'') === '/competitions/'+unstopId+'/register') ||
      (/^.+\.devfolio\.co$/i.test(hostname) && /^\/(?:overview|apply)\/?$/i.test(pathname));
  })?.[1] || null;
}
function organizerLink(page) {
  const source = publicLink(page.final_url || page.url);
  if (!source) return null;
  const host = new URL(source).hostname;
  const labelled = pageLinks(page).find(([label,url])=>
    /^(?:official (?:event )?website|event website|website)\s*$/i.test(label) &&
    new URL(url).hostname !== host)?.[1];
  if (labelled) return labelled;
  const explicit = String(page.text || '').match(/\b(?:official (?:event )?website|event website|website)\s*:\s*(https:\/\/[^\s<>)]+)/i);
  const url = publicLink(explicit?.[1]);
  return url && new URL(url).hostname !== host ? url : null;
}
export async function findRegistration(event, page, readPage) {
  if (event.registrationUrl || event.status === 'closed') return;
  const organizer = organizerLink(page);
  if (!organizer) return;
  const official = await readPage(organizer);
  if (!official) return;
  const apply = applicationLink(official);
  if (!apply) return;
  event.registrationUrl = apply;
  event.registrationSource = publicLink(official.final_url || official.url) || organizer;
}
export function inWindow(event, today, until) {
  if (event.start) return event.start <= until && (event.end || event.start) >= today;
  return !!event.deadline && event.deadline >= today && event.deadline <= until;
}
export function registrationCheck(event, page, today) {
  const result = (status,reason)=>({status,reason});
  if (event.scheduleNotice) return result('closed',event.scheduleNotice);
  if (event.deadline && event.deadline < today) return result('closed','The published deadline has passed.');
  if (!event.registrationUrl) return result('unverified','No public application link was found.');
  if (!page || urlKey(page.url) !== urlKey(event.registrationUrl)) return result('unverified','The application page could not be read during this search.');
  const lines = linesOf(page.text);
  const heading = [page.title, ...lines.slice(0,15)].join(' ').toLowerCase();
  const identity = event.title.toLowerCase().match(/[a-z][a-z0-9]{3,}/g)?.find(word=>
    !['devfolio','unstop','hackathon','event','india','register','registration','upcoming'].includes(word));
  if (/cookies (?:are )?disabled|enable (?:javascript|cookies)|captcha|page not found/i.test(heading) ||
      /\/(?:login|signin)(?:\/|$)/i.test(publicLink(page.final_url || page.url) || '')) {
    return result('unverified','The application destination requires a browser session or is unavailable.');
  }
  if (!identity || !heading.includes(identity)) return result('unverified','The application page did not identify this event.');
  const notice = scheduleNotice(lines);
  if (notice) return {...result('closed',notice),scheduleNotice:notice};
  if (lines.some(line=>closedLabel.test(line))) return result('closed','The application page says registration is closed.');
  const labels = lines.map(line=>line.replace(/^\[([^\]]+)\]\(.*?\)/,'$1'));
  const formVisible = labels.some(line=>/^(?:full name|name|your name)\s*[:*]?$/i.test(line)) &&
    labels.some(line=>/^(?:your )?(?:email|email address)\s*[:*]?$/i.test(line)) &&
    labels.some(line=>/^(?:submit(?: application)?|apply|register)\s*$/i.test(line));
  if (formVisible) return result('open','A matching public registration form is visible.');
  if (event.approvalRequired && urlKey(event.registrationUrl) === urlKey(event.eventUrl)) {
    return result('unverified','The organizer invites registration requests. The form still needs a manual check.');
  }
  const open = labels.find(line=>openLabel.test(line));
  return open ? result('open','The matching application page shows “'+open.slice(0,100)+'”.') :
    result('unverified','The application page did not show an open status or a public form.');
}
export const verifyRegistration = (event,page,today) => registrationCheck(event,page,today).status;
const months = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
function dates(text) {
  const output = [];
  const range = text.match(/\b(\d{1,2})\s*[-–—]\s*(\d{1,2})\s+([a-z]{3,9})[ ,]+(20\d\d)\b/i);
  if (range) return dates(range[1]+' '+range[3]+' '+range[4]+'; '+range[2]+' '+range[3]+' '+range[4]);
  const pattern = /\b(20\d\d)-(\d\d)-(\d\d)(?:T\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d))?\b|\b(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,9})[ ,]+(20\d\d)\b|\b([a-z]{3,9})\s+(\d{1,2})(?:st|nd|rd|th)?[, ]+(20\d\d)\b/gi;
  for (const m of text.matchAll(pattern)) {
    if (m[1] && m[0].length>10 && Number.isFinite(Date.parse(m[0]))) {
      output.push(day(Date.parse(m[0])));
      continue;
    }
    const month = m[2] ? Number(m[2]) : months.indexOf((m[5] || m[7]).slice(0,3).toLowerCase())+1;
    const result = [m[1] || m[6] || m[9],String(month).padStart(2,'0'),String(Number(m[3] || m[4] || m[8])).padStart(2,'0')].join('-');
    const parsed = new Date(result);
    if (Number.isFinite(+parsed) && parsed.toISOString().startsWith(result)) output.push(result);
  }
  return output;
}
export function extractThemes(text) {
  const themes = new Set();
  let inTracks = false;
  let read = 0;
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const heading = line.replace(/^#{1,6}\s+/,'').replace(/^\*{1,2}(.*?)\*{1,2}$/,'$1').trim();
    const tracks = heading.match(/^(?:choose your track|(?:innovation|hackathon|challenge|event|competition)\s+(?:tracks?|themes?)|tracks?|themes?)\s*:?\s*(.*)$/i);
    if (tracks && (!tracks[1] || heading.includes(':'))) {
      inTracks = true;
      read = 0;
      if (tracks[1]) for (const item of tracks[1].split(/[,;|]/)) if (item.trim()) themes.add(item.trim());
      continue;
    }
    if (!inTracks) continue;
    if (/^#{1,6}\s|^\*\*[^*]+\*\*$/.test(line) || /^\|\s*-/.test(line)) {
      inTracks = false;
      continue;
    }
    const item = line.match(/^(?:[-*•]|\d+[.)])\s+(.+?)\s*$/);
    if (item && item[1].length<=160) {
      const label = item[1].replace(/\*\*/g,'').split(/:\s+|\s+[–—]\s+|\s*\(/)[0].trim();
      if (label) themes.add(label);
      read++;
    } else if (read) inTracks = false;
    if (read>=12 || themes.size>=12) inTracks = false;
  }
  return [...themes].slice(0,12);
}
export function extract(page, source, now = Date.now()) {
  const lines = linesOf(page.text);
  const eventUrl = publicLink(page.final_url || page.url);
  const title = clean(page.title);
  if (!eventUrl || !isDetailUrl(eventUrl) || !title ||
      /^(?:(?:upcoming|all|browse)\s+)?(?:hackathons|events)(?:\s*[|–-]|$)|^(?:luma|devfolio|unstop)$/i.test(title)) return null;
  const registration = lines.find(l => /(?:registration|applications?|register|apply|sign.?up).{0,75}(?:deadline|closes?|ends?|until|closed)/i.test(l) && dates(l).length) ||
    lines.find(l=>/^[- ]*registration\s*:/i.test(l) && dates(l).length >= 2);
  const titleRange = title.match(/\b([A-Z][a-z]+\s+\d{1,2})\s*[-–]\s*([A-Z][a-z]+\s+\d{1,2}),?\s+(20\d{2})\s*$/);
  const isLuma = isSourceUrl(eventUrl,'luma.com,lu.ma');
  const addressIndex = isLuma ? lines.findIndex(line=>/^register to see address$/i.test(line)) : -1;
  const location = addressIndex>=0 && /,\s*India$/i.test(lines[addressIndex+1] || '') ? lines[addressIndex+1] : null;
  const city = location?.split(',')[0].trim().toLowerCase();
  const lumaDate = isLuma && (lines.find(line=>/^📅/u.test(line) && dates(line).length) ||
    (city && lines.find(line=>line.replace(/^[-+•]\s*/,'').split(':')[0].trim().toLowerCase()===city && dates(line).length)));
  const eventEvidence = titleRange ? title : lines.find(l => /(?:event date|hackathon date|hacking starts|hackathon starts|event starts|event duration|takes place|will be held|^event:)/i.test(l) && dates(l).length && !/deadline/i.test(l)) || lumaDate;
  const eventDates = titleRange ? dates(titleRange[1]+' '+titleRange[3]+' – '+titleRange[2]+' '+titleRange[3]) : dates(eventEvidence || '');
  const start = eventDates[0] || null;
  const end = eventDates[1] && eventDates[1] >= start ? eventDates[1] : null;
  const deadline = registration ? dates(registration).at(-1) : null;
  if (!deadline && !start) return null;
  const closed = lines.find(l => closedLabel.test(l));
  const schedule = scheduleNotice(lines);
  const signup = lines.find(l => openLabel.test(l) || /^register$|^welcome! to join the event, please register below\.?$/i.test(l));
  const approvalRequired = isLuma && lines.some(line=>/^approval required$|registration is subject to host approval/i.test(line));
  const registrationUrl = applicationLink(page) || (approvalRequired && lines.some(line=>/please register below/i.test(line)) ? eventUrl : null);
  const eligibility = lines.filter(l=>/eligib|undergraduate|\bstudents? only\b|team size|\bsolo\b|teams? of \d|individual (?:participation|only)|restricted to|open only to|only for|invitation only|invite[- ]only|(?:women|men) only/i.test(l) && l.length < 450).slice(0,12);
  const openEligibility = lines.some((line,index)=>/^eligibility\s*:?$/i.test(line) && /^all$/i.test(lines[index+1] || ''));
  if (openEligibility) eligibility.unshift('Eligibility: All');
  const teamRules = eligibility.join(' ').replaceAll('|',' ');
  const range = teamRules.match(/(?:team size\s*[:–-]?\s*|teams? of\s+)(\d+)\s*(?:to|[-–])\s*(\d+)/i);
  const minimum = teamRules.match(/(?:minimum(?: team size)?(?: of)?\s*[:–-]?\s*)(\d+)\s*(?:members|participants|people)/i);
  const soloAllowed = /\b(?:solo(?: entries| participants| participation)? (?:are )?(?:allowed|welcome)|solo or (?:in |as )?a team|(?:participate|enter|join|take part) (?:either )?solo)\b/i.test(teamRules);
  const individualOnly = /\bindividual (?:participation|only)\b/i.test(teamRules);
  const venue = lines.find(l=>/^(?:venue|location)\s*:/i.test(l)) || location;
  const modeEvidence = lines.find(l=>/^[- ]*(?:mode|format|location|venue)\s*:/i.test(l) && /online|hybrid|virtual|offline|in.person|on.site/i.test(l)) || '';
  const mode = /\bhybrid\b/i.test(modeEvidence) || (/online|virtual/i.test(modeEvidence) && /offline|in.person|on.site/i.test(modeEvidence)) ? 'hybrid' :
    /\b(?:online|virtual)\b/i.test(modeEvidence) ? 'online' : /\b(?:offline|in.person|on.site)\b/i.test(modeEvidence) ? 'on-site' : null;
  return {
    title, eventUrl, source, sources:[{name:source,url:eventUrl}], start,end,deadline,
    organizer:lines.find(l=>/^(?:organi[sz]er|organi[sz]ed by|hosted by)\s*:/i.test(l))?.split(/:\s*/).slice(1).join(': ') || null,
    eventEvidence, deadlineEvidence:registration || null, registrationUrl, approvalRequired,
    status: schedule || closed || (deadline && deadline < day(now)) ? 'closed' : 'unverified',
    scheduleNotice:schedule || null,
    signup: signup || null, eligibility, openEligibility, soloAllowed:soloAllowed || individualOnly, minTeam: range ? +range[1] : minimum ? +minimum[1] : null, maxTeam: individualOnly ? 1 : range ? +range[2] : null,
    mode, modeEvidence, venue, region:venue?.replace(/^[- ]*(?:venue|location)\s*:\s*/i,'') || null,
    type:title.match(/\b(hackathon|workshop|conference|competition)\b/i)?.[1].toLowerCase() || 'other',
    prize:lines.find(l=>/^(prizes?|prize pool)\s*:/i.test(l)) || null,
    fee:lines.find(l=>/^(fee|entry fee|registration fee)\s*:/i.test(l)) || null,
    themes:extractThemes(page.text),
    retrievedAt:new Date(now).toISOString(), description:lines.slice(0,45).join(' ').slice(0,1800)
  };
}
const normalizedName = name => (name || '').normalize('NFKD').toLowerCase()
  .replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function eventName(title) {
  return normalizedName(title.replace(/\s*[|·–—-]\s*(?:devfolio|unstop|luma|hackindia|mlh|hack club|20\d{2})(?:\b.*)?$/i,''))
    .replace(/\b(?:hackathon|competition|challenge|event)\b/g,'').replace(/\s+/g,' ').trim();
}
function urlKey(value) {
  const url = publicLink(value);
  if (!url) return null;
  const parsed = new URL(url);
  if (parsed.hostname === 'unstop.com' || parsed.hostname === 'api.unstop.com') {
    const id = parsed.pathname.match(/\/(?:hackathons\/[^/]+-|competitions\/)(\d+)(?:\/|$)/)?.[1];
    if (id) return 'unstop:'+id;
  }
  for (const param of [...parsed.searchParams.keys()]) {
    if (/^utm_|^(?:fbclid|gclid)$/i.test(param)) parsed.searchParams.delete(param);
  }
  parsed.hash = '';
  return parsed.href.replace(/\/$/,'');
}
const discoveryHints = {
  Devfolio:'college hackathon apply now India upcoming',
  Unstop:'student hackathon registration deadline India',
  Luma:'hackathon register India Bengaluru Delhi Chennai',
  'Hack Club':'student coding hackathon upcoming event',
  MLH:'hackathon event registration upcoming online student',
  HackIndia:'hackathon registration closes college student India'
};
function duplicates(a,b) {
  if (urlKey(a.eventUrl) === urlKey(b.eventUrl)) return true;
  if (a.registrationUrl && urlKey(a.registrationUrl) === urlKey(b.registrationUrl)) return true;
  const left = eventName(a.title);
  const right = eventName(b.title);
  if (!left || !right) return false;
  const organizer = normalizedName(a.organizer);
  const otherOrganizer = normalizedName(b.organizer);
  if (organizer && otherOrganizer && organizer !== otherOrganizer) return false;
  if (a.start && a.start === b.start && left === right) return true;
  if (!organizer || organizer !== otherOrganizer || !a.start || !b.start) return false;
  if (Math.abs(Date.parse(a.start)-Date.parse(b.start)) > dayMs) return false;
  const leftWords = new Set(left.split(' '));
  const rightWords = new Set(right.split(' '));
  const shared = [...leftWords].filter(word=>rightWords.has(word)).length;
  return left === right || (shared >= 2 && shared / Math.max(leftWords.size,rightWords.size) >= 0.75);
}
export function mergeEvents(events) {
  const merged = [];
  for (const event of events) {
    const match = merged.find(e=>duplicates(e,event));
    if (!match) { merged.push(event); continue; }
    for (const ref of event.sources) if (!match.sources.some(x=>x.url === ref.url)) match.sources.push(ref);
    match.themes = [...new Set([...(match.themes || []),...(event.themes || [])])];
    for (const field of ['start','end','deadline']) {
      if (match[field] && event[field] && match[field] !== event[field]) {
        match.conflicts ??= {};
        match.conflicts[field] = [...new Set([...(match.conflicts[field] || [match[field]]),event[field]])];
      }
    }
    const statusConflict = match.status !== event.status && [match.status,event.status].includes('closed');
    if (statusConflict) match.statusConflict = true;
    match.scheduleNotice ||= event.scheduleNotice;
    if (match.scheduleNotice) match.status = 'closed';
    else if (match.conflicts || match.statusConflict) match.status = 'unverified';
    else if (event.status === 'open' && event.registrationUrl) {
      match.status = 'open';
      match.registrationUrl = event.registrationUrl;
      match.registrationSource = event.registrationSource;
      match.registrationReason = event.registrationReason;
    }
    if (!match.registrationUrl && event.registrationUrl) {
      match.registrationUrl = event.registrationUrl;
      match.registrationSource = event.registrationSource;
    }
  }
  return merged;
}
export async function searchRadar({key,days,interests,pilot,scope=pilot?'Devfolio':'all',signal}, emit) {
  const now = Date.now();
  const until = day(now + days*dayMs);
  const picked = scope==='all' ? sources : sources.filter(([name])=>name===scope);
  const cache = new Map();
  const collected = [];
  async function call(url, options = {}) {
    const response = await fetch(url, {...options, signal:AbortSignal.any([signal,AbortSignal.timeout(24_000)]),headers:{'X-API-Key':key,'Content-Type':'application/json'}});
    if (!response.ok) throw new Error('TinyFish returned HTTP '+response.status);
    return response.json();
  }
  function fetchPages(urls) {
    const fresh = [...new Set(urls)].filter(url=>!cache.has(url));
    if (fresh.length) {
      const batch = call('https://api.fetch.tinyfish.ai',{method:'POST',body:JSON.stringify({urls:fresh,ttl:0,links:true,per_url_timeout_ms:10000})});
      for (const url of fresh) cache.set(url,batch.then(data=>(data.results || []).find(p=>p.url===url) || null).catch(()=>null));
    }
    return Promise.all(urls.map(url=>cache.get(url)));
  }
  async function runSource([source, domain]) {
    try {
      const dates = new Intl.DateTimeFormat('en-IN',{month:'long',year:'numeric',timeZone:'Asia/Kolkata'});
      const monthLabels = [...new Set([0,Math.floor(days/2),days].map(offset=>dates.format(now+offset*dayMs)))];
      const queries = [
        discoveryHints[source]+' '+monthLabels.join(' '),
        'upcoming technical competition hackathon event for university students '+monthLabels.slice(1).join(' ')+' '+interests
      ];
      const searches = await Promise.allSettled(queries.map(query=>{
        const params = new URLSearchParams({query, purpose:'Find individual event pages with event or registration dates between '+day(now)+' and '+until+'. Prioritise events accessible to students in India, including online events.',include_domains:domain,location:'IN'});
        return call('https://api.search.tinyfish.ai?'+params);
      }));
      if (searches.every(result=>result.status==='rejected')) throw searches[0].reason;
      const byQuery = searches.map(result=>result.status==='fulfilled'?(result.value.results || []):[]);
      const rankedHits = [];
      for (let index=0;index<10;index++) {
        for (const hits of byQuery) if (hits[index]) rankedHits.push(hits[index]);
      }
      const candidatesByKey = new Map();
      for (const hit of rankedHits) {
        const url = publicLink(hit.url);
        if (!url || !isSourceUrl(url,domain) || !isDetailUrl(url)) continue;
        const key = urlKey(url);
        if (!candidatesByKey.has(key)) candidatesByKey.set(key,url);
      }
      if (source==='HackIndia') {
        const index = rankedHits.map(hit=>publicLink(hit.url)).find(url=>url && isHackIndiaIndex(url) && new URL(url).pathname==='/hackathons');
        const [directory] = index ? await fetchPages([index]) : [];
        for (const [,url] of directory ? pageLinks(directory) : []) {
          if (isSourceUrl(url,domain) && /^\/20\d{2}\/[^/]+\/?$/.test(new URL(url).pathname)) {
            const key = urlKey(url);
            if (!candidatesByKey.has(key)) candidatesByKey.set(key,url);
          }
        }
      }
      const urls = [...candidatesByKey.values()].slice(0,source==='HackIndia'?10:8);
      const pages = urls.length ? await fetchPages(urls) : [];
      const candidates = pages.filter(Boolean).map(page=>({page,event:extract(page,source,now)}))
        .filter(({event})=>event && isSourceUrl(event.eventUrl,domain) && inWindow(event,day(now),until));
      const fallback = candidates.find(({page,event})=>event.status !== 'closed' && !event.registrationUrl && organizerLink(page));
      if (fallback) await findRegistration(fallback.event,fallback.page,async url=>(await fetchPages([url]).catch(()=>[]))[0]);
      const events = candidates.map(({event})=>event);
      const links = [...new Set(events.filter(e=>e.status!=='closed' && e.registrationUrl).map(e=>e.registrationUrl))];
      const verified = links.length ? await fetchPages(links) : [];
      for (const event of events) {
        const page = verified.find(p=>p?.url===event.registrationUrl);
        if (event.status === 'closed') continue;
        const {status,reason,scheduleNotice} = registrationCheck(event,page,day(now));
        event.status = status;
        event.registrationReason = reason;
        if (scheduleNotice) event.scheduleNotice = scheduleNotice;
      }
      collected.push(...events);
      emit({type:'source',source,found:events.length,checked:pages.filter(Boolean).length,attempted:urls.length});
      emit({type:'results',events:mergeEvents(structuredClone(collected))});
    } catch (error) {
      emit({type:'source',source,error:/^TinyFish returned HTTP \d+$/.test(error.message) ? error.message : 'Source timed out or could not be read'});
    }
  }
  for (let i=0;i<picked.length && !signal.aborted;i+=2) await Promise.all(picked.slice(i,i+2).map(runSource));
  emit({type:'complete',count:mergeEvents(structuredClone(collected)).length,scope,pilot:scope!=='all'});
}

