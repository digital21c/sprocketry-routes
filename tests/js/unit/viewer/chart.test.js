/**
 * Unit tests for viewer/chart.js.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { createFormatter } from '../../../../plugin/assets/js/lib/format.js';
import {
	adaptiveBands,
	computeGradients,
} from '../../../../plugin/assets/js/lib/gradient.js';
import { buildProfile } from '../../../../plugin/assets/js/lib/profile.js';
import { createChart } from '../../../../plugin/assets/js/viewer/chart.js';
import { STRINGS, config } from '../../helpers/viewer.js';

/**
 * A straight 10 km ride north, climbing from 0 m to 100 m.
 *
 * @param {number}                         count    Number of points.
 * @param {(index: number) => number|null} [ele]    Elevation for each point.
 * @param {number}                         [metres] Length of the ride.
 * @return {import('../../../../plugin/assets/js/lib/profile.js').Profile} Profile.
 */
function profile( count = 11, ele = ( i ) => i * 10, metres = 10000 ) {
	const segment = Array.from( { length: count }, ( _, i ) => ( {
		lat: ( ( i * metres ) / ( count - 1 ) / 6371008.8 ) * ( 180 / Math.PI ),
		lon: 0,
		ele: ele( i ),
		time: null,
	} ) );

	return buildProfile( {
		name: '',
		segments: [ segment ],
		waypoints: [],
		emptySegments: 0,
	} );
}

/**
 * Options for drawing a test chart.
 *
 * @typedef {Object} DrawOptions
 * @property {import('../../../../plugin/assets/js/lib/profile.js').Profile} [profile]          Profile.
 * @property {import('../../../../plugin/assets/js/lib/profile.js').Profile} [background]       Profile drawn behind (the upload preview's original).
 * @property {Record<string, string>}                                        [settings]         Settings overrides.
 * @property {Record<string, string>}                                        [strings]          Strings.
 * @property {boolean}                                                       [gradients]        Pass the profile's gradients and bands.
 * @property {boolean}                                                       [showGradient]     Start with gradient display on.
 * @property {() => void}                                                    [onGradientToggle] Toggle handler.
 * @property {string}                                                        [summaryId]        Id of the text summary.
 */

/**
 * A profile's gradients and the bands fitted to it.
 *
 * @param {import('../../../../plugin/assets/js/lib/profile.js').Profile} source Profile.
 * @return {{gradients: import('../../../../plugin/assets/js/lib/gradient.js').Gradients, bands: import('../../../../plugin/assets/js/lib/gradient.js').BandScale}} Gradients and bands.
 */
function gradientsFor( source ) {
	const gradients = computeGradients( source.points );

	return { gradients, bands: adaptiveBands( gradients.sections ) };
}

/**
 * Draws a chart into a fresh host.
 *
 * @param {DrawOptions} [options] Options.
 * @return {{host: HTMLElement, chart: ReturnType<typeof createChart>, onPosition: ReturnType<typeof vi.fn>}} Chart and spies.
 */
function draw( options = {} ) {
	const settings = config( {}, options.settings ?? {} ).settings;
	const host = document.createElement( 'div' );
	const onPosition = vi.fn();

	document.body.append( host );

	const chart = createChart( host, {
		profile: options.profile ?? profile(),
		settings,
		formatter: createFormatter( {
			locale: 'en-AU',
			distanceUnit: settings.distanceUnit,
			elevationUnit: settings.elevationUnit,
			durationText: STRINGS.duration,
			notAvailable: '—',
		} ),
		strings: options.strings ?? STRINGS,
		onPosition,
		...( options.background ? { background: options.background } : {} ),
		...( options.gradients
			? gradientsFor( options.profile ?? profile() )
			: {} ),
		...( options.showGradient ? { showGradient: true } : {} ),
		...( options.onGradientToggle
			? { onGradientToggle: options.onGradientToggle }
			: {} ),
		...( options.summaryId ? { summaryId: options.summaryId } : {} ),
	} );

	return { host, chart, onPosition };
}

