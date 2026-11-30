/**
 * Route profile and statistics: cumulative distance, elevation figures and
 * duration, calculated as approved in the single-map viewer design note
 * (section 4).
 *
 * @module lib/profile
 */

import { distanceMeters } from './geo.js';

/** @typedef {import('./gpx.js').Track} Track */

/**
 * A track point with its position along the route.
 *
 * @typedef {Object} ProfilePoint
 * @property {number}      lat      Latitude.
 * @property {number}      lon      Longitude.
 * @property {number|null} ele      Elevation in metres, or null.
 * @property {number|null} time     Milliseconds since 1970, or null.
 * @property {number}      distance Metres from the start of the route.
 * @property {number}      segment  Index of the segment the point belongs to.
 */

/**
 * Route totals.
 *
 * @typedef {Object} Totals
 * @property {number}      distance     Metres, excluding gaps between segments.
 * @property {number|null} minElevation Lowest elevation in metres, or null without elevation data.
 * @property {number|null} maxElevation Highest elevation in metres, or null.
 * @property {number}      gain         Sum of every rise, in metres.
 * @property {number}      loss         Sum of every fall, in metres (positive).
 * @property {number|null} duration     Milliseconds from the first to the last timestamp, or null.
 * @property {boolean}     hasElevation Whether at least two points have an elevation.
 */

/**
 * A route ready for display.
 *
 * @typedef {Object} Profile
 * @property {ProfilePoint[]} points All points in route order.
 * @property {Totals}         totals Totals.
 */

/**
 * Builds the profile and totals for a track.
 *
 * - Distance is summed within each segment. The jump from the end of one
 *   segment to the start of the next is not counted (decision Q4).
 * - Gain and loss are the raw sums of every rise and fall between
 *   consecutive points with elevation, within a segment (decision Q3). A point
 *   without elevation is skipped, so the comparison is with the last point
 *   that had one.
 * - Duration runs from the first to the last valid timestamp, and is null if
 *   that is not a positive time span.
 *
 * @param {Track} track Parsed track.
 * @return {Profile} Points and totals.
 */
export function buildProfile( track ) {
	/** @type {ProfilePoint[]} */
	const points = [];
	let distance = 0;
	let gain = 0;
	let loss = 0;
	let minElevation = Number.POSITIVE_INFINITY;
	let maxElevation = Number.NEGATIVE_INFINITY;
	let elevationCount = 0;

	track.segments.forEach( ( segment, segmentIndex ) => {
		/** @type {number|null} */
		let lastElevation = null;

		segment.forEach( ( point, index ) => {
			const previous = segment[ index - 1 ];

			if ( previous ) {
				distance += distanceMeters( previous, point );
			}

			if ( point.ele !== null ) {
				elevationCount++;
				minElevation = Math.min( minElevation, point.ele );
				maxElevation = Math.max( maxElevation, point.ele );

				if ( lastElevation !== null ) {
					const change = point.ele - lastElevation;

					if ( change > 0 ) {
						gain += change;
					} else {
						loss -= change;
					}
				}

				lastElevation = point.ele;
			}

			points.push( { ...point, distance, segment: segmentIndex } );
		} );
	} );

	const times = points
		.map( ( point ) => point.time )
		.filter( ( time ) => time !== null );
	const first = times[ 0 ];
	const last = times[ times.length - 1 ];
	const span =
		first !== undefined && last !== undefined ? last - first : Number.NaN;
	const hasElevation = elevationCount >= 2;

	return {
		points,
		totals: {
			distance,
			minElevation: elevationCount > 0 ? minElevation : null,
			maxElevation: elevationCount > 0 ? maxElevation : null,
			gain,
			loss,
			duration: span > 0 ? span : null,
			hasElevation,
		},
	};
}
