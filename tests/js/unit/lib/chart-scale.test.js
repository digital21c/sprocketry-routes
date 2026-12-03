/**
 * Unit and property-based tests for lib/chart-scale.js.
 */

import { describe, expect, it } from 'vitest';
import fc from 'fast-check';

import {
	distanceAxis,
	downsample,
	elevationAxis,
	fromPixel,
	indexAtDistance,
	niceStep,
	toDrawingX,
	toPixel,
} from '../../../../plugin/assets/js/lib/chart-scale.js';

describe( 'niceStep', () => {
	it.each( [
		[ 0.7, 1 ],
		[ 1, 1 ],
		[ 1.2, 2 ],
		[ 3, 5 ],
		[ 7, 10 ],
		[ 23, 50 ],
		[ 0.013, 0.02 ],
		[ 2.0000000001, 2 ],
	] )( 'rounds %f up to %f', ( rough, nice ) => {
		expect( niceStep( rough ) ).toBeCloseTo( nice, 12 );
	} );
} );

describe( 'elevationAxis', () => {
	it( 'covers the data with nice ticks', () => {
		const axis = elevationAxis( 8, 120, 10 );

		expect( axis.min ).toBeLessThanOrEqual( 8 );
		expect( axis.max ).toBeGreaterThanOrEqual( 120 );
		expect( axis.ticks[ 0 ] ).toBe( axis.min );
		expect( axis.ticks[ axis.ticks.length - 1 ] ).toBe( axis.max );
	} );

	it( 'applies the minimum span to flat rides', () => {
		const axis = elevationAxis( 50, 52, 100 );

		expect( axis.max - axis.min ).toBeGreaterThanOrEqual( 100 );
		expect( axis.min ).toBeLessThanOrEqual( 50 );
		expect( axis.max ).toBeGreaterThanOrEqual( 52 );
	} );

	it( 'always covers the data and spans at least the minimum', () => {
		fc.assert(
			fc.property(
				fc.double( { min: -500, max: 9000, noNaN: true } ),
				fc.double( { min: 0, max: 5000, noNaN: true } ),
				fc.integer( { min: 1, max: 1000 } ),
				( low, rise, minSpan ) => {
					const axis = elevationAxis( low, low + rise, minSpan );

					expect( axis.min ).toBeLessThanOrEqual( low + 1e-9 );
					expect( axis.max ).toBeGreaterThanOrEqual(
						low + rise - 1e-9
					);
					expect( axis.max - axis.min ).toBeGreaterThanOrEqual(
						minSpan - 1e-9
					);
					expect( axis.ticks.length ).toBeGreaterThanOrEqual( 2 );
					expect( axis.ticks.length ).toBeLessThanOrEqual( 12 );
				}
			)
		);
	} );
} );

describe( 'distanceAxis', () => {
	it( 'runs from zero to the route length with ticks inside it', () => {
		const axis = distanceAxis( 42.8 );

		expect( axis ).toMatchObject( { min: 0, max: 42.8, step: 20 } );
		expect( axis.ticks ).toEqual( [ 0, 20, 40 ] );
	} );

	it( 'handles short routes', () => {
		expect( distanceAxis( 0.8 ).ticks ).toEqual( [
			0, 0.2, 0.4, 0.6, 0.8,
		] );
	} );

	it( 'covers a section of the route, with ticks at round distances inside it', () => {
		const axis = distanceAxis( 25.5, 12 );

		expect( axis ).toMatchObject( { min: 12, max: 25.5, step: 5 } );
		expect( axis.ticks ).toEqual( [ 15, 20, 25 ] );
	} );

	it( 'keeps a tick that falls exactly on the section start despite rounding', () => {
		// 0.6 / 0.2 is 2.9999999999999996 in floating point.
		expect( distanceAxis( 1.4, 0.6 ).ticks ).toEqual( [
			0.6, 0.8, 1, 1.2, 1.4,
		] );
	} );
} );

describe( 'indexAtDistance', () => {
	const distances = [ 0, 10, 10, 25, 40 ];

	it.each( [
		[ -5, 0 ],
		[ 0, 0 ],
		[ 4, 0 ],
		[ 6, 1 ],
		[ 18, 3 ],
		[ 30, 3 ],
		[ 39, 4 ],
		[ 100, 4 ],
	] )( 'maps %f m to point %i', ( target, index ) => {
		expect( indexAtDistance( distances, target ) ).toBe( index );
	} );

	it( 'works with a single point', () => {
		expect( indexAtDistance( [ 0 ], 5 ) ).toBe( 0 );
	} );

	it( 'always returns the nearest point', () => {
		fc.assert(
			fc.property(
				fc.array( fc.double( { min: 0, max: 1000, noNaN: true } ), {
					minLength: 1,
					maxLength: 50,
				} ),
				fc.double( { min: -100, max: 60000, noNaN: true } ),
				( steps, target ) => {
					let total = 0;
					const cumulative = steps.map(
						( step ) => ( total += step )
					);
					const found =
						cumulative[ indexAtDistance( cumulative, target ) ] ??
						Number.NaN;
					const best = Math.min(
						...cumulative.map( ( d ) => Math.abs( d - target ) )
					);

					expect( Math.abs( found - target ) ).toBeCloseTo( best, 6 );
				}
			)
		);
	} );
} );

