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
 * Works out what a shortcode shows and what is wrong with it, both when a
 * post is shown and on the shortcode check page (shortcode check design
 * note, section 2, "What is checked").
 *
 * RidePosts, which links a Trip overview's rides to their posts, applies the
 * same single-map rule (both attributes set, then Library::find) without
 * this class: it runs for every public post on each overview render, and
 * resolving each shortcode's settings there would cost much and add nothing.
 */
final class MapInspector {

	/**
	 * The most rides a Trip overview map shows (trip overview design note, section 4).
	 */
	public const MAX_RIDES = 100;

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
			return $this->inspect_overview( $category, $attributes );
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
	 * Checks a Trip overview shortcode: the category, its files and the
	 * display settings (trip overview design note, sections 2 and 3).
	 *
	 * @param string                $category   Category name or slug, as written.
	 * @param array<string, string> $attributes All attributes.
	 * @return Inspection
	 */
	private function inspect_overview( string $category, array $attributes ): Inspection {
		$files = ( $this->library )()->files( $category );

		if ( $files instanceof LookupFailure ) {
			return new Inspection( Inspection::KIND_LIST, errors: array( $files->editor_message ) );
		}

		$site     = ( $this->site )();
		$settings = $this->resolver->resolve( $site, $attributes );
		$warnings = array_map( static fn ( Problem $problem ): string => $problem->message, $settings->problems );
		$notes    = array();

		if ( isset( $attributes['color'] ) ) {
			$warnings[] = __( 'The color attribute has no effect on a trip overview, because each ride has its own colour. Remove it from the shortcode.', 'sprocketry-routes' );
		}

		if ( count( $files ) > self::MAX_RIDES ) {
			$warnings[] = sprintf(
				/* translators: 1: number of GPX files in the category, 2: the most a trip overview shows. */
				__( 'This category has %1$d GPX files. A trip overview shows at most %2$d, so only the first %2$d are shown.', 'sprocketry-routes' ),
				count( $files ),
				self::MAX_RIDES
			);
			$files = array_slice( $files, 0, self::MAX_RIDES );
		}

		if ( array() === $files ) {
			$notes[] = __( 'This category has no GPX files yet, so readers see nothing here.', 'sprocketry-routes' );
		}

		return new Inspection(
			Inspection::KIND_LIST,
			warnings: $warnings,
			notes: $notes,
			settings: $settings,
			site: $site,
			files: $files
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
