<?php
/**
 * Tests for checking every shortcode on the site, and its page.
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit\Admin;

use Brain\Monkey\Functions;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\Attributes\UsesClass;
use Sprocketry\Routes\Rendering\Format;
use Sprocketry\Routes\Admin\GpxFilesPage;
use Sprocketry\Routes\Admin\ShortcodeCheck;
use Sprocketry\Routes\Admin\ShortcodeCheckPage;
use Sprocketry\Routes\Assets;
use Sprocketry\Routes\Gpx\GpxFile;
use Sprocketry\Routes\Gpx\Library;
use Sprocketry\Routes\Gpx\LookupFailure;
use Sprocketry\Routes\Rendering\Strings;
use Sprocketry\Routes\Settings\Problem;
use Sprocketry\Routes\Settings\Resolved;
use Sprocketry\Routes\Settings\Resolver;
use Sprocketry\Routes\Settings\Schema;
use Sprocketry\Routes\Settings\Setting;
use Sprocketry\Routes\Settings\SiteSettings;
use Sprocketry\Routes\Shortcode\Inspection;
use Sprocketry\Routes\Shortcode\MapInspector;
use Sprocketry\Routes\Shortcode\ShortcodeParser;
use Sprocketry\Routes\Tests\Unit\TestCase;
use Sprocketry\Routes\Tiles\Provider;
use Sprocketry\Routes\Tiles\Providers;
use Sprocketry\Routes\Upload\NameRules;

/**
 * The check finds every map the user may edit, reports it as the post does,
 * sorts worst first and lists unused files; the page shows all of it,
 * read-only (shortcode check criteria 1–3, 6–8, 10, 11, 13–15).
 */
#[CoversClass( ShortcodeCheck::class )]
#[CoversClass( ShortcodeCheckPage::class )]
#[CoversClass( Strings::class )]
#[UsesClass( Format::class )]
#[UsesClass( Assets::class )]
#[UsesClass( GpxFile::class )]
#[UsesClass( Library::class )]
#[UsesClass( LookupFailure::class )]
#[UsesClass( Problem::class )]
#[UsesClass( Resolved::class )]
#[UsesClass( Resolver::class )]
#[UsesClass( Schema::class )]
#[UsesClass( Setting::class )]
#[UsesClass( SiteSettings::class )]
#[UsesClass( Inspection::class )]
#[UsesClass( MapInspector::class )]
#[UsesClass( ShortcodeParser::class )]
#[UsesClass( Provider::class )]
#[UsesClass( Providers::class )]
#[UsesClass( NameRules::class )]
final class ShortcodeCheckTest extends TestCase {

	/**
	 * Temporary uploads/gpx folder.
	 *
	 * @var string
	 */
	private string $base = '';

	/**
	 * Posts the check reads.
	 *
	 * @var list<array{id: int, title: string, status: string, content: string}>
	 */
	private array $posts = array();

	/**
	 * HTTP status passed to wp_die(), if it was called.
	 *
	 * @var int|null
	 */
	private ?int $died = null;

	/**
	 * Creates a library with two files and stubs WordPress.
	 */
	protected function setUp(): void {
		parent::setUp();
		self::stub_shortcode_parser();

		$this->base = sys_get_temp_dir() . '/spr-routes-check-' . bin2hex( random_bytes( 6 ) );
		mkdir( $this->base . '/taiwan', 0777, true );
		file_put_contents( $this->base . '/taiwan/loop.gpx', '<gpx/>' );
		file_put_contents( $this->base . '/taiwan/spare.gpx', '<gpx/>' );

		$this->posts = array(
			array(
				'id'      => 1,
				'title'   => 'Day 1 <b>',
				'status'  => 'draft',
				'content' => '[gpx-view category="Taiwan" gpx-file="loop.gpx" width="99"] [gpx-view category="Taiwan" gpx-file="loop.gpx"]',
			),
			array(
				'id'      => 2,
				'title'   => '',
				'status'  => 'publish',
				'content' => '[gpx-view category="Taiwan" gpx-file="missing.gpx"]',
			),
			array(
				'id'      => 3,
				'title'   => 'Old editor',
				'status'  => 'pending',
				'content' => '[gpx-view]',
			),
			array(
				'id'      => 4,
				'title'   => 'No maps',
				'status'  => 'publish',
				'content' => 'Text about [[gpx-view]] only.',
			),
			array(
				'id'      => 5,
				'title'   => 'Someone else\'s',
				'status'  => 'private',
				'content' => '[gpx-view category="Atlantis" gpx-file="a.gpx"]',
			),
			array(
				'id'      => 6,
				'title'   => 'Clean',
				'status'  => 'future',
				'content' => '[gpx-view category="Taiwan" gpx-file="loop.gpx" color="#ff0000"]',
			),
		);

		Functions\when( 'get_term_by' )->alias(
			static fn ( string $field, string $value ): \WP_Term|false => 'taiwan' === strtolower( $value )
				? new \WP_Term(
					(object) array(
						'slug' => 'taiwan',
						'name' => 'Taiwan',
					)
				)
				: false
		);
		Functions\when( 'get_categories' )->justReturn(
			array(
				new \WP_Term(
					(object) array(
						'slug' => 'taiwan',
						'name' => 'Taiwan',
					)
				),
			)
		);
		Functions\when( 'current_user_can' )->alias( static fn ( string $capability ): bool => 'edit_others_posts' === $capability );
		Functions\when( 'get_edit_post_link' )->alias( static fn ( int $id ): string => 'https://example.test/wp-admin/post.php?post=' . $id . '&action=edit' );
		Functions\when( 'get_permalink' )->alias( static fn ( int $id ): string => 'https://example.test/?p=' . $id );
		Functions\when( 'admin_url' )->alias( static fn ( string $path ): string => 'https://example.test/wp-admin/' . $path );
		Functions\when( 'get_user_locale' )->justReturn( 'en_AU' );
		Functions\when( 'get_option' )->justReturn( false );
		Functions\when( 'size_format' )->alias( static fn ( int $bytes ): string => $bytes . ' B' );
		Functions\when( 'wp_date' )->justReturn( '2 December 2026 10:00' );
		Functions\when( 'wp_die' )->alias(
			function ( string $message, int $status ): never {
				$this->died = $status;
				throw new \RuntimeException( esc_html( $message ) );
			}
		);
	}

