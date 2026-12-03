<?php
/**
 * Applies the settings page's forms to the site-wide settings.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Admin;

use Sprocketry\Routes\Settings\FieldRules;
use Sprocketry\Routes\Settings\GpxViewerImport;
use Sprocketry\Routes\Settings\Preset;
use Sprocketry\Routes\Settings\Setting;
use Sprocketry\Routes\Settings\SiteSettings;
use Sprocketry\Routes\Tiles\Provider;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * One method per settings page form (settings release design note, section 2).
 *
 * Every method takes the current settings and the submitted fields, and
 * returns what to save and what to report. Nothing here touches WordPress
 * storage or the request, so every rule is unit-tested directly.
 *
 * Rules applied throughout:
 * - every field is checked against its declared rule; nothing is corrected silently;
 * - invalid fields are rejected one by one and keep their previous value;
 * - where fields only make sense together (a new provider, the provider
 *   table), any error means nothing changes;
 * - removing something that posts or presets use asks for confirmation first.
 */
final class SettingsEditor {

	/**
	 * Creates an editor.
	 *
	 * @param UsageScanner $usage Finds posts that name a provider or preset.
	 */
	public function __construct(
		private readonly UsageScanner $usage
	) {}

	/**
	 * Section A: the map display defaults.
	 *
	 * @param SiteSettings         $site   Current settings.
	 * @param array<string, mixed> $posted Submitted fields, named by setting key.
	 * @return EditOutcome
	 */
	public function display( SiteSettings $site, array $posted ): EditOutcome {
		$display = $site->display;
		$errors  = array();

		foreach ( $site->schema() as $key => $setting ) {
			$raw = $posted[ $key ] ?? null;

			if ( Setting::TYPE_SWITCH === $setting->type ) {
				// A tick box sends "1" when ticked and nothing when not.
				$value = null === $raw ? false : ( '1' === $raw ? true : null );
			} else {
				$value = is_string( $raw ) ? $setting->normalise( $raw ) : null;
			}

			if ( null === $value ) {
				$errors[ $key ] = self::not_saved( $setting->allowed_values() );
				continue;
			}

			$display[ $key ] = $value;
		}

		return new EditOutcome( $site->with_display( $display ), $errors, __( 'Map display defaults saved.', 'sprocketry-routes' ) );
	}

	/**
	 * Section A: Restore built-in defaults.
	 *
	 * @param SiteSettings $site Current settings.
	 * @return EditOutcome
	 */
	public function restore_display( SiteSettings $site ): EditOutcome {
		return new EditOutcome( $site->with_display( array() ), array(), __( 'The map display defaults are back to the built-in ones.', 'sprocketry-routes' ) );
	}

	/**
	 * Section B: the point reduction defaults.
	 *
	 * @param SiteSettings         $site   Current settings.
	 * @param array<string, mixed> $posted Submitted fields: lateral, elevation.
	 * @return EditOutcome
	 */
	public function tolerances( SiteSettings $site, array $posted ): EditOutcome {
		$errors  = array();
		$values  = array(
			'lateral'   => $site->lateral,
			'elevation' => $site->elevation,
		);
		$allowed = FieldRules::tolerance_allowed();

		foreach ( array_keys( $values ) as $field ) {
			$value = FieldRules::tolerance( is_string( $posted[ $field ] ?? null ) ? $posted[ $field ] : null );

			if ( null === $value ) {
				$errors[ $field ] = self::not_saved( $allowed );
				continue;
			}

			$values[ $field ] = $value;
		}

		return new EditOutcome( $site->with_tolerances( $values['lateral'], $values['elevation'] ), $errors, __( 'Point reduction defaults saved.', 'sprocketry-routes' ) );
	}

