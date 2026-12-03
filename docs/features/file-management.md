# Feature: file management on the GPX Files page

**Status:** Approved by the product manager on 2026-12-03, with all five recommendations in section 7 accepted
**Version target:** 0.8.0
**Depends on:** the upload release (0.3.0), the shortcode check page (0.5.0) and the code review fixes (0.7.1), all accepted
**Followed by:** drag to zoom on the chart (roadmap item 4)

## 1. Purpose

Today the GPX Files page can add files but not tidy them. A file with a typo in its name, a ride saved in the wrong trip's category, or a test upload can only be fixed by reaching into `wp-content/uploads/gpx/` by FTP. That bypasses every check the plugin makes, and it quietly breaks any post that uses the file.

This release adds **Rename**, **Move** and **Delete** to each file in the library on the GPX Files page. Every action shows which posts use the file, and none can break a post without saying so first.

## 2. Behaviour

### The library table

Each file in the library table gets:

- **A "Used by" column** (decision Q4): the number of posts and pages whose maps show this file, as a link that opens the list of them with links to edit each one. "Not used" when none does. List-mode posts (`[gpx-view category="…"]`) count as using every file in their category.
- **Three buttons beside "Copy shortcode": Rename, Move and Delete.** Each opens a small form inside its row (decision Q5), so the page does not reload until you confirm. Escape or Cancel closes it.

### Rename

- The form shows the current name and a text field for the new one. The same name rules as uploads apply: letters, digits, spaces and `. _ ( ) -`; ends in `.gpx`; at most 200 characters and 255 bytes; no script extension such as `.php` before `.gpx`.
- **The name is the title readers see** on the map (the file name without `.gpx`), so renaming also changes that title. The form says so.
- A name already used in the same category is refused. Nothing is ever overwritten, so choose another name.
- **Posts that use the file:** see "Posts that use the file" below.

### Move

- The form offers the other categories, chosen from a list. The file keeps its name.
- A file of the same name already in the target category is refused.
- The new category's folder is created if it does not exist yet.
- **Posts that use the file:** see below. List-mode posts of the old category stop listing the file; those of the new category start listing it.

### Delete

- **Recoverable** (decision Q2). A deleted file disappears from the library and from every map, but it is kept, not downloadable, in a **"Deleted files"** section at the bottom of the page. There it can be **restored** to its category, or **deleted permanently** after a second confirmation. Nothing is removed automatically.
- **A file that posts use cannot be deleted** (decision Q3). The form lists those posts instead; once no post uses the file, it can be deleted. List-mode posts don't block a delete, but the form names them, because their list gets shorter.
- Restoring is refused if a file of that name has since appeared in the category; rename the other file first.

### Posts that use the file (rename and move)

Decision Q1: **the plugin updates those posts' shortcodes for you**, after asking.

- **Before:** the form lists every post and page whose map uses the file, with its status (published, draft, scheduled, pending, private). Confirming changes the file and those posts together.
- **What changes in a post:** only the `gpx-file="…"` (for a rename) or `category="…"` (for a move) part of the shortcode that shows this file. Every other attribute and all other text stay exactly as written. WordPress keeps a revision of each post, so the edit can be undone from the post editor.
- **All or nothing:** if any post cannot be updated, the file keeps its old name and place, and posts already updated are put back. You then see which post failed and why.
- **Posts you cannot edit:** editors can edit every post, so this normally can't happen. If it does, the action is refused and lists those posts.
- **The posts' "last modified" date changes**, because WordPress records the edit. Some themes show that date on the post. The form says so.
- **Page caching:** after a rename or move, a reminder says to clear the cache of any page-caching plugin, as the settings page does. Cached pages would otherwise link to the old address.

### Edge cases

- **A file changed on the server since the page opened** (renamed, moved or deleted by someone else, or over FTP): the action is refused with "This file has changed since the page was opened. Reload the page." Nothing changes.
- **A name in the shortcode written with the category's slug instead of its name:** the updated shortcode keeps the form the post used (name or slug).
- **Several maps of the same file in one post:** all of them are updated.
- **A map of the file inside a revision or the trash:** not counted and not changed. Only the five post statuses the shortcode check page covers are.
- **Files whose names don't follow the rules** (left by GPX Viewer or FTP) are not listed in the library today, so they can't be managed here. That is unchanged.
- **Very large sites:** finding the posts that use a file uses the same search as the shortcode check page, which is built for hundreds of posts, not tens of thousands.

## 3. Settings and attributes

- No new settings.
- No new shortcode attributes.
- The shortcode check page's "Unused GPX files" section gains a link to the GPX Files page, where unused files can now be deleted. The check page itself stays read-only.

## 4. Data integrity and security

