/**
 * Gradients along a route, for colouring the chart and the track (viewer
 * polish design note, section 2A, as revised on 2026-12-03).
 *
 * A gradient is rise over horizontal run (the tangent, as on road signs).
 * GPS elevations jump about from point to point, so the gradient is worked
 * out over sections of about 200 m: a section runs from one point with an
 * elevation to the first point with an elevation at least 200 m further on,
 * and its gradient is the change in elevation over that horizontal
 * distance. Consecutive sections share their end points, so the whole route
 * is covered, and a glitch at one point can only affect the sections that
 * meet at it. The file itself is never changed: this is display only.
 *
 * @module lib/gradient
 */

/** @typedef {import('./profile.js').ProfilePoint} ProfilePoint */

/** Shortest section over which a gradient is worked out, in metres. */
export const SECTION_METRES = 200;

/** Largest gradient shown, either way, so one glitch cannot swamp the colours. */
export const MAX_GRADIENT = 0.4;

/** Lower limit of the fixed flat band, −2 % (inclusive). */
export const FLAT_FROM = -0.02;

/** Upper limit of the fixed flat band, 3 % (exclusive). */
export const FLAT_TO = 0.03;

/**
 * The seven bands, from steepest descent to steepest climb.
 *
 * @type {ReadonlyArray<Band>}
 */
export const BAND_KEYS = Object.freeze( [
	'descent-3',
	'descent-2',
	'descent-1',
	'flat',
	'climb-1',
	'climb-2',
	'climb-3',
] );

/**
 * Shares of the climbing (or descending) distance in the gentlest band and in
 * the gentlest two bands together: half, then half plus a third.
 */
const SPLITS = Object.freeze( [ 1 / 2, 5 / 6 ] );

/**
 * A gradient band. Climbs and descents each have three bands, numbered from
 * the gentlest (1) to the steepest (3).
 *
 * @typedef {'descent-3'|'descent-2'|'descent-1'|'flat'|'climb-1'|'climb-2'|'climb-3'} Band
 */

/**
 * The range a band covers on one ride.
 *
 * @typedef {Object} BandRange
 * @property {Band}        key    Band.
 * @property {number}      from   Gradient where the band starts, nearest to flat.
 * @property {number|null} to     Gradient where the band ends, away from flat; null when nothing steeper is used on this ride.
 * @property {number}      metres Distance of the ride in this band.
 */

/**
 * Bands fitted to one ride.
 *
 * @typedef {Object} BandScale
 * @property {(gradient: number) => Band} bandOf Band of a gradient.
 * @property {BandRange[]}                ranges Bands the ride uses, from steepest descent to steepest climb.
 */

/**
 * One section of the route.
 *
 * @typedef {Object} Section
 * @property {number} start    Distance where it starts, in metres.
 * @property {number} end      Distance where it ends, in metres.
 * @property {number} gradient Rise over run (0.06 for 6 %), capped at ±MAX_GRADIENT.
 */

/**
 * Gradients for a route.
 *
 * @typedef {Object} Gradients
 * @property {Section[]}          sections Sections in route order.
 * @property {Array<number|null>} perPoint Gradient of the section each point starts or lies in, by point index; null where none can be worked out.
 */

/**
 * Works out the gradients along a route.
 *
 * Sections never span the gap between two track segments, which is not part
 * of the ride.
 *
 * @param {ProfilePoint[]} points          Route points in order.
 * @param {number}         [sectionMetres] Shortest section, in metres.
 * @return {Gradients} Sections and the gradient at each point.
 */
