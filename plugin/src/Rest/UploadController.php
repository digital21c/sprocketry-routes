<?php
/**
 * REST endpoint that saves uploaded tracks.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Rest;

use Sprocketry\Routes\Admin\GpxFilesPage;
use Sprocketry\Routes\Upload\UploadResult;
use Sprocketry\Routes\Upload\UploadService;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * POST /wp-json/sprocketry-routes/v1/tracks
 *
 * Only logged-in users with edit_others_posts can reach it (CLAUDE.md,
 * "Security"). WordPress's REST cookie authentication requires the REST nonce:
 * without a valid nonce the request is treated as logged out and refused by
 * the permission check. Only POST is registered, so other methods are refused
 * by WordPress itself.
 */
final class UploadController {

	/**
	 * REST namespace of the plugin's routes.
	 */
	public const NAMESPACE = 'sprocketry-routes/v1';

	/**
	 * Route of the save endpoint.
	 */
	public const ROUTE = '/tracks';

	/**
	 * Largest request body accepted, in bytes. Generous for a reduced track
	 * (well over 200,000 points as JSON) but stops oversized requests early.
	 */
	public const MAX_BODY_BYTES = 32 * 1024 * 1024;

	/**
	 * Creates the controller.
	 *
	 * @param \Closure(): UploadService $service Creates the upload service (deferred until a request arrives).
	 */
	public function __construct(
		private readonly \Closure $service
	) {}

	/**
	 * Registers the route. Hooked to rest_api_init.
	 */
	public function register_routes(): void {
		register_rest_route(
			self::NAMESPACE,
			self::ROUTE,
			array(
				'methods'             => 'POST',
				'callback'            => array( $this, 'handle' ),
				'permission_callback' => array( $this, 'permitted' ),
			)
		);
	}

	/**
	 * Whether the current user may save tracks.
	 *
	 * @return bool
	 */
	public function permitted(): bool {
		return current_user_can( GpxFilesPage::CAPABILITY );
	}

	/**
	 * Handles a save request.
	 *
	 * @param \WP_REST_Request<array<string, mixed>> $request Request.
	 * @return \WP_REST_Response Response.
	 */
	public function handle( \WP_REST_Request $request ): \WP_REST_Response {
		if ( strlen( $request->get_body() ) > self::MAX_BODY_BYTES ) {
			return self::respond( UploadResult::invalid( __( 'The upload is too large.', 'sprocketry-routes' ) ), 413 );
		}

		// Decoded directly, so the request's declared content type does not matter.
		$params = json_decode( $request->get_body(), true );

		if ( ! is_array( $params ) ) {
			return self::respond( UploadResult::invalid( __( 'The request is not valid JSON.', 'sprocketry-routes' ) ) );
		}

		return self::respond( ( $this->service )()->handle( $params ) );
	}

	/**
	 * Converts a result into a REST response.
	 *
	 * @param UploadResult $result Result.
	 * @param int|null     $status Status to use instead of the result's own.
	 * @return \WP_REST_Response Response.
	 */
	private static function respond( UploadResult $result, ?int $status = null ): \WP_REST_Response {
		return new \WP_REST_Response( $result->data, $status ?? $result->status );
	}
}
