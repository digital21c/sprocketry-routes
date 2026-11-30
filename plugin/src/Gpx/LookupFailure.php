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

	public const CATEGORY_MISSING   = 'category-missing';
	public const CATEGORY_NOT_FOUND = 'category-not-found';
	public const FILE_MISSING       = 'file-missing';
	public const FILE_NAME_INVALID  = 'file-name-invalid';
	public const FILE_NOT_FOUND     = 'file-not-found';
	public const FILE_EMPTY         = 'file-empty';
	public const FILE_TOO_LARGE     = 'file-too-large';

	/**
	 * Creates the result.
	 *
	 * @param string $reason         One of the class constants.
	 * @param string $editor_message Translated plain-text explanation for editors.
	 */
	public function __construct(
		public readonly string $reason,
		public readonly string $editor_message
	) {}
}
