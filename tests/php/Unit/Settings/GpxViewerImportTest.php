<?php
/**
 * Tests for importing GPX Viewer's settings.
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit\Settings;

use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\Attributes\UsesClass;
use Sprocketry\Routes\Settings\Labels;
use Sprocketry\Routes\Settings\FieldRules;
use Sprocketry\Routes\Settings\GpxViewerImport;
use Sprocketry\Routes\Settings\ImportItem;
use Sprocketry\Routes\Settings\ImportPlan;
use Sprocketry\Routes\Settings\Schema;
use Sprocketry\Routes\Settings\Setting;
use Sprocketry\Routes\Settings\SiteSettings;
use Sprocketry\Routes\Tests\Unit\TestCase;
use Sprocketry\Routes\Tiles\Provider;
use Sprocketry\Routes\Tiles\Providers;

/**
 * The plan lists every value found, imports only valid ones and skips the
 * rest with a reason (settings release criteria 18 and 19).
 */
#[CoversClass( GpxViewerImport::class )]
#[CoversClass( ImportItem::class )]
#[CoversClass( ImportPlan::class )]
#[UsesClass( Labels::class )]
#[UsesClass( FieldRules::class )]
#[UsesClass( Schema::class )]
#[UsesClass( Setting::class )]
#[UsesClass( SiteSettings::class )]
#[UsesClass( Provider::class )]
#[UsesClass( Providers::class )]
final class GpxViewerImportTest extends TestCase {

	/**
	 * GPX Viewer's values as it stored them (all text) become the new settings.
	 */
	#[Test]
	public function valid_values_are_imported(): void {
		$plan = GpxViewerImport::plan(
			array(
				'map_type'          => 'otm',
				'def_pos_lat'       => '23.5',
				'distance_unit'     => 'mi',
				'height_unit'       => 'ft',
				'step_min'          => '50',
				'min_xy_derivation' => '10',
				'min_el_derivation' => '2.25',
			),
			SiteSettings::defaults()
		);

		self::assertSame(
			array(
				'tiles'              => 'opentopomap',
				'distance-unit'      => 'mi',
				'elevation-unit'     => 'ft',
				'min-elevation-span' => 50,
			),
			$plan->result->display
		);
		self::assertSame( 10.0, $plan->result->lateral );
		self::assertSame( 2.25, $plan->result->elevation );
		self::assertCount( 6, $plan->items, 'Map position is not imported (decision Q2).' );

		$first = self::at( $plan->items, 0 );
		self::assertSame( 'Default map provider', $first->label );
		self::assertSame( 'otm', $first->old );
		self::assertSame( 'opentopomap', $first->value );
		self::assertNull( $first->problem );
		// Shown as stored (code review CR-34): it used to read "2.3".
		self::assertSame( '2.25', self::at( $plan->items, 5 )->value );
		self::assertSame( '10', self::at( $plan->items, 4 )->value );
	}

	/**
	 * Invalid values are skipped with a reason, and the current settings stay (criterion 19).
	 */
	#[Test]
	public function invalid_values_are_skipped_and_listed(): void {
		$current = SiteSettings::defaults()->with_display( array( 'width' => 7 ) )->with_tolerances( 6.0, 3.0 );
		$plan    = GpxViewerImport::plan(
			array(
				'map_type'          => 'google',
				'distance_unit'     => 'kilometer',
				'height_unit'       => array( 'm' ),
				'step_min'          => '<script>',
				'min_xy_derivation' => '0',
				'min_el_derivation' => '99',
			),
			$current
		);

		self::assertSame( array( 'width' => 7 ), $plan->result->display );
		self::assertSame( 6.0, $plan->result->lateral );
		self::assertSame( 3.0, $plan->result->elevation );

		foreach ( $plan->items as $item ) {
			self::assertNull( $item->value );
			self::assertStringStartsWith( 'Skipped: expected ', (string) $item->problem );
		}

		self::assertSame( '?', self::at( $plan->items, 2 )->old, 'A non-text value is shown as "?".' );
		self::assertStringContainsString( 'one of: km, mi', (string) self::at( $plan->items, 1 )->problem );
	}

	/**
	 * A provider that is disabled here is not imported as the default.
	 */
	#[Test]
	public function a_disabled_provider_is_not_imported(): void {
		$site = SiteSettings::defaults()->with_providers( Providers::builtins( array( 'opentopomap' => false ) ) );
		$plan = GpxViewerImport::plan( array( 'map_type' => 'otm' ), $site );

		self::assertNull( self::at( $plan->items, 0 )->value );
		self::assertSame( array(), $plan->result->display );
	}

	/**
	 * A damaged or empty option gives an empty plan.
	 */
	#[Test]
	public function a_damaged_option_gives_an_empty_plan(): void {
		self::assertSame( array(), GpxViewerImport::plan( 'x', SiteSettings::defaults() )->items );
		self::assertSame( array(), GpxViewerImport::plan( array( 'other' => 1 ), SiteSettings::defaults() )->items );
	}
}
