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
 */
final class ShortcodeRewriter {

	/**
	 * The attributes file management may change.
	 */
	public const ATTRIBUTES = array( 'gpx-file', 'category' );

	/**
	 * Rewrites the shortcodes that show a file.
	 *
	 * @param string                                         $content   Post content.
	 * @param \Closure(array<string, string>): bool          $shows     Whether a shortcode with these attributes (keys lowercased) shows the file.
	 * @param string                                         $attribute "gpx-file" (a rename) or "category" (a move).
	 * @param string|\Closure(array<string, string>): string $value The new value, or a function giving it for each matching shortcode's attributes (a move keeps the form, name or slug, the post used); written in double quotes.
	 * @return array{content: string, count: int} The new content and how many shortcodes changed.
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
			);
		}

		preg_match_all( '/' . get_shortcode_regex( array( GpxViewShortcode::TAG ) ) . '/s', $content, $matches, PREG_SET_ORDER | PREG_OFFSET_CAPTURE );
		$count = 0;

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

			if ( $changed !== $text ) {
				$content = substr_replace( $content, $changed, $offset, strlen( $text ) );
				++$count;
			}
		}

		return array(
			'content' => $content,
			'count'   => $count,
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
	 * Replaces one attribute's value in a shortcode's attribute text.
	 *
	 * Matches the forms WordPress reads: name="value", name='value' and
	 * name=value, with any spacing around "=" and any letter case.
	 *
	 * @param string $text      The shortcode's attribute text.
	 * @param string $attribute Attribute name.
	 * @param string $value     New value.
	 * @return string The changed text, or the same text if the attribute is absent.
	 */
	private static function with_attribute( string $text, string $attribute, string $value ): string {
		return (string) preg_replace_callback(
			'/(^|\s)(' . preg_quote( $attribute, '/' ) . ')(\s*=\s*)("[^"]*"|\'[^\']*\'|[^\s"\'\]]+)/i',
			static fn ( array $part ): string => $part[1] . $part[2] . $part[3] . '"' . $value . '"',
			$text,
			1
		);
	}
}
