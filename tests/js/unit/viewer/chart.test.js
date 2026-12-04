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
 * @property {import('../../../../plugin/assets/js/lib/profile.js').Profile}                      [profile]          Profile.
 * @property {import('../../../../plugin/assets/js/lib/profile.js').Profile}                      [background]       Profile drawn behind (the upload preview's original).
 * @property {Record<string, string>}                                                             [settings]         Settings overrides.
 * @property {Record<string, string>}                                                             [strings]          Strings.
 * @property {boolean}                                                                            [gradients]        Pass the profile's gradients and bands.
 * @property {boolean}                                                                            [showGradient]     Start with gradient display on.
 * @property {() => void}                                                                         [onGradientToggle] Toggle handler.
 * @property {string}                                                                             [summaryId]        Id of the text summary.
 * @property {import('../../../../plugin/assets/js/lib/zoom.js').Section|null}                    [section]          Section shown.
 * @property {(section: import('../../../../plugin/assets/js/lib/zoom.js').Section|null) => void} [onZoom]           Zoom handler.
 * @property {string}                                                                             [clipId]           Id for the clip path.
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
		...( options.section ? { section: options.section } : {} ),
		...( options.onZoom ? { onZoom: options.onZoom } : {} ),
		...( options.clipId ? { clipId: options.clipId } : {} ),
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
	const svg = /** @type {SVGElement} */ (
		host.querySelector( 'svg.spr-routes-chart' )
	);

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

	// Security review SR-45: translators can change the join.
	it( 'joins each axis title and its unit with the translated template', () => {
		const { host } = draw( {
			strings: { ...STRINGS, axisTitle: '{name} [{unit}]' },
		} );

		expect(
			[ ...host.querySelectorAll( '.spr-routes-chart__title' ) ].map(
				( t ) => t.textContent
			)
		).toEqual( [ 'Distance [km]', 'Elevation [m]' ] );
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

			// The toggle sits in the toolbar above the chart.
			expect( host.firstElementChild?.className ).toBe(
				'spr-routes-chart__tools'
			);
			expect( host.firstElementChild?.contains( toggle ) ).toBe( true );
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

	describe( 'zoom (drag to zoom design note)', () => {
		/**
		 * A chart that can zoom, with a spy for zoom requests.
		 *
		 * @param {DrawOptions} [options] Further options.
		 * @return {ReturnType<typeof draw> & {onZoom: ReturnType<typeof vi.fn>}} Chart and spies.
		 */
		const zoomable = ( options = {} ) => {
			const onZoom = vi.fn();

			return {
				...draw( { onZoom, clipId: 'map-1-clip', ...options } ),
				onZoom,
			};
		};

		/**
		 * A button by its accessible name.
		 *
		 * @param {HTMLElement} host Chart host.
		 * @param {string}      name Accessible name.
		 * @return {HTMLButtonElement|null} The button.
		 */
		const button = ( host, name ) =>
			/** @type {HTMLButtonElement|null} */ (
				[ ...host.querySelectorAll( 'button' ) ].find(
					( candidate ) =>
						( candidate.getAttribute( 'aria-label' ) ??
							candidate.textContent ) === name
				) ?? null
			);

		/**
		 * Sends a pointer event to the chart surface.
		 *
		 * @param {HTMLElement} surface Chart surface.
		 * @param {string}      type    Event type.
		 * @param {number}      clientX Pointer x.
		 * @param {string}      [kind]  Pointer type.
		 */
		const pointer = ( surface, type, clientX, kind = 'mouse' ) =>
			surface.dispatchEvent(
				new PointerEvent( type, {
					clientX,
					pointerType: kind,
					button: 0,
					pointerId: 1,
					bubbles: true,
				} )
			);

		/**
		 * Screen x of a distance on a 640 px wide whole-route chart at left 100.
		 *
		 * @param {number} km Distance in km (of 10).
		 * @return {number} Client x.
		 */
		const screenX = ( km ) => 100 + 58 + ( km / 10 ) * 568;

		it( 'offers Zoom in and Zoom out beside the gradient toggle (criteria 3, 5)', () => {
			const { host } = zoomable( {
				gradients: true,
				onGradientToggle: () => {},
			} );
			const tools = host.querySelector( '.spr-routes-chart__tools' );
			const zoomIn = button( host, 'Zoom in on the chart' );
			const zoomOut = button( host, 'Zoom out on the chart' );

			expect( tools?.contains( zoomIn ) ).toBe( true );
			expect( tools?.contains( zoomOut ) ).toBe( true );
			expect(
				tools?.contains(
					host.querySelector( '.spr-routes-chart__toggle' )
				)
			).toBe( true );
			expect( zoomIn?.type ).toBe( 'button' );
			expect( zoomIn?.title ).toBe( 'Zoom in on the chart' );
			expect( zoomIn?.getAttribute( 'aria-disabled' ) ).toBe( 'false' );
			// The whole route is shown, so Zoom out can't act and says so.
			expect( zoomOut?.getAttribute( 'aria-disabled' ) ).toBe( 'true' );
			expect( button( host, 'Whole route' ) ).toBeNull();
			expect(
				host.querySelector( '.spr-routes-chart__section' )
			).toBeNull();
		} );

		it( 'shows no zoom controls without a zoom handler or on a route under 1 km (criterion 4)', () => {
			expect(
				draw().host.querySelector( '.spr-routes-chart__tools' )
			).toBeNull();
			expect(
				button(
					zoomable( { profile: profile( 11, ( i ) => i, 900 ) } )
						.host,
					'Zoom in on the chart'
				)
			).toBeNull();
		} );

		it( 'zooms in around the middle, or around the marker (criterion 3)', () => {
			const { host, chart, onZoom } = zoomable();

			button( host, 'Zoom in on the chart' )?.click();
			expect( onZoom ).toHaveBeenLastCalledWith( {
				from: 2500,
				to: 7500,
			} );

			// The marker at 4 km stays 40 % of the way across.
			chart.setIndex( 4 );
			button( host, 'Zoom in on the chart' )?.click();
			expect( onZoom.mock.lastCall?.[ 0 ].from ).toBeCloseTo( 2000, 6 );
			expect( onZoom.mock.lastCall?.[ 0 ].to ).toBeCloseTo( 7000, 6 );
		} );

		it( 'zooms with + and − on the focused chart (criterion 3)', () => {
			const { chart, onZoom } = zoomable( {
				section: { from: 2000, to: 4000 },
			} );

			for ( const key of [ '+', '=' ] ) {
				onZoom.mockClear();
				expect( press( chart.surface, key ).defaultPrevented ).toBe(
					true
				);
				expect( onZoom ).toHaveBeenCalledWith( {
					from: 2500,
					to: 3500,
				} );
			}

			expect( press( chart.surface, '-' ).defaultPrevented ).toBe( true );
			expect( onZoom ).toHaveBeenLastCalledWith( {
				from: 1000,
				to: 5000,
			} );
		} );

		it( 'zooms out step by step, or straight back to the whole route (criteria 3, 12)', () => {
			const { host, onZoom } = zoomable( {
				section: { from: 4000, to: 5000 },
			} );
			const whole = button( host, 'Whole route' );

			expect( whole?.title ).toBe(
				'Show the whole route on the chart and map'
			);
			expect(
				button( host, 'Zoom out on the chart' )?.getAttribute(
					'aria-disabled'
				)
			).toBe( 'false' );

			button( host, 'Zoom out on the chart' )?.click();
			expect( onZoom ).toHaveBeenLastCalledWith( {
				from: 3500,
				to: 5500,
			} );

			whole?.click();
			expect( onZoom ).toHaveBeenLastCalledWith( null );
		} );

		it( "does nothing when a control that can't act is pressed (criterion 5)", () => {
			const { host, chart, onZoom } = zoomable( {
				section: { from: 4000, to: 4500 },
			} );
			const zoomIn = button( host, 'Zoom in on the chart' );

			expect( zoomIn?.getAttribute( 'aria-disabled' ) ).toBe( 'true' );
			zoomIn?.click();
			press( chart.surface, '+' );
			expect( onZoom ).not.toHaveBeenCalled();

			const whole = zoomable();

			button( whole.host, 'Zoom out on the chart' )?.click();
			press( whole.chart.surface, '-' );
			expect( whole.onZoom ).not.toHaveBeenCalled();
		} );

		it( 'draws only the section, with its own axes (criterion 6)', () => {
			const { host, chart } = zoomable( {
				section: { from: 2000, to: 7000 },
			} );
			const ticks = ( /** @type {string} */ axis ) =>
				[
					...host.querySelectorAll(
						`.spr-routes-chart__tick--${ axis }`
					),
				].map( ( tick ) => tick.textContent );

			expect( chart.surface.getAttribute( 'aria-valuemin' ) ).toBe( '2' );
			expect( chart.surface.getAttribute( 'aria-valuemax' ) ).toBe( '7' );
			// Before the marker moves, the value is the section's start (SR-42).
			expect( chart.surface.getAttribute( 'aria-valuenow' ) ).toBe( '2' );
			// Distances along the whole route, not from the section start.
			expect( ticks( 'x' ) ).toEqual( [ '2', '4', '6' ] );
			// The section climbs from 20 m to 70 m, so the axis fits that.
			expect( ticks( 'y' ) ).toEqual( [ '20', '40', '60', '80' ] );

			const clip = host.querySelector( 'clipPath' );

			expect( clip?.id ).toBe( 'map-1-clip' );
			expect(
				host
					.querySelector( '.spr-routes-chart__line' )
					?.parentElement?.getAttribute( 'clip-path' )
			).toBe( 'url(#map-1-clip)' );
		} );

		it( 'keeps the minimum elevation span when zoomed (criterion 6)', () => {
			const { host } = zoomable( {
				section: { from: 2000, to: 3000 },
				settings: { minElevationSpan: '100' },
			} );

			expect(
				[
					...host.querySelectorAll( '.spr-routes-chart__tick--y' ),
				].map( ( tick ) => tick.textContent )
			).toEqual( [ '-50', '0', '50', '100' ] );
		} );

		it( "redraws a section from the file's own points (criterion 6)", () => {
			const dense = profile( 4001, ( i ) => i / 40 );
			const count = ( /** @type {HTMLElement} */ host ) =>
				(
					host
						.querySelector( '.spr-routes-chart__line' )
						?.getAttribute( 'd' ) ?? ''
				).split( 'L' ).length;

			// 2.5 m between points: 4001–4999 m holds 399 points, plus one each side.
			expect(
				count(
					zoomable( {
						profile: dense,
						section: { from: 4001, to: 4999 },
					} ).host
				)
			).toBe( 401 );
			expect(
				count( zoomable( { profile: dense } ).host )
			).toBeLessThanOrEqual( 1000 );
		} );

		it( 'moves the marker within the section with the pointer and keyboard (criterion 7)', () => {
			// Points lie every kilometre; the section runs just beyond 2 and 8 km.
			const { host, chart, onPosition } = zoomable( {
				section: { from: 1999, to: 8001 },
			} );

			layout( host, 640 );
			chart.surface.dispatchEvent(
				new MouseEvent( 'pointermove', { clientX: 100 + 342 } )
			);
			expect( onPosition ).toHaveBeenLastCalledWith( 5 );

			press( chart.surface, 'Home' );
			expect( onPosition ).toHaveBeenLastCalledWith( 2 );
			press( chart.surface, 'End' );
			expect( onPosition ).toHaveBeenLastCalledWith( 8 );
			press( chart.surface, 'ArrowRight' );
			expect( onPosition ).toHaveBeenLastCalledWith( 8 );
			press( chart.surface, 'ArrowLeft' );
			expect( onPosition ).toHaveBeenLastCalledWith( 7 );
		} );

		it( "shows the section's distance, climbing and descent (criterion 9)", () => {
			const { host } = zoomable( { section: { from: 2000, to: 7000 } } );

			expect(
				host.querySelector( '.spr-routes-chart__section' )?.textContent
			).toBe( 'Section: 5.0 km · +50 m · −0 m' );
		} );

		it( 'zooms to a stretch dragged with the mouse, showing it while dragging (criterion 1)', () => {
			const { host, chart, onZoom } = zoomable();

			layout( host, 640 );
			pointer( chart.surface, 'pointerdown', screenX( 2 ) );
			pointer( chart.surface, 'pointermove', screenX( 7 ) );

			const band = host.querySelector( '.spr-routes-chart__selection' );

			expect( band?.getAttribute( 'visibility' ) ).toBe( 'visible' );
			expect(
				host.querySelector( '.spr-routes-chart__selection-label' )
					?.textContent
			).toBe( '2.0 km – 7.0 km' );
			expect( onZoom ).not.toHaveBeenCalled();

			pointer( chart.surface, 'pointerup', screenX( 7 ) );

			const section = onZoom.mock.lastCall?.[ 0 ];

			expect( section.from ).toBeCloseTo( 2000, 6 );
			expect( section.to ).toBeCloseTo( 7000, 6 );
			expect( band?.getAttribute( 'visibility' ) ).toBe( 'hidden' );
		} );

		it( "stops a drag past the chart's edges at the route's end (criterion 2)", () => {
			const { host, chart, onZoom } = zoomable();

			layout( host, 640 );
			pointer( chart.surface, 'pointerdown', screenX( 6 ) );
			pointer( chart.surface, 'pointermove', 5000 );
			pointer( chart.surface, 'pointerup', 5000 );

			expect( onZoom.mock.lastCall?.[ 0 ].from ).toBeCloseTo( 6000, 6 );
			expect( onZoom.mock.lastCall?.[ 0 ].to ).toBeCloseTo( 10000, 6 );
		} );

		it( 'treats a drag under 10 pixels as a click (criterion 2)', () => {
			const { host, chart, onZoom, onPosition } = zoomable();

			layout( host, 640 );
			pointer( chart.surface, 'pointerdown', screenX( 5 ) );
			pointer( chart.surface, 'pointermove', screenX( 5 ) + 9 );
			pointer( chart.surface, 'pointerup', screenX( 5 ) + 9 );

			expect( onZoom ).not.toHaveBeenCalled();
			expect( onPosition ).toHaveBeenCalledWith( 5 );
			expect(
				host
					.querySelector( '.spr-routes-chart__selection' )
					?.getAttribute( 'visibility' )
			).toBe( 'hidden' );
		} );

		it( 'cancels a drag on Escape or when the pointer is lost (criterion 2)', () => {
			const { host, chart, onZoom } = zoomable();

			layout( host, 640 );
			pointer( chart.surface, 'pointerdown', screenX( 2 ) );
			pointer( chart.surface, 'pointermove', screenX( 7 ) );
			expect( press( chart.surface, 'Escape' ).defaultPrevented ).toBe(
				true
			);
			expect(
				host
					.querySelector( '.spr-routes-chart__selection' )
					?.getAttribute( 'visibility' )
			).toBe( 'hidden' );
			pointer( chart.surface, 'pointerup', screenX( 7 ) );

			pointer( chart.surface, 'pointerdown', screenX( 2 ) );
			pointer( chart.surface, 'pointermove', screenX( 7 ) );
			pointer( chart.surface, 'pointercancel', screenX( 7 ) );
			pointer( chart.surface, 'pointerup', screenX( 7 ) );

			expect( onZoom ).not.toHaveBeenCalled();
			// Escape without a drag is left to the page (it leaves full screen).
			expect( press( chart.surface, 'Escape' ).defaultPrevented ).toBe(
				false
			);
		} );

		it( 'leaves finger drags to move the marker, as before (criterion 5)', () => {
			const { host, chart, onZoom, onPosition } = zoomable();

			layout( host, 640 );
			pointer( chart.surface, 'pointerdown', screenX( 2 ), 'touch' );
			pointer( chart.surface, 'pointermove', screenX( 7 ), 'touch' );
			pointer( chart.surface, 'pointerup', screenX( 7 ), 'touch' );

			expect( onZoom ).not.toHaveBeenCalled();
			expect( onPosition ).toHaveBeenLastCalledWith( 7 );
		} );

		it( 'redraws a zoomed 200,000-point route within 100 ms (criterion 15)', () => {
			// 200,000 points (the upload limit) about 2.2 m apart, rolling hills.
			const big = buildProfile( {
				name: '',
				segments: [
					Array.from( { length: 200000 }, ( _, i ) => ( {
						lat: 21 + i * 2e-5,
						lon: 120,
						ele: 100 + 50 * Math.sin( i / 500 ),
						time: null,
					} ) ),
				],
				waypoints: [],
				emptySegments: 0,
			} );
			// Gradients are worked out once per page, not on each zoom.
			const { gradients, bands } = gradientsFor( big );
			const settings = config().settings;
			const formatter = createFormatter( {
				locale: 'en-AU',
				distanceUnit: 'km',
				elevationUnit: 'm',
				durationText: STRINGS.duration,
				notAvailable: '—',
			} );
			const host = document.createElement( 'div' );
			const times = [ 1, 2, 3 ].map( () => {
				const started = performance.now();

				createChart( host, {
					profile: big,
					settings,
					formatter,
					strings: STRINGS,
					onPosition: () => {},
					gradients,
					bands,
					showGradient: true,
					section: { from: 100000, to: 250000 },
					onZoom: () => {},
					clipId: 'big-clip',
				} );

				return performance.now() - started;
			} );

			// The fastest of three, so a pause elsewhere on the machine can't fail it.
			expect( Math.min( ...times ) ).toBeLessThan( 100 );
		} );

		it( 'keeps the pointer while dragging, so a drag can leave the chart', () => {
			const { host, chart } = zoomable();
			const capture = vi.fn();

			chart.surface.setPointerCapture = capture;
			layout( host, 640 );
			pointer( chart.surface, 'pointerdown', screenX( 2 ) );

			expect( capture ).toHaveBeenCalledWith( 1 );
		} );
	} );
} );
