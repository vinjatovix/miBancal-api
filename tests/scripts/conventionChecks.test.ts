import {
  checkFileNames,
  checkGherkinTitles,
  checkPackageScripts,
  formatFinding
} from '../../scripts/conventionChecks.js';

const FEATURE_PATH = 'tests/apps/agroApi/features/beds.feature';

const featureWith = (...lines: string[]): string =>
  ['Feature: Beds', '', ...lines].join('\n');

describe('convention checks', () => {
  describe('file names', () => {
    it('refuses a base name with an underscore', () => {
      const findings = checkFileNames(['tests/foo_bar.test.ts']);

      expect(findings).toHaveLength(1);
      expect(findings[0]?.path).toBe('tests/foo_bar.test.ts');
    });

    it.each([
      'src/Contexts/Agro/Beds/domain/entities/Bed.ts',
      'src/apps/agroApi/shared/listQuerySchema.ts',
      'tests/apps/agroApi/features/users/user-profile.feature'
    ])('accepts camelCase, PascalCase and kebab-case: %s', (path) => {
      expect(checkFileNames([path])).toEqual([]);
    });

    it.each([
      'tests/Contexts/Agro/Beds/__mocks__/BedRepositoryMock.ts',
      'tests/apps/agroApi/features/step_definitions/auth.steps.ts'
    ])('ignores underscores in directory names: %s', (path) => {
      expect(checkFileNames([path])).toEqual([]);
    });
  });

  describe('Gherkin titles', () => {
    it.each([
      'Scenario: SC-006 lists beds',
      'Scenario Outline: lists beds (FR-010)',
      'Rule: T042 owners only',
      'Example: recovery US1.3',
      'Examples: C-01 cases',
      'Background: US2 setup'
    ])('refuses a title carrying an id: %s', (title) => {
      const findings = checkGherkinTitles(
        FEATURE_PATH,
        featureWith(`  ${title}`)
      );

      expect(findings).toHaveLength(1);
      expect(findings[0]?.line).toBe(3);
    });

    it('refuses a feature title carrying an id', () => {
      const findings = checkGherkinTitles(
        FEATURE_PATH,
        'Feature: Beds (FR-001)\n'
      );

      expect(findings).toHaveLength(1);
      expect(findings[0]?.line).toBe(1);
    });

    it.each([
      'Scenario: hashes with SHA-256 in UTF-8',
      'Scenario: dates follow ISO-8601',
      'Scenario: cells F1 and C2 stay apart',
      'Scenario: starts at T00:00'
    ])('accepts look-alikes that are not ids: %s', (title) => {
      expect(
        checkGherkinTitles(FEATURE_PATH, featureWith(`  ${title}`))
      ).toEqual([]);
    });

    it('ignores ids in comments and steps', () => {
      const content = featureWith(
        '  # US1: genus filter',
        '  Scenario: filters by genus',
        '    Given the plant FR-010 exists'
      );

      expect(checkGherkinTitles(FEATURE_PATH, content)).toEqual([]);
    });
  });

  describe('package scripts', () => {
    it('refuses a script that ignores unhandled errors', () => {
      const findings = checkPackageScripts({
        'test:unit:nodb':
          'vitest run --project no-db --dangerouslyIgnoreUnhandledErrors'
      });

      expect(findings).toHaveLength(1);
      expect(findings[0]?.path).toBe('package.json');
    });

    it('accepts the diagnostic of open resources', () => {
      expect(
        checkPackageScripts({
          'test:unit:leaks':
            'vitest run --detectAsyncLeaks --no-file-parallelism'
        })
      ).toEqual([]);
    });
  });

  describe('finding format', () => {
    it('prints the location, the convention and the instruction', () => {
      const [finding] = checkFileNames(['tests/foo_bar.test.ts']);

      expect(finding && formatFinding(finding)).toMatch(
        /^tests\/foo_bar\.test\.ts {2}\S.*: \S/
      );
    });

    it('adds the line when the finding has one', () => {
      const [finding] = checkGherkinTitles(
        FEATURE_PATH,
        'Feature: Beds (FR-001)\n'
      );

      expect(finding && formatFinding(finding)).toMatch(
        new RegExp(`^${FEATURE_PATH}:1 {2}`)
      );
    });
  });
});
