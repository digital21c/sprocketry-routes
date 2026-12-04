/**
 * Elevation chart: an SVG profile that reports the route position under the
 * pointer, finger or keyboard (single-map viewer design note, section 2).
 *
 * The chart is a slider for assistive technology: it is focusable, its value
 * is the distance along the route, and its value text is the readout
 * ("23.4 km · 85 m"), so screen readers announce moves made with the keyboard.
 *
 * It can show one stretch of the route (the section) instead of the whole
 * route. The chart only asks to zoom (onZoom); the ride panel
 * (viewer/ride-panel.js) decides and redraws it (drag to zoom design note).
 *
 * @module viewer/chart
 */

import {
	distanceAxis,
	downsample,
	elevationAxis,
	fromPixel,
	indexAtDistance,
	toDrawingX,
	toPixel,
} from '../lib/chart-scale.js';
import {
	fill,
	fromDistanceUnit,
	toDistanceUnit,
	toElevationUnit,
} from '../lib/format.js';
import { SECTION_METRES, bandRuns } from '../lib/gradient.js';
import {
	CLICK_PIXELS,
	canZoom,
	canZoomIn,
	drawRange,
	fitSection,
	innerRange,
	sectionElevations,
	sectionFigures,
	zoomIn,
	zoomOut,
} from '../lib/zoom.js';

/** @typedef {import('../lib/profile.js').Profile} Profile */
/** @typedef {import('../lib/profile.js').ProfilePoint} ProfilePoint */
/** @typedef {import('../lib/format.js').Formatter} Formatter */
/** @typedef {import('../lib/config.js').ViewerSettings} ViewerSettings */
/** @typedef {import('../lib/gradient.js').Gradients} Gradients */
/** @typedef {import('../lib/gradient.js').Band} Band */
/** @typedef {import('../lib/gradient.js').BandScale} BandScale */
/** @typedef {import('../lib/gradient.js').BandRange} BandRange */
/** @typedef {import('../lib/zoom.js').Section} Section */

/**
 * Translation key of each band's legend entry.
 *
 * @type {Readonly<Record<Band, string>>}
 */
const BAND_LABELS = Object.freeze( {
	'descent-3': 'bandDescent3',
	'descent-2': 'bandDescent2',
	'descent-1': 'bandDescent1',
	flat: 'bandFlat',
	'climb-1': 'bandClimb1',
	'climb-2': 'bandClimb2',
	'climb-3': 'bandClimb3',
} );

const SVG = 'http://www.w3.org/2000/svg';

/** Drawing size in SVG units; the chart scales to the width of the post. */
const WIDTH = 640;
const HEIGHT = 240;
const PLOT = Object.freeze( {
	left: 58,
	right: WIDTH - 14,
	top: 14,
	bottom: HEIGHT - 46,
} );

/** Most points drawn; the linked dot still uses every point. */
const MAX_DRAWN_POINTS = 1000;

/** Fraction of the stretch shown moved by one arrow-key press. */
const KEY_STEP = 0.01;

/**
 * Options for a chart.
 *
 * @typedef {Object} ChartOptions
 * @property {Profile}                         profile            Route profile (must have elevation data).
 * @property {ViewerSettings}                  settings           Display settings.
 * @property {Formatter}                       formatter          Number formatting.
 * @property {Record<string, string>}          strings            Translated text.
 * @property {(index: number) => void}         onPosition         Called with the point index whenever the position changes.
 * @property {Profile}                         [background]       Another profile drawn as a thin grey line behind the main one (the upload preview's original track).
 * @property {Gradients|null}                  [gradients]        Gradients along the route, shown in the readout.
 * @property {BandScale|null}                  [bands]            The ride's bands, for colouring.
 * @property {boolean}                         [showGradient]     Whether gradient colours, legend and note are shown.
 * @property {() => void}                      [onGradientToggle] Called when the reader presses the gradient toggle; without it there is no toggle.
 * @property {string}                          [summaryId]        Id of the element describing the chart in words, for screen readers.
 * @property {Section|null}                    [section]          Stretch of the route to show; the whole route without it.
 * @property {(section: Section|null) => void} [onZoom]           Called with the stretch the reader asks to see (null for the whole route); without it the chart can't zoom.
 * @property {string}                          [clipId]           Id, unique on the page, for the clip path that keeps a section's line inside the chart.
 */