export function computeGradients( points, sectionMetres = SECTION_METRES ) {
	/** @type {Section[]} */
	const sections = [];
	/** @type {Array<number|null>} */
	const perPoint = points.map( () => null );

	/**
	 * Closes a section between two points with an elevation.
	 *
	 * @param {number} from Index of the first point.
	 * @param {number} to   Index of the last point.
	 */
	const close = ( from, to ) => {
		// Both points exist and have an elevation: the callers only pass such points.
		const a = /** @type {ProfilePoint & {ele: number}} */ (
			points[ from ]
		);
		const b = /** @type {ProfilePoint & {ele: number}} */ ( points[ to ] );
		const run = b.distance - a.distance;
		const raw = run > 0 ? ( b.ele - a.ele ) / run : 0;
		// Rounded to a hundredth of a percent, so sections that are effectively
		// equal compare as equal (and are never split between bands).
		const gradient =
			Math.round(
				Math.max( -MAX_GRADIENT, Math.min( MAX_GRADIENT, raw ) ) * 10000
			) / 10000 || 0;

		sections.push( { start: a.distance, end: b.distance, gradient } );

		for ( let index = from; index < to; index++ ) {
			perPoint[ index ] = gradient;
		}

		// The last point of the route (or segment) takes its section's gradient.
		perPoint[ to ] ??= gradient;
	};

	/** @type {number|null} First point of the open section. */
	let from = null;
	/** @type {number|null} Last point with an elevation in the open section. */
	let last = null;

	for ( let index = 0; index < points.length; index++ ) {
		const point = /** @type {ProfilePoint} */ ( points[ index ] );
		const start = from === null ? null : points[ from ];

		if ( point.ele === null ) {
			continue;
		}

		if ( from === null || ! start || start.segment !== point.segment ) {
			// A short stretch left at the end of a segment forms its own, shorter section.
			if ( from !== null && last !== null && last > from ) {
				close( from, last );
			}

			from = index;
			last = index;
			continue;
		}

		last = index;

		if ( point.distance - start.distance >= sectionMetres ) {
			close( from, index );
			from = index;
		}
	}

	if ( from !== null && last !== null && last > from ) {
		close( from, last );
	}

	return { sections, perPoint };
}

/**
 * The steepest climbing section.
 *
 * @param {Gradients} gradients Gradients.
 * @return {Section|null} The section with the largest positive gradient, or null if the route never climbs.
 */
export function steepestSection( gradients ) {
	/** @type {Section|null} */
	let steepest = null;

	for ( const section of gradients.sections ) {
		if (
			section.gradient > 0 &&
			( steepest === null || section.gradient > steepest.gradient )
		) {
			steepest = section;
		}
	}

	return steepest;
}

/**
 * Consecutive points of the same band, for colouring with as few shapes as
 * possible.
 *
 * Each run lists point indices; neighbouring runs share their boundary point,
 * so the coloured pieces join up without gaps.
 *
 * @param {Array<number|null>}         perPoint Gradient at each point.
 * @param {number[]}                   indices  Points to use, in route order (e.g. those drawn).
 * @param {(gradient: number) => Band} bandOf   Band of a gradient (from adaptiveBands).
 * @return {Array<{band: Band, indices: number[]}>} Runs in route order; points without a gradient are left out.
 */
export function bandRuns( perPoint, indices, bandOf ) {
	/** @type {Array<{band: Band, indices: number[]}>} */
	const runs = [];
	/** @type {{band: Band, indices: number[]}|undefined} */
	let current;

	for ( const index of indices ) {
		const gradient = perPoint[ index ];

		if ( gradient === null || gradient === undefined ) {
			current = undefined;
			continue;
		}

		const band = bandOf( gradient );

		if ( current && current.band === band ) {
			current.indices.push( index );
			continue;
		}

		const previous = current?.indices[ current.indices.length - 1 ];

		current = {
			band,
			indices: previous === undefined ? [ index ] : [ previous, index ],
		};
		runs.push( current );
	}

	return runs;
}

/**
 * Where a set of sections divides into the gentlest half, the next third and
 * the steepest sixth, measured by distance.
 *
 * Sections are sorted by steepness and laid end to end. Sections of equal
 * steepness form one group, and each group goes in the band where its middle
 * falls, so a group that straddles a split goes to whichever band holds more
 * of it. A threshold is the steepness of the first group whose middle lies
 * beyond the split. Equal sections are never split, and a ride whose climbs
 * are all equally steep (middle exactly at the half) stays in the gentlest band.
 *
 * @param {Array<{steepness: number, metres: number}>} sections Climbing or descending sections; steepness is positive.
 * @return {[number, number]} The two thresholds; Infinity where a band is not reached.
 */
