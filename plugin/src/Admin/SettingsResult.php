<?php
/**
 * What the settings page shows after a form is submitted.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Admin;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * The outcome of the last submission, carried across the redirect back to
 * the page in a short-lived transient for the current user only.
 *
 * The transient is stored data, so it is re-checked when read: anything that
 * is not the expected shape is discarded.
 */
final class SettingsResult {

	/**
	 * Seconds the result is kept: long enough for the redirect, no longer.
	 */
	public const LIFETIME = 120;

	/**
	 * Creates a result.
	 *
	 * @param string                    $operation Operation that was submitted.
	 * @param string                    $target    Provider or preset the form was for, or an empty string.
	 * @param string                    $message   What was saved, or an empty string.
	 * @param array<string, string>     $errors    Rejected fields: form field name → message.
	 * @param array<string, string>     $rejected  Submitted text of rejected fields, to show again for correcting.
	 * @param array<string, mixed>|null $confirm   Confirmation request: message, posts, presets and the fields to resubmit.
	 */
	public function __construct(
		public readonly string $operation,
		public readonly string $target,
		public readonly string $message,
		public readonly array $errors,
		public readonly array $rejected,
		public readonly ?array $confirm
	) {}

	/**
	 * Saves the result for the current user.
	 *
	 * @param int $user_id User.
	 */
	public function remember( int $user_id ): void {
		set_transient(
			self::key( $user_id ),
			array(
				'operation' => $this->operation,
				'target'    => $this->target,
				'message'   => $this->message,
				'errors'    => $this->errors,
				'rejected'  => $this->rejected,
				'confirm'   => $this->confirm,
			),
			self::LIFETIME
		);
	}

	/**
	 * Reads and forgets the current user's result.
	 *
	 * @param int $user_id User.
	 * @return self|null Null if there is none, or it is damaged.
	 */
	public static function take( int $user_id ): ?self {
		$raw = get_transient( self::key( $user_id ) );

		if ( false === $raw ) {
			return null;
		}

		delete_transient( self::key( $user_id ) );

		if ( ! is_array( $raw ) ) {
			return null;
		}

		$operation = $raw['operation'] ?? null;
		$target    = $raw['target'] ?? null;
		$message   = $raw['message'] ?? null;
		$errors    = self::strings( $raw['errors'] ?? null );
		$rejected  = self::strings( $raw['rejected'] ?? null );
		$confirm   = $raw['confirm'] ?? null;

		if ( ! is_string( $operation ) || ! is_string( $target ) || ! is_string( $message ) || null === $errors || null === $rejected || ! ( null === $confirm || is_array( $confirm ) ) ) {
			return null;
		}

		return new self( $operation, $target, $message, $errors, $rejected, null === $confirm ? null : array_filter( $confirm, 'is_string', ARRAY_FILTER_USE_KEY ) );
	}

	/**
	 * Whether this result is for a given form.
	 *
	 * @param string $operation Form's operation.
	 * @param string $target    Provider or preset the form is for, or an empty string.
	 * @return bool
	 */
	public function is_for( string $operation, string $target = '' ): bool {
		return $this->operation === $operation && $this->target === $target;
	}

	/**
	 * Transient name for a user.
	 *
	 * @param int $user_id User.
	 * @return string
	 */
	private static function key( int $user_id ): string {
		return 'sprocketry_routes_settings_result_' . $user_id;
	}

	/**
	 * Checks that a value is a map of strings.
	 *
	 * @param mixed $value Value.
	 * @return array<string, string>|null The map, or null if it is anything else.
	 */
	private static function strings( mixed $value ): ?array {
		if ( ! is_array( $value ) ) {
			return null;
		}

		$strings = array();

		foreach ( $value as $key => $item ) {
			if ( ! is_string( $key ) || ! is_string( $item ) ) {
				return null;
			}

			$strings[ $key ] = $item;
		}

		return $strings;
	}
}
