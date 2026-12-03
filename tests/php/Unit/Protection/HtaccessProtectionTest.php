<?php
/**
 * Tests for the GPX folder .htaccess block.
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit\Protection;

use Brain\Monkey\Functions;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\Attributes\UsesClass;
use Sprocketry\Routes\Protection\HtaccessProtection;
use Sprocketry\Routes\Tests\Unit\TestCase;
use Sprocketry\Routes\Gpx\Library;

/**
 * Verifies the block's content and how it is written (upload release criteria 20, 21).
 */
#[CoversClass( HtaccessProtection::class )]
#[UsesClass( Library::class )]
final class HtaccessProtectionTest extends TestCase {

	/**
	 * Every directive sits inside an <IfModule> guard, so a missing module cannot break the site.
	 */
	#[Test]
	public function every_directive_is_guarded(): void {
		$depth = 0;

		foreach ( HtaccessProtection::rules() as $line ) {
			if ( str_starts_with( $line, '#' ) ) {
				continue;
			}

			if ( str_starts_with( $line, '<IfModule ' ) ) {
				++$depth;
				continue;
			}

			if ( '</IfModule>' === $line ) {
				--$depth;
				continue;
			}

			self::assertGreaterThan( 0, $depth, $line );
		}

		self::assertSame( 0, $depth );
	}

	/**
	 * The block has the agreed protections and avoids directives hosts often forbid.
	 */
	#[Test]
	public function the_block_has_the_agreed_protections(): void {
		$block = implode( "\n", HtaccessProtection::rules() );

		self::assertStringContainsString( 'RewriteRule !\.gpx$ - [F,NC]', $block );
		self::assertStringContainsString( 'AddType application/gpx+xml .gpx', $block );
		self::assertStringContainsString( 'Header set Content-Disposition "attachment"', $block );
		self::assertStringContainsString( 'Header set X-Content-Type-Options "nosniff"', $block );
		self::assertDoesNotMatchRegularExpression( '/^\s*(Require|Options|Order|Deny|Allow|php_flag|php_value)\b/mi', $block );
	}

	/**
	 * Ensuring creates the folder and writes only the marked block with WordPress's helper (criterion 20).
	 */
	#[Test]
	public function ensuring_writes_only_the_marked_block(): void {
		Functions\expect( 'wp_mkdir_p' )->once()->with( '/up/gpx' )->andReturn( true );
		Functions\expect( 'insert_with_markers' )
			->once()
			->with( '/up/gpx/.htaccess', 'Sprocketry Routes', HtaccessProtection::rules() )
			->andReturn( true );

		self::assertTrue( ( new HtaccessProtection( '/up/gpx' ) )->ensure() );
	}

	/**
	 * Without a folder nothing is written.
	 */
	#[Test]
	public function nothing_is_written_without_a_folder(): void {
		Functions\when( 'wp_mkdir_p' )->justReturn( false );
		Functions\expect( 'insert_with_markers' )->never();

		self::assertFalse( ( new HtaccessProtection( '/up/gpx' ) )->ensure() );
	}

	/**
	 * The site protection uses WordPress's uploads folder.
	 */
	#[Test]
	public function the_site_protection_uses_the_uploads_folder(): void {
		Functions\expect( 'wp_upload_dir' )->once()->andReturn( array( 'basedir' => '/srv/wp/uploads/' ) );
		Functions\expect( 'wp_mkdir_p' )->once()->with( '/srv/wp/uploads/gpx' )->andReturn( true );
		Functions\when( 'insert_with_markers' )->justReturn( true );

		self::assertTrue( HtaccessProtection::for_site()->ensure() );
	}
}
