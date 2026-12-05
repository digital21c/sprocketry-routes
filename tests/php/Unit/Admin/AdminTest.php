<?php
/**
 * Tests for the GPX Files page and the clash notice.
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit\Admin;

use Brain\Monkey\Functions;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\Attributes\UsesClass;
use Sprocketry\Routes\Admin\ShortcodeReference;
use Sprocketry\Routes\Settings\Labels;
use Sprocketry\Routes\Rendering\Format;
use Sprocketry\Routes\Admin\ClashNotice;
use Sprocketry\Routes\Admin\GpxFilesPage;
use Sprocketry\Routes\Admin\LibraryTable;
use Sprocketry\Routes\Admin\ShortcodeCheckPage;
use Sprocketry\Routes\Files\FileManager;
use Sprocketry\Routes\Files\FileUsage;
use Sprocketry\Routes\Files\PostUpdater;
use Sprocketry\Routes\Files\UnfinishedAction;
use Sprocketry\Routes\Gpx\LookupFailure;
use Sprocketry\Routes\Rest\FilesController;
use Sprocketry\Routes\Settings\Resolved;
use Sprocketry\Routes\Settings\Resolver;
use Sprocketry\Routes\Shortcode\Inspection;
use Sprocketry\Routes\Shortcode\MapInspector;
use Sprocketry\Routes\Shortcode\ShortcodeParser;
use Sprocketry\Routes\Assets;
use Sprocketry\Routes\Gpx\GpxFile;
use Sprocketry\Routes\Gpx\Library;
use Sprocketry\Routes\Protection\HtaccessProtection;
use Sprocketry\Routes\Rendering\Strings;
use Sprocketry\Routes\Tests\Unit\TestCase;
use Sprocketry\Routes\Tiles\Provider;
use Sprocketry\Routes\Tiles\Providers;
use Sprocketry\Routes\Settings\Schema;
use Sprocketry\Routes\Settings\Setting;
use Sprocketry\Routes\Settings\SiteSettings;
use Sprocketry\Routes\Upload\NameRules;
use Sprocketry\Routes\Settings\FieldRules;

/**
 * Verifies access, the page's structure, its configuration and the library list
 * (upload release criteria 1, 19, 25).
 */
#[CoversClass( GpxFilesPage::class )]
#[UsesClass( ShortcodeReference::class )]
#[UsesClass( Labels::class )]
#[CoversClass( ClashNotice::class )]
#[CoversClass( LibraryTable::class )]
#[UsesClass( Format::class )]
#[UsesClass( ShortcodeCheckPage::class )]
#[UsesClass( FileManager::class )]
#[UsesClass( FileUsage::class )]
#[UsesClass( PostUpdater::class )]
#[UsesClass( UnfinishedAction::class )]
#[UsesClass( LookupFailure::class )]
#[UsesClass( FilesController::class )]
#[UsesClass( Resolved::class )]
#[UsesClass( Resolver::class )]
#[UsesClass( Inspection::class )]
#[UsesClass( MapInspector::class )]
#[UsesClass( ShortcodeParser::class )]
#[UsesClass( Assets::class )]
#[UsesClass( Library::class )]
#[UsesClass( GpxFile::class )]
#[UsesClass( HtaccessProtection::class )]
#[UsesClass( Strings::class )]
#[UsesClass( Providers::class )]
#[UsesClass( Provider::class )]
#[UsesClass( Schema::class )]
#[UsesClass( Setting::class )]
#[UsesClass( SiteSettings::class )]
#[UsesClass( NameRules::class )]
#[UsesClass( FieldRules::class )]
final class AdminTest extends TestCase {

	/**
	 * Temporary uploads/gpx folder.
	 *
	 * @var string
	 */
	private string $base = '';

	/**
	 * Whether the protection was ensured during the test.
	 *
	 * @var bool
	 */
	private bool $ensured = false;

	/**
	 * Site-wide settings the page sees.
	 *
	 * @var SiteSettings|null
	 */
	private ?SiteSettings $site = null;

	/**
	 * Posts the site has.
	 *
	 * @var list<array{id: int, title: string, status: string, content: string, type?: string}>
	 */
	private array $posts = array();

