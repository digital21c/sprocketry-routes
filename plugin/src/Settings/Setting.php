<?php
/**
 * Definition of one display setting.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Settings;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * One setting's name, type, default and validation rule.
 *
 * This is the single definition every layer derives from (CLAUDE.md,
 * "Settings"): built-in defaults, stored site-wide values and shortcode
 * attributes are all validated here. The key doubles as the shortcode
 * attribute name.
 */
final class Setting {

	/**
	 * A colour, #rgb or #rrggbb.
	 */
	public const TYPE_COLOUR = 'colour';

	/**
	 * A whole number within a range.
	 */
	public const TYPE_INTEGER = 'integer';

	/**
	 * One value from a fixed list.
	 */
	public const TYPE_CHOICE = 'choice';

	/**
	 * On or off ("yes" or "no" in shortcodes).
	 */
	public const TYPE_SWITCH = 'switch';

	/**
	 * Creates a definition. Use the named constructors.
	 *
	 * @param string          $key     Setting key and shortcode attribute name.
	 * @param string          $type    One of the TYPE_* constants.
	 * @param string|int|bool $default_value Built-in default; must itself be valid.
	 * @param list<string>    $choices Allowed values for TYPE_CHOICE.
	 * @param int             $min     Smallest allowed value for TYPE_INTEGER.
	 * @param int             $max     Largest allowed value for TYPE_INTEGER.
	 */
	private function __construct(
		public readonly string $key,
		public readonly string $type,
		public readonly string|int|bool $default_value,
		public readonly array $choices = array(),
		public readonly int $min = 0,
		public readonly int $max = 0
	) {}

	/**
	 * A colour written as #rgb or #rrggbb.
	 *
	 * @param string $key     Setting key.
	 * @param string $default_value Default colour.
	 * @return self
	 */
	public static function colour( string $key, string $default_value ): self {
		return new self( $key, self::TYPE_COLOUR, $default_value );
	}

	/**
	 * A whole number within an inclusive range.
	 *
	 * @param string $key     Setting key.
	 * @param int    $default_value Default value.
	 * @param int    $min     Smallest allowed value.
	 * @param int    $max     Largest allowed value.
	 * @return self
	 */
	public static function integer( string $key, int $default_value, int $min, int $max ): self {
		return new self( $key, self::TYPE_INTEGER, $default_value, array(), $min, $max );
	}

	/**
	 * One value from a fixed list.
	 *
	 * @param string       $key     Setting key.
	 * @param string       $default_value Default value.
	 * @param list<string> $choices Allowed values.
	 * @return self
	 */
	public static function choice( string $key, string $default_value, array $choices ): self {
		return new self( $key, self::TYPE_CHOICE, $default_value, $choices );
	}

	/**
	 * An on/off switch, written "yes" or "no" in shortcodes.
	 *
	 * @param string $key     Setting key.
	 * @param bool   $default_value Default state.
	 * @return self
	 */
	public static function switch( string $key, bool $default_value ): self {
		return new self( $key, self::TYPE_SWITCH, $default_value );
	}

	/**
	 * Validates and normalises a raw value from a shortcode or stored settings.
	 *
	 * Nothing is coerced loosely: "12px" is not 12, and "1" is not yes.
	 * Only surrounding whitespace, which WordPress shortcode parsing can
	 * leave behind, and the case of colours, choices and yes/no are
	 * forgiven, so "Yes " is yes.
	 *
	 * @param mixed $raw Raw value.
	 * @return string|int|bool|null The normalised value, or null if invalid.
	 */
	public function normalise( mixed $raw ): string|int|bool|null {
		return match ( $this->type ) {
			self::TYPE_COLOUR  => $this->normalise_colour( $raw ),
			self::TYPE_INTEGER => $this->normalise_integer( $raw ),
			self::TYPE_CHOICE  => $this->normalise_choice( $raw ),
			default            => $this->normalise_switch( $raw ),
		};
	}

	/**
	 * Describes the allowed values for messages, e.g. "a whole number from 1 to 20".
	 *
	 * @return string Translated description.
	 */
	public function allowed_values(): string {
		return match ( $this->type ) {
			self::TYPE_COLOUR  => __( 'a colour such as #8b008b', 'sprocketry-routes' ),
			self::TYPE_INTEGER => sprintf(
				/* translators: 1: smallest allowed number, 2: largest allowed number. */
				__( 'a whole number from %1$d to %2$d', 'sprocketry-routes' ),
				$this->min,
				$this->max
			),
			self::TYPE_CHOICE  => sprintf(
				/* translators: %s: comma-separated list of allowed values. */
				__( 'one of: %s', 'sprocketry-routes' ),
				implode( ', ', $this->choices )
			),
			default            => __( 'yes or no', 'sprocketry-routes' ),
		};
	}

	/**
	 * Normalises a colour to lowercase #rgb or #rrggbb.
	 *
	 * @param mixed $raw Raw value.
	 * @return string|null
	 */
	private function normalise_colour( mixed $raw ): ?string {
		if ( ! is_string( $raw ) ) {
			return null;
		}

		$value = strtolower( trim( $raw ) );

		return 1 === preg_match( '/^#(?:[0-9a-f]{3}){1,2}$/D', $value ) ? $value : null;
	}

	/**
	 * Normalises a whole number within range. Accepts integers and digit-only strings.
	 *
	 * @param mixed $raw Raw value.
	 * @return int|null
	 */
	private function normalise_integer( mixed $raw ): ?int {
		if ( is_int( $raw ) ) {
			$value = $raw;
		} elseif ( is_string( $raw ) && 1 === preg_match( '/^\s*-?\d{1,9}\s*$/', $raw ) ) {
			$value = (int) trim( $raw );
		} else {
			return null;
		}

		return ( $value >= $this->min && $value <= $this->max ) ? $value : null;
	}

	/**
	 * Normalises a value from the allowed list (case-insensitive).
	 *
	 * @param mixed $raw Raw value.
	 * @return string|null
	 */
	private function normalise_choice( mixed $raw ): ?string {
		if ( ! is_string( $raw ) ) {
			return null;
		}

		$value = strtolower( trim( $raw ) );

		return in_array( $value, $this->choices, true ) ? $value : null;
	}

	/**
	 * Normalises a switch. Accepts booleans (stored settings) and "yes"/"no" (shortcodes).
	 *
	 * @param mixed $raw Raw value.
	 * @return bool|null
	 */
	private function normalise_switch( mixed $raw ): ?bool {
		if ( is_bool( $raw ) ) {
			return $raw;
		}

		if ( ! is_string( $raw ) ) {
			return null;
		}

		return match ( strtolower( trim( $raw ) ) ) {
			'yes'   => true,
			'no'    => false,
			default => null,
		};
	}
}
