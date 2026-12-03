/**
 * The chart's text summary for screen-reader users (viewer polish design
 * note, section 2E): the shape of the route in a few sentences, in the map's
 * current units.
 *
 * @module lib/summary
 */

import { fill } from './format.js';
import { steepestSection } from './gradient.js';

/** @typedef {import('./profile.js').Profile} Profile */
/** @typedef {import('./profile.js').ProfilePoint} ProfilePoint */
/** @typedef {import('./gradient.js').Gradients} Gradients */
/** @typedef {import('./format.js').Formatter} Formatter */

/**
 * Describes a route's elevation profile in words.
 *
 * @param {Profile}                profile   Route profile.
 * @param {Gradients}              gradients Gradients along the route.
 * @param {Formatter}              formatter Number formatting in the map's units.
 * @param {Record<string, string>} strings   Translated sentence templates.
 * @return {string} The summary.
 */
export function chartSummary( profile, gradients, formatter, strings ) {
	const { totals } = profile;
	const distance = formatter.distance( totals.distance );
	const withElevation = /** @type {Array<ProfilePoint & {ele: number}>} */ (
		profile.points.filter( ( point ) => point.ele !== null )
	);
	const first = withElevation[ 0 ];
	const last = withElevation[ withElevation.length - 1 ];

	if ( ! totals.hasElevation || ! first || ! last ) {
		return fill( strings.summaryNoElevation ?? '{distance}', { distance } );
	}

	// The first lowest and first highest points along the route.
	let low = first;
	let high = first;

	for ( const point of withElevation ) {
		low = point.ele < low.ele ? point : low;
		high = point.ele > high.ele ? point : high;
	}

	const sentences = [
		fill( strings.summaryRoute ?? '{distance}', { distance } ),
		fill( strings.summaryEnds ?? '{start} {finish}', {
			start: formatter.elevation( first.ele ),
			finish: formatter.elevation( last.ele ),
		} ),
		fill( strings.summaryExtremes ?? '{low} {lowAt} {high} {highAt}', {
			low: formatter.elevation( low.ele ),
			lowAt: formatter.distance( low.distance ),
			high: formatter.elevation( high.ele ),
			highAt: formatter.distance( high.distance ),
		} ),
		fill( strings.summaryClimb ?? '{gain} {loss}', {
			gain: formatter.elevation( totals.gain ),
			loss: formatter.elevation( totals.loss ),
		} ),
	];
	const steepest = steepestSection( gradients );

	if ( steepest ) {
		sentences.push(
			fill( strings.summarySteepest ?? '{gradient} {at}', {
				gradient: formatter.gradient( steepest.gradient ),
				at: formatter.distance( steepest.start ),
			} )
		);
	}

	return sentences.join( ' ' );
}
