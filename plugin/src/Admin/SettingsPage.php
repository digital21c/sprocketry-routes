<?php
/**
 * The Settings → Sprocketry Routes page.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Admin;

use Sprocketry\Routes\Assets;
use Sprocketry\Routes\Settings\GpxViewerImport;
use Sprocketry\Routes\Settings\ImportRecord;
use Sprocketry\Routes\Settings\Store;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Menu entry, page frame, save results and confirmations, and the notice
 * about damaged stored settings (settings release design note, section 2).
 * The sections' forms are printed by SettingsForms; submissions go to
 * SettingsHandler.
 */
final class SettingsPage {

	/**
	 * Admin page slug.
	 */
	public const SLUG = 'sprocketry-routes';

	/**
	 * Hook suffix WordPress assigned to the page, used to load assets only there.
	 *
	 * @var string
	 */
	private string $hook_suffix = '';

	/**
	 * Creates the page.
	 *
	 * @param Store         $store  Settings storage.
	 * @param SettingsForms $forms  Prints the sections.
	 * @param Assets        $assets Script and style registry.
	 */
	public function __construct(
		private readonly Store $store,
		private readonly SettingsForms $forms,
		private readonly Assets $assets
	) {}

	/**
	 * Adds the menu item under Settings. Hooked to admin_menu.
	 */
	public function add_menu(): void {
		$suffix = add_options_page(
			__( 'Sprocketry Routes', 'sprocketry-routes' ),
			__( 'Sprocketry Routes', 'sprocketry-routes' ),
			SettingsHandler::CAPABILITY,
			self::SLUG,
			array( $this, 'render' )
		);

		$this->hook_suffix = is_string( $suffix ) ? $suffix : '';
	}

	/**
	 * Loads the page's script and style on this page only. Hooked to admin_enqueue_scripts.
	 *
	 * @param string $hook_suffix Current admin page.
	 */
	public function enqueue( string $hook_suffix ): void {
		if ( '' !== $this->hook_suffix && $hook_suffix === $this->hook_suffix ) {
			$this->assets->enqueue_settings();
		}
	}

	/**
	 * Tells administrators when the stored settings were damaged. Hooked to admin_notices.
	 */
	public function render_problems_notice(): void {
		if ( ! current_user_can( SettingsHandler::CAPABILITY ) ) {
			return;
		}

		$problems = $this->store->load()->problems;

		if ( array() === $problems ) {
			return;
		}

		echo '<div class="notice notice-warning"><p><strong>' . esc_html__( 'Sprocketry Routes: some saved settings could not be used.', 'sprocketry-routes' ) . '</strong></p><ul>';

		foreach ( $problems as $problem ) {
			echo '<li>' . esc_html( $problem ) . '</li>';
		}

		printf(
			'</ul><p><a href="%1$s">%2$s</a></p></div>',
			esc_url( admin_url( 'options-general.php?page=' . self::SLUG ) ),
			esc_html__( 'Review the settings and save them again to store corrected values.', 'sprocketry-routes' )
		);
	}

	/**
	 * The date GPX Viewer's settings were imported, in the site's date format.
	 *
	 * @return string|null The date, or null if they were never imported.
	 */
	private static function imported_on(): ?string {
		$when = ImportRecord::when( time() );

		if ( null === $when ) {
			return null;
		}

		$format = get_option( 'date_format' );
		$date   = wp_date( is_string( $format ) && '' !== $format ? $format : 'Y-m-d', $when );

		return is_string( $date ) ? $date : null;
	}

	/**
	 * Prints the page.
	 */
	public function render(): void {
		if ( ! current_user_can( SettingsHandler::CAPABILITY ) ) {
			wp_die( esc_html__( 'Sorry, you are not allowed to change these settings.', 'sprocketry-routes' ), 403 );
		}

		$site   = $this->store->load();
		$result = SettingsResult::take( get_current_user_id() );
		$old    = get_option( GpxViewerImport::OPTION, false );

		echo '<div class="wrap spr-routes-admin spr-routes-settings">';
		printf( '<h1>%s</h1>', esc_html__( 'Sprocketry Routes', 'sprocketry-routes' ) );

		if ( null !== $result ) {
			self::render_result( $result );
		}

		$this->forms->display( $site, $result );
		$this->forms->tolerances( $site, $result );
		$this->forms->providers( $site, $result );
		$this->forms->presets( $site, $result );

		if ( false !== $old ) {
			$this->forms->import( GpxViewerImport::plan( $old, $site ), self::imported_on() );
		}

		echo '</div>';
	}

