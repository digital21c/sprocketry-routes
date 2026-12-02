/**
 * Leaflet map for one viewer: track, markers, controls, scroll handling and
 * the position dot linked to the chart.
 *
 * This is the only module that talks to Leaflet (the global `L` from the
 * vendored leaflet.js). It is thin glue, tested end to end rather than in
 * unit tests (see vitest.config.js).
 *
 * @module viewer/map
 */

/** @typedef {import('../lib/profile.js').Profile} Profile */
/** @typedef {import('../lib/gpx.js').Track} Track */
/** @typedef {import('../lib/config.js').ViewerConfig} ViewerConfig */

/** How long the scroll hint stays visible, in milliseconds. */
const HINT_MS = 1500;

/** Smallest time between Ctrl + scroll zoom steps, in milliseconds. */
const WHEEL_ZOOM_INTERVAL_MS = 200;

/**
 * Map options.
 *
 * @typedef {Object} MapOptions
 * @property {Track}        track  Parsed track (segments and waypoints).
 * @property {ViewerConfig} config Viewer configuration.
 */

/**
 * The map as seen by the viewer.
 *
 * @typedef {Object} ViewerMap
 * @property {(point: {lat: number, lon: number}) => void} showPosition Moves the position dot.
 */

/**
 * Creates a toolbar button as a Leaflet control.
 *
 * @param {L.ControlPosition} position Leaflet control corner.
 * @param {string}            name     Accessible name.
 * @param {string}            icon     CSS modifier for the icon.
 * @param {() => void}        onClick  Click handler.
 * @return {{control: L.Control, button: HTMLButtonElement}} The control and its button.
 */
function buttonControl( position, name, icon, onClick ) {
	const bar = L.DomUtil.create( 'div', 'leaflet-bar spr-routes-control' );
	const button = L.DomUtil.create(
		'button',
		`spr-routes-control__button spr-routes-control__button--${ icon }`,
		bar
	);

	button.type = 'button';
	button.title = name;
	button.setAttribute( 'aria-label', name );
	L.DomEvent.disableClickPropagation( bar );
	L.DomEvent.on( button, 'click', onClick );

	const Control = L.Control.extend( { onAdd: () => bar } );

	return { control: new Control( { position } ), button };
}

/**
 * Creates the Leaflet map for a viewer.
 *
 * @param {HTMLElement} host    Element to draw the map into.
 * @param {HTMLElement} root    The whole viewer (made full screen).
 * @param {MapOptions}  options Map options.
 * @return {ViewerMap} The map.
 */
