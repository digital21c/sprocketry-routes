# Deployment checklist: Sprocketry Routes 1.0.0 on the blog

**Status:** approved by the product manager on 2026-12-05 (roadmap item 7). Rehearsed three times on a local copy of the blog running GPX Viewer 2.3.2, each time by a fresh reviewer who had only this checklist.

This replaces GPX Viewer 2.3.2 with Sprocketry Routes 1.0.0 on the live blog, then checks the result. Work through it in order and tick each box. Where a step says **Stop**, don't go on; tell the engineer what you saw. Up to the end of part D, stopping leaves the site exactly as it was.

**You need:**

- an administrator login to the blog;
- shell access to the web server, for the backups, the checks in parts A and D, and parts H and I. If WordPress runs in a container, run every command inside that container, from the WordPress root folder (the one holding `wp-config.php`);
- the release file `dist/sprocketry-routes-1.0.0.zip` from this repository (`npm run build` makes it again if needed);
- about 90 minutes, at a time when nobody is editing posts.

Parts A–D change nothing that readers see. Parts E and F are the switch, which takes a few minutes. During part E, posts briefly show the shortcode as plain text, so do E straight through.

## A. Before you start

- [ ] **1. Versions.** Open **Tools → Site Health → Info**. Its sections are folded: click a heading to open it.
  - Under **WordPress**, **Version** is 7.1 or later. Sprocketry Routes needs 6.8 or later.
  - Under **Server**, **PHP version** is 8.3 or later.

  **Stop** if either is older.
- [ ] **2. Server limits.** On the same page, write down:
  - under **Server**, **Upload max filesize**: ______. It must be at least 1M, because the plugin zip is about 0.3 MB. **Stop** if it is smaller.
  - under **Server**, **PHP post max size**: ______. 33M or more lets you save the largest GPX files the plugin accepts. With less, everyday rides still save, but a very large file gets "The upload is too large". With 8M, that happens above about 140,000 points.
  - under **WordPress Constants**, **WP_MAX_MEMORY_LIMIT**: ______. 256M or more lets you save the largest files. With less, very large saves may fail.

  Only the first is a reason to stop. If the other two are low, carry on, and raise them later if you ever need very large files.
- [ ] **3. Apache.** The GPX folder's protection uses three Apache modules: `rewrite`, `mime` and `headers`. Apache must also allow `.htaccess` files in `wp-content/uploads`. On the server, run:

  ```bash
  apache2ctl -M 2>/dev/null | grep -E 'rewrite|mime|headers'
  ```

  You should see `rewrite_module`, `mime_module` and `headers_module`. If a module is missing, enable it before going on: on Debian-based servers, including the official WordPress Docker image, run `a2enmod rewrite headers mime` and restart Apache. In a container, add that command to the image, so a rebuild keeps it. If the command prints nothing at all, it isn't available in your setup; step 20 checks that the protection works anyway.

  Requests for `wp-content/uploads` must reach Apache. If a proxy or CDN in front of Apache serves those files itself, `.htaccess` has no effect, and step 20 will report it.
- [ ] **4. A WordPress hardening setting.** On the server, run:

  ```bash
  grep -n DISALLOW_UNFILTERED_HTML wp-config.php
  ```

  If your host adds settings to `wp-config.php` in another way, look there too. For example, the official WordPress Docker image takes extra settings from the `WORDPRESS_CONFIG_EXTRA` environment variable. No output means it isn't set. Write down whether it is set to `true`: ______.

  This isn't a reason to stop. If it is set, a rename or move on the GPX Files page may refuse to change some posts, for example posts with embedded videos, and lists them so you can change them by hand.

## B. Back up and take notes

- [ ] **5. Back up the database** with your usual tool. If you have none, run `mysqldump` where the database can be reached, for example inside the database's container, with the database name, user and password WordPress uses:

  ```bash
  mysqldump -u <user> -p <database> > db-$(date +%F-%H%M).sql
  ```

  It asks for the password. Keep a copy off the server. For example, from your own computer, run `scp <server>:<path to file> .`. If the file is inside a container, first copy it out on the server with `docker cp <container>:<path to file> .`.
- [ ] **6. Back up `wp-content`.** It holds all your media as well as the GPX files, so first check there's room: `du -sh wp-content` shows its size, and `df -h ..` the free space. Use your usual tool, or this command, which makes a copy beside the WordPress folder, named with today's date and time, and prints its name:

  ```bash
  B=../backup-$(date +%F-%H%M) && mkdir "$B" && cp -a wp-content "$B"/ && echo "Backup: $B"
  ```

  Write down the folder name it prints: ______. If it says `File exists` instead, wait a minute and run it again. Then copy the backup off the server too, as in step 5. In a container, anything outside the WordPress volume disappears when the container is recreated.
