<?php
/**
 * Minimal stand-in for WordPress's WP_Post class in unit tests.
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

if ( ! class_exists( 'WP_Post', false ) ) {
	/**
	 * Holds the post fields the plugin reads.
	 */
	final class WP_Post {
 // phpcs:ignore Generic.Files.OneObjectStructurePerFile.MultipleFound -- Single stub class, wrapped in a guard.

		/**
		 * Post ID (WordPress's own property name).
		 *
		 * @var int
		 */
		public $ID = 0; // phpcs:ignore WordPress.NamingConventions.ValidVariableName.PropertyNotSnakeCase -- WordPress's own property name.

		/**
		 * Title.
		 *
		 * @var string
		 */
		public $post_title = '';

		/**
		 * Status.
		 *
		 * @var string
		 */
		public $post_status = 'publish';

		/**
		 * Content.
		 *
		 * @var string
		 */
		public $post_content = '';

		/**
		 * Excerpt.
		 *
		 * @var string
		 */
		public $post_excerpt = '';

		/**
		 * Post type.
		 *
		 * @var string
		 */
		public $post_type = 'post';

		/**
		 * Copies fields from a post object, as WordPress does.
		 *
		 * @param object $post Post data.
		 */
		public function __construct( object $post ) {
			foreach ( get_object_vars( $post ) as $field => $value ) {
				$this->$field = $value;
			}
		}
	}
}
