<?php
/**
 * Receives the settings page's forms.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Admin;

use Sprocketry\Routes\Settings\GpxViewerImport;
use Sprocketry\Routes\Settings\ImportRecord;
use Sprocketry\Routes\Settings\Store;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * The single admin-post handler for every settings form (CLAUDE.md,
 * "Smallest possible attack surface").
 *
 * Every request must be POST, no larger than MAX_BODY_BYTES, from a user
 * with manage_options, carrying the nonce for its own operation. Any failed check stops the request with a
 * generic error and changes nothing. There is no handler for logged-out
 * users (no admin_post_nopriv_ hook), so WordPress refuses those itself.
 */
final class SettingsHandler {

	/**
	 * The admin-post action name.
	 */
	public const ACTION = 'sprocketry_routes_settings';

	/**
	 * Capability needed (approved 2026-11-30).
	 */
	public const CAPABILITY = 'manage_options';

	/**
	 * Operations, each with its own nonce.
	 */
	public const OPERATIONS = array( 'display', 'restore-display', 'tolerances', 'providers', 'save-provider', 'delete-provider', 'save-preset', 'delete-preset', 'import' );

	/**
	 * Largest request accepted, in bytes. The biggest form (a preset with
	 * every option, or a provider with a 1,000-character attribution) is a
	 * few kilobytes; anything far larger is refused unread (code review CR-15).
	 */
	public const MAX_BODY_BYTES = 128 * 1024;

	/**
	 * Fields whose submitted text is never shown again or stored, even when rejected.
	 */
	private const SECRET_FIELDS = array( 'api-key' );

	/**
	 * Creates the handler.
	 *
	 * @param Store                  $store    Settings storage.
	 * @param SettingsEditor         $editor   Applies forms to settings.
	 * @param \Closure(string): void $redirect Sends the browser to a URL and ends the request.
	 */
	public function __construct(
		private readonly Store $store,
		private readonly SettingsEditor $editor,
		private readonly \Closure $redirect
	) {}

	/**
	 * Nonce action for an operation.
	 *
	 * @param string $operation Operation.
	 * @return string
	 */
	public static function nonce_action( string $operation ): string {
		return self::ACTION . '_' . $operation;
	}

