/**
 * Builds a local stand-in for the live blog, for rehearsing
 * docs/deployment-checklist.md: GPX Viewer 2.3.2 active with its settings,
 * three categories of GPX files, and posts and a page written the way GPX
 * Viewer users wrote them (classic and block content, some with colour or
 * width, one draft, one private post, one category named by slug).
 *
 * The GPX files are variants of the Kenting Loop fixture (moved, stretched in
 * height, shifted in time, some cut short), so nothing private is involved.
 * GPX Viewer itself is not in the repository: download it from
 * https://downloads.wordpress.org/plugin/gpx-viewer.2.3.2.zip (SHA-256
 * 6d768c412f0f11eb3d74e33e79930e53070de5d20c59dfe81daa52ef816b4669) and
 * unpack it outside the repository. See docs/resuming.md, "Rehearsing the
 * deployment".
 *
 * Usage: node scripts/rehearsal.mjs <unpacked gpx-viewer folder> <output folder>
 *
 * The output folder gets root/ (a stand-in for the WordPress root, with
 * wp-content/plugins and wp-content/uploads/gpx) and blueprint.json. The
 * script prints the command that starts the site. Playground quirks it works
 * around: pretty permalinks are set last, because setting them before GPX
 * Viewer is activated crashes the blueprint; and GPX Viewer loads its scripts
 * only with a classic theme, so a minimal one is written.
 */

