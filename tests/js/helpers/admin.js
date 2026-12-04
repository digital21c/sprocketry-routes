/**
 * Builds the GPX Files admin page markup for unit tests, mirroring the
 * server's HTML (plugin/src/Admin/GpxFilesPage.php).
 */

import { STRINGS } from './viewer.js';

/**
 * Admin strings as the server sends them (English), plus the viewer strings.
 */
export const ADMIN_STRINGS = {
	...STRINGS,
	reading: 'Reading the file…',
	tooLarge: 'The file is larger than {limit} MB.',
	tooManyPoints: 'The file has more than {limit} points.',
	zeroDistance:
		'The track covers no distance: all its points are in the same place.',
	unreadable: "This file can't be used: {reason}.",
	encodingUnknown:
		"This file can't be used: it is written in the {encoding} character encoding, which can't be read.",
	encodingInvalid:
		"This file can't be used: its text doesn't match its declared character encoding ({encoding}).",
	readFailed: "The file couldn't be read. Choose it again.",
	rowPoints: 'Points',
	rowSize: 'File size',
	rowDistance: 'Distance',
	rowGainLoss: 'Elevation gain / loss',
	gainLoss: '{gain} / {loss}',
	rowDuration: 'Duration',
	durationRemoved: 'Removed',
	checkEndpoints: 'Start and end of every segment unchanged',
	checkTolerance: 'Every removed point within the tolerances',
	checkNotLarger: 'No more points than the original',
	passed: 'Passed',
	failed: 'Failed',
	warnDistanceChange:
		'The distance changes by {change}. Acknowledge to save anyway.',
	warnGainChange:
		'The elevation gain changes by {change}. Acknowledge to save anyway.',
	acknowledge: 'I have checked this',
	copyFailed: 'Could not copy; select the shortcode and copy it yourself',
	actionFailed:
		'The action could not be completed. Reload the page and try again.',
	acknowledgeLine: '{warning} {acknowledge}',
	checkResult: '{check}: {result}',
	warningsHeading: 'Warnings to acknowledge',
	replace: 'Replace the existing file of this name ({size}, saved {date})',
	fileNameEmpty: 'Enter a file name.',
	fileNameTooLong: 'The file name must be at most 200 characters.',
	fileNameBytes: 'The file name is too long for the server; shorten it.',
	fileNameExtension: 'The file name must end in .gpx.',
	fileNameCharacters:
		'Use only letters, digits, spaces and . _ ( ) -, starting with a letter or digit.',
	fileNameScript:
		'The file name must not contain a script extension such as .php before .gpx.',
	trackNameTooLong: 'The track name must be at most 200 characters.',
	trackNameCharacters: 'The track name must not contain tabs or line breaks.',
	toleranceRange: 'Each tolerance must be from 0.5 to 50 m.',
	saving: 'Saving…',
	saved: 'Saved {file} ({size}, {points} points). Shortcode:',
	copy: 'Copy shortcode',
	copied: 'Copied',
	saveFailed: 'The file could not be saved. Nothing was changed.',
	protected:
		'Protected: GPX files are always downloaded, and nothing else in the folder can be fetched.',
	unchecked: 'Not checked yet: upload a file first.',
	broken: 'Problem: the server could not serve a GPX file, so maps may not work.',
	notProtected: 'Not protected: {missing}.',
	missingDownload: 'files are not forced to download',
	missingType: 'files are not sent as GPX',
	missingNosniff: 'browsers may treat files as web pages',
	missingListing: 'the folder can be listed',
};

/**
 * A configuration as the server writes it.
 *
 * @param {Record<string, unknown>} [overrides] Top-level overrides.
 * @return {import('../../../plugin/assets/js/admin/upload-page.js').AdminConfig} Configuration.
 */
export function adminConfig( overrides = {} ) {
	return /** @type {import('../../../plugin/assets/js/admin/upload-page.js').AdminConfig} */ ( {
		restUrl: 'https://example.test/wp-json/sprocketry-routes/v1/tracks',
		filesUrl: 'https://example.test/wp-json/sprocketry-routes/v1/files',
		tolerances: { lateral: 8, elevation: 4 },
		nonce: 'nonce123',
		categories: [
			{
				slug: 'taiwan',
				name: 'GPX Cycling Taiwan',
				files: {
					'existing.gpx': {
						size: '2.0 KB',
						modified: '1 May 2026 10:00',
					},
				},
			},
			{ slug: 'e2e-uploads', name: 'E2E Uploads', files: {} },
		],
		limits: { maxBytes: 20971520, maxPoints: 200000 },
		tiles: {
			osm: {
				label: 'OpenStreetMap',
				url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
				attribution: 'OSM',
				maxZoom: 19,
			},
		},
		tile: 'osm',
		probe: {
			fileUrl: 'https://example.test/gpx/taiwan/existing.gpx',
			folderUrl: 'https://example.test/gpx/',
		},
		locale: 'en-AU',
		strings: ADMIN_STRINGS,
		...overrides,
	} );
}

const PAGE = `
<div class="wrap spr-routes-admin">
	<input type="file" id="spr-routes-file">
	<p class="spr-routes-admin__problem" role="alert" hidden></p>
	<div class="spr-routes-admin__options" hidden>
		<select id="spr-routes-category"></select>
		<input type="text" id="spr-routes-file-name"><span id="spr-routes-file-name-problem"></span>
		<input type="text" id="spr-routes-track-name"><span id="spr-routes-track-name-problem"></span>
		<input type="number" id="spr-routes-lateral"><input type="number" id="spr-routes-elevation">
		<span class="spr-routes-admin__tolerance-problem"></span>
		<input type="checkbox" id="spr-routes-remove-times" checked>
		<span class="spr-routes-admin__no-times" hidden></span>
	</div>
	<div class="spr-routes-admin__preview" hidden>
		<div class="spr-routes-admin__map"></div>
		<div class="spr-routes-admin__chart"></div>
		<table class="spr-routes-admin__comparison"><tbody></tbody></table>
		<ul class="spr-routes-admin__checks"></ul>
		<div class="spr-routes-admin__warnings"></div>
		<p class="spr-routes-admin__replace" hidden><input type="checkbox" id="spr-routes-replace"><label for="spr-routes-replace"></label></p>
		<button type="button" class="spr-routes-admin__save" disabled>Save to library</button>
		<div class="spr-routes-admin__result" role="status"></div>
	</div>
	<p class="spr-routes-admin__protection" role="status">Checking…</p>
	<button type="button" class="spr-routes-admin__copy" data-shortcode="[gpx-view category=&quot;GPX Cycling Taiwan&quot; gpx-file=&quot;existing.gpx&quot;]">Copy shortcode</button>
	<script type="application/json" class="spr-routes-admin__config"></script>
</div>`;

/**
 * Builds the admin page and adds it to the document.
 *
 * @param {object|string|null} configuration Configuration, raw JSON text, or null for no configuration block.
 * @return {HTMLElement} The page root.
 */
export function adminRoot( configuration ) {
	const parsed = new DOMParser().parseFromString( PAGE, 'text/html' );
	const root = /** @type {HTMLElement} */ (
		document.importNode(
			/** @type {Element} */ (
				parsed.querySelector( '.spr-routes-admin' )
			),
			true
		)
	);
	const script = /** @type {HTMLElement} */ (
		root.querySelector( 'script' )
	);

	if ( configuration === null ) {
		script.remove();
	} else {
		script.textContent =
			typeof configuration === 'string'
				? configuration
				: JSON.stringify( configuration );
	}

	document.body.append( root );

	return root;
}
