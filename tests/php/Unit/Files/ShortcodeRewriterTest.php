<?php
/**
 * Tests for the shortcode rewriter used when a file is renamed or moved
 * (file management design note, section 2, "Posts that use the file").
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit\Files;

use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\Attributes\UsesClass;
use Sprocketry\Routes\Files\ShortcodeRewriter;
use Sprocketry\Routes\Shortcode\MapInspector;
use Sprocketry\Routes\Tests\Unit\TestCase;

/**
 * Only the named attribute of the shortcodes that show the file changes;
 * every other character stays as written (criterion 6).
 */
#[CoversClass( ShortcodeRewriter::class )]
#[UsesClass( MapInspector::class )]
final class ShortcodeRewriterTest extends TestCase {

	/**
	 * Uses WordPress's shortcode parser.
	 */
	protected function setUp(): void {
		parent::setUp();
		self::stub_shortcode_parser();
	}

	/**
	 * Whether a shortcode shows ride.gpx in the "Taiwan" category.
	 *
	 * @return \Closure(array<string, string>): bool
	 */
	private static function shows_ride(): \Closure {
		return static fn ( array $attributes ): bool => 'ride.gpx' === ( $attributes['gpx-file'] ?? '' )
			&& in_array( $attributes['category'] ?? '', array( 'Taiwan', 'taiwan' ), true );
	}

	/**
	 * Rewrites content.
	 *
	 * @param string $content   Post content.
	 * @param string $attribute Attribute to change.
	 * @param string $value     New value.
	 * @return array{content: string, count: int, failed: int}
	 */
	private static function rewrite( string $content, string $attribute = 'gpx-file', string $value = 'new name.gpx' ): array {
		return ShortcodeRewriter::rewrite( $content, self::shows_ride(), $attribute, $value );
	}

	/**
	 * Each quoting style is rewritten, with the rest of the content unchanged.
	 *
	 * @param string $before Content before.
	 * @param string $after  Expected content after.
	 */
	#[Test]
	#[DataProvider( 'quoting' )]
	public function only_the_attribute_changes( string $before, string $after ): void {
		self::assertSame(
			array(
				'content' => $after,
				'count'   => 1,
				'failed'  => 0,
			),
			self::rewrite( $before )
		);
	}

	/**
	 * Shortcodes written in different ways.
	 *
	 * @return array<string, array{string, string}>
	 */
	public static function quoting(): array {
		return array(
			'double quotes'                               => array(
				"<p>Day 1</p>\n[gpx-view category=\"Taiwan\" gpx-file=\"ride.gpx\" width=\"7\"]\n<p>End</p>",
				"<p>Day 1</p>\n[gpx-view category=\"Taiwan\" gpx-file=\"new name.gpx\" width=\"7\"]\n<p>End</p>",
			),
			'single quotes'                               => array(
				"[gpx-view gpx-file='ride.gpx' category='Taiwan']",
				"[gpx-view gpx-file=\"new name.gpx\" category='Taiwan']",
			),
			'no quotes'                                   => array(
				'[gpx-view category=taiwan gpx-file=ride.gpx color="#ff0000"]',
				'[gpx-view category=taiwan gpx-file="new name.gpx" color="#ff0000"]',
			),
			'upper case name'                             => array(
				'[gpx-view category="Taiwan" GPX-FILE="ride.gpx"]',
				'[gpx-view category="Taiwan" GPX-FILE="new name.gpx"]',
			),
			'spaces around ='                             => array(
				'[gpx-view category="Taiwan" gpx-file = "ride.gpx"]',
				'[gpx-view category="Taiwan" gpx-file = "new name.gpx"]',
			),
			'self-closing tag'                            => array(
				'[gpx-view category="Taiwan" gpx-file="ride.gpx" /]',
				'[gpx-view category="Taiwan" gpx-file="new name.gpx" /]',
			),
			'no-break space before the attribute (SR-01)' => array(
				"[gpx-view category=\"Taiwan\"\u{00a0}gpx-file=\"ride.gpx\"]",
				"[gpx-view category=\"Taiwan\"\u{00a0}gpx-file=\"new name.gpx\"]",
			),
			'zero-width space before the attribute (SR-01)' => array(
				"[gpx-view category=\"Taiwan\"\u{200b}gpx-file=ride.gpx]",
				"[gpx-view category=\"Taiwan\"\u{200b}gpx-file=\"new name.gpx\"]",
			),
			'no-break space inside the value (SR-01)'     => array(
				"[gpx-view category=\"Taiwan\" gpx-file=\"ride.gpx\"\u{00a0}width=\"7\"]",
				"[gpx-view category=\"Taiwan\" gpx-file=\"new name.gpx\"\u{00a0}width=\"7\"]",
			),
			'repeated attribute: every copy (SR-01)'      => array(
				'[gpx-view category="Taiwan" gpx-file="other.gpx" gpx-file="ride.gpx"]',
				'[gpx-view category="Taiwan" gpx-file="new name.gpx" gpx-file="new name.gpx"]',
			),
			'the name inside another value stays (SR-01)' => array(
				'[gpx-view preset="a gpx-file=ride.gpx" category="Taiwan" gpx-file="ride.gpx"]',
				'[gpx-view preset="a gpx-file=ride.gpx" category="Taiwan" gpx-file="new name.gpx"]',
			),
		);
	}