	/**
	 * Removes the temporary folder.
	 */
	protected function tearDown(): void {
		foreach ( (array) glob( $this->base . '/taiwan/*' ) as $file ) {
			unlink( (string) $file );
		}
		rmdir( $this->base . '/taiwan' );
		rmdir( $this->base );
		parent::tearDown();
	}

	/**
	 * The library under test.
	 *
	 * @return Library
	 */
	private function library(): Library {
		return new Library( $this->base, 'https://example.test/gpx' );
	}

	/**
	 * The check, for a user who may edit every post except 5.
	 *
	 * @return ShortcodeCheck
	 */
	private function check(): ShortcodeCheck {
		return new ShortcodeCheck(
			fn (): array => $this->posts,
			static fn ( int $id ): bool => 5 !== $id,
			new MapInspector(
				fn (): Library => $this->library(),
				static fn (): SiteSettings => SiteSettings::defaults(),
				new Resolver()
			)
		);
	}

	/**
	 * The page under test.
	 *
	 * @return ShortcodeCheckPage
	 */
	private function page(): ShortcodeCheckPage {
		return new ShortcodeCheckPage(
			fn (): ShortcodeCheck => $this->check(),
			fn (): Library => $this->library(),
			new Assets( '/p/sprocketry-routes.php' )
		);
	}

	/**
	 * Renders the page.
	 *
	 * @return string HTML.
	 */
	private function render(): string {
		ob_start();

		try {
			$this->page()->render();
		} finally {
			$html = (string) ob_get_clean();
		}

		return $html;
	}

	/**
	 * Every map in the posts the user may edit is checked, grouped by post,
	 * worst first (criteria 2, 3, 6–8, 11).
	 */
	#[Test]
	public function it_checks_every_map_worst_first(): void {
		$report = $this->check()->run();

		self::assertSame( 5, $report['maps'] );
		self::assertFalse( $report['truncated'] );
		self::assertSame( array( 2, 1, 3, 6 ), array_column( $report['posts'], 'id' ), 'Errors, then warnings, then notes, then clean; post 5 may not be edited.' );
		self::assertSame( array( 4, 3, 1, 0 ), array_column( $report['posts'], 'rank' ) );

		$missing = self::at( self::at( $report['posts'], 0 )['maps'], 0 )['inspection'];
		self::assertSame( Inspection::KIND_UNAVAILABLE, $missing->kind );
		self::assertSame( array( 'The file "missing.gpx" was not found in the uploads/gpx/taiwan/ folder.' ), $missing->errors );

		$day1 = self::at( $report['posts'], 1 )['maps'];
		self::assertSame( 3, self::at( $day1, 0 )['rank'] );
		self::assertSame( 0, self::at( $day1, 1 )['rank'] );
		self::assertStringContainsString( 'width="99"', self::at( self::at( $day1, 0 )['inspection']->warnings, 0 ) );
	}

