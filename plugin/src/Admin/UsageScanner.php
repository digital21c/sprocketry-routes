<?php
/**
 * Finds posts whose [gpx-view] shortcodes use a given value.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Admin;

use Sprocketry\Routes\Shortcode\ShortcodeParser;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Lists the posts that name a provider (`tiles="…"`) or a preset
 * (`preset="…"`), so the settings page can warn before disabling or
 * deleting one (settings release criteria 13 and 16).
 *
 * Shortcodes are read with WordPress's own parser (ShortcodeParser).
 */
final class UsageScanner {

	/**
	 * Creates a scanner.
	 *
	 * @param \Closure(): list<array{id: int, title: string, content: string}> $posts Loads the posts that may contain the shortcode.
	 */
	public function __construct(
		private readonly \Closure $posts
	) {}

	/**
	 * A scanner reading the site's posts and pages.
	 *
	 * @return self
	 */
	public static function for_site(): self {
		return new self( static fn (): array => PostSource::posts() );
	}

	/**
	 * Posts with a [gpx-view] shortcode whose attribute has the given value.
	 *
	 * Values are compared as the resolver reads them: trimmed and case-insensitive.
	 *
	 * @param string $attribute Attribute name, e.g. "tiles".
	 * @param string $value     Value, e.g. "thunderforest".
	 * @return list<array{id: int, title: string}>
	 */
	public function posts_using( string $attribute, string $value ): array {
		$using = array();

		foreach ( ( $this->posts )() as $post ) {
			foreach ( ShortcodeParser::find( $post['content'] ) as $shortcode ) {
				if ( strtolower( trim( $shortcode['attributes'][ $attribute ] ?? '' ) ) === $value ) {
					$using[] = array(
						'id'    => $post['id'],
						'title' => $post['title'],
					);
					break;
				}
			}
		}

		return $using;
	}
}
