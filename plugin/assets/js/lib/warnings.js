/**
 * Words data warnings for editors. Shared by the viewer's editor notice and
 * the shortcode check page, so both say exactly the same thing.
 *
 * @module lib/warnings
 */

import { fill, usableLocale } from './format.js';

/** @typedef {import('./checks.js').Warning} Warning */

/** Translation key for each kind of warning. */
const TEMPLATES = Object.freeze(
	/** @type {Record<Warning['kind'], string>} */ ( {
		elevation: 'warnElevation',
		timeBackward: 'warnTimeBackward',
		timeFuture: 'warnTimeFuture',
		speed: 'warnSpeed',
		jump: 'warnJump',
		emptySegment: 'warnEmptySegment',
		timeMissing: 'warnTimeMissing',
	} )
);

/**
 * Turns data warnings into messages.
 *
 * Figures use fixed English formatting (a decimal point), as the notices on
 * posts always have; the messages around them are translated.
 *
 * @param {Warning[]}              warnings Warnings.
 * @param {Record<string, string>} strings  Translated templates.
 * @param {string}                 [locale] BCP 47 language tag for the numbers (code review CR-34); English if absent.
 * @return {string[]} One message per warning.
 */
export function warningMessages( warnings, strings, locale = 'en' ) {
	const decimal = new Intl.NumberFormat( usableLocale( locale ), {
		minimumFractionDigits: 1,
		maximumFractionDigits: 1,
	} );
	const whole = new Intl.NumberFormat( usableLocale( locale ), {
		maximumFractionDigits: 0,
	} );

	return warnings.map( ( warning ) => {
		const key = TEMPLATES[ warning.kind ];

		return fill( strings[ key ] ?? key, {
			km: decimal.format( ( warning.distance ?? 0 ) / 1000 ),
			speed: whole.format( warning.speed ?? 0 ),
			jump: whole.format( warning.jump ?? 0 ),
			count: whole.format( warning.count ?? 0 ),
		} );
	} );
}