/**
 * Gives the chart's SVG a layout box, which jsdom does not compute.
 *
 * @param {HTMLElement} host     Chart host.
 * @param {number}      width    Rendered width in pixels.
 * @param {number}      [height] Rendered height in pixels; by default the drawing's own shape.
 */
function layout( host, width, height = width * 0.375 ) {
	const svg = /** @type {SVGElement} */ ( host.querySelector( 'svg' ) );

	vi.spyOn( svg, 'getBoundingClientRect' ).mockReturnValue(
		/** @type {DOMRect} */ ( {
			left: 100,
			top: 0,
			width,
			height,
			right: 100 + width,
			bottom: 0,
			x: 100,
			y: 0,
			toJSON: () => ( {} ),
		} )
	);
}

/**
 * Presses a key on the chart.
 *
 * @param {HTMLElement} surface Chart surface.
 * @param {string}      key     Key name.
 * @return {KeyboardEvent} The event.
 */
function press( surface, key ) {
	const event = new KeyboardEvent( 'keydown', { key, cancelable: true } );
	surface.dispatchEvent( event );

	return event;
}

afterEach( () => {
	document.body.replaceChildren();
} );

describe( 'createChart', () => {
	it( 'is an accessible slider over the route distance', () => {
		const { chart } = draw();

		expect( chart.surface.getAttribute( 'role' ) ).toBe( 'slider' );
		expect( chart.surface.tabIndex ).toBe( 0 );
		expect( chart.surface.getAttribute( 'aria-label' ) ).toBe(
			STRINGS.chartLabel
		);
		expect( chart.surface.getAttribute( 'aria-valuemin' ) ).toBe( '0' );
		expect( chart.surface.getAttribute( 'aria-valuemax' ) ).toBe( '10' );
		expect(
			chart.surface.querySelector( 'svg' )?.getAttribute( 'aria-hidden' )
		).toBe( 'true' );
	} );

	it( 'draws axes with unit titles, ticks and the profile', () => {
		const { host } = draw();
		const titles = [
			...host.querySelectorAll( '.spr-routes-chart__title' ),
		].map( ( t ) => t.textContent );

		expect( titles ).toEqual( [ 'Distance (km)', 'Elevation (m)' ] );
		expect(
			host.querySelectorAll( '.spr-routes-chart__tick--x' ).length
		).toBeGreaterThanOrEqual( 2 );
		expect(
			host.querySelectorAll( '.spr-routes-chart__tick--y' ).length
		).toBeGreaterThanOrEqual( 2 );
		expect(
			host.querySelector( '.spr-routes-chart__line' )?.getAttribute( 'd' )
		).toMatch( /^M[\d.]+,[\d.]+(L[\d.]+,[\d.]+)+$/ );
		expect(
			host.querySelector( '.spr-routes-chart__area' )?.getAttribute( 'd' )
		).toMatch( /Z$/ );
	} );

	it( 'uses miles and feet when chosen', () => {
		const { host, chart } = draw( {
			settings: { distanceUnit: 'mi', elevationUnit: 'ft' },
		} );
		const titles = [
			...host.querySelectorAll( '.spr-routes-chart__title' ),
		].map( ( t ) => t.textContent );

		expect( titles ).toEqual( [ 'Distance (mi)', 'Elevation (ft)' ] );
		expect( chart.surface.getAttribute( 'aria-valuemax' ) ).toBe( '6.21' );
	} );

	it( 'draws at most 1,000 points for large files', () => {
		const { host } = draw( { profile: profile( 5000 ) } );
		const segments = (
			host
				.querySelector( '.spr-routes-chart__line' )
				?.getAttribute( 'd' ) ?? ''
		).split( 'L' ).length;

		expect( segments ).toBeLessThanOrEqual( 1000 );
	} );

	it( 'moves to the point under the pointer and reports it', () => {
		const { host, chart, onPosition } = draw();
		layout( host, 320 );

		// The plot spans SVG x 58–626; half of a 320 px box is SVG x 342, i.e. 5 km.
		chart.surface.dispatchEvent(
			new MouseEvent( 'pointermove', { clientX: 100 + 171 } )
		);

		expect( onPosition ).toHaveBeenLastCalledWith( 5 );
		expect( chart.surface.getAttribute( 'aria-valuenow' ) ).toBe( '5' );
		expect( chart.surface.getAttribute( 'aria-valuetext' ) ).toBe(
			'5.0 km · 50 m'
		);
		expect(
			host.querySelector( '.spr-routes-chart__readout' )?.textContent
		).toBe( '5.0 km · 50 m' );
		expect(
			host
				.querySelector( '.spr-routes-chart__position' )
				?.getAttribute( 'visibility' )
		).toBe( 'visible' );
	} );

	it( 'clamps pointer positions outside the plot and handles touch taps', () => {
		const { host, chart, onPosition } = draw();
		layout( host, 640 );

		chart.surface.dispatchEvent(
			new MouseEvent( 'pointerdown', { clientX: 5000 } )
		);
		expect( onPosition ).toHaveBeenLastCalledWith( 10 );

		chart.surface.dispatchEvent(
			new MouseEvent( 'pointerdown', { clientX: 0 } )
		);
		expect( onPosition ).toHaveBeenLastCalledWith( 0 );
	} );

	it( 'follows the pointer when the drawing is narrower than its box (full screen)', () => {
		const { host, chart, onPosition } = draw();

		// Full screen caps the height, so a 640 × 240 drawing sits centred in a
		// 1280 px wide box with 320 px of empty space on each side.
		layout( host, 1280, 240 );

		const at = ( /** @type {number} */ svgX ) => {
			chart.surface.dispatchEvent(
				new MouseEvent( 'pointermove', { clientX: 100 + 320 + svgX } )
			);

			return onPosition.mock.lastCall?.[ 0 ];
		};

		expect( at( 58 ) ).toBe( 0 );
		expect( at( 342 ) ).toBe( 5 );
		expect( at( 626 ) ).toBe( 10 );
	} );

	it( 'falls back to the start when the chart has no layout yet', () => {
		const { host, chart, onPosition } = draw();
		layout( host, 0 );

		chart.surface.dispatchEvent(
			new MouseEvent( 'pointermove', { clientX: 300 } )
		);

		expect( onPosition ).toHaveBeenLastCalledWith( 0 );
	} );

	it( 'puts the readout left of the line near the right edge', () => {
		const { host, chart } = draw();

		chart.setIndex( 1 );
		const leftOfLine = Number(
			host
				.querySelector( '.spr-routes-chart__readout-box' )
				?.getAttribute( 'x' )
		);
		chart.setIndex( 10 );
		const nearEnd = Number(
			host
				.querySelector( '.spr-routes-chart__readout-box' )
				?.getAttribute( 'x' )
		);
		const guide = Number(
			host
				.querySelector( '.spr-routes-chart__guide' )
				?.getAttribute( 'x1' )
		);

		expect( leftOfLine ).toBeGreaterThan( 58 );
		expect( nearEnd ).toBeLessThan( guide );
	} );

	it( 'moves by keyboard: arrows step 1 %, Home and End jump (criterion 11)', () => {
		const { chart, onPosition } = draw( { profile: profile( 201 ) } );

		expect( press( chart.surface, 'ArrowRight' ).defaultPrevented ).toBe(
			true
		);
		expect( onPosition ).toHaveBeenLastCalledWith( 2 );

		press( chart.surface, 'ArrowUp' );
		expect( onPosition ).toHaveBeenLastCalledWith( 4 );

		press( chart.surface, 'End' );
		expect( onPosition ).toHaveBeenLastCalledWith( 200 );

		press( chart.surface, 'ArrowDown' );
		expect( onPosition ).toHaveBeenLastCalledWith( 198 );

		press( chart.surface, 'Home' );
		expect( onPosition ).toHaveBeenLastCalledWith( 0 );

		press( chart.surface, 'ArrowLeft' );
		expect( onPosition ).toHaveBeenLastCalledWith( 0 );
	} );

	it( 'always moves at least one point on sparse routes', () => {
		const { chart, onPosition } = draw( { profile: profile( 3 ) } );

		press( chart.surface, 'ArrowRight' );
		expect( onPosition ).toHaveBeenLastCalledWith( 1 );
	} );

	it( 'ignores other keys', () => {
		const { chart, onPosition } = draw();

		expect( press( chart.surface, 'a' ).defaultPrevented ).toBe( false );
		expect( onPosition ).not.toHaveBeenCalled();
	} );

	it( 'hides the dot at a point without elevation', () => {
		const { host, chart } = draw( {
			profile: profile( 11, ( i ) => ( i === 5 ? null : i * 10 ) ),
		} );

		chart.setIndex( 5 );
		expect(
			host
				.querySelector( '.spr-routes-chart__dot' )
				?.getAttribute( 'visibility' )
		).toBe( 'hidden' );
		expect( chart.surface.getAttribute( 'aria-valuetext' ) ).toBe(
			'5.0 km · —'
		);

		chart.setIndex( 6 );
		expect(
			host
				.querySelector( '.spr-routes-chart__dot' )
				?.getAttribute( 'visibility' )
		).toBe( 'inherit' );
	} );

	it( 'clamps out-of-range indexes', () => {
		const { chart, onPosition } = draw();

		chart.setIndex( 99 );
		expect( onPosition ).toHaveBeenLastCalledWith( 10 );
	} );

	it( 'uses string keys when a translation is missing', () => {
		const { chart } = draw( { strings: {} } );

		chart.setIndex( 0 );
		expect( chart.surface.getAttribute( 'aria-label' ) ).toBe(
			'chartLabel'
		);
		expect( chart.surface.getAttribute( 'aria-valuetext' ) ).toBe(
			'readout'
		);
	} );

	it( 'keeps a longer background profile inside the chart (upload preview bug)', () => {
		// Reduction cuts corners, so the original track is longer than the reduced one.
		const { host, chart } = draw( {
			profile: profile( 11 ),
			background: profile( 101, ( i ) => i, 10300 ),
		} );

		/**
		 * The x coordinates of a path's points.
		 *
		 * @param {string} selector Path selector.
		 * @return {number[]} x values.
		 */
		const xs = ( selector ) =>
			[
				...(
					host.querySelector( selector )?.getAttribute( 'd' ) ?? ''
				).matchAll( /[ML]([\d.]+),/g ),
			].map( ( match ) => Number( match[ 1 ] ) );
		const background = xs( '.spr-routes-chart__background' );
		const line = xs( '.spr-routes-chart__line' );

		expect( Math.max( ...background ) ).toBeLessThanOrEqual( 626 );
		expect( Math.max( ...background ) ).toBeCloseTo( 626, 0 );
		expect( Math.max( ...line ) ).toBeLessThan( Math.max( ...background ) );
		expect( Math.min( ...background, ...line ) ).toBeGreaterThanOrEqual(
			58
		);

		// The slider still runs over the main (reduced) route only.
		chart.surface.dispatchEvent(
			new KeyboardEvent( 'keydown', { key: 'End' } )
		);
		expect( chart.surface.getAttribute( 'aria-valuemax' ) ).toBe( '10' );
		expect( chart.surface.getAttribute( 'aria-valuenow' ) ).toBe( '10' );
	} );

	it( 'inserts names and numbers as text only', () => {
		const { host } = draw( {
			strings: {
				...STRINGS,
				distanceAxis: '<img src=x onerror=alert(1)>',
			},
		} );

		expect( host.querySelector( 'img' ) ).toBeNull();
	} );

	describe( 'gradients (viewer polish criteria 2, 3, 6b, 18)', () => {
		/** A ride that is flat, then climbs at 10 %, then descends at 4.8 %, in 333 m steps. */
		const hilly = () =>
			profile( 31, ( i ) => {
				if ( i <= 10 ) {
					return 0;
				}

				return i <= 20 ? ( i - 10 ) * 33.3 : 333 - ( i - 20 ) * 16;
			} );

		it( 'starts with the plain chart and a toggle, which switches the colours on', () => {
			const onGradientToggle = vi.fn();
			const { host } = draw( {
				profile: hilly(),
				gradients: true,
				onGradientToggle,
			} );
			const toggle = /** @type {HTMLButtonElement} */ (
				host.querySelector( '.spr-routes-chart__toggle' )
			);

			expect( host.firstElementChild ).toBe( toggle );
			expect( toggle.textContent ).toBe( 'Gradient' );
			expect( toggle.title ).toBe( 'Show or hide gradient colours' );
			expect( toggle.getAttribute( 'aria-pressed' ) ).toBe( 'false' );
			expect(
				toggle.querySelector( 'svg' )?.getAttribute( 'aria-hidden' )
			).toBe( 'true' );
			expect(
				host.querySelector( '.spr-routes-chart__area' )
			).not.toBeNull();
			expect(
				host.querySelector( '.spr-routes-chart__band' )
			).toBeNull();
			expect(
				host.querySelector( '.spr-routes-chart__legend' )
			).toBeNull();
			expect(
				host.querySelector( '.spr-routes-chart__note' )
			).toBeNull();

			toggle.click();
			expect( onGradientToggle ).toHaveBeenCalledOnce();
		} );

		it( "colours the area by the ride's bands, with a legend of its ranges and the 200 m note", () => {
			const { host } = draw( {
				profile: hilly(),
				gradients: true,
				showGradient: true,
				onGradientToggle: () => {},
			} );

			expect(
				host
					.querySelector( '.spr-routes-chart__toggle' )
					?.getAttribute( 'aria-pressed' )
			).toBe( 'true' );
			expect(
				host.querySelector( '.spr-routes-chart__area' )
			).toBeNull();
			expect(
				[ ...host.querySelectorAll( '.spr-routes-chart__band' ) ].map(
					( path ) => path.getAttribute( 'class' )
				)
			).toEqual( [
				'spr-routes-chart__band spr-routes-chart__band--flat',
				'spr-routes-chart__band spr-routes-chart__band--climb-1',
				'spr-routes-chart__band spr-routes-chart__band--descent-1',
			] );

			const legend = host.querySelector( '.spr-routes-chart__legend' );

			expect( legend?.getAttribute( 'aria-label' ) ).toBe( 'Gradient' );
			expect(
				[ ...( legend?.children ?? [] ) ].map(
					( li ) => li.textContent
				)
			).toEqual( [
				'Gentle descent (-2% or steeper)',
				'Flat (-2% to 3%)',
				'Gentle climb (3% and over)',
			] );
			expect(
				legend
					?.querySelector( '.spr-routes-chart__swatch--climb-1' )
					?.getAttribute( 'aria-hidden' )
			).toBe( 'true' );
			expect(
				host.querySelector( '.spr-routes-chart__note' )?.textContent
			).toBe( 'Gradients are worked out over 200 m sections.' );
		} );

		it( 'gives the note in feet on an imperial map', () => {
			const { host } = draw( {
				profile: hilly(),
				gradients: true,
				showGradient: true,
				settings: { distanceUnit: 'mi', elevationUnit: 'ft' },
			} );

			expect(
				host.querySelector( '.spr-routes-chart__note' )?.textContent
			).toBe( 'Gradients are worked out over 656 ft sections.' );
		} );

		it( 'shows no toggle without a handler or without gradients', () => {
			expect(
				draw( {
					profile: hilly(),
					gradients: true,
				} ).host.querySelector( '.spr-routes-chart__toggle' )
			).toBeNull();
			expect(
				draw( { onGradientToggle: () => {} } ).host.querySelector(
					'.spr-routes-chart__toggle'
				)
			).toBeNull();
		} );

		it( 'adds the gradient to the readout', () => {
			const { host, chart } = draw( {
				profile: hilly(),
				gradients: true,
			} );

			chart.setIndex( 15 );

			expect(
				host
					.querySelector( '[role="slider"]' )
					?.getAttribute( 'aria-valuetext' )
			).toBe( '5.0 km · 167 m · 10%' );
		} );

		it( 'links the chart to its text summary', () => {
			const { host } = draw( { summaryId: 'map-1-summary' } );

			expect(
				host
					.querySelector( '[role="slider"]' )
					?.getAttribute( 'aria-describedby' )
			).toBe( 'map-1-summary' );
			expect(
				draw()
					.host.querySelector( '[role="slider"]' )
					?.hasAttribute( 'aria-describedby' )
			).toBe( false );
		} );
	} );
} );
