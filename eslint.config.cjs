const { defineConfig, globalIgnores } = require('eslint/config');

const globals = require('globals');
const eslintComments = require('@eslint-community/eslint-plugin-eslint-comments');
const tsParser = require('@typescript-eslint/parser');
const typescriptEslint = require('@typescript-eslint/eslint-plugin');
const importX = require('eslint-plugin-import-x');
const sonarjs = require('eslint-plugin-sonarjs');
// Pinned in package.json to the exact version that SonarJS uses: another version
// finds other lines than SonarCloud. Move it only when SonarJS moves its own.
const unicorn = require('eslint-plugin-unicorn').default;
const js = require('@eslint/js');

const { FlatCompat } = require('@eslint/eslintrc');

const RAW_ERROR_MESSAGE =
  'Do not build a raw Error: use createError (src/shared/errors) or a DomainException subclass.';

const domainMessage = (layer) =>
  `The domain layer cannot depend on ${layer}: move the code to the outer layer or depend on a domain interface.`;

const DOMAIN_RESTRICTED_PATHS = [
  'express',
  'express-validator',
  'zod',
  'mongodb'
].map((name) => ({ name, message: domainMessage('framework') }));

const DOMAIN_RESTRICTED_PATTERNS = [
  { group: ['**/infrastructure/**'], message: domainMessage('infrastructure') },
  { group: ['**/application/**'], message: domainMessage('application') },
  { group: ['**/apps/**'], message: domainMessage('apps') },
  { group: ['**/dtos/**', '**/*Dto*'], message: domainMessage('DTOs') },
  { group: ['**/mappers/**', '**/*Mapper*'], message: domainMessage('mappers') }
];

const SPATIAL_RESTRICTED_PATTERNS = [
  ...DOMAIN_RESTRICTED_PATTERNS,
  {
    group: ['**/persistence/**', '**/repositories/**'],
    message:
      'Spatial code is pure geometry and cannot import persistence or repositories.'
  }
];

const NO_DB_TEST_MESSAGE =
  "No-db tests cannot import Mongo driver values or the db test context: use 'import type', the driver fixtures in tests/shared/infrastructure/persistence/mongo/mongoDriverErrors.ts, or rename the file to *.db.test.ts.";

const { specIdPattern } = require('./scripts/conventionPatterns.json');

const TEST_TITLE_MESSAGE =
  'Test titles describe behaviour in plain language: remove the spec, plan or task id.';

const TEST_CALL =
  ':matches([callee.name=/^(describe|it|test)$/], [callee.object.name=/^(describe|it|test)$/], [callee.callee.object.name=/^(describe|it|test)$/])';

const TEST_TITLE_SELECTORS = [
  `CallExpression${TEST_CALL} > Literal:first-child[value=/${specIdPattern}/]`,
  `CallExpression${TEST_CALL} > TemplateLiteral:first-child > TemplateElement[value.raw=/${specIdPattern}/]`
].map((selector) => ({ selector, message: TEST_TITLE_MESSAGE }));

