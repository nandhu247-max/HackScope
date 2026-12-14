import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { searchRadar, sourceNames } from './radar.mjs';
import { browserCheck, canBrowserCheck } from './browser-check.mjs';

const files = new Map([
  ['/', ['index.html','text/html']],
  ['/app.js', ['app.js','text/javascript']],
  ['/theme.js', ['theme.js','text/javascript']],
  ['/eligibility.mjs', ['eligibility.mjs','text/javascript']],
  ['/exports.mjs', ['exports.mjs','text/javascript']],
  ['/shortlist.mjs', ['shortlist.mjs','text/javascript']],
  ['/ranking.mjs', ['ranking.mjs','text/javascript']],
  ['/style.css', ['style.css','text/css']]
]);
const seenEvents = new Map();
let checking = false;
const ttlMs = 10*60_000;
function json(res,status,body) {
  return res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(body));
}
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (req.method==='POST' && url.pathname==='/api/verify') {
      if (req.headers.origin !== 'http://'+req.headers.host) return json(res,403,{error:'Run browser checks from the local dashboard.'});
      const item = seenEvents.get(url.searchParams.get('event'));
      if (!item || Date.now()-item.at>ttlMs || !canBrowserCheck(item.event)) return json(res,400,{error:'Refresh this result with a new search before running a browser check.'});
      if (item.result) return json(res,200,item.result);
      if (checking) return json(res,409,{error:'A browser check is already running.'});
      if (!process.env.TINYFISH_API_KEY) return json(res,503,{error:'The local server has no TinyFish key.'});
      checking = true;
      try {
        item.result = await browserCheck(item.event,process.env.TINYFISH_API_KEY);
        return json(res,200,item.result);
      } catch(error) {
        return json(res,502,{error:error.message || 'The browser check could not finish.'});
      } finally { checking = false; }
    }
    if (req.method === 'GET' && url.pathname === '/api/search') {
      const key = process.env.TINYFISH_API_KEY;
      if (!key) {
        res.writeHead(503, {'Content-Type':'application/json'}).end(JSON.stringify({error:'Set TINYFISH_API_KEY in the server environment.'}));
        return;
      }
      const scope = url.searchParams.get('scope') || (url.searchParams.get('pilot') === '1' ? 'Devfolio' : 'all');
      if (scope !== 'all' && !sourceNames.includes(scope)) {
        res.writeHead(400, {'Content-Type':'application/json'}).end(JSON.stringify({error:'Choose a listed event source and try again.'}));
        return;
      }
      res.writeHead(200, {'Content-Type':'application/x-ndjson','Cache-Control':'no-store'});
      res.flushHeaders();
      const signal = new AbortController();
      res.on('close', () => signal.abort());
      try {
        await searchRadar({key, days: Math.min(90, Math.max(7, Number(url.searchParams.get('days')) || 60)), interests: (url.searchParams.get('q') || '').slice(0,100), scope, signal: signal.signal}, item=>{
          if (item.type==='results') for (const event of item.events) {
            const previous = seenEvents.get(event.eventUrl);
            if (Date.now()-(previous?.at || 0)>ttlMs) seenEvents.set(event.eventUrl,{event,at:Date.now()});
            else previous.event = event;
            if (seenEvents.size>300) seenEvents.delete(seenEvents.keys().next().value);
            event.browserCheckAvailable = canBrowserCheck(event);
          }
          if (!signal.signal.aborted) res.write(JSON.stringify(item)+'\n');
        });
      } catch {
        if (!signal.signal.aborted) res.write(JSON.stringify({type:'error',message:'The search stopped early. Results already received are still available.'})+'\n');
      } finally {
        if (!signal.signal.aborted) res.end();
      }
      return;
    }
    const file = files.get(url.pathname);
    if (req.method !== 'GET' || !file) return res.writeHead(404).end();
    res.writeHead(200, {'Content-Type':file[1]+'; charset=utf-8','Cache-Control':'no-cache'}).end(await readFile(new URL(file[0],import.meta.url)));
  } catch {
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
});
server.listen(Number(process.env.PORT || 4173),'127.0.0.1', () => console.log('Radar listening on http://127.0.0.1:' + server.address().port));
