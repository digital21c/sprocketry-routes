<?php
/**
 * Loads the posts that may contain [gpx-view] shortcodes.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Admin;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * The posts and pages that can show a map: published, scheduled, draft,
 * pending or private, never trashed (shortcode check design note, Q2).
 * WordPress's own post search narrows them to those mentioning "gpx-view",
 * so no database query is written by hand.
 */
final class PostSource {

	/**
	 * Post statuses that are checked. Revisions and trashed posts are not.
	 */
	public const STATUSES = array( 'publish', 'future', 'draft', 'pending', 'private' );

	/**
	 * Loads the posts.
	 *
	 * @return list<array{id: int, title: string, status: string, content: string}>
	 */
	public static function posts(): array {
		$found = get_posts(
			array(
				'post_type'        => 'any',
				'post_status'      => self::STATUSES,
				'posts_per_page'   => -1,
				's'                => 'gpx-view',
				'orderby'          => 'date',
				'order'            => 'DESC',
				'suppress_filters' => true,
			)
		);
		$posts = array();

		foreach ( $found as $post ) {
			$posts[] = array(
				'id'      => $post->ID,
				'title'   => $post->post_title,
				'status'  => $post->post_status,
				'content' => $post->post_content,
			);
		}

		return $posts;
	}
}
