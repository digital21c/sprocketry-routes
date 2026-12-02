/**
 * Leaflet map for the upload preview: the original track as a thin grey line
 * with the reduced track over it in the track colour.
 *
 * Thin Leaflet glue (the global `L`), tested end to end rather than in unit
 * tests (see vitest.config.js).
 *
 * @module admin/preview-map
 */

/** @typedef {import('../lib/gpx.js').Track} Track */
/** @typedef {import('../lib/config.js').TileProvider} TileProvider */

/**
 * The preview map as seen by the upload page.
 *
 * @typedef {Object} PreviewMap
 * @property {(original: Track, reduced: Track) => void} show Draws both tracks and fits them in view.
 */

/** Colour of the reduced track; matches the viewer's default. */
const REDUCED_COLOR = '#00ff00';

/** Colour of the original track underneath. */
const ORIGINAL_COLOR = '#50575e';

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
				color: ORIGINAL_COLOR,
				weight: 2,
				interactive: false,
				className: 'spr-routes-preview__original',
			} ).addTo( layers );
			L.polyline( lines( reduced ), {
				color: REDUCED_COLOR,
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
