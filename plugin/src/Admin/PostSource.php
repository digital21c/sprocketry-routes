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
	 * Separate from RidePosts::public_posts() on purpose: this one serves
	 * editors and takes every status but trash; sharing a loader would risk
	 * the public lookup taking editor statuses (security review SR-51).
	 *
	 * @return list<array{id: int, title: string, status: string, content: string, type: string}>
	 */
	public static function posts(): array {
		$found = get_posts(
			array(
				'post_type'      => self::types(),
				'post_status'    => self::STATUSES,
				'posts_per_page' => -1,
				's'              => 'gpx-view',
				'orderby'        => 'date',
				'order'          => 'DESC',
			)
		);
		$posts = array();

		foreach ( $found as $post ) {
			$posts[] = array(
				'id'      => $post->ID,
				'title'   => $post->post_title,
				'status'  => $post->post_status,
				'content' => $post->post_content,
				'type'    => $post->post_type,
			);
		}

		return $posts;
	}

	/**
	 * Every post type with an editor screen, except attachments. "any"
	 * would leave out types hidden from search, such as synced patterns,
	 * whose maps appear in every post that uses them (security review SR-18,
	 * decided by the product manager on 2026-12-04).
	 *
	 * @return list<string>
	 */
	private static function types(): array {
		return array_values( array_diff( get_post_types( array( 'show_ui' => true ) ), array( 'attachment' ) ) );
	}
}