import {
	cpSync,
	existsSync,
	mkdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const repo = path.resolve(
	path.dirname( fileURLToPath( import.meta.url ) ),
	'..'
);

const [ gpxViewerArg, outArg ] = process.argv.slice( 2 );

if ( ! gpxViewerArg || ! outArg ) {
	process.stderr.write(
		'Usage: node scripts/rehearsal.mjs <unpacked gpx-viewer folder> <output folder>\n'
	);
	process.exit( 2 );
}

const gpxViewer = path.resolve( gpxViewerArg );
const out = path.resolve( outArg );

if ( ! existsSync( path.join( gpxViewer, 'gpx-viewer.php' ) ) ) {
	process.stderr.write(
		`rehearsal: ${ gpxViewer } is not GPX Viewer's plugin folder (no gpx-viewer.php).\n`
	);
	process.exit( 2 );
}

if ( out === repo || out.startsWith( repo + path.sep ) ) {
	// The output folder is emptied first, so never let it point into the repository.
	process.stderr.write(
		'rehearsal: choose an output folder outside the repository.\n'
	);
	process.exit( 2 );
}

const root = path.join( out, 'root' );
const kenting = readFileSync(
	path.join(
		repo,
		'tests/fixtures/uploads/gpx/gpx-cycling-taiwan/2026-04-23_Kenting_Loop.gpx'
	),
	'utf8'
);

/**
 * @typedef {Object} Variant
 * @property {string} name     Track name written into the file.
 * @property {number} dLat     Latitude shift in degrees.
 * @property {number} dLon     Longitude shift in degrees.
 * @property {number} eleScale Factor applied to every elevation.
 * @property {number} days     Days added to every timestamp.
 * @property {number} [keep]   Keep only this many track points.
 */

/**
 * A variant of the real ride.
 *
 * @param {Variant} spec How to change it.
 * @return {string} GPX text.
 */
function variant( { name, dLat, dLon, eleScale, days, keep } ) {
	let text = kenting.replace(
		'<name>Kenting Loop</name>',
		`<name>${ name }</name>`
	);
	text = text.replace(
		/lat="([-\d.]+)" lon="([-\d.]+)"/g,
		( _, lat, lon ) =>
			`lat="${ ( Number( lat ) + dLat ).toFixed( 6 ) }" lon="${ (
				Number( lon ) + dLon
			).toFixed( 6 ) }"`
	);
	text = text.replace(
		/<ele>([-\d.]+)<\/ele>/g,
		( _, ele ) =>
			`<ele>${ ( Number( ele ) * eleScale ).toFixed( 1 ) }</ele>`
	);
	text = text.replace(
		/<time>([^<]+)<\/time>/g,
		( _, time ) =>
			`<time>${ new Date( Date.parse( time ) + days * 86400000 )
				.toISOString()
				.replace( '.000', '' ) }</time>`
	);

	if ( keep ) {
		let kept = 0;
		text = text.replace( /\s*<trkpt[\s\S]*?<\/trkpt>/g, ( point ) =>
			kept++ < keep ? point : ''
		);
	}

	return text;
}

/**
 * The GPX library, by category slug: file name and how it differs from the
 * real ride (null: the real ride itself). Names include spaces, brackets,
 * accents and an upper-case extension, as real libraries do.
 *
 * @type {Record<string, Array<[string, Variant|null]>>}
 */
const library = {
	'gpx-cycling-taiwan': [
		[ '2026-04-23_Kenting_Loop.gpx', null ],
		[
			'2026-04-24_Hengchun_Peninsula.gpx',
			{
				name: 'Hengchun Peninsula',
				dLat: 0.03,
				dLon: -0.02,
				eleScale: 1.4,
				days: 1,
			},
		],
		[
			'2026-04-25_Fangliao (to Kenting).gpx',
			{
				name: 'Fangliao to Kenting',
				dLat: 0.3,
				dLon: -0.1,
				eleScale: 0.8,
				days: 2,
			},
		],
		[
			'2026-04-26 Taitung Coast.gpx',
			{
				name: 'Taitung Coast',
				dLat: 0.75,
				dLon: 0.35,
				eleScale: 1.1,
				days: 3,
			},
		],
		[
			'2026-04-27_Dulan-Chenggong.gpx',
			{
				name: 'Dulan-Chenggong',
				dLat: 0.95,
				dLon: 0.45,
				eleScale: 2.0,
				days: 4,
				keep: 140,
			},
		],
		[
			'2026-04-28_Hualien_Return.GPX',
			{
				name: 'Hualien Return',
				dLat: 1.9,
				dLon: 0.85,
				eleScale: 0.6,
				days: 5,
			},
		],
	],
	'gpx-cycling-japan': [
		[
			'2025-10-03_Shimanami_Kaidō.gpx',
			{
				name: 'Shimanami Kaidō',
				dLat: 12.3,
				dLon: 12.4,
				eleScale: 1.2,
				days: -202,
			},
		],
		[
			'2025-10-04_Ōmishima_Loop.gpx',
			{
				name: 'Ōmishima Loop',
				dLat: 12.25,
				dLon: 12.25,
				eleScale: 1.5,
				days: -201,
			},
		],
		[
			'2025-10-05_Onomichi.gpx',
			{
				name: 'Onomichi',
				dLat: 12.4,
				dLon: 12.45,
				eleScale: 0.9,
				days: -200,
				keep: 90,
			},
		],
		[
			'2025-10-06_Imabari (rest day).gpx',
			{
				name: 'Imabari rest day',
				dLat: 12.06,
				dLon: 12.25,
				eleScale: 0.3,
				days: -199,
				keep: 60,
			},
		],
		[
			'2025-10-07_Kurushima.gpx',
			{
				name: 'Kurushima',
				dLat: 12.1,
				dLon: 12.3,
				eleScale: 1.0,
				days: -198,
			},
		],
	],
	'gpx-day-rides': [
		[
			'2025-05-01_Unused.gpx',
			{
				name: 'Unused',
				dLat: -55.9,
				dLon: 30.2,
				eleScale: 1,
				days: -357,
			},
		],
		[
			'2025-06-14_Coast_Road.gpx',
			{
				name: 'Coast Road',
				dLat: -55.8,
				dLon: 30.3,
				eleScale: 1.3,
				days: -313,
			},
		],
		[
			'2025-07-20_Hills.gpx',
			{
				name: 'Hills',
				dLat: -55.7,
				dLon: 30.1,
				eleScale: 3.0,
				days: -277,
			},
		],
		[
			'2025-08-03_Lake_Loop.gpx',
			{
				name: 'Lake Loop',
				dLat: -55.85,
				dLon: 30.4,
				eleScale: 0.5,
				days: -263,
			},
		],
		[
			'2025-09-11_Café_Ride.gpx',
			{
				name: 'Café Ride',
				dLat: -55.75,
				dLon: 30.25,
				eleScale: 1.1,
				days: -224,
				keep: 120,
			},
		],
		[
			'Old ride.gpx',
			{
				name: 'Old ride',
				dLat: -55.95,
				dLon: 30.35,
				eleScale: 1.0,
				days: -700,
			},
		],
		[
			'2025-12-01_Short.gpx',
			{
				name: 'Short',
				dLat: -55.8,
				dLon: 30.2,
				eleScale: 1.0,
				days: -143,
				keep: 25,
			},
		],
	],
};

/** @type {Record<string, string>} Category names by slug. */
const categories = {
	'gpx-cycling-taiwan': 'GPX Cycling Taiwan',
	'gpx-cycling-japan': 'GPX Cycling Japan',
	'gpx-day-rides': 'GPX Day Rides',
};

/**
 * Posts: title, category slug, file, extra attributes, status and editor.
 *
 * @type {Array<[string, string, string, string, string, 'classic'|'block']>}
 */
const posts = [
	[
		'Day 1: Kenting Loop',
		'gpx-cycling-taiwan',
		'2026-04-23_Kenting_Loop.gpx',
		'',
		'publish',
		'classic',
	],
	[
		'Day 2: Hengchun Peninsula',
		'gpx-cycling-taiwan',
		'2026-04-24_Hengchun_Peninsula.gpx',
		' color="#ff0000" width="3"',
		'publish',
		'block',
	],
	[
		'Day 3: Fangliao to Kenting',
		'gpx-cycling-taiwan',
		'2026-04-25_Fangliao (to Kenting).gpx',
		'',
		'publish',
		'block',
	],
	[
		'Day 4: Taitung Coast',
		'gpx-cycling-taiwan',
		'2026-04-26 Taitung Coast.gpx',
		' width="7"',
		'publish',
		'classic',
	],
	[
		'Day 5: Dulan to Chenggong',
		'gpx-cycling-taiwan',
		'2026-04-27_Dulan-Chenggong.gpx',
		'',
		'draft',
		'block',
	],
	[
		'Day 6: Hualien and home',
		'gpx-cycling-taiwan',
		'2026-04-28_Hualien_Return.GPX',
		'',
		'publish',
		'block',
	],
	[
		'Shimanami Kaidō, day 1',
		'gpx-cycling-japan',
		'2025-10-03_Shimanami_Kaidō.gpx',
		' color="#0000ff"',
		'publish',
		'block',
	],
	[
		'Ōmishima',
		'gpx-cycling-japan',
		'2025-10-04_Ōmishima_Loop.gpx',
		'',
		'publish',
		'classic',
	],
	[
		'Onomichi',
		'gpx-cycling-japan',
		'2025-10-05_Onomichi.gpx',
		'',
		'publish',
		'block',
	],
	[
		'Rest day in Imabari',
		'gpx-cycling-japan',
		'2025-10-06_Imabari (rest day).gpx',
		'',
		'private',
		'block',
	],
	[
		'Kurushima bridge',
		'gpx-cycling-japan',
		'2025-10-07_Kurushima.gpx',
		'',
		'publish',
		'block',
	],
	[
		'Along the coast road',
		'gpx-day-rides',
		'2025-06-14_Coast_Road.gpx',
		'',
		'publish',
		'classic',
	],
	[
		'Into the hills',
		'gpx-day-rides',
		'2025-07-20_Hills.gpx',
		' color="#f80"',
		'publish',
		'block',
	],
	[
		'Lake loop',
		'gpx-day-rides',
		'2025-08-03_Lake_Loop.gpx',
		'',
		'publish',
		'block',
	],
	[
		'Coffee stop',
		'gpx-day-rides',
		'2025-09-11_Café_Ride.gpx',
		'',
		'publish',
		'block',
	],
	[
		'An old ride',
		'gpx-day-rides',
		'Old ride.gpx',
		'',
		'publish',
		'classic',
	],
	[
		'A short one',
		'gpx-day-rides',
		'2025-12-01_Short.gpx',
		'',
		'publish',
		'block',
	],
];

/** Index of the post that names its category by slug, as term_exists() allows. */
const BY_SLUG = 11;

rmSync( out, { recursive: true, force: true } );
mkdirSync( path.join( root, 'wp-content/plugins' ), { recursive: true } );
cpSync( gpxViewer, path.join( root, 'wp-content/plugins/gpx-viewer' ), {
	recursive: true,
} );
// The checklist's backup steps copy wp-config.php; the real one is inside Playground.
writeFileSync(
	path.join( root, 'wp-config.php' ),
	"<?php\n// Rehearsal stand-in. The site's real wp-config.php is inside WordPress Playground.\n"
);

for ( const [ slug, files ] of Object.entries( library ) ) {
	const dir = path.join( root, 'wp-content/uploads/gpx', slug );
	mkdirSync( dir, { recursive: true } );

	for ( const [ file, spec ] of files ) {
		writeFileSync(
			path.join( dir, file ),
			spec ? variant( spec ) : kenting
		);
	}
}

const theme = '/wordpress/wp-content/themes/rehearsal-classic';
const themeHtml = [
	'<!DOCTYPE html>',
	'<html <?php language_attributes(); ?>><head><meta charset="<?php bloginfo( \'charset\' ); ?>"><meta name="viewport" content="width=device-width, initial-scale=1"><?php wp_head(); ?></head>',
	"<body <?php body_class(); ?>><?php wp_body_open(); ?><header><a href=\"<?php echo esc_url( home_url( '/' ) ); ?>\"><?php bloginfo( 'name' ); ?></a></header>",
	'<?php while ( have_posts() ) : the_post(); ?><article><h1><a href="<?php the_permalink(); ?>"><?php the_title(); ?></a></h1><?php is_singular() ? the_content() : the_excerpt(); ?></article><?php endwhile; ?>',
	'<?php wp_footer(); ?></body></html>',
	'',
].join( '\n' );

/** @type {Array<Record<string, unknown>>} Blueprint steps. */
const steps = [
	{ step: 'mkdir', path: theme },
	{
		step: 'writeFile',
		path: `${ theme }/style.css`,
		data: "/*\nTheme Name: Rehearsal Classic\nDescription: Minimal classic theme standing in for the blog's own theme.\nVersion: 1.0\n*/\nbody{font-family:sans-serif;max-width:900px;margin:0 auto;padding:1em}\n",
	},
	{ step: 'writeFile', path: `${ theme }/index.php`, data: themeHtml },
	{
		step: 'wp-cli',
		command: [ 'wp', 'theme', 'activate', 'rehearsal-classic' ],
	},
	{
		step: 'wp-cli',
		command: [
			'wp',
			'option',
			'update',
			'blogname',
			'Sprocketry (rehearsal copy)',
		],
	},
	{ step: 'wp-cli', command: [ 'wp', 'plugin', 'activate', 'gpx-viewer' ] },
	{
		step: 'wp-cli',
		command: [
			'wp',
			'option',
			'update',
			'gpx_viewer_options',
			'{"map_type":"otm","def_pos_lat":"22.0","def_pos_lon":"120.7","distance_unit":"km","height_unit":"m","step_min":"50","min_xy_derivation":"8","min_el_derivation":"4"}',
			'--format=json',
		],
	},
];

for ( const [ slug, name ] of Object.entries( categories ) ) {
	steps.push( {
		step: 'wp-cli',
		command: [
			'wp',
			'term',
			'create',
			'category',
			name,
			`--slug=${ slug }`,
		],
	} );
}

posts.forEach( ( [ title, slug, file, extra, status, editor ], index ) => {
	const category = index === BY_SLUG ? slug : categories[ slug ];
	const shortcode = `[gpx-view category="${ category }" gpx-file="${ file }"${ extra }]`;
	const body =
		editor === 'block'
			? `<!-- wp:paragraph -->\n<p>Notes from the ride.</p>\n<!-- /wp:paragraph -->\n\n<!-- wp:shortcode -->\n${ shortcode }\n<!-- /wp:shortcode -->\n\n<!-- wp:paragraph -->\n<p>More notes.</p>\n<!-- /wp:paragraph -->`
			: `Notes from the ride.\n\n${ shortcode }\n\nMore notes.`;
	const date = `2026-0${ 1 + ( index % 9 ) }-1${ index % 10 } 10:00:00`;

	steps.push( {
		step: 'wp-cli',
		command: [
			'wp',
			'post',
			'create',
			`--post_title=${ title }`,
			`--post_content=${ body }`,
			`--post_status=${ status }`,
			`--post_category=${ slug }`,
			`--post_date=${ date }`,
		],
	} );
} );

steps.push(
	{
		step: 'wp-cli',
		command: [
			'wp',
			'post',
			'create',
			'--post_type=page',
			'--post_title=Routes',
			'--post_status=publish',
			'--post_content=<!-- wp:paragraph -->\n<p>My favourite loop:</p>\n<!-- /wp:paragraph -->\n\n<!-- wp:shortcode -->\n[gpx-view category="GPX Day Rides" gpx-file="2025-08-03_Lake_Loop.gpx"]\n<!-- /wp:shortcode -->',
		],
	},
	{
		step: 'wp-cli',
		command: [
			'wp',
			'post',
			'create',
			'--post_title=A post without a map',
			'--post_content=Just words.',
			'--post_status=publish',
		],
	},
	// Last: setting permalinks earlier crashes the blueprint ("memory access out of bounds").
	{
		step: 'setSiteOptions',
		options: { permalink_structure: '/%year%/%monthnum%/%postname%/' },
	},
	{ step: 'wp-cli', command: [ 'wp', 'option', 'delete', 'rewrite_rules' ] },
	{
		step: 'wp-cli',
		command: [
			'wp',
			'post',
			'create',
			'--post_title=Rehearsal ready',
			'--post_content=Last post the setup creates.',
			'--post_status=publish',
		],
	}
);

writeFileSync(
	path.join( out, 'blueprint.json' ),
	JSON.stringify(
		{
			$schema: 'https://playground.wordpress.net/blueprint-schema.json',
			login: false,
			steps,
		},
		null,
		'\t'
	)
);

process.stdout.write(
	[
		`Built ${ root }`,
		'Start the site from the repository (allow about 2 minutes; it is ready when "Rehearsal ready" is the newest post):',
		`  node_modules/.bin/wp-playground-cli server --php=8.3 --wp=7.1 --port=9430 \\`,
		`    --mount=${ root }/wp-content/plugins:/wordpress/wp-content/plugins \\`,
		`    --mount=${ root }/wp-content/uploads/gpx:/wordpress/wp-content/uploads/gpx \\`,
		`    --blueprint=${ path.join( out, 'blueprint.json' ) }`,
		'',
	].join( '\n' )
);