// The rules that SonarCloud takes from eslint-plugin-unicorn, so that their
// findings appear before the pull request. The owner agreed to leave six out:
// - consistent-function-scoping: refuses helpers kept next to the test or the
//   closure that uses them.
// - no-array-callback-reference: refuses passing a named function to `map` or
//   `filter`, a style of this project.
// - numeric-separators-style: asks for separators in short numbers and codes,
//   such as ports and Mongo error codes.
// - no-array-method-this-argument: mistakes the second argument of repository
//   methods such as `find` for `thisArg`.
// - prefer-default-parameters: contradicts the rule that resolves object
//   defaults in the body (S7737).
// - no-negated-condition: refuses `x !== undefined ? a : b`.
// SonarCloud keeps watching the first five. It does not apply
// no-negated-condition.
const UNICORN_RULES = [
  'catch-error-name',
  'consistent-date-clone',
  'consistent-empty-array-spread',
  'dom-node-dataset',
  'error-message',
  'new-for-builtins',
  'no-abusive-eslint-disable',
  'no-accessor-recursion',
  'no-anonymous-default-export',
  'no-instanceof-builtins',
  'no-invalid-fetch-options',
  'no-named-default',
  'no-negation-in-equality-check',
  'no-object-as-default-parameter',
  'no-single-promise-in-promise-methods',
  'no-thenable',
  'no-this-assignment',
  'no-typeof-undefined',
  'no-unnecessary-polyfills',
  'no-unreadable-iife',
  'no-useless-fallback-in-spread',
  'no-useless-length-check',
  'no-useless-promise-resolve-reject',
  'no-useless-spread',
  'prefer-array-find',
  'prefer-array-flat',
  'prefer-array-flat-map',
  'prefer-array-index-of',
  'prefer-array-some',
  'prefer-at',
  'prefer-blob-reading-methods',
  'prefer-class-fields',
  'prefer-code-point',
  'prefer-date-now',
  'prefer-dom-node-remove',
  'prefer-export-from',
  'prefer-includes',
  'prefer-math-min-max',
  'prefer-math-trunc',
  'prefer-modern-dom-apis',
  'prefer-modern-math-apis',
  'prefer-native-coercion-functions',
  'prefer-negative-index',
  'prefer-node-protocol',
  'prefer-number-properties',
  'prefer-prototype-methods',
  'prefer-set-has',
  'prefer-set-size',
  'prefer-single-call',
  'prefer-string-raw',
  'prefer-string-replace-all',
  'prefer-string-trim-start-end',
  'prefer-structured-clone',
  'prefer-top-level-await',
  'prefer-type-error',
  'require-module-specifiers'
];

// The names that SonarJS accepts for a caught error (S7718).
const CAUGHT_ERROR_NAMES = [
  '^(e|ex)$',
  '[eE][xX][cC][eE][pP][tT][iI][oO][nN]$',
  '[eE][rR][rR]$',
  '^_',
  String.raw`^\w\$\d+$`,
  '^[cC][aA][uU][sS][eE]$',
  '^[rR][eE][aA][sS][oO][nN]$'
];

const unicornRules = {
  ...Object.fromEntries(
    UNICORN_RULES.map((name) => [`unicorn/${name}`, 'error'])
  ),
  'unicorn/catch-error-name': ['error', { ignore: CAUGHT_ERROR_NAMES }]
};

// The rest of the rules that SonarCloud takes from plugins other than its own:
// eslint-plugin-sonarjs does not ship them, so each one is named here. Left to
// the compiler: those that TypeScript already refuses. The options are the ones
// that SonarJS sets, to find the same lines as SonarCloud.
const TYPESCRIPT_RULES = [
  'default-param-last',
  'no-confusing-non-null-assertion',
  'no-mixed-enums',
  'no-useless-constructor',
  'prefer-enum-initializers',
  'prefer-for-of',
  'prefer-function-type',
  'prefer-literal-enum-member',
  'prefer-optional-chain',
  'prefer-readonly',
  'prefer-return-this-type',
  'prefer-string-starts-ends-with'
];

const CORE_RULES = [
  'getter-return',
  'no-caller',
  'no-constructor-return',
  'no-extend-native',
  'no-extra-bind',
  'no-lone-blocks',
  'no-lonely-if',
  'no-multi-str',
  'no-octal-escape',
  'no-proto',
  'no-self-compare',
  'no-sequences',
  'no-throw-literal',
  'no-unneeded-ternary',
  'no-unreachable-loop',
  'no-useless-call',
  'no-useless-rename',
  'prefer-object-has-own',
  'prefer-object-spread',
  'prefer-regex-literals'
];

const IMPORT_RULES = [
  'no-absolute-path',
  'no-mutable-exports',
  'no-self-import'
];

const asErrors = (prefix, names) =>
  Object.fromEntries(names.map((name) => [`${prefix}${name}`, 'error']));