	/**
	 * Creates a library with one file and stubs WordPress functions.
	 */
	protected function setUp(): void {
		parent::setUp();

		$this->base = sys_get_temp_dir() . '/spr-routes-admin-' . bin2hex( random_bytes( 6 ) );
		mkdir( $this->base . '/taiwan', 0777, true );
		file_put_contents( $this->base . '/taiwan/Kenting (Loop).gpx', '<gpx><trk><trkseg><trkpt/><trkpt/></trkseg></trk></gpx>' );
		file_put_contents( $this->base . '/taiwan/ok.gpx', '<gpx><rte><rtept/><rtept/><rtept/></rte></gpx>' );

		Functions\when( 'get_categories' )->justReturn(
			array(
				new \WP_Term(
					(object) array(
						'slug' => 'taiwan',
						'name' => 'Taiwan "2026"',
					)
				),
				new \WP_Term(
					(object) array(
						'slug' => 'empty',
						'name' => 'Empty',
					)
				),
			)
		);
		Functions\when( 'size_format' )->alias( static fn ( int $bytes ): string => $bytes . ' B' );
		Functions\when( 'wp_date' )->justReturn( '2 December 2026 10:00' );
		Functions\when( 'get_option' )->justReturn( false );
		Functions\when( 'delete_option' )->justReturn( true );
		Functions\when( 'rest_url' )->alias( static fn ( string $path ): string => 'https://example.test/wp-json/' . $path );
		Functions\when( 'wp_create_nonce' )->justReturn( 'nonce123' );
		Functions\when( 'get_user_locale' )->justReturn( 'en_AU' );
		Functions\when( 'get_transient' )->justReturn( false );
		Functions\when( 'get_current_user_id' )->justReturn( 1 );
		Functions\when( 'admin_url' )->alias( static fn ( string $path ): string => 'https://example.test/wp-admin/' . $path );
		Functions\when( 'get_edit_post_link' )->alias( static fn ( int $id ): string => 'https://example.test/wp-admin/post.php?post=' . $id . '&action=edit' );
		Functions\when( 'wp_get_list_item_separator' )->justReturn( ', ' );
		Functions\when( 'get_term_by' )->alias(
			static fn ( string $field, string $value ): \WP_Term|false => in_array( $value, array( 'taiwan', 'Taiwan "2026"' ), true )
				? new \WP_Term(
					(object) array(
						'slug' => 'taiwan',
						'name' => 'Taiwan "2026"',
					)
				)
				: false
		);
		self::stub_shortcode_parser();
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
	 * The page under test.
	 *
	 * @return GpxFilesPage
	 */
	private function page(): GpxFilesPage {
		return new GpxFilesPage(
			fn (): Library => new Library( $this->base, 'https://example.test/gpx' ),
			function (): HtaccessProtection {
				$this->ensured = true;
				Functions\when( 'wp_mkdir_p' )->justReturn( true );
				Functions\when( 'insert_with_markers' )->justReturn( true );

				return new HtaccessProtection( $this->base );
			},
			fn (): SiteSettings => $this->site ?? SiteSettings::defaults(),
			new Assets( '/p/sprocketry-routes.php' ),
			fn (): FileUsage => new FileUsage( fn (): array => $this->posts, $this->inspector() ),
			fn (): FileManager => new FileManager(
				$this->base,
				new Library( $this->base, 'https://example.test/gpx' ),
				$this->inspector(),
				new FileUsage( fn (): array => $this->posts, $this->inspector() ),
				new PostUpdater( static fn (): bool => false, static fn (): ?string => null, static fn (): ?string => null ),
				fn (): array => $this->posts,
				static fn (): bool => true
			),
			static fn ( Library $library ): LibraryTable => new LibraryTable( $library ),
			new ShortcodeReference()
		);
	}

	/**
	 * An inspector over the test library.
	 *
	 * @return MapInspector
	 */
	private function inspector(): MapInspector {
		return new MapInspector(
			fn (): Library => new Library( $this->base, 'https://example.test/gpx' ),
			static fn (): SiteSettings => SiteSettings::defaults(),
			new Resolver()
		);
	}

	/**
	 * Renders the page and returns its HTML.
	 *
	 * @param GpxFilesPage $page Page.
	 * @return string HTML.
	 */
	private static function render( GpxFilesPage $page ): string {
		ob_start();

		try {
			$page->render();
		} finally {
			$html = (string) ob_get_clean();
		}

		return $html;
	}

	/**
	 * "Used by" counts posts, pages and other types separately (1.0.0).
	 */
	#[Test]
	public function used_by_counts_each_type(): void {
		Functions\when( 'current_user_can' )->justReturn( true );
		$map         = '[gpx-view category="taiwan" gpx-file="ok.gpx"]';
		$this->posts = array(
			array(
				'id'      => 1,
				'title'   => 'A',
				'status'  => 'publish',
				'content' => $map,
			),
			array(
				'id'      => 2,
				'title'   => 'B',
				'status'  => 'publish',
				'content' => $map,
				'type'    => 'post',
			),
			array(
				'id'      => 3,
				'title'   => 'C',
				'status'  => 'publish',
				'content' => $map,
				'type'    => 'page',
			),
			array(
				'id'      => 4,
				'title'   => 'D',
				'status'  => 'publish',
				'content' => $map,
				'type'    => 'wp_block',
			),
		);

		self::assertStringContainsString( '<summary>2 posts, 1 page and 1 other item</summary>', self::render( $this->page() ) );

		$this->posts = array_slice( $this->posts, 3 );
		self::assertStringContainsString( '<summary>1 other item</summary>', self::render( $this->page() ) );
	}

	/**
	 * The library shows who uses each file, the three forms, and the deleted
	 * files (file management criteria 1, 2, 10, 11).
	 */
	#[Test]
	public function the_library_offers_file_management(): void {
		Functions\when( 'current_user_can' )->justReturn( true );
		$this->posts = array(
			array(
				'id'      => 1,
				'title'   => 'Day <1>',
				'status'  => 'draft',
				'content' => '[gpx-view category="taiwan" gpx-file="ok.gpx"]',
			),
			array(
				'id'      => 2,
				'title'   => '',
				'status'  => 'publish',
				'content' => '[gpx-view category="taiwan"]',
				'type'    => 'page',
			),
		);
		mkdir( $this->base . '/taiwan/.deleted' );
		file_put_contents( $this->base . '/taiwan/.deleted/0123456789abcdef.json', '{"name":"old ride.gpx","deleted":1764750000}' );
		file_put_contents( $this->base . '/taiwan/.deleted/0123456789abcdef.gpx-deleted', 'old' );

		$html = self::render( $this->page() );

		// Used by: the map counts, the trip overview post is marked, and pages are counted as pages (1.0.0).
		self::assertMatchesRegularExpression( '/data-file="ok\.gpx".*?<summary>1 post and 1 page<\/summary>.*?post=1&(?:amp;)?action=edit">Day &lt;1&gt;<\/a> \(Draft\).*?\(no title\)<\/a> \(Published, trip overview\)/s', $html );

		// Each category has a button copying its trip overview's shortcode, which uses the slug when the name has quotes (trip overview criterion 12).
		self::assertMatchesRegularExpression( '/<h3 id="spr-routes-category-taiwan">Taiwan &quot;2026&quot;<\/h3><p><button type="button" class="button spr-routes-admin__copy" data-shortcode="\[gpx-view category=&quot;taiwan&quot;\]" aria-describedby="spr-routes-category-taiwan">Copy overview shortcode<\/button><\/p>/', $html );
		self::assertStringContainsString( 'data-stamp="', $html );

		// Each file has three buttons opening its own form row, described by the file's name.
		self::assertMatchesRegularExpression( '/<button type="button" class="button spr-routes-admin__open" data-panel="rename" aria-expanded="false" aria-controls="(spr-routes-form-\d+)" aria-describedby="spr-routes-file-\d+">Rename<\/button>.*?<tr class="spr-routes-admin__form-row" id="\1"/s', $html );

		// ok.gpx is shown by a map: no delete button, and the post is named; the rename will update it.
		self::assertMatchesRegularExpression( '/data-file="ok\.gpx"[^>]*hidden>.*?These posts show this file and will be updated.*?data-panel="delete" hidden><p>Posts show this file, so it can&#039;t be deleted.*?<button type="button" class="button spr-routes-admin__cancel">Cancel<\/button><\/p><div class="spr-routes-admin__panel-message" role="alert"><\/div><\/div><\/td><\/tr>/s', $html );

		// Kenting (Loop).gpx is only in a trip overview: it can be deleted, naming the overview's post.
		self::assertMatchesRegularExpression( '/data-file="Kenting \(Loop\)\.gpx"[^>]*hidden>.*?No post shows this file in a map\..*?Delete Kenting \(Loop\)\.gpx\?.*?trip overview, which will no longer include it.*?data-action="delete">Delete<\/button>/s', $html );

		// The move form offers the other category.
		self::assertStringContainsString( '<option value="empty">Empty</option>', $html );

		// Deleted files: restore, and a confirmation before deleting permanently.
		self::assertMatchesRegularExpression( '/data-category="taiwan" data-id="0123456789abcdef"><td id="spr-routes-deleted-0">old ride\.gpx<\/td><td>Taiwan &quot;2026&quot;<\/td>.*?data-action="restore"/s', $html );
		self::assertStringContainsString( 'Delete old ride.gpx permanently? This can&#039;t be undone.', $html );
	}

	/**
	 * After an action the page says what was done, once, with the cache reminder.
	 */
	#[Test]
	public function the_last_action_is_reported(): void {
		Functions\when( 'current_user_can' )->justReturn( true );
		Functions\when( 'get_transient' )->justReturn( 'Renamed "a.gpx" to "b.gpx"; 1 post was updated.' );
		Functions\expect( 'delete_transient' )->once()->with( 'sprocketry_routes_files_result_1' );

		$html = self::render( $this->page() );

		self::assertStringContainsString( '<div class="notice notice-success" role="status"><p>Renamed &quot;a.gpx&quot; to &quot;b.gpx&quot;; 1 post was updated.</p>', $html );
		self::assertStringContainsString( 'clear its cache', $html );
		self::assertStringContainsString( 'No deleted files.', $html );
	}

	/**
	 * A rename or move that never finished is shown with its posts (SR-04),
	 * naming only posts the user can edit (SR-15).
	 */
	#[Test]
	public function an_unfinished_action_is_shown(): void {
		// Post 5 is one this user can't edit: its title stays hidden, as in "Used by" (SR-15).
		Functions\when( 'current_user_can' )->alias( static fn ( string $capability, int ...$ids ): bool => array( 5 ) !== $ids );
		Functions\when( 'get_option' )->alias(
			static fn ( string $name ): mixed => UnfinishedAction::OPTION === $name
				? array(
					'from'    => '"a.gpx" in Taiwan',
					'to'      => '"<b>.gpx" in Taiwan',
					'posts'   => array(
						array(
							'id'    => 4,
							'title' => 'Day <4>',
						),
						array(
							'id'    => 5,
							'title' => 'Gone',
						),
					),
					'started' => time() - 3600,
				)
				: false
		);
		Functions\when( 'get_edit_post_link' )->alias( static fn ( int $id ): ?string => 4 === $id ? 'https://example.test/wp-admin/post.php?post=4&action=edit' : null );

		$html = self::render( $this->page() );

		self::assertStringContainsString( 'A rename or move did not finish: &quot;a.gpx&quot; in Taiwan was to become &quot;&lt;b&gt;.gpx&quot; in Taiwan (started 2 December 2026 10:00).', $html );
		self::assertStringContainsString( '<li><a href="https://example.test/wp-admin/post.php?post=4&action=edit">Day &lt;4&gt;</a></li><li>A post you can&#039;t edit</li>', $html );
		self::assertStringContainsString( 'seven days', $html );
	}

	/**
	 * The menu item needs edit_others_posts (criterion 1).
	 */
	#[Test]
	public function the_menu_item_needs_edit_others_posts(): void {
		Functions\expect( 'add_menu_page' )
			->once()
			->with( 'GPX Files', 'GPX Files', 'edit_others_posts', 'sprocketry-routes-files', \Mockery::type( 'array' ), 'dashicons-location-alt', 50 )
			->andReturn( 'toplevel_page_sprocketry-routes-files' );

		$this->page()->add_menu();
	}

	/**
	 * Assets load on this page only.
	 */
	#[Test]
	public function assets_load_on_this_page_only(): void {
		$page = $this->page();
		Functions\when( 'add_menu_page' )->justReturn( 'toplevel_page_sprocketry-routes-files' );
		Functions\expect( 'wp_enqueue_script_module' )->once()->with( Assets::ADMIN_MODULE );
		Functions\when( 'wp_enqueue_style' )->justReturn( null );
		Functions\when( 'wp_enqueue_script' )->justReturn( null );

		$page->enqueue( 'toplevel_page_sprocketry-routes-files' );
		$page->add_menu();
		$page->enqueue( 'edit.php' );
		$page->enqueue( 'toplevel_page_sprocketry-routes-files' );
	}

	/**
	 * Opening the page without permission is refused, even by direct address (criterion 1).
	 */
	#[Test]
	public function the_page_refuses_users_without_permission(): void {
		Functions\when( 'current_user_can' )->justReturn( false );
		Functions\expect( 'wp_die' )->once()->andThrow( new \RuntimeException( 'died' ) );

		$this->expectExceptionMessage( 'died' );

		self::render( $this->page() );
	}

	/**
	 * The page ensures the protection and shows the upload form, protection status and library (criterion 19),
	 * with a label for every control and a name for every button (criterion 27).
	 */
	#[Test]
	public function the_page_shows_form_status_and_library(): void {
		Functions\when( 'current_user_can' )->justReturn( true );

		$html = self::render( $this->page() );

		self::assertTrue( $this->ensured );
		self::assertStringContainsString( '<h1>GPX Files</h1>', $html );
		self::assertStringContainsString( '<input type="file" id="spr-routes-file"', $html );
		// Code review CR-11: the tolerance message is announced with both inputs.
		self::assertMatchesRegularExpression( '/id="spr-routes-lateral"[^>]*aria-describedby="spr-routes-tolerance-problem"/', $html );
		self::assertMatchesRegularExpression( '/id="spr-routes-elevation"[^>]*aria-describedby="spr-routes-tolerance-problem"/', $html );
		self::assertStringContainsString( 'id="spr-routes-tolerance-problem"', $html );
		self::assertStringContainsString( 'class="spr-routes-admin__protection" role="status">Checking…', $html );
		self::assertStringContainsString( '<h3 id="spr-routes-category-taiwan">Taiwan &quot;2026&quot;</h3>', $html );
		self::assertStringContainsString( '>Kenting (Loop).gpx</a>', $html );
		self::assertStringContainsString( '<td>2</td>', $html, 'Point count for the track file.' );
		self::assertStringContainsString( '<td>3</td>', $html, 'Point count for the route file.' );
		self::assertStringContainsString( 'data-shortcode="[gpx-view category=&quot;taiwan&quot; gpx-file=&quot;ok.gpx&quot;]"', $html );
		// Code review CR-35: each Copy button is described by its file's name.
		self::assertMatchesRegularExpression( '/download="ok\.gpx" id="(spr-routes-file-\d+)">.*aria-describedby="\1"/s', $html );
		self::assertStringNotContainsString( '<h3>Empty</h3>', $html );
		// The shortcode reference follows the library (shortcode reference, criterion 1).
		self::assertMatchesRegularExpression( '#spr-routes-library-heading.*<h2 id="spr-routes-reference-heading">Shortcode reference</h2>#s', $html );
		self::assertStringContainsString( 'options-general.php?page=sprocketry-routes', $html, 'Administrators get the settings link.' );
	}

	/**
	 * The configuration carries categories, existing files, limits, the probe and strings.
	 */
	#[Test]
	public function the_page_passes_its_configuration(): void {
		Functions\when( 'current_user_can' )->justReturn( true );

		$html = self::render( $this->page() );
		self::assertSame( 1, preg_match( '#<script type="application/json" class="spr-routes-admin__config">(.*?)</script>#s', $html, $match ) );
		$config = json_decode( $match[1], true );
		self::assertIsArray( $config );

		self::assertSame( 'https://example.test/wp-json/sprocketry-routes/v1/tracks', self::at( $config, 'restUrl' ) );
		self::assertSame( 'nonce123', self::at( $config, 'nonce' ) );
		self::assertSame( 'en-AU', self::at( $config, 'locale' ) );
		self::assertSame(
			array(
				'maxBytes'  => 20971520,
				'maxPoints' => 200000,
			),
			self::at( $config, 'limits' )
		);
		self::assertSame(
			array(
				'fileUrl'   => 'https://example.test/gpx/taiwan/Kenting%20%28Loop%29.gpx',
				'folderUrl' => 'https://example.test/gpx/',
			),
			self::at( $config, 'probe' )
		);

		$categories = self::array_at( $config, 'categories' );
		$taiwan     = self::array_at( $categories, 0 );

		self::assertSame( 'taiwan', self::at( $taiwan, 'slug' ) );
		self::assertSame(
			array(
				'size'     => '46 B',
				'modified' => '2 December 2026 10:00',
			),
			self::at( self::array_at( $taiwan, 'files' ), 'ok.gpx' )
		);
		self::assertSame( array(), self::at( self::array_at( $categories, 1 ), 'files' ) );
		self::assertSame( Strings::for_admin(), self::at( $config, 'strings' ) );
		self::assertSame( array( 'osm', 'opentopomap', 'cyclosm' ), array_keys( self::array_at( $config, 'tiles' ) ) );
		self::assertSame( 'osm', self::at( $config, 'tile' ) );
		self::assertSame(
			array(
				'lateral'   => 8,
				'elevation' => 4,
			),
			self::at( $config, 'tolerances' )
		);
	}

	/**
	 * The upload page starts from the saved tolerances and offers only enabled
	 * providers, starting with the default (settings release criterion 8).
	 */
	#[Test]
	public function the_configuration_follows_the_site_settings(): void {
		Functions\when( 'current_user_can' )->justReturn( true );

		$providers  = Providers::builtins( array( 'osm' => false ) );
		$this->site = SiteSettings::defaults()
			->with_providers( $providers )
			->with_display( array( 'tiles' => 'cyclosm' ) )
			->with_tolerances( 12.5, 2.0 );

		self::assertSame( 1, preg_match( '#<script type="application/json" class="spr-routes-admin__config">(.*?)</script>#s', self::render( $this->page() ), $match ) );
		$config = json_decode( $match[1], true );
		self::assertIsArray( $config );

		self::assertSame( array( 'opentopomap', 'cyclosm' ), array_keys( self::array_at( $config, 'tiles' ) ) );
		self::assertSame( 'cyclosm', self::at( $config, 'tile' ) );
		self::assertSame(
			array(
				'lateral'   => 12.5,
				'elevation' => 2,
			),
			self::at( $config, 'tolerances' )
		);
	}

	/**
	 * With an empty library, the page says so and has nothing to test the protection with.
	 */
	#[Test]
	public function an_empty_library_is_explained(): void {
		Functions\when( 'current_user_can' )->justReturn( true );
		Functions\when( 'get_categories' )->justReturn( array() );

		$html = self::render( $this->page() );

		self::assertStringContainsString( 'There are no GPX files yet.', $html );
		self::assertStringContainsString( '"fileUrl":null', $html );
	}

	/**
	 * The clash notice shows only to plugin managers while GPX Viewer is active (criterion 25).
	 */
	#[Test]
	public function the_clash_notice_shows_only_when_gpx_viewer_is_active(): void {
		$notice = new ClashNotice();

		Functions\when( 'current_user_can' )->justReturn( true );
		Functions\when( 'is_plugin_active' )->alias( static fn ( string $plugin ): bool => 'gpx-viewer/gpx-viewer.php' === $plugin );
		ob_start();
		$notice->render();
		$shown = (string) ob_get_clean();

		Functions\when( 'is_plugin_active' )->justReturn( false );
		ob_start();
		$notice->render();
		$inactive = (string) ob_get_clean();

		Functions\when( 'current_user_can' )->justReturn( false );
		ob_start();
		$notice->render();
		$not_allowed = (string) ob_get_clean();

		self::assertStringContainsString( '<div class="notice notice-warning"><p>GPX Viewer and Sprocketry Routes both handle', $shown );
		self::assertStringContainsString( 'deleting it removes the whole GPX folder', $shown );
		self::assertSame( '', $inactive );
		self::assertSame( '', $not_allowed );
	}
}
