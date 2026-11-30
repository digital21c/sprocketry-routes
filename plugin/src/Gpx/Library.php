<?php
/**
 * Finds GPX files in the uploads/gpx/ library.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Gpx;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Resolves a category and file name from a shortcode to a file in
 * wp-content/uploads/gpx/<category-slug>/, the layout kept from GPX Viewer.
 *
 * Every step is checked (CLAUDE.md, "Data integrity" and "Security"): the
 * category must exist, the file name must be a plain name ending in .gpx,
 * and the resolved path must lie inside the library folder.
 */
final class Library {

	/**
	 * Largest file the viewer will load: 20 MB (approved in the design note).
	 */
	public const MAX_BYTES = 20 * 1024 * 1024;

	/**
	 * A plain file name: letters, digits, spaces, dots, underscores, hyphens
	 * and parentheses, starting with a letter or digit and ending in .gpx.
	 * This rules out path separators, "..", NUL bytes and hidden files.
	 */
	private const FILE_NAME_PATTERN = '/^[\p{L}\p{N}][\p{L}\p{N} ._()\-]{0,195}\.gpx$/iu';

	/**
	 * A WordPress category slug (may contain percent-encoded UTF-8).
	 */
	private const SLUG_PATTERN = '/^[a-z0-9%_-]{1,200}$/';

	/**
	 * Creates a library.
	 *
	 * @param string $base_dir Absolute path of the uploads/gpx folder, without a trailing slash.
	 * @param string $base_url Public URL of the same folder, without a trailing slash.
	 */
	public function __construct(
		private readonly string $base_dir,
		private readonly string $base_url
	) {}

	/**
	 * Creates the library for this WordPress site.
	 *
	 * @return self
	 */
	public static function for_site(): self {
		$uploads = wp_upload_dir( null, false );

		return new self(
			rtrim( $uploads['basedir'], '/\\' ) . '/gpx',
			rtrim( $uploads['baseurl'], '/' ) . '/gpx'
		);
	}

	/**
	 * Finds a file.
	 *
	 * @param string $category  Category name or slug, as written in the shortcode.
	 * @param string $file_name File name including ".gpx".
	 * @return GpxFile|LookupFailure The file, or why it cannot be served.
	 */
	public function find( string $category, string $file_name ): GpxFile|LookupFailure {
		$slug = $this->category_slug( trim( $category ) );

		if ( $slug instanceof LookupFailure ) {
			return $slug;
		}

		$file_name = trim( $file_name );

		if ( '' === $file_name ) {
			return new LookupFailure(
				LookupFailure::FILE_MISSING,
				__( 'The shortcode has no gpx-file attribute.', 'sprocketry-routes' )
			);
		}

		if ( 1 !== preg_match( self::FILE_NAME_PATTERN, $file_name ) ) {
			return new LookupFailure(
				LookupFailure::FILE_NAME_INVALID,
				__( 'The gpx-file attribute must be a plain file name ending in .gpx, with no folders.', 'sprocketry-routes' )
			);
		}

		$base = realpath( $this->base_dir );
		$path = realpath( $this->base_dir . '/' . $slug . '/' . $file_name );

		// The resolved path must sit inside the library, even if links point elsewhere.
		if ( false === $base || false === $path || ! str_starts_with( $path, $base . DIRECTORY_SEPARATOR ) || ! is_file( $path ) ) {
			return new LookupFailure(
				LookupFailure::FILE_NOT_FOUND,
				sprintf(
					/* translators: 1: file name, 2: folder name inside uploads. */
					__( 'The file "%1$s" was not found in the uploads/gpx/%2$s/ folder.', 'sprocketry-routes' ),
					$file_name,
					$slug
				)
			);
		}

		$bytes = (int) filesize( $path );

		if ( 0 === $bytes ) {
			return new LookupFailure(
				LookupFailure::FILE_EMPTY,
				sprintf(
					/* translators: %s: file name. */
					__( 'The file "%s" is empty.', 'sprocketry-routes' ),
					$file_name
				)
			);
		}

		if ( $bytes > self::MAX_BYTES ) {
			return new LookupFailure(
				LookupFailure::FILE_TOO_LARGE,
				sprintf(
					/* translators: 1: file name, 2: file size in MB, 3: limit in MB. */
					__( 'The file "%1$s" is %2$s MB, which is over the %3$s MB limit.', 'sprocketry-routes' ),
					$file_name,
					number_format_i18n( $bytes / 1048576, 1 ),
					number_format_i18n( self::MAX_BYTES / 1048576 )
				)
			);
		}

		return new GpxFile(
			$this->base_url . '/' . rawurlencode( $slug ) . '/' . rawurlencode( $file_name ),
			$file_name,
			(string) preg_replace( '/\.gpx$/i', '', $file_name ),
			$bytes
		);
	}

	/**
	 * Resolves a category name or slug to its slug, which names its folder.
	 *
	 * @param string $category Category name or slug.
	 * @return string|LookupFailure The category's slug, or why it cannot be used.
	 */
	private function category_slug( string $category ): string|LookupFailure {
		if ( '' === $category ) {
			return new LookupFailure(
				LookupFailure::CATEGORY_MISSING,
				__( 'The shortcode has no category attribute.', 'sprocketry-routes' )
			);
		}

		$term = get_term_by( 'name', $category, 'category' );

		if ( ! $term instanceof \WP_Term ) {
			$term = get_term_by( 'slug', $category, 'category' );
		}

		if ( ! $term instanceof \WP_Term || 1 !== preg_match( self::SLUG_PATTERN, $term->slug ) ) {
			return new LookupFailure(
				LookupFailure::CATEGORY_NOT_FOUND,
				sprintf(
					/* translators: %s: category as written in the shortcode. */
					__( 'There is no category called "%s".', 'sprocketry-routes' ),
					mb_substr( $category, 0, 100 )
				)
			);
		}

		return $term->slug;
	}
}
