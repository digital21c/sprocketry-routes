# If the project were started again: the opening instruction

Written on 2026-12-05, at the pause after 1.0.0. It answers the question: "If we restarted this project, what instruction would give the best chance of a quick, successful result?"

The instruction is below. Paste it as the first message of a new session in a fresh repository, with the previous project's documents available (see "Before you give it"). The sections after it explain what each part is for, based on what slowed the first run down.

## The instruction

```text
I am the product manager with design authority; you are the engineer. This is a
product project, not a learning project: recommend, don't teach, and keep
reports short.

GOAL
Build Sprocketry Routes, a private WordPress plugin that replaces GPX Viewer
2.3.2 on my cycling blog. Any number of independent maps on a page; every
existing [gpx-view] post keeps working without edits. The first release that
goes to the live site is 1.0.0, and it ships only when it is as close to
perfect as we can make it. No 0.x release is deployed.

THE SPECIFICATION ALREADY EXISTS
The previous project's documents are the brief. Read them first, in this order:
1. CLAUDE.md: working agreement, scope, compatibility contract, architecture,
   data integrity, security, engineering standards, environment.
2. docs/decisions.md: every decision with its reason. They stand unless I
   change them; don't reopen them.
3. docs/features/*.md: approved design notes with numbered acceptance criteria.
   Their thresholds, wording and defaults are already approved.
4. docs/reviews/*.md: the defects found last time. Don't repeat them.
5. docs/deployment-checklist.md, docs/track-colour.md, docs/security.md.
Scope of 1.0.0: everything in CLAUDE.md's "Release history", nothing from the
deferred backlog. Out of scope: elevation replacement, track editing,
elevation smoothing.

HOW WE WORK
1. Start with one plan for my approval: the releases (few, each one demoable),
   the tooling, and every decision you still need from me, each with your
   recommendation. I'll answer them in one sitting. After that, ask only about
   things that are genuinely new.
2. Every release: tests from the acceptance criteria first, then the code;
   `npm run check` passes with zero warnings; then a demo in the local site
   that I try myself. Make sure what I'll try actually works there.
3. Quality from day one, not at the end: before each demo, run the
   /security-review skill and one fresh in-session reviewer over that release,
   and fix what they find.
4. Deployment from day one: as soon as the viewer and upload work, build the
   local copy of my blog with GPX Viewer (scripts/rehearsal.mjs) and start the
   deployment checklist. Extend it with every release, and have a fresh
   reviewer rehearse it before 1.0.0.

CONSTRAINTS
- No extra billing: no /code-review ultra or other separately billed runs.
- Run tests, Playground sites and measurements one at a time, never alongside
  several active subagents.
- Commit only when I ask. Push only when I ask.
- The GitHub repository is public: never commit secrets, real API keys,
  private GPX tracks or details of my server.
- Never develop or test against the live site.

ENVIRONMENT
Dev machine: Ubuntu, Node, PHP 8.5 CLI, Composer; no Docker. Use WordPress
Playground for the local site and the end-to-end tests. Live host: Apache, PHP
8.3, WordPress 7.1. Check the live versions first and tell me if they changed.

DONE
1.0.0 accepted after my demo, the deployment checklist rehearsed and approved,
and the release zip built from a tagged commit.
```

## Before you give it

- **Have the previous project's documents in the new repository** (or the old repository at hand): `CLAUDE.md`, `docs/decisions.md`, `docs/features/`, `docs/reviews/`, `docs/deployment-checklist.md`, `docs/track-colour.md`, `docs/security.md` and `scripts/rehearsal.mjs`. They hold every decision made so far. Without them the instruction still works, but every decision is asked again.
- **Real data:** the GPX library (or a copy of the folder), the list of posts that use `[gpx-view]`, and before/after screenshots of a few posts' statistics, so compatibility can be checked against GPX Viewer's own figures.
- **The live site's versions** (Tools → Site Health → Info) and, privately, how the server is set up. Keep the server details out of the repository.
- **Decide one thing yourself first:** whether to deploy a small first version early and add to it, or to deploy only a finished 1.0.0. The instruction above says "finished 1.0.0", as decided on 2026-12-05. Deploying early gets the main benefit (many maps per page) to readers sooner, but each later release then needs its own deployment.

## Why each part is there

Each point comes from something that cost time in the first run.

| In the instruction | What happened the first time |
|---|---|
| "The specification already exists" | The brief grew during the work: rules, conventions and constraints were added along the way, and each addition had to be applied to code already written. |
| One plan, decisions answered in one sitting | Each feature had its own design note and approval. That gave control but many round trips. Thresholds and wording were decided feature by feature. |
| Decisions stand; final behaviour, not stop-gaps | List mode first got a stop-gap (download links) and was replaced by the Trip overview map in 0.10.0. The default track colour was changed in 0.10.0, after measuring contrast against the map tiles (`docs/track-colour.md`). |
| Quality from day one | The two review phases ran over code that was already accepted: they found 1 High defect (code review) and 2 High defects in file management (security review). Fixing them took two patch releases, during which no features were built. |
| Deployment from day one | The deployment checklist came last and took three rehearsals. Writing and rehearsing it turned up six visible flaws (for example, the hover dot hidden under the distance labels), which became 1.0.0. |
| 1.0.0, no 0.x deployed | The version rule was decided at the end, so 0.10.2 was renamed 1.0.0. |
| The constraints list | No billed runs, one heavy job at a time, and the public repository were all decided partway through. Running tests alongside several reviewers once overloaded the machine and voided a test run. |
| "What I'll try actually works" | A restore that failed only in the local site was put down to the test environment instead of being fixed. The product manager then hit it in the demo. |

## What not to change

The first run's standards worked, and the instruction keeps them: zero warnings, PHPStan at the maximum level, coverage of 95 % or more, tests written from acceptance criteria first, and server-side checks on every input. They cost time, but the final security review found no Critical defects, and one command shows whether a change is done. Dropping them would make the next run faster, but only at first.
