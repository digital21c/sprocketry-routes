<?php
/**
 * Tests for FileManager: rename, move, delete, restore and permanent delete
 * (file management design note, criteria 3–7 and 9–14).
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit\Files;

use Brain\Monkey\Functions;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\Attributes\UsesClass;
use Sprocketry\Routes\Files\FileManager;
use Sprocketry\Routes\Files\FileOutcome;
use Sprocketry\Routes\Files\FileUsage;
use Sprocketry\Routes\Files\PostUpdater;
use Sprocketry\Routes\Files\ShortcodeRewriter;
use Sprocketry\Routes\Files\UnfinishedAction;
use Sprocketry\Routes\Gpx\GpxFile;
use Sprocketry\Routes\Gpx\Library;
use Sprocketry\Routes\Gpx\LookupFailure;
use Sprocketry\Routes\Settings\Resolved;
use Sprocketry\Routes\Settings\Resolver;
use Sprocketry\Routes\Settings\Schema;
use Sprocketry\Routes\Settings\Setting;
use Sprocketry\Routes\Settings\SiteSettings;
use Sprocketry\Routes\Shortcode\Inspection;
use Sprocketry\Routes\Shortcode\MapInspector;
use Sprocketry\Routes\Shortcode\ShortcodeParser;
use Sprocketry\Routes\Tiles\Provider;
use Sprocketry\Routes\Tiles\Providers;
use Sprocketry\Routes\Upload\NameRules;
use Sprocketry\Routes\Upload\SaveOutcome;
use Sprocketry\Routes\Upload\TrackStore;
use Sprocketry\Routes\Tests\Support\WordPressShortcodes;

/**
 * Every action changes the library and the posts together, or nothing.
 */
#[CoversClass( FileManager::class )]
#[CoversClass( FileOutcome::class )]
#[UsesClass( FileUsage::class )]
#[UsesClass( PostUpdater::class )]
#[UsesClass( ShortcodeRewriter::class )]
#[UsesClass( GpxFile::class )]
#[UsesClass( Library::class )]
#[UsesClass( LookupFailure::class )]
#[UsesClass( Resolved::class )]
#[UsesClass( Resolver::class )]
#[UsesClass( Schema::class )]
#[UsesClass( Setting::class )]
#[UsesClass( SiteSettings::class )]
#[UsesClass( Inspection::class )]
#[UsesClass( MapInspector::class )]
#[UsesClass( ShortcodeParser::class )]
#[UsesClass( Provider::class )]
#[UsesClass( Providers::class )]
#[UsesClass( UnfinishedAction::class )]
#[UsesClass( NameRules::class )]
#[UsesClass( SaveOutcome::class )]
#[UsesClass( TrackStore::class )]
final class FileManagerTest extends FilesTestCase {

	/**
	 * Posts the current user may not edit.
	 *
	 * @var list<int>
	 */
	private array $locked = array();

	/**
	 * A post whose save fails, or 0.
	 *
	 * @var int
	 */
	private int $failing = 0;

	/**
	 * Obstacles PostUpdater reports, by post id.
	 *
	 * @var array<int, string>
	 */
	private array $obstacles = array();

	/**
	 * Posts whose undo save fails.
	 *
	 * @var list<int>
	 */
	private array $stuck = array();

	/**
	 * Whether a failed save puts another file under the old name first, so
	 * the file can't be moved back.
	 *
	 * @var bool
	 */
	private bool $occupy = false;

	/**
	 * Adds a third category, Korea, whose folder does not exist yet.
	 */
	protected function setUp(): void {
		parent::setUp();

		$terms = array(
			'taiwan' => 'Taiwan',
			'japan'  => 'Japan',
			'korea'  => 'Korea "South"',
		);

		Functions\when( 'get_term_by' )->alias(
			static function ( string $field, string $value ) use ( $terms ): \WP_Term|false {
				foreach ( $terms as $slug => $name ) {
					if ( ( 'slug' === $field && $slug === $value ) || ( 'name' === $field && $name === $value ) ) {
						return new \WP_Term(
							(object) array(
								'slug' => $slug,
								'name' => $name,
							)
						);
					}
				}

				return false;
			}
		);
	}

