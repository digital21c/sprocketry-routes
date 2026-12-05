<?php
/**
 * Shared set-up for the file management tests: a temporary library with two
 * categories, posts that use its files, and WordPress stand-ins.
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit\Files;

use Brain\Monkey\Functions;
use Sprocketry\Routes\Gpx\Library;
use Sprocketry\Routes\Settings\Resolver;
use Sprocketry\Routes\Settings\SiteSettings;
use Sprocketry\Routes\Shortcode\MapInspector;
use Sprocketry\Routes\Tests\Unit\TestCase;

/**
 * Library layout: taiwan/ride.gpx, taiwan/spare.gpx, japan/tokyo.gpx.
 */
abstract class FilesTestCase extends TestCase {

	/**
	 * Absolute path of the temporary uploads/gpx folder.
	 *
	 * @var string
	 */
	protected string $base = '';

	/**
	 * The posts the site has, as PostSource returns them.
	 *
	 * @var list<array{id: int, title: string, status: string, content: string, type?: string}>
	 */
	protected array $posts = array();

	/**
	 * Options as the stand-in database holds them.
	 *
	 * @var array<string, mixed>
	 */
	protected array $options = array();

	/**
	 * Creates the library and the posts, and stubs WordPress.
	 */
	protected function setUp(): void {
		parent::setUp();
		self::stub_shortcode_parser();

		$this->base = sys_get_temp_dir() . '/spr-routes-files-' . bin2hex( random_bytes( 6 ) );
		mkdir( $this->base . '/taiwan', 0777, true );
		mkdir( $this->base . '/japan', 0777, true );
		file_put_contents( $this->base . '/taiwan/ride.gpx', "<gpx>ride</gpx>\n" );
		file_put_contents( $this->base . '/taiwan/spare.gpx', "<gpx>spare</gpx>\n" );
		file_put_contents( $this->base . '/japan/tokyo.gpx', "<gpx>tokyo</gpx>\n" );

		$this->posts = array(
			array(
				'id'      => 1,
				'title'   => 'Day 1',
				'status'  => 'publish',
				'content' => "Intro\n[gpx-view category=\"Taiwan\" gpx-file=\"ride.gpx\" width=\"7\"]\nEnd",
			),
			array(
				'id'      => 2,
				'title'   => 'Draft with two maps',
				'status'  => 'draft',
				'content' => '[gpx-view category=taiwan gpx-file=ride.gpx] and [gpx-view category="Taiwan" gpx-file="ride.gpx"]',
			),
			array(
				'id'      => 3,
				'title'   => 'Trip list',
				'status'  => 'publish',
				'content' => '[gpx-view category="Taiwan"]',
			),
			array(
				'id'      => 4,
				'title'   => 'Japan',
				'status'  => 'private',
				'content' => '[gpx-view category="Japan" gpx-file="tokyo.gpx"]',
			),
			array(
				'id'      => 5,
				'title'   => 'Quoted only',
				'status'  => 'publish',
				'content' => 'Write [[gpx-view category="Taiwan" gpx-file="ride.gpx"]] to show it.',
			),
		);

		$terms = array(
			'taiwan' => 'Taiwan',
			'japan'  => 'Japan',
		);

		Functions\when( 'get_term_by' )->alias(
			static function ( string $field, string $value ) use ( $terms ): \WP_Term|false {
				foreach ( $terms as $slug => $name ) {
					if ( ( 'slug' === $field && $slug === $value ) || ( 'name' === $field && $name === $value ) ) {
						return new \WP_Term(
							(object) array(
								'slug' => $slug,
								'name' => $name,
							)
						);
					}
				}

				return false;
			}
		);
		Functions\when( 'get_categories' )->justReturn(
			array_map(
				static fn ( string $slug, string $name ): \WP_Term => new \WP_Term(
					(object) array(
						'slug' => $slug,
						'name' => $name,
					)
				),
				array_keys( $terms ),
				array_values( $terms )
			)
		);
		Functions\when( 'get_option' )->alias( fn ( string $name, mixed $fallback = false ): mixed => $this->options[ $name ] ?? $fallback );
		Functions\when( 'update_option' )->alias(
			function ( string $name, mixed $value ): bool {
				$this->options[ $name ] = $value;
				return true;
			}
		);
		Functions\when( 'add_option' )->alias(
			function ( string $name, mixed $value ): bool {
				if ( array_key_exists( $name, $this->options ) ) {
					return false;
				}

				$this->options[ $name ] = $value;
				return true;
			}
		);
		Functions\when( 'delete_option' )->alias(
			function ( string $name ): bool {
				unset( $this->options[ $name ] );
				return true;
			}
		);
		Functions\when( 'wp_mkdir_p' )->alias( static fn ( string $dir ): bool => is_dir( $dir ) || mkdir( $dir, 0777, true ) );
		Functions\when( 'wp_delete_file' )->alias( static fn ( string $file ): bool => unlink( $file ) );
	}

	/**
	 * Removes the temporary folder.
	 */
	protected function tearDown(): void {
		$items = new \RecursiveIteratorIterator(
			new \RecursiveDirectoryIterator( $this->base, \FilesystemIterator::SKIP_DOTS ),
			\RecursiveIteratorIterator::CHILD_FIRST
		);

		foreach ( $items as $item ) {
			self::assertInstanceOf( \SplFileInfo::class, $item );
			$item->isDir() ? rmdir( $item->getPathname() ) : unlink( $item->getPathname() );
		}

		rmdir( $this->base );
		parent::tearDown();
	}

	/**
	 * The library under test.
	 *
	 * @return Library
	 */
	protected function library(): Library {
		return new Library( $this->base, 'https://example.test/gpx' );
	}

	/**
	 * An inspector over the test library.
	 *
	 * @return MapInspector
	 */
	protected function inspector(): MapInspector {
		return new MapInspector(
			fn (): Library => $this->library(),
			static fn (): SiteSettings => SiteSettings::defaults(),
			new Resolver()
		);
	}

	/**
	 * The posts, for code that loads them.
	 *
	 * @return \Closure(): list<array{id: int, title: string, status: string, content: string, type?: string}>
	 */
	protected function post_source(): \Closure {
		return fn (): array => $this->posts;
	}
}
