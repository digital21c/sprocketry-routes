/**
 * ESLint configuration for Sprocketry Routes.
 *
 * WordPress JavaScript standards (with Prettier formatting and JSDoc rules)
 * plus eslint-plugin-no-unsanitized, which blocks unsafe DOM insertion such as
 * innerHTML (see CLAUDE.md, "Security"). Zero warnings are allowed.
 */

import wordpress from '@wordpress/eslint-plugin';
import noUnsanitized from 'eslint-plugin-no-unsanitized';
import globals from 'globals';

export default [
	{
		ignores: [
			'node_modules/**',
			'vendor/**',
			'coverage/**',
			'dist/**',
			'test-results/**',
			'playwright-report/**',
			'plugin/assets/vendor/**',
		],
	},

	...wordpress.configs.recommended,

	// Every file: forbid unsafe DOM sinks and require complete JSDoc.
	{
		plugins: { 'no-unsanitized': noUnsanitized },
		rules: {
			'no-unsanitized/method': 'error',
			'no-unsanitized/property': 'error',
			'jsdoc/require-jsdoc': [
				'error',
				{
					publicOnly: false,
					require: {
						FunctionDeclaration: true,
						ArrowFunctionExpression: false,
						ClassDeclaration: true,
						MethodDefinition: true,
					},
				},
			],
			'jsdoc/require-param-type': 'error',
			'jsdoc/require-returns-type': 'error',
			'no-eval': 'error',
			'no-implied-eval': 'error',
			'no-new-func': 'error',
		},
	},

	// Shipped plugin code runs in the browser as native ES modules.
	{
		files: [ 'plugin/assets/js/**/*.js' ],
		languageOptions: {
			sourceType: 'module',
			globals: { ...globals.browser, L: 'readonly' },
		},
	},

	// Tooling scripts and config files run in Node.
	{
		files: [ 'scripts/**/*.mjs', '*.config.{js,mjs}', 'eslint.config.mjs' ],
		languageOptions: {
			sourceType: 'module',
			globals: { ...globals.node },
		},
	},

	// Unit tests (Vitest, explicit imports).
	...wordpress.configs[ 'test-unit' ].map( ( config ) => ( {
		...config,
		files: [ 'tests/js/**/*.js' ],
	} ) ),
	{
		// Unit tests run in jsdom, which provides browser globals.
		files: [ 'tests/js/**/*.js' ],
		languageOptions: { globals: { ...globals.browser } },
	},

	// End-to-end tests (Playwright).
	...wordpress.configs[ 'test-playwright' ].map( ( config ) => ( {
		...config,
		files: [ 'tests/e2e/**/*.js' ],
	} ) ),
	{
		files: [ 'tests/e2e/**/*.js' ],
		languageOptions: { globals: { ...globals.node } },
		rules: {
			// Shared assertion helpers count as assertions.
			'playwright/expect-expect': [
				'error',
				{ assertFunctionNames: [ 'expectNoPhpErrors' ] },
			],
		},
	},
];