	/**
	 * At most 1,000 maps are checked.
	 */
	#[Test]
	public function the_check_stops_at_one_thousand_maps(): void {
		$this->posts = array(
			array(
				'id'      => 9,
				'title'   => 'Many',
				'status'  => 'publish',
				'content' => str_repeat( '[gpx-view] ', ShortcodeCheck::MAX_MAPS + 1 ),
			),
		);

		$report = $this->check()->run();

		self::assertSame( ShortcodeCheck::MAX_MAPS, $report['maps'] );
		self::assertTrue( $report['truncated'] );
		self::assertCount( ShortcodeCheck::MAX_MAPS, self::at( $report['posts'], 0 )['maps'], 'The maps checked before the limit stay listed.' );
	}

	/**
	 * Files no checked map uses are listed (criterion 13).
	 */
	#[Test]
	public function unused_files_are_found(): void {
		$report = $this->check()->run();
		$unused = ShortcodeCheck::unused_files(
			array(
				array(
					'name'  => 'Taiwan',
					'files' => $this->library()->files_in( 'taiwan' ),
				),
			),
			$report['posts']
		);

		self::assertSame( array( 'spare.gpx' ), array_map( static fn ( array $item ): string => $item['file']->file_name, $unused ) );
		self::assertSame( 'Taiwan', self::at( $unused, 0 )['category'] );

		// The section links to the page where files can be deleted (file management, section 3).
		Functions\when( 'current_user_can' )->justReturn( true );
		self::assertStringContainsString( 'Nothing is deleted here. <a href="https://example.test/wp-admin/admin.php?page=sprocketry-routes-files">Manage files on the GPX Files page.</a>', $this->render() );
	}

	/**
	 * Files a list-mode post links are used too (code review CR-06; criterion 13).
	 */
	#[Test]
	public function files_listed_by_list_mode_are_used(): void {
		$listed = new GpxFile( 'https://example.test/gpx/taiwan/spare.gpx', 'spare.gpx', 'spare', 10 );
		$other  = new GpxFile( 'https://example.test/gpx/taiwan/other.gpx', 'other.gpx', 'other', 10 );
		$posts  = array(
			array(
				'maps' => array(
					array(
						'text'       => '[gpx-view category="Taiwan"]',
						'inspection' => new Inspection( Inspection::KIND_LIST, files: array( $listed ) ),
						'rank'       => 1,
					),
				),
			),
		);

		$unused = ShortcodeCheck::unused_files(
			array(
				array(
					'name'  => 'Taiwan',
					'files' => array( $listed, $other ),
				),
			),
			$posts
		);

		self::assertSame( array( 'other.gpx' ), array_map( static fn ( array $item ): string => $item['file']->file_name, $unused ) );
	}

	/**
	 * The page sits under GPX Files for editors, and loads its assets only there (criterion 1).
	 */
	#[Test]
	public function the_menu_item_is_under_gpx_files_for_editors(): void {
		Functions\expect( 'add_submenu_page' )
			->once()
			->with( GpxFilesPage::SLUG, 'Shortcode check', 'Shortcode check', 'edit_others_posts', 'sprocketry-routes-check', \Mockery::type( 'array' ) )
			->andReturn( 'gpx-files_page_sprocketry-routes-check' );
		Functions\expect( 'wp_enqueue_style' )->once()->with( Assets::ADMIN_STYLE );
		Functions\expect( 'wp_enqueue_script_module' )->once()->with( Assets::CHECK_MODULE );

		$page = $this->page();
		$page->enqueue( 'gpx-files_page_sprocketry-routes-check' );
		$page->add_menu();
		$page->enqueue( 'toplevel_page_other' );
		$page->enqueue( 'gpx-files_page_sprocketry-routes-check' );
	}

	/**
	 * A refused menu registration loads nothing.
	 */
	#[Test]
	public function no_assets_load_when_the_menu_is_refused(): void {
		Functions\when( 'add_submenu_page' )->justReturn( false );
		Functions\expect( 'wp_enqueue_script_module' )->never();

		$page = $this->page();
		$page->add_menu();
		$page->enqueue( '' );
	}

	/**
	 * Authors and below are refused (criterion 1).
	 */
	#[Test]
	public function authors_are_refused(): void {
		Functions\when( 'current_user_can' )->justReturn( false );

		try {
			$this->render();
			self::fail( 'The page was shown.' );
		} catch ( \RuntimeException $refused ) {
			self::assertSame( 'Sorry, you are not allowed to check shortcodes.', $refused->getMessage() );
			self::assertSame( 403, $this->died );
		}
	}

