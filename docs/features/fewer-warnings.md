# Feature: fewer noisy upload warnings

**Status:** Approved by the product manager on 2026-12-02, with the recommendations accepted as written
**Version target:** 0.3.1
**Depends on:** upload release (0.3.0, accepted)

## 1. Purpose

Stop data warnings that mean nothing. Files that are already reduced, such as every file GPX Viewer simplified (e.g. the Kenting Loop ride), contain long straight stretches between points and the odd repeated point. Today these trigger a warning on almost every upload, and an editor notice on existing posts. Warnings that cry wolf get ticked without reading, which defeats the real ones.

## 2. Behaviour

The data checks are shared by the upload preview and the editor notices on posts, so both change the same way.

- **Long gaps between consecutive points:**
  - **Both points have a timestamp:** no gap warning. A GPS glitch there already shows up as an implausible speed (over 150 km/h), and a long gap at a sensible speed is just a straight road.
  - **Either point has no timestamp** (e.g. a planned route): warn only above **5 km** (previously 1 km).
- **Repeated consecutive points:** no warning. They are harmless, and point reduction removes them.
- **Unchanged:** implausible elevation, timestamps going backwards or in the future, implausible speed, empty segments and partly missing timestamps.
- Gaps between segments are still never compared.

## 3. Settings and attributes

None.

## 4. Acceptance criteria

1. Two timestamped points 2 km apart at a plausible speed give no warning. *(U)*
2. Two untimed points 4.9 km apart give no warning; 5.1 km apart give a gap warning naming the distance. *(U)*
3. A timestamped point and an untimed point 5.1 km apart give a gap warning. *(U)*
4. Repeated consecutive points give no warning. *(U)*
5. A GPS glitch between timestamped points is still reported, as an implausible speed. *(U)*
6. The real Kenting Loop file gives no data warnings, both in its checks and in the upload preview. *(U, E)*
7. Existing warnings for elevation, timestamps, speed and empty segments are unchanged. *(U)*

## 5. Out of scope

- Changing any other threshold.
