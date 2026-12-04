<?php
/**
 * Rules for the settings page's text fields.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Settings;

use Sprocketry\Routes\Tiles\Providers;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Validation for provider, preset and tolerance fields (settings release
 * design note, section 4). Every method returns a plain-text message for
 * administrators, or null when the value is allowed. Nothing is ever
 * corrected silently: a value that would need changing is rejected.
 */
final class FieldRules {

	/**
	 * Smallest point reduction tolerance, in metres.
	 */
	public const TOLERANCE_MIN = 0.5;

	/**
	 * Largest point reduction tolerance, in metres.
	 */
	public const TOLERANCE_MAX = 50.0;

	/**
	 * Longest provider label (shown in the layer switcher).
	 */
	public const LABEL_MAX = 60;

	/**
	 * Longest preset description.
	 */
	public const DESCRIPTION_MAX = 200;

	/**
	 * Longest provider or preset short name.
	 */
	public const IDENTIFIER_MAX = 40;

	/**
	 * Longest tile URL template.
	 */
	public const URL_MAX = 500;

	/**
	 * Longest attribution.
	 */
	public const ATTRIBUTION_MAX = 1000;

	/**
	 * Longest API key.
	 */
	public const API_KEY_MAX = 200;

	/**
	 * Smallest maximum zoom a provider may have.
	 */
	public const ZOOM_MIN = 1;

	/**
	 * Largest maximum zoom a provider may have.
	 */
	public const ZOOM_MAX = 22;

	/**
	 * Maximum zoom a new provider starts with.
	 */
	public const ZOOM_DEFAULT = 18;

	/**
	 * Placeholders a tile URL may contain.
	 */
	private const URL_PLACEHOLDERS = array( '{s}', '{z}', '{x}', '{y}', '{r}', '{apikey}' );

	/**
	 * Checks a provider or preset name used as an identifier.
	 *
	 * @param string $name Name.
	 * @return string|null Message, or null if allowed.
	 */
	public static function identifier_problem( string $name ): ?string {
		return 1 === preg_match( '/^[a-z0-9](?:[a-z0-9-]{0,' . ( self::IDENTIFIER_MAX - 2 ) . '}[a-z0-9])?$/D', $name )
			? null
			: __( 'Use 1–40 lowercase letters, digits and hyphens, starting and ending with a letter or digit.', 'sprocketry-routes' );
	}

	/**
	 * Checks plain text such as a provider label or preset description.
	 *
	 * @param string $text     Text.
	 * @param int    $max      Longest allowed length.
	 * @param bool   $required Whether it may be empty.
	 * @return string|null Message, or null if allowed.
	 */
	public static function text_problem( string $text, int $max, bool $required ): ?string {
		if ( $required && '' === trim( $text ) ) {
			return __( 'This field is required.', 'sprocketry-routes' );
		}

		if ( 1 !== preg_match( '//u', $text ) || mb_strlen( $text ) > $max || 1 === preg_match( '/[\x00-\x1F\x7F]/', $text ) ) {
			return sprintf(
				/* translators: %d: maximum number of characters. */
				__( 'Use at most %d characters of plain text, without tabs or line breaks.', 'sprocketry-routes' ),
				$max
			);
		}

		return null;
	}

	/**
	 * Checks a tile URL template.
	 *
	 * @param string $url Template.
	 * @return string|null Message, or null if allowed.
	 */
	public static function tile_url_problem( string $url ): ?string {
		$remainder = str_replace( self::URL_PLACEHOLDERS, '', $url );

		$valid = strlen( $url ) <= self::URL_MAX
			&& 1 === preg_match( '#^https://[A-Za-z0-9.{}-]+(?::\d{1,5})?/#', $url )
			&& str_contains( $url, '{z}' ) && str_contains( $url, '{x}' ) && str_contains( $url, '{y}' )
			&& 1 === preg_match( '#^[A-Za-z0-9._~:/?&=%+,;@\-]+$#', $remainder );

		return $valid
			? null
			/* translators: {z}, {x}, {y}, {s}, {r} and {apikey} are tile address placeholders; keep them exactly as written. */
			: __( 'Enter an https:// address containing {z}, {x} and {y}. It may also contain {s}, {r} and {apikey}, and no spaces, quotes or angle brackets.', 'sprocketry-routes' );
	}