- [ ] **7. Count the GPX files** in the live folder and in the backup. In the WordPress root:

  ```bash
  find wp-content/uploads/gpx -iname '*.gpx' | wc -l
  ```

  For the copy from step 6, run `find <backup folder>/wp-content/uploads/gpx -iname '*.gpx' | wc -l`, with the folder name you wrote down, for example `../backup-2026-12-05-1930`. For a `.tar.gz` backup, run `tar -tzf <file> | grep -ci '\.gpx$'`.

  The numbers must match. Number of GPX files: ______
- [ ] **8. List the posts and pages with maps.**
  - In **Posts → All Posts**, search for `gpx-view`. The results already include drafts, private and scheduled posts.
  - Do the same in **Pages → All Pages**.

  Write down the titles and the total: ______. Keep the list for part G.
- [ ] **9. Take "before" screenshots:**
  - the statistics of **every** post and page from step 8 (name, distance, elevations, gain, loss, duration), for step 23. Stay logged in, so you can open drafts (with **Preview**) and private posts too. A long ride and a short one should also show the map;
  - the page **Settings → GPX Viewer**, for step 17.

## C. Install, but don't activate yet

- [ ] **10.** Go to **Plugins → Add Plugin**, click **Upload Plugin**, choose `sprocketry-routes-1.0.0.zip`, then click **Install Now**.
- [ ] **11.** When it says "Plugin installed successfully.", **don't click Activate Plugin**. Open **Plugins** from the menu instead. Sprocketry Routes is listed as inactive, and nothing on the site has changed.

## D. Check the GPX file names (security review SR-07)

Sprocketry Routes shows only GPX files whose names follow its rules: letters (accents are fine), digits, spaces and `. _ ( ) -`, starting with a letter or digit. GPX Viewer may have stored names it won't accept, for example with `'`, `,` or `&` in them. This check uses the installed plugin's own rules.

- [ ] **12.** On the server, in the WordPress root, run this one line:

  ```bash
  php -r 'define("ABSPATH", getcwd() . "/"); require "wp-content/plugins/sprocketry-routes/src/Upload/NameRules.php"; $r = "Sprocketry\\Routes\\Upload\\NameRules"; $b = "wp-content/uploads/gpx"; $ok = 0; $no = 0; foreach (scandir($b) as $d) { if ($d[0] === "." || !is_dir("$b/$d")) continue; foreach (scandir("$b/$d") as $f) { if (!is_file("$b/$d/$f") || !preg_match("/\\.gpx\$/i", $f)) continue; if (preg_match($r::SLUG_PATTERN, $d) && $r::is_plain_file_name($f)) { $ok++; } else { $no++; echo "NOT SHOWN: $d/$f\n"; } } } echo "$ok file(s) OK, $no file(s) not shown.\n";'
  ```

  It only reads names and changes nothing. You should see `N file(s) OK, 0 file(s) not shown.`, where N is the number from step 7.
- [ ] **13.** **Stop** if any line says `NOT SHOWN`. Send those lines to the engineer, who will propose renaming the files or widening the rule. Leave Sprocketry Routes inactive and GPX Viewer active, and the site is unchanged.

## E. Switch plugins

Do steps 14 and 15 one straight after the other.

- [ ] **14.** In **Plugins**, click **Deactivate** under **GPX Viewer**. Its row then shows **Activate | Delete**.

  > **Never click Delete for GPX Viewer.** Deleting it runs its uninstaller, which deletes every GPX file in `wp-content/uploads/gpx`. Part I explains how to remove it safely later.
- [ ] **15.** Click **Activate** under **Sprocketry Routes**. "Plugin activated." appears.
- [ ] **16.** If a notice says "GPX Viewer and Sprocketry Routes both handle the [gpx-view] shortcode", GPX Viewer is still active: deactivate it (step 14).

## F. Settings

- [ ] **17. Import GPX Viewer's settings.** Open **Settings → Sprocketry Routes** and find the section **Import from GPX Viewer**.
  - It is at the bottom of the page. Its table lists each setting with its **GPX Viewer** value and what it **Becomes**.
  - The first four rows should match your screenshot of **Settings → GPX Viewer** from step 9. The table shows GPX Viewer's codes: `otm` is Open Topo Map and `osm` Open Street Map, `km` kilometer, `mi` miles, `m` meter, `ft` foot. **Smallest elevation range on the chart** is GPX Viewer's **Scaling Unit Minimum**. GPX Viewer's default position (latitude and longitude) isn't imported, because every map now fits its own track.
  - The last two rows, **Sideways tolerance (m)** and **Elevation tolerance (m)**, are point-reduction settings that GPX Viewer never shows on screen. Expect 8 and 4, its defaults.
  - Click **Import**. It says "GPX Viewer's settings imported. GPX Viewer's own settings were not changed.", followed by a reminder about page caches (step 19).
  - The section stays on the page afterwards. It now starts with "Imported on" and today's date, and its button says **Import again**. **Import only once:** importing again would undo changes you make in step 18.
  - If the section isn't there, GPX Viewer left no settings; skip this step.
- [ ] **18. Look over the other settings:** the default display options and the map providers.

  Posts that don't set a `color` now draw their track in dark magenta (`#8b008b`) instead of GPX Viewer's green, as decided for 0.10.0. Posts that set one keep it.
