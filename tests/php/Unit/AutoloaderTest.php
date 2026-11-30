<?php
/**
 * Tests for the plugin's PSR-4 autoloader.
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit;

use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use Sprocketry\Routes\Autoloader;

/**
 * Verifies class-to-file mapping, loading, and rejection of unsafe names.
 */
#[CoversClass( Autoloader::class )]
final class AutoloaderTest extends TestCase {

	private const PREFIX = 'SprocketryRoutesAutoloadFixture\\';

	private const BASE_DIR = __DIR__ . '/../Fixtures/autoload';

	/**
	 * The loader under test, unregistered after each test.
	 *
	 * @var Autoloader|null
	 */
	private ?Autoloader $loader = null;

	/**
	 * Removes the loader from PHP's autoload stack.
	 */
	protected function tearDown(): void {
		$this->loader?->unregister();
		parent::tearDown();
	}

	/**
	 * A registered loader makes a class under its prefix loadable.
	 */
	#[Test]
	public function it_loads_a_class_under_its_prefix(): void {
		$this->loader = Autoloader::register( self::PREFIX, self::BASE_DIR );

		self::assertTrue( class_exists( self::PREFIX . 'Probe' ) );
	}

	/**
	 * Nested namespaces map to subdirectories, and a trailing slash on the base directory is ignored.
	 */
	#[Test]
	public function it_maps_nested_namespaces_to_subdirectories(): void {
		$this->loader = Autoloader::register( self::PREFIX, self::BASE_DIR . '/' );

		self::assertSame(
			self::BASE_DIR . '/Sub/Deeper/Thing.php',
			$this->loader->file_for( self::PREFIX . 'Sub\\Deeper\\Thing' )
		);
	}

	/**
	 * Unregistering removes the loader from PHP's autoload stack.
	 */
	#[Test]
	public function it_unregisters_itself(): void {
		$loader = Autoloader::register( self::PREFIX, self::BASE_DIR );
		$loader->unregister();

		self::assertNotContains( array( $loader, 'load' ), spl_autoload_functions() );
	}

	/**
	 * Classes outside the prefix and unsafe names are not mapped to any file.
	 *
	 * @param string $class_name Class name to try.
	 */
	#[Test]
	#[DataProvider( 'unmapped_class_names' )]
	public function it_ignores_foreign_and_unsafe_class_names( string $class_name ): void {
		$this->loader = Autoloader::register( self::PREFIX, self::BASE_DIR );

		self::assertNull( $this->loader->file_for( $class_name ) );
	}

	/**
	 * Class names that must never resolve to a file.
	 *
	 * @return array<string, array{string}>
	 */
	public static function unmapped_class_names(): array {
		return array(
			'other namespace'          => array( 'Other\\Probe' ),
			'prefix only'              => array( self::PREFIX ),
			'path traversal'           => array( self::PREFIX . '..\\..\\etc\\passwd' ),
			'slash in name'            => array( self::PREFIX . 'Sub/Probe' ),
			'nul byte'                 => array( self::PREFIX . "Probe\0.txt" ),
			'leading digit'            => array( self::PREFIX . '1Probe' ),
			'empty segment'            => array( self::PREFIX . 'Sub\\\\Probe' ),
			'trailing backslash'       => array( self::PREFIX . 'Sub\\' ),
			'prefix without separator' => array( 'SprocketryRoutesAutoloadFixtureProbe' ),
		);
	}

	/**
	 * A class under the prefix whose file does not exist is skipped without error.
	 */
	#[Test]
	public function it_skips_missing_files(): void {
		$this->loader = Autoloader::register( self::PREFIX, self::BASE_DIR );

		self::assertFalse( class_exists( self::PREFIX . 'Missing' ) );
	}

	/**
	 * An unsafe class name is skipped by load() without touching the filesystem.
	 */
	#[Test]
	public function it_skips_unsafe_names_when_loading(): void {
		$this->loader = Autoloader::register( self::PREFIX, self::BASE_DIR );

		$this->loader->load( self::PREFIX . '..\\Probe' );

		self::assertFalse( class_exists( self::PREFIX . '..\\Probe', false ) );
	}
}
