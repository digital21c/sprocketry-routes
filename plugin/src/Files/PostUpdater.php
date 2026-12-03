<?php
/**
 * Saves changed post contents all together or not at all.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Files;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * When a file is renamed or moved, the posts that show it are updated
 * together (file management design note, criteria 6 and 7):
 *
 * - each post must still hold the content it was read with, so an edit made
 *   meanwhile is never overwritten;
 * - each save is read back and must hold exactly the new content, so a
 *   WordPress filter that changed anything else is caught;
 * - any failure puts every post already changed back as it was.
 *
 * WordPress keeps a revision of each save, so an editor can also undo the
 * change from the post editor.
 */
final class PostUpdater {

	/**
	 * Creates an updater.
	 *
	 * @param \Closure(int, string): bool  $save Saves a post's content; false if it could not.
	 * @param \Closure(int): (string|null) $load Reads a post's content; null if there is no such post.
	 */
	public function __construct(
		private readonly \Closure $save,
		private readonly \Closure $load
	) {}

	/**
	 * An updater for this WordPress site.
	 *
	 * @return self
	 */
	public static function for_site(): self {
		return new self(
			static function ( int $id, string $content ): bool {
				// wp_update_post() expects slashed data, as from a form.
				$result = wp_update_post(
					wp_slash(
						array(
							'ID'           => $id,
							'post_content' => $content,
						)
					),
					true
				);

				return ! is_wp_error( $result ) && $id === $result;
			},
			static function ( int $id ): ?string {
				$post = get_post( $id );

				return $post instanceof \WP_Post ? $post->post_content : null;
			}
		);
	}

	/**
	 * Applies the changes.
	 *
	 * @param list<array{id: int, before: string, after: string}> $changes Each post's content as read, and its new content.
	 * @return int|null Null if every post now holds its new content; otherwise the id of the post that failed, with every post back as it was.
	 */
	public function apply( array $changes ): ?int {
		$done = array();

		foreach ( $changes as $change ) {
			$saved = ( $this->load )( $change['id'] ) === $change['before']
				&& ( $this->save )( $change['id'], $change['after'] );

			if ( $saved ) {
				$done[] = $change;
			}

			if ( ! $saved || ( $this->load )( $change['id'] ) !== $change['after'] ) {
				foreach ( array_reverse( $done ) as $undo ) {
					( $this->save )( $undo['id'], $undo['before'] );
				}

				return $change['id'];
			}
		}

		return null;
	}
}
