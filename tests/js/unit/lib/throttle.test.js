/**
 * Tests for lib/throttle.js (security review SR-34 and SR-41).
 */

import { describe, expect, it, vi } from 'vitest';

import { frameThrottle } from '../../../../plugin/assets/js/lib/throttle.js';

/**
 * A stand-in for requestAnimationFrame that runs frames on request.
 *
 * @return {{schedule: (callback: () => void) => number, frame: () => void}} The stand-in.
 */
function frames() {
	/** @type {Array<() => void>} */
	let queued = [];

	return {
		schedule: ( callback ) => {
			queued.push( callback );
			return queued.length;
		},
		frame: () => {
			const now = queued;

			queued = [];
			now.forEach( ( callback ) => callback() );
		},
	};
}

describe( 'frameThrottle', () => {
	it( 'runs at most once per frame, with the latest value', () => {
		const { schedule, frame } = frames();
		const task = vi.fn();
		const throttle = frameThrottle( task, schedule );

		throttle.run( 1 );
		throttle.run( 2 );
		throttle.run( 3 );
		expect( task ).not.toHaveBeenCalled();
		frame();
		expect( task ).toHaveBeenCalledExactlyOnceWith( 3 );

		throttle.run( 4 );
		frame();
		expect( task ).toHaveBeenLastCalledWith( 4 );
		expect( task ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'drops a queued run once stopped, and runs no more (SR-34)', () => {
		const { schedule, frame } = frames();
		const task = vi.fn();
		const throttle = frameThrottle( task, schedule );

		throttle.run( 1 );
		throttle.stop();
		frame();
		throttle.run( 2 );
		frame();
		expect( task ).not.toHaveBeenCalled();
	} );
} );
