# Phase: full code review

**Status:** Phase added by the product manager on 2026-12-03. Plan approved on 2026-12-03, with the decisions in section 8.
**Starts:** after the next set of features, the viewer polish set, 0.7.0 (deferred by the product manager on 2026-12-03; it was due after 0.6.0). **Started on 2026-12-03**, after 0.7.0 was accepted (commit eca84f8); **accepted** on 2026-12-03 with 0.7.1 (commit 026114f).
**Version target:** 0.7.1, a patch release after that set (fixes only; no new features)
**Covers:** everything up to and including that set

## 1. Purpose

A deliberate review of the whole plugin, separate from feature work. Until now each release was checked by the automated tools and reviewed only as it was built, by the engineer who wrote it. This phase reviews the code base as a whole for:

1. **Comments and documentation:** are they sufficient, accurate and up to date?
2. **Coding standards:** does the code meet the strict contemporary standards in CLAUDE.md, including the rules the tools can't check?
3. **Security, access and data integrity:** are there vulnerabilities?

## 2. Scope

Sizes are as of 0.5.0; they are counted again when the phase starts.

| Part | Size | Comments and docs | Standards | Security and integrity |
|---|---|---|---|---|
| `plugin/src/` (PHP) | 50 classes, about 7,150 lines | Yes | Yes | Yes |
| `plugin/assets/js/` | 25 modules, about 4,700 lines | Yes | Yes | Yes |
| `plugin/assets/css/` | 2 files, about 530 lines | Yes | Yes | Yes |
| `sprocketry-routes.php`, `uninstall.php` | 2 files | Yes | Yes | Yes |
| `README.md`, `CHANGELOG.md`, `docs/` | — | Yes: accurate and consistent with the code | — | `docs/security.md` updated |
| `tests/`, `scripts/` | 61 + 5 files | Yes, lighter | Yes, lighter | Only where they could hide a gap (e.g. a test that cannot fail) |
| `plugin/assets/vendor/` (Leaflet 1.9.4) | third-party | — | — | Version and checksum only (`npm run vendor:verify`), not a code review |

## 3. What is checked

### A. Comments and documentation

- Every file has a header saying what it is for.
- Every class, function and method has a doc comment with types, parameters, return value and thrown errors.
- Comments explain **why**, not what. Comments that are wrong or out of date are fixed, for example ones that still name code that has since moved.
- Translator comments on every translatable string with placeholders.
- `README.md`, `CHANGELOG.md`, the design notes, `docs/decisions.md`, `docs/security.md` and `CLAUDE.md` agree with the code and with each other.

### B. Coding standards

The rules in CLAUDE.md ("Engineering standards" and "Architecture rules"), with emphasis on the ones PHPCS, PHPStan, ESLint and Stylelint cannot check:

- small, single-purpose units; pure logic kept apart from WordPress, DOM and Leaflet glue;
- no duplicated logic. For example, two copies of the file download helper and of the date formatting exist today;
- PHP: strict types, `final` and `readonly` where possible, dependencies passed in, hooks registered only in `Plugin`;
- JavaScript: one instance per map, no shared state, no `innerHTML` for untrusted text, JSDoc types;
- CSS: the `spr-routes-` prefix, and values from custom properties. Some colours are currently written directly;
- internationalisation: every user-visible string translatable. Browser strings are passed in JSON blocks rather than through `wp_set_script_translations`; the review checks whether this works for translations and records the decision;
- accessibility (WCAG 2.2 AA): labels, keyboard access, contrast, announcements;
- dead code, unused strings, and tests that can never fail.

### C. Security, access and data integrity

Every entry point in `docs/security.md` is walked through, and every file is checked for:

- **Access:** a capability check inside every handler and page, never only on the menu; capabilities, never role names; no route reachable when logged out.
- **Requests:** POST only, a nonce, full validation, and failing closed for every state change. Public pages read no request data.
- **Output:** escaping at the point of output; untrusted text (GPX names, attributions, post titles) inserted safely in both PHP and JavaScript.
- **Files:** every path confined to `uploads/gpx/`; writes atomic and verified; `.htaccess` protection.
- **Stored data:** re-validated on read; no silent fixes; concurrent saves (e.g. two administrators saving settings at once).
- **Denial of service:** size and count limits; regular expressions that could run slowly on hostile input; scanning cost on large sites.
- **Secrets:** API keys never logged, shown masked, output only where approved.
- **Data integrity:** the reasonableness and consistency rules in CLAUDE.md are applied everywhere input arrives, from one definition.

