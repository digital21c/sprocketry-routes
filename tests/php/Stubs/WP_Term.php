<?php
/**
 * Minimal stand-in for WordPress's WP_Term class in unit tests.
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

if ( ! class_exists( 'WP_Term', false ) ) {
	/**
	 * Holds the term fields the plugin reads.
	 */
	final class WP_Term {
 // phpcs:ignore Generic.Files.OneObjectStructurePerFile.MultipleFound -- Single stub class, wrapped in a guard.

		/**
		 * Term slug.
		 *
		 * @var string
		 */
		public $slug = '';

		/**
		 * Term name.
		 *
		 * @var string
		 */
		public $name = '';

		/**
		 * Copies fields from a term object, as WordPress does.
		 *
		 * @param object $term Term data.
		 */
		public function __construct( object $term ) {
			foreach ( get_object_vars( $term ) as $field => $value ) {
				$this->$field = $value;
			}
		}
	}
}
