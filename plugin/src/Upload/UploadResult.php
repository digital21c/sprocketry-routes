<?php
/**
 * Response to a save request.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Upload;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * HTTP status and JSON data for the upload page.
 *
 * Messages are plain text, shown to the editor with textContent. A storage
 * failure gets a generic message only, so no server detail is revealed.
 */
final class UploadResult {

	/**
	 * Creates a result. Use the named constructors.
	 *
	 * @param int                  $status HTTP status.
	 * @param array<string, mixed> $data   Response data.
	 */
	private function __construct(
		public readonly int $status,
		public readonly array $data
	) {}

	/**
	 * The file was saved (201 Created).
	 *
	 * @param array<string, mixed> $details What was saved.
	 * @return self
	 */
	public static function saved( array $details ): self {
		return new self( 201, $details );
	}

	/**
	 * The request was refused because something in it is invalid (400).
	 *
	 * @param string $message Why, for the editor.
	 * @return self
	 */
	public static function invalid( string $message ): self {
		return new self(
			400,
			array(
				'code'    => 'invalid',
				'message' => $message,
			)
		);
	}

	/**
	 * A file of that name exists and replacing was not confirmed (409 Conflict).
	 *
	 * @param string $message  Why, for the editor.
	 * @param string $size     The existing file's size, formatted.
	 * @param string $modified When it was saved, formatted.
	 * @return self
	 */
	public static function exists( string $message, string $size, string $modified ): self {
		return new self(
			409,
			array(
				'code'     => 'exists',
				'message'  => $message,
				'size'     => $size,
				'modified' => $modified,
			)
		);
	}

	/**
	 * Writing failed (500); nothing was changed.
	 *
	 * @return self
	 */
	public static function not_saved(): self {
		return new self(
			500,
			array(
				'code'    => 'not-saved',
				'message' => __( 'The file could not be saved. Nothing was changed.', 'sprocketry-routes' ),
			)
		);
	}
}