export function createLeafletMap( host, root, { track, config } ) {
	const { settings, strings } = config;
	const touch = L.Browser.mobile;
	// "modifier" (the default): page scrolling must not zoom or pan the map,
	// so the wheel zooms only with Ctrl/⌘ and on phones one finger scrolls the
	// page. "direct": the wheel zooms and one finger moves the map, as GPX
	// Viewer did (settings release, decision Q4).
	const direct = settings.scroll === 'direct';

	const map = L.map( host, {
		scrollWheelZoom: direct,
		dragging: direct || ! touch,
		zoomSnap: 0.5,
	} );

	/** @type {Record<string, L.TileLayer>} */
	const baseLayers = {};
	/** @type {L.TileLayer | undefined} */
	let initialLayer;

	for ( const [ key, provider ] of Object.entries( config.tiles ) ) {
		const layer = L.tileLayer( provider.url, {
			attribution: provider.attribution,
			maxZoom: provider.maxZoom,
			subdomains: 'abc',
		} );

		baseLayers[ provider.label ] = layer;

		if ( key === settings.tiles ) {
			initialLayer = layer;
		}
	}

	initialLayer?.addTo( map );
	L.control
		.layers( baseLayers, undefined, { position: 'topright' } )
		.addTo( map );
	L.control
		.scale( {
			position: 'bottomleft',
			metric: settings.distanceUnit === 'km',
			imperial: settings.distanceUnit === 'mi',
		} )
		.addTo( map );

	// The track, one line per segment.
	/** @type {L.LatLngExpression[]} */
	const allPoints = [];

	for ( const segment of track.segments ) {
		const latLngs = segment.map( ( point ) =>
			L.latLng( point.lat, point.lon )
		);

		allPoints.push( ...latLngs );
		L.polyline( latLngs, {
			color: settings.color,
			weight: settings.width,
			interactive: false,
		} ).addTo( map );
	}

	const bounds = L.latLngBounds( allPoints );

	/** Fits the whole track in view. */
	const fit = () => map.fitBounds( bounds, { padding: [ 16, 16 ] } );

	fit();

	/**
	 * Adds a marker with an accessible name.
	 *
	 * @param {L.LatLngExpression} at   Position.
	 * @param {string}             kind CSS modifier: start, finish or waypoint.
	 * @param {string}             name Accessible name.
	 * @return {L.Marker} The marker.
	 */
	const addMarker = ( at, kind, name ) =>
		L.marker( at, {
			icon:
				settings.markers === 'pins'
					? L.divIcon( {
							className: `spr-routes-pin spr-routes-pin--${ kind }`,
							iconSize: [ 24, 32 ],
							iconAnchor: [ 12, 32 ],
							popupAnchor: [ 0, -30 ],
						} )
					: L.divIcon( {
							className: `spr-routes-marker spr-routes-marker--${ kind }`,
							iconSize: [ 18, 18 ],
						} ),
			title: name,
			alt: name,
			keyboard: kind === 'waypoint',
		} ).addTo( map );

	const first = allPoints[ 0 ];
	const last = allPoints[ allPoints.length - 1 ];

	if ( first && last ) {
		addMarker( first, 'start', strings.start ?? 'Start' );
		addMarker( last, 'finish', strings.finish ?? 'Finish' );
	}

	for ( const waypoint of track.waypoints ) {
		const name = waypoint.name || ( strings.waypoint ?? 'Waypoint' );
		// The popup is a text node, so names from the file are never read as HTML.
		const content = document.createElement( 'span' );

		content.textContent = name;
		addMarker( [ waypoint.lat, waypoint.lon ], 'waypoint', name ).bindPopup(
			content
		);
	}

	// Reset view.
	buttonControl(
		'topleft',
		strings.resetView ?? 'Reset map view',
		'reset',
		fit
	).control.addTo( map );

	// Full screen and, inside it, a button to show or hide the chart panel.
	if ( typeof root.requestFullscreen === 'function' ) {
		const fullscreen = buttonControl(
			'topright',
			strings.enterFullscreen ?? 'Full screen',
			'fullscreen',
			() => {
				if ( document.fullscreenElement === root ) {
					void document.exitFullscreen();
				} else {
					void root.requestFullscreen();
				}
			}
		);
		const chartToggle = buttonControl(
			'topright',
			strings.toggleChart ?? 'Chart',
			'chart',
			() => {
				root.classList.toggle( 'spr-routes-viewer--chart-hidden' );
			}
		);

		fullscreen.control.addTo( map );
		chartToggle.control.addTo( map );
		fullscreen.button.setAttribute( 'aria-pressed', 'false' );

		document.addEventListener( 'fullscreenchange', () => {
			const active = document.fullscreenElement === root;
			const name = active
				? ( strings.exitFullscreen ?? 'Exit full screen' )
				: ( strings.enterFullscreen ?? 'Full screen' );

			fullscreen.button.setAttribute( 'aria-pressed', String( active ) );
			fullscreen.button.setAttribute( 'aria-label', name );
			fullscreen.button.title = name;
			root.classList.toggle( 'spr-routes-viewer--fullscreen', active );

			if ( ! active ) {
				root.classList.remove( 'spr-routes-viewer--chart-hidden' );
			}

			map.invalidateSize();
		} );
	}

	// Scroll and touch hint.
	const hint = L.DomUtil.create( 'div', 'spr-routes-viewer__hint', host );
	/** @type {ReturnType<typeof setTimeout> | undefined} */
	let hintTimer;

	/**
	 * Shows a hint over the map for a moment.
	 *
	 * @param {string} message Hint text.
	 */
	const showHint = ( message ) => {
		hint.textContent = message;
		hint.classList.add( 'spr-routes-viewer__hint--visible' );
		clearTimeout( hintTimer );
		hintTimer = setTimeout(
			() => hint.classList.remove( 'spr-routes-viewer__hint--visible' ),
			HINT_MS
		);
	};

	const isMac = /Mac|iP(hone|ad|od)/.test(
		navigator.platform || navigator.userAgent
	);
	let lastWheelZoom = 0;

	host.addEventListener(
		'wheel',
		( event ) => {
			if ( direct ) {
				return;
			}

			if ( ! event.ctrlKey && ! event.metaKey ) {
				showHint(
					isMac
						? ( strings.scrollHintMac ?? '' )
						: ( strings.scrollHint ?? '' )
				);
				return;
			}

			event.preventDefault();

			if ( event.timeStamp - lastWheelZoom >= WHEEL_ZOOM_INTERVAL_MS ) {
				lastWheelZoom = event.timeStamp;
				map.setZoomAround(
					map.mouseEventToContainerPoint( event ),
					map.getZoom() + ( event.deltaY < 0 ? 1 : -1 )
				);
			}
		},
		{ passive: false }
	);

	if ( touch && ! direct ) {
		host.addEventListener(
			'touchmove',
			( event ) => {
				if ( event.touches.length === 1 ) {
					showHint( strings.touchHint ?? '' );
				}
			},
			{ passive: true }
		);
	}

	/** @type {L.CircleMarker | undefined} */
	let dot;

	return {
		showPosition: ( point ) => {
			const at = L.latLng( point.lat, point.lon );

			if ( dot ) {
				dot.setLatLng( at );
				return;
			}

			dot = L.circleMarker( at, {
				radius: 7,
				color: '#ffffff',
				weight: 3,
				fillColor: settings.color,
				fillOpacity: 1,
				interactive: false,
				className: 'spr-routes-position',
			} ).addTo( map );
		},
	};
}
