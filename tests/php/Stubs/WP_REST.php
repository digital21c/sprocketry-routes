<?php
/**
 * Minimal stand-ins for WordPress's REST request and response classes in unit tests.
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

// phpcs:disable Generic.Files.OneObjectStructurePerFile.MultipleFound -- Two tiny related stubs, each wrapped in a guard.

if ( ! class_exists( 'WP_REST_Request', false ) ) {
	/**
	 * Holds the request body.
	 */
	class WP_REST_Request {

		/**
		 * Raw body.
		 *
		 * @var string
		 */
		private string $body = '';

		/**
		 * Sets the body.
		 *
		 * @param string $body Raw body.
		 */
		public function set_body( string $body ): void {
			$this->body = $body;
		}

		/**
		 * Returns the body.
		 *
		 * @return string
		 */
		public function get_body(): string {
			return $this->body;
		}

		/**
		 * Headers, by WordPress's canonical name (lower case, "_" for "-").
		 *
		 * @var array<string, string>
		 */
		private array $headers = array();

		/**
		 * Sets a header.
		 *
		 * @param string $key   Header name.
		 * @param string $value Header value.
		 */
		public function set_header( string $key, string $value ): void {
			$this->headers[ str_replace( '-', '_', strtolower( $key ) ) ] = $value;
		}

		/**
		 * Returns a header, or null if it was not sent.
		 *
		 * @param string $key Header name.
		 * @return string|null
		 */
		public function get_header( string $key ): ?string {
			return $this->headers[ str_replace( '-', '_', strtolower( $key ) ) ] ?? null;
		}

		/**
		 * Whether the request declared a JSON body, as WordPress decides it.
		 *
		 * @return bool
		 */
		public function is_json_content_type(): bool {
			return str_starts_with( $this->headers['content_type'] ?? '', 'application/json' );
		}

		/**
		 * The parameters WordPress decodes from a JSON body before the handler runs.
		 *
		 * @return mixed
		 */
		public function get_json_params(): mixed {
			return $this->is_json_content_type() ? json_decode( $this->body, true ) : null;
		}
	}
}

if ( ! class_exists( 'WP_REST_Response', false ) ) {
	/**
	 * Holds response data and status.
	 */
	class WP_REST_Response {

		/**
		 * Creates a response.
		 *
		 * @param mixed $data   Response data.
		 * @param int   $status HTTP status.
		 */
		public function __construct(
			public mixed $data = null,
			public int $status = 200
		) {}

		/**
		 * Returns the status.
		 *
		 * @return int
		 */
		public function get_status(): int {
			return $this->status;
		}

		/**
		 * Returns the data.
		 *
		 * @return mixed
		 */
		public function get_data(): mixed {
			return $this->data;
		}
	}
}
