/**
 * Unit tests for admin/settings-page.js: the colour picker beside each colour field.
 */

import { describe, expect, it } from 'vitest';

import {
	initSettingsPage,
	toPickerColour,
} from '../../../../plugin/assets/js/admin/settings-page.js';

/**
 * Builds a page with one colour field and its hidden picker.
 *
 * @param {string} value Text field value.
 * @return {{root: HTMLElement, text: HTMLInputElement, swatch: HTMLInputElement}} Elements.
 */
function page( value ) {
	const root = document.createElement( 'div' );

	root.innerHTML =
		'<input type="text" class="spr-routes-settings__colour"> <input type="color" class="spr-routes-settings__swatch" hidden>';

	const text = /** @type {HTMLInputElement} */ (
		root.querySelector( '.spr-routes-settings__colour' )
	);
	const swatch = /** @type {HTMLInputElement} */ (
		root.querySelector( '.spr-routes-settings__swatch' )
	);

	text.value = value;

	return { root, text, swatch };
}

describe( 'toPickerColour', () => {
	it.each( [
		[ '#00ff00', '#00ff00' ],
		[ ' #0F0 ', '#00ff00' ],
		[ '#abc', '#aabbcc' ],
		[ 'red', null ],
		[ '#12345', null ],
		[ '<script>', null ],
		[ '', null ],
	] )( 'reads %j as %j', ( input, expected ) => {
		expect( toPickerColour( input ) ).toBe( expected );
	} );
} );

describe( 'initSettingsPage', () => {
	it( 'shows the picker at the field colour', () => {
		const { root, swatch } = page( '#f00' );

		initSettingsPage( root );

		expect( swatch.hidden ).toBe( false );
		expect( swatch.value ).toBe( '#ff0000' );
	} );

	it( 'copies a picked colour into the text field', () => {
		const { root, text, swatch } = page( '#00ff00' );
		let changes = 0;

		text.addEventListener( 'change', () => changes++ );
		initSettingsPage( root );
		swatch.value = '#123456';
		swatch.dispatchEvent( new Event( 'input' ) );

		expect( text.value ).toBe( '#123456' );
		expect( changes ).toBe( 1 );
	} );

	it( 'moves the picker when a valid colour is typed, and not otherwise', () => {
		const { root, text, swatch } = page( '#00ff00' );

		initSettingsPage( root );
		text.value = '#00f';
		text.dispatchEvent( new Event( 'input' ) );
		expect( swatch.value ).toBe( '#0000ff' );

		text.value = 'blue';
		text.dispatchEvent( new Event( 'input' ) );
		expect( swatch.value ).toBe( '#0000ff' );
	} );

	it( 'leaves a colour field alone when its picker is missing', () => {
		const root = document.createElement( 'div' );

		root.innerHTML =
			'<input type="text" class="spr-routes-settings__colour"><span></span>';

		expect( () => initSettingsPage( root ) ).not.toThrow();
	} );
} );
