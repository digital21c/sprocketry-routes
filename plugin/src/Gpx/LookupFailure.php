<?php
/**
 * Result returned when a GPX file cannot be served.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Gpx;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Why a shortcode's category/file could not be resolved to a servable file.
 *
 * A missing file is an expected outcome, not an exceptional one, so it is
 * returned rather than thrown. The message is plain text written for
 * editors, escaped when output, and never contains server paths.
 */
final class LookupFailure {

	/**
	 * The shortcode names no category.
	 */
	public const CATEGORY_MISSING = 'category-missing';

	/**
	 * No category has that name or slug.
	 */
	public const CATEGORY_NOT_FOUND = 'category-not-found';

	/**
	 * The shortcode names no file.
	 */
	public const FILE_MISSING = 'file-missing';

	/**
	 * The file name is not a plain .gpx name.
	 */
	public const FILE_NAME_INVALID = 'file-name-invalid';

	/**
	 * No such file in the category's folder.
	 */
	public const FILE_NOT_FOUND = 'file-not-found';

	/**
	 * The file is empty.
	 */
	public const FILE_EMPTY = 'file-empty';

	/**
	 * The file is over the size limit.
	 */
	public const FILE_TOO_LARGE = 'file-too-large';

	/**
	 * Creates the result.
	 *
	 * @param string $reason         One of the class constants, so callers and tests can tell failures apart without parsing messages.
	 * @param string $editor_message Translated plain-text explanation for editors.
	 */
	public function __construct(
		public readonly string $reason,
		public readonly string $editor_message
	) {}
}