	/**
	 * The manager under test, over the test library and posts.
	 *
	 * @return FileManager
	 */
	private function manager(): FileManager {
		$inspector = $this->inspector();
		$index     = function ( int $id ): ?int {
			foreach ( $this->posts as $at => $post ) {
				if ( $post['id'] === $id ) {
					return $at;
				}
			}

			return null;
		};

		return new FileManager(
			$this->base,
			$this->library(),
			$inspector,
			new FileUsage( $this->post_source(), $inspector ),
			new PostUpdater(
				function ( int $id, string $content ) use ( $index ): bool {
					$at = $index( $id );

					if ( null === $at || $id === $this->failing ) {
						if ( $this->occupy ) {
							file_put_contents( $this->base . '/taiwan/ride.gpx', 'another file' );
						}

						return false;
					}

					if ( in_array( $id, $this->stuck, true ) && str_contains( $this->posts[ $at ]['content'] ?? '', 'new.gpx' ) ) {
						return false;
					}

					$this->posts[ $at ]['content'] = $content;
					return true;
				},
				function ( int $id ) use ( $index ): ?string {
					$at = $index( $id );

					return null === $at ? null : ( $this->posts[ $at ]['content'] ?? null );
				},
				fn ( int $id ): ?string => $this->obstacles[ $id ] ?? null
			),
			$this->post_source(),
			fn ( int $id ): bool => ! in_array( $id, $this->locked, true )
		);
	}

	/**
	 * The stamp the page would show for a file.
	 *
	 * @param string $slug Category slug.
	 * @param string $name File name.
	 * @return string
	 */
	private function stamp( string $slug, string $name ): string {
		foreach ( $this->library()->files_in( $slug ) as $file ) {
			if ( $file->file_name === $name ) {
				return FileManager::stamp( $file );
			}
		}

		self::fail( 'No such file.' );
	}

	/**
	 * The contents of every post.
	 *
	 * @return list<string>
	 */
	private function contents(): array {
		return array_column( $this->posts, 'content' );
	}

	/**
	 * Renaming moves the file and updates every map of it, and nothing else (criteria 3, 6).
	 */
	#[Test]
	public function a_rename_updates_the_file_and_its_maps(): void {
		$outcome = $this->manager()->rename( 'taiwan', 'ride.gpx', $this->stamp( 'taiwan', 'ride.gpx' ), 'Kenting Loop.gpx' );

		self::assertTrue( $outcome->is_done(), $outcome->message );
		self::assertSame( 'Renamed "ride.gpx" to "Kenting Loop.gpx"; 2 posts were updated.', $outcome->message );
		self::assertFileDoesNotExist( $this->base . '/taiwan/ride.gpx' );
		self::assertSame( "<gpx>ride</gpx>\n", file_get_contents( $this->base . '/taiwan/Kenting Loop.gpx' ) );
		self::assertSame(
			array(
				"Intro\n[gpx-view category=\"Taiwan\" gpx-file=\"Kenting Loop.gpx\" width=\"7\"]\nEnd",
				'[gpx-view category=taiwan gpx-file="Kenting Loop.gpx"] and [gpx-view category="Taiwan" gpx-file="Kenting Loop.gpx"]',
				'[gpx-view category="Taiwan"]',
				'[gpx-view category="Japan" gpx-file="tokyo.gpx"]',
				'Write [[gpx-view category="Taiwan" gpx-file="ride.gpx"]] to show it.',
			),
			$this->contents()
		);
	}

	/**
	 * A rename that breaks the rules or takes a used name changes nothing (criterion 4).
	 *
	 * @param string           $new_name New name.
	 * @param non-empty-string $message  Expected start of the message.
	 */
	#[Test]
	#[DataProvider( 'refused_names' )]
	public function refused_renames_change_nothing( string $new_name, string $message ): void {
		$before  = $this->contents();
		$outcome = $this->manager()->rename( 'taiwan', 'ride.gpx', $this->stamp( 'taiwan', 'ride.gpx' ), $new_name );

		self::assertSame( FileOutcome::REFUSED, $outcome->status );
		self::assertStringStartsWith( $message, $outcome->message );
		self::assertFileExists( $this->base . '/taiwan/ride.gpx' );
		self::assertSame( $before, $this->contents() );
	}

	/**
	 * Names a rename refuses.
	 *
	 * @return array<string, array{string, non-empty-string}>
	 */
	public static function refused_names(): array {
		return array(
			'same name'        => array( 'ride.gpx', 'The new name is the same' ),
			'taken'            => array( 'spare.gpx', 'A file called "spare.gpx" is already there' ),
			'no extension'     => array( 'ride', 'The file name must start' ),
			'path'             => array( '../ride.gpx', 'The file name must start' ),
			'script extension' => array( 'ride.php.gpx', 'The file name must not contain a script' ),
			'empty'            => array( '', 'Enter a file name' ),
		);
	}

