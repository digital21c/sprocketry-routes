/**
 * Unit tests for admin/check-page.js: file checks, re-sorting, filtering and
 * the summary on the shortcode check page.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { initCheckPage } from '../../../../plugin/assets/js/admin/check-page.js';
import { gpxTrack } from '../../helpers/gpx.js';
import { STRINGS } from '../../helpers/viewer.js';

const NOW = Date.UTC( 2026, 11, 2 );

/** Strings as the server sends them. */
const PAGE_STRINGS = {
	...STRINGS,
	severityError: 'Error',
	severityWarning: 'Warning',
	severityData: 'Data',
	severityNote: 'Note',
	noProblems: 'No problems',
	summaryTotals: 'Posts checked: {posts}. Maps: {maps}.',
	summaryCounts:
		'Errors: {errors}. Warnings: {warnings}. Data problems: {data}.',
	summaryNone: 'No problems found.',
	summaryNotes: 'Notes: {notes}.',
	checkingFiles: 'Checking the contents of the GPX files ({count})…',
	filesChecked: 'The contents of every GPX file used have been checked.',
};

const GOOD = gpxTrack( [
	[
		{ lat: 21.95, lon: 120.79, ele: 10, time: '2026-04-23T00:00:00Z' },
		{ lat: 21.951, lon: 120.79, ele: 12, time: '2026-04-23T00:00:30Z' },
	],
] );

const GLITCH = gpxTrack( [
	[
		{ lat: 21.95, lon: 120.79, ele: 10, time: '2026-04-23T00:00:00Z' },
		{ lat: 21.96, lon: 120.79, ele: 20000, time: '2026-04-23T00:00:05Z' },
	],
] );

/**
 * One map row as the server writes it.
 *
 * @param {string}   title    Post title.
 * @param {number}   rank     Server rank.
 * @param {string}   [file]   File URL.
 * @param {string[]} [server] Server problem items (HTML).
 * @return {string} HTML.
 */
function row( title, rank, file, server = [] ) {
	const problems =
		server.length > 0
			? server.join( '' )
			: '<li class="spr-routes-check__none">No problems</li>';

	return (
		`<tr class="spr-routes-check__map" data-rank="${ rank }"` +
		( file ? ` data-file="${ file }"` : '' ) +
		( server.length > 0 ? '' : ' hidden' ) +
		`><th scope="row">${ title }</th><td><code>[gpx-view]</code></td>` +
		`<td><ul class="spr-routes-check__problems">${ problems }</ul></td></tr>`
	);
}

/**
 * Builds the page as the server writes it.
 *
 * @param {Object}  [options]        Options.
 * @param {boolean} [options.config] Whether to include the JSON block.
 * @return {HTMLElement} Page root.
 */
function page( { config = true } = {} ) {
	const warning =
		'<li class="spr-routes-check__problem spr-routes-check__problem--warning" data-severity="warning"><strong>Warning:</strong> width</li>';
	const note =
		'<li class="spr-routes-check__problem spr-routes-check__problem--note" data-severity="note"><strong>Note:</strong> bare</li>';

	const html =
		'<div class="spr-routes-check">' +
		'<p class="spr-routes-check__summary" role="status">server summary</p>' +
		'<p class="spr-routes-check__toggle" hidden><input type="checkbox" id="spr-routes-check-all"><label for="spr-routes-check-all">Show</label></p>' +
		'<p class="spr-routes-check__files" role="status">unchecked</p>' +
		'<table class="spr-routes-check__table"><thead><tr><th>Post</th></tr></thead>' +
		`<tbody class="spr-routes-check__post" data-rank="3">${ row(
			'Warned',
			3,
			'https://example.test/good.gpx',
			[ warning ]
		) }</tbody>` +
		`<tbody class="spr-routes-check__post" data-rank="1">${ row(
			'Bare',
			1,
			undefined,
			[ note ]
		) }</tbody>` +
		`<tbody class="spr-routes-check__post" data-rank="0">${ row(
			'Glitchy A',
			0,
			'https://example.test/glitch.gpx'
		) }${ row(
			'Glitchy B',
			0,
			'https://example.test/glitch.gpx'
		) }</tbody>` +
		`<tbody class="spr-routes-check__post" data-rank="0">${ row(
			'Broken',
			0,
			'https://example.test/broken.gpx'
		) }</tbody>` +
		`<tbody class="spr-routes-check__post" data-rank="0">${ row(
			'Clean',
			0,
			'https://example.test/good.gpx'
		) }</tbody>` +
		'</table>' +
		( config
			? `<script type="application/json" class="spr-routes-check__config">${ JSON.stringify(
					{ locale: 'en-AU', strings: { ...PAGE_STRINGS, bad: 5 } }
				) }</script>`
			: '' ) +
		'</div>';

	// Parsed as a separate document, as the server's HTML would be.
	return /** @type {HTMLElement} */ (
		document.importNode(
			new DOMParser().parseFromString( html, 'text/html' ).body
				.firstElementChild ?? document.createElement( 'div' ),
			true
		)
	);
}

