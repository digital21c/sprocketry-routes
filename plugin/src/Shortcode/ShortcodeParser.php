<?php
/**
 * Finds [gpx-view] shortcodes in post content.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Shortcode;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Reads shortcodes with WordPress's own parser (get_shortcode_regex() and
 * shortcode_parse_atts()), so the attributes are exactly those WordPress
 * passes to the shortcode when the post is shown (shortcode check design
 * note, criterion 5).
 */
final class ShortcodeParser {

	/**
	 * Finds every [gpx-view] shortcode in some content.
	 *
	 * Escaped shortcodes ([[gpx-view …]]) are skipped, as WordPress shows them
	 * as text.
	 *
	 * @param string $content Post content.
	 * @return list<array{text: string, attributes: array<string, string>}> Each shortcode as written, with its attributes.
	 */
	public static function find( string $content ): array {
		if ( ! str_contains( $content, '[' . GpxViewShortcode::TAG ) ) {
			return array();
		}

		preg_match_all( '/' . get_shortcode_regex( array( GpxViewShortcode::TAG ) ) . '/s', $content, $matches, PREG_SET_ORDER );
		$found = array();

		foreach ( $matches as $match ) {
			if ( '[' === ( $match[1] ?? '' ) && ']' === ( $match[6] ?? '' ) ) {
				continue;
			}

			$found[] = array(
				'text'       => $match[0] ?? '',
				'attributes' => MapInspector::normalise_attributes( shortcode_parse_atts( $match[3] ?? '' ) ),
			);
		}

		return $found;
	}
}
