/**
 * Zoom maths for the chart and map: which stretch of the route (the section)
 * is shown, how zooming in and out changes it, and the section's figures,
 * heights and path (drag to zoom design note, docs/features/drag-to-zoom.md).
 *
 * Sections are in metres along the route, like ProfilePoint.distance. The
 * whole route is represented by null, so "not zoomed" needs no special value.
 *
 * @module lib/zoom
 */

/** @typedef {import('./profile.js').ProfilePoint} ProfilePoint */

/**
 * A stretch of the route, in metres from the start.
 *
 * @typedef {Object} Section
 * @property {number} from Start, in metres.
 * @property {number} to   End, in metres (greater than from).
 */

/**
 * A stretch of one track segment inside a section, for drawing on the map.
 *
 * @typedef {Object} SectionPiece
 * @property {number[]}                   indices Points of the segment inside the section, in order.
 * @property {{lat: number, lon: number}} start   Where the piece starts (the section edge or the segment start).
 * @property {{lat: number, lon: number}} end     Where the piece ends.
 */

/** Smallest section, in metres (approved on 2026-12-04). */
export const MIN_SECTION_METRES = 500;

/** Shortest route that can be zoomed, in metres (approved on 2026-12-04). */
export const MIN_ZOOM_ROUTE_METRES = 1000;

/** A drag shorter than this, in screen pixels, counts as a click (approved on 2026-12-04). */
export const CLICK_PIXELS = 10;

/** Rounding allowance, in metres, when comparing section lengths. */
const EPSILON = 1e-6;

/**
 * Whether a route is long enough to zoom.
 *
 * @param {number} total Route length in metres.
 * @return {boolean} Whether zoom controls are offered.
 */
export function canZoom( total ) {
	return Number.isFinite( total ) && total >= MIN_ZOOM_ROUTE_METRES;
}

/**
 * The stretch shown: the section, or the whole route.
 *
 * @param {Section|null} section Section, or null for the whole route.
 * @param {number}       total   Route length in metres.
 * @return {Section} The stretch shown.
 */
export function viewOf( section, total ) {
	return section ?? { from: 0, to: total };
}

/**
 * A window of a given length that contains a point at a given fraction of its
 * width, moved as needed to lie inside the route.
 *
 * @param {number} at       Distance that should stay at the fraction.
 * @param {number} fraction Where `at` sits in the window, from 0 to 1.
 * @param {number} span     Window length, in metres.
 * @param {number} total    Route length in metres.
 * @return {Section|null} The window, or null if it covers the whole route.
 */
function windowAround( at, fraction, span, total ) {
	const length = Math.max( span, MIN_SECTION_METRES );

	if ( length >= total - EPSILON ) {
		return null;
	}

	const from = Math.min(
		total - length,
		Math.max( 0, at - fraction * length )
	);

	return { from, to: from + length };
}

/**
 * The section between two distances, as picked by a drag: ordered, kept
 * inside the route, and widened to the smallest section around its middle.
 *
 * @param {number} a     One end, in metres (may lie beyond the route).
 * @param {number} b     The other end, in metres.
 * @param {number} total Route length in metres.
 * @return {Section|null} The section, or null for the whole route (or if the route can't zoom).
 */
export function fitSection( a, b, total ) {
	if (
		! canZoom( total ) ||
		! Number.isFinite( a ) ||
		! Number.isFinite( b )
	) {
		return null;
	}

	const from = Math.max( 0, Math.min( a, b ) );
	const to = Math.min( total, Math.max( a, b ) );

	if ( to - from < MIN_SECTION_METRES ) {
		return windowAround(
			( from + to ) / 2,
			0.5,
			MIN_SECTION_METRES,
			total
		);
	}

	return from <= 0 && to >= total ? null : { from, to };
}

/**
 * Whether zooming in would show a shorter stretch.
 *
 * @param {Section|null} section Section shown, or null for the whole route.
 * @param {number}       total   Route length in metres.
 * @return {boolean} Whether Zoom in can act.
 */
export function canZoomIn( section, total ) {
	if ( ! canZoom( total ) ) {
		return false;
	}

	const view = viewOf( section, total );

	return view.to - view.from > MIN_SECTION_METRES + EPSILON;
}

/**
 * Halves the stretch shown, keeping a point (the marker) where it is on the
 * chart; without a point inside the stretch, its middle.
 *
 * @param {Section|null} section Section shown, or null for the whole route.
 * @param {number|null}  at      Marker distance in metres, or null.
 * @param {number}       total   Route length in metres.
 * @return {Section|null} The new section, or null if the route can't zoom.
 */
export function zoomIn( section, at, total ) {
	if ( ! canZoom( total ) ) {
		return null;
	}

	const view = viewOf( section, total );
	const span = view.to - view.from;
	const centre =
		at !== null && at >= view.from && at <= view.to
			? at
			: ( view.from + view.to ) / 2;

	return windowAround(
		centre,
		( centre - view.from ) / span,
		span / 2,
		total
	);
}

