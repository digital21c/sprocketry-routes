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
 * @property {(metres: number) => string}            distance        E.g. "42.8 km".
 * @property {(metres: number) => string}            axisDistance    Axis label without unit, e.g. "40" or "2.5".
 * @property {(metres: number|null) => string}       elevation       E.g. "338 m", or the not-available text.
 * @property {(value: number) => string}             axisElevation   Axis label in the elevation unit, e.g. "100".
 * @property {() => string}                          distanceSymbol  The distance unit's symbol in the site's language, e.g. "km".
 * @property {() => string}                          elevationSymbol The elevation unit's symbol in the site's language, e.g. "m".
 * @property {(milliseconds: number|null) => string} duration        E.g. "5 h 46 min", or the not-available text.
 * @property {(fraction: number) => string}          gradient        A gradient as a whole percentage, e.g. "6%" (formatted for the locale).
 */

/**
 * A language tag the browser's number and date formats accept.
 *
 * WordPress locales become tags such as "pt-PT-ao90" that Intl refuses with
 * an error, which used to stop a map partway through starting (code review
 * CR-07). Every locale is passed through here once, where the configuration
 * is read, so no format anywhere can fail on it.
 *
 * @param {string} tag BCP 47 language tag from the server.
 * @return {string} The tag, or "en" if the browser cannot use it.
 */
export function usableLocale( tag ) {
	try {
		new Intl.NumberFormat( tag );
		new Intl.DateTimeFormat( tag );

		return tag === '' ? 'en' : tag;
	} catch {
		return 'en';
	}
}

/**
 * Creates a number format, falling back to plain English for unknown locales.
 *
 * @param {string}                   locale  BCP 47 language tag.
 * @param {Intl.NumberFormatOptions} options Format options.
 * @return {Intl.NumberFormat} The format.
 */
function numberFormat( locale, options ) {
	return new Intl.NumberFormat( usableLocale( locale ), options );
}

/**
 * Intl's names for the units the plugin shows.
 */
const UNIT_NAMES = Object.freeze( {
	km: 'kilometer',
	mi: 'mile',
	m: 'meter',
	ft: 'foot',
} );

/**
 * The unit symbol a unit format writes, e.g. "km".
 *
 * @param {Intl.NumberFormat} format A format with style "unit".
 * @return {string} The symbol in the format's language.
 */
function unitSymbol( format ) {
	return (
		format
			.formatToParts( 1 )
			.filter( ( part ) => part.type === 'unit' )
			.map( ( part ) => part.value )
			.join( '' ) || ''
	);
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
	const whole = numberFormat( options.locale, { maximumFractionDigits: 0 } );
	const axis = numberFormat( options.locale, { maximumFractionDigits: 2 } );
	const percent = numberFormat( options.locale, {
		style: 'percent',
		maximumFractionDigits: 0,
	} );
	const distanceUnit = options.distanceUnit;
	const elevationUnit = options.elevationUnit;
	// Unit symbols come from the browser's formats for the site's language,
	// so they follow it like the numbers do (code review CR-34).
	const distanceFormat = numberFormat( options.locale, {
		style: 'unit',
		unit: UNIT_NAMES[ distanceUnit ],
		unitDisplay: 'short',
		minimumFractionDigits: 1,
		maximumFractionDigits: 1,
	} );
	const elevationFormat = numberFormat( options.locale, {
		style: 'unit',
		unit: UNIT_NAMES[ elevationUnit ],
		unitDisplay: 'short',
		maximumFractionDigits: 0,
	} );

	return {
		distance: ( metres ) =>
			distanceFormat.format( toDistanceUnit( metres, distanceUnit ) ),
		axisDistance: ( metres ) =>
			axis.format( toDistanceUnit( metres, distanceUnit ) ),
		elevation: ( metres ) =>
			metres === null
				? options.notAvailable
				: elevationFormat.format(
						toElevationUnit( metres, elevationUnit )
					),
		distanceSymbol: () => unitSymbol( distanceFormat ),
		elevationSymbol: () => unitSymbol( elevationFormat ),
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
 * Formats a fractional change as a signed percentage, e.g. "-0.4%" in English (the sign and spacing follow the locale).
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
