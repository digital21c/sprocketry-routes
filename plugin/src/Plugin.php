<?php
/**
 * Wires the plugin into WordPress. The entry point is sprocketry-routes.php.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes;

use Sprocketry\Routes\Admin\ClashNotice;
use Sprocketry\Routes\Admin\GpxFilesPage;
use Sprocketry\Routes\Admin\LibraryTable;
use Sprocketry\Routes\Admin\PostSource;
use Sprocketry\Routes\Admin\ShortcodeCheck;
use Sprocketry\Routes\Admin\ShortcodeCheckPage;
use Sprocketry\Routes\Admin\ShortcodeReference;
use Sprocketry\Routes\Admin\SettingsEditor;
use Sprocketry\Routes\Admin\SettingsForms;
use Sprocketry\Routes\Admin\SettingsHandler;
use Sprocketry\Routes\Admin\SettingsPage;
use Sprocketry\Routes\Admin\UsageScanner;
use Sprocketry\Routes\Files\FileManager;
use Sprocketry\Routes\Files\FileUsage;
use Sprocketry\Routes\Gpx\GpxWriter;
use Sprocketry\Routes\Gpx\Library;
use Sprocketry\Routes\Protection\HtaccessProtection;
use Sprocketry\Routes\Rest\FilesController;
use Sprocketry\Routes\Rest\UploadController;
use Sprocketry\Routes\Rendering\ViewerRenderer;
use Sprocketry\Routes\Settings\Resolver;
use Sprocketry\Routes\Settings\SiteSettings;
use Sprocketry\Routes\Settings\Store;
use Sprocketry\Routes\Shortcode\GpxViewShortcode;
use Sprocketry\Routes\Shortcode\MapInspector;
use Sprocketry\Routes\Shortcode\RidePosts;
use Sprocketry\Routes\Upload\TrackPayloadReader;
use Sprocketry\Routes\Upload\TrackStore;
use Sprocketry\Routes\Upload\UploadService;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Wires the plugin into WordPress.
 *
 * This is the single place that decides which WordPress hooks are
 * registered (see CLAUDE.md, "Engineering standards"). Collaborators'
 * register() methods add the hook they are named after (the shortcode, the
 * REST route, the asset handles) only when called from here; constructors
 * never add hooks.
 */
final class Plugin {

	/**
	 * Plugin version. Must match the "Version" header in sprocketry-routes.php;
	 * a unit test enforces this.
	 */
	public const VERSION = '0.10.1';

	/**
	 * Text domain for all translatable strings.
	 */
	public const TEXT_DOMAIN = 'sprocketry-routes';

	/**
	 * Creates the plugin; call register() to hook it into WordPress.
	 *
	 * @param string $main_file Absolute path of the main plugin file (sprocketry-routes.php).
	 */
	public function __construct(
		private readonly string $main_file
	) {}

	/**
	 * Registers all WordPress hooks used by the plugin.
	 */
	public function register(): void {
		register_activation_hook( $this->main_file, array( self::class, 'activate' ) );
		add_action( 'init', array( $this, 'load_textdomain' ) );
		add_action( 'init', array( $this, 'boot' ) );
	}

	/**
	 * Runs when the plugin is activated: puts the GPX folder protection in place.
	 */
	public static function activate(): void {
		HtaccessProtection::for_site()->ensure();
	}