	/**
	 * Moving keeps each shortcode's form of the category, and creates the
	 * new category's folder (criteria 5, 6).
	 */
	#[Test]
	public function a_move_updates_the_category_in_each_form(): void {
		$outcome = $this->manager()->move( 'taiwan', 'ride.gpx', $this->stamp( 'taiwan', 'ride.gpx' ), 'japan' );

		self::assertTrue( $outcome->is_done(), $outcome->message );
		self::assertSame( 'Moved "ride.gpx" to Japan; 2 posts were updated.', $outcome->message );
		self::assertFileExists( $this->base . '/japan/ride.gpx' );
		self::assertSame(
			array(
				"Intro\n[gpx-view category=\"Japan\" gpx-file=\"ride.gpx\" width=\"7\"]\nEnd",
				'[gpx-view category="japan" gpx-file=ride.gpx] and [gpx-view category="Japan" gpx-file="ride.gpx"]',
			),
			array_slice( $this->contents(), 0, 2 )
		);

		// A category name with quotes is written as its slug; its folder is created.
		$outcome = $this->manager()->move( 'japan', 'tokyo.gpx', $this->stamp( 'japan', 'tokyo.gpx' ), 'korea' );

		self::assertSame( 'Moved "tokyo.gpx" to Korea "South"; 1 post was updated.', $outcome->message );
		self::assertFileExists( $this->base . '/korea/tokyo.gpx' );
		self::assertSame( '[gpx-view category="korea" gpx-file="tokyo.gpx"]', self::at( $this->contents(), 3 ) );
	}

	/**
	 * A move to the same, an unknown or an occupied category changes nothing (criterion 5).
	 */
	#[Test]
	public function refused_moves_change_nothing(): void {
		file_put_contents( $this->base . '/japan/ride.gpx', 'other' );
		$before = $this->contents();
		$stamp  = $this->stamp( 'taiwan', 'ride.gpx' );

		foreach ( array( 'taiwan', 'atlantis', '../japan', 'japan' ) as $target ) {
			$outcome = $this->manager()->move( 'taiwan', 'ride.gpx', $stamp, $target );

			self::assertSame( FileOutcome::REFUSED, $outcome->status, $target );
		}

		self::assertSame( 'other', file_get_contents( $this->base . '/japan/ride.gpx' ) );
		self::assertFileExists( $this->base . '/taiwan/ride.gpx' );
		self::assertSame( $before, $this->contents() );
	}

	/**
	 * A post the user may not edit refuses the whole action, listing it
	 * without its title (SR-15).
	 */
	#[Test]
	public function a_post_the_user_cannot_edit_refuses_the_action(): void {
		$this->locked = array( 2 );

		$outcome = $this->manager()->rename( 'taiwan', 'ride.gpx', $this->stamp( 'taiwan', 'ride.gpx' ), 'new.gpx' );

		self::assertSame( FileOutcome::REFUSED, $outcome->status );
		self::assertSame(
			array(
				array(
					'id'    => 2,
					'title' => 'A post you can\'t edit',
				),
			),
			$outcome->posts
		);
		self::assertFileExists( $this->base . '/taiwan/ride.gpx' );
	}

	/**
	 * If a post can't be saved, the file and every post go back (criterion 7).
	 */
	#[Test]
	public function a_failed_post_puts_everything_back(): void {
		$this->failing = 2;
		$before        = $this->contents();

		$outcome = $this->manager()->rename( 'taiwan', 'ride.gpx', $this->stamp( 'taiwan', 'ride.gpx' ), 'new.gpx' );

		self::assertSame( FileOutcome::FAILED, $outcome->status );
		self::assertStringContainsString( 'The post "Draft with two maps" could not be updated', $outcome->message );
		self::assertFileExists( $this->base . '/taiwan/ride.gpx' );
		self::assertFileDoesNotExist( $this->base . '/taiwan/new.gpx' );
		self::assertSame( $before, $this->contents() );
	}

