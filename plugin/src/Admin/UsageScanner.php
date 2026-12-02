<?php
/**
 * Finds posts whose [gpx-view] shortcodes use a given value.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Admin;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Lists the posts that name a provider (`tiles="…"`) or a preset
 * (`preset="…"`), so the settings page can warn before disabling or
 * deleting one (settings release criteria 13 and 16).
 *
 * The shortcode reader here is deliberately simple and pure; it reads the
 * same quoting forms WordPress accepts for these attributes.
 */
final class UsageScanner {

	/**
	 * Post statuses whose content counts as "in use".
	 */
	private const STATUSES = array( 'publish', 'future', 'draft', 'pending', 'private' );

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
		return new self(
			static function (): array {
				$found = get_posts(
					array(
						'post_type'        => 'any',
						'post_status'      => self::STATUSES,
						'posts_per_page'   => -1,
						's'                => 'gpx-view',
						'suppress_filters' => true,
					)
				);
				$posts = array();

				foreach ( $found as $post ) {
					$posts[] = array(
						'id'      => $post->ID,
						'title'   => $post->post_title,
						'content' => $post->post_content,
					);
				}

				return $posts;
			}
		);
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
			foreach ( self::shortcodes( $post['content'] ) as $attributes ) {
				if ( strtolower( trim( $attributes[ $attribute ] ?? '' ) ) === $value ) {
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

	/**
	 * Reads the attributes of every [gpx-view] shortcode in some content.
	 *
	 * @param string $content Post content.
	 * @return list<array<string, string>> Attributes per shortcode, names lowercased.
	 */
	public static function shortcodes( string $content ): array {
		preg_match_all( '/\[gpx-view(\s[^\]]*)?\]/i', $content, $matches );
		$shortcodes = array();

		foreach ( $matches[1] as $text ) {
			preg_match_all( '/([A-Za-z0-9_-]+)\s*=\s*(?:"([^"]*)"|\'([^\']*)\'|([^\s"\']+))/', $text, $pairs, PREG_SET_ORDER );
			$attributes = array();

			foreach ( $pairs as $pair ) {
				$attributes[ strtolower( $pair[1] ) ] = ( $pair[2] ?? '' ) . ( $pair[3] ?? '' ) . ( $pair[4] ?? '' );
			}

			$shortcodes[] = $attributes;
		}

		return $shortcodes;
	}
}
