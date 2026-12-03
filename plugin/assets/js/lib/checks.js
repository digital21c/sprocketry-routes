/**
 * Reasonableness checks on a route, reported to editors as warnings
 * (CLAUDE.md, "Data integrity", GPX content warnings).
 *
 * Warnings never stop the viewer; they tell editors that a file may contain
 * GPS glitches or bad data. Each kind is reported at most three times.
 *
 * @module lib/checks
 */

import { distanceMeters } from './geo.js';

/** @typedef {import('./profile.js').ProfilePoint} ProfilePoint */

/**
 * Thresholds approved in the single-map viewer design note, with the gap
 * threshold from the fewer-warnings design note (0.3.1).
 */
export const LIMITS = Object.freeze( {
	/** Lowest plausible elevation in metres (Dead Sea shore is about −430 m). */
	minElevation: -500,
	/** Highest plausible elevation in metres (Everest is about 8,849 m). */
	maxElevation: 9000,
	/** Fastest plausible speed between points, in km/h. */
	maxSpeedKmh: 150,
	/**
	 * Longest plausible gap between consecutive points when at least one has no
	 * timestamp, in metres. Timestamped pairs are judged by speed instead.
	 */
	maxJumpMetres: 5000,
	/** Reports per kind of warning. */
	maxPerKind: 3,
} );

/**
 * One warning.
 *
 * @typedef {Object} Warning
 * @property {'elevation'|'timeBackward'|'timeFuture'|'speed'|'jump'|'emptySegment'|'timeMissing'} kind       What is wrong.
 * @property {number}                                                                              [distance] Metres along the route where it happens.
 * @property {number}                                                                              [speed]    Speed in km/h, for speed warnings.
 * @property {number}                                                                              [jump]     Gap in metres, for jump warnings.
 * @property {number}                                                                              [count]    How many, for counted warnings.
 */

/**
 * Checks a route for implausible data.
 *
 * @param {ProfilePoint[]} points        Route points in order.
 * @param {number}         emptySegments Segments skipped by the reader.
 * @param {number}         now           Current time in milliseconds since 1970.
 * @return {Warning[]} Warnings, grouped by kind.
 */
export function checkRoute( points, emptySegments, now ) {
	/** @type {Warning[]} */
	const warnings = [];
	/** @type {Map<Warning['kind'], number>} */
	const counts = new Map();

	/**
	 * Adds a warning unless its kind has reached the limit.
	 *
	 * @param {Warning} warning Warning to add.
	 */
	const add = ( warning ) => {
		const count = counts.get( warning.kind ) ?? 0;

		if ( count < LIMITS.maxPerKind ) {
			warnings.push( warning );
		}

		counts.set( warning.kind, count + 1 );
	};

	let timed = 0;

	points.forEach( ( point, index ) => {
		if ( point.time !== null ) {
			timed++;
		}

		if (
			point.ele !== null &&
			( point.ele < LIMITS.minElevation ||
				point.ele > LIMITS.maxElevation )
		) {
			add( { kind: 'elevation', distance: point.distance } );
		}

		if ( point.time !== null && point.time > now ) {
			add( { kind: 'timeFuture', distance: point.distance } );
		}

		const previous = points[ index - 1 ];

		// Pairs that span a gap between segments are not compared.
		if ( ! previous || previous.segment !== point.segment ) {
			return;
		}

		const metres = distanceMeters( previous, point );

		// Repeated points are not reported: they are harmless and point
		// reduction removes them (fewer-warnings design note).
		if (
			previous.time === null ||
			point.time === null ||
			previous.time === point.time
		) {
			// Without two different timestamps there is no speed, so only a
			// very long gap suggests a glitch; reduced files have long
			// straight stretches between points (code review CR-04).
			if ( metres > LIMITS.maxJumpMetres ) {
				add( { kind: 'jump', distance: point.distance, jump: metres } );
			}
		} else {
			const seconds = ( point.time - previous.time ) / 1000;

			if ( seconds < 0 ) {
				add( { kind: 'timeBackward', distance: point.distance } );
			} else {
				const speed = ( metres / 1000 / seconds ) * 3600;

				if ( speed > LIMITS.maxSpeedKmh ) {
					add( { kind: 'speed', distance: point.distance, speed } );
				}
			}
		}
	} );

	if ( emptySegments > 0 ) {
		warnings.push( { kind: 'emptySegment', count: emptySegments } );
	}

	// A file with no timestamps at all is normal (duration shows "—"); a file
	// with only some is suspicious.
	if ( timed > 0 && timed < points.length ) {
		warnings.push( { kind: 'timeMissing', count: points.length - timed } );
	}

	return warnings;
}
