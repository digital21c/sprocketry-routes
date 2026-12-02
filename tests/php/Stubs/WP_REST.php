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