	/**
	 * A shortcode that would not read back as intended refuses the whole
	 * action, naming its posts, before anything changes (SR-01).
	 */
	#[Test]
	public function a_shortcode_that_cannot_be_changed_safely_refuses_the_action(): void {
		$before = $this->contents();
		Functions\when( 'shortcode_parse_atts' )->alias(
			static fn ( string $text ): array|string => str_contains( $text, 'new.gpx' ) ? array() : WordPressShortcodes::parse_atts( $text )
		);

		$outcome = $this->manager()->rename( 'taiwan', 'ride.gpx', $this->stamp( 'taiwan', 'ride.gpx' ), 'new.gpx' );

		self::assertSame( FileOutcome::REFUSED, $outcome->status );
		self::assertStringContainsString( 'can\'t be changed safely', $outcome->message );
		self::assertSame( array( 1, 2 ), array_column( $outcome->posts, 'id' ) );
		self::assertFileExists( $this->base . '/taiwan/ride.gpx' );
		self::assertSame( $before, $this->contents() );
	}

	/**
	 * The refusal for shortcodes that can't be changed safely names only the
	 * posts the user can edit; the others are counted but not named (SR-15).
	 */
	#[Test]
	public function an_unsafe_shortcode_refusal_hides_posts_the_user_cannot_edit(): void {
		$this->locked = array( 2 );
		Functions\when( 'shortcode_parse_atts' )->alias(
			static fn ( string $text ): array|string => str_contains( $text, 'new.gpx' ) ? array() : WordPressShortcodes::parse_atts( $text )
		);

		$outcome = $this->manager()->rename( 'taiwan', 'ride.gpx', $this->stamp( 'taiwan', 'ride.gpx' ), 'new.gpx' );

		self::assertSame( FileOutcome::REFUSED, $outcome->status );
		self::assertSame( array( 1, 2 ), array_column( $outcome->posts, 'id' ) );
		self::assertNotSame( FileUsage::hidden_title(), $outcome->posts[0]['title'] ?? null );
		self::assertSame( FileUsage::hidden_title(), $outcome->posts[1]['title'] ?? null );
	}

	/**
	 * A post open elsewhere, overdue or changed by WordPress's filters
	 * refuses the whole action, naming it, before anything changes (SR-02,
	 * SR-05, SR-17).
	 *
	 * @param string $reason  The obstacle.
	 * @param string $message Part of the expected message.
	 */
	#[Test]
	#[DataProvider( 'obstacles' )]
	public function a_post_that_must_not_be_saved_refuses_the_action( string $reason, string $message ): void {
		$before          = $this->contents();
		$this->obstacles = array( 2 => $reason );

		$outcome = $this->manager()->move( 'taiwan', 'ride.gpx', $this->stamp( 'taiwan', 'ride.gpx' ), 'japan' );

		self::assertSame( FileOutcome::REFUSED, $outcome->status );
		self::assertStringContainsString( $message, $outcome->message );
		self::assertSame(
			array(
				array(
					'id'    => 2,
					'title' => 'Draft with two maps',
				),
			),
			$outcome->posts
		);
		self::assertFileExists( $this->base . '/taiwan/ride.gpx' );
		self::assertSame( $before, $this->contents() );
	}

	/**
	 * Each obstacle and its message.
	 *
	 * @return array<string, array{string, string}>
	 */
	public static function obstacles(): array {
		return array(
			'open in the editor' => array( PostUpdater::OPEN, 'Someone else is editing' ),
			'overdue'            => array( PostUpdater::OVERDUE, 'Publish or reschedule them first' ),
			'filtered'           => array( PostUpdater::FILTERED, 'make WordPress change other parts' ),
		);
	}

	/**
	 * A post that can't be put back is named, with the advice to use its
	 * revisions, instead of "nothing was changed" (SR-03).
	 */
	#[Test]
	public function a_post_that_cannot_be_put_back_is_named(): void {
		$this->failing = 2;
		$this->stuck   = array( 1 );

		$outcome = $this->manager()->rename( 'taiwan', 'ride.gpx', $this->stamp( 'taiwan', 'ride.gpx' ), 'new.gpx' );

		self::assertSame( FileOutcome::FAILED, $outcome->status );
		self::assertStringContainsString( 'Restore them from their revisions', $outcome->message );
		self::assertSame(
			array(
				array(
					'id'    => 1,
					'title' => 'Day 1',
				),
			),
			$outcome->posts
		);
		self::assertFileExists( $this->base . '/taiwan/ride.gpx' );
	}

