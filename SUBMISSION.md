# HackScope submission and demo runbook

## What we built

HackScope is a live event finder for VIT Vellore students. Its main feature is an eligibility explanation that gives a concrete next step. For example, a solo student can see when an event requires one more teammate. The weekend shortlist flags nearby registration deadlines and overlapping event dates so students can plan around them.

## Evidence and limits

| Bounty area | Evidence |
|---|---|
| Six-source discovery | Devfolio, Unstop, Luma, Hack Club, MLH, and HackIndia are wired into one search. The last complete six-source run returned **9 distinct events across 3 sources** in the default 60-day window. Devfolio detail pages were unreadable in that run, while Hack Club and MLH yielded no qualifying listings under the query cap. A later HackIndia-only check read **10 of 10** candidate pages and returned the same five qualifying events from that source. The 15-event target remains open. |
| Cross-source deduplication | Source URLs survive merging. Tests cover same-event aliases and conflicting dates. |
| Profile-specific ranking | In a live comparison, Asia Hackathon ranked above HackSprint for a solo input. HackSprint ranked above it for a team of three. Team rules drove that change. Local tests separately verified that published tracks can change the order while team eligibility is held constant. |
| Live registration | A direct TinyAgent inspection reached Asia Hackathon's public Unstop form. The dashboard's browser verification endpoint separately returned **Verified open** for KAIROS 2027 during testing. Both inspected blank forms without submitting anything. The ten-link acceptance sample remains unverified. |
| Eligibility, status, and exports | The app shows reasons, does not promote unsupported registration claims, and exports JSON and calendar files. Browser checks covered both profile sizes, layout, and navigation. A real calendar client import remains to be checked. |
| Stretch goals | Copyable digest and direct Google Calendar action are implemented. The digest is generated on demand. Scheduled TinyMonitor alerts and opt-in teammate matching are outside this submission's implemented scope. |

## Demo script

Use the [three-minute presentation script](PRESENTATION.md) for timings, fallback lines, and likely judge questions.

1. **Discover.** With VIT Vellore and a 60-day window, run a live search. Show the result count and source coverage. State the observed count and any timeouts from the run on screen.
2. **Explain.** Start with team size 1. Point to an event with a published team minimum or an individual-only rule. Change team size to 3, then open **Why this ranked here** and **Published evidence**. Results rerank locally.
3. **Verify.** If a matching Unstop application is listed, click **Verify with TinyAgent (paid)** once or show a recent application check. If the form is unavailable, show the reason and leave the status unverified. An approval request is a separate status to explain.
4. **Plan.** Switch to Calendar or Weekend shortlist and show which events or deadlines are actually present. Show an export if useful.

For a recorded demo, use results obtained during the session. Keep local fixture data out of the submission demo. If sources return no suitable events, show the coverage warnings and state which functionality was verified in an earlier live run.
