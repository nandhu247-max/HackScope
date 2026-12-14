# HackScope | Three-minute demo

## Before you present

- Open the [repository](https://github.com/nandhu247-max/HackScope) and the [local dashboard](http://127.0.0.1:4173/). Follow the [README](README.md) if the dashboard is stopped.
- Run one real search before presenting. Use **VIT Vellore**, **60 days**, **All six sources**, **Team 1**, and interests **AI, Web**. Leave the result tab open.
- Identify two events in the results with different published team rules. If Asia Hackathon and HackSprint appear, they are a good pair. Otherwise use the evidence on the events you actually found.
- Check what the organizers require for submission. Keep the repo link and [submission report](SUBMISSION.md) ready. Confirm whether they also need a recording or slides.

## What to say and show

| Time | Action | Suggested words |
|---|---|---|
| 0:00–0:25 | Show the HackScope dashboard. | “HackScope helps VIT students answer three questions: Can I join, when do I apply, and what do I need to do next?” |
| 0:25–0:55 | Show the loaded results and expand **Source coverage**. | “TinyFish discovers and reads live event pages. HackScope merges duplicates and keeps the original source links. If a site times out, we still show results from the other sites and tell you which source failed.” Say the count shown in the current run. |
| 0:55–1:40 | Point out two contrasting eligibility verdicts. Switch **Team 1 → Team 3**. Open **Why this ranked here** and **Published evidence**. | “This event accepts individuals, and this one needs a team. When I change the team size, the order and next steps change against the organizer’s published rules. That happens locally without another TinyFish call.” |
| 1:40–2:15 | Show an event’s registration label and linked source. If the event is unverified, point to the reason. | “HackScope verified the matching public name and email fields for KAIROS 2027 in an earlier TinyAgent run. Here, a link that needs a browser session or a host’s approval is shown with that limitation. HackScope never submits a registration.” |
| 2:15–3:00 | Open **Weekend shortlist** or **Calendar**. Point to a visible event date, application deadline, or date overlap. | “The same search results help a student plan the weekend and track deadlines. You can export the calendar or use a copyable digest.” |

Start any paid TinyAgent form check before the presentation if approved. A previous check can be described as previous evidence. It should never be presented as fresh verification of a current listing.

## If something goes wrong

- **Search is slow.** Use the results loaded during rehearsal. If the list is empty, show source coverage and explain which parts were verified in the earlier live run.
- **The expected pair is missing.** Use any visible event with a clear team rule and show the eligibility verdict changing. If the order does not change for that run, show the verdict change and explain why.
- **Registration is unverified.** Show the reason and official link. Say, “The page offers registration, but HackScope couldn’t verify the form during this run.” Do not enter or submit any details.
- **The weekend is empty.** Switch to Calendar and navigate to a month with a dated result.

## Likely judge questions

**Did you reach the coverage target?** The last complete run found 9 distinct events from 3 sources, below the 15-event target. Devfolio detail pages were unreadable in that run. Hack Club and MLH returned pages but yielded no qualifying events within the search cap.

**Where does TinyFish do the work?** TinySearch finds pages. TinyFetch reads listings and registration evidence. TinyAgent is an optional paid verification step for an eligible public Unstop form.

**What distinguishes HackScope from a list of links?** It explains which published rule applies to the student, what might make them eligible, and what they can fit into their weekend.

**What is still open?** One automated public form was verified through the app. The ten-link sample and a real calendar-client import are still unverified. Scheduled alerts and opt-in teammate matching are optional stretch goals.