- **Access:** the GPX Files page and every action need `edit_others_posts` (editors and administrators), checked inside each handler, as approved on 2026-11-30. Updating a post also checks `edit_post` for that post.
- **Requests:** each action is a POST to a REST route with the REST nonce, as uploads are. Failing any check changes nothing and returns a generic error.
- **Every value is checked:**
  - the category, as an existing category;
  - the file, as a plain `.gpx` name that exists in that category's folder;
  - the new name, by the upload name rules;
  - the target category, as an existing category other than the current one.

  Every path is confined to `uploads/gpx/`.
- **Nothing is overwritten:** renames, moves and restores use a step that fails if the target name exists (as uploads do since 0.7.1), so a file that appears at the last moment is never replaced.
- **Deleted files are not downloadable:** they are kept under names the folder's `.htaccess` refuses to serve, and are not listed as library files or found by maps.
- **Post updates are checked before and after:** each changed post must still contain exactly the expected shortcodes, with only the one attribute changed. Any difference undoes the whole action.
- **Stored data:** nothing new in the database. Deleted files live in the GPX folder.
- **Threat model:** `docs/security.md` gains rows for the new routes and for the deleted files.

## 5. Out of scope

- Copying a file, and renaming or moving several files at once.
- Changing what is inside a file (track name, points, timestamps). To change those, download the file and upload it again with replacement confirmed.
- Deleting files from the shortcode check page.
- Automatic emptying of "Deleted files".
- Files outside the library's rules (see "Edge cases").

## 6. Acceptance criteria

**Library**

1. Each listed file shows how many posts use it, with a link to their list; list-mode posts count for every file in their category. *(U, E)*
2. Rename, Move and Delete open a form in the file's row; each can be used and closed with the keyboard alone, and has an accessible name that includes the file's name. *(U, E)*

**Rename and move**

3. A valid new name renames the file; maps that showed it show it under the new title, and the download link works. *(U, E)*
4. A name breaking the upload rules, or already used in the category, is refused with a message naming the rule, and nothing changes. *(U, E)*
5. Moving puts the file in the chosen category, creating its folder if needed; a name already in the target category is refused. *(U, E)*
6. Before confirming, the posts that use the file are listed with their status; after confirming, only the `gpx-file` (rename) or `category` (move) attribute of those shortcodes has changed, in every listed post. *(U, E)*
7. If any post can't be updated, the file and every post are left as they were, and the failure is explained. *(U)*
8. After a rename or move, the page-cache reminder is shown. *(E)*

**Delete**

9. A file no post uses can be deleted; it disappears from the library and maps, and its address no longer downloads it. *(U, E)*
10. A file that posts use can't be deleted; the posts are listed. List-mode posts are named but don't block it. *(U, E)*
11. "Deleted files" lists deleted files; Restore puts one back unchanged (byte for byte), unless its name is taken; Delete permanently removes it after a second confirmation. *(U, E; restore is checked by the unit tests only, because Playground's request workers keep separate views of the folder: see docs/decisions.md)*

**Integrity and security**

12. A file changed since the page opened is refused with the reload message, and nothing changes. *(U, E)*
13. Each action is refused, with nothing changed, for a logged-out request; authors, contributors and subscribers; a missing, wrong or expired nonce; a GET request; a path-traversal attempt in any field; and an oversized request. *(U, E)*
14. No action ever overwrites a file, even when another file of the target name appears at the same moment. *(U)*
15. Every new string is translatable; no PHP errors, warnings or notices on the GPX Files page or the affected posts. *(U, E)*

## 7. Decisions (product manager, 2026-12-03)

All five recommendations accepted: Q1 A, Q2 A, Q3 A, Q4 A, Q5 A.

The questions as asked:

**Q1. What happens to posts that show a file when it is renamed or moved?**
- **A. The plugin updates their shortcodes, after listing them and asking (recommended).** Posts keep working, and WordPress keeps a revision of each edit. Changing post content is the only way this release touches posts; their "last modified" date changes.
- B. The plugin lists them and warns, but leaves them alone; you edit each post. Until you do, those maps say "unavailable".
- C. Renaming or moving a file that posts use is refused.

**Q2. Can a delete be undone?**
- **A. Yes: deleted files go to a "Deleted files" section, where they can be restored or deleted permanently (recommended).** Only the reduced file is ever stored, so a delete would otherwise lose the ride for good.
- B. No: a delete is permanent after a confirmation.

**Q3. Can a file that posts use be deleted?**
- **A. No, the posts are listed instead (recommended).** A deleted file would leave those maps "unavailable".
- B. Yes, after a confirmation that lists the posts.

**Q4. Add a "Used by" column to the library?**
- **A. Yes (recommended).** It shows at a glance which files are safe to delete, at the cost of one post search per page view, the same one the shortcode check page makes.
- B. No; posts are listed only inside the Rename, Move and Delete forms.

**Q5. Where do the forms appear?**
- **A. Inside the file's row, below it (recommended).** You stay in place in a long library, and screen readers and keyboards follow it easily.
- B. In a pop-up dialog over the page.

**Estimate:** about 2 days of developer work, including tests to the project's standards. Q1 A and Q2 A account for about half of that; with B for both, about 1 day.
