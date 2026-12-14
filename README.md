# HackScope

HackScope helps VIT Vellore students find hackathons and technical events, check whether they can enter, and decide what to do before registration closes. It is a responsive web dashboard built for the TinyFish × GDG Build Day Hackathon Radar bounty.

## Run locally

Use Node.js 22 or later. The app has no package dependencies. Set `TINYFISH_API_KEY` in the server environment before starting. If you already saved the variable in your Windows user environment, load it into the current PowerShell session:

```powershell
$env:TINYFISH_API_KEY = [Environment]::GetEnvironmentVariable('TINYFISH_API_KEY', 'User')
npm start
```

Open [HackScope](http://127.0.0.1:4173/). The server listens only on the local machine. The browser never receives the API key. Use `npm test` to run the local tests without calling TinyFish.

## Try it

1. Set a time window and interests. **All six sources** searches Devfolio, Unstop, Luma, Hack Club, MLH, and HackIndia. The source panel shows pages read and failures.
2. Change team size without searching again. Eligibility and ranking update from the evidence already loaded. **Why this ranked here** explains the signals. **Published evidence** shows the source wording and links.
3. Open **Calendar** for event dates and registration deadlines, or **Weekend shortlist** to spot overlaps. Export JSON or an `.ics` file, copy a digest, or open a dated event in Google Calendar.
4. On an eligible Unstop result, **Verify with TinyAgent (paid)** checks the matching public application form. Use this only when you want a metered browser check. It reads the blank form and never enters or submits details.

## How live verification works

TinySearch finds source pages. TinyFetch reads listings, organizer pages, and registration destinations. HackIndia discovery can follow individual event links published in its directory. The server sends partial results as sources finish, and it deduplicates events while preserving source links. The browser evaluates eligibility and ranks the results against the current profile.

**Verified open** requires evidence from the matching application page. **Unverified** means we could not confirm it. Host approval is shown separately. Evidence of cancellation, postponement, or a past registration deadline prevents a listing from being shown as open. HackScope never registers students.

## Submission evidence

See [the submission report and demo runbook](SUBMISSION.md) for tested outcomes, limits, and the current status against the bounty. Event availability and verified status can change between runs.
