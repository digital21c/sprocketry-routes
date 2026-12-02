/**
 * Settings page enhancements: a colour picker beside each colour field.
 *
 * The text field is the real form field and works without JavaScript. The
 * picker is shown only when this module runs, and copies its choice into the
 * text field; typing a valid colour in the text field moves the picker.
 *
 * @module admin/settings-page
 */

/** A colour the native picker can show. */
const FULL_HEX = /^#[0-9a-f]{6}$/;

/** A colour the settings accept. */
const SHORT_OR_FULL_HEX = /^#(?:[0-9a-f]{3}){1,2}$/;

/**
 * Expands #rgb to #rrggbb, which the native picker needs.
 *
 * @param {string} colour Colour as typed.
 * @return {string|null} #rrggbb, or null if the text is not a valid colour.
 */
export function toPickerColour( colour ) {
	const value = colour.trim().toLowerCase();

	if ( ! SHORT_OR_FULL_HEX.test( value ) ) {
		return null;
	}

	return value.length === 4
		? `#${ value[ 1 ] }${ value[ 1 ] }${ value[ 2 ] }${ value[ 2 ] }${ value[ 3 ] }${ value[ 3 ] }`
		: value;
}

/**
 * Links every colour field on the page to its picker.
 *
 * @param {Element} root The settings page.
 */
export function initSettingsPage( root ) {
	for ( const text of root.querySelectorAll(
		'.spr-routes-settings__colour'
	) ) {
		const swatch = text.nextElementSibling;

		if (
			! ( text instanceof HTMLInputElement ) ||
			! ( swatch instanceof HTMLInputElement ) ||
			! swatch.classList.contains( 'spr-routes-settings__swatch' )
		) {
			continue;
		}

		/** Moves the picker to the text field's colour, if it is valid. */
		const follow = () => {
			const colour = toPickerColour( text.value );

			if ( colour !== null && FULL_HEX.test( colour ) ) {
				swatch.value = colour;
			}
		};

		follow();
		swatch.hidden = false;
		text.addEventListener( 'input', follow );
		swatch.addEventListener( 'input', () => {
			text.value = swatch.value;
			text.dispatchEvent( new Event( 'change', { bubbles: true } ) );
		} );
	}
}
