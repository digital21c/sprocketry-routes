<?php
/**
 * The settings page's sections and forms.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Admin;

use Sprocketry\Routes\Settings\FieldRules;
use Sprocketry\Routes\Settings\ImportPlan;
use Sprocketry\Routes\Settings\Preset;
use Sprocketry\Routes\Settings\Setting;
use Sprocketry\Routes\Settings\SiteSettings;
use Sprocketry\Routes\Tiles\Provider;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Prints sections A–E of the settings page (settings release design note,
 * section 2). Each section is its own form with its own Save button and
 * nonce. A field rejected by the last save shows the submitted text, is
 * marked invalid and is described by its error message, so screen readers
 * announce what is wrong (criterion 24).
 *
 * Every value is escaped where it is printed.
 */
final class SettingsForms {

	/**
	 * Opens a form for one operation, with its nonce.
	 *
	 * @param string $operation Operation (see SettingsHandler::OPERATIONS).
	 * @param string $id        Optional form id.
	 */
	public static function open_form( string $operation, string $id = '' ): void {
		printf(
			'<form method="post" action="%1$s"%2$s><input type="hidden" name="action" value="%3$s"><input type="hidden" name="operation" value="%4$s">',
			esc_url( admin_url( 'admin-post.php' ) ),
			'' === $id ? '' : ' id="' . esc_attr( $id ) . '"',
			esc_attr( SettingsHandler::ACTION ),
			esc_attr( $operation )
		);
		wp_nonce_field( SettingsHandler::nonce_action( $operation ), '_wpnonce', false );
	}

	/**
	 * Section A: map display defaults.
	 *
	 * @param SiteSettings        $site   Current settings.
	 * @param SettingsResult|null $result Outcome of the last submission.
	 * @throws \LogicException Only if a setting key in this code is misspelt; every key used here exists.
	 */
	public function display( SiteSettings $site, ?SettingsResult $result ): void {
		self::open_section( 'display', __( 'Map display defaults', 'sprocketry-routes' ) );
		printf( '<p>%s</p>', esc_html__( 'Every map uses these unless its preset or shortcode says otherwise.', 'sprocketry-routes' ) );
		self::open_form( 'display' );
		echo '<table class="form-table" role="presentation"><tbody>';

		foreach ( $site->schema() as $key => $setting ) {
			$this->display_row( $site, $setting, $site->value( $key ), $result );
		}

		echo '</tbody></table>';
		submit_button( __( 'Save map display defaults', 'sprocketry-routes' ), 'primary', 'submit', false );
		echo '</form>';

		self::open_form( 'restore-display' );
		submit_button( __( 'Restore built-in defaults', 'sprocketry-routes' ), 'secondary', 'submit', false );
		echo '</form></section>';
	}