	/**
	 * Creates the plugin's services and registers the assets, the shortcode,
	 * the upload and file management endpoints and, in the admin, the GPX
	 * Files page, the shortcode check page, the settings page and its form
	 * handler, and the notices.
	 *
	 * Runs on init, once WordPress's APIs are ready.
	 */
	public function boot(): void {
		$assets = new Assets( $this->main_file );
		$assets->register();
		add_filter( 'script_module_data_' . Assets::MODULE_ID, array( $assets, 'viewer_data' ) );
		$store = new Store();
		$site  = static fn (): SiteSettings => $store->load();

		$inspector = new MapInspector(
			static fn (): Library => Library::for_site(),
			$site,
			new Resolver()
		);

		// One finder of ride posts per request, shared by every Trip overview
		// on the page, so the post search runs once (security review SR-12).
		$ride_posts = null;

		( new GpxViewShortcode(
			$inspector,
			new ViewerRenderer(),
			$assets,
			static fn (): bool => self::current_user_is_editor(),
			static fn (): string => wp_unique_id( 'spr-routes-viewer-' ),
			static function () use ( &$ride_posts ): RidePosts {
				$ride_posts ??= RidePosts::for_site();
				return $ride_posts;
			}
		) )->register();

		$controller = new UploadController(
			static fn (): UploadService => new UploadService( new TrackPayloadReader(), new GpxWriter(), TrackStore::for_site() )
		);
		add_action( 'rest_api_init', array( $controller, 'register_routes' ) );

		$files = new FilesController( static fn (): FileManager => FileManager::for_site( $inspector ) );
		add_action( 'rest_api_init', array( $files, 'register_routes' ) );

		if ( is_admin() ) {
			$page     = new GpxFilesPage(
				static fn (): Library => Library::for_site(),
				static fn (): HtaccessProtection => HtaccessProtection::for_site(),
				$site,
				$assets,
				static fn (): FileUsage => FileUsage::for_site( $inspector ),
				static fn (): FileManager => FileManager::for_site( $inspector ),
				static fn ( Library $library ): LibraryTable => new LibraryTable( $library ),
				new ShortcodeReference()
			);
			$check    = new ShortcodeCheckPage(
				static fn (): ShortcodeCheck => new ShortcodeCheck(
					static fn (): array => PostSource::posts(),
					static fn ( int $id ): bool => current_user_can( 'edit_post', $id ),
					$inspector
				),
				static fn (): Library => Library::for_site(),
				$assets
			);
			$settings = new SettingsPage( $store, new SettingsForms(), $assets );
			$handler  = new SettingsHandler(
				$store,
				new SettingsEditor( UsageScanner::for_site() ),
				static function ( string $url ): void {
					wp_safe_redirect( $url );
					exit;
				}
			);
			add_action( 'admin_menu', array( $page, 'add_menu' ) );
			add_action( 'admin_enqueue_scripts', array( $page, 'enqueue' ) );
			// Registered after the GPX Files page, so its parent menu exists.
			add_action( 'admin_menu', array( $check, 'add_menu' ) );
			add_action( 'admin_enqueue_scripts', array( $check, 'enqueue' ) );
			add_action( 'admin_menu', array( $settings, 'add_menu' ) );
			add_action( 'admin_enqueue_scripts', array( $settings, 'enqueue' ) );
			add_action( 'admin_notices', array( $settings, 'render_problems_notice' ) );
			add_action( 'admin_post_' . SettingsHandler::ACTION, array( $handler, 'handle' ) );
			add_action( 'admin_notices', array( new ClashNotice(), 'render' ) );
		}
	}

	/**
	 * Whether the current user may see editor notices on the current page.
	 *
	 * Inside a post, that means being able to edit that post. Elsewhere (for
	 * example a widget), it means being able to edit other people's posts.
	 *
	 * @return bool
	 */
	public static function current_user_is_editor(): bool {
		$post_id = get_the_ID();

		return is_int( $post_id ) && $post_id > 0
			? current_user_can( 'edit_post', $post_id )
			: current_user_can( GpxFilesPage::CAPABILITY );
	}

	/**
	 * Loads translations from the plugin's languages folder.
	 *
	 * The plugin is private, so WordPress.org language packs never exist and
	 * translations must be loaded from the plugin itself.
	 */
	public function load_textdomain(): void {
		load_plugin_textdomain(
			self::TEXT_DOMAIN,
			false,
			dirname( plugin_basename( $this->main_file ) ) . '/languages'
		);
	}
}
