/**
 * Tests for lib/html.js (code review finding CR-02).
 */

import { describe, expect, it } from 'vitest';

import { escapeHtml } from '../../../../plugin/assets/js/lib/html.js';

describe( 'escapeHtml', () => {
	it( 'leaves plain text unchanged', () => {
		expect( escapeHtml( 'OpenStreetMap' ) ).toBe( 'OpenStreetMap' );
	} );

	it( 'escapes every character HTML would interpret', () => {
		expect( escapeHtml( `<img src=x onerror="a('b')"> & co` ) ).toBe(
			'&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt; &amp; co'
		);
	} );

	it( 'shows the text exactly as written when parsed as HTML', () => {
		const host = document.createElement( 'span' );
		const label = 'Topo <beta> & "friends"';

		// eslint-disable-next-line no-unsanitized/property -- the point of the test: escaped text is inert.
		host.innerHTML = escapeHtml( label );

		expect( host.textContent ).toBe( label );
		expect( host.children ).toHaveLength( 0 );
	} );
} );
