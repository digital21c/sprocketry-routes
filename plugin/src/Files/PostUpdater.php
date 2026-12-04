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
 * - any failure puts every post already changed back as it was, and each
 *   undo is read back too, so a post that could not be put back is named.
 *
 * Before anything changes, obstacles() finds posts that must not be saved
 * (security review SR-02, SR-05 and SR-17, decided by the product manager
 * on 2026-12-04): a post another user has open in the editor, a post that
 * WordPress's save filters (such as the HTML filter for users without
 * unfiltered_html) would change, and a scheduled post whose time has passed,
 * which a save would publish.
 *
 * WordPress keeps a revision of each save, so an editor can also undo the
 * change from the post editor.
 */
final class PostUpdater {

	/**
	 * Obstacle: another user has the post open in the editor.
	 */
	public const OPEN = 'open';

	/**
	 * Obstacle: WordPress's save filters would change the post.
	 */
	public const FILTERED = 'filtered';

	/**
	 * Obstacle: a scheduled post whose time has passed; a save would publish it.
	 */
	public const OVERDUE = 'overdue';

	/**
	 * Creates an updater.
	 *
	 * @param \Closure(int, string): bool                $save     Saves a post's content; false if it could not.
	 * @param \Closure(int): (string|null)               $load     Reads a post's content; null if there is no such post.
	 * @param \Closure(int, list<string>): (string|null) $obstacle Why a post must not be saved with any of these contents (OPEN, FILTERED or OVERDUE), or null.
	 */
	public function __construct(
		private readonly \Closure $save,
		private readonly \Closure $load,
		private readonly \Closure $obstacle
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
			},
			static fn ( int $id, array $contents ): ?string => self::site_obstacle( $id, $contents )
		);
	}

	/**
	 * Why this site must not save a post with any of these contents.
	 *
	 * The save filters are run as wp_insert_post() runs them
	 * (sanitize_post() in the "db" context, on slashed data), on the content
	 * and on the title and excerpt a save would store again.
	 *
	 * @param int          $id       Post id.
	 * @param list<string> $contents Contents the action may save (the new one, and the old one for an undo).
	 * @return string|null OPEN, FILTERED or OVERDUE, or null if the post may be saved.
	 */
	private static function site_obstacle( int $id, array $contents ): ?string {
		if ( ! function_exists( 'wp_check_post_lock' ) ) {
			// REST requests don't load the admin functions; a fixed core path.
			require_once ABSPATH . 'wp-admin/includes/post.php'; // @codeCoverageIgnore
		}

		$post = get_post( $id );

		if ( ! $post instanceof \WP_Post ) {
			return null;
		}

		if ( false !== wp_check_post_lock( $id ) ) {
			return self::OPEN;
		}

		if ( 'future' === $post->post_status && (int) get_post_time( 'U', true, $post ) <= time() ) {
			return self::OVERDUE;
		}

		foreach ( $contents as $content ) {
			$fields = array(
				'post_content' => $content,
				'post_title'   => $post->post_title,
				'post_excerpt' => $post->post_excerpt,
			);
			$stored = wp_unslash( sanitize_post( wp_slash( array( 'ID' => $id ) + $fields ), 'db' ) );

			foreach ( $fields as $field => $value ) {
				if ( ( $stored[ $field ] ?? null ) !== $value ) {
					return self::FILTERED;
				}
			}
		}

		return null;
	}

	/**
	 * Finds the posts that must not be saved, before anything changes.
	 *
	 * @param list<array{id: int, before: string, after: string}> $changes Each post's content as read, and its new content.
	 * @return array<int, string> Post id => OPEN, FILTERED or OVERDUE, for each post that must not be saved.
	 */
	public function obstacles( array $changes ): array {
		$found = array();

		foreach ( $changes as $change ) {
			$reason = ( $this->obstacle )( $change['id'], array( $change['after'], $change['before'] ) );

			if ( null !== $reason ) {
				$found[ $change['id'] ] = $reason;
			}
		}

		return $found;
	}

	/**
	 * Applies the changes.
	 *
	 * @param list<array{id: int, before: string, after: string}> $changes Each post's content as read, and its new content.
	 * @return array{failed: int, unrestored: list<int>}|null Null if every post now holds its new content. Otherwise the id of the post that failed, and the posts that could not be put back as they were (each undo is read back).
	 */
	public function apply( array $changes ): ?array {
		$done = array();

		foreach ( $changes as $change ) {
			$saved = ( $this->load )( $change['id'] ) === $change['before']
				&& $this->saved( $change['id'], $change['after'] );

			if ( $saved ) {
				$done[] = $change;
			}

			if ( ! $saved || ( $this->load )( $change['id'] ) !== $change['after'] ) {
				$unrestored = array();

				foreach ( array_reverse( $done ) as $undo ) {
					if ( ! $this->saved( $undo['id'], $undo['before'] ) || ( $this->load )( $undo['id'] ) !== $undo['before'] ) {
						$unrestored[] = $undo['id'];
					}
				}

				return array(
					'failed'     => $change['id'],
					'unrestored' => $unrestored,
				);
			}
		}

		return null;
	}

	/**
	 * Saves a post's content. An error thrown by WordPress or another
	 * plugin's save hook counts as a failed save, so the changes already
	 * made are put back (SR-04).
	 *
	 * @param int    $id      Post id.
	 * @param string $content Content.
	 * @return bool Whether the save reported success.
	 */
	private function saved( int $id, string $content ): bool {
		try {
			return ( $this->save )( $id, $content );
		} catch ( \Throwable ) {
			return false;
		}
	}
}
