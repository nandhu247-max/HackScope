const tokens = text => new Set((String(text || '').toLowerCase().match(/[\p{L}\p{N}+#]+/gu) || []).filter(word=>word.length>1));

export function rankEvent(event, {interests,today,eligibility,mode,region}) {
  const reasons = [];
  let score = 0;
  function add(points,text) {
    score += points;
    reasons.push(text);
  }
  const trackTokens = tokens((event.themes || []).join(' '));
  const listingTokens = tokens([event.title,event.description].join(' '));
  const wanted = [...tokens(interests)].slice(0,10);
  const trackTerms = wanted.filter(term=>trackTokens.has(term)).slice(0,5);
  const listingTerms = wanted.filter(term=>!trackTokens.has(term) && listingTokens.has(term)).slice(0,5-trackTerms.length);
  if (trackTerms.length) add(4*trackTerms.length,'Published tracks match: '+trackTerms.join(', ')+'.');
  if (listingTerms.length) add(2*listingTerms.length,'Matches your interests: '+listingTerms.join(', ')+'.');
  if (mode && event.mode===mode) add(2,'Matches your preferred mode: '+mode+'.');
  const regionTerms = [...tokens(region)];
  const venueTerms = tokens(event.region || event.venue);
  if (regionTerms.length && regionTerms.every(term=>venueTerms.has(term))) add(2,'Matches your preferred location: '+region.trim()+'.');
  if (event.status === 'open') add(5,'Registration was verified open.');
  else if (event.status === 'closed') add(-12,'Registration is closed.');
  else add(0,'Registration is unverified.');
  if (eligibility === 'Likely eligible' || eligibility === 'Eligible') add(4,'The published eligibility rules we could check fit your profile.');
  else if (/blocker|restriction|not eligible/i.test(eligibility)) add(-8,'A published rule blocks your current profile.');
  if (event.deadline && !event.conflicts?.deadline && event.status!=='closed') {
    const days = (Date.parse(event.deadline)-Date.parse(today))/86_400_000;
    if (days>=0 && days<=7) add(days<=2 ? 3 : 1,days===0 ? 'Registration deadline is today.' : 'Registration deadline is in '+days+' day'+(days===1?'':'s')+'.');
  }
  if (/\bfree\b|\bno (?:entry |registration )?fee\b/i.test(event.fee || '')) add(1,'The organizer lists free entry.');
  if (/\b(?:prizes?|prize pool)\b.*(?:₹|\bINR\b)\s*[\d,]+/i.test(event.prize || '')) add(1,'The organizer lists a cash prize.');
  return {score,reasons};
}
