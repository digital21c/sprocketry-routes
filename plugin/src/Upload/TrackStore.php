<?php
/**
 * Saves GPX files into the library safely.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Upload;

use Sprocketry\Routes\Gpx\Library;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Writes a file into uploads/gpx/<category-slug>/ atomically and verified
 * (CLAUDE.md, "Atomic, verified writes"):
 *
 * 1. write to a hidden temporary file in the same folder;
 * 2. check it by hash and by reading it back: well-formed, no DOCTYPE, the
 *    right point count and, when removal was chosen, no timestamps;
 * 3. move it into place in one step (see publish()), never over an existing
 *    file unless replacing it was confirmed.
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
		return new self( Library::site_folder() );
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
		$stat = is_file( $path ) ? Library::file_stat( $path ) : null;

		return null === $stat ? null : array(
			'bytes'    => $stat['size'],
			'modified' => $stat['mtime'],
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

		$real = Library::confine( $folder, $this->base_dir );

		// The folder must really be inside the library, even if links point elsewhere.
		if ( null === $real ) {
			return SaveOutcome::failed();
		}

		$target = $real . DIRECTORY_SEPARATOR . $file_name;

		if ( ! $replace && self::name_taken( $target ) ) {
			return SaveOutcome::exists();
		}

		self::remove_stale( $real );

		$temporary = $real . DIRECTORY_SEPARATOR . '.sprocketry-routes-' . bin2hex( random_bytes( 8 ) ) . '.tmp';

		$published = $this->write_verified( $temporary, $xml, $points, $no_times )
			? self::publish( $temporary, $target, $replace )
			: SaveOutcome::FAILED;

		if ( SaveOutcome::SAVED !== $published ) {
			self::remove( $temporary );
			return SaveOutcome::EXISTS === $published ? SaveOutcome::exists() : SaveOutcome::failed();
		}

		return SaveOutcome::saved( strlen( $xml ), $points );
	}

	/**
	 * Moves a verified temporary file into place in one step.
	 *
	 * Without confirmation, link() creates the name only if nothing has it
	 * yet, so a file someone else saved a moment after the existence check is
	 * never replaced (code review CR-17). With confirmation, rename()
	 * replaces the old file in one step. If the filesystem has no hard links,
	 * the unconfirmed save falls back to rename() after checking again.
	 *
	 * Uploads publish a verified temporary file from the target's folder;
	 * moves and restores publish an existing library file from another
	 * folder (another category, or .deleted/), so nothing here may assume
	 * the two share a folder.
	 *
	 * @param string $temporary File to publish: a verified temporary file, or the library file being moved or restored.
	 * @param string $target    Final path.
	 * @param bool   $replace   Whether replacing an existing file was confirmed.
	 * @return string SaveOutcome::SAVED, SaveOutcome::EXISTS or SaveOutcome::FAILED; the temporary file is gone only when saved.
	 */
	public static function publish( string $temporary, string $target, bool $replace ): string {
		// Another request may have changed the folder since this one began.
		clearstatcache();

		if ( ! $replace ) {
			// phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- link() warns when the name exists, which is an expected outcome here, not an error.
			if ( @link( $temporary, $target ) ) {
				self::remove( $temporary );

				// The old name must be gone too, or a move would leave two
				// copies; then the new name is taken away again (SR-20).
				if ( self::name_taken( $temporary ) ) {
					self::remove( $target );
					return SaveOutcome::FAILED;
				}

				return SaveOutcome::SAVED;
			}

			if ( self::name_taken( $target ) ) {
				return SaveOutcome::EXISTS;
			}
		}

		// phpcs:ignore WordPress.WP.AlternativeFunctions.rename_rename -- rename() is the atomic step (within the uploads folder, one filesystem); WP_Filesystem has no atomic move. See class comment.
		return rename( $temporary, $target ) ? SaveOutcome::SAVED : SaveOutcome::FAILED;
	}

	/**
	 * Whether a name is in use in its folder, read from a fresh listing of
	 * the folder.
	 *
	 * On a usual server this is the same as file_exists(). Where a file's
	 * status can be cached apart from the folder (WordPress Playground's
	 * request workers each keep their own view of a mounted folder), a file
	 * another request just moved away could still look present, and a
	 * restore was refused for a name that was free. The listing is always
	 * read afresh.
	 *
	 * @param string $path Absolute path of the name to check.
	 * @return bool True if the folder lists that name.
	 *
	 * @phpstan-impure The answer depends on the filesystem, which can change between calls.
	 */
	public static function name_taken( string $path ): bool {
		$names = is_dir( dirname( $path ) ) ? scandir( dirname( $path ) ) : false;

		return is_array( $names ) && in_array( basename( $path ), $names, true );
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

		// Compared by hash, so a large file is not held in memory twice (code review CR-18).
		if ( hash_file( 'sha256', $path ) !== hash( 'sha256', $xml ) ) {
			return false;
		}

		$counts = self::count_elements( $path );

		return null !== $counts
			&& $points === $counts['trkpt']
			&& ( ! $no_times || 0 === $counts['time'] );
	}

	/**
	 * Reads a written file as a stream and counts its points and times.
	 *
	 * A streaming reader keeps memory flat however large the file is (code
	 * review CR-18). Our own output: read with network access off, and a
	 * DOCTYPE, which it never contains, fails the check.
	 *
	 * @param string $path File to read.
	 * @return array{trkpt: int, time: int}|null The counts, or null if the file is not well-formed or has a DOCTYPE.
	 */
	private static function count_elements( string $path ): ?array {
		$previous = libxml_use_internal_errors( true );
		$reader   = \XMLReader::open( $path, null, LIBXML_NONET );
		$counts   = array(
			'trkpt' => 0,
			'time'  => 0,
		);
		$valid    = $reader instanceof \XMLReader;

		while ( $valid && $reader->read() ) {
			$type = $reader->nodeType; // phpcs:ignore WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase -- XMLReader's own property name.
			$name = $reader->localName; // phpcs:ignore WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase -- XMLReader's own property name.

			if ( \XMLReader::DOC_TYPE === $type ) {
				$valid = false;
			} elseif ( \XMLReader::ELEMENT === $type && isset( $counts[ $name ] ) ) {
				++$counts[ $name ];
			}
		}

		$valid = $valid && array() === libxml_get_errors();

		if ( $reader instanceof \XMLReader ) {
			$reader->close();
		}

		libxml_clear_errors();
		libxml_use_internal_errors( $previous );

		return $valid ? $counts : null;
	}

	/**
	 * Seconds after which a temporary file is taken to be left over from a
	 * save that crashed; no save takes anywhere near this long.
	 */
	public const STALE_AFTER = 3600;

	/**
	 * Removes temporary files that a crashed save left in a folder (code
	 * review CR-18). Only the plugin's own names are touched, and only once
	 * they are old enough that no save can still own them.
	 *
	 * @param string $folder Category folder, already confined to the library.
	 */
	private static function remove_stale( string $folder ): void {
		foreach ( (array) glob( $folder . DIRECTORY_SEPARATOR . '.sprocketry-routes-*.tmp' ) as $file ) {
			$stat = is_string( $file ) && 1 === preg_match( '/\/\.sprocketry-routes-[0-9a-f]{16}\.tmp$/D', $file ) ? Library::file_stat( $file ) : null;

			if ( is_string( $file ) && null !== $stat && $stat['mtime'] < time() - self::STALE_AFTER ) {
				self::remove( $file );
			}
		}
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
