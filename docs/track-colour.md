# Default track colour: analysis

The built-in default track colour is dark magenta `#8b008b`, chosen by the product manager on 2026-12-04 from three proposals (`docs/decisions.md`). This note keeps the analysis behind the choice, so it can be revisited without measuring again. The default lives in `Settings\Schema` (`color`), the `--spr-routes-track-color` custom property in both stylesheets, and the fallbacks in `admin/preview-map.js` and `admin/upload-page.js`.

## Requirements

- **Stands out on OpenStreetMap,** the default map provider (OSM Carto style).
- **WCAG 2.2 SC 1.4.11 (non-text contrast):** at least 3:1 against the colours next to the track. Measured against every area fill and road colour the track commonly crosses.
- **No clash with the plugin's own marks:** the position dot and finish marker are red (`#d63638`, `#b32d2e`) and the start marker is green (`#1e7e34`). All three have white outlines, so contrast with the track is handled, but a red or green track would hide them.
- **Colour vision deficiency:** still distinct from forest, sea and roads with red–green colour blindness.

## Method

The tiles of two views were decoded pixel by pixel in the browser (zoom 12, as given by the product manager):

- **Trieste/Koper** (`#map=12/45.5992/13.7221`, 35 tiles): forest `#add19e` 26.2 %, sea `#aad3df` 23.6 %, scrub `#c8d7ab` 2.3 %, grass `#cdebb1` 1.8 %, land `#f2efe9` 1.8 %, then suburbs, farmland and roads. Coastline, national borders, pink motorways and orange main roads.
- **Canberra** (`#map=12/-35.3176/149.1341`, 30 tiles): land `#f2efe9` 37.3 %, forest `#add19e` 16.7 %, grass `#cdebb0` 9.0 %, suburbs `#dddddd` about 3 %, military `#f3e2dc` 1.2 %, water `#aad3df` 0.8 %, darker greens `#b3c799` and `#93c586` about 0.5 % each.

Borders are drawn as a pale, greyish mauve (around `#997a9a`) covering under 0.1 % of either view. The rest of each view is mostly anti-aliased edges, labels and road casings.

Contrast is the WCAG ratio, (L1 + 0.05) / (L2 + 0.05), from relative luminance. Colour vision deficiency was simulated with the Machado et al. (2009) matrices at full severity, and colour difference is CIE76 ΔE in CIELAB.

## The three proposals

Contrast against each map colour (OSM Carto values):

| Map colour | Hex | Dark magenta `#8b008b` | Royal blue `#1a3bb3` | Deep violet `#5b2a9e` | Old default `#00ff00` |
|---|---|---|---|---|---|
| Land | `#f2efe9` | 7.41 | 7.89 | 8.06 | 1.20 |
| Sea, lakes | `#aad3df` | 5.30 | 5.64 | 5.77 | 1.17 |
| Forest | `#add19e` | 5.02 | 5.34 | 5.46 | 1.24 |
| Scrub | `#c8d7ab` | 5.57 | 5.93 | 6.06 | 1.11 |
| Grass | `#cdebb0` | 6.52 | 6.94 | 7.10 | 1.05 |
| Darker park green | `#93c586` | 4.28 | 4.56 | 4.66 | 1.45 |
| Meadow green | `#b3c799` | 4.67 | 4.98 | 5.09 | 1.33 |
| Farmland | `#eef0d5` | 7.31 | 7.78 | 7.96 | 1.18 |
| Suburbs | `#dddddd` | 6.26 | 6.66 | 6.81 | 1.01 |
| Military | `#f3e3dd` | 6.82 | 7.26 | 7.42 | 1.10 |
| Motorway | `#e892a2` | 3.67 | 3.91 | 3.99 | 1.69 |
| Trunk road | `#f9b29c` | 4.81 | 5.12 | 5.23 | 1.29 |
| Primary road | `#fcd6a4` | 6.19 | 6.59 | 6.74 | 1.00 |
| Secondary road | `#f7fabf` | 7.84 | 8.35 | 8.54 | 1.27 |
| Track (brown) | `#d09056` | 3.16 | 3.36 | 3.44 | 1.96 |
| White | `#ffffff` | 8.50 | 9.05 | 9.25 | 1.37 |
| **Lowest** | | **3.16** | **3.36** | **3.44** | **1.00** |

