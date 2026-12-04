<?php
/**
 * REST endpoint for renaming, moving, deleting and restoring GPX files.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Rest;

use Sprocketry\Routes\Admin\GpxFilesPage;
use Sprocketry\Routes\Files\ActionLock;
use Sprocketry\Routes\Files\FileManager;
use Sprocketry\Routes\Files\FileOutcome;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * POST /wp-json/sprocketry-routes/v1/files
 *
 * One route for every file management action (file management design note,
 * section 4), named in the JSON body: rename, move, delete, restore or
 * purge. Like the upload endpoint, only logged-in users with
 * edit_others_posts reach it, browser requests need the REST nonce, and
 * only a real POST is accepted (SR-14). A successful action is remembered for the user
 * so the GPX Files page can say what was done after it reloads.
 */
final class FilesController {

	/**
	 * Route, under UploadController::NAMESPACE.
	 */
	public const ROUTE = '/files';

	/**
	 * Largest request body accepted, in bytes: an action carries a few short
	 * names, so anything larger is refused unread.
	 */
	public const MAX_BODY_BYTES = 16 * 1024;

	/**
	 * Seconds a success message waits for the page to reload.
	 */
	public const RESULT_LIFETIME = 120;

	/**
	 * Fields each action needs, besides "action".
	 */
	private const FIELDS = array(
		'rename'  => array( 'category', 'file', 'stamp', 'name' ),
		'move'    => array( 'category', 'file', 'stamp', 'target' ),
		'delete'  => array( 'category', 'file', 'stamp' ),
		'restore' => array( 'category', 'id' ),
		'purge'   => array( 'category', 'id' ),
	);

	/**
	 * Creates the controller.
	 *
	 * @param \Closure(): FileManager $manager Creates the file manager (deferred until a request arrives).
	 * @param ActionLock              $lock    Lets one action run at a time (SR-21).
	 */
	public function __construct(
		private readonly \Closure $manager,
		private readonly ActionLock $lock = new ActionLock()
	) {}

	/**
	 * Registers the route. Hooked to rest_api_init.
	 */
	public function register_routes(): void {
		register_rest_route(
			UploadController::NAMESPACE,
			self::ROUTE,
			array(
				'methods'             => 'POST',
				'callback'            => array( $this, 'handle' ),
				'permission_callback' => array( $this, 'permitted' ),
			)
		);
	}

	/**
	 * Whether the request is a real POST (SR-14) from a user who may manage files.
	 *
	 * @return bool
	 */
	public function permitted(): bool {
		return RequestMethod::is_post() && current_user_can( GpxFilesPage::CAPABILITY );
	}

	/**
	 * Handles one action.
	 *
	 * @param \WP_REST_Request<array<string, mixed>> $request Request.
	 * @return \WP_REST_Response Response: the outcome's status, message and posts.
	 */
	public function handle( \WP_REST_Request $request ): \WP_REST_Response {
		$body = $request->get_body();

		if ( strlen( $body ) > self::MAX_BODY_BYTES ) {
			return self::respond( FileOutcome::refused( __( 'The request is too large.', 'sprocketry-routes' ) ), 413 );
		}

		$params = self::fields( json_decode( $body, true ) );

		if ( null === $params ) {
			return self::respond( FileOutcome::refused( __( 'The request is missing a field, or a field is not text.', 'sprocketry-routes' ) ), 400 );
		}

		if ( ! $this->lock->acquire( time() ) ) {
			return self::respond( FileOutcome::refused( __( 'Another file action is running. Try again in a moment.', 'sprocketry-routes' ) ), 409 );
		}

		try {
			$manager = ( $this->manager )();
			$outcome = match ( $params['action'] ) {
				'rename'  => $manager->rename( $params['category'], $params['file'], $params['stamp'], $params['name'] ),
				'move'    => $manager->move( $params['category'], $params['file'], $params['stamp'], $params['target'] ),
				'delete'  => $manager->delete( $params['category'], $params['file'], $params['stamp'] ),
				'restore' => $manager->restore( $params['category'], $params['id'] ),
				default   => $manager->purge( $params['category'], $params['id'] ),
			};
		} finally {
			$this->lock->release();
		}

		if ( $outcome->is_done() ) {
			set_transient( self::result_key( get_current_user_id() ), $outcome->message, self::RESULT_LIFETIME );
		}

		return self::respond( $outcome );
	}

	/**
	 * Reads and forgets the user's last success message.
	 *
	 * @param int $user_id User.
	 * @return string The message, or an empty string if there is none.
	 */
	public static function take_result( int $user_id ): string {
		$message = get_transient( self::result_key( $user_id ) );

		if ( false === $message ) {
			return '';
		}

		delete_transient( self::result_key( $user_id ) );

		return is_string( $message ) ? $message : '';
	}

	/**
	 * Checks the request body: a known action and every field it needs, as text.
	 *
	 * @param mixed $body Decoded JSON body.
	 * @return array{action: string, category: string, file: string, stamp: string, name: string, target: string, id: string}|null The fields (those the action does not use are empty), or null if anything it needs is missing or not text.
	 */
	private static function fields( mixed $body ): ?array {
		$action = is_array( $body ) ? ( $body['action'] ?? null ) : null;

		if ( ! is_array( $body ) || ! is_string( $action ) || ! isset( self::FIELDS[ $action ] ) ) {
			return null;
		}

		$fields = array(
			'action'   => $action,
			'category' => '',
			'file'     => '',
			'stamp'    => '',
			'name'     => '',
			'target'   => '',
			'id'       => '',
		);

		foreach ( self::FIELDS[ $action ] as $name ) {
			$value = $body[ $name ] ?? null;

			if ( ! is_string( $value ) || strlen( $value ) > 1000 ) {
				return null;
			}

			$fields[ $name ] = $value;
		}

		return $fields;
	}

	/**
	 * Converts an outcome into a REST response.
	 *
	 * @param FileOutcome $outcome Outcome.
	 * @param int|null    $status  Status to use instead of the outcome's own.
	 * @return \WP_REST_Response
	 */
	private static function respond( FileOutcome $outcome, ?int $status = null ): \WP_REST_Response {
		$own = match ( $outcome->status ) {
			FileOutcome::DONE    => 200,
			FileOutcome::REFUSED => 409,
			default              => 500,
		};

		return new \WP_REST_Response(
			array(
				'status'  => $outcome->status,
				'message' => $outcome->message,
				'posts'   => array_map(
					static fn ( array $post ): array => array(
						'title' => $post['title'],
						'edit'  => (string) get_edit_post_link( $post['id'], 'raw' ),
					),
					$outcome->posts
				),
			),
			$status ?? $own
		);
	}

	/**
	 * Transient name for a user's success message.
	 *
	 * @param int $user_id User.
	 * @return string
	 */
	private static function result_key( int $user_id ): string {
		return 'sprocketry_routes_files_result_' . $user_id;
	}
}
