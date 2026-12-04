<?php
/**
 * Translated text for the viewer and the admin pages' scripts.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Rendering;

use Sprocketry\Routes\Settings\FieldRules;
use Sprocketry\Routes\Upload\NameRules;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * All user-visible text, translated on the server so the browser module
 * needs no translation machinery. Placeholders in braces (e.g. {distance})
 * are filled in by the browser.
 */
final class Strings {

	/**
	 * Text for the browser module, keyed by the name the module uses.
	 *
	 * @return array<string, string>
	 */
	public static function for_browser(): array {
		return array(
			'unavailable'         => self::unavailable(),
			'noElevation'         => __( 'No elevation data in this track.', 'sprocketry-routes' ),
			'chartLabel'          => __( 'Elevation chart. Use the left and right arrow keys to move along the route.', 'sprocketry-routes' ),
			'distanceAxis'        => __( 'Distance', 'sprocketry-routes' ),
			'elevationAxis'       => __( 'Elevation', 'sprocketry-routes' ),
			/* translators: A chart axis title. {name} is "Distance" or "Elevation", {unit} its unit symbol, e.g. "Distance (km)". */
			'axisTitle'           => __( '{name} ({unit})', 'sprocketry-routes' ),
			/* translators: Readout shown while hovering the chart. {distance} and {elevation} are filled in, e.g. "23.4 km · 85 m". */
			'readout'             => __( '{distance} · {elevation}', 'sprocketry-routes' ),
			/* translators: Readout with the gradient, e.g. "23.4 km · 85 m · 6%". */
			'readoutGradient'     => __( '{distance} · {elevation} · {gradient}', 'sprocketry-routes' ),
			'legendTitle'         => __( 'Gradient', 'sprocketry-routes' ),
			/* translators: Name of the steepest descending gradient band, shown in the chart legend. */
			'bandDescent3'        => __( 'Steep descent', 'sprocketry-routes' ),
			'bandDescent2'        => __( 'Descent', 'sprocketry-routes' ),
			'bandDescent1'        => __( 'Gentle descent', 'sprocketry-routes' ),
			'bandFlat'            => __( 'Flat', 'sprocketry-routes' ),
			'bandClimb1'          => __( 'Gentle climb', 'sprocketry-routes' ),
			'bandClimb2'          => __( 'Climb', 'sprocketry-routes' ),
			/* translators: Name of the steepest climbing gradient band, shown in the chart legend. */
			'bandClimb3'          => __( 'Steep climb', 'sprocketry-routes' ),
			/* translators: Legend entry. {name} is a band name; {from} and {to} are gradients, e.g. "Climb (5% to 8%)". */
			'rangeBetween'        => __( '{name} ({from} to {to})', 'sprocketry-routes' ),
			/* translators: Legend entry for the steepest climbing band used. {name} is a band name; {from} is a gradient, e.g. "Steep climb (8% and over)". */
			'rangeClimbOpen'      => __( '{name} ({from} and over)', 'sprocketry-routes' ),
			/* translators: Legend entry for the steepest descending band used. {name} is a band name; {from} is a gradient, e.g. "Steep descent (-7% or steeper)". */
			'rangeDescentOpen'    => __( '{name} ({from} or steeper)', 'sprocketry-routes' ),
			/* translators: Text of the button that shows or hides gradient colours on the chart. */
			'gradientToggle'      => __( 'Gradient', 'sprocketry-routes' ),
			'gradientToggleHint'  => __( 'Show or hide gradient colours', 'sprocketry-routes' ),
			/* translators: Note under the gradient legend. {span} is a length with unit, e.g. "200 m". */
			'gradientNote'        => __( 'Gradients are worked out over {span} sections.', 'sprocketry-routes' ),
			/* translators: Accessible name and tooltip of the chart's zoom-in button. */
			'chartZoomIn'         => __( 'Zoom in on the chart', 'sprocketry-routes' ),
			/* translators: Accessible name and tooltip of the chart's zoom-out button. */
			'chartZoomOut'        => __( 'Zoom out on the chart', 'sprocketry-routes' ),
			/* translators: Text of the button that returns a zoomed chart and map to the whole route. */
			'wholeRoute'          => __( 'Whole route', 'sprocketry-routes' ),
			'wholeRouteHint'      => __( 'Show the whole route on the chart and map', 'sprocketry-routes' ),
			/* translators: Figures for the stretch of the route shown when zoomed. {distance} is a length; {gain} and {loss} are heights with unit, e.g. "Section: 13.5 km · +340 m · −120 m". */
			'sectionFigures'      => __( 'Section: {distance} · +{gain} · −{loss}', 'sprocketry-routes' ),
			/* translators: Shown above the stretch being dragged over on the chart. {from} and {to} are distances with unit, e.g. "12.0 km – 25.5 km". */
			'dragRange'           => __( '{from} – {to}', 'sprocketry-routes' ),
			/* translators: Announced to screen readers after zooming. {from}, {to} and {total} are distances with unit. */
			'zoomShowing'         => __( 'Showing {from} to {to} of {total}.', 'sprocketry-routes' ),
			/* translators: Announced to screen readers after zooming out to the whole route. */
			'zoomWhole'           => __( 'Showing the whole route.', 'sprocketry-routes' ),
			/* translators: Label of a ride on a Trip overview map, e.g. "Ride 3". {number} is the ride's number. */
			'rideNumber'          => __( 'Ride {number}', 'sprocketry-routes' ),
			/* translators: A ride's figures in a Trip overview's list. {distance} is a length; {gain} a height with unit, e.g. "42.8 km · +338 m". */
			'rideFigures'         => __( '{distance} · +{gain}', 'sprocketry-routes' ),
			/* translators: Totals of a Trip overview. {rides} is a number of rides; {distance} a length; {gain} a height with unit. */
			'tripTotals'          => __( 'Rides: {rides} · Distance: {distance} · Climbing: {gain}', 'sprocketry-routes' ),
			/* translators: Text of the button that shows every ride of a Trip overview again. */
			'allRides'            => __( 'All rides', 'sprocketry-routes' ),
			'allRidesHint'        => __( 'Show every ride on the map', 'sprocketry-routes' ),
			'chooseRide'          => __( 'Choose a ride to see its elevation profile.', 'sprocketry-routes' ),
			/* translators: Announced to screen readers when a ride is picked. {number} is its number; {name} its name. */
			'ridePicked'          => __( 'Showing ride {number}: {name}.', 'sprocketry-routes' ),
			/* translators: Announced to screen readers when every ride is shown again. */
			'allRidesShown'       => __( 'Showing all rides.', 'sprocketry-routes' ),
			'rideUnavailable'     => __( 'Route not available', 'sprocketry-routes' ),
			/* translators: Shown to editors when one ride of a Trip overview can't be read. {name} is the ride's name; {reason} a technical explanation. */
			'rideInvalidFile'     => __( 'The GPX file of {name} could not be read: {reason}', 'sprocketry-routes' ),
			/* translators: Screen-reader name of a distance marker on the map, e.g. "10 km". */
			'markerLabel'         => __( '{distance} along the route', 'sprocketry-routes' ),
			/* translators: Accessible name of the units button; it must start with the button's visible text ("km / mi" below) so speech input can reach it (WCAG 2.5.3). */
			'unitSwitch'          => __( 'km / mi: show distances in miles and feet', 'sprocketry-routes' ),
			/* translators: Text of the units button: the two units it switches between. */
			'unitSwitchText'      => __( 'km / mi', 'sprocketry-routes' ),
			/* translators: Chart summary for screen readers. {distance} is a distance with unit. */
			'summaryRoute'        => __( 'Elevation profile of {distance}.', 'sprocketry-routes' ),
			/* translators: Chart summary. {start} and {finish} are elevations with unit. */
			'summaryEnds'         => __( 'Starts at {start} and finishes at {finish}.', 'sprocketry-routes' ),
			/* translators: Chart summary. {low} and {high} are elevations; {lowAt} and {highAt} are distances along the route. */
			'summaryExtremes'     => __( 'Lowest point {low} at {lowAt}; highest point {high} at {highAt}.', 'sprocketry-routes' ),
			/* translators: Chart summary. {gain} and {loss} are elevations with unit. */
			'summaryClimb'        => __( 'Total climb {gain}, total descent {loss}.', 'sprocketry-routes' ),
			/* translators: Chart summary. {gradient} is a percentage; {at} is a distance along the route. */
			'summarySteepest'     => __( 'Steepest section {gradient} at {at}.', 'sprocketry-routes' ),
			/* translators: Chart summary when the file has no elevations. {distance} is a distance with unit. */
			'summaryNoElevation'  => __( 'Route of {distance}. This track has no elevation data.', 'sprocketry-routes' ),
			/* translators: Duration, e.g. "5 h 46 min". {hours} and {minutes} are numbers. */
			'duration'            => __( '{hours} h {minutes} min', 'sprocketry-routes' ),
			'notAvailable'        => '—',
			'resetView'           => __( 'Reset map view', 'sprocketry-routes' ),
			'enterFullscreen'     => __( 'Show map full screen', 'sprocketry-routes' ),
			'exitFullscreen'      => __( 'Exit full screen', 'sprocketry-routes' ),
			'toggleChart'         => __( 'Show or hide the elevation chart', 'sprocketry-routes' ),
			'zoomIn'              => __( 'Zoom in', 'sprocketry-routes' ),
			'zoomOut'             => __( 'Zoom out', 'sprocketry-routes' ),
			'mapLayers'           => __( 'Map layers', 'sprocketry-routes' ),
			'start'               => __( 'Start', 'sprocketry-routes' ),
			'finish'              => __( 'Finish', 'sprocketry-routes' ),
			'waypoint'            => __( 'Waypoint', 'sprocketry-routes' ),
			'scrollHint'          => __( 'Use Ctrl + scroll to zoom the map', 'sprocketry-routes' ),
			'scrollHintMac'       => __( 'Use ⌘ + scroll to zoom the map', 'sprocketry-routes' ),
			'touchHint'           => __( 'Use two fingers to move the map', 'sprocketry-routes' ),
			'editorsOnly'         => self::editors_only(),
			/* translators: Shown to editors when the GPX file cannot be read. {reason} is a technical explanation. */
			'invalidFile'         => __( 'The GPX file could not be read: {reason}', 'sprocketry-routes' ),
			'reasonMalformed'     => __( 'the file is not well-formed XML', 'sprocketry-routes' ),
			'reasonNotGpx'        => __( 'the file is not a GPX file', 'sprocketry-routes' ),
			/* translators: Why a GPX file can't be read. {point} is the number of the bad point. */
			'reasonBadCoordinate' => __( 'point {point} has missing or out-of-range coordinates', 'sprocketry-routes' ),
			'reasonTooFewPoints'  => __( 'the file has fewer than two track or route points', 'sprocketry-routes' ),
			/* translators: Why a GPX file can't be read. {status} is an HTTP status code such as 404. */
			'reasonDownload'      => __( 'the file could not be downloaded (HTTP {status})', 'sprocketry-routes' ),
			/* translators: Data warning for editors. {km} is the distance along the route where the problem is. */
			'warnElevation'       => __( 'Implausible elevation at {km} km.', 'sprocketry-routes' ),
			/* translators: Data warning for editors. {km} is the distance along the route. */
			'warnTimeBackward'    => __( 'Timestamps go backwards at {km} km.', 'sprocketry-routes' ),
			/* translators: Data warning for editors. {km} is the distance along the route. */
			'warnTimeFuture'      => __( 'Timestamp in the future at {km} km.', 'sprocketry-routes' ),
			/* translators: Data warning for editors. {km} is the distance along the route, {speed} a speed in km/h. */
			'warnSpeed'           => __( 'Implausible speed of {speed} km/h at {km} km (possible GPS glitch).', 'sprocketry-routes' ),
			/* translators: Data warning for editors. {km} is the distance along the route, {jump} a distance in metres. */
			'warnJump'            => __( 'Jump of {jump} m between consecutive points at {km} km.', 'sprocketry-routes' ),
			/* translators: Data warning for editors. {count} is a number of segments. */
			'warnEmptySegment'    => __( 'Empty track segments ignored: {count}.', 'sprocketry-routes' ),
			/* translators: Data warning for editors. {count} is a number of points. */
			'warnTimeMissing'     => __( 'Points with missing or unreadable timestamps: {count}.', 'sprocketry-routes' ),
		);
	}