/**
 * A rendered chart.
 *
 * @typedef {Object} Chart
 * @property {HTMLElement}             surface  The focusable slider element.
 * @property {(index: number) => void} setIndex Moves the position to a point.
 */

/**
 * Creates an SVG element with attributes.
 *
 * @param {string}                          name       Element name.
 * @param {Record<string, string | number>} attributes Attributes.
 * @param {Element}                         [parent]   Element to append to.
 * @return {SVGElement} The element.
 */
function svg( name, attributes, parent ) {
	const element = document.createElementNS( SVG, name );

	for ( const [ key, value ] of Object.entries( attributes ) ) {
		element.setAttribute( key, String( value ) );
	}

	parent?.append( element );

	return element;
}

/**
 * Creates an SVG text element whose content is set as plain text.
 *
 * @param {string}                          text       Text.
 * @param {Record<string, string | number>} attributes Attributes.
 * @param {Element}                         parent     Element to append to.
 * @return {SVGElement} The element.
 */
function label( text, attributes, parent ) {
	const element = svg( 'text', attributes, parent );
	element.textContent = text;

	return element;
}

/**
 * Text for a missing string, so a damaged page still shows something.
 *
 * @param {Record<string, string>} strings Translated text.
 * @param {string}                 key     String key.
 * @return {string} The text, or the key itself.
 */
function translated( strings, key ) {
	return strings[ key ] ?? key;
}

/**
 * A legend entry: the band's name and this ride's range for it, e.g.
 * "Climb (5% to 8%)", "Steep climb (8% and over)" or "Steep descent (-7% or steeper)".
 *
 * @param {BandRange}              range     The band on this ride.
 * @param {Formatter}              formatter Number formatting.
 * @param {Record<string, string>} strings   Translated text.
 * @return {string} The entry.
 */
function bandLabel( range, formatter, strings ) {
	let template = 'rangeBetween';

	if ( range.to === null ) {
		template = range.from < 0 ? 'rangeDescentOpen' : 'rangeClimbOpen';
	}

	return fill( translated( strings, template ), {
		name: translated( strings, BAND_LABELS[ range.key ] ),
		from: formatter.gradient( range.from ),
		to: range.to === null ? '' : formatter.gradient( range.to ),
	} );
}

/**
 * The legend naming each band this ride uses, with its range, shown under a
 * coloured chart.
 *
 * @param {BandRange[]}            ranges    The ride's bands.
 * @param {Formatter}              formatter Number formatting.
 * @param {Record<string, string>} strings   Translated text.
 * @return {HTMLElement} The legend.
 */
function legend( ranges, formatter, strings ) {
	const list = document.createElement( 'ul' );

	list.className = 'spr-routes-chart__legend';
	list.setAttribute( 'aria-label', translated( strings, 'legendTitle' ) );

	for ( const range of ranges ) {
		const item = document.createElement( 'li' );
		const swatch = document.createElement( 'span' );

		swatch.className = `spr-routes-chart__swatch spr-routes-chart__swatch--${ range.key }`;
		swatch.setAttribute( 'aria-hidden', 'true' );
		item.append(
			swatch,
			document.createTextNode( bandLabel( range, formatter, strings ) )
		);
		list.append( item );
	}

	return list;
}

/**
 * The button that switches gradient display on and off: a striped-hill icon
 * and the word "Gradient", shown pressed when on.
 *
 * @param {boolean}                on       Whether gradient display is on.
 * @param {() => void}             onToggle Called when pressed.
 * @param {Record<string, string>} strings  Translated text.
 * @return {HTMLButtonElement} The button.
 */
