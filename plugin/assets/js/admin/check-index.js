/**
 * Entry point of the shortcode check page module.
 *
 * @module admin/check-index
 */

import { initCheckPage } from './check-page.js';

const root = document.querySelector( '.spr-routes-check' );

if ( root ) {
	void initCheckPage( root );
}