	/**
	 * Section C: the provider table (which providers are enabled, and the default).
	 *
	 * @param SiteSettings         $site      Current settings.
	 * @param array<string, mixed> $posted    Submitted fields: enabled[key] = "1", default = key.
	 * @param bool                 $confirmed Whether the administrator has confirmed disabling providers in use.
	 * @return EditOutcome
	 */
	public function providers( SiteSettings $site, array $posted, bool $confirmed ): EditOutcome {
		$ticked    = is_array( $posted['enabled'] ?? null ) ? $posted['enabled'] : array();
		$default   = is_string( $posted['default'] ?? null ) ? $posted['default'] : '';
		$providers = array();
		$disabled  = array();

		foreach ( $site->providers as $provider ) {
			$enabled     = '1' === ( $ticked[ $provider->key ] ?? null );
			$providers[] = $provider->with_enabled( $enabled );

			if ( $provider->enabled && ! $enabled ) {
				$disabled[] = $provider->key;
			}
		}

		$enabled_keys = array_map( static fn ( Provider $provider ): string => $provider->key, array_filter( $providers, static fn ( Provider $provider ): bool => $provider->enabled ) );

		if ( array() === $enabled_keys ) {
			return EditOutcome::rejected( array( 'enabled' => __( 'Not saved: at least one map provider must stay enabled.', 'sprocketry-routes' ) ) );
		}

		if ( ! in_array( $default, $enabled_keys, true ) ) {
			return EditOutcome::rejected( array( 'default' => __( 'Not saved: the default map provider must be one of the enabled providers.', 'sprocketry-routes' ) ) );
		}

		$confirm = $this->confirmation(
			$site,
			'tiles',
			$disabled,
			__( 'Disabling these providers changes the maps in the posts below, which will use the default provider instead. Presets that use them will use the site-wide provider.', 'sprocketry-routes' )
		);

		if ( null !== $confirm && ! $confirmed ) {
			return new EditOutcome( null, array(), '', $confirm );
		}

		$changed = $site->with_providers( $providers )->with_presets( self::without_tiles( $site->presets, $disabled ) );
		$display = array( 'tiles' => $default ) + $site->display;

		return new EditOutcome( $changed->with_display( $display ), array(), __( 'Map providers saved.', 'sprocketry-routes' ) );
	}

	/**
	 * Section C: adds a provider, or edits one that was added.
	 *
	 * @param SiteSettings         $site   Current settings.
	 * @param array<string, mixed> $posted Submitted fields: original (when editing), key, label, url, attribution, max-zoom, api-key, remove-api-key.
	 * @return EditOutcome
	 */
	public function save_provider( SiteSettings $site, array $posted ): EditOutcome {
		$original = self::text( $posted, 'original' );
		$existing = '' === $original ? null : $site->provider( $original );

		if ( '' !== $original && ( null === $existing || $existing->builtin ) ) {
			return EditOutcome::rejected( array( 'key' => __( 'Not saved: this provider no longer exists, or cannot be edited.', 'sprocketry-routes' ) ) );
		}

		$label       = self::text( $posted, 'label' );
		$url         = self::text( $posted, 'url' );
		$attribution = self::text( $posted, 'attribution' );
		$max_zoom    = FieldRules::integer( self::text( $posted, 'max-zoom' ), FieldRules::ZOOM_MIN, FieldRules::ZOOM_MAX );
		$api_key     = self::text( $posted, 'api-key' );
		$errors      = array_filter(
			array(
				'label'       => FieldRules::text_problem( $label, FieldRules::LABEL_MAX, true ),
				'url'         => FieldRules::tile_url_problem( $url ),
				'attribution' => FieldRules::attribution_problem( $attribution ),
				'max-zoom'    => null === $max_zoom ? sprintf(
					/* translators: 1: smallest zoom, 2: largest zoom. */
					__( 'Enter a whole number from %1$d to %2$d.', 'sprocketry-routes' ),
					FieldRules::ZOOM_MIN,
					FieldRules::ZOOM_MAX
				) : null,
				'api-key'     => FieldRules::api_key_problem( $api_key ),
			),
			static fn ( ?string $error ): bool => null !== $error
		);

		if ( null === $existing ) {
			// A new provider is added only when every field is valid.
			$key     = self::text( $posted, 'key' );
			$problem = FieldRules::identifier_problem( $key )
				?? ( null !== $site->provider( $key ) ? __( 'A provider with this short name already exists.', 'sprocketry-routes' ) : null );

			if ( null !== $problem ) {
				$errors = array( 'key' => $problem ) + $errors;
			}

			// The second test only tells static analysis that a valid zoom exists here.
			if ( array() !== $errors || null === $max_zoom ) {
				return EditOutcome::rejected( $errors );
			}

			$provider = new Provider( $key, $label, $url, $attribution, $max_zoom, $api_key, true, false );
		} else {
			// Editing: each invalid field keeps its previous value, and a blank key field keeps the saved key.
			$saved_key = '' === $api_key || isset( $errors['api-key'] ) ? $existing->api_key : $api_key;
			$remove    = '1' === ( $posted['remove-api-key'] ?? null );
			$provider  = new Provider(
				$existing->key,
				isset( $errors['label'] ) ? $existing->label : $label,
				isset( $errors['url'] ) ? $existing->url : $url,
				isset( $errors['attribution'] ) ? $existing->attribution : $attribution,
				$max_zoom ?? $existing->max_zoom,
				$remove ? '' : $saved_key,
				$existing->enabled,
				false
			);
		}

		$consistency = self::key_problem( $provider );

		if ( null !== $consistency ) {
			return EditOutcome::rejected( array( 'api-key' => $consistency ) + $errors );
		}

		$providers = array();

		foreach ( $site->providers as $current ) {
			$providers[] = $current->key === $provider->key ? $provider : $current;
		}

		if ( null === $existing ) {
			$providers[] = $provider;
		}

		return new EditOutcome(
			$site->with_providers( $providers ),
			$errors,
			sprintf(
				/* translators: %s: provider name. */
				__( 'Map provider "%s" saved.', 'sprocketry-routes' ),
				$provider->label
			)
		);
	}

