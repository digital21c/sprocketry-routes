<?php
/**
 * Tests for finding GPX files in the library.
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit\Gpx;

use Brain\Monkey\Functions;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use Sprocketry\Routes\Gpx\GpxFile;
use Sprocketry\Routes\Gpx\Library;
use Sprocketry\Routes\Gpx\LookupFailure;
use Sprocketry\Routes\Tests\Unit\TestCase;

/**
 * Builds a real library folder in the system temp directory and checks that
 * only plain files inside it can be served.
 */
#[CoversClass( Library::class )]
#[CoversClass( GpxFile::class )]
#[CoversClass( LookupFailure::class )]
final class LibraryTest extends TestCase {

	private const SLUG = 'gpx-cycling-taiwan';

	private const FILE = '2026-04-23_Kenting_Loop.gpx';

	/**
	 * Temporary uploads folder for this test.
	 *
	 * @var string
	 */
	private string $uploads = '';

	/**
	 * Creates the library folder, files and category stubs.
	 */
	protected function setUp(): void {
		parent::setUp();

		$this->uploads = sys_get_temp_dir() . '/spr-routes-' . bin2hex( random_bytes( 6 ) );
		$category_dir  = $this->uploads . '/gpx/' . self::SLUG;
		mkdir( $category_dir, 0777, true );

		file_put_contents( $category_dir . '/' . self::FILE, '<gpx></gpx>' );
		file_put_contents( $category_dir . '/Kenting (day 8) é.gpx', '<gpx></gpx>' );
		file_put_contents( $category_dir . '/empty.gpx', '' );
		file_put_contents( $this->uploads . '/secret.gpx', '<gpx></gpx>' );
		mkdir( $category_dir . '/folder.gpx' );
		symlink( $this->uploads . '/secret.gpx', $category_dir . '/link.gpx' );

		// A sparse file just over the size limit, without writing 20 MB.
		$handle = fopen( $category_dir . '/huge.gpx', 'wb' );
		self::assertNotFalse( $handle );
		ftruncate( $handle, Library::MAX_BYTES + 1 );
		fclose( $handle );

		Functions\when( 'get_term_by' )->alias(
			static function ( string $field, string $value ): \WP_Term|false {
				$terms = array(
					'GPX Cycling Taiwan' => self::SLUG,
					'Odd Slug'           => '../etc',
				);

				$slug = 'name' === $field ? ( $terms[ $value ] ?? null ) : ( in_array( $value, $terms, true ) ? $value : null );

				if ( null === $slug ) {
					return false;
				}

				return new \WP_Term( (object) array( 'slug' => $slug ) );
			}
		);
	}

	/**
	 * Removes the temporary folder.
	 */
	protected function tearDown(): void {
		self::remove( $this->uploads );
		parent::tearDown();
	}

	/**
	 * Deletes a folder tree.
	 *
	 * @param string $path Folder or file.
	 */
	private static function remove( string $path ): void {
		if ( is_link( $path ) || is_file( $path ) ) {
			unlink( $path );
			return;
		}

		if ( is_dir( $path ) ) {
			foreach ( (array) scandir( $path ) as $entry ) {
				if ( is_string( $entry ) && '.' !== $entry && '..' !== $entry ) {
					self::remove( $path . '/' . $entry );
				}
			}
			rmdir( $path );
		}
	}

	/**
	 * The library under test.
	 *
	 * @return Library
	 */
	private function library(): Library {
		return new Library( $this->uploads . '/gpx', 'https://example.test/wp-content/uploads/gpx' );
	}

	/**
	 * A file is found by category name or slug, with its URL, title and size.
	 *
	 * @param string $category Category as written in a shortcode.
	 */
	#[Test]
	#[DataProvider( 'category_spellings' )]
	public function it_finds_a_file_by_category_name_or_slug( string $category ): void {
		$file = $this->library()->find( $category, self::FILE );

		self::assertInstanceOf( GpxFile::class, $file );
		self::assertSame( 'https://example.test/wp-content/uploads/gpx/gpx-cycling-taiwan/2026-04-23_Kenting_Loop.gpx', $file->url );
		self::assertSame( self::FILE, $file->file_name );
		self::assertSame( '2026-04-23_Kenting_Loop', $file->title );
		self::assertSame( 11, $file->bytes );
	}

	/**
	 * Ways a category may be written.
	 *
	 * @return array<string, array{string}>
	 */
	public static function category_spellings(): array {
		return array(
			'name'        => array( 'GPX Cycling Taiwan' ),
			'slug'        => array( self::SLUG ),
			'with spaces' => array( '  GPX Cycling Taiwan ' ),
		);
	}

