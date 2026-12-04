/**
 * End-to-end tests for the Trip overview map.
 *
 * Numbers in test names refer to the acceptance criteria in
 * docs/features/trip-overview.md (section 6). The posts come from
 * tests/e2e/blueprint.json: "trip" shows the E2E Trip category's overview
 * above a single map of ride 2, "trip-two" shows the overview beside the
 * Kenting Loop, and the trip-ride-* posts are the rides' own posts (one
 * public, one draft, one password-protected and a later summary).
 */

import { TILE_HOSTS, expect, openPost, test } from './helpers/fixtures.js';
import { TEST_USERS, expectNoPhpErrors, logIn } from './helpers/wordpress.js';

const OVERVIEW = '.spr-routes-overview';
const SINGLE = '.spr-routes-viewer:not(.spr-routes-overview)';
const RIDES = [
	'2026-04-23_a_West_Coast',
	'2026-04-23_b_South_Cape',
	'2026-04-24_East_Coast',
	'2026-04-25_Broken',
];

/**
 * Locates the parts of a Trip overview.
 *
 * @param {import('@playwright/test').Page} page Browser page.
 */
function overview( page ) {
	const root = page.locator( OVERVIEW );

	return {
		root,
		lines: root.locator( 'path.spr-routes-overview-line' ),
		labels: root.locator( '.spr-routes-ride-label' ),
		rows: root.locator( '.spr-routes-overview__ride' ),
		ride: ( /** @type {number} */ index ) =>
			root.locator( '.spr-routes-overview__pick' ).nth( index ),
		all: root.getByRole( 'button', { name: 'All rides' } ),
		totals: root.locator( '.spr-routes-overview__totals' ),
		figures: root.locator( '.spr-routes-overview__figures' ),
		picked: root.locator( '.spr-routes-overview__picked' ),
		chart: root.getByRole( 'slider' ),
		dot: root.locator( 'path.spr-routes-position' ),
		map: root.locator( '.spr-routes-viewer__map' ),
		status: root.locator( '.spr-routes-overview__rides [role="status"]' ),
		stat: ( /** @type {string} */ key ) =>
			root.locator( `[data-stat="${ key }"]` ),
	};
}

/**
 * Collects errors from the browser console and the page.
 *
 * @param {import('@playwright/test').Page} page Browser page.
 * @return {string[]} The errors, filled in as they happen.
 */
function consoleErrors( page ) {
	/** @type {string[]} */
	const errors = [];

	page.on( 'pageerror', ( error ) => errors.push( error.message ) );
	page.on( 'console', ( message ) => {
		if ( message.type() === 'error' ) {
			errors.push( message.text() );
		}
	} );

	return errors;
}

/**
 * Moves the mouse to the middle of a chart.
 *
 * @param {import('@playwright/test').Page}    page  Browser page.
 * @param {import('@playwright/test').Locator} chart Chart slider.
 * @return {Promise<void>} Resolves after the move.
 */
async function hoverChart( page, chart ) {
	await chart.scrollIntoViewIfNeeded();
	const box = await chart.boundingBox();

	expect( box ).not.toBeNull();

	if ( box ) {
		await page.mouse.move( box.x + box.width / 2, box.y + box.height / 2 );
	}
}

