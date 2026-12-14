const yearNumbers = {first:1,second:2,third:3,fourth:4,'1st':1,'2nd':2,'3rd':3,'4th':4};
const institutionKey = value => value.toLowerCase().replace(/vellore institute of technology/g,'vit').replace(/[^a-z0-9]+/g,' ').trim();

export function assessEligibility(event, {team, institution, year}) {
  const rules = event.eligibility || [];
  const evidence = rules.join(' ');
  const namedInstitution = rules.map(rule=>rule.match(/\b(?:restricted to|open only to|only for)\s+(?:students (?:from|of|at)\s+)?((?:vit\s+(?:vellore|chennai|ap|bhopal)|vellore institute of technology(?:\s*[,–-]?\s*(?:vellore|chennai|ap|bhopal))?))\b/i)).find(Boolean);
  if (namedInstitution) {
    const required = institutionKey(namedInstitution[1]);
    const current = institutionKey(institution || '');
    if (!current || (current==='vit' && required!=='vit')) return ['Eligibility unclear','The organizer restricts entry to '+namedInstitution[1]+'. Specify your campus to check this rule.'];
    if (current!==required && !(required==='vit' && current.startsWith('vit '))) {
      return ['Institution restriction','The organizer restricts entry to '+namedInstitution[1]+'.'];
    }
  }
  if (/\binvitation only\b|\bby invitation only\b|\binvite[- ]only\b/i.test(evidence)) {
    return ['Eligibility unclear','The listing requires an invitation. Confirm whether you have one with the organizer.'];
  }
  const yearRule = rules.map(rule=>rule.match(/\b(?:only for|restricted to|open only to)\s+(?:students in (?:their )?)?(first|second|third|fourth|final|1st|2nd|3rd|4th)[ -]year\b/i)).find(Boolean);
  if (yearRule?.[1].toLowerCase()==='final') return ['Eligibility unclear','The organizer restricts entry to final-year students. Confirm that your current year is your program’s final year.'];
  if (yearRule && !year) return ['Eligibility unclear','Select your year of study to check the published year restriction.'];
  if (yearRule && yearNumbers[yearRule[1].toLowerCase()]!==Number(year)) return ['Year restriction','The published rule is limited to '+yearRule[1].toLowerCase()+'-year students.'];
  if (/\b(?:women|female students|men|male students)\s+only\b|\b(?:open only to|restricted to)\s+(?:women|female students|men|male students)\b/i.test(evidence)) {
    return ['Eligibility unclear','The organizer lists a gender restriction. Review the published rule before applying.'];
  }
  if (event.minTeam && team < event.minTeam && !(team === 1 && event.soloAllowed)) {
    const gap = event.minTeam - team;
    return ['Team size blocker', 'Add ' + gap + ' teammate' + (gap === 1 ? '' : 's') + ' to meet the published minimum. Other eligibility rules may still apply.'];
  }
  if (event.maxTeam && team > event.maxTeam) {
    return ['Team size blocker', event.maxTeam === 1 ?
      'The organizer only accepts individual entries. Enter on your own to meet this rule.' :
      'Reduce your team to ' + event.maxTeam + ' members or fewer.'];
  }
  const broad = /(?:open to all (?:college|university|undergraduate) students|students from any (?:college|university)|all colleges (?:are )?welcome)/i.test(evidence);
  const otherRestriction = /\bonly\b|restrict|invite/i.test(evidence.replace(/individual only/gi,''));
  if ((broad || event.openEligibility) && !otherRestriction && institution.trim() &&
      ((event.minTeam && event.maxTeam) || (team === 1 && event.maxTeam === 1))) {
    return ['Likely eligible', team === 1 && event.maxTeam === 1 ?
      'You meet the individual-entry rule, and the organizer lists eligibility as open. Confirm the remaining conditions before applying.' :
      'The published student and team-size rules match. Confirm remaining conditions with the organizer.'];
  }
  if (team === 1 && event.maxTeam === 1) {
    return ['Eligibility unclear', 'You meet the individual-entry rule. Confirm any remaining eligibility requirements on the event page.'];
  }
  if (event.minTeam || event.maxTeam) {
    return ['Eligibility unclear', 'Your team size fits the published rule. Confirm institution and year requirements on the event page.'];
  }
  return ['Eligibility unclear', 'Check the organizer’s eligibility and team-size rules before applying.'];
}