	/**
	 * Text for the shortcode check page, used by the server and the browser
	 * module alike so both word the summary the same way.
	 *
	 * @return array<string, string>
	 */
	public static function for_check_page(): array {
		$data_keys = array( 'invalidFile', 'reasonMalformed', 'reasonNotGpx', 'reasonBadCoordinate', 'reasonTooFewPoints', 'reasonDownload', 'warnElevation', 'warnTimeBackward', 'warnTimeFuture', 'warnSpeed', 'warnJump', 'warnEmptySegment', 'warnTimeMissing' );

		return array_intersect_key( self::for_browser(), array_flip( $data_keys ) ) + array(
			/* translators: Before each problem on the shortcode check page. {severity} is e.g. "Error". */
			'severityLabel'   => __( '{severity}:', 'sprocketry-routes' ),
			'severityError'   => __( 'Error', 'sprocketry-routes' ),
			'severityWarning' => __( 'Warning', 'sprocketry-routes' ),
			'severityData'    => __( 'Data', 'sprocketry-routes' ),
			'severityNote'    => __( 'Note', 'sprocketry-routes' ),
			'noProblems'      => __( 'No problems', 'sprocketry-routes' ),
			/* translators: Summary of the shortcode check. {posts} and {maps} are numbers. */
			'summaryTotals'   => __( 'Posts checked: {posts}. Maps: {maps}.', 'sprocketry-routes' ),
			/* translators: Summary of the shortcode check. Each placeholder is a number. */
			'summaryCounts'   => __( 'Errors: {errors}. Warnings: {warnings}. Data problems: {data}.', 'sprocketry-routes' ),
			'summaryNone'     => __( 'No problems found.', 'sprocketry-routes' ),
			/* translators: {notes} is a number. */
			'summaryNotes'    => __( 'Notes: {notes}.', 'sprocketry-routes' ),
			/* translators: {count} is a number of files. */
			'checkingFiles'   => __( 'Checking the contents of the GPX files ({count})…', 'sprocketry-routes' ),
			'filesChecked'    => __( 'The contents of every GPX file used have been checked.', 'sprocketry-routes' ),
			'filesUnchecked'  => __( 'GPX file contents are checked by your browser once this page has loaded.', 'sprocketry-routes' ),
		);
	}

