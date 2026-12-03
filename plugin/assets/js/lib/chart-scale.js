/**
 * Chart maths: axis ranges and ticks, downsampling, and mapping between a
 * position on the chart and a point on the route.
 *
 * @module lib/chart-scale
 */

/**
 * An axis: its range and the values to label.
 *
 * @typedef {Object} Axis
 * @property {number}   min   Lowest value shown.
 * @property {number}   max   Highest value shown.
 * @property {number}   step  Distance between ticks.
 * @property {number[]} ticks Values to label, from min to max inclusive.
 */

/**
 * Rounds a step up to 1, 2 or 5 times a power of ten.
 *
 * @param {number} rough Rough step, greater than zero.
 * @return {number} A "nice" step at least as large as rough.
 */
export function niceStep( rough ) {
	const power = 10 ** Math.floor( Math.log10( rough ) );
	const scaled = rough / power;

	// A tiny tolerance absorbs floating-point error (e.g. 2.0000000001).
	for ( const nice of [ 1, 2, 5 ] ) {
		if ( scaled <= nice * ( 1 + 1e-9 ) ) {
			return nice * power;
		}
	}

	return 10 * power;
}

/**
 * Builds tick values from min to max in steps, rounding away float error.
 *
 * @param {number} min  First tick.
 * @param {number} max  Last tick.
 * @param {number} step Step between ticks.
 * @return {number[]} Ticks.
 */
function ticksBetween( min, max, step ) {
	const decimals = Math.max( 0, -Math.floor( Math.log10( step ) ) + 1 );
	const count = Math.round( ( max - min ) / step );

	return Array.from( { length: count + 1 }, ( _, index ) =>
		Number( ( min + index * step ).toFixed( decimals ) )
	);
}

/**
 * Elevation axis covering the data, with a minimum span so flat rides do not
 * look mountainous.
 *
 * @param {number} low     Lowest elevation, in the display unit.
 * @param {number} high    Highest elevation, in the display unit.
 * @param {number} minSpan Smallest range to show, in the display unit (at least 1).
 * @return {Axis} The axis, with about four to six ticks.
 */
export function elevationAxis( low, high, minSpan ) {
	const span = Math.max( high - low, minSpan, 1 );
	const centre = ( low + high ) / 2;
	const step = niceStep( span / 4 );
	const min = Math.floor( ( centre - span / 2 ) / step ) * step;
	const max = Math.ceil( ( centre + span / 2 ) / step ) * step;

	return { min, max, step, ticks: ticksBetween( min, max, step ) };
}

/**
 * Distance axis from the start of the route (or of a section) to its end.
 *
 * The ticks fall at round distances, so the first and last may fall short of
 * the ends; the axis still spans exactly start to end, so the profile fills
 * the chart.
 *
 * @param {number} total   End, in the display unit (greater than start).
 * @param {number} [start] Start, in the display unit; 0 for the whole route.
 * @return {Axis} The axis, with about four ticks.
 */
export function distanceAxis( total, start = 0 ) {
	const step = niceStep( ( total - start ) / 4 );
	// The allowance keeps a tick exactly at the start despite rounding (0.6 / 0.2).
	const first = Math.ceil( start / step - 1e-9 ) * step;
	const last = Math.floor( total / step + 1e-9 ) * step;

	return {
		min: start,
		max: total,
		step,
		ticks: ticksBetween( first, last, step ),
	};
}

/**
 * Index of the point nearest to a distance along the route.
 *
 * @param {number[]} distances Cumulative distances, never decreasing, at least one.
 * @param {number}   target    Distance to find.
 * @return {number} Index of the nearest point.
 */
export function indexAtDistance( distances, target ) {
	let low = 0;
	let high = distances.length - 1;

	while ( high - low > 1 ) {
		const middle = Math.floor( ( low + high ) / 2 );

		if ( ( distances[ middle ] ?? 0 ) <= target ) {
			low = middle;
		} else {
			high = middle;
		}
	}

	const below = Math.abs( target - ( distances[ low ] ?? 0 ) );
	const above = Math.abs( ( distances[ high ] ?? 0 ) - target );

	return above < below ? high : low;
}

/**
 * Indexes of at most maxPoints points, evenly spaced by distance, always
 * including the first and last point. Used to draw large files quickly; the
 * linked dot still uses every point.
 *
 * @param {number[]} distances Cumulative distances, never decreasing.
 * @param {number}   maxPoints Most points to keep (at least 2).
 * @return {number[]} Increasing indexes into distances.
 */
export function downsample( distances, maxPoints ) {
	const count = distances.length;

	if ( count <= maxPoints ) {
		return Array.from( { length: count }, ( _, index ) => index );
	}

	const total = distances[ count - 1 ] ?? 0;
	/** @type {Set<number>} */
	const chosen = new Set( [ 0, count - 1 ] );

	for ( let slot = 1; slot < maxPoints - 1; slot++ ) {
		chosen.add(
			indexAtDistance( distances, ( total * slot ) / ( maxPoints - 1 ) )
		);
	}

	return [ ...chosen ].sort( ( a, b ) => a - b );
}

/**
 * Maps a value to a position along an axis drawn from start to end pixels.
 *
 * @param {number} value Value on the axis.
 * @param {Axis}   axis  The axis.
 * @param {number} start Pixel position of axis.min.
 * @param {number} end   Pixel position of axis.max.
 * @return {number} Pixel position.
 */
export function toPixel( value, axis, start, end ) {
	const range = axis.max - axis.min;

	return range === 0
		? start
		: start + ( ( value - axis.min ) / range ) * ( end - start );
}

/**
 * Maps a pixel position back to a value, clamped to the axis.
 *
 * @param {number} pixel Pixel position.
 * @param {Axis}   axis  The axis.
 * @param {number} start Pixel position of axis.min.
 * @param {number} end   Pixel position of axis.max.
 * @return {number} Value between axis.min and axis.max.
 */
export function fromPixel( pixel, axis, start, end ) {
	const fraction = end === start ? 0 : ( pixel - start ) / ( end - start );
	const clamped = Math.min( 1, Math.max( 0, fraction ) );

	return axis.min + clamped * ( axis.max - axis.min );
}

/**
 * Maps a pointer's horizontal screen position to the drawing's own x coordinate.
 *
 * The chart keeps its shape, so when its box is a different shape the browser
 * scales the drawing to fit and centres it. In full screen the box is wide and
 * short, which leaves empty space left and right of the drawing; ignoring that
 * space would put the chart's ends well inside the pointer's reach.
 *
 * @param {number}                                          clientX Pointer x in screen pixels.
 * @param {{ left: number, width: number, height: number }} box     The chart's box on screen.
 * @param {number}                                          width   Drawing width (viewBox units).
 * @param {number}                                          height  Drawing height (viewBox units).
 * @return {number|null} The x coordinate in viewBox units, or null if the box has no size yet.
 */
export function toDrawingX( clientX, box, width, height ) {
	if ( ! ( box.width > 0 && box.height > 0 && width > 0 && height > 0 ) ) {
		return null;
	}

	const scale = Math.min( box.width / width, box.height / height );
	const margin = ( box.width - width * scale ) / 2;

	return ( clientX - box.left - margin ) / scale;
}