test.describe( 'the whole trip', () => {
	test( 'every ride is on the map in its own colour and numbered, with the list and totals (criteria 1–3, 13, 16)', async ( {
		page,
	} ) => {
		const errors = consoleErrors( page );

		await openPost( page, 'trip' );
		const trip = overview( page );

		await expect( trip.root ).toHaveClass( /spr-routes-viewer--ready/ );
		await expect( trip.lines ).toHaveCount( 3 );
		await expect( trip.lines.nth( 0 ) ).toHaveClass( /spr-routes-ride--1/ );
		await expect( trip.lines.nth( 2 ) ).toHaveClass( /spr-routes-ride--3/ );
		// Each line takes its colour from the palette, not from the settings.
		const colours = await trip.lines.evaluateAll( ( paths ) =>
			paths.map( ( path ) => window.getComputedStyle( path ).stroke )
		);
		expect( new Set( colours ).size ).toBe( 3 );
		expect( colours ).not.toContain( 'rgb(139, 0, 139)' );
		await expect( trip.labels ).toHaveText( [ '1', '2', '3' ] );

		await expect(
			trip.rows.locator( '.spr-routes-overview__name' )
		).toHaveText( RIDES );
		await expect( trip.figures ).toHaveText( [
			'17.6 km · +71 m',
			'11.7 km · +155 m',
			'13.4 km · +112 m',
			'Route not available',
		] );
		await expect( trip.totals ).toHaveText(
			'Rides: 3 · Distance: 42.8 km · Climbing: 338 m'
		);
		// No chart until a ride is picked (Q3).
		await expect( trip.picked ).toBeHidden();
		await expect(
			trip.root.getByText( 'Choose a ride to see its elevation profile.' )
		).toBeVisible();
		await expect( trip.all ).toBeHidden();
		// Readers don't see why a file can't be read.
		await expect( trip.root.locator( '.spr-routes-notice' ) ).toHaveCount(
			0
		);
		expect( errors ).toEqual( [] );
	} );

	test( 'each ride links to its oldest public post, never to drafts, protected posts or the overview itself (criterion 9)', async ( {
		page,
	} ) => {
		await openPost( page, 'trip' );
		const trip = overview( page );
		const posts = trip.root.locator( '.spr-routes-overview__post' );

		// Ride 1: the password-protected post is older, but only the public one is linked.
		await expect(
			trip.rows.nth( 0 ).locator( '.spr-routes-overview__post' )
		).toHaveAttribute( 'href', /trip-ride-a\/$/ );
		// Ride 2: its only other post is a draft, and the overview's own post isn't linked.
		await expect(
			trip.rows.nth( 1 ).locator( '.spr-routes-overview__post' )
		).toHaveCount( 0 );
		// Ride 3: the older of its two posts.
		await expect(
			trip.rows.nth( 2 ).locator( '.spr-routes-overview__post' )
		).toHaveAttribute( 'href', /trip-ride-c\/$/ );
		await expect( posts ).toHaveCount( 2 );
		expect( await trip.root.textContent() ).not.toMatch(
			/secret|draft|Best of the trip/i
		);
	} );

	test( 'editors see why a ride is not available (criteria 13, 11)', async ( {
		page,
	} ) => {
		await logIn( page, TEST_USERS.editor );
		await openPost( page, 'trip' );
		await expectNoPhpErrors( page );

		await expect(
			overview( page ).root.locator( '.spr-routes-notice' )
		).toContainText(
			'The GPX file of 2026-04-25_Broken could not be read:'
		);

		// A colour on an overview changes nothing and is explained.
		await openPost( page, 'trip-two' );
		await expect(
			overview( page ).root.locator( '.spr-routes-notice', {
				hasText: 'The color attribute',
			} )
		).toContainText(
			'The color attribute has no effect on a trip overview'
		);
	} );

	test( 'without JavaScript readers get each ride’s name, download link and post link (criterion 10)', async ( {
		browser,
	} ) => {
		const context = await browser.newContext( {
			javaScriptEnabled: false,
		} );
		const page = await context.newPage();

		await page.goto( '/?name=trip' );
		const root = page.locator( OVERVIEW );

		await expect( root.locator( '.spr-routes-overview__name' ) ).toHaveText(
			RIDES
		);
		await expect(
			root.getByRole( 'link', { name: 'Download GPX' } )
		).toHaveCount( 4 );
		await expect(
			root.getByRole( 'link', { name: 'West coast' } )
		).toBeVisible();
		await expect( root.locator( '.spr-routes-viewer__map' ) ).toBeHidden();
		await context.close();
	} );
} );