	/**
	 * No action overwrites a file, even one of the target name that appears
	 * between the name check and the move: here, while the running action
	 * is recorded. Both files and every post stay as they were (file
	 * management criterion 14; security review SR-55).
	 */
	#[Test]
	public function a_file_appearing_at_the_same_moment_is_never_overwritten(): void {
		$manager  = $this->manager();
		$original = (string) file_get_contents( $this->base . '/taiwan/ride.gpx' );
		$before   = $this->posts;
		Functions\when( 'update_option' )->alias(
			function (): bool {
				file_put_contents( $this->base . '/taiwan/new.gpx', 'appeared meanwhile' );
				return true;
			}
		);

		$outcome = $manager->rename( 'taiwan', 'ride.gpx', $this->stamp( 'taiwan', 'ride.gpx' ), 'new.gpx' );

		self::assertNotSame( FileOutcome::DONE, $outcome->status );
		self::assertSame( $original, file_get_contents( $this->base . '/taiwan/ride.gpx' ) );
		self::assertSame( 'appeared meanwhile', file_get_contents( $this->base . '/taiwan/new.gpx' ) );
		self::assertSame( $before, $this->posts );
	}

	/**
	 * A file that can't be moved back is reported where it is, with the
	 * posts that still show its old name (SR-03).
	 */
	#[Test]
	public function a_file_that_cannot_be_moved_back_is_reported(): void {
		$this->failing = 2;
		$this->occupy  = true;

		$outcome = $this->manager()->rename( 'taiwan', 'ride.gpx', $this->stamp( 'taiwan', 'ride.gpx' ), 'new.gpx' );

		self::assertSame( FileOutcome::FAILED, $outcome->status );
		self::assertStringContainsString( 'The file is now "new.gpx" in Taiwan', $outcome->message );
		self::assertSame( array( 1, 2 ), array_column( $outcome->posts, 'id' ) );
		self::assertFileExists( $this->base . '/taiwan/new.gpx' );
	}

	/**
	 * A rename is recorded while it runs and the record is removed when it
	 * ends, whatever the outcome; an error thrown by a save hook rolls
	 * everything back (SR-04).
	 */
	#[Test]
	public function a_running_action_is_recorded_and_errors_roll_back(): void {
		$seen    = array();
		$manager = $this->manager();
		Functions\when( 'update_option' )->alias(
			function ( string $name, mixed $value ) use ( &$seen ): bool {
				$seen[] = $value;
				return true;
			}
		);

		self::assertTrue( $manager->rename( 'taiwan', 'ride.gpx', $this->stamp( 'taiwan', 'ride.gpx' ), 'new.gpx' )->is_done() );
		self::assertCount( 1, $seen );
		$record = $seen[0] ?? null;
		self::assertIsArray( $record );
		self::assertSame( '"ride.gpx" in Taiwan', $record['from'] ?? null );
		self::assertSame( '"new.gpx" in Taiwan', $record['to'] ?? null );
		self::assertSame( array( 1, 2 ), array_column( is_array( $record['posts'] ?? null ) ? $record['posts'] : array(), 'id' ) );
		self::assertArrayNotHasKey( UnfinishedAction::OPTION, $this->options );
		self::assertNull( $manager->unfinished() );

		// A save hook that throws counts as a failed save.
		$this->failing = -1;
		$before        = $this->contents();
		$throwing      = new FileManager(
			$this->base,
			$this->library(),
			$this->inspector(),
			new FileUsage( $this->post_source(), $this->inspector() ),
			new PostUpdater(
				static function (): bool {
					throw new \RuntimeException( 'A save hook failed.' );
				},
				fn ( int $id ): ?string => array_column( $this->posts, 'content', 'id' )[ $id ] ?? null,
				static fn (): ?string => null
			),
			$this->post_source(),
			static fn (): bool => true
		);
			$outcome   = $throwing->rename( 'taiwan', 'new.gpx', $this->stamp( 'taiwan', 'new.gpx' ), 'third.gpx' );

			self::assertSame( FileOutcome::FAILED, $outcome->status );
			self::assertFileExists( $this->base . '/taiwan/new.gpx' );
			self::assertSame( $before, $this->contents() );
	}