## 4. Method

1. **Automated:**
   - `npm run check`;
   - WordPress.org **Plugin Check** run against the plugin in the local Playground site. This is a dev-only tool, and its directory-only rules may be ignored;
   - the `/security-review` skill.
2. **Line-by-line reading** of every file in scope by the engineer, against checklists A–C.
3. **Independent second pass** (see **Q3**): reviewers starting from scratch, without the context of having written the code, review each part against the same checklists. Their findings are checked before being reported, so false alarms are not passed on.
4. **Fixes** (section 6).
5. **Re-check:** `npm run check` and Plugin Check pass again.

## 5. Deliverable

A review report in `docs/reviews/`, named after the month it is written (e.g. `2026-12-code-review.md`), with:

- a summary: what was reviewed, the number of findings by area and severity, and what is still open;
- one entry per finding: an id, the area (A, B or C), a severity, the file and line, what is wrong, the fix, and its status (fixed, deferred by the product manager, or not a problem after all);
- a table of every file in scope with the result of each checklist, so nothing is skipped silently.

**Severities:**

| Severity | Meaning |
|---|---|
| Critical | Exploitable now, or able to lose or corrupt data |
| High | A security or integrity weakness needing an unusual but realistic condition |
| Medium | A standards breach or weakness with limited effect |
| Low | Minor: wording, naming, a missing comment |
| Info | Observation; no change needed |

## 6. Fix policy

- **The engineer fixes without asking** whatever changes no user-visible behaviour, public interface or stored data. This is the "What Claude decides" list in CLAUDE.md: comments, refactoring, duplication, internal hardening and tests.
- **Each bug fix starts with a failing test** that reproduces it.
- **Anything that changes behaviour, wording, the public interface, stored data or a security trade-off** is listed for the product manager with options and a recommendation, and is not changed until approved.
- **Critical and High findings** are reported as soon as they are found, not at the end, and fixed first.
- **Fixes go into a patch release** after the last feature release reviewed. New features wait until the phase is accepted.

## 7. Acceptance criteria

1. Every file in scope is listed in the report with its result for each applicable checklist.
2. Every finding has an id, area, severity, location, recommendation and status.
3. No Critical or High finding is left open.
4. Every Medium finding is fixed, or deferred by the product manager with a reason.
5. `npm run check` passes, with coverage still at or above the targets.
6. WordPress.org Plugin Check passes, apart from directory-only rules, which are listed.
7. `docs/security.md` reflects the reviewed entry points and mitigations.
8. `README.md`, `CHANGELOG.md`, `docs/` and `CLAUDE.md` agree with the code.
9. The patch release is demoed: the review report is presented, plus any behaviour changes that were approved.

## 8. Decisions (product manager, 2026-12-03)

- **Q1.** Neither option as offered: the review was to start after 0.6.0 was ready. On 2026-12-03, once 0.6.0 was accepted, it was **deferred until after the next set of features**, and covers everything up to and including that set.
- **Q2.** A: one full review (at the time above), then a review of each release's changes.
- **Q3.** A: an independent second pass.
- **Q4.** A: the report lives in the repository, in `docs/reviews/`.

The questions as asked:

**Q1. When should the review run?**
- **A. Now, before timestamp removal and before installing on the live site (recommended).** Four releases are waiting to go live. Reviewing first means the blog gets reviewed code, and later features build on it.
- B. After the remaining active features, before a single install.

**Q2. Should the review recur?**
- **A. A full review now, then a review of each release's changes, which CLAUDE.md already requires before each release (recommended).**
- B. Also repeat the full review periodically, e.g. after every three releases.

**Q3. Should there be an independent second pass?**
- **A. Yes (recommended).** The engineer wrote all of this code, and a reviewer without that context catches what the author overlooks. It roughly doubles the usage of the review itself.
- B. The engineer's own pass and the automated tools only.

**Q4. Where should the report live?**
- **A. In the repository, as `docs/reviews/2026-12-code-review.md` (recommended).** It sits beside the decisions log and is versioned with the code.
- B. Also as a shareable web page.

**Estimate:** about 1½–2 days of developer work, including fixes. The real figure depends on what the review finds.