test.describe( 'picking a ride', () => {
	test( 'picking from the list shows the ride’s chart and statistics, and All rides goes back (criteria 5–8)', async ( {
		page,
	} ) => {
		const errors = consoleErrors( page );

		await openPost( page, 'trip' );
		const address = page.url();
		const trip = overview( page );

		await trip.ride( 1 ).click();

		await expect( trip.ride( 1 ) ).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		await expect( trip.status ).toHaveText(
			'Showing ride 2: 2026-04-23_b_South_Cape.'
		);
		await expect( trip.picked ).toBeVisible();
		await expect(
			trip.picked.locator( '.spr-routes-viewer__title' )
		).toHaveText( '2026-04-23_b_South_Cape' );
		await expect( trip.stat( 'distance' ) ).toHaveText( '11.7 km' );
		await expect( trip.stat( 'gain' ) ).toHaveText( '155 m' );
		// The others are drawn fainter; the picked ride is drawn in full,
		// with distance markers and arrows on it only.
		await expect( trip.map ).toHaveClass(
			/spr-routes-overview__map--picked/
		);
		await expect( trip.lines ).toHaveCount( 2 );
		await expect( trip.labels ).toHaveCount( 3 );
		await expect(
			trip.root.locator( '.spr-routes-distance' )
		).not.toHaveCount( 0 );

		// The chart works as on a single map.
		await hoverChart( page, trip.chart );
		await expect( trip.dot ).toHaveCount( 1 );

		await trip.all.click();
		await expect( trip.picked ).toBeHidden();
		await expect( trip.all ).toBeHidden();
		await expect( trip.lines ).toHaveCount( 3 );
		await expect( trip.root.locator( '.spr-routes-distance' ) ).toHaveCount(
			0
		);
		await expect( trip.ride( 1 ) ).toBeFocused();
		await expect( trip.status ).toHaveText( 'Showing all rides.' );
		expect( page.url() ).toBe( address );
		expect( errors ).toEqual( [] );
	} );

	test( 'a ride can be picked on the map, switched, picked again to go back, and left with Escape (criteria 5, 7, 8)', async ( {
		page,
	} ) => {
		await openPost( page, 'trip' );
		const address = page.url();
		const trip = overview( page );

		// A ride's number on the map picks it.
		await trip.labels.nth( 0 ).click();
		await expect( trip.ride( 0 ) ).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		await expect( trip.stat( 'distance' ) ).toHaveText( '17.6 km' );

		// Another ride switches straight to it.
		await trip.ride( 2 ).click();
		await expect( trip.ride( 0 ) ).toHaveAttribute(
			'aria-pressed',
			'false'
		);
		await expect( trip.ride( 2 ) ).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		await expect( trip.stat( 'distance' ) ).toHaveText( '13.4 km' );
		await expect( trip.chart ).toHaveCount( 1 );

		// Picking it again goes back to the whole trip.
		await trip.ride( 2 ).click();
		await expect( trip.picked ).toBeHidden();

		// The keyboard alone: Enter picks, Escape goes back.
		await trip.ride( 0 ).focus();
		await page.keyboard.press( 'Enter' );
		await expect( trip.picked ).toBeVisible();
		await page.keyboard.press( 'Escape' );
		await expect( trip.picked ).toBeHidden();
		await expect( trip.ride( 0 ) ).toBeFocused();

		// Reloading shows the whole trip; the address never changed.
		expect( page.url() ).toBe( address );
		await page.reload();
		await expect( overview( page ).picked ).toBeHidden();
	} );

	test( 'the km / mi button switches the list, the totals and the picked ride (criterion 6)', async ( {
		page,
	} ) => {
		await openPost( page, 'trip' );
		const trip = overview( page );

		await trip.ride( 1 ).click();
		await trip.root.getByRole( 'button', { name: /^km \/ mi/ } ).click();

		await expect( trip.figures.nth( 1 ) ).toHaveText(
			/^7\.3 mi · \+\d+ ft$/
		);
		await expect( trip.totals ).toContainText( 'mi' );
		await expect( trip.stat( 'distance' ) ).toHaveText( '7.3 mi' );
		// The single map on the same page keeps its own units.
		await expect(
			page.locator( SINGLE ).locator( '[data-stat="distance"]' )
		).toHaveText( '11.7 km' );
	} );
} );