	/**
	 * Section C: deletes a provider that was added.
	 *
	 * @param SiteSettings         $site      Current settings.
	 * @param array<string, mixed> $posted    Submitted fields: key.
	 * @param bool                 $confirmed Whether the administrator has confirmed deleting a provider in use.
	 * @return EditOutcome
	 * @throws \LogicException Only if a setting key in this code is misspelt; every key used here exists.
	 */
	public function delete_provider( SiteSettings $site, array $posted, bool $confirmed ): EditOutcome {
		$provider = $site->provider( self::text( $posted, 'key' ) );

		if ( null === $provider || $provider->builtin ) {
			return EditOutcome::rejected( array( 'key' => __( 'Not deleted: this provider no longer exists, or is built in.', 'sprocketry-routes' ) ) );
		}

		if ( $site->value( 'tiles' ) === $provider->key ) {
			return EditOutcome::rejected( array( 'key' => __( 'Not deleted: this is the default map provider. Choose another default first.', 'sprocketry-routes' ) ) );
		}

		$remaining = array_values( array_filter( $site->providers, static fn ( Provider $other ): bool => $other->key !== $provider->key ) );

		if ( array() === array_filter( $remaining, static fn ( Provider $other ): bool => $other->enabled ) ) {
			return EditOutcome::rejected( array( 'key' => __( 'Not deleted: at least one map provider must stay enabled.', 'sprocketry-routes' ) ) );
		}

		$confirm = $this->confirmation(
			$site,
			'tiles',
			array( $provider->key ),
			__( 'Deleting this provider changes the maps in the posts below, which will use the default provider instead. Presets that use it will use the site-wide provider.', 'sprocketry-routes' )
		);

		if ( null !== $confirm && ! $confirmed ) {
			return new EditOutcome( null, array(), '', $confirm );
		}

		return new EditOutcome(
			$site->with_providers( $remaining )->with_presets( self::without_tiles( $site->presets, array( $provider->key ) ) ),
			array(),
			sprintf(
				/* translators: %s: provider name. */
				__( 'Map provider "%s" deleted.', 'sprocketry-routes' ),
				$provider->label
			)
		);
	}

