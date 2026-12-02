# Feature: timestamp removal on upload

**Status:** Draft, awaiting the product manager's approval
**Version target:** 0.6.0
**Depends on:** upload release (0.3.0) and settings release (0.4.0), both accepted
**Followed by:** the full code review phase (`docs/features/code-review.md`), which starts once 0.6.0 is ready

## 1. Purpose

A GPX file from a bike computer records the exact date and time of every point. Published on the blog, that tells anyone who downloads the file when you rode, from what time of day you left, and how long you stopped where. Over several rides that can reveal routines (when the house is empty, a regular commute).

This release lets you remove every timestamp from a file when you upload it, so the saved file contains the route and elevation but no times.

## 2. Behaviour

### On the upload page

A new tick box sits under the tolerances: **"Remove timestamps (the date and time of each point)"** (see **Q1** for its default and **Q2** for a site-wide setting).

When it is ticked:

- **The saved file has no times.** Every point is saved with its position and elevation exactly as recorded, and no `<time>`. Waypoints and file details already carry no times, so the file contains no time at all.
- **The preview shows the result:** the Duration row reads "—" for the reduced file, and its Change column says "Removed".
- **The checks describe the file that will be saved.** Warnings that only concern times (timestamps backwards, in the future or missing, and implausible speed) are not shown, because those times will not exist. Without times, long gaps are judged by distance instead, exactly as for a planned route (warn above 5 km, approved in 0.3.1).
- **Ticking or unticking updates the preview at once,** like changing a tolerance. Acknowledgements of warnings that disappear are dropped.
- **Point reduction is unaffected:** it never uses times.

When it is not ticked, everything works as today, and times are kept exactly as recorded.

### On posts

A map of a file without times shows "—" for duration, as it already does for planned routes. Nothing else changes: the chart, map and the other statistics use positions and elevations only.

### Files already on the blog

This release changes uploads only. To remove times from a file already in the library, download it, upload it again with the box ticked, and confirm the replacement. File management (rename, move, delete; priority #7) is a separate release.

### Edge cases

- **A file with no times at all:** the tick box is shown but makes no difference; a note beside it says "This file has no timestamps."
- **A file where only some points have times:** all remaining times are removed.
- **Names can still reveal dates.** The file name (e.g. `2026-04-23_Kenting_Loop.gpx`) and the track name are not changed; both can be edited on the upload page as today. A hint under the tick box says so.
- **The original file on your computer** is untouched; only the saved copy loses its times.

## 3. Settings and attributes

- No new shortcode attributes.
- **If Q2 option B is chosen:** one new site-wide setting under Settings → Sprocketry Routes → Point reduction defaults: "Remove timestamps when uploading: yes/no", stored in the existing settings option (schema version unchanged; a missing value means "no").

## 4. Data integrity and security

- **The server enforces the choice.** The upload sends a "remove timestamps" flag with the track. The server:
  - rejects an upload that asks for removal but still contains a time (a consistency check; nothing is written);
  - writes the file, reads it back as today, and confirms it contains no time before saving it.
- **The flag is validated** like every other upload option: present, and exactly true or false.
- **Access is unchanged:** editors and administrators (`edit_others_posts`), the REST nonce, POST only.
- **No new stored data**, unless Q2 B is chosen (one validated yes/no setting).
- **No silent changes:** times are removed only when the editor ticks the box (or the site-wide default, Q2 B, pre-ticks it and the editor leaves it ticked), and the preview shows the effect before saving.

## 5. Out of scope

- Removing times from files already in the library without re-uploading (part of file management, priority #7).
- Shifting times to a neutral date instead of removing them (see **Q3**).
- Privacy trimming near chosen places (deferred long term on 2026-12-02).
- Removing other personal data. Sensor data (heart rate and the like) is already never written, because the plugin saves only positions, elevations, times, names and waypoints.

## 6. Acceptance criteria

Each criterion maps to at least one named test (U = unit test, E = end-to-end test).

**Upload page**
1. The tick box is shown with its label and hint, keyboard-operable, with its default as decided in Q1/Q2. *(U, E)*
2. Ticked, the saved file contains no `<time>` anywhere, and every kept point's position and elevation is unchanged. *(U, E)*
3. Unticked, times are kept exactly as recorded, as today. *(U, E)*
4. Ticked, the preview's Duration row shows "—" and "Removed" for the reduced file. *(U)*
5. Ticked, time-only warnings (backwards, future, missing, speed) are not shown, and untimed gaps over 5 km are. Unticked, the warnings are as today. *(U)*
6. Ticking or unticking updates the preview and drops acknowledgements of warnings that disappear. *(U)*
7. For a file without times, the note "This file has no timestamps." is shown. *(U)*

**Server**
8. An upload asking for removal that still contains a time is rejected, and nothing is written. *(U)*
9. A missing or non-boolean flag is rejected, and nothing is written. *(U)*
10. With removal, the written file is verified to contain no time before it is saved. *(U)*
11. Access checks are unchanged: logged out, without the capability, without or with a wrong nonce, or by GET, the upload is refused. *(U, E)*

**Posts**
12. A map of a file saved without times shows "—" for duration, and its chart and map work. *(E)*

**Site-wide default (only if Q2 B)**
13. The setting is validated like the other settings, pre-ticks the box when "yes", and the editor can still untick it. *(U, E)*

**General**
14. No PHP errors, warnings or notices on the upload page or the map page. *(E)*

## 7. Questions for the product manager

**Q1. Should the box be ticked by default?**
- **A. Unticked (recommended).** Duration is a statistic readers see today, and GPX Viewer showed it. You choose privacy per ride, for example for rides that start from home.
- B. Ticked. Privacy by default; you untick it when you want the duration shown.

**Q2. Should the default be a site-wide setting?**
- **A. No, just the tick box (recommended).** One less setting; the choice is made per upload, which is when you know whether the ride is sensitive.
- B. Yes: a "Remove timestamps when uploading" setting under Point reduction defaults that pre-ticks the box.

**Q3. Remove times, or keep durations but hide the date?**
- **A. Remove every time (recommended).** Simple and complete: nothing about when you rode survives. Readers lose the duration on that post.
- B. Shift all times to a neutral date (e.g. 1 January 2000, midnight), keeping the gaps between points. Readers keep the duration, and speed checks still work, but the time of day and the date are hidden. This alters the recorded times rather than removing them, which goes against the rule that kept points are saved exactly as recorded, so it would need your explicit approval of that exception.

**Estimate:** about ½–1 day of developer work, including tests to the project's standards (1 day with Q2 B).
