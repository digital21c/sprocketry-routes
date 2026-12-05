# Resuming after a pause

The project was put to rest on **2026-12-05**, after 1.0.0 was accepted. This note says where things stand and how to start again safely. Read it with `CLAUDE.md` (the brief and its Status section) and the newest entries in `docs/decisions.md`.

## Where things stand

- **Released:** 1.0.0, accepted by the product manager on 2026-12-05. Commit `35c4976`, tag `v1.0.0`, pushed to <https://github.com/digital21c/sprocketry-routes>.
- **Release file:** `dist/sprocketry-routes-1.0.0.zip`, SHA-256 `7db6b0fa79d715543427fb9d70d1a8158edc0ff82379f410a4e0e513f38c0d40`. `dist/` is not in Git (see "Rebuilding a release" if it is gone).
- **Last full check:** `npm run check` passed all 11 steps on 2026-12-05 (PHP 614 tests, 98.2 % lines; JS 600 tests, 99.4 % lines; end-to-end 103 tests).
- **Deployment:** the product manager deploys 1.0.0 with `docs/deployment-checklist.md`. At the pause it had **not** been reported as done. Ask first: if it was done, record the date in `CLAUDE.md` ("Not yet installed on the live site" becomes "Installed on …") and in `docs/decisions.md`.
- **Next work:** none scheduled. The long-term deferred list in `CLAUDE.md` holds the candidates (lazy-loaded maps, privacy trimming, merging GPX files, moving time, the climb list, photo markers, sensor data, a still map image, a block editor block). Each needs the product manager's choice and a design note.

## Starting again

1. **Tools.** At the pause the dev machine had Ubuntu 26.04, Node 26.13.0, PHP 8.5.4 CLI (with `xml`, `dom`, `simplexml`, `mbstring`, `pcov`, `intl`, `curl`, `zip`) and Composer 2.9.5. Newer patch versions are fine; for a new major version of Node or PHP, run the checks before changing anything else.
2. **Dependencies.** From the repository root:

   ```bash
   composer install
   npm ci
   npx playwright install chromium
   ```

3. **Run `npm run check`** before any change, so failures from the passage of time are not mixed up with failures from new work.
   - **The dependency audit is the step most likely to fail**, because advisories are published all the time. Fix in-range advisories with `npm audit fix` (it changes only `package-lock.json`) or `composer update <package>`. Updates outside a package's allowed range are an engineering decision: record them in `docs/decisions.md`. All of these packages are dev-only; the plugin itself has no Composer or npm runtime dependencies.
   - If the end-to-end tests fail to start, Playground or Playwright may need updating; the Playground CLI is `@wp-playground/cli` (3.1.66 at the pause) and Playwright 1.65.1.
4. **Check the live site's versions** (Tools → Site Health → Info, as in the checklist's step 1). At the pause: WordPress 7.1, PHP 8.3.
   - **WordPress newer than 7.1:** change `WORDPRESS_VERSION` in `scripts/playground.mjs` and `--wp=` in `scripts/rehearsal.mjs`, then run the checks. The plugin requires WordPress 6.8 or later.
   - **PHP newer than 8.3:** the code may stay on 8.3 features. To allow newer ones, change PHPStan's `phpVersion`, Composer's `config.platform.php`, the Playground PHP version and the plugin header's "Requires PHP" together, and record the decision.
5. **Leaflet** stays on 1.9.x (`docs/dependencies.md`). Look for a newer 1.9 release, especially a security fix; update only deliberately, with `node scripts/vendor.mjs update` and the checksums in `vendor.json`. Leaflet 2.0 changes its API and needs a product decision.
6. **Map tiles** come from outside services (OpenStreetMap, OpenTopoMap, CyclOSM). If maps show no background, check each provider's address and usage policy; providers are changed on the settings page, without code changes.

## Rebuilding a release

`npm run build` builds the zip from the **current commit**, and refuses if `plugin/` has uncommitted changes. To rebuild 1.0.0 later without touching the working copy, use a separate worktree:

```bash
git worktree add ../sprocketry-routes-1.0.0 v1.0.0
```

Then run `composer install`, `npm ci` and `npm run build` there, and compare the zip's SHA-256 with the one above. Remove the worktree afterwards with `git worktree remove ../sprocketry-routes-1.0.0`.

## Rehearsing the deployment

The checklist was rehearsed three times on a local copy of the blog. If WordPress, the host or the plugin changes before the deployment, rehearse again:

1. Download GPX Viewer 2.3.2 from <https://downloads.wordpress.org/plugin/gpx-viewer.2.3.2.zip>, check its SHA-256 is `6d768c412f0f11eb3d74e33e79930e53070de5d20c59dfe81daa52ef816b4669`, and unpack it **outside** the repository.
2. Build the copy: `node scripts/rehearsal.mjs <unpacked>/gpx-viewer <output folder outside the repository>`. It prints the command that starts the site on port 9430 (allow about 2 minutes).
3. Have a fresh reviewer follow the checklist with only the checklist, the site address, Playground's built-in admin login, the release zip and the output folder as the "server". Tell them:
   - Playground ignores `.htaccess`, so steps 20 and 24 can only be partly checked;
   - never to click Delete on GPX Viewer (its uninstaller deletes the GPX files);
   - to report back in writing.
4. Fix what the run finds, and ask the product manager to approve the changed checklist.

## Kept outside the repository

- Details of the live host's set-up are deliberately not in this public repository.
- To start the whole project afresh rather than resume it, see `docs/restart-instruction.md`.
- Session notes from the security review and the rehearsals were kept outside the repository. Everything needed from them is in `docs/reviews/`, `docs/deployment-checklist.md` and `scripts/rehearsal.mjs`.