	/**
	 * Section B: point reduction defaults.
	 *
	 * @param SiteSettings        $site   Current settings.
	 * @param SettingsResult|null $result Outcome of the last submission.
	 */
	public function tolerances( SiteSettings $site, ?SettingsResult $result ): void {
		self::open_section( 'tolerances', __( 'Point reduction defaults', 'sprocketry-routes' ) );
		printf(
			'<p>%s</p>',
			esc_html(
				sprintf(
					/* translators: 1: smallest tolerance, 2: largest tolerance, 3: built-in sideways tolerance, 4: built-in elevation tolerance. */
					__( 'The tolerances the upload page starts with, from %1$s to %2$s metres. Built-in: %3$s m sideways, %4$s m elevation.', 'sprocketry-routes' ),
					...array_merge(
						FieldRules::tolerance_limits(),
						array( number_format_i18n( SiteSettings::DEFAULT_LATERAL ), number_format_i18n( SiteSettings::DEFAULT_ELEVATION ) )
					)
				)
			)
		);
		self::open_form( 'tolerances' );
		echo '<table class="form-table" role="presentation"><tbody>';

		$fields = array(
			'lateral'   => array( __( 'Sideways tolerance (m)', 'sprocketry-routes' ), $site->lateral ),
			'elevation' => array( __( 'Elevation tolerance (m)', 'sprocketry-routes' ), $site->elevation ),
		);

		foreach ( $fields as $field => [ $label, $value ] ) {
			$state = self::state( $result, 'tolerances', '', $field, (string) $value );
			$id    = 'spr-routes-tolerances-' . $field;

			printf(
				'<tr><th scope="row"><label for="%1$s">%2$s</label></th><td><input type="number" id="%1$s" name="%3$s" value="%4$s" min="%7$s" max="%8$s" step="0.01" class="small-text"%5$s>%6$s</td></tr>',
				esc_attr( $id ),
				esc_html( $label ),
				esc_attr( $field ),
				esc_attr( $state['value'] ),
				self::invalid_attributes( $id, $state['error'] ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from esc_attr() values.
				self::error( $id, $state['error'] ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from esc_html() values.
				esc_attr( (string) FieldRules::TOLERANCE_MIN ),
				esc_attr( (string) FieldRules::TOLERANCE_MAX )
			);
		}

		echo '</tbody></table>';
		submit_button( __( 'Save point reduction defaults', 'sprocketry-routes' ), 'primary', 'submit', false );
		echo '</form></section>';
	}

	/**
	 * Section C: map providers.
	 *
	 * @param SiteSettings        $site   Current settings.
	 * @param SettingsResult|null $result Outcome of the last submission.
	 * @throws \LogicException Only if a setting key in this code is misspelt; every key used here exists.
	 */
	public function providers( SiteSettings $site, ?SettingsResult $result ): void {
		self::open_section( 'providers', __( 'Map providers', 'sprocketry-routes' ) );
		printf( '<p>%s</p>', esc_html__( 'Every map offers all enabled providers in its layer switcher, and starts with the default one.', 'sprocketry-routes' ) );

		$table_error = true === $result?->is_for( 'providers' ) ? ( $result->errors['enabled'] ?? $result->errors['default'] ?? '' ) : '';
		$default     = $site->value( 'tiles' );

		self::open_form( 'providers' );
		printf(
			'<table class="widefat striped spr-routes-settings__providers"%1$s><caption class="screen-reader-text">%2$s</caption><thead><tr><th scope="col">%3$s</th><th scope="col">%4$s</th><th scope="col">%5$s</th><th scope="col">%6$s</th></tr></thead><tbody>',
			'' === $table_error ? '' : ' aria-describedby="spr-routes-providers-error"',
			esc_html__( 'Map providers', 'sprocketry-routes' ),
			esc_html__( 'Provider', 'sprocketry-routes' ),
			esc_html__( 'Short name (for tiles="…")', 'sprocketry-routes' ),
			esc_html__( 'Enabled', 'sprocketry-routes' ),
			esc_html__( 'Default', 'sprocketry-routes' )
		);

		foreach ( $site->providers as $provider ) {
			printf(
				'<tr><th scope="row">%1$s</th><td><code>%2$s</code></td><td><input type="checkbox" name="enabled[%2$s]" value="1" id="spr-routes-enabled-%2$s" aria-label="%3$s"%4$s%7$s></td><td><input type="radio" name="default" value="%2$s" aria-label="%5$s"%6$s%7$s></td></tr>',
				esc_html( $provider->label ),
				esc_attr( $provider->key ),
				/* translators: %s: provider name. */
				esc_attr( sprintf( __( 'Enable %s', 'sprocketry-routes' ), $provider->label ) ),
				checked( $provider->enabled, true, false ),
				/* translators: %s: provider name. */
				esc_attr( sprintf( __( 'Make %s the default', 'sprocketry-routes' ), $provider->label ) ),
				checked( $provider->key, $default, false ),
				// The table's error is announced with each control (code review CR-35).
				self::invalid_attributes( 'spr-routes-providers', $table_error ) // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from esc_attr() values.
			);
		}

		echo '</tbody></table>';
		echo self::error( 'spr-routes-providers', $table_error ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from esc_html() values.
		submit_button( __( 'Save map providers', 'sprocketry-routes' ), 'primary', 'submit', false );
		echo '</form>';

		foreach ( $site->providers as $provider ) {
			if ( ! $provider->builtin ) {
				$this->provider_form( $provider, $result );
			}
		}

		$this->provider_form( null, $result );
		echo '</section>';
	}

	/**
	 * Section D: presets.
	 *
	 * @param SiteSettings        $site   Current settings.
	 * @param SettingsResult|null $result Outcome of the last submission.
	 */
	public function presets( SiteSettings $site, ?SettingsResult $result ): void {
		self::open_section( 'presets', __( 'Presets', 'sprocketry-routes' ) );
		printf( '<p>%s</p>', esc_html__( 'A preset is a named set of display options for a group of posts. Use it with preset="name" in the shortcode; the shortcode\'s own attributes still win.', 'sprocketry-routes' ) );

		if ( array() === $site->presets ) {
			printf( '<p>%s</p>', esc_html__( 'There are no presets yet.', 'sprocketry-routes' ) );
		}

		foreach ( $site->presets as $preset ) {
			$this->preset_form( $site, $preset, $result );
		}

		$this->preset_form( $site, null, $result );
		echo '</section>';
	}

	/**
	 * Section E: import from GPX Viewer.
	 *
	 * @param ImportPlan $plan What importing would change.
	 */
	public function import( ImportPlan $plan ): void {
		self::open_section( 'import', __( 'Import from GPX Viewer', 'sprocketry-routes' ) );

		if ( array() === $plan->items ) {
			printf( '<p>%s</p></section>', esc_html__( 'GPX Viewer\'s settings exist but contain nothing that can be imported.', 'sprocketry-routes' ) );
			return;
		}

		printf( '<p>%s</p>', esc_html__( 'GPX Viewer\'s settings are still in the database. Importing them changes the settings below; GPX Viewer\'s own settings are left as they are.', 'sprocketry-routes' ) );
		printf(
			'<table class="widefat striped spr-routes-settings__import"><caption class="screen-reader-text">%1$s</caption><thead><tr><th scope="col">%2$s</th><th scope="col">%3$s</th><th scope="col">%4$s</th></tr></thead><tbody>',
			esc_html__( 'What would be imported', 'sprocketry-routes' ),
			esc_html__( 'Setting', 'sprocketry-routes' ),
			esc_html__( 'GPX Viewer', 'sprocketry-routes' ),
			esc_html__( 'Becomes', 'sprocketry-routes' )
		);

		foreach ( $plan->items as $item ) {
			printf(
				'<tr><th scope="row">%1$s</th><td>%2$s</td><td>%3$s</td></tr>',
				esc_html( $item->label ),
				esc_html( $item->old ),
				esc_html( $item->value ?? (string) $item->problem )
			);
		}

		echo '</tbody></table>';
		self::open_form( 'import' );
		submit_button( __( 'Import', 'sprocketry-routes' ), 'secondary', 'submit', false );
		echo '</form></section>';
	}

	/**
	 * Prints one row of section A.
	 *
	 * @param SiteSettings        $site    Current settings.
	 * @param Setting             $setting The setting.
	 * @param string|int|bool     $value   Its site-wide value.
	 * @param SettingsResult|null $result  Outcome of the last submission.
	 */
	private function display_row( SiteSettings $site, Setting $setting, string|int|bool $value, ?SettingsResult $result ): void {
		$id    = 'spr-routes-display-' . $setting->key;
		$state = self::state( $result, 'display', '', $setting->key, self::as_text( $value ) );
		$hint  = sprintf(
			/* translators: %s: built-in default value. */
			__( 'Built-in default: %s', 'sprocketry-routes' ),
			self::value_label( $site, $setting, $setting->default_value )
		);

		printf( '<tr><th scope="row"><label for="%1$s">%2$s</label></th><td>', esc_attr( $id ), esc_html( self::label( $setting->key ) ) );
		$this->control( $site, $setting, $id, $setting->key, $state['value'], $state['error'], false );
		printf( '<p class="description" id="%1$s-hint">%2$s</p>', esc_attr( $id ), esc_html( $hint ) );
		echo self::error( $id, $state['error'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from esc_html() values.
		echo '</td></tr>';
	}

	/**
	 * Prints the control for a display setting.
	 *
	 * @param SiteSettings $site    Current settings.
	 * @param Setting      $setting The setting.
	 * @param string       $id      Control id.
	 * @param string       $name    Field name.
	 * @param string       $value   Current text ("" in a preset means "use the site-wide setting").
	 * @param string       $error   Error message, or "".
	 * @param bool         $inherit Whether "use the site-wide setting" is offered (presets).
	 */
	private function control( SiteSettings $site, Setting $setting, string $id, string $name, string $value, string $error, bool $inherit ): void {
		$invalid = self::invalid_attributes( $id, $error, $id . '-hint' );

		if ( Setting::TYPE_COLOUR === $setting->type ) {
			printf(
				'<input type="text" id="%1$s" name="%2$s" value="%3$s" class="spr-routes-settings__colour" maxlength="7" spellcheck="false"%4$s> <input type="color" class="spr-routes-settings__swatch" aria-label="%5$s" tabindex="-1" hidden>',
				esc_attr( $id ),
				esc_attr( $name ),
				esc_attr( $value ),
				$invalid, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from esc_attr() values.
				esc_attr__( 'Colour picker', 'sprocketry-routes' )
			);
			return;
		}

		if ( Setting::TYPE_INTEGER === $setting->type ) {
			printf(
				'<input type="number" id="%1$s" name="%2$s" value="%3$s" min="%4$s" max="%5$s" step="1" class="small-text"%6$s>',
				esc_attr( $id ),
				esc_attr( $name ),
				esc_attr( $value ),
				esc_attr( (string) $setting->min ),
				esc_attr( (string) $setting->max ),
				$invalid // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from esc_attr() values.
			);
			return;
		}

		if ( Setting::TYPE_SWITCH === $setting->type && ! $inherit ) {
			printf(
				'<input type="checkbox" id="%1$s" name="%2$s" value="1"%3$s%4$s>',
				esc_attr( $id ),
				esc_attr( $name ),
				checked( 'yes', $value, false ),
				$invalid // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from esc_attr() values.
			);
			return;
		}

		$choices = Setting::TYPE_SWITCH === $setting->type ? array( 'yes', 'no' ) : $setting->choices;

		printf( '<select id="%1$s" name="%2$s"%3$s>', esc_attr( $id ), esc_attr( $name ), $invalid ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from esc_attr() values.

		if ( $inherit ) {
			printf( '<option value="">%s</option>', esc_html__( 'Use the site-wide setting', 'sprocketry-routes' ) );
		}

		foreach ( $choices as $choice ) {
			$shown = Setting::TYPE_SWITCH === $setting->type ? 'yes' === $choice : $choice;

			printf(
				'<option value="%1$s"%2$s>%3$s</option>',
				esc_attr( $choice ),
				selected( $choice, $value, false ),
				esc_html( self::value_label( $site, $setting, $shown ) )
			);
		}

		echo '</select>';
	}

	/**
	 * Prints the edit form for an added provider, or the form for adding one.
	 *
	 * @param Provider|null       $provider Provider to edit, or null to add.
	 * @param SettingsResult|null $result   Outcome of the last submission.
	 */
	private function provider_form( ?Provider $provider, ?SettingsResult $result ): void {
		$target = $provider->key ?? '';
		$prefix = 'spr-routes-provider-' . ( '' === $target ? 'new' : $target );
		$open   = null !== $result && ( $result->is_for( 'save-provider', $target ) || ( null !== $provider && $result->is_for( 'delete-provider' ) ) ) && array() !== $result->errors;

		printf(
			'<details class="spr-routes-settings__item"%1$s><summary>%2$s</summary>',
			$open ? ' open' : '',
			esc_html(
				null === $provider
					? __( 'Add a map provider', 'sprocketry-routes' )
					/* translators: %s: provider name. */
					: sprintf( __( 'Edit %s', 'sprocketry-routes' ), $provider->label )
			)
		);
		self::open_form( 'save-provider' );

		if ( null === $provider ) {
			$this->text_row( $result, 'save-provider', '', $prefix, 'key', __( 'Short name (lowercase letters, digits and hyphens; used in tiles="…")', 'sprocketry-routes' ), '', FieldRules::IDENTIFIER_MAX );
		} else {
			printf( '<input type="hidden" name="original" value="%s">', esc_attr( $provider->key ) );
		}

		$this->text_row( $result, 'save-provider', $target, $prefix, 'label', __( 'Name shown on maps', 'sprocketry-routes' ), $provider->label ?? '', FieldRules::LABEL_MAX );
		/* translators: {z}, {x}, {y} and {apikey} are tile address placeholders; keep them exactly as written. */
		$this->text_row( $result, 'save-provider', $target, $prefix, 'url', __( 'Tile address, e.g. https://tile.thunderforest.com/cycle/{z}/{x}/{y}.png?apikey={apikey}', 'sprocketry-routes' ), $provider->url ?? '', FieldRules::URL_MAX );
		$this->text_row( $result, 'save-provider', $target, $prefix, 'attribution', __( 'Attribution (plain text and links)', 'sprocketry-routes' ), $provider->attribution ?? '', FieldRules::ATTRIBUTION_MAX );
		$this->text_row(
			$result,
			'save-provider',
			$target,
			$prefix,
			'max-zoom',
			sprintf(
			/* translators: 1: smallest zoom, 2: largest zoom. */
				__( 'Maximum zoom (%1$d–%2$d)', 'sprocketry-routes' ),
				FieldRules::ZOOM_MIN,
				FieldRules::ZOOM_MAX
			),
			(string) ( $provider->max_zoom ?? FieldRules::ZOOM_DEFAULT ),
			2
		);

		$masked = $provider?->masked_key() ?? '';
		$hint   = '' === $masked
			? __( 'Optional.', 'sprocketry-routes' )
			/* translators: %s: the saved API key, masked except for its last characters. */
			: sprintf( __( 'Saved key: %s. Leave blank to keep it.', 'sprocketry-routes' ), $masked );
		$hint .= ' ' . __( 'The key is visible in the source code of every page with a map. Restrict it to your blog\'s address in the provider\'s account.', 'sprocketry-routes' );

		$this->text_row( $result, 'save-provider', $target, $prefix, 'api-key', __( 'API key', 'sprocketry-routes' ), '', FieldRules::API_KEY_MAX, $hint );

		if ( '' !== $masked ) {
			printf(
				'<p><input type="checkbox" id="%1$s-remove-api-key" name="remove-api-key" value="1"> <label for="%1$s-remove-api-key">%2$s</label></p>',
				esc_attr( $prefix ),
				esc_html__( 'Remove the saved key', 'sprocketry-routes' )
			);
		}

		submit_button( null === $provider ? __( 'Add provider', 'sprocketry-routes' ) : __( 'Save provider', 'sprocketry-routes' ), 'primary', 'submit', false );
		echo '</form>';

		if ( null !== $provider ) {
			self::open_form( 'delete-provider' );
			printf( '<input type="hidden" name="key" value="%s">', esc_attr( $provider->key ) );
			submit_button(
				/* translators: %s: provider name. */
				sprintf( __( 'Delete %s', 'sprocketry-routes' ), $provider->label ),
				'delete',
				'submit',
				false
			);
			echo '</form>';
		}

		echo '</details>';
	}

	/**
	 * Prints the edit form for a preset, or the form for adding one.
	 *
	 * @param SiteSettings        $site   Current settings.
	 * @param Preset|null         $preset Preset to edit, or null to add.
	 * @param SettingsResult|null $result Outcome of the last submission.
	 * @throws \LogicException Only if a setting key in this code is misspelt; every key used here exists.
	 */
	private function preset_form( SiteSettings $site, ?Preset $preset, ?SettingsResult $result ): void {
		$target = $preset->name ?? '';
		$prefix = 'spr-routes-preset-' . ( '' === $target ? 'new' : $target );
		$open   = null !== $result && $result->is_for( 'save-preset', $target ) && array() !== $result->errors;

		printf(
			'<details class="spr-routes-settings__item"%1$s><summary>%2$s</summary>',
			$open ? ' open' : '',
			esc_html(
				null === $preset
					? __( 'Add a preset', 'sprocketry-routes' )
					: ( '' === $preset->description
						? $preset->name
						/* translators: 1: preset name, 2: its description. */
						: sprintf( __( '%1$s — %2$s', 'sprocketry-routes' ), $preset->name, $preset->description ) )
			)
		);
		self::open_form( 'save-preset' );

		if ( null === $preset ) {
			$this->text_row( $result, 'save-preset', '', $prefix, 'name', __( 'Name (lowercase letters, digits and hyphens; used in preset="…")', 'sprocketry-routes' ), '', FieldRules::IDENTIFIER_MAX );
		} else {
			printf( '<input type="hidden" name="original" value="%s">', esc_attr( $preset->name ) );
		}

		$this->text_row( $result, 'save-preset', $target, $prefix, 'description', __( 'Description (optional)', 'sprocketry-routes' ), $preset->description ?? '', FieldRules::DESCRIPTION_MAX );

		echo '<table class="form-table" role="presentation"><tbody>';

		foreach ( $site->schema() as $key => $setting ) {
			$id    = $prefix . '-' . $key;
			$saved = isset( $preset->values[ $key ] ) ? self::as_text( $preset->values[ $key ] ) : '';
			$state = self::state( $result, 'save-preset', $target, 'values-' . $key, $saved );
			$hint  = sprintf(
				/* translators: %s: the site-wide value. */
				__( 'Leave empty to use the site-wide setting (now %s).', 'sprocketry-routes' ),
				self::value_label( $site, $setting, $site->value( $key ) )
			);

			printf( '<tr><th scope="row"><label for="%1$s">%2$s</label></th><td>', esc_attr( $id ), esc_html( self::label( $key ) ) );

			$this->control( $site, $setting, $id, 'values[' . $key . ']', $state['value'], $state['error'], true );

			if ( Setting::TYPE_COLOUR === $setting->type || Setting::TYPE_INTEGER === $setting->type ) {
				printf( '<p class="description" id="%1$s-hint">%2$s</p>', esc_attr( $id ), esc_html( $hint ) );
			} else {
				printf( '<p class="description" id="%1$s-hint">%2$s</p>', esc_attr( $id ), esc_html( sprintf( /* translators: %s: the site-wide value. */ __( 'Site-wide setting: %s.', 'sprocketry-routes' ), self::value_label( $site, $setting, $site->value( $key ) ) ) ) );
			}

			echo self::error( $id, $state['error'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from esc_html() values.
			echo '</td></tr>';
		}

		echo '</tbody></table>';
		submit_button( null === $preset ? __( 'Add preset', 'sprocketry-routes' ) : __( 'Save preset', 'sprocketry-routes' ), 'primary', 'submit', false );
		echo '</form>';

		if ( null !== $preset ) {
			self::open_form( 'delete-preset' );
			printf( '<input type="hidden" name="name" value="%s">', esc_attr( $preset->name ) );
			submit_button(
				/* translators: %s: preset name. */
				sprintf( __( 'Delete preset %s', 'sprocketry-routes' ), $preset->name ),
				'delete',
				'submit',
				false
			);
			echo '</form>';
		}

		echo '</details>';
	}

	/**
	 * Prints a labelled text field.
	 *
	 * @param SettingsResult|null $result    Outcome of the last submission.
	 * @param string              $operation Form's operation.
	 * @param string              $target    Provider or preset the form is for.
	 * @param string              $prefix    Id prefix.
	 * @param string              $field     Field name.
	 * @param string              $label     Label.
	 * @param string              $value     Saved value.
	 * @param int                 $max       Longest allowed length.
	 * @param string              $hint      Optional description.
	 */
	private function text_row( ?SettingsResult $result, string $operation, string $target, string $prefix, string $field, string $label, string $value, int $max, string $hint = '' ): void {
		$id    = $prefix . '-' . $field;
		$state = self::state( $result, $operation, $target, $field, $value );

		printf(
			'<p><label for="%1$s">%2$s</label><br><input type="text" id="%1$s" name="%3$s" value="%4$s" maxlength="%5$s" class="large-text" spellcheck="false"%6$s%7$s></p>',
			esc_attr( $id ),
			esc_html( $label ),
			esc_attr( $field ),
			esc_attr( $state['value'] ),
			esc_attr( (string) $max ),
			'api-key' === $field ? ' autocomplete="off"' : '',
			self::invalid_attributes( $id, $state['error'], '' === $hint ? '' : $id . '-hint' ) // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from esc_attr() values.
		);

		if ( '' !== $hint ) {
			printf( '<p class="description" id="%1$s-hint">%2$s</p>', esc_attr( $id ), esc_html( $hint ) );
		}

		echo self::error( $id, $state['error'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from esc_html() values.
	}

	/**
	 * Opens a section with a heading.
	 *
	 * @param string $name    Section name.
	 * @param string $heading Heading text.
	 */
	private static function open_section( string $name, string $heading ): void {
		printf(
			'<section class="spr-routes-admin__section" id="spr-routes-%1$s" aria-labelledby="spr-routes-%1$s-heading"><h2 id="spr-routes-%1$s-heading">%2$s</h2>',
			esc_attr( $name ),
			esc_html( $heading )
		);
	}

	/**
	 * The text and error to show for a field after the last submission.
	 *
	 * @param SettingsResult|null $result    Outcome of the last submission.
	 * @param string              $operation Form's operation.
	 * @param string              $target    Provider or preset the form is for.
	 * @param string              $field     Field name (as in the result).
	 * @param string              $saved     The saved value as text.
	 * @return array{value: string, error: string}
	 */
	private static function state( ?SettingsResult $result, string $operation, string $target, string $field, string $saved ): array {
		if ( null === $result || ! $result->is_for( $operation, $target ) || ! isset( $result->errors[ $field ] ) ) {
			return array(
				'value' => $saved,
				'error' => '',
			);
		}

		return array(
			'value' => $result->rejected[ $field ] ?? $saved,
			'error' => $result->errors[ $field ],
		);
	}

	/**
	 * Attributes linking a control to its hint and error.
	 *
	 * @param string $id    Control id.
	 * @param string $error Error message, or "".
	 * @param string $hint  Hint element id, or "".
	 * @return string Escaped attributes.
	 */
	private static function invalid_attributes( string $id, string $error, string $hint = '' ): string {
		$described = array_filter( array( $hint, '' === $error ? '' : $id . '-error' ), static fn ( string $part ): bool => '' !== $part );
		$html      = array() === $described ? '' : ' aria-describedby="' . esc_attr( implode( ' ', $described ) ) . '"';

		return '' === $error ? $html : $html . ' aria-invalid="true"';
	}

	/**
	 * The error message element for a control.
	 *
	 * @param string $id    Control id.
	 * @param string $error Error message, or "".
	 * @return string Escaped HTML, or "".
	 */
	private static function error( string $id, string $error ): string {
		return '' === $error ? '' : '<p class="spr-routes-settings__error" id="' . esc_attr( $id ) . '-error">' . esc_html( $error ) . '</p>';
	}

	/**
	 * A setting value as form text.
	 *
	 * @param string|int|bool $value Value.
	 * @return string
	 */
	private static function as_text( string|int|bool $value ): string {
		return is_bool( $value ) ? ( $value ? 'yes' : 'no' ) : (string) $value;
	}

	/**
	 * Human name of a display setting.
	 *
	 * @param string $key Setting key.
	 * @return string
	 */
	private static function label( string $key ): string {
		return match ( $key ) {
			'color'              => __( 'Track colour', 'sprocketry-routes' ),
			'width'              => __( 'Track width (px)', 'sprocketry-routes' ),
			'map-height'         => __( 'Map height (px)', 'sprocketry-routes' ),
			'tiles'              => __( 'Default map provider', 'sprocketry-routes' ),
			'distance-unit'      => __( 'Distance unit', 'sprocketry-routes' ),
			'elevation-unit'     => __( 'Elevation unit', 'sprocketry-routes' ),
			'min-elevation-span' => __( 'Smallest elevation range on the chart', 'sprocketry-routes' ),
			'chart'              => __( 'Show the elevation chart', 'sprocketry-routes' ),
			'stats'              => __( 'Show the statistics', 'sprocketry-routes' ),
			'download'           => __( 'Show the download button', 'sprocketry-routes' ),
			'markers'            => __( 'Marker style', 'sprocketry-routes' ),
			'scroll'             => __( 'Scrolling over maps', 'sprocketry-routes' ),
			'gradient'           => __( 'Start with gradient colours shown on charts', 'sprocketry-routes' ),
			'gradient-track'     => __( 'Colour the track on the map by gradient', 'sprocketry-routes' ),
			'distance-markers'   => __( 'Show distance markers on the track', 'sprocketry-routes' ),
			'arrows'             => __( 'Show direction arrows on the track', 'sprocketry-routes' ),
			'unit-switch'        => __( 'Show the km / mi button on maps', 'sprocketry-routes' ),
			default              => $key,
		};
	}

	/**
	 * Human name of a setting's value.
	 *
	 * @param SiteSettings    $site    Current settings (for provider names).
	 * @param Setting         $setting The setting.
	 * @param string|int|bool $value   Value.
	 * @return string
	 */
	private static function value_label( SiteSettings $site, Setting $setting, string|int|bool $value ): string {
		if ( is_bool( $value ) ) {
			return $value ? __( 'Yes', 'sprocketry-routes' ) : __( 'No', 'sprocketry-routes' );
		}

		$text = (string) $value;

		return match ( $setting->key . ':' . $text ) {
			'distance-unit:km' => __( 'Kilometres', 'sprocketry-routes' ),
			'distance-unit:mi' => __( 'Miles', 'sprocketry-routes' ),
			'elevation-unit:m' => __( 'Metres', 'sprocketry-routes' ),
			'elevation-unit:ft' => __( 'Feet', 'sprocketry-routes' ),
			'markers:dots'     => __( 'Dots', 'sprocketry-routes' ),
			'markers:pins'     => __( 'Pins', 'sprocketry-routes' ),
			'scroll:modifier'  => __( 'Ctrl + scroll to zoom, two fingers to move (recommended)', 'sprocketry-routes' ),
			'scroll:direct'    => __( 'Scroll wheel zooms, one finger moves', 'sprocketry-routes' ),
			default            => 'tiles' === $setting->key ? ( $site->provider( $text )->label ?? $text ) : $text,
		};
	}
}
