<?php
/**
 * Tests for finding [gpx-view] shortcodes in content.
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit\Shortcode;

use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\Attributes\UsesClass;
use Sprocketry\Routes\Shortcode\MapInspector;
use Sprocketry\Routes\Shortcode\ShortcodeParser;
use Sprocketry\Routes\Tests\Unit\TestCase;

/**
 * Shortcodes are read as WordPress reads them (shortcode check criteria 4 and 5).
 */
#[CoversClass( ShortcodeParser::class )]
#[UsesClass( MapInspector::class )]
final class ShortcodeParserTest extends TestCase {

	/**
	 * Uses WordPress's shortcode parser.
	 */
	protected function setUp(): void {
		parent::setUp();
		self::stub_shortcode_parser();
	}

	/**
	 * Every quoting form is read, names are lowercased and unnamed values dropped.
	 */
	#[Test]
	public function it_reads_attributes_as_wordpress_does(): void {
		$found = ShortcodeParser::find( "Intro\n[gpx-view category=\"A B\" GPX-FILE='a.gpx' width=5 stray]\n[gpx-view/]\n[gpx-view]" );

		self::assertSame(
			array(
				array(
					'text'       => '[gpx-view category="A B" GPX-FILE=\'a.gpx\' width=5 stray]',
					'attributes' => array(
						'category' => 'A B',
						'gpx-file' => 'a.gpx',
						'width'    => '5',
					),
				),
				array(
					'text'       => '[gpx-view/]',
					'attributes' => array(),
				),
				array(
					'text'       => '[gpx-view]',
					'attributes' => array(),
				),
			),
			$found
		);
	}

	/**
	 * Escaped shortcodes, other tags and other cases of the tag are not shortcodes.
	 */
	#[Test]
	public function escaped_and_other_shortcodes_are_ignored(): void {
		self::assertSame( array(), ShortcodeParser::find( '[[gpx-view category="A"]] [gpx-viewer] [GPX-VIEW] [gallery]' ) );
		self::assertSame( array(), ShortcodeParser::find( 'No shortcode here.' ) );
	}

	/**
	 * An unclosed quote is read the way WordPress reads it: the broken part
	 * becomes unnamed values, which are dropped, so the category goes missing.
	 */
	#[Test]
	public function an_unclosed_quote_is_read_as_wordpress_does(): void {
		$found = ShortcodeParser::find( '[gpx-view category="Taiwan gpx-file="a.gpx"]' );

		self::assertCount( 1, $found );
		self::assertSame( array( 'gpx-file' => 'a.gpx' ), self::at( $found, 0 )['attributes'] );
	}

	/**
	 * A value with an unclosed HTML tag is emptied, as WordPress does.
	 */
	#[Test]
	public function an_unclosed_tag_in_a_value_is_emptied(): void {
		$found = ShortcodeParser::find( '[gpx-view category="<b" gpx-file="<b>a</b>.gpx"]' );

		self::assertSame(
			array(
				'category' => '',
				'gpx-file' => '<b>a</b>.gpx',
			),
			self::at( $found, 0 )['attributes']
		);
	}
}