	/**
	 * Section D: adds or edits a preset.
	 *
	 * @param SiteSettings         $site   Current settings.
	 * @param array<string, mixed> $posted Submitted fields: original (when editing), name, description, values[setting key] ("" = use the site-wide setting).
	 * @return EditOutcome
	 */
	public function save_preset( SiteSettings $site, array $posted ): EditOutcome {
		$original = self::text( $posted, 'original' );
		$existing = '' === $original ? null : ( $site->presets[ $original ] ?? null );

		if ( '' !== $original && null === $existing ) {
			return EditOutcome::rejected( array( 'name' => __( 'Not saved: this preset no longer exists.', 'sprocketry-routes' ) ) );
		}

		$name = $existing->name ?? self::text( $posted, 'name' );

		if ( null === $existing ) {
			$problem = FieldRules::identifier_problem( $name )
				?? ( isset( $site->presets[ $name ] ) ? __( 'A preset with this name already exists.', 'sprocketry-routes' ) : null );

			if ( null !== $problem ) {
				return EditOutcome::rejected( array( 'name' => $problem ) );
			}
		}

		$errors      = array();
		$description = self::text( $posted, 'description' );
		$problem     = FieldRules::text_problem( $description, FieldRules::DESCRIPTION_MAX, false );

		if ( null !== $problem ) {
			$errors['description'] = $problem;
			$description           = $existing->description ?? '';
		}

		$raw_values = is_array( $posted['values'] ?? null ) ? $posted['values'] : array();
		$values     = array();

		foreach ( $site->schema() as $key => $setting ) {
			$raw = $raw_values[ $key ] ?? '';

			if ( '' === $raw ) {
				continue;
			}

			$value = is_string( $raw ) ? $setting->normalise( $raw ) : null;

			if ( null === $value ) {
				$errors[ 'values-' . $key ] = self::not_saved( $setting->allowed_values() );

				if ( isset( $existing->values[ $key ] ) ) {
					$values[ $key ] = $existing->values[ $key ];
				}
				continue;
			}

			$values[ $key ] = $value;
		}

		$presets          = $site->presets;
		$presets[ $name ] = new Preset( $name, $description, $values );
		ksort( $presets );

		return new EditOutcome(
			$site->with_presets( $presets ),
			$errors,
			sprintf(
				/* translators: %s: preset name. */
				__( 'Preset "%s" saved.', 'sprocketry-routes' ),
				$name
			)
		);
	}

	/**
	 * Section D: deletes a preset.
	 *
	 * @param SiteSettings         $site      Current settings.
	 * @param array<string, mixed> $posted    Submitted fields: name.
	 * @param bool                 $confirmed Whether the administrator has confirmed deleting a preset in use.
	 * @return EditOutcome
	 */
	public function delete_preset( SiteSettings $site, array $posted, bool $confirmed ): EditOutcome {
		$name = self::text( $posted, 'name' );

		if ( ! isset( $site->presets[ $name ] ) ) {
			return EditOutcome::rejected( array( 'name' => __( 'Not deleted: this preset no longer exists.', 'sprocketry-routes' ) ) );
		}

		$posts = $this->usage->posts_using( 'preset', $name );

		if ( array() !== $posts && ! $confirmed ) {
			return new EditOutcome(
				null,
				array(),
				'',
				new Confirmation( __( 'Deleting this preset changes the maps in the posts below, which will use the site-wide settings instead.', 'sprocketry-routes' ), $posts, array() )
			);
		}

		$presets = $site->presets;
		unset( $presets[ $name ] );

		return new EditOutcome(
			$site->with_presets( $presets ),
			array(),
			sprintf(
				/* translators: %s: preset name. */
				__( 'Preset "%s" deleted.', 'sprocketry-routes' ),
				$name
			)
		);
	}