function toggleButton( on, onToggle, strings ) {
	const button = document.createElement( 'button' );
	const icon = document.createElementNS( SVG, 'svg' );

	button.type = 'button';
	button.className = 'spr-routes-chart__toggle';
	button.title = translated( strings, 'gradientToggleHint' );
	button.setAttribute( 'aria-pressed', String( on ) );
	icon.setAttribute( 'class', 'spr-routes-chart__toggle-icon' );
	icon.setAttribute( 'viewBox', '0 0 24 16' );
	icon.setAttribute( 'aria-hidden', 'true' );

	// A hill in three coloured stripes.
	[
		[ 'M1 15L7 8L9 15Z', 'climb-1' ],
		[ 'M9 15L7 8L12 3L15 15Z', 'climb-2' ],
		[ 'M15 15L12 3L17 8L23 15Z', 'descent-2' ],
	].forEach( ( [ d, band ] ) =>
		svg(
			'path',
			{ d: d ?? '', class: `spr-routes-chart__band--${ band }` },
			icon
		)
	);

	button.append(
		icon,
		document.createTextNode( translated( strings, 'gradientToggle' ) )
	);
	button.addEventListener( 'click', onToggle );

	return button;
}

/**
 * A magnifier icon with a plus or minus sign, for the zoom buttons.
 *
 * @param {boolean} plus Whether the sign is a plus.
 * @return {SVGElement} The icon.
 */
function magnifier( plus ) {
	const icon = svg( 'svg', {
		class: 'spr-routes-chart__button-icon',
		viewBox: '0 0 16 16',
		'aria-hidden': 'true',
	} );

	svg( 'circle', { cx: 6.5, cy: 6.5, r: 5 }, icon );
	svg(
		'path',
		{ d: `M10 10L15 15M4 6.5H9${ plus ? 'M6.5 4V9' : '' }` },
		icon
	);

	return icon;
}

/**
 * A button above the chart. A button that can't act stays focusable but is
 * marked aria-disabled, so keyboard users keep their place and hear why.
 *
 * @param {string}     name     Accessible name and tooltip.
 * @param {string}     modifier CSS modifier.
 * @param {Node}       content  Icon or text.
 * @param {boolean}    disabled Whether the button can't act now.
 * @param {() => void} onPress  Called when pressed while enabled.
 * @return {HTMLButtonElement} The button.
 */
function chartButton( name, modifier, content, disabled, onPress ) {
	const button = document.createElement( 'button' );

	button.type = 'button';
	button.className = `spr-routes-chart__button spr-routes-chart__button--${ modifier }`;
	button.title = name;
	button.setAttribute( 'aria-label', name );
	button.setAttribute( 'aria-disabled', String( disabled ) );
	button.append( content );
	button.addEventListener( 'click', () => {
		if ( ! disabled ) {
			onPress();
		}
	} );

	return button;
}

/**
 * Draws the chart into a host element.
 *
 * @param {HTMLElement}  host    Empty element to draw into.
 * @param {ChartOptions} options Chart options.
 * @return {Chart} The chart.
 */