/**
 * Doubles the stretch shown, around its middle, up to the whole route.
 *
 * @param {Section|null} section Section shown, or null for the whole route.
 * @param {number}       total   Route length in metres.
 * @return {Section|null} The new section, or null for the whole route.
 */
export function zoomOut( section, total ) {
	if ( ! section ) {
		return null;
	}

	return windowAround(
		( section.from + section.to ) / 2,
		0.5,
		( section.to - section.from ) * 2,
		total
	);
}

/**
 * Index of the first distance at or after a value (distances.length if none).
 *
 * @param {number[]} distances Cumulative distances, never decreasing.
 * @param {number}   value     Distance.
 * @return {number} Index.
 */
function firstAtOrAfter( distances, value ) {
	let low = 0;
	let high = distances.length;

	while ( low < high ) {
		const middle = Math.floor( ( low + high ) / 2 );

		if ( ( distances[ middle ] ?? 0 ) < value ) {
			low = middle + 1;
		} else {
			high = middle;
		}
	}

	return low;
}

/**
 * Index of the last distance at or before a value (-1 if none).
 *
 * @param {number[]} distances Cumulative distances, never decreasing.
 * @param {number}   value     Distance.
 * @return {number} Index.
 */
function lastAtOrBefore( distances, value ) {
	let low = 0;
	let high = distances.length;

	while ( low < high ) {
		const middle = Math.floor( ( low + high ) / 2 );

		if ( ( distances[ middle ] ?? 0 ) <= value ) {
			low = middle + 1;
		} else {
			high = middle;
		}
	}

	return low - 1;
}

/**
 * The first and last points inside a section.
 *
 * @param {number[]} distances Cumulative distances, never decreasing.
 * @param {Section}  section   Section.
 * @return {{first: number, last: number}|null} Indexes, or null if no point lies inside.
 */
export function innerRange( distances, section ) {
	const first = firstAtOrAfter( distances, section.from );
	const last = lastAtOrBefore( distances, section.to );

	return first <= last ? { first, last } : null;
}

/**
 * The points to draw for a section: those inside it and one more on each
 * side, so the line reaches the chart's edges (where it is clipped).
 *
 * @param {number[]} distances Cumulative distances, never decreasing, at least one.
 * @param {Section}  section   Section.
 * @return {{start: number, end: number}} First and last index to draw.
 */
export function drawRange( distances, section ) {
	return {
		start: Math.max( 0, firstAtOrAfter( distances, section.from ) - 1 ),
		end: Math.min(
			distances.length - 1,
			lastAtOrBefore( distances, section.to ) + 1
		),
	};
}

/**
 * The section's length, climbing and descent.
 *
 * Gain and loss are counted as in the statistics (lib/profile.js): every rise
 * and fall between consecutive points with an elevation, within a segment. A
 * rise that the section edge cuts is counted in proportion to the part inside,
 * so the figures of consecutive sections add up to the route's totals. A rise
 * with no length (two points at the same distance) counts in the section where
 * it starts, or in the last section if it lies at the very end.
 *
 * @param {ProfilePoint[]} points  Route points.
 * @param {Section}        section Section.
 * @return {{distance: number, gain: number, loss: number}} Metres.
 */
export function sectionFigures( points, section ) {
	const { from, to } = section;
	const total = points[ points.length - 1 ]?.distance ?? 0;
	let gain = 0;
	let loss = 0;
	/** @type {ProfilePoint|null} */
	let previous = null;

	for ( const point of points ) {
		if ( previous && previous.segment !== point.segment ) {
			previous = null;
		}

		if ( point.ele === null ) {
			continue;
		}

		if ( previous && previous.ele !== null ) {
			const change = point.ele - previous.ele;
			const length = point.distance - previous.distance;
			let share = 0;

			if ( length > 0 ) {
				share =
					Math.max(
						0,
						Math.min( point.distance, to ) -
							Math.max( previous.distance, from )
					) / length;
			} else if (
				previous.distance >= from &&
				( previous.distance < to ||
					( previous.distance === to && to >= total && from < to ) )
			) {
				share = 1;
			}

			if ( change > 0 ) {
				gain += change * share;
			} else {
				loss -= change * share;
			}
		}

		previous = point;
	}

	return { distance: to - from, gain, loss };
}

/**
 * Elevation at a distance, interpolated between the nearest points with an
 * elevation on either side in the same segment.
 *
 * @param {ProfilePoint[]} points    Route points.
 * @param {number[]}       distances Their distances.
 * @param {number}         metres    Distance along the route.
 * @return {number|null} Elevation in metres, or null if it can't be worked out.
 */
function elevationAt( points, distances, metres ) {
	let before = lastAtOrBefore( distances, metres );

	while ( before >= 0 && points[ before ]?.ele === null ) {
		before--;
	}

	const low = points[ before ];

	if ( ! low || low.ele === null ) {
		return null;
	}

	if ( low.distance === metres ) {
		return low.ele;
	}

	let after = before + 1;

	while ( after < points.length && points[ after ]?.ele === null ) {
		after++;
	}

	const high = points[ after ];

	if ( ! high || high.ele === null || high.segment !== low.segment ) {
		return null;
	}

	return (
		low.ele +
		( ( high.ele - low.ele ) * ( metres - low.distance ) ) /
			( high.distance - low.distance )
	);
}