function thresholds( sections ) {
	const sorted = [ ...sections ].sort(
		( a, b ) => a.steepness - b.steepness
	);
	const total = sorted.reduce( ( sum, section ) => sum + section.metres, 0 );
	const found = SPLITS.map( () => Number.POSITIVE_INFINITY );
	let before = 0;
	let index = 0;

	while ( index < sorted.length && total > 0 ) {
		const steepness = /** @type {{steepness: number}} */ ( sorted[ index ] )
			.steepness;
		let metres = 0;

		// The whole group of sections with this steepness.
		while ( sorted[ index ]?.steepness === steepness ) {
			metres += /** @type {{metres: number}} */ ( sorted[ index ] )
				.metres;
			index++;
		}

		const middle = before + metres / 2;

		SPLITS.forEach( ( share, split ) => {
			if (
				middle > total * share &&
				found[ split ] === Number.POSITIVE_INFINITY
			) {
				found[ split ] = steepness;
			}
		} );

		before += metres;
	}

	return [
		/** @type {number} */ ( found[ 0 ] ),
		/** @type {number} */ ( found[ 1 ] ),
	];
}

/**
 * Fits the bands to a ride: flat stays fixed at −2 to 3 %, and the climbing
 * and descending distance are each split into the gentlest half, the next
 * third and the steepest sixth (product manager, 2026-12-03).
 *
 * @param {Section[]} sections The ride's sections (from computeGradients).
 * @return {BandScale} The bands.
 */
export function adaptiveBands( sections ) {
	const climbs = sections
		.filter( ( section ) => section.gradient >= FLAT_TO )
		.map( ( section ) => ( {
			steepness: section.gradient,
			metres: section.end - section.start,
		} ) );
	const descents = sections
		.filter( ( section ) => section.gradient < FLAT_FROM )
		.map( ( section ) => ( {
			steepness: -section.gradient,
			metres: section.end - section.start,
		} ) );
	const [ climb2, climb3 ] = thresholds( climbs );
	const [ descent2, descent3 ] = thresholds( descents );

	/**
	 * The band of a gradient on this ride.
	 *
	 * @param {number} gradient Rise over run.
	 * @return {Band} The band.
	 */
	const bandOf = ( gradient ) => {
		if ( gradient >= FLAT_TO ) {
			if ( gradient < climb2 ) {
				return 'climb-1';
			}

			return gradient < climb3 ? 'climb-2' : 'climb-3';
		}

		if ( gradient < FLAT_FROM ) {
			if ( -gradient < descent2 ) {
				return 'descent-1';
			}

			return -gradient < descent3 ? 'descent-2' : 'descent-3';
		}

		return 'flat';
	};

	/** @type {Record<Band, number>} */
	const metres = {
		'descent-3': 0,
		'descent-2': 0,
		'descent-1': 0,
		flat: 0,
		'climb-1': 0,
		'climb-2': 0,
		'climb-3': 0,
	};

	for ( const section of sections ) {
		metres[ bandOf( section.gradient ) ] += section.end - section.start;
	}

	/** @type {Record<Band, [number, number|null]>} */
	const limits = {
		'descent-3': [ -descent3, null ],
		'descent-2': [ -descent2, -descent3 ],
		'descent-1': [ FLAT_FROM, -descent2 ],
		flat: [ FLAT_FROM, FLAT_TO ],
		'climb-1': [ FLAT_TO, climb2 ],
		'climb-2': [ climb2, climb3 ],
		'climb-3': [ climb3, null ],
	};

	return {
		bandOf,
		ranges: BAND_KEYS.filter( ( key ) => metres[ key ] > 0 ).map(
			( key ) => {
				const to = limits[ key ][ 1 ];

				// A band whose steeper neighbours are unused has no upper end.
				return {
					key,
					from: limits[ key ][ 0 ],
					to: to === null || ! Number.isFinite( to ) ? null : to,
					metres: metres[ key ],
				};
			}
		),
	};
}