	/**
	 * A symbolic link in the library is refused, so its target is never
	 * renamed, moved or deleted through it (SR-19).
	 */
	#[Test]
	public function a_symbolic_link_is_refused(): void {
		symlink( $this->base . '/japan/tokyo.gpx', $this->base . '/taiwan/link.gpx' );
		$stamp   = $this->stamp( 'taiwan', 'link.gpx' );
		$manager = $this->manager();

		foreach ( array(
			$manager->rename( 'taiwan', 'link.gpx', $stamp, 'renamed.gpx' ),
			$manager->move( 'taiwan', 'link.gpx', $stamp, 'japan' ),
			$manager->delete( 'taiwan', 'link.gpx', $stamp ),
		) as $outcome ) {
			self::assertSame( FileOutcome::REFUSED, $outcome->status );
		}

		self::assertSame( "<gpx>tokyo</gpx>\n", file_get_contents( $this->base . '/japan/tokyo.gpx' ) );
		self::assertTrue( is_link( $this->base . '/taiwan/link.gpx' ) );
		unlink( $this->base . '/taiwan/link.gpx' );
	}

	/**
	 * A rename whose old name can't be removed, and a purge whose file can't
	 * be removed, report failure and leave one copy (SR-20).
	 */
	#[Test]
	public function a_deletion_that_fails_is_never_reported_as_done(): void {
		$manager = $this->manager();
		$before  = $this->contents();
		Functions\when( 'wp_delete_file' )->alias( static fn ( string $file ): bool => str_ends_with( $file, '/ride.gpx' ) ? false : unlink( $file ) );

		$outcome = $manager->rename( 'taiwan', 'ride.gpx', $this->stamp( 'taiwan', 'ride.gpx' ), 'new.gpx' );

		self::assertSame( FileOutcome::FAILED, $outcome->status );
		self::assertFileExists( $this->base . '/taiwan/ride.gpx' );
		self::assertFileDoesNotExist( $this->base . '/taiwan/new.gpx' );
		self::assertSame( $before, $this->contents() );

		$manager->delete( 'taiwan', 'spare.gpx', $this->stamp( 'taiwan', 'spare.gpx' ) );
		$id = self::at( self::at( $manager->deleted(), 0 ), 'id' );
		self::assertIsString( $id );
		Functions\when( 'wp_delete_file' )->alias( static fn ( string $file ): bool => str_ends_with( $file, '.gpx-deleted' ) ? false : unlink( $file ) );

		self::assertSame( FileOutcome::FAILED, $manager->purge( 'taiwan', $id )->status );
		self::assertCount( 1, $manager->deleted(), 'The deleted file is still listed.' );
	}

	/**
	 * A file changed since the page opened, or one that isn't there, is refused (criterion 12).
	 */
	#[Test]
	public function a_changed_or_unknown_file_is_refused(): void {
		$stamp = $this->stamp( 'taiwan', 'spare.gpx' );
		file_put_contents( $this->base . '/taiwan/spare.gpx', 'changed meanwhile, and longer' );

		$changed = 'This file has changed since the page was opened. Reload the page.';
		$manager = $this->manager();

		self::assertSame( $changed, $manager->rename( 'taiwan', 'spare.gpx', $stamp, 'x.gpx' )->message );
		self::assertSame( $changed, $manager->move( 'taiwan', 'missing.gpx', $stamp, 'japan' )->message );
		self::assertSame( $changed, $manager->delete( 'atlantis', 'spare.gpx', $stamp )->message );
		self::assertSame( $changed, $manager->delete( 'taiwan', '../japan/tokyo.gpx', $stamp )->message );
		self::assertFileExists( $this->base . '/taiwan/spare.gpx' );
	}

	/**
	 * A file maps show can't be deleted; list-mode posts don't block it (criteria 9, 10).
	 */
	#[Test]
	public function only_files_no_map_shows_can_be_deleted(): void {
		$manager = $this->manager();
		$refused = $manager->delete( 'taiwan', 'ride.gpx', $this->stamp( 'taiwan', 'ride.gpx' ) );

		self::assertSame( FileOutcome::REFUSED, $refused->status );
		self::assertSame( array( 1, 2 ), array_column( $refused->posts, 'id' ) );
		self::assertFileExists( $this->base . '/taiwan/ride.gpx' );

		$deleted = $manager->delete( 'taiwan', 'spare.gpx', $this->stamp( 'taiwan', 'spare.gpx' ) );

		self::assertSame( 'Deleted "spare.gpx". It can be restored under "Deleted files".', $deleted->message );
		self::assertFileDoesNotExist( $this->base . '/taiwan/spare.gpx' );
		self::assertSame( array( 'ride.gpx' ), array_map( static fn ( GpxFile $file ): string => $file->file_name, $this->library()->files_in( 'taiwan' ) ) );

		// Kept under a name the folder's .htaccess refuses to serve.
		$kept = (array) glob( $this->base . '/taiwan/.deleted/*' );
		self::assertCount( 2, $kept );
		foreach ( $kept as $path ) {
			self::assertIsString( $path );
			self::assertDoesNotMatchRegularExpression( '/\.gpx$/', $path );
		}
	}