	/**
	 * Names with spaces, parentheses and accents are URL-encoded.
	 */
	#[Test]
	public function it_url_encodes_file_names(): void {
		$file = $this->library()->find( self::SLUG, 'Kenting (day 8) é.gpx' );

		self::assertInstanceOf( GpxFile::class, $file );
		self::assertStringEndsWith( '/gpx-cycling-taiwan/Kenting%20%28day%208%29%20%C3%A9.gpx', $file->url );
		self::assertSame( 'Kenting (day 8) é', $file->title );
	}

	/**
	 * The site library is built from WordPress's uploads folder.
	 */
	#[Test]
	public function it_uses_the_sites_uploads_folder(): void {
		Functions\expect( 'wp_upload_dir' )
			->once()
			->with( null, false )
			->andReturn(
				array(
					'basedir' => $this->uploads . '/',
					'baseurl' => 'https://example.test/wp-content/uploads/',
				)
			);

		$file = Library::for_site()->find( self::SLUG, self::FILE );

		self::assertInstanceOf( GpxFile::class, $file );
		self::assertSame( 'https://example.test/wp-content/uploads/gpx/gpx-cycling-taiwan/2026-04-23_Kenting_Loop.gpx', $file->url );
	}

	/**
	 * Every way the lookup can fail is reported with its reason, never a server path.
	 *
	 * @param string $category Category attribute.
	 * @param string $file     File attribute.
	 * @param string $reason   Expected LookupFailure reason.
	 */
	#[Test]
	#[DataProvider( 'failures' )]
	public function it_reports_each_failure( string $category, string $file, string $reason ): void {
		$result = $this->library()->find( $category, $file );

		self::assertInstanceOf( LookupFailure::class, $result );
		self::assertSame( $reason, $result->reason );
		self::assertNotSame( '', $result->editor_message );
		self::assertStringNotContainsString( $this->uploads, $result->editor_message );
	}

	/**
	 * Failing category/file combinations.
	 *
	 * @return array<string, array{string, string, string}>
	 */
	public static function failures(): array {
		return array(
			'no category'          => array( '  ', self::FILE, LookupFailure::CATEGORY_MISSING ),
			'unknown category'     => array( 'Atlantis', self::FILE, LookupFailure::CATEGORY_NOT_FOUND ),
			'unusable slug'        => array( 'Odd Slug', self::FILE, LookupFailure::CATEGORY_NOT_FOUND ),
			'no file'              => array( self::SLUG, ' ', LookupFailure::FILE_MISSING ),
			'not .gpx'             => array( self::SLUG, 'notes.txt', LookupFailure::FILE_NAME_INVALID ),
			'path traversal'       => array( self::SLUG, '../secret.gpx', LookupFailure::FILE_NAME_INVALID ),
			'subfolder'            => array( self::SLUG, 'sub/route.gpx', LookupFailure::FILE_NAME_INVALID ),
			'backslash'            => array( self::SLUG, '..\\secret.gpx', LookupFailure::FILE_NAME_INVALID ),
			'absolute path'        => array( self::SLUG, '/etc/passwd.gpx', LookupFailure::FILE_NAME_INVALID ),
			'hidden file'          => array( self::SLUG, '.secret.gpx', LookupFailure::FILE_NAME_INVALID ),
			'nul byte'             => array( self::SLUG, "route\0.gpx", LookupFailure::FILE_NAME_INVALID ),
			'markup'               => array( self::SLUG, '<script>.gpx', LookupFailure::FILE_NAME_INVALID ),
			'too long'             => array( self::SLUG, str_repeat( 'a', 300 ) . '.gpx', LookupFailure::FILE_NAME_INVALID ),
			'not found'            => array( self::SLUG, 'missing.gpx', LookupFailure::FILE_NOT_FOUND ),
			'folder named .gpx'    => array( self::SLUG, 'folder.gpx', LookupFailure::FILE_NOT_FOUND ),
			'link leaving library' => array( self::SLUG, 'link.gpx', LookupFailure::FILE_NOT_FOUND ),
			'empty file'           => array( self::SLUG, 'empty.gpx', LookupFailure::FILE_EMPTY ),
			'over the size limit'  => array( self::SLUG, 'huge.gpx', LookupFailure::FILE_TOO_LARGE ),
		);
	}

	/**
	 * A library whose folder does not exist finds nothing.
	 */
	#[Test]
	public function a_missing_library_folder_finds_nothing(): void {
		$library = new Library( $this->uploads . '/nowhere', 'https://example.test/gpx' );

		$result = $library->find( self::SLUG, self::FILE );

		self::assertInstanceOf( LookupFailure::class, $result );
		self::assertSame( LookupFailure::FILE_NOT_FOUND, $result->reason );
	}

	/**
	 * The size message gives the size and the limit.
	 */
	#[Test]
	public function the_size_message_gives_size_and_limit(): void {
		$result = $this->library()->find( self::SLUG, 'huge.gpx' );

		self::assertInstanceOf( LookupFailure::class, $result );
		self::assertSame( 'The file "huge.gpx" is 20.0 MB, which is over the 20 MB limit.', $result->editor_message );
	}
}
