<?php
/**
 * The result of one settings page form.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Admin;

use Sprocketry\Routes\Settings\SiteSettings;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * What a form submission changes, and what to tell the administrator.
 */
final class EditOutcome {

	/**
	 * Creates an outcome.
	 *
	 * @param SiteSettings|null     $settings Settings to save, or null if nothing changes.
	 * @param array<string, string> $errors   Rejected fields: form field name → what is wrong and what is allowed.
	 * @param string                $message  What was saved, or an empty string.
	 * @param Confirmation|null     $confirm  Set when the change must be confirmed first; nothing is saved.
	 */
	public function __construct(
		public readonly ?SiteSettings $settings,
		public readonly array $errors = array(),
		public readonly string $message = '',
		public readonly ?Confirmation $confirm = null
	) {}

	/**
	 * An outcome that changes nothing.
	 *
	 * @param array<string, string> $errors Rejected fields.
	 * @return self
	 */
	public static function rejected( array $errors ): self {
		return new self( null, $errors );
	}
}
