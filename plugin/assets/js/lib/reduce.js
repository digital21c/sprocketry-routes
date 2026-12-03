/**
 * Point reduction: removes track points that barely change the route, using
 * the Douglas-Peucker method with a sideways and an elevation tolerance
 * (upload release design note, section 4).
 *
 * The approach follows GPX Viewer's gpxCleaner.js (by axelkeller, GPLv2 or
 * later): a point is kept when dropping it would move the line sideways by
 * more than one tolerance, or move the elevation profile by more than the
 * other. This is a fresh implementation: iterative rather than recursive (so
 * 200,000-point files cannot overflow the stack), with a single combined
 * score so the result is deterministic and reducing twice changes nothing.
 *
 * Kept points are the original point objects, never modified. The first and
 * last point of every segment are always kept, and segments are never joined
 * or split.
 *
 * @module lib/reduce
 */

import { EARTH_RADIUS_M } from './geo.js';

/** @typedef {import('./gpx.js').Track} Track */
/** @typedef {import('./gpx.js').TrackPoint} TrackPoint */

/**
 * Allowed range for both tolerances, in metres (approved in the design note).
 */
export const TOLERANCE_LIMITS = Object.freeze( { min: 0.5, max: 50 } );

/**
 * Default tolerances in metres, as in GPX Viewer.
 */
export const DEFAULT_TOLERANCES = Object.freeze( { lateral: 8, elevation: 4 } );

/**
 * Tolerances for one reduction.
 *
 * @typedef {Object} Tolerances
 * @property {number} lateral   Largest sideways change allowed when dropping a point, in metres.
 * @property {number} elevation Largest elevation change allowed when dropping a point, in metres.
 */

/**
 * Whether a tolerance value is allowed.
 *
 * @param {number} value Tolerance in metres.
 * @return {boolean} True if finite and within TOLERANCE_LIMITS.
 */
export function isValidTolerance( value ) {
	return (
		Number.isFinite( value ) &&
		value >= TOLERANCE_LIMITS.min &&
		value <= TOLERANCE_LIMITS.max
	);
}

/**
 * How far dropping a point would move the route, relative to the tolerances.
 *
 * The chord from a to b is measured in a flat local projection centred on a,
 * which is accurate to well under a centimetre over the short distances
 * between track points. A score above 1 means the point must be kept.
 *
 * @param {TrackPoint} point      Point that might be dropped.
 * @param {TrackPoint} a          Start of the chord that would replace it.
 * @param {TrackPoint} b          End of the chord.
 * @param {Tolerances} tolerances Tolerances.
 * @return {number} The larger of (sideways distance ÷ sideways tolerance) and (elevation difference ÷ elevation tolerance); Infinity when the point has an elevation but a chord end has none.
 */
export function deviationScore( point, a, b, tolerances ) {
	const metresPerDegree = ( EARTH_RADIUS_M * Math.PI ) / 180;
	const cosLat = Math.cos( ( a.lat * Math.PI ) / 180 );

	/**
	 * Projects a position to metres east and north of a.
	 *
	 * @param {TrackPoint} p Position.
	 * @return {{x: number, y: number}} Metres east (x) and north (y).
	 */
	const project = ( p ) => ( {
		x: ( p.lon - a.lon ) * metresPerDegree * cosLat,
		y: ( p.lat - a.lat ) * metresPerDegree,
	} );

	const end = project( b );
	const at = project( point );
	const lengthSquared = end.x * end.x + end.y * end.y;
	const t =
		lengthSquared === 0
			? 0
			: Math.min(
					1,
					Math.max(
						0,
						( at.x * end.x + at.y * end.y ) / lengthSquared
					)
				);
	const sideways = Math.hypot( at.x - t * end.x, at.y - t * end.y );

	if ( point.ele === null ) {
		return sideways / tolerances.lateral;
	}

	// Without an elevation at both ends, the chord has no elevation to
	// compare with, so dropping the point would lose its elevation (CR-01).
	if ( a.ele === null || b.ele === null ) {
		return Infinity;
	}

	const vertical = Math.abs( point.ele - ( a.ele + t * ( b.ele - a.ele ) ) );

	return Math.max(
		sideways / tolerances.lateral,
		vertical / tolerances.elevation
	);
}

/**
 * Indexes of the points to keep in one segment.
 *
 * @param {TrackPoint[]} points     Segment points.
 * @param {Tolerances}   tolerances Tolerances.
 * @return {number[]} Increasing indexes, always including the first and last.
 */
