<?php
/**
 * Checks one [gpx-view] shortcode.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Shortcode;

use Sprocketry\Routes\Gpx\Library;
use Sprocketry\Routes\Gpx\LookupFailure;
use Sprocketry\Routes\Settings\Problem;
use Sprocketry\Routes\Settings\Resolver;
use Sprocketry\Routes\Settings\SiteSettings;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Works out what a shortcode shows and what is wrong with it: the one place
 * that decides, used both when a post is shown and by the shortcode check
 * page (shortcode check design note, section 2, "What is checked").
 */
final class MapInspector {

	/**
	 * Creates an inspector.
	 *
	 * @param \Closure(): Library      $library  Creates the GPX library (deferred until needed).
	 * @param \Closure(): SiteSettings $site     Loads the site-wide settings.
	 * @param Resolver                 $resolver Resolves display settings.
	 */
	public function __construct(
		private readonly \Closure $library,
		private readonly \Closure $site,
		private readonly Resolver $resolver
	) {}

	/**
	 * Checks one shortcode.
	 *
	 * @param mixed $attributes Attributes as WordPress parses them: an array, or a string when there are none.
	 * @return Inspection
	 */
	public function inspect( mixed $attributes ): Inspection {
		$attributes = self::normalise_attributes( $attributes );
		$category   = $attributes['category'] ?? '';
		$file_name  = $attributes['gpx-file'] ?? '';

		if ( '' === trim( $category ) && '' === trim( $file_name ) ) {
			return new Inspection(
				Inspection::KIND_BARE,
				notes: array( __( 'A [gpx-view] shortcode with no attributes used to open the old GPX Viewer track editor. Sprocketry Routes has no track editor, so nothing is shown here.', 'sprocketry-routes' ) )
			);
		}

		if ( '' !== trim( $category ) && '' === trim( $file_name ) ) {
			$files = ( $this->library )()->files( $category );

			return $files instanceof LookupFailure
				? new Inspection( Inspection::KIND_LIST, errors: array( $files->editor_message ) )
				: new Inspection(
					Inspection::KIND_LIST,
					notes: array( __( 'This list of download links will be replaced by the Trip overview map in a later version.', 'sprocketry-routes' ) ),
					files: $files
				);
		}

		$file = ( $this->library )()->find( $category, $file_name );

		if ( $file instanceof LookupFailure ) {
			return new Inspection( Inspection::KIND_UNAVAILABLE, errors: array( $file->editor_message ) );
		}

		$site     = ( $this->site )();
		$settings = $this->resolver->resolve( $site, $attributes );

		return new Inspection(
			Inspection::KIND_MAP,
			warnings: array_map( static fn ( Problem $problem ): string => $problem->message, $settings->problems ),
			file: $file,
			settings: $settings,
			site: $site
		);
	}

	/**
	 * Converts WordPress's attribute value into a string map.
	 *
	 * WordPress passes an empty string when a shortcode has no attributes, and
	 * numeric keys for values written without a name (e.g. [gpx-view foo]).
	 * Those unnamed values are ignored.
	 *
	 * @param mixed $attributes Raw attributes.
	 * @return array<string, string>
	 */
	public static function normalise_attributes( mixed $attributes ): array {
		if ( ! is_array( $attributes ) ) {
			return array();
		}

		$normalised = array();

		foreach ( $attributes as $name => $value ) {
			if ( is_string( $name ) && is_scalar( $value ) ) {
				$normalised[ strtolower( $name ) ] = (string) $value;
			}
		}

		return $normalised;
	}
}