	/**
	 * The page lists each map with its post, shortcode and problems, hides
	 * clean maps, and marks maps whose file the browser will check
	 * (criteria 6–8, 10, 11, 14, 15).
	 */
	#[Test]
	public function the_page_lists_maps_and_problems(): void {
		$html = $this->render();

		self::assertStringContainsString( '<p class="spr-routes-check__summary" role="status">Posts checked: 4. Maps: 5. Errors: 1. Warnings: 1. Data problems: 0. Notes: 1.</p>', $html );
		self::assertSame( 4, substr_count( $html, '<tbody class="spr-routes-check__post"' ) );
		self::assertMatchesRegularExpression( '#<tbody class="spr-routes-check__post" data-rank="4">.*?\(no title\).*?Published#s', $html );
		self::assertStringContainsString( '<a href="https://example.test/wp-admin/post.php?post=1&#038;action=edit">Day 1 &lt;b&gt;</a> <span class="spr-routes-check__status">Draft</span>', str_replace( '&action', '&#038;action', $html ) );
		self::assertStringContainsString( '<a href="https://example.test/?p=1">View</a>', $html );
		self::assertStringContainsString( '<code>[gpx-view category=&quot;Taiwan&quot; gpx-file=&quot;loop.gpx&quot; width=&quot;99&quot;]</code>', $html );
		self::assertStringContainsString( '<li class="spr-routes-check__problem spr-routes-check__problem--error" data-severity="error"><strong>Error:</strong> The file &quot;missing.gpx&quot; was not found', $html );
		self::assertStringContainsString( 'data-severity="warning"><strong>Warning:</strong> The shortcode attribute width=&quot;99&quot; is not valid', $html );
		self::assertStringContainsString( 'data-severity="note"><strong>Note:</strong> A [gpx-view] shortcode with no attributes', $html );
		self::assertStringContainsString( 'data-rank="0" data-file="https://example.test/gpx/taiwan/loop.gpx" hidden>', $html, 'Clean maps are hidden until shown, and their file is still checked.' );
		self::assertStringContainsString( '<li class="spr-routes-check__none">No problems</li>', $html );
		self::assertStringContainsString( 'Pending', $html );
		self::assertStringContainsString( 'Scheduled', $html );
		self::assertStringNotContainsString( 'Atlantis', $html, 'Posts the user may not edit are not listed.' );
		self::assertStringNotContainsString( '<form', $html, 'The page is read-only.' );
		self::assertStringContainsString( '"strings":{', $html );
		self::assertStringContainsString( '<td><a href="https://example.test/gpx/taiwan/spare.gpx" download="spare.gpx">spare.gpx</a></td><td>Taiwan</td><td>6 B</td><td>2 December 2026 10:00</td>', $html );
		self::assertStringContainsString( 'href="https://example.test/wp-admin/admin.php?page=sprocketry-routes-check">Check again', $html );
	}

	/**
	 * Long shortcodes are shortened, and a private post's status is named.
	 */
	#[Test]
	public function long_shortcodes_are_shortened(): void {
		$this->posts = array(
			array(
				'id'      => 7,
				'title'   => 'Long',
				'status'  => 'private',
				'content' => '[gpx-view category="Taiwan" gpx-file="loop.gpx" colour="' . str_repeat( 'x', 300 ) . '"]',
			),
		);

		$html = $this->render();

		self::assertStringContainsString( str_repeat( 'x', 100 ) . '…</code>', $html );
		self::assertStringContainsString( 'Private', $html );
		self::assertStringContainsString( 'Posts checked: 1. Maps: 1. Errors: 0. Warnings: 1. Data problems: 0.', $html );
	}

	/**
	 * With no maps, the page says so; every file is then unused.
	 */
	#[Test]
	public function an_empty_site_is_explained(): void {
		$this->posts = array();
		$html        = $this->render();

		self::assertStringContainsString( 'Posts checked: 0. Maps: 0. No problems found.', $html );
		self::assertStringContainsString( 'No post uses [gpx-view].', $html );
		self::assertStringNotContainsString( 'spr-routes-check__table', $html );
		self::assertSame( 2, substr_count( $html, 'download=' ) );
	}

	/**
	 * When every file is used, the unused section says so; a full site shows the limit.
	 */
	#[Test]
	public function a_fully_used_library_and_the_limit_are_explained(): void {
		unlink( $this->base . '/taiwan/spare.gpx' );
		$this->posts = array(
			array(
				'id'      => 8,
				'title'   => 'All',
				'status'  => 'publish',
				'content' => '[gpx-view category="Taiwan" gpx-file="loop.gpx"]' . str_repeat( '[gpx-view]', ShortcodeCheck::MAX_MAPS ),
			),
		);

		$html = $this->render();

		self::assertStringContainsString( 'Only the first 1000 maps are listed.', $html );
		self::assertStringContainsString( 'Every GPX file in the library is used by at least one checked post.', $html );
	}

	/**
	 * Templates are filled as in the browser modules.
	 */
	#[Test]
	public function templates_are_filled(): void {
		self::assertSame( 'Maps: 3 of 3.', Strings::fill( 'Maps: {n} of {n}.', array( 'n' => 3 ) ) );
		self::assertSame( 'Left {alone}.', Strings::fill( 'Left {alone}.', array() ) );
	}
}
