<?php
/**
 * Changes one attribute of the [gpx-view] shortcodes that show a file.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Files;

use Sprocketry\Routes\Shortcode\GpxViewShortcode;
use Sprocketry\Routes\Shortcode\MapInspector;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * When a file is renamed or moved, the posts that show it get the new name
 * or category (file management design note, decision Q1). Only that one
 * attribute of the matching shortcodes changes; every other character of
 * the post stays exactly as written. Shortcodes are found with WordPress's
 * own parser, as the shortcode check page finds them, so the same
 * shortcodes are matched as WordPress shows.
 *
 * Attributes are found with WordPress's own attribute pattern, so an
 * attribute is changed exactly where WordPress reads it. Each changed
 * shortcode is then read back with WordPress's parser: it must hold the new
 * value and every other attribute unchanged. A shortcode that fails this is
 * counted as failed, and the caller refuses the whole action (security
 * review SR-01, decided by the product manager on 2026-12-04).
 */
final class ShortcodeRewriter {

	/**
	 * The attributes file management may change.
	 */
	public const ATTRIBUTES = array( 'gpx-file', 'category' );

	/**
	 * WordPress's attribute pattern (get_shortcode_atts_regex(), unchanged
	 * since WordPress 4.4). Groups 1-2, 3-4 and 5-6 are name and value in
	 * double quotes, single quotes and none; the rest are unnamed values.
	 */
	private const ATTRIBUTE_PATTERN = '/([\w-]+)\s*=\s*"([^"]*)"(?:\s|$)|([\w-]+)\s*=\s*\'([^\']*)\'(?:\s|$)|([\w-]+)\s*=\s*([^\s\'"]+)(?:\s|$)|"([^"]*)"(?:\s|$)|\'([^\']*)\'(?:\s|$)|(\S+)(?:\s|$)/';

	/**
	 * Rewrites the shortcodes that show a file.
	 *
	 * @param string                                         $content   Post content.
	 * @param \Closure(array<string, string>): bool          $shows     Whether a shortcode with these attributes (keys lowercased) shows the file.
	 * @param string                                         $attribute "gpx-file" (a rename) or "category" (a move).
	 * @param string|\Closure(array<string, string>): string $value The new value, or a function giving it for each matching shortcode's attributes (a move keeps the form, name or slug, the post used); written in double quotes.
	 * @return array{content: string, count: int, failed: int} The new content, how many shortcodes changed, and how many that show the file could not be changed safely (the caller must then refuse).
	 * @throws \InvalidArgumentException If the attribute is not one of ATTRIBUTES, or a value could not be written safely inside a shortcode.
	 */
	public static function rewrite( string $content, \Closure $shows, string $attribute, string|\Closure $value ): array {
		if ( ! in_array( $attribute, self::ATTRIBUTES, true ) ) {
			throw new \InvalidArgumentException( 'Only gpx-file and category can be rewritten.' );
		}

		if ( is_string( $value ) ) {
			self::check_value( $value );
		}

		if ( ! str_contains( $content, '[' . GpxViewShortcode::TAG ) ) {
			return array(
				'content' => $content,
				'count'   => 0,
				'failed'  => 0,
			);
		}

		preg_match_all( '/' . get_shortcode_regex( array( GpxViewShortcode::TAG ) ) . '/s', $content, $matches, PREG_SET_ORDER | PREG_OFFSET_CAPTURE );
		$count  = 0;
		$failed = 0;

		// From the end, so earlier offsets stay valid after each change.
		foreach ( array_reverse( $matches ) as $match ) {
			$escaped = '[' === ( $match[1][0] ?? '' ) && ']' === ( $match[6][0] ?? '' );
			$text    = $match[3][0] ?? '';
			$offset  = $match[3][1] ?? -1;

			$attributes = MapInspector::normalise_attributes( shortcode_parse_atts( $text ) );

			if ( $escaped || $offset < 0 || ! $shows( $attributes ) ) {
				continue;
			}

			$new     = is_string( $value ) ? $value : self::check_value( $value( $attributes ) );
			$changed = self::with_attribute( $text, $attribute, $new );

			if ( ! self::reads_as( $changed, array( $attribute => $new ) + $attributes ) ) {
				++$failed;
				continue;
			}

			if ( $changed !== $text ) {
				$content = substr_replace( $content, $changed, $offset, strlen( $text ) );
				++$count;
			}
		}

		return array(
			'content' => $content,
			'count'   => $count,
			'failed'  => $failed,
		);
	}

	/**
	 * Checks that a value can be written inside a double-quoted attribute
	 * without changing the shortcode around it.
	 *
	 * @param string $value Value.
	 * @return string The same value.
	 * @throws \InvalidArgumentException If it is empty or contains quotes, brackets or control characters.
	 */
	private static function check_value( string $value ): string {
		if ( '' === $value || 1 === preg_match( '/["\[\]\x00-\x1F]/', $value ) ) {
			throw new \InvalidArgumentException( 'The value cannot be written into a shortcode.' );
		}

		return $value;
	}

	/**
	 * Whether WordPress reads a shortcode's attribute text as exactly these
	 * attributes (names lowercased, order ignored).
	 *
	 * @param string                $text     The shortcode's attribute text.
	 * @param array<string, string> $expected The attributes it must hold.
	 * @return bool
	 */
	private static function reads_as( string $text, array $expected ): bool {
		$actual = MapInspector::normalise_attributes( shortcode_parse_atts( $text ) );
		ksort( $actual );
		ksort( $expected );

		return $actual === $expected;
	}

	/**
	 * Replaces an attribute's value in a shortcode's attribute text,
	 * wherever WordPress reads that attribute (every copy, if it is
	 * repeated; WordPress uses the last).
	 *
	 * WordPress reads U+00A0 and U+200B as spaces. They are replaced with
	 * the same number of plain spaces in a copy used only for matching, so
	 * the matches' offsets fit the original text.
	 *
	 * @param string $text      The shortcode's attribute text.
	 * @param string $attribute Attribute name (lowercase).
	 * @param string $value     New value, written in double quotes.
	 * @return string The changed text, or the same text if the attribute is absent.
	 */
	private static function with_attribute( string $text, string $attribute, string $value ): string {
		$spaced = (string) preg_replace_callback(
			'/[\x{00a0}\x{200b}]/u',
			static fn ( array $character ): string => str_repeat( ' ', strlen( $character[0] ) ),
			$text
		);

		preg_match_all( self::ATTRIBUTE_PATTERN, $spaced, $matches, PREG_SET_ORDER | PREG_OFFSET_CAPTURE );
		$spans = array();

		foreach ( $matches as $match ) {
			foreach ( array(
				1 => 1,
				3 => 1,
				5 => 0,
			) as $name => $quotes ) {
				$found = $match[ $name ] ?? array( '', -1 );
				$given = $match[ $name + 1 ] ?? array( '', -1 );

				if ( $found[1] >= 0 && $given[1] >= 0 && strtolower( $found[0] ) === $attribute ) {
					$spans[] = array( $given[1] - $quotes, strlen( $given[0] ) + 2 * $quotes );
				}
			}
		}

		foreach ( array_reverse( $spans ) as $span ) {
			$text = substr_replace( $text, '"' . $value . '"', $span[0], $span[1] );
		}

		return $text;
	}
}
