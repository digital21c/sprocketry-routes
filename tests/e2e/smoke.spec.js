/**
 * Smoke tests: the plugin installs, activates and loads cleanly in WordPress,
 * and its PHP files cannot be run directly from the web.
 */

import { expect, test } from './helpers/fixtures.js';

import { expectNoPhpErrors, logInAsAdmin } from './helpers/wordpress.js';

const PLUGIN_URL = '/wp-content/plugins/sprocketry-routes';

test.describe( 'plugin installation', () => {
	test( 'the plugin is active and shows its version', async ( { page } ) => {
		await logInAsAdmin( page );
		await page.goto( '/wp-admin/plugins.php' );

		const row = page.locator( 'tr[data-slug="sprocketry-routes"]' );

		await expect( row ).toHaveClass( /\bactive\b/ );
		await expect( row ).toContainText( 'Version 0.10.1' );
		await expectNoPhpErrors( page );
	} );

	test( 'visitors see the site without PHP errors', async ( { page } ) => {
		const response = await page.goto( '/' );

		expect( response?.status() ).toBe( 200 );
		await expectNoPhpErrors( page );
	} );
} );

test.describe( 'direct access to plugin files', () => {
	for ( const file of [
		'sprocketry-routes.php',
		'uninstall.php',
		'src/Plugin.php',
		'src/Autoloader.php',
	] ) {
		test( `${ file } produces no output when requested directly`, async ( {
			request,
		} ) => {
			const response = await request.get( `${ PLUGIN_URL }/${ file }` );

			expect( await response.text() ).toBe( '' );
		} );
	}

	test( 'folders do not list their files', async ( { request } ) => {
		for ( const folder of [ '', 'src/', 'assets/', 'languages/' ] ) {
			const response = await request.get( `${ PLUGIN_URL }/${ folder }` );

			expect( await response.text() ).toBe( '' );
		}
	} );
} );
