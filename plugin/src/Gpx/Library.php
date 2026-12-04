<?php
/**
 * Finds GPX files in the uploads/gpx/ library.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Gpx;

use Sprocketry\Routes\Upload\NameRules;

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

		return new self( self::folder_in( $uploads['basedir'] ), rtrim( $uploads['baseurl'], '/' ) . '/gpx' );
	}

	/**
	 * The library folder for this WordPress site: uploads/gpx, the layout kept
	 * from GPX Viewer. The one place that names it (code review CR-29).
	 *
	 * @return string Absolute path, without a trailing slash.
	 */
	public static function site_folder(): string {
		return self::folder_in( wp_upload_dir( null, false )['basedir'] );
	}

	/**
	 * The library folder inside an uploads folder.
	 *
	 * @param string $uploads Absolute path of the uploads folder.
	 * @return string Absolute path of uploads/gpx, without a trailing slash.
	 */
	private static function folder_in( string $uploads ): string {
		return rtrim( $uploads, '/\\' ) . '/gpx';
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

		// MapInspector sends a shortcode without gpx-file to the Trip overview,
		// so this is a guard for other callers rather than a path readers can reach.
		if ( '' === $file_name ) {
			return new LookupFailure(
				LookupFailure::FILE_MISSING,
				__( 'The shortcode has no gpx-file attribute.', 'sprocketry-routes' )
			);
		}

		if ( ! NameRules::is_plain_file_name( $file_name ) ) {
			return new LookupFailure(
				LookupFailure::FILE_NAME_INVALID,
				__( 'The gpx-file attribute must be a plain file name ending in .gpx, with no folders.', 'sprocketry-routes' )
			);
		}

		$path = self::confine( $this->base_dir . '/' . $slug . '/' . $file_name, $this->base_dir );

		$stat = null === $path ? null : self::file_stat( $path );

		// The resolved path must sit inside the library, even if links point elsewhere.
		if ( null === $path || null === $stat || ! is_file( $path ) ) {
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

		$bytes = $stat['size'];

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
			$bytes,
			$stat['mtime']
		);
	}

	/**
	 * Lists the GPX files in a category's folder, for the Trip overview.
	 *
	 * @param string $category Category name or slug, as written in the shortcode.
	 * @return list<GpxFile>|LookupFailure Files sorted by name (empty if the folder is missing), or why the category cannot be used.
	 */
	public function files( string $category ): array|LookupFailure {
		$slug = $this->category_slug( trim( $category ) );

		return $slug instanceof LookupFailure ? $slug : $this->files_in( $slug );
	}

	/**
	 * Lists the GPX files in a category folder.
	 *
	 * Only plain .gpx names inside the library are listed; links that lead
	 * outside it and anything else in the folder are skipped.
	 *
	 * @param string $slug Category slug, as WordPress stores it; one that is not a plain slug has no files.
	 * @return list<GpxFile> Files sorted naturally by name, ignoring case.
	 */
	public function files_in( string $slug ): array {
		if ( 1 !== preg_match( NameRules::SLUG_PATTERN, $slug ) ) {
			return array();
		}

		$folder = self::confine( $this->base_dir . '/' . $slug, $this->base_dir );

		if ( null === $folder ) {
			return array();
		}

		$names = array_values(
			array_filter(
				(array) scandir( $folder ),
				static fn ( mixed $name ): bool => is_string( $name ) && NameRules::is_plain_file_name( $name )
			)
		);
		natcasesort( $names );

		$files = array();

		foreach ( $names as $name ) {
			$path = self::confine( $folder . '/' . $name, $this->base_dir );
			$stat = null === $path ? null : self::file_stat( $path );

			if ( null === $path || null === $stat || ! is_file( $path ) ) {
				continue;
			}

			$files[] = new GpxFile(
				$this->base_url . '/' . rawurlencode( $slug ) . '/' . rawurlencode( $name ),
				$name,
				(string) preg_replace( '/\.gpx$/i', '', $name ),
				$stat['size'],
				$stat['mtime']
			);
		}

		return $files;
	}

	/**
	 * Counts the track and route points in a library file without parsing it.
	 *
	 * @param string $slug      Category slug; one that is not a plain slug counts nothing.
	 * @param string $file_name File name, as returned by files_in().
	 * @return int Number of <trkpt> and <rtept> elements, or 0 if the file is unreadable or over the size limit.
	 */
	public function point_count( string $slug, string $file_name ): int {
		$path = $this->base_dir . '/' . $slug . '/' . $file_name;

		if ( ! NameRules::is_plain_file_name( $file_name ) || 1 !== preg_match( NameRules::SLUG_PATTERN, $slug ) || ! is_file( $path ) ) {
			return 0;
		}

		$stat = self::file_stat( $path );

		if ( null === $stat || $stat['size'] > self::MAX_BYTES ) {
			return 0;
		}

		$text = (string) file_get_contents( $path ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- Local library file, size-checked above.

		return substr_count( $text, '<trkpt' ) + substr_count( $text, '<rtept' );
	}

	/**
	 * Public URL of the library folder itself, used to check that listings are refused.
	 *
	 * @return string URL ending with a slash.
	 */
	public function folder_url(): string {
		return $this->base_url . '/';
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

		if ( ! $term instanceof \WP_Term || 1 !== preg_match( NameRules::SLUG_PATTERN, $term->slug ) ) {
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

	/**
	 * A file's size and modification time, or null if the file has gone.
	 *
	 * Another request may remove a file between listing a folder and reading
	 * its details; that file is then skipped, without a PHP warning in the
	 * page or a REST reply (security review SR-24).
	 *
	 * @param string $path File path.
	 * @return array{size: int, mtime: int}|null
	 */
	public static function file_stat( string $path ): ?array {
		// phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- a file removed meanwhile is an expected outcome, handled by the caller; the warning would only leak into output.
		$stat = @stat( $path );

		return false === $stat ? null : array(
			'size'  => $stat['size'],
			'mtime' => $stat['mtime'],
		);
	}

	/**
	 * A path resolved and checked to lie inside a folder: the one check that
	 * keeps every read and write in the library (CLAUDE.md, "Files on the
	 * server"; security review SR-51). Links are followed first, so a link
	 * pointing out of the folder is refused; the folder itself is refused too.
	 *
	 * @param string $path Path.
	 * @param string $base The folder, normally the library.
	 * @return string|null The resolved path, or null if it is missing or not inside.
	 */
	public static function confine( string $path, string $base ): ?string {
		$real = realpath( $path );
		$root = realpath( $base );

		return false !== $real && false !== $root && str_starts_with( $real, $root . DIRECTORY_SEPARATOR ) ? $real : null;
	}
}