	/**
	 * Checks attribution text: plain text and https/http links only.
	 *
	 * The value must already be in its allowed form; anything wp_kses would
	 * remove makes it invalid rather than being removed silently.
	 *
	 * @param string $attribution Attribution HTML.
	 * @return string|null Message, or null if allowed.
	 */
	public static function attribution_problem( string $attribution ): ?string {
		if ( '' === trim( wp_strip_all_tags( $attribution ) ) ) {
			return __( 'An attribution is required by every map provider.', 'sprocketry-routes' );
		}

		$allowed = wp_kses( $attribution, array( 'a' => array( 'href' => true ) ), array( 'http', 'https' ) );

		return strlen( $attribution ) <= self::ATTRIBUTION_MAX && $allowed === $attribution
			? null
			: sprintf(
				/* translators: %s: maximum number of characters. */
				__( 'Use plain text and links (<a href="https://…">) only, at most %s characters.', 'sprocketry-routes' ),
				number_format_i18n( self::ATTRIBUTION_MAX )
			);
	}

	/**
	 * Checks an API key.
	 *
	 * @param string $key API key (may be empty).
	 * @return string|null Message, or null if allowed.
	 */
	public static function api_key_problem( string $key ): ?string {
		return 1 === preg_match( '/^[A-Za-z0-9._~-]{0,' . self::API_KEY_MAX . '}$/D', $key )
			? null
			: sprintf(
				/* translators: %d: maximum number of characters. */
				__( 'An API key may contain only letters, digits, dots, underscores, tildes and hyphens (at most %d).', 'sprocketry-routes' ),
				self::API_KEY_MAX
			);
	}

	/**
	 * Reads a whole number from text within a range.
	 *
	 * @param mixed $raw Raw value.
	 * @param int   $min Smallest allowed.
	 * @param int   $max Largest allowed.
	 * @return int|null The number, or null if not allowed.
	 */
	public static function integer( mixed $raw, int $min, int $max ): ?int {
		$setting = Setting::integer( 'n', $min, $min, $max );
		$value   = $setting->normalise( $raw );

		return is_int( $value ) ? $value : null;
	}

	/**
	 * The tolerance limits as numbers for messages, e.g. array( "0.5", "50" ).
	 *
	 * @return array{string, string} Smallest and largest, formatted for the site's language.
	 */
	public static function tolerance_limits(): array {
		return array( number_format_i18n( self::TOLERANCE_MIN, 1 ), number_format_i18n( self::TOLERANCE_MAX ) );
	}

	/**
	 * Describes an acceptable tolerance, for messages: the one wording used
	 * by the settings page and the GPX Viewer import (code review CR-08).
	 *
	 * @return string E.g. "a number of metres from 0.5 to 50, with at most two decimal places".
	 */
	public static function tolerance_allowed(): string {
		return vsprintf(
			/* translators: 1: smallest tolerance, 2: largest tolerance. */
			__( 'a number of metres from %1$s to %2$s, with at most two decimal places', 'sprocketry-routes' ),
			self::tolerance_limits()
		);
	}

	/**
	 * Reads a point reduction tolerance in metres.
	 *
	 * @param mixed $raw Raw value: a number, or digits with an optional decimal part.
	 * @return float|null The tolerance, or null if not allowed.
	 */
	public static function tolerance( mixed $raw ): ?float {
		if ( is_int( $raw ) || is_float( $raw ) ) {
			$value = (float) $raw;
		} elseif ( is_string( $raw ) && 1 === preg_match( '/^\s*\d{1,3}(?:\.\d{1,2})?\s*$/', $raw ) ) {
			$value = (float) trim( $raw );
		} else {
			return null;
		}

		return $value >= self::TOLERANCE_MIN && $value <= self::TOLERANCE_MAX ? $value : null;
	}

	/**
	 * Whether a name belongs to a built-in provider.
	 *
	 * @param string $key Provider key.
	 * @return bool
	 */
	public static function is_builtin_provider( string $key ): bool {
		return in_array( $key, Providers::keys(), true );
	}
}