- [ ] **19.** If the site uses a page-caching plugin, clear its cache now. You have one if **Plugins** lists a caching plugin, or if Site Health's **WordPress Constants** shows **WP_CACHE** as Enabled. Otherwise cached pages keep showing the old maps.

## G. Check the result

- [ ] **20. Folder protection.** Open **GPX Files**. Under **GPX folder protection**, after a second or two, the status should say:

  > Protected: GPX files are always downloaded, and nothing else in the folder can be fetched.

  - If it starts with **"Not protected"**, note the exact text and tell the engineer, but don't roll back. The maps work, and the folder is no less protected than it was under GPX Viewer. Carry on with step 21.
  - If it starts with **"Problem"**, the server refused to serve a GPX file, so maps may be broken. Note the text and roll back now (part H, including step H4).
- [ ] **21. The library.** On the same page, each category has its own table.
  - Count the rows in all the tables: the total must match step 7.
  - Open **Used by** on a few files: it names the posts and pages that show them, for example "1 post and 1 page".
  - The page shows no total, so count by hand.
- [ ] **22. Shortcode check.** Open **GPX Files → Shortcode check**.
  - **Posts checked** should equal the total from step 8. Posts and pages are counted together.
  - It should say "No problems found". Note anything it lists and tell the engineer.
  - The **Unused GPX files** list is for information only.
- [ ] **23. Each post, as a reader.** Open a private or incognito window, so you're logged out.
  - Open every **published** post and page from step 8.
  - Drafts and private posts can't be seen logged out (you get a "not found" or blank page). That is normal: check those in your logged-in window, with **Preview** for drafts.

  On each one:
  - [ ] the map shows the track with a green start marker and a red finish marker. On a loop they sit on top of each other, and you see the green one;
  - [ ] moving the pointer over the elevation chart moves a dot along the track. The dot is small, in the track's colour with a white ring, and stays on top of the distance markers, arrows and start and finish markers;
  - [ ] the statistics agree with your "before" screenshot of that post (step 9), apart from these expected differences:
    - **Numbers follow the site's language:** a decimal point instead of GPX Viewer's comma, a separator in thousands (`1,013 m`), and "5 h 46 min" or "0 h 35 min" instead of "5:46 h" or "00:35 h".
    - **Distance may be 0.1 or 0.2 km shorter on hilly rides.** GPX Viewer added the height climbed and descended to the distance, while Sprocketry Routes measures it over the ground. Tell the engineer about any larger difference, or any difference in elevation or duration.
    - **The map looks different:** dot markers, distance markers and direction arrows on the track, and **km/mi**, **Gradient** and zoom buttons.
  - [ ] **Download GPX** saves a `.gpx` file. Step 20 is the check that the server forces downloads.
- [ ] **24. The folder is closed.** Still logged out, open `https://sprocketry.wilsonconnect.com/wp-content/uploads/gpx/`. The browser should show "Forbidden" (403).
  - If it shows a list of files, tell the engineer; step 20 will have said "Not protected" too.
  - Note any other result, such as a "not found" page, and tell the engineer. Neither result needs a rollback.
- [ ] **25. On a phone,** open one post and drag a finger along the chart. The dot follows, and the page doesn't scroll. The map's credit line at the bottom right doesn't cover the scale bar or the start and finish markers.
- [ ] **26. Trip overview (optional).** If you want one for a trip:
  - on **GPX Files**, click the category's **Copy overview shortcode** button;
  - paste it into a draft post and preview it;
  - when you've seen it, move the draft to the Trash, unless you want to keep it. Otherwise it counts as an extra post in the Shortcode check.

When steps 21–25 pass, and step 20 says "Protected" or "Not protected", the switch is done. Tell the engineer the date, and anything you noted, so the project records that 1.0.0 is installed on the live site.

## H. If something is wrong: roll back

Rolling back takes a minute and loses nothing.

