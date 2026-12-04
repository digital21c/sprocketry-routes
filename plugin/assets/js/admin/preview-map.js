/**
 * Leaflet map for the upload preview: the original track as a thin grey line
 * with the reduced track over it in the track colour.
 *
 * Thin Leaflet glue (the global `L`), tested end to end rather than in unit
 * tests (see vitest.config.js).
 *
 * @module admin/preview-map
 */

import { DEFAULT_TRACK_COLOUR } from '../lib/config.js';

/** @typedef {import('../lib/gpx.js').Track} Track */
/** @typedef {import('../lib/config.js').TileProvider} TileProvider */

/**
 * The preview map as seen by the upload page.
 *
 * @typedef {Object} PreviewMap
 * @property {(original: Track, reduced: Track) => void} show Draws both tracks and fits them in view.
 */

/**
 * A colour from the page's custom properties (admin.css), so the preview
 * takes its colours from the style sheet like the rest of the page (code
 * review CR-10).
 *
 * @param {HTMLElement} host     Element inside the page.
 * @param {string}      property Custom property name.
 * @param {string}      fallback Colour if the property is not set.
 * @return {string} The colour.
 */
function colour( host, property, fallback ) {
	return (
		getComputedStyle( host ).getPropertyValue( property ).trim() || fallback
	);
}

/**
 * Creates the preview map.
 *
 * @param {HTMLElement}  host     Element to draw into.
 * @param {TileProvider} provider Tile provider.
 * @return {PreviewMap} The map.
 */
export function createPreviewMap( host, provider ) {
	const map = L.map( host, { scrollWheelZoom: false } );
	const layers = L.layerGroup().addTo( map );

	L.tileLayer( provider.url, {
		attribution: provider.attribution,
		maxZoom: provider.maxZoom,
		subdomains: 'abc',
	} ).addTo( map );

	/**
	 * Converts a track's segments to Leaflet coordinates.
	 *
	 * @param {Track} track Track.
	 * @return {L.LatLng[][]} One list per segment.
	 */
	const lines = ( track ) =>
		track.segments.map( ( segment ) =>
			segment.map( ( point ) => L.latLng( point.lat, point.lon ) )
		);

	return {
		show: ( original, reduced ) => {
			// The preview may have been hidden when the map was created.
			map.invalidateSize();
			layers.clearLayers();

			const before = lines( original );

			L.polyline( before, {
				color: colour( host, '--spr-routes-muted', '#50575e' ),
				weight: 2,
				interactive: false,
				className: 'spr-routes-preview__original',
			} ).addTo( layers );
			L.polyline( lines( reduced ), {
				color: colour(
					host,
					'--spr-routes-track-color',
					DEFAULT_TRACK_COLOUR
				),
				weight: 4,
				opacity: 0.8,
				interactive: false,
				className: 'spr-routes-preview__reduced',
			} ).addTo( layers );

			map.fitBounds( L.latLngBounds( before.flat() ), {
				padding: [ 16, 16 ],
			} );
		},
	};
}
