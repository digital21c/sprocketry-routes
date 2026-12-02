<?php
/**
 * Saves GPX files into the library safely.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Upload;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Writes a file into uploads/gpx/<category-slug>/ atomically and verified
 * (CLAUDE.md, "Atomic, verified writes"):
 *
 * 1. write to a hidden temporary file in the same folder;
 * 2. read it back and check it is identical, well-formed, with the right point count;
 * 3. rename it into place, which replaces a file in one step.
 *
 * Any failure removes the temporary file and leaves the library unchanged.
 *
 * Plain PHP file functions are used rather than WP_Filesystem: the plugin
 * writes only inside the uploads folder, which WordPress itself must be able
 * to write to directly, and WP_Filesystem may otherwise ask for FTP details.
 */
final class TrackStore {

	/**
	 * Creates a store.
	 *
	 * @param string $base_dir Absolute path of uploads/gpx, without a trailing slash.
	 */
	public function __construct(
		private readonly string $base_dir
	) {}

	/**
	 * Creates the store for this WordPress site.
	 *
	 * @return self
	 */
	public static function for_site(): self {
		$uploads = wp_upload_dir( null, false );

		return new self( rtrim( $uploads['basedir'], '/\\' ) . '/gpx' );
	}

	/**
	 * Details of an existing file, or null if there is none.
	 *
	 * @param string $slug      Category slug (already validated).
	 * @param string $file_name File name (already validated).
	 * @return array{bytes: int, modified: int}|null Size in bytes and modification time.
	 *
	 * @phpstan-impure The answer depends on the filesystem, which can change between calls.
	 */
	public function existing( string $slug, string $file_name ): ?array {
		$path = $this->base_dir . '/' . $slug . '/' . $file_name;

		if ( ! is_file( $path ) ) {
			return null;
		}

		return array(
			'bytes'    => (int) filesize( $path ),
			'modified' => (int) filemtime( $path ),
		);
	}

	/**
	 * Saves a file.
	 *
	 * @param string $slug      Category slug (already validated against real categories).
	 * @param string $file_name File name (already validated by NameRules).
	 * @param string $xml       GPX text from GpxWriter.
	 * @param int    $points    Number of track points the text contains.
	 * @param bool   $replace   Whether replacing an existing file was confirmed.
	 * @param bool   $no_times  Whether the file must contain no timestamps (verified before saving).
	 * @return SaveOutcome What happened.
	 */
	public function save( string $slug, string $file_name, string $xml, int $points, bool $replace, bool $no_times = false ): SaveOutcome {
		$folder = $this->base_dir . '/' . $slug;

		if ( ! is_dir( $folder ) && ! wp_mkdir_p( $folder ) ) {
			return SaveOutcome::failed();
		}

		$base = realpath( $this->base_dir );
		$real = realpath( $folder );

		// The folder must really be inside the library, even if links point elsewhere.
		if ( false === $base || false === $real || ! str_starts_with( $real . DIRECTORY_SEPARATOR, $base . DIRECTORY_SEPARATOR ) || $real === $base ) {
			return SaveOutcome::failed();
		}

		$target = $real . DIRECTORY_SEPARATOR . $file_name;

		if ( ! $replace && file_exists( $target ) ) {
			return SaveOutcome::exists();
		}

		$temporary = $real . DIRECTORY_SEPARATOR . '.sprocketry-routes-' . bin2hex( random_bytes( 8 ) ) . '.tmp';

		if ( ! $this->write_verified( $temporary, $xml, $points, $no_times ) || ! rename( $temporary, $target ) ) { // phpcs:ignore WordPress.WP.AlternativeFunctions.rename_rename -- Same-folder rename is the atomic step; see class comment.
			self::remove( $temporary );
			return SaveOutcome::failed();
		}

		return SaveOutcome::saved( strlen( $xml ), $points );
	}

	/**
	 * Writes text to a file and checks it by reading it back.
	 *
	 * @param string $path   File to write.
	 * @param string $xml    Text to write.
	 * @param int    $points   Expected number of track points.
	 * @param bool   $no_times Whether the file must contain no timestamps.
	 * @return bool Whether the file is present, identical and well-formed with that many points (and, if required, no times).
	 */
	private function write_verified( string $path, string $xml, int $points, bool $no_times ): bool {
		if ( strlen( $xml ) !== file_put_contents( $path, $xml, LOCK_EX ) ) { // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents -- See class comment.
			return false;
		}

		$written = file_get_contents( $path ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- Reading back our own local file.

		if ( $written !== $xml ) {
			return false;
		}

		// Our own output: parsed with network access off, and it never contains a DOCTYPE.
		$document = new \DOMDocument();
		$previous = libxml_use_internal_errors( true );
		$loaded   = $document->loadXML( $written, LIBXML_NONET );
		libxml_clear_errors();
		libxml_use_internal_errors( $previous );

		return $loaded
			&& null === $document->doctype
			&& $points === $document->getElementsByTagName( 'trkpt' )->length
			&& ( ! $no_times || 0 === $document->getElementsByTagName( 'time' )->length );
	}

	/**
	 * Removes a temporary file if it exists.
	 *
	 * @param string $path File.
	 */
	private static function remove( string $path ): void {
		if ( is_file( $path ) ) {
			wp_delete_file( $path );
		}
	}
}