describe( 'downsample', () => {
	it( 'keeps everything when there are few points', () => {
		expect( downsample( [ 0, 1, 2 ], 1000 ) ).toEqual( [ 0, 1, 2 ] );
	} );

	it( 'keeps at most the limit, including the first and last points', () => {
		const distances = Array.from( { length: 5000 }, ( _, i ) => i * 3 );
		const kept = downsample( distances, 1000 );

		expect( kept.length ).toBeLessThanOrEqual( 1000 );
		expect( kept[ 0 ] ).toBe( 0 );
		expect( kept[ kept.length - 1 ] ).toBe( 4999 );
		expect( [ ...kept ].sort( ( a, b ) => a - b ) ).toEqual( kept );
	} );
} );

describe( 'pixel mapping', () => {
	const axis = { min: 0, max: 40, step: 10, ticks: [ 0, 10, 20, 30, 40 ] };

	it( 'maps values to pixels and back', () => {
		expect( toPixel( 10, axis, 50, 450 ) ).toBe( 150 );
		expect( fromPixel( 150, axis, 50, 450 ) ).toBe( 10 );
	} );

	it( 'maps inverted axes (y grows downwards)', () => {
		expect( toPixel( 40, axis, 200, 0 ) ).toBe( 0 );
	} );

	it( 'clamps positions outside the plot', () => {
		expect( fromPixel( 0, axis, 50, 450 ) ).toBe( 0 );
		expect( fromPixel( 999, axis, 50, 450 ) ).toBe( 40 );
	} );

	it( 'handles a zero-width axis or plot', () => {
		const flat = { min: 5, max: 5, step: 1, ticks: [ 5 ] };

		expect( toPixel( 5, flat, 10, 90 ) ).toBe( 10 );
		expect( fromPixel( 30, axis, 50, 50 ) ).toBe( 0 );
	} );
} );

describe( 'toDrawingX', () => {
	it( "scales a box of the drawing's own shape", () => {
		const box = { left: 100, width: 320, height: 120 };

		expect( toDrawingX( 100, box, 640, 240 ) ).toBe( 0 );
		expect( toDrawingX( 260, box, 640, 240 ) ).toBe( 320 );
		expect( toDrawingX( 420, box, 640, 240 ) ).toBe( 640 );
	} );

	it( 'skips the empty space either side of a drawing centred in a wide box', () => {
		// Full screen: 1280 × 240 holds the 640 × 240 drawing at 1:1, 320 px in.
		const box = { left: 0, width: 1280, height: 240 };

		expect( toDrawingX( 320, box, 640, 240 ) ).toBe( 0 );
		expect( toDrawingX( 640, box, 640, 240 ) ).toBe( 320 );
		expect( toDrawingX( 960, box, 640, 240 ) ).toBe( 640 );
		expect( toDrawingX( 0, box, 640, 240 ) ).toBe( -320 );
	} );

	it( 'has no side space in a box taller than the drawing', () => {
		const box = { left: 10, width: 320, height: 1000 };

		expect( toDrawingX( 10, box, 640, 240 ) ).toBe( 0 );
		expect( toDrawingX( 330, box, 640, 240 ) ).toBe( 640 );
	} );

	it.each( [
		[ { left: 0, width: 0, height: 0 }, 640, 240 ],
		[ { left: 0, width: 320, height: 0 }, 640, 240 ],
		[ { left: 0, width: Number.NaN, height: 120 }, 640, 240 ],
		[ { left: 0, width: 320, height: 120 }, 0, 240 ],
		[ { left: 0, width: 320, height: 120 }, 640, -1 ],
	] )(
		'gives null for a box or drawing with no size (%o, %d × %d)',
		( box, w, h ) => {
			expect( toDrawingX( 50, box, w, h ) ).toBeNull();
		}
	);

	it( 'is the inverse of placing a drawing point on screen', () => {
		fc.assert(
			fc.property(
				fc.double( { min: 1, max: 5000, noNaN: true } ),
				fc.double( { min: 1, max: 5000, noNaN: true } ),
				fc.double( { min: 0, max: 640, noNaN: true } ),
				( width, height, x ) => {
					const box = { left: 7, width, height };
					const scale = Math.min( width / 640, height / 240 );
					const screen = 7 + ( width - 640 * scale ) / 2 + x * scale;

					expect( toDrawingX( screen, box, 640, 240 ) ).toBeCloseTo(
						x,
						6
					);
				}
			)
		);
	} );
} );
