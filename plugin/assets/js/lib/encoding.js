/**
 * Turns the bytes of an uploaded GPX file into text, in the character
 * encoding the file declares.
 *
 * Browsers' File.text() always decodes as UTF-8 and DOMParser ignores the
 * XML declaration of a string, so an ISO-8859-1 or Windows-1252 file would
 * lose its accented letters without a word (code review finding CR-05).
 * Here the encoding comes from the byte order mark or the XML declaration,
 * as XML specifies, and the bytes must be valid in it: a file is refused,
 * never altered (product manager, 2026-12-03).
 *
 * @module lib/encoding
 */

/**
 * The outcome of decoding.
 *
 * @typedef {{text: string} | {problem: {code: 'unknown-encoding'|'invalid-bytes', encoding: string}}} Decoded
 */

/**
 * The encoding named in an XML declaration at the very start of the bytes.
 *
 * The declaration is plain ASCII in every encoding a GPX file can use
 * without a byte order mark.
 *
 * @param {Uint8Array} bytes File contents.
 * @return {string} The declared encoding, or "utf-8" if none is declared.
 */
function declaredEncoding( bytes ) {
	const start = String.fromCharCode( ...bytes.subarray( 0, 200 ) );
	const match =
		/^<\?xml\s[^>]*?encoding\s*=\s*["']([A-Za-z][A-Za-z0-9._-]{0,39})["']/.exec(
			start
		);

	return match?.[ 1 ] ?? 'utf-8';
}

/**
 * Decodes a file's bytes.
 *
 * @param {Uint8Array} bytes File contents.
 * @return {Decoded} The text, or why it could not be read.
 */
export function decodeGpx( bytes ) {
	/** @type {string} */
	let encoding;

	if ( bytes[ 0 ] === 0xef && bytes[ 1 ] === 0xbb && bytes[ 2 ] === 0xbf ) {
		encoding = 'utf-8';
	} else if ( bytes[ 0 ] === 0xff && bytes[ 1 ] === 0xfe ) {
		encoding = 'utf-16le';
	} else if ( bytes[ 0 ] === 0xfe && bytes[ 1 ] === 0xff ) {
		encoding = 'utf-16be';
	} else {
		encoding = declaredEncoding( bytes );
	}

	/** @type {TextDecoder} */
	let decoder;

	try {
		decoder = new TextDecoder( encoding, { fatal: true } );
	} catch {
		return { problem: { code: 'unknown-encoding', encoding } };
	}

	try {
		return { text: decoder.decode( bytes ) };
	} catch {
		return { problem: { code: 'invalid-bytes', encoding } };
	}
}
