/**
 * Escaping for the few places where a library insists on HTML text.
 *
 * Leaflet's layer switcher inserts each layer's name with innerHTML, so a
 * name that is plain text must be escaped before Leaflet sees it (code
 * review finding CR-02). Everything else in the plugin builds DOM nodes and
 * uses textContent instead.
 *
 * @module lib/html
 */

/**
 * Escapes plain text so that HTML shows it exactly as written.
 *
 * @param {string} text Plain text.
 * @return {string} The same text with & < > " and ' escaped.
 */
export function escapeHtml( text ) {
	return text
		.replace( /&/g, '&amp;' )
		.replace( /</g, '&lt;' )
		.replace( />/g, '&gt;' )
		.replace( /"/g, '&quot;' )
		.replace( /'/g, '&#39;' );
}