/**
 * The lowest and highest elevation within a section, including the heights
 * at its edges, so the chart's elevation axis can fit the section.
 *
 * @param {ProfilePoint[]} points  Route points.
 * @param {Section}        section Section.
 * @return {{min: number, max: number}|null} Metres, or null without elevations.
 */
export function sectionElevations( points, section ) {
	const distances = points.map( ( point ) => point.distance );
	const inner = innerRange( distances, section );
	/** @type {number[]} */
	const heights = [];

	if ( inner ) {
		for ( let index = inner.first; index <= inner.last; index++ ) {
			const ele = points[ index ]?.ele;

			if ( ele !== null && ele !== undefined ) {
				heights.push( ele );
			}
		}
	}

	for ( const edge of [ section.from, section.to ] ) {
		const ele = elevationAt( points, distances, edge );

		if ( ele !== null ) {
			heights.push( ele );
		}
	}

	// A loop, not Math.min( ...heights ): spreading a large ride's heights
	// as arguments overflows the call stack (security review SR-09).
	let min = Infinity;
	let max = -Infinity;

	for ( const height of heights ) {
		min = Math.min( min, height );
		max = Math.max( max, height );
	}

	return heights.length > 0 ? { min, max } : null;
}

/**
 * Position at a distance within a run of points of one segment, interpolated.
 *
 * @param {ProfilePoint[]} points  Route points.
 * @param {number[]}       indices Consecutive indexes of one segment (at least one).
 * @param {number}         metres  Distance, between the run's first and last point.
 * @return {{lat: number, lon: number}} Position.
 */
function positionAt( points, indices, metres ) {
	const first = /** @type {ProfilePoint} */ ( points[ indices[ 0 ] ?? 0 ] );

	for ( let k = 1; k < indices.length; k++ ) {
		const low = /** @type {ProfilePoint} */ (
			points[ indices[ k - 1 ] ?? 0 ]
		);
		const high = /** @type {ProfilePoint} */ (
			points[ indices[ k ] ?? 0 ]
		);

		if ( high.distance >= metres ) {
			const length = high.distance - low.distance;
			const fraction =
				length > 0
					? Math.max( 0, ( metres - low.distance ) / length )
					: 1;

			return {
				lat: low.lat + ( high.lat - low.lat ) * fraction,
				lon: low.lon + ( high.lon - low.lon ) * fraction,
			};
		}
	}

	// A run of a single point: callers keep metres within the run.
	return { lat: first.lat, lon: first.lon };
}

/**
 * Part of a section piece as a line: the positions of some of its points,
 * with the piece's exact start and end added where they belong.
 *
 * @param {ProfilePoint[]} points  Route points.
 * @param {SectionPiece}   piece   The piece.
 * @param {number[]}       indices Points of the piece to draw.
 * @param {boolean}        first   Whether to start at the piece's start.
 * @param {boolean}        last    Whether to end at the piece's end.
 * @return {Array<{lat: number, lon: number}>} Positions, in order.
 */
export function pieceLine( points, piece, indices, first, last ) {
	const line = indices.flatMap( ( index ) => {
		const point = points[ index ];

		return point ? [ { lat: point.lat, lon: point.lon } ] : [];
	} );

	if ( first ) {
		line.unshift( piece.start );
	}

	if ( last ) {
		line.push( piece.end );
	}

	return line;
}

/**
 * The section's path on the map: one piece per track segment it crosses,
 * with exact start and end positions, so the highlighted line starts and ends
 * where the chart does.
 *
 * @param {ProfilePoint[]} points  Route points (at least one).
 * @param {Section}        section Section.
 * @return {SectionPiece[]} Pieces, in route order.
 */
export function sectionPieces( points, section ) {
	const distances = points.map( ( point ) => point.distance );
	const { start, end } = drawRange( distances, section );
	/** @type {SectionPiece[]} */
	const pieces = [];
	/** @type {number[]} */
	let run = [];

	/** Turns the current run of one segment's points into a piece. */
	const close = () => {
		const first = points[ run[ 0 ] ?? 0 ];
		const last = points[ run[ run.length - 1 ] ?? 0 ];

		if (
			first &&
			last &&
			last.distance >= section.from &&
			first.distance <= section.to
		) {
			pieces.push( {
				indices: run.filter( ( index ) => {
					const distance = distances[ index ] ?? 0;

					return distance >= section.from && distance <= section.to;
				} ),
				start: positionAt(
					points,
					run,
					Math.max( section.from, first.distance )
				),
				end: positionAt(
					points,
					run,
					Math.min( section.to, last.distance )
				),
			} );
		}

		run = [];
	};

	for ( let index = start; index <= end; index++ ) {
		const previous = points[ run[ run.length - 1 ] ?? -1 ];

		if ( previous && previous.segment !== points[ index ]?.segment ) {
			close();
		}

		run.push( index );
	}

	close();

	return pieces;
}
