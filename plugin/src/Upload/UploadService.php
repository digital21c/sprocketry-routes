<?php
/**
 * Handles one save request from the upload page.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Upload;

use Sprocketry\Routes\Gpx\GpxWriter;
use Sprocketry\Routes\Rendering\Format;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Validates a save request field by field, rebuilds the file and stores it.
 *
 * The REST endpoint (Rest\UploadController) checks the user's permission and
 * the nonce before this runs; this class does everything after that, so it
 * can be tested without WordPress's REST classes. Nothing is written unless
 * every check passes (CLAUDE.md, "Data integrity").
 */
final class UploadService {

	/**
	 * Creates the service.
	 *
	 * @param TrackPayloadReader $reader Checks the track data.
	 * @param GpxWriter          $writer Builds the file.
	 * @param TrackStore         $store  Writes the file.
	 */
	public function __construct(
		private readonly TrackPayloadReader $reader,
		private readonly GpxWriter $writer,
		private readonly TrackStore $store
	) {}

	/**
	 * Handles a request.
	 *
	 * @param array<mixed> $params Decoded JSON body.
	 * @return UploadResult HTTP status and response data.
	 */
	public function handle( array $params ): UploadResult {
		$slug      = $params['category'] ?? null;
		$file_name = $params['fileName'] ?? null;
		$name      = $params['trackName'] ?? '';
		$replace   = $params['replace'] ?? false;
		// No default: a missing choice must never keep timestamps by accident (timestamp removal design note, section 4).
		$no_times = $params['removeTimestamps'] ?? null;

		if ( ! is_string( $slug ) || ! is_string( $file_name ) || ! is_string( $name ) || ! is_bool( $replace ) || ! is_bool( $no_times ) ) {
			return UploadResult::invalid( __( 'The request is missing a category, file name, track name, replace choice or timestamp choice.', 'sprocketry-routes' ) );
		}

		$term = 1 === preg_match( NameRules::SLUG_PATTERN, $slug ) ? get_term_by( 'slug', $slug, 'category' ) : false;

		if ( ! $term instanceof \WP_Term ) {
			return UploadResult::invalid( __( 'Choose an existing category.', 'sprocketry-routes' ) );
		}

		$problem = NameRules::file_name_problem( $file_name ) ?? NameRules::track_name_problem( $name );

		if ( null !== $problem ) {
			return UploadResult::invalid( $problem );
		}

		$track = $this->reader->read( $name, $params['segments'] ?? null, $params['waypoints'] ?? null );

		if ( is_string( $track ) ) {
			return UploadResult::invalid( $track );
		}

		if ( $no_times && $track->has_times() ) {
			return UploadResult::invalid( __( 'Removing timestamps was chosen, but the track still contains them. Nothing was saved.', 'sprocketry-routes' ) );
		}

		$outcome = $this->store->save( $slug, $file_name, $this->writer->write( $track ), $track->point_count(), $replace, $no_times );

		if ( SaveOutcome::EXISTS === $outcome->status ) {
			// Its size and date let the upload page offer the replace
			// confirmation for a file saved after the page opened (CR-26).
			$existing = $this->store->existing( $slug, $file_name );

			return UploadResult::exists(
				sprintf(
					/* translators: %s: file name. */
					__( 'A file called "%s" already exists in this category. Confirm that you want to replace it.', 'sprocketry-routes' ),
					$file_name
				),
				Format::size( $existing['bytes'] ?? 0 ),
				Format::date_time( $existing['modified'] ?? 0 )
			);
		}

		if ( SaveOutcome::SAVED !== $outcome->status ) {
			return UploadResult::not_saved();
		}

		return UploadResult::saved(
			array(
				'category'  => $slug,
				'fileName'  => $file_name,
				'bytes'     => $outcome->bytes,
				'points'    => $outcome->points,
				'shortcode' => NameRules::minimal_shortcode( $term->name, $term->slug, $file_name ),
			)
		);
	}
}