export function reduceSegment( points, tolerances ) {
	const last = points.length - 1;

	if ( last < 2 ) {
		return points.map( ( _, index ) => index );
	}

	/** @type {boolean[]} */
	const keep = new Array( points.length ).fill( false );
	keep[ 0 ] = true;
	keep[ last ] = true;

	/** @type {Array<[number, number]>} */
	const stack = [ [ 0, last ] ];

	while ( stack.length > 0 ) {
		const [ from, to ] = /** @type {[number, number]} */ ( stack.pop() );
		const a = /** @type {TrackPoint} */ ( points[ from ] );
		const b = /** @type {TrackPoint} */ ( points[ to ] );
		let worst = -1;
		let worstScore = 1;

		// The first point with the highest score wins, so results are repeatable.
		for ( let index = from + 1; index < to; index++ ) {
			const score = deviationScore(
				/** @type {TrackPoint} */ ( points[ index ] ),
				a,
				b,
				tolerances
			);

			if ( score > worstScore ) {
				worst = index;
				worstScore = score;
			}
		}

		if ( worst !== -1 ) {
			keep[ worst ] = true;
			stack.push( [ from, worst ], [ worst, to ] );
		}
	}

	return keep.flatMap( ( kept, index ) => ( kept ? [ index ] : [] ) );
}

/**
 * Result of reducing a track.
 *
 * @typedef {Object} Reduction
 * @property {Track}      track Reduced track (same name and waypoints; kept points are the original objects).
 * @property {number[][]} kept  For each segment, the indexes of the kept points.
 */

/**
 * Reduces every segment of a track.
 *
 * @param {Track}      track      Track to reduce.
 * @param {Tolerances} tolerances Tolerances.
 * @return {Reduction} The reduced track and the kept indexes.
 */
export function reduceTrack( track, tolerances ) {
	const kept = track.segments.map( ( segment ) =>
		reduceSegment( segment, tolerances )
	);

	return {
		track: {
			...track,
			segments: track.segments.map( ( segment, s ) =>
				( kept[ s ] ?? [] ).map(
					( index ) => /** @type {TrackPoint} */ ( segment[ index ] )
				)
			),
		},
		kept,
	};
}

/**
 * Result of checking a reduction.
 *
 * @typedef {Object} Verification
 * @property {boolean} endpointsKept   The first and last point of every segment were kept.
 * @property {boolean} withinTolerance Every removed point lies within both tolerances of the reduced line.
 * @property {boolean} notLarger       The reduced track has no more points than the original.
 * @property {boolean} ok              All of the above.
 */

/**
 * Checks a reduction after it has run (design note, section 2, step 3).
 *
 * This does not trust reduceSegment's choices: it re-measures every removed
 * point against the reduced line between its kept neighbours, using the same
 * deviationScore, and separately checks that no removed point's elevation
 * was left without an elevation on both sides to follow. The unit tests also
 * check the tolerances with a measure of their own, so a fault shared by
 * reduceSegment and this function would still be caught.
 *
 * @param {Track}      original   Original track.
 * @param {number[][]} kept       Kept indexes per segment.
 * @param {Tolerances} tolerances Tolerances used.
 * @return {Verification} The checks.
 */
export function verifyReduction( original, kept, tolerances ) {
	let endpointsKept = kept.length === original.segments.length;
	let withinTolerance = true;
	let originalCount = 0;
	let keptCount = 0;

	original.segments.forEach( ( segment, s ) => {
		const indexes = kept[ s ] ?? [];

		originalCount += segment.length;
		keptCount += indexes.length;

		if (
			indexes[ 0 ] !== 0 ||
			indexes[ indexes.length - 1 ] !== segment.length - 1 ||
			indexes.some(
				( index, i ) => i > 0 && index <= ( indexes[ i - 1 ] ?? -1 )
			)
		) {
			endpointsKept = false;
			return;
		}

		for ( let i = 1; i < indexes.length; i++ ) {
			const from = /** @type {number} */ ( indexes[ i - 1 ] );
			const to = /** @type {number} */ ( indexes[ i ] );
			const a = /** @type {TrackPoint} */ ( segment[ from ] );
			const b = /** @type {TrackPoint} */ ( segment[ to ] );

			for ( let index = from + 1; index < to; index++ ) {
				const removed = /** @type {TrackPoint} */ ( segment[ index ] );
				const elevationLost =
					removed.ele !== null &&
					( a.ele === null || b.ele === null );

				// A tiny allowance absorbs floating-point rounding at the boundary.
				if (
					elevationLost ||
					deviationScore( removed, a, b, tolerances ) > 1 + 1e-9
				) {
					withinTolerance = false;
				}
			}
		}
	} );

	const notLarger = keptCount <= originalCount;

	return {
		endpointsKept,
		withinTolerance,
		notLarger,
		ok: endpointsKept && withinTolerance && notLarger,
	};
}