	/**
	 * Deleted files are listed; restore puts one back byte for byte, unless
	 * its name is taken; purge removes it (criterion 11).
	 */
	#[Test]
	public function deleted_files_can_be_restored_or_purged(): void {
		$manager = $this->manager();
		$manager->delete( 'taiwan', 'spare.gpx', $this->stamp( 'taiwan', 'spare.gpx' ) );

		$listed = $manager->deleted();
		self::assertCount( 1, $listed );
		$item = self::at( $listed, 0 );
		self::assertSame( 'taiwan', $item['slug'] );
		self::assertSame( 'Taiwan', $item['category'] );
		self::assertSame( 'spare.gpx', $item['name'] );
		self::assertSame( strlen( "<gpx>spare</gpx>\n" ), $item['bytes'] );

		file_put_contents( $this->base . '/taiwan/spare.gpx', 'a newer file' );
		$taken = $manager->restore( 'taiwan', $item['id'] );
		self::assertSame( 'A file called "spare.gpx" is already in this category. Rename it first.', $taken->message );
		self::assertSame( 'a newer file', file_get_contents( $this->base . '/taiwan/spare.gpx' ) );

		unlink( $this->base . '/taiwan/spare.gpx' );
		self::assertSame( 'Restored "spare.gpx".', $manager->restore( 'taiwan', $item['id'] )->message );
		self::assertSame( "<gpx>spare</gpx>\n", file_get_contents( $this->base . '/taiwan/spare.gpx' ) );
		self::assertSame( array(), $manager->deleted() );

		$manager->delete( 'taiwan', 'spare.gpx', $this->stamp( 'taiwan', 'spare.gpx' ) );
		$id = self::at( $manager->deleted(), 0 )['id'];
		self::assertSame( 'Deleted "spare.gpx" permanently.', $manager->purge( 'taiwan', $id )->message );
		self::assertSame( array(), (array) glob( $this->base . '/taiwan/.deleted/*' ) );
	}

	/**
	 * Unknown, malformed or damaged deleted-file records are refused or skipped.
	 */
	#[Test]
	public function bad_deleted_records_are_refused(): void {
		mkdir( $this->base . '/taiwan/.deleted' );
		file_put_contents( $this->base . '/taiwan/.deleted/0123456789abcdef.json', '{"name":"../x.gpx","deleted":1}' );
		file_put_contents( $this->base . '/taiwan/.deleted/0123456789abcdef.gpx-deleted', 'x' );
		file_put_contents( $this->base . '/taiwan/.deleted/fedcba9876543210.json', '{"name":"lost.gpx","deleted":1}' );

		$manager = $this->manager();

		self::assertSame( array(), $manager->deleted() );
		foreach ( array( '0123456789abcdef', 'fedcba9876543210', '../../x', 'ABC' ) as $id ) {
			self::assertSame( FileOutcome::REFUSED, $manager->restore( 'taiwan', $id )->status, $id );
			self::assertSame( FileOutcome::REFUSED, $manager->purge( 'taiwan', $id )->status, $id );
		}

		self::assertSame( FileOutcome::REFUSED, $manager->restore( 'atlantis', '0123456789abcdef' )->status );
		self::assertFileExists( $this->base . '/taiwan/.deleted/0123456789abcdef.gpx-deleted' );
	}

	/**
	 * The site manager uses the uploads folder and the current user's rights.
	 */
	#[Test]
	public function the_site_manager_uses_wordpress(): void {
		Functions\when( 'wp_upload_dir' )->justReturn(
			array(
				'basedir' => dirname( $this->base ),
				'baseurl' => 'https://example.test/wp-content/uploads',
			)
		);
		Functions\expect( 'get_posts' )->andReturn( array() );

		$manager = FileManager::for_site( $this->inspector() );

		self::assertSame( array(), $manager->deleted() );
	}
}
