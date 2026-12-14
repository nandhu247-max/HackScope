import {test} from 'node:test';
import assert from 'node:assert/strict';
import {extract,findRegistration,inWindow,mergeEvents,registrationCheck,sourceNames,verifyRegistration} from './radar.mjs';
import {assessEligibility} from './eligibility.mjs';
import {exportCalendar,exportJson} from './exports.mjs';
import {weekendShortlist} from './shortlist.mjs';
import {rankEvent} from './ranking.mjs';
import {canBrowserCheck,interpretBrowserCheck} from './browser-check.mjs';

const now = Date.parse('2026-12-14T10:00:00Z');
const page = {
  title:'Campus Build Night',url:'https://example.org/build',
  text:'Event date: 12 January 2027\nRegistration deadline: 10 January 2027\nTeam size: 2 to 4 members\nRegister now',
};

test('a signup label alone cannot establish verified registration',()=>{
  const event=extract(page,'Campus',now);
  assert.equal(event.status,'unverified');
  assert.equal(event.deadline,'2027-01-10');
  assert.equal(event.start,'2027-01-12');
  assert.equal(event.minTeam,2);
  assert.equal(event.maxTeam,4);
});
test('explicit closure overrides a future deadline',()=>{
  assert.equal(extract({...page,text:page.text+'\nRegistration is closed'},'Campus',now).status,'closed');
});
test('merged source conflicts downgrade open status and retain both links',()=>{
  const event=extract(page,'Campus',now);
  const other=extract({...page,url:'https://example.com/build',text:page.text.replace('10 January','9 January')},'Community',now);
  event.status='open';
  const [result]=mergeEvents([event,other]);
  assert.equal(result.status,'unverified');
  assert.equal(result.sources.length,2);
});
test('the upcoming window excludes expired deadlines without a known event date',()=>{
  assert.equal(inWindow({deadline:'2026-12-10'},'2026-12-14','2027-02-12'),false);
  assert.equal(inWindow({deadline:'2026-12-10',start:'2027-01-10'},'2026-12-14','2027-02-12'),true);
});
test('a listing page cannot pass as an individual event',()=>{
  assert.equal(extract({...page,title:'Upcoming Hackathons - HackIndia Events',url:'https://hackindia.org/hackathons'},'HackIndia',now),null);
});
test('published solo entry can coexist with a minimum for teams',()=>{
  const event=extract({...page,text:page.text+'\nTake part solo or in a team of 2–4.'},'Campus',now);
  assert.equal(event.soloAllowed,true);
  assert.equal(event.minTeam,2);
});
test('registration verification requires an explicit status on the matching destination',()=>{
  const event=extract({...page,text:page.text+'\n[Apply now](https://example.org/signup)'},'Campus',now);
  const signup={url:'https://example.org/signup',title:'Campus Build Night',text:'Apply now'};
  assert.equal(verifyRegistration(event,signup,'2026-12-14'),'open');
  assert.equal(verifyRegistration(event,{...signup,title:'Different event'},'2026-12-14'),'unverified');
  assert.equal(verifyRegistration(event,{...signup,text:'Apply now\nApplications are closed'},'2026-12-14'),'closed');
  assert.equal(verifyRegistration(event,null,'2026-12-14'),'unverified');
});
test('organizer lookup retains the application URL when verification cannot reach it',async ()=>{
  const listing={...page,text:page.text+'\nWebsite: https://organizer.example.org/'};
  const event=extract(listing,'Campus',now);
  const checked=[];
  await findRegistration(event,listing,async url=>{
    checked.push(url);
    return {url,links:['https://campus-build.devfolio.co/overview']};
  });
  assert.deepEqual(checked,['https://organizer.example.org/']);
  assert.equal(event.registrationSource,checked[0]);
  assert.equal(event.registrationUrl,'https://campus-build.devfolio.co/overview');
  assert.equal(verifyRegistration(event,null,'2026-12-14'),'unverified');
});
test('Unstop listing exposes the matching signup link and individual-entry rule',()=>{
  const url='https://unstop.com/hackathons/sample-campus-build-1859609/amp';
  const event=extract({title:'Sample Campus Build',url,links:[
    'https://unstop.com/competitions/999/register',
    'https://unstop.com/competitions/1859609/register'
  ],text:'* **Registration:** 13 December 2026 – 3 January 2027\n* **Hackathon Date:** Sunday, 3 January 2027\n* **Participation:** Individual only'},'Unstop',now);
  assert.equal(event.deadline,'2027-01-03');
  assert.equal(event.maxTeam,1);
  assert.equal(event.registrationUrl,'https://unstop.com/competitions/1859609/register');
  assert.equal(verifyRegistration(event,{url:event.registrationUrl,title:'Unstop',text:'Cookies are disabled'},'2026-12-14'),'unverified');
});
test('changing an Unstop profile from one person to two explains the individual-only blocker',()=>{
  const event = extract({
    title:'Asia Hackathon 2027',
    url:'https://unstop.com/hackathons/asia-hackathon-2027-devharbour-1859609/amp',
    text:'Eligibility\nAll\nTeam Size\nIndividual Participation\nRegistration: 13 December 2026 – 3 January 2027\nParticipation: Individual only',
  },'Unstop',now);
  const profile={institution:'VIT Vellore',year:'2'};
  assert.deepEqual(assessEligibility(event,{...profile,team:1}),[
    'Likely eligible','You meet the individual-entry rule, and the organizer lists eligibility as open. Confirm the remaining conditions before applying.'
  ]);
  assert.deepEqual(assessEligibility(event,{...profile,team:2}),[
    'Team size blocker','The organizer only accepts individual entries. Enter on your own to meet this rule.'
  ]);
  assert.equal(event.status,'unverified');
});
test('cross-listings with nearby dates merge only when the organizer and title agree',()=>{
  const first=extract({...page,title:'Campus Build Night Hackathon | Devfolio',
    text:page.text+'\nOrganizer: VIT Robotics'},'Devfolio',now);
  const second=extract({...page,url:'https://example.com/build',title:'Campus Build Night Challenge | Unstop',
    text:page.text.replace('12 January','13 January')+'\nOrganizer: VIT Robotics'},'Unstop',now);
  const different=extract({...page,url:'https://example.net/build',title:'Campus Build Night Challenge | Unstop',
    text:page.text.replace('12 January','13 January')+'\nOrganizer: Another College'},'Unstop',now);
  const results=mergeEvents([first,second,different]);
  assert.equal(results.length,2);
  assert.equal(results[0].sources.length,2);
  assert.deepEqual(results[0].conflicts.start,['2027-01-12','2027-01-13']);
  assert.equal(results[0].status,'unverified');
});
test('the calendar export contains dated event and deadline entries and folds UTF-8 safely',()=>{
  const event=extract({...page,title:'Campus Build Night, Edition 2; '+ '测'.repeat(30)},'Campus',now);
  const file=exportCalendar([event,{...event,conflicts:{start:['2027-01-12','2027-01-13'],deadline:['2027-01-10','2027-01-11']}}]);
  assert.ok(file.split('\r\n').every(line=>Buffer.byteLength(line,'utf8')<=75));
  const raw=file.replace(/\r\n /g,'');
  assert.ok(raw.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n'));
  assert.equal(raw.match(/BEGIN:VEVENT/g).length,2);
  assert.match(raw,/DTSTART;VALUE=DATE:20270112\r\nDTEND;VALUE=DATE:20270113/);
  assert.match(raw,/DTSTART;VALUE=DATE:20270110\r\nDTEND;VALUE=DATE:20270111/);
  assert.ok(raw.includes('Campus Build Night\\, Edition 2\\; '+'测'.repeat(30)));
  assert.ok(raw.endsWith('END:VCALENDAR\r\n'));
  assert.deepEqual(JSON.parse(exportJson([event],()=>['Eligibility unclear','Check organizer']))[0].eligibilityAssessment,['Eligibility unclear','Check organizer']);
});
test('weekend shortlist finds date overlaps and upcoming deadlines without guessing conflicted dates',()=>{
  const entries=[
    {title:'Saturday workshop',start:'2026-12-19'},
    {title:'Weekend hackathon',start:'2026-12-19',end:'2026-12-20'},
    {title:'Conflicting schedules',start:'2026-12-19',conflicts:{start:['2026-12-19','2026-12-20']}},
    {title:'January hack',start:'2027-01-03',deadline:'2026-12-18'},
    {title:'Already closed',deadline:'2026-12-18',status:'closed'}
  ];
  const {saturday,sunday,entries:weekend,deadlines}=weekendShortlist(entries,'2026-12-14');
  assert.deepEqual([saturday,sunday],['2026-12-19','2026-12-20']);
  assert.deepEqual(weekend.map(({event,overlaps})=>[event.title,overlaps]),[
    ['Saturday workshop',['Weekend hackathon']],['Weekend hackathon',['Saturday workshop']]
  ]);
  assert.deepEqual(deadlines.map(event=>event.title),['January hack']);
});
test('two interest and profile combinations produce different, explained rankings',()=>{
  const ai={title:'AI Builder Weekend',status:'open',deadline:'2026-12-16',fee:'Entry fee: free'};
  const web={title:'Web Studio Weekend',status:'open',deadline:'2026-12-16',prize:'Prize pool: INR 10,000'};
  const today='2026-12-14';
  const aiSolo=rankEvent(ai,{today,interests:'AI',eligibility:'Likely eligible'});
  const webSolo=rankEvent(web,{today,interests:'AI',eligibility:'Team size blocker'});
  assert.ok(aiSolo.score>webSolo.score);
  assert.ok(aiSolo.reasons.includes('Matches your interests: ai.'));
  assert.ok(webSolo.reasons.some(reason=>reason.includes('blocks')));
  const aiTeam=rankEvent(ai,{today,interests:'web',eligibility:'Team size blocker'});
  const webTeam=rankEvent(web,{today,interests:'web',eligibility:'Likely eligible'});
  assert.ok(webTeam.score>aiTeam.score);
  assert.ok(webTeam.reasons.includes('The organizer lists a cash prize.'));
});
test('published tracks beyond the listing summary change rankings with eligibility held constant',()=>{
  const intro=page.text+'\n'+Array.from({length:60},(_,index)=>'General event information '+index).join('\n');
  const ai=extract({...page,title:'Campus Build A',
    text:intro+'\n**Innovation Tracks**\n* AI & Emerging Technologies\n\n**Prizes**\n* Web hosting credits'},'Campus',now);
  const web=extract({...page,title:'Campus Build B',url:'https://example.net/build',
    text:intro+'\n*Choose your track:*\n* Web & Mobile Development\n\n### Other details\n* AI credits'},'Campus',now);
  assert.deepEqual(ai.themes,['AI & Emerging Technologies']);
  assert.deepEqual(web.themes,['Web & Mobile Development']);
  assert.ok(!ai.description.includes('Emerging Technologies'));
  const rank=(event,interests)=>rankEvent(event,{today:'2026-12-14',eligibility:'Likely eligible',interests});
  assert.ok(rank(ai,'AI').score>rank(web,'AI').score);
  assert.ok(rank(web,'web').score>rank(ai,'web').score);
  assert.ok(rank(ai,'AI').reasons.includes('Published tracks match: ai.'));
  assert.ok(rank(web,'web').reasons.includes('Published tracks match: web.'));
});
test('Luma extracts date ranges and city-specific dates without treating host approval as verified',()=>{
  const url='https://luma.com/example';
  const listing={url,title:'Zynd GTM Hackathon',
    text:'Register to See Address\nDelhi Division, India\nApproval Required\nWelcome! To join the event, please register below.\n📅 **16–17 January 2027**\nRegister now'};
  const event=extract(listing,'Luma',now);
  assert.deepEqual([event.start,event.end,event.approvalRequired,event.registrationUrl],['2027-01-16','2027-01-17',true,url]);
  assert.equal(verifyRegistration(event,listing,'2026-12-14'),'unverified');
  const city=extract({...listing,text:'Register to See Address\nBengaluru, India\n  + **Indore:** January 20, 2027\n  + **Bengaluru:** January 24, 2027'},'Luma',now);
  assert.equal(city.start,'2027-01-24');
});
test('registration distinguishes a visible public form from an unreadable destination',()=>{
  const event=extract({...page,text:page.text+'\n[Apply now](https://example.org/signup)'},'Campus',now);
  const form={url:event.registrationUrl,title:event.title,text:'Full name\nEmail address\nSubmit'};
  assert.equal(registrationCheck(event,form,'2026-12-14').status,'open');
  assert.match(registrationCheck(event,{...form,text:'Cookies are disabled in your browser'},'2026-12-14').reason,/browser session/);
  assert.match(registrationCheck(event,null,'2026-12-14').reason,/could not be read/);
  assert.deepEqual(sourceNames,['Devfolio','Unstop','Luma','Hack Club','MLH','HackIndia']);
});
test('specific campus, year and invitation rules take priority over broad eligibility',()=>{
  const profile={team:2,institution:'VIT Vellore',year:'2'};
  const event={minTeam:1,maxTeam:4,openEligibility:true,eligibility:['Open only to students from VIT Chennai']};
  assert.equal(assessEligibility(event,profile)[0],'Institution restriction');
  assert.equal(assessEligibility(event,{...profile,institution:'VIT'})[0],'Eligibility unclear');
  assert.equal(assessEligibility({...event,eligibility:['Only for 3rd-year students']},profile)[0],'Year restriction');
  assert.equal(assessEligibility({...event,eligibility:['Only for final-year students']},profile)[0],'Eligibility unclear');
  assert.equal(assessEligibility({...event,eligibility:['Eligibility: Invite-only']},profile)[0],'Eligibility unclear');
});
test('event dates normalize timezone offsets and cancelled events cannot be promoted to open',()=>{
  const upcoming=extract({...page,text:page.text.replace('12 January 2027','2027-01-12T20:30:00Z')+'\n[Apply now](https://example.org/signup)'},'Campus',now);
  assert.equal(upcoming.start,'2027-01-13');
  const cancelled=extract({...page,url:'https://example.com/build',text:page.text.replace('12 January 2027','13 January 2027')+'\nEvent has been cancelled'},'Community',now);
  upcoming.status='open';
  const [merged]=mergeEvents([upcoming,cancelled]);
  assert.equal(merged.status,'closed');
  assert.match(merged.scheduleNotice,/cancelled/i);
  assert.ok(!exportCalendar([merged]).includes('BEGIN:VEVENT'));
});
test('explicit mode and location influence ranking without assuming missing fields',()=>{
  const event=extract({...page,text:page.text+'\n- Mode: Online preliminary + offline finale\nVenue: KAHE, Coimbatore'},'Campus',now);
  assert.equal(event.mode,'hybrid');
  assert.equal(event.region,'KAHE, Coimbatore');
  const profile={interests:'',today:'2026-12-14',eligibility:'Eligibility unclear',mode:'hybrid',region:'Coimbatore'};
  assert.ok(rankEvent(event,profile).reasons.includes('Matches your preferred location: Coimbatore.'));
  assert.equal(rankEvent(event,profile).score,rankEvent(event,{...profile,mode:'',region:''}).score+4);
});
test('browser form evidence verifies only the matching public Unstop competition',()=>{
  const event={eventUrl:'https://unstop.com/hackathons/asia-hackathon-1859609/amp',
    registrationUrl:'https://unstop.com/competitions/1859609/register',status:'unverified'};
  const result={finalUrl:event.registrationUrl,eventId:'1859609',formVisible:true,blocked:false,closed:false,
    fieldLabels:['First Name','Last Name','Email']};
  assert.equal(canBrowserCheck(event),true);
  assert.equal(canBrowserCheck({...event,status:'closed'}),false);
  assert.equal(interpretBrowserCheck(event,result).status,'open');
  assert.equal(interpretBrowserCheck(event,{...result,eventId:'123'}).status,'unverified');
  assert.equal(interpretBrowserCheck(event,{...result,blocked:true}).status,'unverified');
  assert.equal(interpretBrowserCheck(event,{...result,closed:true}).status,'closed');
});
