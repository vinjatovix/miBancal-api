import { readFileSync } from 'node:fs';
import ts from 'typescript';

export const EXPLICIT_NAMES: ReadonlySet<string> = new Set([
  'db',
  'DBClient',
  'appVersion',
  'logger',
  'bedPersistenceMapper',
  'familyPersistenceMapper',
  'anomalyPersistenceMapper',
  'gardenInputPersistenceMapper',
  'locationPersistenceMapper',
  'plantPersistenceMapper',
  'plantInstancePersistenceMapper',
  'plantLikePersistenceMapper',
  'plantRelationPersistenceMapper',
  'reminderPersistenceMapper',
  'seedLotPersistenceMapper',
  'greenhousePersistenceMapper',
  'cultivationLogEntryPersistenceMapper',
  'userBookmarksPersistenceMapper',
  'cropSpatialService',
  'companionEvaluationService',
  'cropMoveFollower',
  'cropMoveLog',
  'handoverLog',
  'cropStartLog',
  'thinningLog',
  'logEntryComposer',
  'processedEventsRepository',
  'loggedWorkReader',
  'loggedWorkLedger',
  'nextWateringPlanner',
  'loggedWorkSettlement',
  'plannedWorkRecorder',
  'reminderReopener',
  'recordedCompletion',
  'untouchedFollowUps',
  'remindersClosedByEntry',
  'entryDeletionFollower',
  'unitOfWork',
  'affectedPlantsReader',
  'familySummaryReader',
  'plantAnomalyListReader',
  'plantNameReader',
  'plantRotationTraitsReader',
  'plantSummaryReader',
  'remedySummaryReader',
  'gardenAccess',
  'locationInvitationNotifier',
  'seedLotLookup',
  'sownSeedReader',
  'mailer',
  'cacheRepository',
  'cacheCatalogTtlSeconds',
  'backgroundTasks',
  'eventBus',
  'inProcessEventBus',
  'outboxRepository',
  'accountNameReader',
  'accountNotifier',
  'providerUserResolver',
  'sessionOpener',
  'sessionTokenSigner',
  'sessionCheckReader',
  'sessionClock',
  'sessionLifetimeMs',
  'currentTermsVersion',
  'termsOfUse',
  'frontendBaseUrl',
  'googleClientId',
  'githubClientId',
  'githubClientSecret',
  'githubRedirectUri',
  'openMeteoForecastUrl',
  'weatherForecastTtlSeconds',
  'weatherForecastStaleGraceSeconds',
  'clock',
  'weatherGeohashPrecision',
  'weatherHttpTimeoutMs',
  'weatherHistoryMaxRangeDays',
  'forecastProvider',
  'lunarEphemeris',
  'siteWeatherReader',
  'dependencyHeartbeatGauge'
]);

export function getCradlePropertyNames(cradleFilePath: string): string[] {
  const sourceFile = ts.createSourceFile(
    cradleFilePath,
    readFileSync(cradleFilePath, 'utf-8'),
    ts.ScriptTarget.Latest,
    true
  );

  const propertyNames: string[] = [];

  function visit(node: ts.Node): void {
    if (
      ts.isTypeAliasDeclaration(node) &&
      node.name.text === 'ContainerCradle' &&
      ts.isTypeLiteralNode(node.type)
    ) {
      for (const member of node.type.members) {
        if (ts.isPropertySignature(member) && member.name) {
          propertyNames.push(member.name.getText(sourceFile));
        }
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return propertyNames;
}
