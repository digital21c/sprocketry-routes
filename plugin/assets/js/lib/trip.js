/**
 * Pure logic for the Trip overview map: one ride's analysis, ride colours,
 * the simplified lines drawn while the whole trip is shown, and the trip's
 * totals (trip overview design note).
 *
 * @module lib/trip
 */

import { adaptiveBands, computeGradients } from './gradient.js';
import { buildProfile } from './profile.js';

/** @typedef {import('./gpx.js').Track} Track */
/** @typedef {import('./gpx.js').TrackPoint} TrackPoint */
/** @typedef {import('./profile.js').Profile} Profile */
/** @typedef {import('./gradient.js').Gradients} Gradients */
/** @typedef {import('./gradient.js').BandScale} BandScale */

/** Number of ride colours; they repeat after this (design note, Q5). */
export const RIDE_COLOURS = 8;

/** Most points drawn for one ride while the whole trip is shown (design note, section 4). */
export const OVERVIEW_POINTS = 2000;

/**
 * Everything the chart, statistics and map need about one ride.
 *
 * @typedef {Object} RideAnalysis
 * @property {Profile}        profile   Points with distances, and totals.
 * @property {Gradients|null} gradients Gradients, or null without elevation data.
 * @property {BandScale|null} bands     The ride's gradient bands, or null.
 */

/**
 * Works out a ride's profile, gradients and gradient bands.
 *
 * @param {Track}   track     Parsed track.
 * @param {Profile} [profile] The track's profile, if already worked out.
 * @return {RideAnalysis} The analysis.
 */
export function analyseRide( track, profile = buildProfile( track ) ) {
	const gradients = profile.totals.hasElevation
		? computeGradients( profile.points )
		: null;

	// The bands are fitted to this ride (product manager, 2026-12-03).
	return {
		profile,
		gradients,
		bands: gradients ? adaptiveBands( gradients.sections ) : null,
	};
}

/**
 * The track again, with its segments made of the profile's points. Each
 * profile point holds everything a track point does, so an overview keeps
 * every point once instead of twice, and the parsed copies can be freed
 * (security review SR-30). The track itself is left unchanged: the upload
 * page shares point objects between tracks and must not see them altered.
 *
 * @param {Track}   track   Parsed track.
 * @param {Profile} profile Its profile.
 * @return {Track} The same track, holding the profile's points.
 */
export function sharedTrack( track, profile ) {
	let next = 0;
	const segments = track.segments.map( ( segment ) => {
		const points = profile.points.slice( next, next + segment.length );

		next += segment.length;
		return points;
	} );

	return { ...track, segments };
}

/**
 * The colour slot of a ride: 1 to RIDE_COLOURS, repeating. The server
 * uses the same rule for the list (ViewerRenderer::ride_row).
 *
 * @param {number} index The ride's position, from 0.
 * @return {number} Its colour slot.
 */
export function colourSlot( index ) {
	return ( index % RIDE_COLOURS ) + 1;
}

/**
 * Thins a ride's segments to at most about `max` points in all, for the
 * lines drawn while the whole trip is shown. Each segment keeps its first and
 * last point, and gets a share of the points in proportion to its length in
 * points, so a long trip draws quickly without changing its shape on screen.
 *
 * @param {TrackPoint[][]} segments The ride's segments.
 * @param {number}         max      Most points to keep in all (at least 2 per segment are kept).
 * @return {TrackPoint[][]} The thinned segments; segments under 2 points are left out.
 */
export function thinSegments( segments, max ) {
	const drawn = segments.filter( ( segment ) => segment.length >= 2 );
	const total = drawn.reduce( ( sum, segment ) => sum + segment.length, 0 );

	if ( total <= max ) {
		return drawn;
	}

	return drawn.map( ( segment ) => {
		const keep = Math.max(
			2,
			Math.floor( ( max * segment.length ) / total )
		);
		const step = ( segment.length - 1 ) / ( keep - 1 );

		return Array.from(
			{ length: keep },
			( _value, position ) =>
				/** @type {TrackPoint} */ (
					segment[ Math.round( position * step ) ]
				)
		);
	} );
}

/**
 * Totals of a trip.
 *
 * @typedef {Object} TripTotals
 * @property {number}  rides        Rides that could be read.
 * @property {number}  distance     Their distance, in metres.
 * @property {number}  gain         Their climbing, in metres.
 * @property {boolean} hasElevation Whether any of them has elevation data.
 */

/**
 * Adds up the rides that could be read, so the totals agree with the
 * figures in the list (design note, criterion 3).
 *
 * @param {Array<Profile|null>} profiles Each ride's profile, or null if it couldn't be read.
 * @return {TripTotals} The totals.
 */
export function tripTotals( profiles ) {
	const read = profiles.filter( ( profile ) => profile !== null );

	return {
		rides: read.length,
		distance: read.reduce(
			( sum, profile ) => sum + profile.totals.distance,
			0
		),
		gain: read.reduce(
			( sum, profile ) =>
				sum + ( profile.totals.hasElevation ? profile.totals.gain : 0 ),
			0
		),
		hasElevation: read.some( ( profile ) => profile.totals.hasElevation ),
	};
}

/**
 * Where the trip starts and finishes: the first point of the first ride
 * that could be read and the last point of the last one.
 *
 * @param {Array<Profile|null>} profiles Each ride's profile, or null.
 * @return {{start: {lat: number, lon: number}, finish: {lat: number, lon: number}}|null} The ends, or null if no ride could be read.
 */
export function tripEnds( profiles ) {
	const read = profiles.filter( ( profile ) => profile !== null );
	const start = read[ 0 ]?.points[ 0 ];
	const lastPoints = read[ read.length - 1 ]?.points ?? [];
	const finish = lastPoints[ lastPoints.length - 1 ];

	return start && finish
		? {
				start: { lat: start.lat, lon: start.lon },
				finish: { lat: finish.lat, lon: finish.lon },
			}
		: null;
}
