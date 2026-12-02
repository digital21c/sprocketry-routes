<?php
/**
 * WordPress's shortcode parsing functions, for unit tests.
 *
 * Copied from WordPress core (wp-includes/shortcodes.php, GPL v2 or later,
 * © the WordPress contributors), so the unit tests read shortcodes exactly as
 * WordPress does. The end-to-end tests run the real functions.
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Support;

/**
 * Stand-ins for get_shortcode_regex() and shortcode_parse_atts().
 */
final class WordPressShortcodes {

	/**
	 * WordPress's get_shortcode_regex().
	 *
	 * @param list<string> $tagnames Shortcode names.
	 * @return string Pattern without delimiters.
	 */
	public static function regex( array $tagnames ): string {
		$tagregexp = implode( '|', array_map( 'preg_quote', $tagnames ) );

		return '\\['
			. '(\\[?)'
			. "($tagregexp)"
			. '(?![\\w-])'
			. '('
			. '[^\\]\\/]*'
			. '(?:'
			. '\\/(?!\\])'
			. '[^\\]\\/]*'
			. ')*?'
			. ')'
			. '(?:'
			. '(\\/)'
			. '\\]'
			. '|'
			. '\\]'
			. '(?:'
			. '('
			. '[^\\[]*+'
			. '(?:'
			. '\\[(?!\\/\\2\\])'
			. '[^\\[]*+'
			. ')*+'
			. ')'
			. '\\[\\/\\2\\]'
			. ')?'
			. ')'
			. '(\\]?)';
	}

	/**
	 * WordPress's shortcode_parse_atts().
	 *
	 * @param string $text Text between the shortcode name and its closing bracket.
	 * @return array<int|string, string>|string Attributes, or the trimmed text when there are none.
	 */
	public static function parse_atts( string $text ): array|string {
		$atts    = array();
		$pattern = '/([\w-]+)\s*=\s*"([^"]*)"(?:\s|$)|([\w-]+)\s*=\s*\'([^\']*)\'(?:\s|$)|([\w-]+)\s*=\s*([^\s\'"]+)(?:\s|$)|"([^"]*)"(?:\s|$)|\'([^\']*)\'(?:\s|$)|(\S+)(?:\s|$)/';
		$text    = (string) preg_replace( "/[\x{00a0}\x{200b}]+/u", ' ', $text );

		if ( 0 === (int) preg_match_all( $pattern, $text, $match, PREG_SET_ORDER ) ) {
			return ltrim( $text );
		}

		// WordPress uses empty() here, which also treats "0" as empty.
		$filled = static fn ( ?string $value ): bool => null !== $value && '' !== $value && '0' !== $value;

		foreach ( $match as $m ) {
			if ( $filled( $m[1] ?? null ) ) {
				$atts[ strtolower( $m[1] ?? '' ) ] = stripcslashes( $m[2] ?? '' );
			} elseif ( $filled( $m[3] ?? null ) ) {
				$atts[ strtolower( $m[3] ?? '' ) ] = stripcslashes( $m[4] ?? '' );
			} elseif ( $filled( $m[5] ?? null ) ) {
				$atts[ strtolower( $m[5] ?? '' ) ] = stripcslashes( $m[6] ?? '' );
			} elseif ( isset( $m[7] ) && '' !== $m[7] ) {
				$atts[] = stripcslashes( $m[7] );
			} elseif ( isset( $m[8] ) && '' !== $m[8] ) {
				$atts[] = stripcslashes( $m[8] );
			} elseif ( isset( $m[9] ) ) {
				$atts[] = stripcslashes( $m[9] );
			}
		}

		// Reject any unclosed HTML elements.
		foreach ( $atts as &$value ) {
			if ( str_contains( $value, '<' ) && 1 !== preg_match( '/^[^<]*+(?:<[^>]*+>[^<]*+)*+$/', $value ) ) {
				$value = '';
			}
		}

		return $atts;
	}
}