test.describe( 'beside other maps', () => {
	test( 'an overview and a single map on one page work independently (criterion 14)', async ( {
		page,
	} ) => {
		await openPost( page, 'trip-two' );
		const trip = overview( page );
		const single = page.locator( SINGLE );

		// The overview's own map height applies.
		await expect( trip.map ).toHaveCSS( 'height', '300px' );

		await trip.ride( 2 ).click();
		await hoverChart( page, single.getByRole( 'slider' ) );
		await expect(
			single.locator( 'path.spr-routes-position' )
		).toHaveCount( 1 );
		await expect( trip.dot ).toHaveCount( 0 );
		await expect( trip.stat( 'distance' ) ).toHaveText( '13.4 km' );

		await hoverChart( page, trip.chart );
		await expect( trip.dot ).toHaveCount( 1 );
		await expect( single.locator( '[data-stat="distance"]' ) ).toHaveText(
			'42.8 km'
		);
	} );

	test( 'tiles failing doesn’t stop the overview, the list or the charts (criterion 15)', async ( {
		page,
	} ) => {
		await page.route( TILE_HOSTS, ( route ) => route.abort() );

		await openPost( page, 'trip' );
		const trip = overview( page );

		await expect( trip.lines ).toHaveCount( 3 );
		await expect( trip.totals ).toHaveText(
			'Rides: 3 · Distance: 42.8 km · Climbing: 338 m'
		);
		await trip.ride( 0 ).click();
		await expect( trip.chart ).toBeVisible();
	} );
} );

test.describe( 'layout (criterion 4)', () => {
	test( 'the list is beside the map in a wide space', async ( { page } ) => {
		await openPost( page, 'trip' );
		const trip = overview( page );

		await trip.root
			.getByRole( 'button', { name: 'Show map full screen' } )
			.click();
		await expect( trip.root ).toHaveClass(
			/spr-routes-viewer--fullscreen/
		);

		const map = await trip.map.boundingBox();
		const list = await trip.root
			.locator( '.spr-routes-overview__rides' )
			.boundingBox();

		expect( map && list && list.x >= map.x + map.width - 1 ).toBe( true );
	} );

	test( 'the list is below the map on a phone', async ( { page } ) => {
		await page.setViewportSize( { width: 390, height: 844 } );
		await openPost( page, 'trip' );
		const trip = overview( page );

		const map = await trip.map.boundingBox();
		const list = await trip.root
			.locator( '.spr-routes-overview__rides' )
			.boundingBox();

		expect( map && list && list.y >= map.y + map.height - 1 ).toBe( true );
		// Every control is still reachable.
		await trip.ride( 1 ).click();
		await expect( trip.chart ).toBeVisible();
	} );
} );

test.describe( 'list mode posts', () => {
	test( 'an existing list-mode post now shows the trip overview, and works without a ride readable server-side (criterion 13)', async ( {
		page,
	} ) => {
		await openPost( page, 'list-mode' );
		const trip = overview( page );

		await expect(
			trip.rows.locator( '.spr-routes-overview__name' )
		).toHaveText( [ 'broken', 'glitch', 'no-elevation', 'two-segments' ] );
		await expect( trip.figures.nth( 0 ) ).toHaveText(
			'Route not available'
		);
		await expect( trip.root.locator( '.spr-routes-notice' ) ).toHaveCount(
			0
		);
		await expect(
			trip.rows.nth( 0 ).locator( '.spr-routes-overview__download' )
		).toHaveAttribute( 'download', 'broken.gpx' );
	} );
} );

test.describe( 'GPX Files page (criterion 12)', () => {
	test( 'Copy overview shortcode copies only the category', async ( {
		page,
		context,
	} ) => {
		await context.grantPermissions( [
			'clipboard-read',
			'clipboard-write',
		] );
		await logIn( page, TEST_USERS.editor );
		await page.goto( '/wp-admin/admin.php?page=sprocketry-routes-files' );

		const button = page.getByRole( 'button', {
			name: 'Copy overview shortcode',
		} );
		await expect( button.first() ).toBeVisible();

		const trip = page.locator(
			'button[aria-describedby="spr-routes-category-e2e-trip"]'
		);
		await trip.click();
		await expect( trip ).toHaveText( 'Copied' );
		expect(
			await page.evaluate( () => navigator.clipboard.readText() )
		).toBe( '[gpx-view category="E2E Trip"]' );
	} );
} );