	/**
	 * Handles one form submission. Hooked to admin_post_sprocketry_routes_settings.
	 */
	public function handle(): void {
		$method    = isset( $_SERVER['REQUEST_METHOD'] ) && is_string( $_SERVER['REQUEST_METHOD'] ) ? strtoupper( sanitize_key( $_SERVER['REQUEST_METHOD'] ) ) : '';
		$operation = isset( $_POST['operation'] ) && is_string( $_POST['operation'] ) ? sanitize_key( $_POST['operation'] ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Missing -- read only to choose which nonce to verify, on the next line.
		$nonce     = isset( $_POST['_wpnonce'] ) && is_string( $_POST['_wpnonce'] ) ? sanitize_key( $_POST['_wpnonce'] ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Missing -- this is the nonce being verified.
		$length    = isset( $_SERVER['CONTENT_LENGTH'] ) && is_string( $_SERVER['CONTENT_LENGTH'] ) ? (int) $_SERVER['CONTENT_LENGTH'] : 0;

		if (
			'POST' !== $method
			|| $length > self::MAX_BODY_BYTES
			|| ! current_user_can( self::CAPABILITY )
			|| ! in_array( $operation, self::OPERATIONS, true )
			|| false === wp_verify_nonce( $nonce, self::nonce_action( $operation ) )
		) {
			wp_die( esc_html__( 'Sorry, that request could not be completed.', 'sprocketry-routes' ), 403 );
		}

		// phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- every field is checked against its declared rule in SettingsEditor; a value that would need changing is rejected, never altered.
		$posted = self::string_keys( wp_unslash( $_POST ) );

		$site      = $this->store->load();
		$confirmed = '1' === ( $posted['confirmed'] ?? null );
		$outcome   = match ( $operation ) {
			'display'         => $this->editor->display( $site, $posted ),
			'restore-display' => $this->editor->restore_display( $site ),
			'tolerances'      => $this->editor->tolerances( $site, $posted ),
			'providers'       => $this->editor->providers( $site, $posted, $confirmed ),
			'save-provider'   => $this->editor->save_provider( $site, $posted ),
			'delete-provider' => $this->editor->delete_provider( $site, $posted, $confirmed ),
			'save-preset'     => $this->editor->save_preset( $site, $posted ),
			'delete-preset'   => $this->editor->delete_preset( $site, $posted, $confirmed ),
			default           => $this->editor->import( $site, get_option( GpxViewerImport::OPTION, false ) ),
		};

		$message = $outcome->message;

		if ( null !== $outcome->settings && $this->store->newer_version_stored() ) {
			// Security review SR-22, decided by the product manager on 2026-12-04.
			$message = '';
			$errors  = array( 'save' => __( 'These settings were saved by a newer version of Sprocketry Routes, so this version can\'t change them. Install the newer version again to change the settings.', 'sprocketry-routes' ) );
		} elseif ( null !== $outcome->settings && ! $this->store->save( $outcome->settings ) ) {
			$message = '';
			$errors  = array( 'save' => __( 'The settings could not be saved. Please try again.', 'sprocketry-routes' ) );
		} elseif ( null !== $outcome->settings && 'import' === $operation ) {
			// Only a saved import counts, so the page never says "Imported on" for one that failed.
			ImportRecord::record( time() );
		}

		$result = new SettingsResult(
			$operation,
			self::target( $posted ),
			$message,
			$errors ?? $outcome->errors,
			self::rejected( $posted, $outcome->errors ),
			null === $outcome->confirm ? null : array(
				'message' => $outcome->confirm->message,
				'posts'   => $outcome->confirm->posts,
				'presets' => $outcome->confirm->presets,
				'fields'  => self::resubmittable( $posted ),
			)
		);

		$result->remember( get_current_user_id() );

		( $this->redirect )( admin_url( 'options-general.php?page=' . SettingsPage::SLUG ) );
	}

	/**
	 * The provider or preset a form was for.
	 *
	 * @param array<string, mixed> $posted Submitted fields.
	 * @return string
	 */
	private static function target( array $posted ): string {
		$original = $posted['original'] ?? '';

		return is_string( $original ) ? mb_substr( $original, 0, 40 ) : '';
	}

	/**
	 * Submitted text of rejected fields, so the form can show it again.
	 *
	 * @param array<string, mixed>  $posted Submitted fields.
	 * @param array<string, string> $errors Rejected fields.
	 * @return array<string, string>
	 */
	private static function rejected( array $posted, array $errors ): array {
		$rejected = array();

		foreach ( array_keys( $errors ) as $field ) {
			$value = str_starts_with( $field, 'values-' )
				? ( is_array( $posted['values'] ?? null ) ? ( $posted['values'][ substr( $field, 7 ) ] ?? null ) : null )
				: ( $posted[ $field ] ?? null );

			if ( is_string( $value ) && ! in_array( $field, self::SECRET_FIELDS, true ) ) {
				$rejected[ $field ] = mb_substr( $value, 0, 1000 );
			}
		}

		return $rejected;
	}

	/**
	 * Fields to send again when the administrator confirms: everything but
	 * the nonce (a fresh one is printed) and secrets.
	 *
	 * @param array<string, mixed> $posted Submitted fields.
	 * @return array<string, string|array<string, string>>
	 */
	private static function resubmittable( array $posted ): array {
		$fields = array();

		foreach ( $posted as $name => $value ) {
			if ( in_array( $name, array( '_wpnonce', '_wp_http_referer', 'action', 'confirmed' ), true ) || in_array( $name, self::SECRET_FIELDS, true ) ) {
				continue;
			}

			if ( is_string( $value ) ) {
				$fields[ $name ] = $value;
			} elseif ( is_array( $value ) ) {
				$fields[ $name ] = array_filter( self::string_keys( $value ), 'is_string' );
			}
		}

		return $fields;
	}

	/**
	 * Drops entries whose keys are not strings.
	 *
	 * @param array<mixed> $values Values.
	 * @return array<string, mixed>
	 */
	private static function string_keys( array $values ): array {
		return array_filter( $values, 'is_string', ARRAY_FILTER_USE_KEY );
	}
}
