/**
 * Entry point of the settings page module.
 *
 * @module admin/settings-index
 */

import { initSettingsPage } from './settings-page.js';

const root = document.querySelector( '.spr-routes-settings' );

if ( root ) {
	initSettingsPage( root );
}
