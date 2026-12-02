<?php
/**
 * The [gpx-view] shortcode.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Shortcode;

use Sprocketry\Routes\Assets;
use Sprocketry\Routes\Gpx\Library;
use Sprocketry\Routes\Gpx\LookupFailure;
use Sprocketry\Routes\Rendering\ViewerRenderer;
use Sprocketry\Routes\Settings\Problem;
use Sprocketry\Routes\Settings\Resolver;
use Sprocketry\Routes\Settings\SiteSettings;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Handles [gpx-view], keeping GPX Viewer's shortcode working
 * (CLAUDE.md, "Backward compatibility contract").
 *
 * Public pages are read-only: this handler reads only its own attributes,
 * never request parameters, cookies or form data.
 */
final class GpxViewShortcode {

	/**
	 * Shortcode tag, unchanged from GPX Viewer.
	 */
	public const TAG = 'gpx-view';

	/**
	 * Creates the handler.
	 *
	 * @param \Closure(): Library      $library   Creates the GPX library (deferred until a shortcode renders).
	 * @param \Closure(): SiteSettings $site      Loads the site-wide settings.
	 * @param Resolver                 $resolver  Resolves display settings.
	 * @param ViewerRenderer           $renderer  Builds the HTML.
	 * @param Assets                   $assets    Enqueues scripts and styles.
	 * @param \Closure(): bool         $is_editor Whether the current user may see editor notices.
	 * @param \Closure(): string       $next_id   Returns a unique HTML id for each viewer.
	 */
	public function __construct(
		private readonly \Closure $library,
		private readonly \Closure $site,
		private readonly Resolver $resolver,
		private readonly ViewerRenderer $renderer,
		private readonly Assets $assets,
		private readonly \Closure $is_editor,
		private readonly \Closure $next_id
	) {}

	/**
	 * Registers the shortcode with WordPress.
	 */
	public function register(): void {
		add_shortcode( self::TAG, array( $this, 'render' ) );
	}

	/**
	 * Renders one [gpx-view] shortcode.
	 *
	 * @param mixed $attributes Attributes from WordPress: an array, or an empty string when there are none.
	 * @return string HTML.
	 */
	public function render( mixed $attributes ): string {
		$attributes = self::normalise_attributes( $attributes );
		$is_editor  = ( $this->is_editor )();
		$category   = $attributes['category'] ?? '';
		$file_name  = $attributes['gpx-file'] ?? '';

		if ( '' === trim( $category ) && '' === trim( $file_name ) ) {
			// GPX Viewer's bare [gpx-view] opened its track editor, which is out of scope.
			return $this->renderer->notices(
				$is_editor,
				array( __( 'A [gpx-view] shortcode with no attributes used to open the old GPX Viewer track editor. Sprocketry Routes has no track editor, so nothing is shown here.', 'sprocketry-routes' ) )
			);
		}

		if ( '' !== trim( $category ) && '' === trim( $file_name ) ) {
			return $this->render_list( $category, $is_editor );
		}

		$file = ( $this->library )()->find( $category, $file_name );

		if ( $file instanceof LookupFailure ) {
			return $this->renderer->render_unavailable( $is_editor, array( $file->editor_message ) );
		}

		$site     = ( $this->site )();
		$settings = $this->resolver->resolve( $site, $attributes );
		$tiles    = array();

		foreach ( $site->enabled_providers() as $provider ) {
			$tiles[ $provider->key ] = $provider->for_browser();
		}

		$this->assets->enqueue_viewer();

		return $this->renderer->render(
			$file,
			$settings,
			$tiles,
			( $this->next_id )(),
			$is_editor,
			array_map( static fn ( Problem $problem ): string => $problem->message, $settings->problems ),
			self::locale()
		);
	}

	/**
	 * Renders list mode: download links for the category's files (upload
	 * release design note, part C). Loads no scripts.
	 *
	 * @param string $category  Category name or slug.
	 * @param bool   $is_editor Whether the current user may see editor notices.
	 * @return string HTML.
	 */
	private function render_list( string $category, bool $is_editor ): string {
		$files = ( $this->library )()->files( $category );

		if ( $files instanceof LookupFailure ) {
			return $this->renderer->notices( $is_editor, array( $files->editor_message ) );
		}

		return $this->renderer->render_list(
			$files,
			$is_editor,
			array( __( 'This list of download links will be replaced by the Trip overview map in a later version.', 'sprocketry-routes' ) )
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
	private static function normalise_attributes( mixed $attributes ): array {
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

	/**
	 * The site language as a BCP 47 tag for number formatting.
	 *
	 * @return string E.g. "en-AU"; "en" if the WordPress locale is unusual.
	 */
	private static function locale(): string {
		$tag = str_replace( '_', '-', get_locale() );

		return 1 === preg_match( '/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/', $tag ) ? $tag : 'en';
	}
}
