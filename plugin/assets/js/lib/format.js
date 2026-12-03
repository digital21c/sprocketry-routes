/**
 * Unit conversion and number formatting in the site's language.
 *
 * Replaces GPX Viewer's forced decimal comma: numbers follow the site
 * language (e.g. "42.8 km" for English (Australia)).
 *
 * @module lib/format
 */

/** Metres in one mile. */
export const METRES_PER_MILE = 1609.344;

/** Metres in one foot. */
export const METRES_PER_FOOT = 0.3048;

/**
 * Converts metres to the distance unit (kilometres or miles).
 *
 * @param {number}    metres Distance in metres.
 * @param {'km'|'mi'} unit   Target unit.
 * @return {number} Distance in the unit.
 */
export function toDistanceUnit( metres, unit ) {
	return unit === 'mi' ? metres / METRES_PER_MILE : metres / 1000;
}

/**
 * Converts a distance in the distance unit back to metres.
 *
 * @param {number}    value Distance in the unit.
 * @param {'km'|'mi'} unit  Unit of the value.
 * @return {number} Metres.
 */
export function fromDistanceUnit( value, unit ) {
	return unit === 'mi' ? value * METRES_PER_MILE : value * 1000;
}

/**
 * Converts metres to the elevation unit (metres or feet).
 *
 * @param {number}   metres Elevation in metres.
 * @param {'m'|'ft'} unit   Target unit.
 * @return {number} Elevation in the unit.
 */
export function toElevationUnit( metres, unit ) {
	return unit === 'ft' ? metres / METRES_PER_FOOT : metres;
}

/**
 * Converts an elevation in the elevation unit back to metres.
 *
 * @param {number}   value Elevation in the unit.
 * @param {'m'|'ft'} unit  Unit of the value.
 * @return {number} Metres.
 */
export function fromElevationUnit( value, unit ) {
	return unit === 'ft' ? value * METRES_PER_FOOT : value;
}

/**
 * Fills {placeholders} in a translated template.
 *
 * The result is plain text and must be inserted with textContent.
 *
 * @param {string}                          template Template such as "{hours} h {minutes} min".
 * @param {Record<string, string | number>} values   Replacement values.
 * @return {string} Filled text; unknown placeholders are left as they are.
 */
export function fill( template, values ) {
	return template.replace( /\{(\w+)\}/g, ( match, key ) =>
		Object.hasOwn( values, key ) ? String( values[ key ] ) : match
	);
}

/**
 * Formatting options for a viewer.
 *
 * @typedef {Object} FormatOptions
 * @property {string}    locale        BCP 47 language tag, e.g. "en-AU".
 * @property {'km'|'mi'} distanceUnit  Distance unit.
 * @property {'m'|'ft'}  elevationUnit Elevation unit.
 * @property {string}    durationText  Template with {hours} and {minutes}.
 * @property {string}    notAvailable  Text shown for missing values.
 */

/**
 * Formatters for one viewer.
 *
 * @typedef {Object} Formatter
 * @property {(metres: number) => string}            distance      E.g. "42.8 km".
 * @property {(metres: number) => string}            axisDistance  Axis label without unit, e.g. "40" or "2.5".
 * @property {(metres: number|null) => string}       elevation     E.g. "338 m", or the not-available text.
 * @property {(value: number) => string}             axisElevation Axis label in the elevation unit, e.g. "100".
 * @property {(milliseconds: number|null) => string} duration      E.g. "5 h 46 min", or the not-available text.
 * @property {(fraction: number) => string}          gradient      A gradient as a whole percentage, e.g. "6%" (formatted for the locale).
 */

/**
 * Creates a number format, falling back to plain English for unknown locales.
 *
 * @param {string}                   locale  BCP 47 language tag.
 * @param {Intl.NumberFormatOptions} options Format options.
 * @return {Intl.NumberFormat} The format.
 */
function numberFormat( locale, options ) {
	try {
		return new Intl.NumberFormat( locale, options );
	} catch {
		return new Intl.NumberFormat( 'en', options );
	}
}

/**
 * Creates the formatters for a viewer.
 *
 * Distances show one decimal place and elevations whole numbers, as approved.
 *
 * @param {FormatOptions} options Formatting options.
 * @return {Formatter} Formatters.
 */
export function createFormatter( options ) {
	const oneDecimal = numberFormat( options.locale, {
		minimumFractionDigits: 1,
		maximumFractionDigits: 1,
	} );
	const whole = numberFormat( options.locale, { maximumFractionDigits: 0 } );
	const axis = numberFormat( options.locale, { maximumFractionDigits: 2 } );
	const percent = numberFormat( options.locale, {
		style: 'percent',
		maximumFractionDigits: 0,
	} );
	const distanceUnit = options.distanceUnit;
	const elevationUnit = options.elevationUnit;

	return {
		distance: ( metres ) =>
			`${ oneDecimal.format( toDistanceUnit( metres, distanceUnit ) ) } ${ distanceUnit }`,
		axisDistance: ( metres ) =>
			axis.format( toDistanceUnit( metres, distanceUnit ) ),
		elevation: ( metres ) =>
			metres === null
				? options.notAvailable
				: `${ whole.format(
						toElevationUnit( metres, elevationUnit )
					) } ${ elevationUnit }`,
		axisElevation: ( value ) => whole.format( value ),
		duration: ( milliseconds ) => {
			if ( milliseconds === null ) {
				return options.notAvailable;
			}

			// Whole minutes, seconds dropped, as GPX Viewer showed them (e.g. 5:46).
			const totalMinutes = Math.floor( milliseconds / 60000 );

			return fill( options.durationText, {
				hours: whole.format( Math.floor( totalMinutes / 60 ) ),
				minutes: totalMinutes % 60,
			} );
		},
		// "-0%" for a gentle descent would read oddly; rounding to zero shows "0%".
		gradient: ( fraction ) =>
			percent.format( Math.round( fraction * 100 ) / 100 || 0 ),
	};
}

/**
 * Formats a file size, e.g. "1.2 MB", "31.0 KB" or "512 B".
 *
 * @param {number} bytes  Size in bytes.
 * @param {string} locale BCP 47 language tag.
 * @return {string} Size with unit.
 */
export function formatBytes( bytes, locale ) {
	if ( bytes < 1024 ) {
		return `${ numberFormat( locale, {} ).format( bytes ) } B`;
	}

	const oneDecimal = numberFormat( locale, {
		minimumFractionDigits: 1,
		maximumFractionDigits: 1,
	} );

	return bytes < 1024 * 1024
		? `${ oneDecimal.format( bytes / 1024 ) } KB`
		: `${ oneDecimal.format( bytes / ( 1024 * 1024 ) ) } MB`;
}

/**
 * Formats a fractional change as a signed percentage, e.g. "−0.4 %".
 *
 * @param {number} fraction Change as a fraction (−0.004 for −0.4 %).
 * @param {string} locale   BCP 47 language tag.
 * @return {string} Percentage; "0.0 %" for no change.
 */
export function formatChange( fraction, locale ) {
	const format = numberFormat( locale, {
		style: 'percent',
		minimumFractionDigits: 1,
		maximumFractionDigits: 1,
		signDisplay: 'exceptZero',
	} );

	return format.format( fraction );
}