- [ ] **H1.** In **Plugins**, click **Deactivate** under Sprocketry Routes, then **Activate** under GPX Viewer. (Again: never **Delete** GPX Viewer.)
- [ ] **H2.** Clear the page cache, if there is one.
- [ ] **H3.** Count the GPX files again (step 7). The number should be unchanged, unless you renamed, moved or deleted files on the GPX Files page in the meantime. If any are missing, put back the missing files from the step 6 copy, without overwriting newer ones:

  ```bash
  cp -a -n <backup folder>/wp-content/uploads/gpx/. wp-content/uploads/gpx/
  ```

  Use the folder name from step 6. Newer systems print `cp: warning: behavior of -n is non-portable…`; that warning is harmless.
- [ ] **H4.** Only if step 20 said "Problem", or GPX Viewer's maps misbehave in step H5: remove the block Sprocketry Routes added to `wp-content/uploads/gpx/.htaccess`, from `# BEGIN Sprocketry Routes` to `# END Sprocketry Routes`. In the WordPress root:

  ```bash
  sed -i '/^# BEGIN Sprocketry Routes$/,/^# END Sprocketry Routes$/d' wp-content/uploads/gpx/.htaccess
  ```

  The file may be left empty; that's fine. Activating Sprocketry Routes again writes the block back.
- [ ] **H5.** Open two posts from step 8: GPX Viewer's maps are back. If they misbehave and you haven't done H4 yet, do it now and check again.

Sprocketry Routes' settings stay in the database and are used again when it is reactivated.

**To try again** once the engineer has fixed the cause:
- If there is a new zip, upload it as in step 10 and choose **Replace current with uploaded**. When it says "Plugin updated successfully.", **don't click Activate Plugin**; run the name check again (steps 12–13).
- Then go back to step 14.
- Skip the import in step 17: the settings were kept.

## I. Later: remove GPX Viewer safely

After a week or so of normal use:

- [ ] **27.** Make a fresh backup (steps 5–7), and copy it off the server. Step 6 makes a new folder; count the files in that one.
- [ ] **28.** First check in **Plugins** that GPX Viewer is inactive: its row shows **Activate | Delete**. Then, on the server, in the WordPress root, delete GPX Viewer's folder. Check the path before pressing Enter:

  ```bash
  rm -rf wp-content/plugins/gpx-viewer
  ```

  Don't use **Plugins → Delete**: that runs GPX Viewer's uninstaller, which deletes the GPX files.
- [ ] **29.** In **Plugins**, GPX Viewer is gone. Count the GPX files again (step 7). The number is unchanged, apart from files you have added or deleted since.

GPX Viewer's old settings (`gpx_viewer_options`) stay in the database. They're harmless; the **Import from GPX Viewer** section keeps offering them, and does nothing unless you click **Import**.

## What could go wrong, and which step catches it

| Risk | Effect | Prevented or caught by |
|---|---|---|
| GPX Viewer is deleted through **Plugins → Delete** | Its uninstaller deletes every GPX file | Warnings in steps 14, H1 and 28; backups in steps 5–7; restore in H3 |
| Server too old, or uploads too small for the zip | The plugin can't be installed or run | Steps 1–2 (Stop) |
| GPX Viewer-era file names the plugin doesn't accept | Those maps disappear after the switch | Steps 12–13 (Stop, before anything changes) |
| Apache modules missing, `.htaccess` not allowed, or a proxy serving the files | Files not forced to download, or the folder can be listed | Step 3; detected in steps 20 and 24 |
| The protection rules stop GPX files being served | Maps don't load | Step 20 ("Problem"), then H1 and H4 |
| Both plugins active at once | Unpredictable maps | Step 16 (the plugin's own notice) |
| A post or page with a map is overlooked | A broken map goes unnoticed | Step 8 (posts and pages), checked against **Posts checked** in step 22 |
| A shortcode the new plugin reads differently | A post shows an error instead of a map | Step 22 (Shortcode check) and step 23 |
| Settings not carried over, or imported twice | Wrong units, provider or chart range | Steps 9 and 17 (compare, import once), step 18 |
| Cached pages keep the old maps | Readers see GPX Viewer's output | Step 19 |
| Statistics differ from what readers saw before | Confusion about whether data changed | Step 23 lists the expected differences |
| Very large uploads fail later | "The upload is too large" or a failed save | Step 2 (limits recorded) |
| `DISALLOW_UNFILTERED_HTML` set | Some renames or moves are refused, with the posts listed | Step 4 (recorded) |
| Touch on phones | Readers can't explore the chart | Step 25 |
| A rollback loses files | Rides missing | Steps H3 and 7 (count and restore) |

## Notes

- **Map tiles** load in readers' browsers from OpenStreetMap, OpenTopoMap and CyclOSM. The server makes no outside requests.
- **Uninstalling Sprocketry Routes** in future deletes only its own settings. GPX files are never deleted.
