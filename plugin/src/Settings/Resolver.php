<?php
/**
 * Resolves the effective settings for one viewer.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Settings;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Applies the three settings layers: built-in default, then the stored
 * site-wide value, then the shortcode attribute (CLAUDE.md, "Settings").
 *
 * Settings are resolved on every render and never written back, so a change
 * to the site-wide settings reaches every post at once. An invalid value in
 * any layer is ignored in favour of the layer below and reported as a Problem.
 */
final class Resolver {

	/**
	 * Name of the WordPress option holding the site-wide settings.
	 */
	public const OPTION = 'sprocketry_routes_settings';

	/**
	 * Shortcode attributes that identify the file rather than set a display option.
	 */
	private const FILE_ATTRIBUTES = array( 'category', 'gpx-file' );

	/**
	 * Creates a resolver.
	 *
	 * @param array<string, Setting> $schema Settings definitions, keyed by key.
	 */
	public function __construct(
		private readonly array $schema
	) {}

	/**
	 * Resolves settings from the stored option and a shortcode's attributes.
	 *
	 * @param mixed                 $stored     Value of the site-wide option (anything, since stored data is re-validated on read).
	 * @param array<string, string> $attributes Shortcode attributes, keys already lowercased by WordPress.
	 * @return Resolved
	 */
	public function resolve( mixed $stored, array $attributes ): Resolved {
		$problems = array();

		if ( ! is_array( $stored ) ) {
			if ( false !== $stored && null !== $stored && '' !== $stored ) {
				$problems[] = new Problem(
					__( 'The saved Sprocketry Routes settings are damaged, so the built-in defaults are being used.', 'sprocketry-routes' )
				);
			}
			$stored = array();
		}

		$values = array();

		foreach ( $this->schema as $key => $setting ) {
			$value = $setting->default_value;

			if ( array_key_exists( $key, $stored ) ) {
				$from_site = $setting->normalise( $stored[ $key ] );

				if ( null === $from_site ) {
					$problems[] = new Problem(
						sprintf(
							/* translators: %s: setting name. */
							__( 'The saved site-wide value for "%s" is invalid, so the built-in default is being used.', 'sprocketry-routes' ),
							$key
						)
					);
				} else {
					$value = $from_site;
				}
			}

			if ( array_key_exists( $key, $attributes ) ) {
				$from_shortcode = $setting->normalise( $attributes[ $key ] );

				if ( null === $from_shortcode ) {
					$problems[] = new Problem(
						sprintf(
							/* translators: 1: attribute name, 2: value given, 3: description of allowed values. */
							__( 'The shortcode attribute %1$s="%2$s" is not valid (expected %3$s), so the site-wide value is being used.', 'sprocketry-routes' ),
							$key,
							self::shorten( $attributes[ $key ] ),
							$setting->allowed_values()
						)
					);
				} else {
					$value = $from_shortcode;
				}
			}

			$values[ $key ] = $value;
		}

		foreach ( array_keys( $attributes ) as $name ) {
			if ( ! isset( $this->schema[ $name ] ) && ! in_array( $name, self::FILE_ATTRIBUTES, true ) ) {
				$problems[] = new Problem(
					sprintf(
						/* translators: %s: attribute name. */
						__( 'The shortcode attribute "%s" is not recognised and has been ignored. Check its spelling.', 'sprocketry-routes' ),
						self::shorten( $name )
					)
				);
			}
		}

		return new Resolved( $values, $problems );
	}

	/**
	 * Shortens a user-supplied value for display in a message.
	 *
	 * @param string $value Raw value.
	 * @return string At most 60 characters.
	 */
	private static function shorten( string $value ): string {
		return mb_strlen( $value ) > 60 ? mb_substr( $value, 0, 57 ) . '…' : $value;
	}
}