const sonarCloudRules = {
  ...asErrors('@typescript-eslint/', TYPESCRIPT_RULES),
  ...asErrors('', CORE_RULES),
  ...asErrors('import-x/', IMPORT_RULES),
  'new-cap': ['error', { newIsCap: true, capIsNew: false, properties: false }],
  '@typescript-eslint/no-empty-function': [
    'error',
    { allow: ['arrowFunctions', 'constructors', 'private-constructors'] }
  ],
  '@typescript-eslint/no-extraneous-class': [
    'error',
    { allowStaticOnly: true, allowWithDecorator: true }
  ],
  '@typescript-eslint/prefer-nullish-coalescing': [
    'error',
    {
      ignoreConditionalTests: true,
      ignoreMixedLogicalExpressions: true,
      ignorePrimitives: true
    }
  ]
};

const compat = new FlatCompat({
  baseDirectory: __dirname,
  recommendedConfig: js.configs.recommended,
  allConfig: js.configs.all
});

module.exports = defineConfig([
  sonarjs.configs.recommended,

  {
    linterOptions: {
      reportUnusedDisableDirectives: 'error'
    },

    languageOptions: {
      globals: {
        ...globals.node
      },
      parser: tsParser,
      sourceType: 'module',
      parserOptions: {
        project: './tsconfig.json',
        tsconfigRootDir: __dirname
      }
    },

    plugins: {
      '@typescript-eslint': typescriptEslint,
      'import-x': importX,
      unicorn
    },

    extends: compat.extends(
      'eslint:recommended',
      'plugin:@typescript-eslint/recommended',
      'plugin:@typescript-eslint/recommended-requiring-type-checking',
      'prettier'
    ),

    rules: {
      ...unicornRules,
      ...sonarCloudRules,
      complexity: ['error', 10],
      'max-params': ['error', 7],
      'sonarjs/cognitive-complexity': ['error', 15],
      // @typescript-eslint/no-unused-vars already governs dead bindings and
      // honours the `^_` intentional-discard convention (destructuring omit);
      // SonarJS's duplicate flags those deliberate `_`-prefixed discards.
      'sonarjs/no-unused-vars': 'off',
      // Not in sonarjs/recommended by default; enabled here so the local pass
      // catches collapsible `if` smells before they reach SonarCloud.
      'sonarjs/no-collapsible-if': 'error',
      // Code over comments: no Arrange/Act/Assert markers in tests.
      'no-warning-comments': [
        'error',
        { terms: ['arrange', 'act', 'assert'], location: 'start' }
      ],
      // AGENTS.md import order: Node built-ins, npm packages, then parent
      // (distant first), then siblings; alphabetical within each group.
      'import-x/order': [
        'error',
        {
          groups: ['builtin', 'external', 'parent', ['sibling', 'index']],
          'newlines-between': 'ignore',
          alphabetize: { order: 'asc', caseInsensitive: true }
        }
      ],
      // Local counterpart of SonarCloud S3863. It does not flag a namespace
      // import next to named imports of the same module; Sonar still does.
      'import-x/no-duplicates': 'error',
      '@typescript-eslint/no-misused-promises': [
        'error',
        {
          checksVoidReturn: {
            attributes: false
          }
        }
      ],
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_'
        }
      ]
    }
  },

  {
    // AGENTS.md suppression policy: only line-scoped directives that name the
    // rule and give a `-- <rationale>`.
    files: ['src/**/*.ts', 'tests/**/*.ts', 'scripts/**/*.ts', '*.ts'],
    plugins: {
      '@eslint-community/eslint-comments': eslintComments
    },
    rules: {
      '@eslint-community/eslint-comments/no-use': [
        'error',
        { allow: ['eslint-disable-next-line', 'eslint-disable-line'] }
      ],
      '@eslint-community/eslint-comments/no-unlimited-disable': 'error',
      '@eslint-community/eslint-comments/require-description': 'error'
    }
  },

  {
    files: ['src/**/*.ts'],
    rules: {
      '@typescript-eslint/explicit-module-boundary-types': 'error',
      // Every entry goes through the logger, which masks it and writes the
      // console that Railway shows.
      'no-console': 'error',
      'no-restricted-syntax': [
        'error',
        {
          selector:
            ':function > AssignmentPattern.params > ObjectExpression.right[properties.length>0]',
          message:
            'No object literal as a parameter default (sonarjs S7737): make the parameter optional and resolve the default in the body.'
        },
        {
          selector: "NewExpression[callee.name='Error']",
          message: RAW_ERROR_MESSAGE
        },
        {
          selector: "CallExpression[callee.name='Error']",
          message: RAW_ERROR_MESSAGE
        }
      ]
    }
  },

  {
    // External snake_case names live only as string values in wire-name
    // tables at each provider boundary.
    files: ['src/**/*.ts', 'tests/**/*.ts', 'scripts/**/*.ts', '*.ts'],
    rules: {
      camelcase: [
        'error',
        {
          properties: 'always',
          ignoreImports: false,
          ignoreDestructuring: false
        }
      ]
    }
  },

  {
    files: ['src/Contexts/**/domain/**/*.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: DOMAIN_RESTRICTED_PATHS,
          patterns: DOMAIN_RESTRICTED_PATTERNS
        }
      ]
    }
  },

  {
    // Must follow the domain block: a later block replaces the rule's options.
    files: ['src/Contexts/**/domain/**/spatial/**/*.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: DOMAIN_RESTRICTED_PATHS,
          patterns: SPATIAL_RESTRICTED_PATTERNS
        }
      ]
    }
  },

  {
    files: ['tests/**/*.test.ts'],
    ignores: ['tests/**/*.db.test.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'mongodb',
              allowTypeImports: true,
              message: NO_DB_TEST_MESSAGE
            }
          ],
          patterns: [
            { group: ['**/dbTestContext*'], message: NO_DB_TEST_MESSAGE }
          ]
        }
      ]
    }
  },

  {
    files: ['tests/**/*.db.test.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/apps/*/container*'],
              importNames: ['createAppContainer'],
              message:
                'Db tests build their components with createDbTestContext, never the application container.'
            }
          ]
        }
      ]
    }
  },

  {
    files: ['tests/**/*.test.ts'],
    rules: {
      'no-restricted-syntax': ['error', ...TEST_TITLE_SELECTORS]
    }
  },

  {
    // Step definitions keep per-scenario state on the World and per-run
    // resources in suite(); module-level reassignable state leaks between
    // scenarios.
    files: ['tests/apps/agroApi/features/step_definitions/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'Program > VariableDeclaration[kind=/^(let|var)$/]',
          message:
            'No module-level let/var in step definitions: use the World (per scenario) or suite() (per run).'
        },
        {
          selector:
            'Program > ExportNamedDeclaration > VariableDeclaration[kind=/^(let|var)$/]',
          message:
            'No module-level let/var in step definitions: use the World (per scenario) or suite() (per run).'
        }
      ]
    }
  },

  {
    // Test assertions compare exact, deterministic round-trip values
    // (persisted/mapped coordinates and dimensions) with no floating-point
    // arithmetic, so there is no drift for `no-floating-point-equality` to
    // guard against; the rule targets arithmetic comparisons, not these.
    files: ['tests/**/*.{ts,tsx}'],
    rules: {
      'sonarjs/no-floating-point-equality': 'off'
    }
  },

  {
    // Component-scanner fixtures are empty shells on purpose: they exercise
    // file discovery, not behaviour. Local counterpart to the fixture
    // scaffolding exemption in sonar-project.properties (there scoped to
    // `typescript:S1186` empty-function; here also `no-empty-collection`).
    files: ['tests/apps/agroApi/wiring/fixtures/**/*.{ts,tsx}'],
    rules: {
      'sonarjs/no-empty-collection': 'off',
      '@typescript-eslint/no-empty-function': 'off'
    }
  },

  globalIgnores([
    '**/dist/',
    '**/node_modules/',
    '**/coverage/',
    '**/docker/',
    'eslint.config.cjs',
    'commitlint.config.cjs',
    'cucumber.mjs'
  ])
]);
