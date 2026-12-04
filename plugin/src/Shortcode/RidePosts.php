<?php
/**
 * Finds the post that shows each ride of a Trip overview map.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Shortcode;

use Sprocketry\Routes\Gpx\GpxFile;
use Sprocketry\Routes\Gpx\Library;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Links each ride to its post (trip overview design note, Q1 and Q1a).
 *
 * A ride's post is the oldest published, public post with a single-map
 * `[gpx-view]` shortcode that shows its file. Only posts any visitor can
 * read are considered, so a trip overview never reveals a draft, a scheduled,
 * private or password-protected post, or even its title. The lookup runs on
 * every render, like the settings, so a post is linked as soon as it is
 * published; it reads no request parameters.
 */
final class RidePosts {

	/**
	 * Creates the finder.
	 *
	 * @param \Closure(): list<array{id: int, title: string, url: string, content: string}> $posts   Loads the published, public posts that mention the shortcode, oldest first.
	 * @param \Closure(): Library                                                           $library Creates the GPX library.
	 */
	public function __construct(
		private readonly \Closure $posts,
		private readonly \Closure $library
	) {}

	/**
	 * Creates the finder for this site.
	 *
	 * @return self
	 */
	public static function for_site(): self {
		return new self( static fn (): array => self::public_posts(), static fn (): Library => Library::for_site() );
	}

	/**
	 * Finds the post of each ride.
	 *
	 * @param list<GpxFile> $files   The rides.
	 * @param int           $exclude The overview's own post, which is never linked (0 for none).
	 * @return array<string, array{url: string, title: string}> Post address and title, keyed by the ride's file address; rides without a post are left out.
	 */
	public function for_files( array $files, int $exclude ): array {
		$wanted = array();

		foreach ( $files as $file ) {
			$wanted[ $file->url ] = true;
		}

		if ( array() === $wanted ) {
			return array();
		}

		$library = ( $this->library )();
		$links   = array();

		foreach ( ( $this->posts )() as $post ) {
			if ( $post['id'] === $exclude ) {
				continue;
			}

			foreach ( ShortcodeParser::find( $post['content'] ) as $shortcode ) {
				$attributes = MapInspector::normalise_attributes( $shortcode['attributes'] );
				$category   = trim( $attributes['category'] ?? '' );
				$file_name  = trim( $attributes['gpx-file'] ?? '' );

				// Only single maps show a ride; other overviews don't count.
				if ( '' === $category || '' === $file_name ) {
					continue;
				}

				$file = $library->find( $category, $file_name );

				// Posts come oldest first, so the first post found is kept.
				if ( $file instanceof GpxFile && isset( $wanted[ $file->url ] ) && ! isset( $links[ $file->url ] ) ) {
					$links[ $file->url ] = array(
						'url'   => $post['url'],
						'title' => $post['title'],
					);
				}
			}
		}

		return $links;
	}

	/**
	 * Loads the published posts any visitor can read that mention the
	 * shortcode, oldest first.
	 *
	 * Uses WordPress's post search, so no database query is written by hand.
	 *
	 * @return list<array{id: int, title: string, url: string, content: string}>
	 */
	public static function public_posts(): array {
		$found = get_posts(
			array(
				'post_type'      => 'any',
				'post_status'    => 'publish',
				'has_password'   => false,
				'posts_per_page' => -1,
				's'              => 'gpx-view',
				'orderby'        => array(
					'date' => 'ASC',
					'ID'   => 'ASC',
				),
			)
		);
		$posts = array();

		foreach ( $found as $post ) {
			if ( ! is_post_publicly_viewable( $post ) ) {
				continue;
			}

			$posts[] = array(
				'id'      => $post->ID,
				'title'   => get_the_title( $post ),
				'url'     => get_permalink( $post ),
				'content' => $post->post_content,
			);
		}

		return $posts;
	}
}