	/**
	 * Fills {placeholders} in a template, as the browser modules do.
	 *
	 * @param string                    $template Template.
	 * @param array<string, string|int> $values   Values by placeholder name.
	 * @return string
	 */
	public static function fill( string $template, array $values ): string {
		$pairs = array();

		foreach ( $values as $name => $value ) {
			$pairs[ '{' . $name . '}' ] = (string) $value;
		}

		return strtr( $template, $pairs );
	}

	/**
	 * Text for the GPX Files admin page's browser module.
	 *
	 * @return array<string, string>
	 */
	public static function for_admin(): array {
		return array(
			'reading'             => __( 'Reading the file…', 'sprocketry-routes' ),
			/* translators: {limit} is a size in MB. */
			'tooLarge'            => __( 'The file is larger than {limit} MB.', 'sprocketry-routes' ),
			/* translators: {limit} is a number of points. */
			'tooManyPoints'       => __( 'The file has more than {limit} points.', 'sprocketry-routes' ),
			'zeroDistance'        => __( 'The track covers no distance: all its points are in the same place.', 'sprocketry-routes' ),
			/* translators: {reason} is a technical explanation. */
			'unreadable'          => __( 'This file can\'t be used: {reason}.', 'sprocketry-routes' ),
			/* translators: {encoding} is the name of a character encoding, e.g. "ISO-8859-1". */
			'encodingUnknown'     => __( 'This file can\'t be used: it is written in the {encoding} character encoding, which can\'t be read.', 'sprocketry-routes' ),
			/* translators: {encoding} is the name of a character encoding, e.g. "UTF-8". */
			'encodingInvalid'     => __( 'This file can\'t be used: its text doesn\'t match its declared character encoding ({encoding}).', 'sprocketry-routes' ),
			'readFailed'          => __( 'The file couldn\'t be read. Choose it again.', 'sprocketry-routes' ),
			'rowPoints'           => __( 'Points', 'sprocketry-routes' ),
			'rowSize'             => __( 'File size', 'sprocketry-routes' ),
			'rowDistance'         => __( 'Distance', 'sprocketry-routes' ),
			'rowGainLoss'         => __( 'Elevation gain / loss', 'sprocketry-routes' ),
			/* translators: Elevation gain and loss in the upload comparison table, e.g. "120 m / 95 m". */
			'gainLoss'            => __( '{gain} / {loss}', 'sprocketry-routes' ),
			'rowDuration'         => __( 'Duration', 'sprocketry-routes' ),
			/* translators: Shown in the comparison table's Change column when timestamps are removed, so the reduced file has no duration. */
			'durationRemoved'     => __( 'Removed', 'sprocketry-routes' ),
			'checkEndpoints'      => __( 'Start and end of every segment unchanged', 'sprocketry-routes' ),
			'checkTolerance'      => __( 'Every removed point within the tolerances', 'sprocketry-routes' ),
			'checkNotLarger'      => __( 'No more points than the original', 'sprocketry-routes' ),
			'passed'              => __( 'Passed', 'sprocketry-routes' ),
			'failed'              => __( 'Failed', 'sprocketry-routes' ),
			/* translators: {change} is a percentage, e.g. "-2.5 %". */
			'warnDistanceChange'  => __( 'The distance changes by {change}. Acknowledge to save anyway.', 'sprocketry-routes' ),
			/* translators: {change} is a percentage. */
			'warnGainChange'      => __( 'The elevation gain changes by {change}. Acknowledge to save anyway.', 'sprocketry-routes' ),
			'acknowledge'         => __( 'I have checked this', 'sprocketry-routes' ),
			/* translators: A data warning followed by the tick box's label. {warning} is the warning, {acknowledge} "I have checked this". */
			'acknowledgeLine'     => __( '{warning} {acknowledge}', 'sprocketry-routes' ),
			/* translators: One line of the reduction checks. {check} names the check, {result} is "Passed" or "Failed". */
			'checkResult'         => __( '{check}: {result}', 'sprocketry-routes' ),
			'warningsHeading'     => __( 'Warnings to acknowledge', 'sprocketry-routes' ),
			/* translators: Replace confirmation. {size} and {date} describe the existing file. */
			'replace'             => __( 'Replace the existing file of this name ({size}, saved {date})', 'sprocketry-routes' ),
			'fileNameEmpty'       => __( 'Enter a file name.', 'sprocketry-routes' ),
			/* translators: %d: maximum number of characters. */
			'fileNameTooLong'     => sprintf( __( 'The file name must be at most %d characters.', 'sprocketry-routes' ), NameRules::MAX_FILE_NAME_LENGTH ),
			'fileNameBytes'       => __( 'The file name is too long for the server; shorten it.', 'sprocketry-routes' ),
			'fileNameExtension'   => __( 'The file name must end in .gpx.', 'sprocketry-routes' ),
			'fileNameCharacters'  => __( 'Use only letters, digits, spaces and . _ ( ) -, starting with a letter or digit.', 'sprocketry-routes' ),
			'fileNameScript'      => __( 'The file name must not contain a script extension such as .php before .gpx.', 'sprocketry-routes' ),
			/* translators: %d: maximum number of characters. */
			'trackNameTooLong'    => sprintf( __( 'The track name must be at most %d characters.', 'sprocketry-routes' ), NameRules::MAX_TRACK_NAME_LENGTH ),
			'trackNameCharacters' => __( 'The track name must not contain tabs or line breaks.', 'sprocketry-routes' ),
			/* translators: 1: smallest tolerance, 2: largest tolerance, in metres. */
			'toleranceRange'      => vsprintf( __( 'Each tolerance must be from %1$s to %2$s m.', 'sprocketry-routes' ), FieldRules::tolerance_limits() ),
			'saving'              => __( 'Saving…', 'sprocketry-routes' ),
			/* translators: {file}, {size} and {points} describe the saved file. */
			'saved'               => __( 'Saved {file} ({size}, {points} points). Shortcode:', 'sprocketry-routes' ),
			'copy'                => __( 'Copy shortcode', 'sprocketry-routes' ),
			'copied'              => __( 'Copied', 'sprocketry-routes' ),
			'copyFailed'          => __( 'Could not copy; select the shortcode and copy it yourself', 'sprocketry-routes' ),
			'actionFailed'        => __( 'The action could not be completed. Reload the page and try again.', 'sprocketry-routes' ),
			'saveFailed'          => __( 'The file could not be saved. Nothing was changed.', 'sprocketry-routes' ),
			'protected'           => __( 'Protected: GPX files are always downloaded, and nothing else in the folder can be fetched.', 'sprocketry-routes' ),
			'unchecked'           => __( 'Not checked yet: upload a file first.', 'sprocketry-routes' ),
			'broken'              => __( 'Problem: the server could not serve a GPX file, so maps may not work. Remove the "Sprocketry Routes" block from wp-content/uploads/gpx/.htaccess and ask your host which rules are allowed.', 'sprocketry-routes' ),
			/* translators: {missing} is a list of missing protections. */
			'notProtected'        => __( 'Not protected: {missing}.', 'sprocketry-routes' ),
			'missingDownload'     => __( 'files are not forced to download', 'sprocketry-routes' ),
			'missingType'         => __( 'files are not sent as GPX', 'sprocketry-routes' ),
			'missingNosniff'      => __( 'browsers may treat files as web pages', 'sprocketry-routes' ),
			'missingListing'      => __( 'the folder can be listed', 'sprocketry-routes' ),
		) + self::for_browser();
	}

	/**
	 * Message readers see when a map cannot be shown.
	 *
	 * @return string
	 */
	public static function unavailable(): string {
		return __( 'This route map is unavailable.', 'sprocketry-routes' );
	}

	/**
	 * Heading of the notice block shown only to editors.
	 *
	 * @return string
	 */
	public static function editors_only(): string {
		return __( 'Sprocketry Routes: visible to editors only', 'sprocketry-routes' );
	}
}
