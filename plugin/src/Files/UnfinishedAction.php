<?php
/**
 * A record of a rename or move while it runs, so one that never finished
 * can be shown to editors.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Files;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * A rename or move changes a file and then several posts. If the server
 * stops in between (a time limit, memory, a fatal error in another plugin's
 * save hook), nothing can roll back. So the action is recorded before the
 * file moves and the record is removed when the action ends; a record that
 * stays behind is shown on the GPX Files page with the file and the posts
 * to check (security review SR-04, decided by the product manager on
 * 2026-12-04).
 *
 * The record lives in one option, not autoloaded. Like all stored data it
 * is checked again when read; anything malformed is ignored and removed.
 */
final class UnfinishedAction {

	/**
	 * The option holding the record.
	 */
	public const OPTION = 'sprocketry_routes_unfinished_action';

	/**
	 * Seconds before a record counts as unfinished: a running action is
	 * not reported while it may still be working.
	 */
	public const GRACE = 60;

	/**
	 * Seconds after which a record is dropped (seven days).
	 */
	public const LIFETIME = 604800;

	/**
	 * Records an action about to start.
	 *
	 * @param string                              $from    Old place, e.g. "ride.gpx" in "Taiwan".
	 * @param string                              $to      New place.
	 * @param list<array{id: int, title: string}> $posts   Posts the action will change.
	 * @param int                                 $started Unix time.
	 */
	public function start( string $from, string $to, array $posts, int $started ): void {
		update_option(
			self::OPTION,
			array(
				'from'    => $from,
				'to'      => $to,
				'posts'   => $posts,
				'started' => $started,
			),
			false
		);
	}

	/**
	 * Removes the record: the action ended, whatever its outcome.
	 */
	public function finish(): void {
		delete_option( self::OPTION );
	}

	/**
	 * The record of an action that did not finish, if any.
	 *
	 * @param int $now Unix time.
	 * @return array{from: string, to: string, posts: list<array{id: int, title: string}>, started: int}|null
	 */
	public function pending( int $now ): ?array {
		$stored = get_option( self::OPTION, null );
		$record = self::checked( $stored );

		if ( null === $record ) {
			if ( null !== $stored ) {
				$this->finish();
			}

			return null;
		}

		$age = $now - $record['started'];

		if ( $age > self::LIFETIME ) {
			$this->finish();
			return null;
		}

		return $age >= self::GRACE ? $record : null;
	}

	/**
	 * Checks a stored record's shape.
	 *
	 * @param mixed $stored The stored value.
	 * @return array{from: string, to: string, posts: list<array{id: int, title: string}>, started: int}|null The record, or null if it is missing or malformed.
	 */
	private static function checked( mixed $stored ): ?array {
		if ( ! is_array( $stored ) || ! is_string( $stored['from'] ?? null ) || ! is_string( $stored['to'] ?? null )
			|| ! is_int( $stored['started'] ?? null ) || ! is_array( $stored['posts'] ?? null ) ) {
			return null;
		}

		$posts = array();

		foreach ( $stored['posts'] as $post ) {
			if ( ! is_array( $post ) || ! is_int( $post['id'] ?? null ) || ! is_string( $post['title'] ?? null ) ) {
				return null;
			}

			$posts[] = array(
				'id'    => $post['id'],
				'title' => $post['title'],
			);
		}

		return array(
			'from'    => $stored['from'],
			'to'      => $stored['to'],
			'posts'   => $posts,
			'started' => $stored['started'],
		);
	}
}
