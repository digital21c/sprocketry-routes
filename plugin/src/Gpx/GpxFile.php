<?php
/**
 * A GPX file found in the library.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Gpx;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * A validated GPX file: its public URL and display title. The server path is
 * deliberately not kept, so it can never leak into page output.
 */
final class GpxFile {

	/**
	 * Creates a file reference.
	 *
	 * @param string $url       Public URL of the file.
	 * @param string $file_name File name including ".gpx".
	 * @param string $title     Display title: the file name without ".gpx".
	 * @param int    $bytes     File size in bytes.
	 * @param int    $modified  Last modification time (Unix timestamp), or 0 if not needed.
	 */
	public function __construct(
		public readonly string $url,
		public readonly string $file_name,
		public readonly string $title,
		public readonly int $bytes,
		public readonly int $modified = 0
	) {}
}