	/**
	 * Section E: imports GPX Viewer's settings.
	 *
	 * @param SiteSettings $site Current settings.
	 * @param mixed        $old  Value of GPX Viewer's option.
	 * @return EditOutcome
	 */
	public function import( SiteSettings $site, mixed $old ): EditOutcome {
		$plan = GpxViewerImport::plan( $old, $site );

		if ( array() === $plan->items ) {
			return EditOutcome::rejected( array( 'import' => __( 'Nothing imported: GPX Viewer\'s settings were not found.', 'sprocketry-routes' ) ) );
		}

		$errors = array();

		foreach ( $plan->items as $index => $item ) {
			if ( null !== $item->problem ) {
				$errors[ 'import-' . $index ] = sprintf(
					/* translators: 1: setting name, 2: GPX Viewer's value, 3: why it was skipped. */
					__( '%1$s ("%2$s"): %3$s', 'sprocketry-routes' ),
					$item->label,
					$item->old,
					$item->problem
				);
			}
		}

		return new EditOutcome( $plan->result, $errors, __( 'GPX Viewer\'s settings imported. GPX Viewer\'s own settings were not changed.', 'sprocketry-routes' ) );
	}

	/**
	 * Asks for confirmation if posts or presets name any of the given values.
	 *
	 * @param SiteSettings $site      Current settings.
	 * @param string       $attribute Attribute and setting key ("tiles").
	 * @param list<string> $removed   Values being removed.
	 * @param string       $message   What will happen.
	 * @return Confirmation|null Null when nothing uses them.
	 */
	private function confirmation( SiteSettings $site, string $attribute, array $removed, string $message ): ?Confirmation {
		$posts   = array();
		$presets = array();

		foreach ( $removed as $value ) {
			foreach ( $this->usage->posts_using( $attribute, $value ) as $post ) {
				$posts[ $post['id'] ] = $post;
			}

			foreach ( $site->presets as $preset ) {
				if ( ( $preset->values[ $attribute ] ?? null ) === $value ) {
					$presets[] = $preset->name;
				}
			}
		}

		return array() === $posts && array() === $presets ? null : new Confirmation( $message, array_values( $posts ), $presets );
	}

	/**
	 * Presets with any provider in a list removed from their values.
	 *
	 * @param array<string, Preset> $presets Presets.
	 * @param list<string>          $keys    Provider keys being disabled or deleted.
	 * @return array<string, Preset>
	 */
	private static function without_tiles( array $presets, array $keys ): array {
		foreach ( $presets as $name => $preset ) {
			if ( in_array( $preset->values['tiles'] ?? null, $keys, true ) ) {
				$values = $preset->values;
				unset( $values['tiles'] );
				$presets[ $name ] = new Preset( $preset->name, $preset->description, $values );
			}
		}

		return $presets;
	}

	/**
	 * Checks that a provider's address and API key agree.
	 *
	 * @param Provider $provider Provider as it would be saved.
	 * @return string|null Message, or null if consistent.
	 */
	private static function key_problem( Provider $provider ): ?string {
		$uses_key = str_contains( $provider->url, '{apikey}' );

		if ( $uses_key && '' === $provider->api_key ) {
			/* translators: {z}, {x}, {y}, {s}, {r} and {apikey} are tile address placeholders; keep them exactly as written. */
			return __( 'Not saved: the tile address contains {apikey}, so an API key is required.', 'sprocketry-routes' );
		}

		if ( ! $uses_key && '' !== $provider->api_key ) {
			/* translators: {z}, {x}, {y}, {s}, {r} and {apikey} are tile address placeholders; keep them exactly as written. */
			return __( 'Not saved: there is an API key but the tile address has no {apikey} placeholder, so the key would never be used.', 'sprocketry-routes' );
		}

		return null;
	}

	/**
	 * Reads a submitted text field.
	 *
	 * @param array<string, mixed> $posted Submitted fields.
	 * @param string               $field  Field name.
	 * @return string The value, or an empty string if absent or not text.
	 */
	private static function text( array $posted, string $field ): string {
		$value = $posted[ $field ] ?? '';

		return is_string( $value ) ? $value : '';
	}

	/**
	 * The message for a rejected field.
	 *
	 * @param string $allowed Description of acceptable values.
	 * @return string
	 */
	private static function not_saved( string $allowed ): string {
		return sprintf(
			/* translators: %s: description of acceptable values, e.g. "a whole number from 1 to 20". */
			__( 'Not saved: enter %s. The previous value is kept.', 'sprocketry-routes' ),
			$allowed
		);
	}
}