Share of all pixels in each view against which the colour reaches 3:1 (the rest is mostly dark text and lines):

| | Dark magenta | Royal blue `#1a3bb3` | Deep violet `#5b2a9e` | Old default |
|---|---|---|---|---|
| Trieste/Koper | 95.9 % | about 97 % | about 95 % | 3.0 % |
| Canberra | 98.6 % | about 99 % | about 98 % | 0.6 % |

(Exact shares were measured for `#8b008b` and `#00ff00`; the other two are from close neighbours: `#1a237e`/`#003f9e` for blue, `#5e35b1`/`#6a1b9a` for violet.)

How each one compares:

1. **Dark magenta `#8b008b` (chosen).** No OSM Carto feature uses a saturated magenta, so it stands out most; it is also the usual colour of a course line on GPS units. ΔE 93 from sea, 114 from forest, 64 from motorway pink. With deuteranopia it looks like a muted blue (`#355288`), still ΔE 51 from sea and 70 from forest. Its weakest pairs are brown tracks (3.16) and motorways (3.67).
2. **Royal blue `#1a3bb3`.** The most robust with colour blindness (it stays blue: ΔE 76 from sea and 101 from forest under deuteranopia), and the widest distance from motorways (ΔE 82). Same hue family as water, though much darker (5.6:1 against the sea).
3. **Deep violet `#5b2a9e`.** The highest contrast of the three, but quieter, and the closest in hue to the mauve borders. Under deuteranopia it looks much like the royal blue.

## Rejected

- **Reds** (`#b71c1c`, `#c62828`, `#d32f2f`): would hide the red position dot and finish marker; also close to motorway pink.
- **Oranges and browns** (`#e65100`, `#d84315`, `#b54a00`, `#a14200`, `#8a4b00`): none reaches 3:1 against motorways and tracks; dark enough to pass, they stop reading as orange. Close to main roads and tracks in hue.
- **Greens and teal** (`#00ff00`, `#00695c`): blend into forest and grass, and hide the green start marker. Bright green fails WCAG against every map colour.
- **Lighter blues and magentas** (`#1565c0`, `#1d4ed8`, `#0072b2`, `#a0009a`, `#b0008f`, `#ff00ff`): below 3:1 against tracks or motorways.
- **Navy and near-black** (`#1a237e`, `#003f9e`, `#222222`): pass easily but read as map lines and text rather than a route.

## Checking another colour

Run this with Node, giving one or more colours, to get the same contrast table:

```js
// node contrast.mjs '#8b008b' '#1a3bb3'
const lin = ( v ) => ( ( v /= 255 ) <= 0.04045 ? v / 12.92 : ( ( v + 0.055 ) / 1.055 ) ** 2.4 );
const lum = ( h ) => {
	const n = parseInt( h.slice( 1 ), 16 );
	return 0.2126 * lin( ( n >> 16 ) & 255 ) + 0.7152 * lin( ( n >> 8 ) & 255 ) + 0.0722 * lin( n & 255 );
};
const ratio = ( a, b ) => {
	const [ x, y ] = [ lum( a ), lum( b ) ];
	return ( Math.max( x, y ) + 0.05 ) / ( Math.min( x, y ) + 0.05 );
};
const map = {
	land: '#f2efe9', sea: '#aad3df', forest: '#add19e', scrub: '#c8d7ab', grass: '#cdebb0',
	park: '#93c586', meadow: '#b3c799', farmland: '#eef0d5', suburbs: '#dddddd', military: '#f3e3dd',
	motorway: '#e892a2', trunk: '#f9b29c', primary: '#fcd6a4', secondary: '#f7fabf', track: '#d09056',
};
for ( const colour of process.argv.slice( 2 ) ) {
	const values = Object.entries( map ).map( ( [ name, hex ] ) => [ name, ratio( colour, hex ) ] );
	console.log( colour, values.map( ( [ n, v ] ) => `${ n } ${ v.toFixed( 2 ) }` ).join( ', ' ) );
	console.log( '  lowest', Math.min( ...values.map( ( [ , v ] ) => v ) ).toFixed( 2 ) );
}
```

A colour needs a lowest value of at least 3.00, and should avoid the red and green of the plugin's markers. If OSM Carto changes its colours, measure again; the values above are from 2026-12-04.