	/**
	 * Only shortcodes showing the file change; escaped ones and others stay.
	 */
	#[Test]
	public function other_shortcodes_and_text_stay(): void {
		$content = '[gpx-view category="Taiwan" gpx-file="ride.gpx"] [gpx-view category="Taiwan" gpx-file="other.gpx"] '
			. '[[gpx-view category="Taiwan" gpx-file="ride.gpx"]] [gpx-view category="Japan" gpx-file="ride.gpx"] '
			. '[caption]gpx-file="ride.gpx"[/caption] [gpx-view category="Taiwan" gpx-file="ride.gpx" preset="trip"]';

		$result = self::rewrite( $content );

		self::assertSame( 2, $result['count'] );
		self::assertSame(
			'[gpx-view category="Taiwan" gpx-file="new name.gpx"] [gpx-view category="Taiwan" gpx-file="other.gpx"] '
			. '[[gpx-view category="Taiwan" gpx-file="ride.gpx"]] [gpx-view category="Japan" gpx-file="ride.gpx"] '
			. '[caption]gpx-file="ride.gpx"[/caption] [gpx-view category="Taiwan" gpx-file="new name.gpx" preset="trip"]',
			$result['content']
		);
	}

	/**
	 * The category attribute is rewritten for a move.
	 */
	#[Test]
	public function the_category_can_be_rewritten(): void {
		self::assertSame(
			'[gpx-view category="japan" gpx-file="ride.gpx"]',
			self::rewrite( '[gpx-view category="Taiwan" gpx-file="ride.gpx"]', 'category', 'japan' )['content']
		);
	}

	/**
	 * A function can give each shortcode its own value, and its values are checked too.
	 */
	#[Test]
	public function a_value_can_depend_on_the_shortcode(): void {
		$value = static fn ( array $attributes ): string => 'taiwan' === ( $attributes['category'] ?? '' ) ? 'japan' : 'Japan';

		self::assertSame(
			'[gpx-view category="Japan" gpx-file="ride.gpx"] [gpx-view category="japan" gpx-file="ride.gpx"]',
			ShortcodeRewriter::rewrite( '[gpx-view category="Taiwan" gpx-file="ride.gpx"] [gpx-view category="taiwan" gpx-file="ride.gpx"]', self::shows_ride(), 'category', $value )['content']
		);

		$this->expectException( \InvalidArgumentException::class );
		ShortcodeRewriter::rewrite( '[gpx-view category="Taiwan" gpx-file="ride.gpx"]', self::shows_ride(), 'category', static fn (): string => 'Say "hi"' );
	}

	/**
	 * A value is written literally, even when it looks like a back-reference.
	 */
	#[Test]
	public function values_are_written_literally(): void {
		self::assertSame(
			'[gpx-view category="Taiwan" gpx-file="$1 ${2}.gpx"]',
			self::rewrite( '[gpx-view category="Taiwan" gpx-file="ride.gpx"]', 'gpx-file', '$1 ${2}.gpx' )['content']
		);
	}

	/**
	 * A shortcode WordPress would read differently after the change is
	 * left as it was and counted as failed, so the action can be refused
	 * (security review SR-01). WordPress reads a backslash as an escape.
	 */
	#[Test]
	public function a_change_wordpress_would_read_differently_fails(): void {
		$content = '[gpx-view category="Taiwan" gpx-file="ride.gpx"] [gpx-view category="taiwan" gpx-file="ride.gpx"]';

		self::assertSame(
			array(
				'content' => $content,
				'count'   => 0,
				'failed'  => 2,
			),
			self::rewrite( $content, 'gpx-file', 'new\\x41.gpx' )
		);
	}

	/**
	 * Content without the shortcode, or without the file, is returned unchanged.
	 */
	#[Test]
	public function nothing_to_change_changes_nothing(): void {
		foreach ( array( '', 'No maps here.', '[gpx-view category="Taiwan" gpx-file="other.gpx"]' ) as $content ) {
			self::assertSame(
				array(
					'content' => $content,
					'count'   => 0,
					'failed'  => 0,
				),
				self::rewrite( $content )
			);
		}
	}

	/**
	 * Only the two attributes file management changes can be rewritten.
	 */
	#[Test]
	public function other_attributes_are_refused(): void {
		$this->expectException( \InvalidArgumentException::class );

		self::rewrite( '[gpx-view category="Taiwan" gpx-file="ride.gpx"]', 'color', '#000000' );
	}

	/**
	 * A value that would break the shortcode is refused.
	 *
	 * @param string $value New value.
	 */
	#[Test]
	#[DataProvider( 'unsafe_values' )]
	public function unsafe_values_are_refused( string $value ): void {
		$this->expectException( \InvalidArgumentException::class );

		self::rewrite( '[gpx-view category="Taiwan" gpx-file="ride.gpx"]', 'gpx-file', $value );
	}

	/**
	 * Values that can't be written inside a double-quoted attribute.
	 *
	 * @return array<string, array{string}>
	 */
	public static function unsafe_values(): array {
		return array(
			'double quote' => array( 'a"b.gpx' ),
			'closing'      => array( 'a]b.gpx' ),
			'opening'      => array( 'a[b.gpx' ),
			'empty'        => array( '' ),
			'line break'   => array( "a\nb.gpx" ),
		);
	}
}
