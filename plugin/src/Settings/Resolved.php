<?php
/**
 * Result of resolving settings for one viewer.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Settings;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * The effective settings for one viewer, plus any rejected values.
 */
final class Resolved {

	/**
	 * Creates a result.
	 *
	 * @param array<string, string|int|bool> $values   Effective value for every setting, keyed by setting key.
	 * @param list<Problem>                  $problems Values that were rejected and replaced by a lower layer.
	 */
	public function __construct(
		public readonly array $values,
		public readonly array $problems
	) {}

	/**
	 * Returns a string setting.
	 *
	 * @param string $key Setting key.
	 * @return string
	 * @throws \LogicException If the setting is unknown or not a string.
	 */
	public function string( string $key ): string {
		$value = $this->values[ $key ] ?? null;

		if ( ! is_string( $value ) ) {
			throw new \LogicException( esc_html( "Setting {$key} is not a string." ) );
		}

		return $value;
	}

	/**
	 * Returns an integer setting.
	 *
	 * @param string $key Setting key.
	 * @return int
	 * @throws \LogicException If the setting is unknown or not an integer.
	 */
	public function integer( string $key ): int {
		$value = $this->values[ $key ] ?? null;

		if ( ! is_int( $value ) ) {
			throw new \LogicException( esc_html( "Setting {$key} is not an integer." ) );
		}

		return $value;
	}

	/**
	 * Returns a switch setting.
	 *
	 * @param string $key Setting key.
	 * @return bool
	 * @throws \LogicException If the setting is unknown or not a switch.
	 */
	public function switch( string $key ): bool {
		$value = $this->values[ $key ] ?? null;

		if ( ! is_bool( $value ) ) {
			throw new \LogicException( esc_html( "Setting {$key} is not a switch." ) );
		}

		return $value;
	}
}