export function createChart( host, options ) {
	const {
		profile,
		settings,
		formatter,
		strings,
		onPosition,
		background,
		gradients,
		bands,
		showGradient = false,
		onGradientToggle,
		summaryId,
		onZoom,
		clipId,
	} = options;
	const coloured = showGradient && Boolean( gradients ) && Boolean( bands );
	const { distanceUnit, elevationUnit } = settings;
	const points = profile.points;
	const distances = points.map( ( point ) => point.distance );
	const totalMetres = profile.totals.distance;
	const zoomable = Boolean( onZoom ) && canZoom( totalMetres );
	/** The section shown, or null for the whole route. */
	const view = zoomable ? ( options.section ?? null ) : null;
	const inner = view ? innerRange( distances, view ) : null;
	const heights = view ? sectionElevations( points, view ) : null;

	// The axis spans the longer of the two profiles: in the upload preview the
	// original track is a little longer than the reduced one, because reduction
	// cuts corners, and both lines must stay inside the chart.
	const axisMetres = Math.max(
		totalMetres,
		background?.totals.distance ?? 0
	);
	const xAxis = view
		? distanceAxis(
				toDistanceUnit( view.to, distanceUnit ),
				toDistanceUnit( view.from, distanceUnit )
			)
		: distanceAxis(
				Math.max(
					toDistanceUnit( axisMetres, distanceUnit ),
					Number.EPSILON
				)
			);
	// A section's elevation axis fits the section (decision Q3).
	const yAxis = elevationAxis(
		toElevationUnit(
			heights?.min ??
				Math.min(
					profile.totals.minElevation ?? 0,
					background?.totals.minElevation ?? Number.POSITIVE_INFINITY
				),
			elevationUnit
		),
		toElevationUnit(
			heights?.max ??
				Math.max(
					profile.totals.maxElevation ?? 0,
					background?.totals.maxElevation ?? Number.NEGATIVE_INFINITY
				),
			elevationUnit
		),
		settings.minElevationSpan
	);

	/**
	 * Horizontal SVG position of a distance in metres.
	 *
	 * @param {number} metres Distance along the route.
	 * @return {number} SVG x.
	 */
	const xOf = ( metres ) =>
		toPixel(
			toDistanceUnit( metres, distanceUnit ),
			xAxis,
			PLOT.left,
			PLOT.right
		);

	/**
	 * Vertical SVG position of an elevation in metres.
	 *
	 * @param {number} metres Elevation.
	 * @return {number} SVG y.
	 */
	const yOf = ( metres ) =>
		toPixel(
			toElevationUnit( metres, elevationUnit ),
			yAxis,
			PLOT.bottom,
			PLOT.top
		);

	const surface = document.createElement( 'div' );
	surface.className = 'spr-routes-viewer__chart-surface';
	surface.tabIndex = 0;
	surface.setAttribute( 'role', 'slider' );
	surface.setAttribute( 'aria-label', translated( strings, 'chartLabel' ) );
	const minimum = view
		? Number( toDistanceUnit( view.from, distanceUnit ).toFixed( 2 ) )
		: 0;

	surface.setAttribute( 'aria-valuemin', String( minimum ) );
	// A slider always has a value; it starts at the beginning of the route or
	// section shown (code review CR-35, security review SR-42).
	surface.setAttribute( 'aria-valuenow', String( minimum ) );

	if ( summaryId ) {
		surface.setAttribute( 'aria-describedby', summaryId );
	}

	// The slider moves along the main profile only, so its range is that
	// profile's length, or the section shown.
	surface.setAttribute(
		'aria-valuemax',
		String(
			Number(
				toDistanceUnit( view?.to ?? totalMetres, distanceUnit ).toFixed(
					2
				)
			)
		)
	);

	const root = svg( 'svg', {
		viewBox: `0 0 ${ WIDTH } ${ HEIGHT }`,
		class: 'spr-routes-chart',
		'aria-hidden': 'true',
		focusable: 'false',
	} );
	surface.append( root );

	// Grid and tick labels.
	for ( const tick of yAxis.ticks ) {
		const y = toPixel( tick, yAxis, PLOT.bottom, PLOT.top );
		svg(
			'line',
			{
				x1: PLOT.left,
				x2: PLOT.right,
				y1: y,
				y2: y,
				class: 'spr-routes-chart__grid',
			},
			root
		);
		label(
			formatter.axisElevation( tick ),
			{
				x: PLOT.left - 8,
				y,
				class: 'spr-routes-chart__tick spr-routes-chart__tick--y',
			},
			root
		);
	}

	for ( const tick of xAxis.ticks ) {
		const x = toPixel( tick, xAxis, PLOT.left, PLOT.right );
		svg(
			'line',
			{
				x1: x,
				x2: x,
				y1: PLOT.top,
				y2: PLOT.bottom,
				class: 'spr-routes-chart__grid',
			},
			root
		);
		label(
			formatter.axisDistance( fromDistanceUnit( tick, distanceUnit ) ),
			{
				x,
				y: PLOT.bottom + 18,
				class: 'spr-routes-chart__tick spr-routes-chart__tick--x',
			},
			root
		);
	}

	svg(
		'rect',
		{
			x: PLOT.left,
			y: PLOT.top,
			width: PLOT.right - PLOT.left,
			height: PLOT.bottom - PLOT.top,
			class: 'spr-routes-chart__frame',
		},
		root
	);
	/**
	 * An axis title with its unit, joined as translated (SR-45).
	 *
	 * @param {string} name   Translation key of the axis name.
	 * @param {string} symbol Unit symbol.
	 * @return {string} The title, e.g. "Distance (km)".
	 */
	const axisTitle = ( name, symbol ) =>
		fill( strings.axisTitle ?? '{name} ({unit})', {
			name: translated( strings, name ),
			unit: symbol,
		} );

	label(
		axisTitle( 'distanceAxis', formatter.distanceSymbol() ),
		{
			x: ( PLOT.left + PLOT.right ) / 2,
			y: HEIGHT - 6,
			class: 'spr-routes-chart__title',
		},
		root
	);
	label(
		axisTitle( 'elevationAxis', formatter.elevationSymbol() ),
		{
			x: 0,
			y: 0,
			transform: `translate(14 ${ ( PLOT.top + PLOT.bottom ) / 2 }) rotate(-90)`,
			class: 'spr-routes-chart__title',
		},
		root
	);

	/**
	 * SVG path through some of a profile's points, skipping those without elevation.
	 *
	 * @param {Profile}  source  Profile to draw.
	 * @param {number[]} indices Points to draw, in order.
	 * @return {{line: string, first: number|undefined, last: number|undefined}} The path, and the first and last distances drawn.
	 */
	const pathFor = ( source, indices ) => {
		/** @type {{distance: number, ele: number}[]} */
		const drawn = [];

		for ( const index of indices ) {
			const point = source.points[ index ];

			if ( point && point.ele !== null ) {
				drawn.push( { distance: point.distance, ele: point.ele } );
			}
		}

		return {
			line: drawn
				.map(
					( point, index ) =>
						`${ index === 0 ? 'M' : 'L' }${ xOf(
							point.distance
						).toFixed( 1 ) },${ yOf( point.ele ).toFixed( 1 ) }`
				)
				.join( '' ),
			first: drawn[ 0 ]?.distance,
			last: drawn[ drawn.length - 1 ]?.distance,
		};
	};

	// A section is drawn from the file's own points within it, plus one each
	// side so the line reaches the edges, where the clip path cuts it.
	let drawnIndices;

	if ( view ) {
		const { start, end } = drawRange( distances, view );

		drawnIndices = downsample(
			distances.slice( start, end + 1 ),
			MAX_DRAWN_POINTS
		).map( ( index ) => index + start );
	} else {
		drawnIndices = downsample( distances, MAX_DRAWN_POINTS );
	}

	/** @type {Element} */
	let layer = root;

	if ( view && clipId ) {
		const clip = svg( 'clipPath', { id: clipId }, svg( 'defs', {}, root ) );

		svg(
			'rect',
			{
				x: PLOT.left,
				y: PLOT.top,
				width: PLOT.right - PLOT.left,
				height: PLOT.bottom - PLOT.top,
			},
			clip
		);
		layer = svg( 'g', { 'clip-path': `url(#${ clipId })` }, root );
	}

	if ( background ) {
		svg(
			'path',
			{
				d: pathFor(
					background,
					downsample(
						background.points.map( ( point ) => point.distance ),
						MAX_DRAWN_POINTS
					)
				).line,
				class: 'spr-routes-chart__background',
			},
			layer
		);
	}

	// The profile line and the area beneath it.
	const { line, first, last } = pathFor( profile, drawnIndices );

	if ( first !== undefined && last !== undefined ) {
		if ( coloured && gradients && bands ) {
			// One filled shape per run of points in the same gradient band.
			const drawn = drawnIndices.filter(
				( index ) => points[ index ]?.ele !== null
			);

			for ( const run of bandRuns(
				gradients.perPoint,
				drawn,
				bands.bandOf
			) ) {
				const outline = run.indices
					.map( ( index, position ) => {
						const point =
							/** @type {ProfilePoint & {ele: number}} */ (
								points[ index ]
							);

						return `${ position === 0 ? 'M' : 'L' }${ xOf(
							point.distance
						).toFixed( 1 ) },${ yOf( point.ele ).toFixed( 1 ) }`;
					} )
					.join( '' );
				const start = points[ run.indices[ 0 ] ?? 0 ]?.distance ?? 0;
				const end =
					points[ run.indices[ run.indices.length - 1 ] ?? 0 ]
						?.distance ?? 0;

				svg(
					'path',
					{
						d: `${ outline }L${ xOf( end ).toFixed( 1 ) },${
							PLOT.bottom
						}L${ xOf( start ).toFixed( 1 ) },${ PLOT.bottom }Z`,
						class: `spr-routes-chart__band spr-routes-chart__band--${ run.band }`,
					},
					layer
				);
			}
		} else {
			svg(
				'path',
				{
					d: `${ line }L${ xOf( last ).toFixed( 1 ) },${
						PLOT.bottom
					}L${ xOf( first ).toFixed( 1 ) },${ PLOT.bottom }Z`,
					class: 'spr-routes-chart__area',
				},
				layer
			);
		}

		svg( 'path', { d: line, class: 'spr-routes-chart__line' }, layer );
	}

	// The stretch being dragged over, with its ends, hidden until a drag.
	const selection = svg(
		'g',
		{ class: 'spr-routes-chart__selection', visibility: 'hidden' },
		root
	);
	const selectionBand = svg(
		'rect',
		{
			y: PLOT.top,
			height: PLOT.bottom - PLOT.top,
			class: 'spr-routes-chart__selection-band',
		},
		selection
	);
	const selectionLabel = label(
		'',
		{ y: PLOT.top - 3, class: 'spr-routes-chart__selection-label' },
		selection
	);

	// Position marker and readout, hidden until the first move.
	const marker = svg(
		'g',
		{ class: 'spr-routes-chart__position', visibility: 'hidden' },
		root
	);
	const guide = svg(
		'line',
		{ y1: PLOT.top, y2: PLOT.bottom, class: 'spr-routes-chart__guide' },
		marker
	);
	const dot = svg(
		'circle',
		{ r: 4, class: 'spr-routes-chart__dot' },
		marker
	);
	const readoutBox = svg(
		'rect',
		{
			height: 22,
			rx: 4,
			y: PLOT.top + 4,
			class: 'spr-routes-chart__readout-box',
		},
		marker
	);
	const readout = label(
		'',
		{ y: PLOT.top + 19, class: 'spr-routes-chart__readout' },
		marker
	);

	/** @type {Element[]} */
	const parts = [ surface ];
	/** @type {Element[]} */
	const tools = [];

	if ( onGradientToggle && gradients && bands ) {
		tools.push( toggleButton( showGradient, onGradientToggle, strings ) );
	}

	let current = -1;

	/**
	 * The marker's distance along the route, if it is shown.
	 *
	 * @return {number|null} Metres, or null.
	 */
	const markerMetres = () =>
		current < 0 ? null : ( points[ current ]?.distance ?? null );

	if ( zoomable && onZoom ) {
		tools.push(
			chartButton(
				translated( strings, 'chartZoomIn' ),
				'zoom-in',
				magnifier( true ),
				! canZoomIn( view, totalMetres ),
				() => onZoom( zoomIn( view, markerMetres(), totalMetres ) )
			),
			chartButton(
				translated( strings, 'chartZoomOut' ),
				'zoom-out',
				magnifier( false ),
				! view,
				() => onZoom( zoomOut( view, totalMetres ) )
			)
		);

		if ( view ) {
			const whole = chartButton(
				translated( strings, 'wholeRouteHint' ),
				'whole',
				document.createTextNode( translated( strings, 'wholeRoute' ) ),
				false,
				() => onZoom( null )
			);

			// Named by its visible text, so speech input reaches it (WCAG 2.5.3).
			whole.setAttribute(
				'aria-label',
				translated( strings, 'wholeRoute' )
			);
			tools.push( whole );
		}
	}

	if ( tools.length > 0 ) {
		const bar = document.createElement( 'div' );

		bar.className = 'spr-routes-chart__tools';
		bar.append( ...tools );
		parts.unshift( bar );
	}

	// The section's own figures (decision Q4).
	if ( view ) {
		const figures = sectionFigures( points, view );
		const figuresLine = document.createElement( 'p' );

		figuresLine.className = 'spr-routes-chart__section';
		figuresLine.textContent = fill(
			translated( strings, 'sectionFigures' ),
			{
				distance: formatter.distance( figures.distance ),
				gain: formatter.elevation( figures.gain ),
				loss: formatter.elevation( figures.loss ),
			}
		);
		parts.push( figuresLine );
	}

	if ( coloured && bands ) {
		const note = document.createElement( 'p' );

		note.className = 'spr-routes-chart__note';
		note.textContent = fill( translated( strings, 'gradientNote' ), {
			span: formatter.elevation( SECTION_METRES ),
		} );
		parts.push( legend( bands.ranges, formatter, strings ), note );
	}

	host.replaceChildren( ...parts );

	/**
	 * Keeps a point index inside the section shown, when it has points.
	 *
	 * @param {number} index Point index.
	 * @return {number} The index, moved inside the section if needed.
	 */
	const withinView = ( index ) =>
		inner ? Math.min( inner.last, Math.max( inner.first, index ) ) : index;

	/**
	 * Moves the position to a point and reports it.
	 *
	 * @param {number} index Point index.
	 */
	const setIndex = ( index ) => {
		const clamped = Math.min( points.length - 1, Math.max( 0, index ) );
		const point = points[ clamped ];

		if ( ! point ) {
			return;
		}

		current = clamped;

		const x = xOf( point.distance );
		const gradient = gradients?.perPoint[ clamped ] ?? null;
		const value = fill(
			translated(
				strings,
				gradient === null ? 'readout' : 'readoutGradient'
			),
			{
				distance: formatter.distance( point.distance ),
				elevation: formatter.elevation( point.ele ),
				gradient:
					gradient === null ? '' : formatter.gradient( gradient ),
			}
		);

		marker.setAttribute( 'visibility', 'visible' );
		guide.setAttribute( 'x1', x.toFixed( 1 ) );
		guide.setAttribute( 'x2', x.toFixed( 1 ) );

		if ( point.ele === null ) {
			dot.setAttribute( 'visibility', 'hidden' );
		} else {
			dot.setAttribute( 'visibility', 'inherit' );
			dot.setAttribute( 'cx', x.toFixed( 1 ) );
			dot.setAttribute( 'cy', yOf( point.ele ).toFixed( 1 ) );
		}

		// Readout sits right of the line, or left of it near the right edge.
		const boxWidth = Math.max( 40, value.length * 7 + 12 );
		const onLeft = x + 8 + boxWidth > PLOT.right;
		const boxX = onLeft ? x - 8 - boxWidth : x + 8;

		readout.textContent = value;
		readout.setAttribute( 'x', ( boxX + 6 ).toFixed( 1 ) );
		readoutBox.setAttribute( 'x', boxX.toFixed( 1 ) );
		readoutBox.setAttribute( 'width', boxWidth.toFixed( 1 ) );

		surface.setAttribute(
			'aria-valuenow',
			String(
				Number(
					toDistanceUnit( point.distance, distanceUnit ).toFixed( 2 )
				)
			)
		);
		surface.setAttribute( 'aria-valuetext', value );

		onPosition( clamped );
	};

	/**
	 * Moves the position to the point nearest a distance.
	 *
	 * @param {number} metres Distance along the route.
	 */
	const setDistance = ( metres ) =>
		setIndex( withinView( indexAtDistance( distances, metres ) ) );

	/**
	 * The drawing's x coordinate under a pointer.
	 *
	 * @param {PointerEvent} event Pointer event.
	 * @return {number} SVG x.
	 */
	const xAt = ( event ) =>
		toDrawingX(
			event.clientX,
			root.getBoundingClientRect(),
			WIDTH,
			HEIGHT
		) ?? PLOT.left;

	/**
	 * Distance along the route at a drawing x, kept to the stretch shown.
	 *
	 * @param {number} x SVG x.
	 * @return {number} Metres.
	 */
	const metresAt = ( x ) =>
		fromDistanceUnit(
			fromPixel( x, xAxis, PLOT.left, PLOT.right ),
			distanceUnit
		);

	/**
	 * Handles a pointer (mouse, pen or finger) over the chart.
	 *
	 * @param {PointerEvent} event Pointer event.
	 */
	const onPointer = ( event ) => setDistance( metresAt( xAt( event ) ) );

	/**
	 * A mouse drag in progress: where it started, and whether it has moved far
	 * enough to count as a drag rather than a click.
	 *
	 * @type {{x: number, clientX: number, moved: boolean}|null}
	 */
	let drag = null;

	/** Ends a drag without zooming. */
	const cancelDrag = () => {
		drag = null;
		selection.setAttribute( 'visibility', 'hidden' );
	};

	surface.addEventListener( 'pointerdown', ( event ) => {
		onPointer( event );

		// Only mice drag to zoom; a finger dragging moves the marker, as before.
		if ( zoomable && event.pointerType === 'mouse' && event.button === 0 ) {
			drag = { x: xAt( event ), clientX: event.clientX, moved: false };
			// Keep receiving the pointer, so a drag can end beyond the chart.
			surface.setPointerCapture?.( event.pointerId );
		}
	} );

	surface.addEventListener( 'pointermove', ( event ) => {
		onPointer( event );

		if ( ! drag ) {
			return;
		}

		drag.moved ||= Math.abs( event.clientX - drag.clientX ) >= CLICK_PIXELS;

		if ( drag.moved ) {
			const ends = [ drag.x, xAt( event ) ].map( ( x ) =>
				Math.min( PLOT.right, Math.max( PLOT.left, x ) )
			);
			const left = Math.min( ...ends );
			const right = Math.max( ...ends );

			selectionBand.setAttribute( 'x', left.toFixed( 1 ) );
			selectionBand.setAttribute(
				'width',
				( right - left ).toFixed( 1 )
			);
			selectionLabel.setAttribute(
				'x',
				( ( left + right ) / 2 ).toFixed( 1 )
			);
			selectionLabel.textContent = fill(
				translated( strings, 'dragRange' ),
				{
					from: formatter.distance( metresAt( left ) ),
					to: formatter.distance( metresAt( right ) ),
				}
			);
			selection.setAttribute( 'visibility', 'visible' );
		}
	} );

	surface.addEventListener( 'pointerup', ( event ) => {
		const finished = drag;

		cancelDrag();

		if ( finished?.moved && onZoom ) {
			onZoom(
				fitSection(
					metresAt( finished.x ),
					metresAt( xAt( event ) ),
					totalMetres
				)
			);
		}
	} );

	surface.addEventListener( 'pointercancel', cancelDrag );

	surface.addEventListener( 'keydown', ( event ) => {
		const from = view?.from ?? 0;
		const to = view?.to ?? totalMetres;
		const here = markerMetres() ?? from;
		const step = ( to - from ) * KEY_STEP;

		/** @type {Record<string, number>} */
		const directions = {
			ArrowRight: 1,
			ArrowUp: 1,
			ArrowLeft: -1,
			ArrowDown: -1,
		};
		const direction = directions[ event.key ];

		if ( event.key === 'Escape' && drag ) {
			event.preventDefault();
			cancelDrag();
		} else if ( event.key === 'Home' || event.key === 'End' ) {
			event.preventDefault();
			setIndex(
				withinView( event.key === 'Home' ? 0 : points.length - 1 )
			);
		} else if ( direction !== undefined ) {
			event.preventDefault();

			const target = Math.min(
				to,
				Math.max( from, here + direction * step )
			);
			const next = indexAtDistance( distances, target );
			const start = Math.max( current, 0 );

			// On sparse routes 1 % may not reach the next point; always move at least one.
			setIndex( withinView( next === start ? start + direction : next ) );
		} else if (
			zoomable &&
			onZoom &&
			[ '+', '=', '-' ].includes( event.key )
		) {
			event.preventDefault();

			if ( event.key === '-' ) {
				if ( view ) {
					onZoom( zoomOut( view, totalMetres ) );
				}
			} else if ( canZoomIn( view, totalMetres ) ) {
				onZoom( zoomIn( view, markerMetres(), totalMetres ) );
			}
		}
	} );

	return { surface, setIndex };
}