	/**
	 * Prints the outcome of the last submission: what was saved, the cache
	 * reminder, a summary of rejected fields, or a confirmation request.
	 *
	 * @param SettingsResult $result Outcome.
	 */
	private static function render_result( SettingsResult $result ): void {
		if ( '' !== $result->message ) {
			echo '<div class="notice notice-success" role="status">';
			printf( '<p>%s</p>', esc_html( $result->message ) );
			printf( '<p>%s</p>', esc_html__( 'If your site uses a page-caching plugin, clear its cache so existing posts show the new settings.', 'sprocketry-routes' ) );
			echo '</div>';
		}

		if ( array() !== $result->errors ) {
			echo '<div class="notice notice-error" role="alert">';
			printf( '<p>%s</p><ul>', esc_html__( 'Some changes were not saved:', 'sprocketry-routes' ) );

			foreach ( $result->errors as $error ) {
				printf( '<li>%s</li>', esc_html( $error ) );
			}

			echo '</ul></div>';
		}

		if ( null !== $result->confirm ) {
			self::render_confirmation( $result->operation, $result->confirm );
		}
	}

	/**
	 * Prints a confirmation request with the posts and presets affected, and
	 * a form that sends the same change again, confirmed.
	 *
	 * @param string               $operation Operation to confirm.
	 * @param array<string, mixed> $confirm   Message, posts, presets and fields.
	 */
	private static function render_confirmation( string $operation, array $confirm ): void {
		$message = is_string( $confirm['message'] ?? null ) ? $confirm['message'] : '';
		$posts   = is_array( $confirm['posts'] ?? null ) ? $confirm['posts'] : array();
		$presets = is_array( $confirm['presets'] ?? null ) ? $confirm['presets'] : array();
		$fields  = is_array( $confirm['fields'] ?? null ) ? $confirm['fields'] : array();

		echo '<div class="notice notice-warning spr-routes-settings__confirm" role="alert">';
		printf( '<p><strong>%s</strong></p>', esc_html__( 'Please confirm this change.', 'sprocketry-routes' ) );
		printf( '<p>%s</p>', esc_html( $message ) );

		if ( array() !== $posts ) {
			printf( '<p>%s</p><ul>', esc_html__( 'Posts affected:', 'sprocketry-routes' ) );

			foreach ( $posts as $post ) {
				$id    = is_array( $post ) && is_int( $post['id'] ?? null ) ? $post['id'] : 0;
				$title = is_array( $post ) && is_string( $post['title'] ?? null ) ? $post['title'] : '';
				$link  = get_edit_post_link( $id, 'raw' );

				printf(
					'<li><a href="%1$s">%2$s</a></li>',
					esc_url( (string) $link ),
					esc_html( '' === $title ? __( '(no title)', 'sprocketry-routes' ) : $title )
				);
			}

			echo '</ul>';
		}

		if ( array() !== $presets ) {
			printf( '<p>%s</p><ul>', esc_html__( 'Presets affected:', 'sprocketry-routes' ) );

			foreach ( $presets as $preset ) {
				printf( '<li>%s</li>', esc_html( is_string( $preset ) ? $preset : '' ) );
			}

			echo '</ul>';
		}

		SettingsForms::open_form( $operation );

		foreach ( $fields as $name => $value ) {
			if ( 'operation' === $name || ! is_string( $name ) ) {
				continue;
			}

			if ( is_string( $value ) ) {
				printf( '<input type="hidden" name="%1$s" value="%2$s">', esc_attr( $name ), esc_attr( $value ) );
			} elseif ( is_array( $value ) ) {
				foreach ( $value as $key => $item ) {
					printf( '<input type="hidden" name="%1$s[%2$s]" value="%3$s">', esc_attr( $name ), esc_attr( (string) $key ), esc_attr( is_string( $item ) ? $item : '' ) );
				}
			}
		}

		printf(
			'<input type="hidden" name="confirmed" value="1"><p><button type="submit" class="button button-primary">%1$s</button> <a class="button" href="%2$s">%3$s</a></p></form>',
			esc_html__( 'Confirm', 'sprocketry-routes' ),
			esc_url( admin_url( 'options-general.php?page=' . self::SLUG ) ),
			esc_html__( 'Cancel', 'sprocketry-routes' )
		);
		echo '</div>';
	}
}