/**
 * Loads the test files by URL.
 *
 * @param {string} url File URL.
 * @return {Promise<string>} Contents.
 */
async function files( url ) {
	if ( url.endsWith( 'missing.gpx' ) ) {
		throw new Error( 'the file could not be downloaded (HTTP 404)' );
	}

	if ( url.endsWith( 'glitch.gpx' ) ) {
		return GLITCH;
	}

	return url.endsWith( 'broken.gpx' ) ? '<gpx><trk>' : GOOD;
}

/**
 * Titles of the visible rows, in order.
 *
 * @param {HTMLElement} root Page root.
 * @return {string[]} Titles.
 */
function visibleTitles( root ) {
	return [ ...root.querySelectorAll( 'tr.spr-routes-check__map' ) ]
		.filter(
			( element ) => ! ( /** @type {HTMLElement} */ ( element ).hidden )
		)
		.map( ( element ) => element.querySelector( 'th' )?.textContent ?? '' );
}

afterEach( () => {
	vi.unstubAllGlobals();
} );

describe( 'initCheckPage', () => {
	it( 'checks each file once and adds its problems to every map using it (criterion 9)', async () => {
		const root = page();
		const load = vi.fn( files );

		await initCheckPage( root, { fetchText: load, now: () => NOW } );

		expect( load ).toHaveBeenCalledTimes( 3 );

		const glitchy = [ ...root.querySelectorAll( 'tr' ) ].filter( ( tr ) =>
			tr.querySelector( 'th' )?.textContent?.startsWith( 'Glitchy' )
		);

		for ( const tr of glitchy ) {
			expect(
				[ ...tr.querySelectorAll( 'li' ) ].map(
					( li ) => li.textContent
				)
			).toEqual( [
				'Data: Implausible elevation at 1.1 km.',
				'Data: Implausible speed of 801 km/h at 1.1 km (possible GPS glitch).',
			] );
			expect( tr.querySelector( '.spr-routes-check__none' ) ).toBeNull();
		}
	} );

	it( "writes warning numbers in the site's format, as maps do (SR-37)", async () => {
		const root = page();
		const config = root.querySelector( '.spr-routes-check__config' );

		if ( config ) {
			config.textContent = JSON.stringify( {
				locale: 'de-DE',
				strings: PAGE_STRINGS,
			} );
		}

		await initCheckPage( root, {
			fetchText: vi.fn( files ),
			now: () => NOW,
		} );

		const glitchy = [ ...root.querySelectorAll( 'tr' ) ].find( ( tr ) =>
			tr.querySelector( 'th' )?.textContent?.startsWith( 'Glitchy' )
		);

		expect( glitchy?.querySelector( 'li' )?.textContent ).toBe(
			'Data: Implausible elevation at 1,1 km.'
		);
	} );

	it( 'reports unreadable and missing files as errors (criterion 6)', async () => {
		const root = page();
		const broken = root.querySelector( 'tr[data-file$="broken.gpx"]' );

		broken?.setAttribute( 'data-file', 'https://example.test/missing.gpx' );
		await initCheckPage( root, { fetchText: files, now: () => NOW } );

		expect(
			broken?.querySelector( 'li[data-severity="error"]' )?.textContent
		).toBe(
			'Error: The GPX file could not be read: the file could not be downloaded (HTTP 404)'
		);
	} );

	it( 're-sorts posts worst first and shows only maps with problems (criteria 11, 12)', async () => {
		const root = page();

		await initCheckPage( root, { fetchText: files, now: () => NOW } );

		expect( visibleTitles( root ) ).toEqual( [
			'Broken',
			'Warned',
			'Glitchy A',
			'Glitchy B',
			'Bare',
		] );

		const toggle = /** @type {HTMLElement} */ (
			root.querySelector( '.spr-routes-check__toggle' )
		);
		const showAll = /** @type {HTMLInputElement} */ (
			root.querySelector( '#spr-routes-check-all' )
		);

		expect( toggle.hidden ).toBe( false );

		showAll.checked = true;
		showAll.dispatchEvent( new Event( 'change' ) );
		expect( visibleTitles( root ) ).toContain( 'Clean' );

		showAll.checked = false;
		showAll.dispatchEvent( new Event( 'change' ) );
		expect( visibleTitles( root ) ).not.toContain( 'Clean' );
	} );

	it( 'updates the summary and the file status (criterion 10)', async () => {
		const root = page();
		const status = root.querySelector( '.spr-routes-check__files' );
		const done = initCheckPage( root, {
			fetchText: files,
			now: () => NOW,
		} );

		expect( status?.textContent ).toBe(
			'Checking the contents of the GPX files (3)…'
		);
		await done;

		expect(
			root.querySelector( '.spr-routes-check__summary' )?.textContent
		).toBe(
			'Posts checked: 5. Maps: 6. Errors: 1. Warnings: 1. Data problems: 4. Notes: 1.'
		);
		expect( status?.textContent ).toBe(
			'The contents of every GPX file used have been checked.'
		);
	} );

	it( 'says when nothing is wrong', async () => {
		const root = page();

		for ( const item of root.querySelectorAll(
			'li.spr-routes-check__problem'
		) ) {
			item.remove();
		}
		root.querySelector( 'tr[data-file$="broken.gpx"]' )?.remove();
		root.querySelectorAll( 'tr[data-file$="glitch.gpx"]' ).forEach(
			( tr ) => tr.remove()
		);

		await initCheckPage( root, { fetchText: files, now: () => NOW } );

		expect(
			root.querySelector( '.spr-routes-check__summary' )?.textContent
		).toBe( 'Posts checked: 5. Maps: 3. No problems found.' );
	} );

	it( 'uses the browser to fetch files by default', async () => {
		const fetch = vi.fn( async ( /** @type {string} */ url ) => ( {
			ok: ! url.endsWith( 'broken.gpx' ),
			status: 404,
			text: async () => GOOD,
		} ) );

		vi.stubGlobal( 'fetch', fetch );

		const root = page();

		await initCheckPage( root );

		expect( fetch ).toHaveBeenCalledWith( 'https://example.test/good.gpx', {
			credentials: 'same-origin',
			signal: expect.any( AbortSignal ),
		} );
		expect(
			root.querySelector( 'tr[data-file$="broken.gpx"] li' )?.textContent
		).toContain( 'HTTP 404' );
	} );

	it( 'copes with a missing configuration, a non-Error failure and a page without maps', async () => {
		const root = page( { config: false } );

		await initCheckPage( root, {
			fetchText: async () => {
				// A rejection that is not an Error.
				throw 'offline';
			},
			now: () => NOW,
		} );

		expect(
			root.querySelector(
				'tr[data-file$="good.gpx"] li[data-severity="error"]'
			)?.textContent
		).toBe( 'error: offline' );

		const empty = document.createElement( 'div' );

		await expect( initCheckPage( empty ) ).resolves.toBeUndefined();
	} );

	it( 'copes with a damaged page: bad configuration, missing parts and empty file addresses', async () => {
		const html =
			'<div class="spr-routes-check">' +
			'<table class="spr-routes-check__table">' +
			'<tbody class="spr-routes-check__post"><tr class="spr-routes-check__map" data-file="https://example.test/glitch.gpx"><th>No list</th></tr>' +
			'<tr class="spr-routes-check__map" data-file=""><th>Empty address</th><td><ul class="spr-routes-check__problems"></ul></td></tr></tbody>' +
			'</table>' +
			'<script type="application/json" class="spr-routes-check__config">{not json</script>' +
			'</div>';
		const root = /** @type {HTMLElement} */ (
			document.importNode(
				new DOMParser().parseFromString( html, 'text/html' ).body
					.firstElementChild ?? document.createElement( 'div' ),
				true
			)
		);
		const load = vi.fn( files );

		await initCheckPage( root, { fetchText: load, now: () => NOW } );

		expect( load ).toHaveBeenCalledTimes( 1 );
		expect( root.querySelectorAll( 'li' ) ).toHaveLength( 0 );
		expect(
			/** @type {HTMLElement} */ ( root.querySelector( 'tbody' ) ).dataset
				.rank
		).toBe( '0' );
	} );

	it( 'reads a configuration without text', async () => {
		const root = page();
		const config = root.querySelector( '.spr-routes-check__config' );

		if ( config ) {
			config.textContent = '{}';
		}

		await initCheckPage( root, { fetchText: files, now: () => NOW } );

		expect(
			root.querySelector( '.spr-routes-check__files' )?.textContent
		).toBe( '' );
	} );
} );
