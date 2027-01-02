# Changelog

## [2.5.0](https://github.com/vinjatovix/miBancal-api/compare/v2.4.0...v2.5.0) (2027-01-02)


### Features

* **reminders:** record the work when a reminder is completed ([fd8156c](https://github.com/vinjatovix/miBancal-api/commit/fd8156c8ed634d98db6a16c3a8b3bc6f7d38abde))
* **reminders:** undo or correct a completion together with its log entry ([9b95352](https://github.com/vinjatovix/miBancal-api/commit/9b95352c28016867ee5da30c6924029069e3c9de))

## [2.4.0](https://github.com/vinjatovix/miBancal-api/compare/v2.3.1...v2.4.0) (2027-01-01)


### Features

* **consumer:** restart the consumer worker when its Kafka consumer stops for good ([05ed067](https://github.com/vinjatovix/miBancal-api/commit/05ed06773c224efb84323e1f256ef71baf095810))
* **cultivation-logs:** add seven kinds of work to reminders and log ([67301d7](https://github.com/vinjatovix/miBancal-api/commit/67301d7c40767afa318c2d8eda21f70b5b97485f))
* **cultivation-logs:** filter the log by the day of the work ([1e6600a](https://github.com/vinjatovix/miBancal-api/commit/1e6600a5e8c59db04aa6e299649baaa16bf48187))
* **cultivation-logs:** record one entry for a set of crops ([d928747](https://github.com/vinjatovix/miBancal-api/commit/d928747a4a283e5f4868a0550b45c5e2cbcd9f4d))
* **cultivation-logs:** record one entry for the plants of a species moved together ([f7e5a65](https://github.com/vinjatovix/miBancal-api/commit/f7e5a65a4456177e66020ba639758cf3ef5ac0bf))
* **cultivation-logs:** record the planting of bought seedlings ([a507908](https://github.com/vinjatovix/miBancal-api/commit/a5079080a2cce2c9015bdc7f3f39694e053a15c2))
* **location-sharing:** hand over beds and plants to a shared garden ([d26f82f](https://github.com/vinjatovix/miBancal-api/commit/d26f82fd2c55d92a04d9ef71f41509239c069e54))
* **location-sharing:** share the work log, reminders and alerts of a garden ([4edc79c](https://github.com/vinjatovix/miBancal-api/commit/4edc79c3a326deee1a5d8e0bd89b9de956dc409a))
* **observability:** alert on a silent API and on a few server errors ([d4d57a5](https://github.com/vinjatovix/miBancal-api/commit/d4d57a5f8e4ef8fc43e8ed400f66611a09234f2e))
* **rate-limit:** refuse addresses that sweep paths the API does not serve ([2fa32db](https://github.com/vinjatovix/miBancal-api/commit/2fa32dbe260e741e0692cb6df5d38efa73b1f3ff))
* **reminders:** move the pending reminders of a crop with its transplant ([d4f440f](https://github.com/vinjatovix/miBancal-api/commit/d4f440f94cc0c9c8230711a8b2386b6881a53254))


### Bug Fixes

* **observability:** stop logging the health checks that pass ([bf72f2a](https://github.com/vinjatovix/miBancal-api/commit/bf72f2af94bf561a5f2f79ebce0c0c7fd5dc7350))
* **plant-instances:** read back thinned crops that were harvested or dead ([190cfe1](https://github.com/vinjatovix/miBancal-api/commit/190cfe1e6a2b6a9eb7c149ab7e114422c44f2258))

## [2.3.1](https://github.com/vinjatovix/miBancal-api/compare/v2.3.0...v2.3.1) (2026-12-27)


### Bug Fixes

* **http:** take the client address from the header Railway sets ([513fde2](https://github.com/vinjatovix/miBancal-api/commit/513fde2a3cc021dd82ae804e551328f75d15e42a))

## [2.3.0](https://github.com/vinjatovix/miBancal-api/compare/v2.2.0...v2.3.0) (2026-12-27)


### Features

* **auth:** keep the sessions in the database so that access ends at once ([51c5e14](https://github.com/vinjatovix/miBancal-api/commit/51c5e1457ae416066bee74f71825252807ba483f))
* **observability:** alert when more than 50 emails are sent in 24 hours ([41708d1](https://github.com/vinjatovix/miBancal-api/commit/41708d188ff0bc53d48bb4c946098e2a98b4611e))


### Bug Fixes

* **plants:** publish slug and likesCount in the plant fieldset and require the slug ([03eaa79](https://github.com/vinjatovix/miBancal-api/commit/03eaa7990d3418e0f6f070e9686ac55823c8d91c))
* **plants:** require the root system and stop promising a trace of the bed relocation ([f77fe45](https://github.com/vinjatovix/miBancal-api/commit/f77fe45e4307040e5647fd66a879536369e6a106))

## [2.2.0](https://github.com/vinjatovix/miBancal-api/compare/v2.1.0...v2.2.0) (2026-12-25)


### Features

* **api:** answer paths the API does not serve with its JSON not found error ([efca99c](https://github.com/vinjatovix/miBancal-api/commit/efca99c815a2ad302a065d9086d9c449c43afec1))
* **auth:** log role changes and alert on sensitive account activity ([b8feee5](https://github.com/vinjatovix/miBancal-api/commit/b8feee57565f113524566af9103c85ffb0f2d044))
* **backups:** copy the database every day, encrypted, and recover from a copy ([aaa9a87](https://github.com/vinjatovix/miBancal-api/commit/aaa9a87936eae6d2ec805ba0e1c7725ce6c36f0d))
* **beds:** restrict relocation across locations to mobile bed types ([1ab8fba](https://github.com/vinjatovix/miBancal-api/commit/1ab8fba72ea15bec4912ebfc6b5072ca3d854174))
* **cultivation-logs:** capture immutable bed and crop snapshots in log entries ([bd17cda](https://github.com/vinjatovix/miBancal-api/commit/bd17cda2a768d38085950814e8d3ccfc3c75fb65))
* **cultivation-logs:** capture location and bed snapshots and record transplants ([e836e7d](https://github.com/vinjatovix/miBancal-api/commit/e836e7da11447c77ca5973a8fcdf4819f1af23dd))
* **cultivation-logs:** expose the log to record, read, list and delete ([7c21439](https://github.com/vinjatovix/miBancal-api/commit/7c21439a2288665660818e036082f7409f8071ff))
* **cultivation-logs:** name the species on bed harvests and prunings ([5fa2f57](https://github.com/vinjatovix/miBancal-api/commit/5fa2f57f1f77f4890c3747c0344e241b1219a1d7))
* **cultivation-logs:** record gardening work in an append-only log ([5d28095](https://github.com/vinjatovix/miBancal-api/commit/5d2809558bf03d35bd10a1cf8db25031e16f239c))
* **greenhouses:** send the version in every greenhouse answer ([dafeb4c](https://github.com/vinjatovix/miBancal-api/commit/dafeb4c9e10de340ec7976504fedd37999e88598))
* **locations:** share a location with other users who can edit it ([8d3c75a](https://github.com/vinjatovix/miBancal-api/commit/8d3c75a209bd65abf2e6080a3220d205b03c4ac5))
* **observability:** make the logs dashboard easier to read ([52b9315](https://github.com/vinjatovix/miBancal-api/commit/52b93152864d6cd94538334d552cdd5a7055d575))
* **observability:** make the metrics dashboard easier to read ([2252bb5](https://github.com/vinjatovix/miBancal-api/commit/2252bb57a917a67052a7033a81dca72832b5391a))
* **observability:** watch heavy catalog readers, crawlers and mass scraping ([08a7faf](https://github.com/vinjatovix/miBancal-api/commit/08a7faf72fbbf7eb5c56e09cb2c18b79d68c65cd))
* **reminders:** complete, dismiss and plan reminders from the work a gardener logs ([8887df1](https://github.com/vinjatovix/miBancal-api/commit/8887df1dafc099785a00bbb553f4862a0cd395d0))


### Bug Fixes

* **api:** answer and declare every early refusal with the shared JSON error ([5f6e695](https://github.com/vinjatovix/miBancal-api/commit/5f6e6958a9e414820faf2bc855c5a5c950c47d68))
* **events:** never lose a domain event in silence ([5c5da22](https://github.com/vinjatovix/miBancal-api/commit/5c5da22ad5a53f7da6ca00ce7cc08c67f9a300bb))
* **observability:** read the catalog scraping alert fields without a JSON parser ([5295932](https://github.com/vinjatovix/miBancal-api/commit/52959327fd161f28abef8a00ac38ec35536c362f))
* **openapi:** declare the 304 answer on every read that sends an ETag ([d7ce94f](https://github.com/vinjatovix/miBancal-api/commit/d7ce94fabe5fe255f86c708406a2709791ab999b))
* **reminders:** keep the pending waterings of a bed left without crops ([2878553](https://github.com/vinjatovix/miBancal-api/commit/28785537c96de946fd4eff4d79341da9e3c3617e))
* **users:** keep browsers from storing the profile and the user lookup ([b93cc20](https://github.com/vinjatovix/miBancal-api/commit/b93cc20b0bca75410fa23fbdb25fb6657e18fe39))

## [2.1.0](https://github.com/vinjatovix/miBancal-api/compare/v2.0.2...v2.1.0) (2026-12-18)


### Features

* **layout:** add greenhouses to the location canvas and settle beds against them ([73c466f](https://github.com/vinjatovix/miBancal-api/commit/73c466fef5cf23895ba62165a24ef6a08961f89c))
* **locations:** delete a location's greenhouses and beds asynchronously ([107b628](https://github.com/vinjatovix/miBancal-api/commit/107b628413634a7138bf826cc50ac33f331dc997))
* **observability:** alert on consumer group rebalance loops ([73fafd0](https://github.com/vinjatovix/miBancal-api/commit/73fafd0492f9ec72fc00dd7b6844b352ae2fd79a))
* **observability:** drop the retired logs collection ([2bc32e1](https://github.com/vinjatovix/miBancal-api/commit/2bc32e1c54669700b42b6c437a5880ecdae268e9))
* **observability:** log rate limit refusals and alert on failed sign-ins ([27f318b](https://github.com/vinjatovix/miBancal-api/commit/27f318b27eed61546ff46d010356a96b0482602b))


### Bug Fixes

* **http:** resolve the client address through Cloudflare's ranges only ([3668ea9](https://github.com/vinjatovix/miBancal-api/commit/3668ea92ab1f4d40fcc493abd888bbfbea448d4f))

## [2.0.2](https://github.com/vinjatovix/miBancal-api/compare/v2.0.1...v2.0.2) (2026-12-15)


### Bug Fixes

* **consumers:** log kafkajs broker error replies as warnings ([368a4bd](https://github.com/vinjatovix/miBancal-api/commit/368a4bd28c28a5575348b3582f019a6151b772e4))

## [2.0.1](https://github.com/vinjatovix/miBancal-api/compare/v2.0.0...v2.0.1) (2026-12-15)


### Bug Fixes

* **locations:** send the location version and drop null from embedded location summaries ([d5f6475](https://github.com/vinjatovix/miBancal-api/commit/d5f6475daf588b8fd2de6de2bf32b1d44e8b6191))
* **openapi:** declare the layout location version and drop null from location responses ([3f139bf](https://github.com/vinjatovix/miBancal-api/commit/3f139bf68e840c5538bb004908d1de18f78a9f3c))

## [2.0.0](https://github.com/vinjatovix/miBancal-api/compare/v1.0.1...v2.0.0) (2026-12-15)


### ⚠ BREAKING CHANGES

* **users:** the API and the consumer worker refuse to start when JWT_DEFAULT_DURATION is not a positive integer followed by s, m, h or d. Log files are now logs/info-YYYY-MM-DD.log and logs/error-YYYY-MM-DD.log instead of info-logs.log and error-logs.log.
* **auth:** register, Google and GitHub sign-up bodies require acceptedTermsVersion, and TERMS_VERSION must be set in every environment before deploying; the front end must deploy at the same time.
* **reminders:** scope 'instance' and field 'plantInstanceId' are removed in favor of scope 'crops' and 'plantInstanceIds'. Agenda filter filter[plantInstanceId] is replaced with filter[plantInstanceIds][has|hasAny].

### Features

* add geographic context features for beds and locations ([c53a2a8](https://github.com/vinjatovix/miBancal-api/commit/c53a2a841a2e5e837a72a30dd3c254e7ce28e318))
* **anomalies:** add encyclopedic content with support resources and confused-with ([72bc52b](https://github.com/vinjatovix/miBancal-api/commit/72bc52b5d9cc6a776708bdac7b8e1bbb661351c6))
* **anomalies:** add favourable weather conditions for diseases and pests ([30af283](https://github.com/vinjatovix/miBancal-api/commit/30af283c6f0a20b30b92f95359255e6a5ff5f37a))
* **anomalies:** close long flights and keep pest projections in season ([53ab335](https://github.com/vinjatovix/miBancal-api/commit/53ab335e6e93bf361e45bd3813377825f329955a))
* **anomalies:** curate the remedy links of the anomaly catalog ([a8c8fe7](https://github.com/vinjatovix/miBancal-api/commit/a8c8fe7e371b799325747f4cc126c183d48bb021))
* **anomalies:** implement anomaly bounded context with CRUD ([3de9829](https://github.com/vinjatovix/miBancal-api/commit/3de9829f6eedf45d92a9de6200524df19a786017))
* **anomalies:** judge weather risks by season and infection criteria ([3146af5](https://github.com/vinjatovix/miBancal-api/commit/3146af5e5d42a2fb2727c6ebfecd2fafd55f2a27))
* **anomalies:** keep plant anomaly links consistent ([95ca075](https://github.com/vinjatovix/miBancal-api/commit/95ca075346b4a6ec5c1a4500073b483fc071e954))
* **anomalies:** link anomalies to the garden inputs that treat them ([d0199df](https://github.com/vinjatovix/miBancal-api/commit/d0199df15284d06c1c96e20fe0ababcb9877e327))
* **anomalies:** model every flight of the pest season in emergence windows ([1bfb9f8](https://github.com/vinjatovix/miBancal-api/commit/1bfb9f84e638d9811dda6c7449eb9c366debe1fc))
* **anomalies:** open temperature bands and make humid hours optional ([aa4589f](https://github.com/vinjatovix/miBancal-api/commit/aa4589f7e19b3bdee66a6491d3aaed9128c4b3db))
* **auth:** add admin role management concurrency safeguard ([822c42f](https://github.com/vinjatovix/miBancal-api/commit/822c42fe14c091fcefd2cf7af69d147855ce1160))
* **auth:** add admin role management with user discovery ([0354531](https://github.com/vinjatovix/miBancal-api/commit/03545312ce443d1932971141568f946d44d70f4e))
* **auth:** add collaborator role ([9025a82](https://github.com/vinjatovix/miBancal-api/commit/9025a8233c82c3af8ea24142163bc5d98a79f43d))
* **auth:** add GitHub OAuth login ([d284698](https://github.com/vinjatovix/miBancal-api/commit/d284698bd7fa473c259ca34b4ce6109f68ee121a))
* **auth:** add Google OAuth login ([0c93f32](https://github.com/vinjatovix/miBancal-api/commit/0c93f3207cb91633f7f30d73fa13f66d7c4ec27a))
* **auth:** record terms acceptance at sign-up ([ee005ed](https://github.com/vinjatovix/miBancal-api/commit/ee005ed9f4c075ec0581eaf0f1241dabcc835021))
* **beds:** add optional environment and bed type to bed aggregate ([b92bb2d](https://github.com/vinjatovix/miBancal-api/commit/b92bb2d0a5c26e985139447a785e3ce4ce3527df))
* **beds:** copy beds with optional crop cloning ([1180384](https://github.com/vinjatovix/miBancal-api/commit/118038424c2e9ca23c4eb093d5fa33d1c3e0a084))
* **beds:** include deletion timestamp in BedDeleted event ([2152668](https://github.com/vinjatovix/miBancal-api/commit/2152668a68ac5071785abd751cc6259e548e8768))
* **beds:** link beds to locations and support location filtering ([c61f187](https://github.com/vinjatovix/miBancal-api/commit/c61f1874feb08a629418e0bffe7f71d7d48aac0f))
* **beds:** name the cause of a refused bed update ([0e9ec81](https://github.com/vinjatovix/miBancal-api/commit/0e9ec81279e2301139a08eee7a2aedfcd2193d61))
* **beds:** support round beds through a shape value object ([1628e14](https://github.com/vinjatovix/miBancal-api/commit/1628e145a94dbdc896e61f15fac98703d8f3b65e))
* **bookmarks:** add user plant bookmarks collection ([656720a](https://github.com/vinjatovix/miBancal-api/commit/656720ad85538b1f8f5143737201bd736b576f1f))
* **bookmarks:** enhance plant bookmark functionality with user metadata tracking ([3ce8631](https://github.com/vinjatovix/miBancal-api/commit/3ce863115e1ee069250ed4882cad2a4b5eee599a))
* **cache:** integrate Redis and in-memory cache-aside for catalog reads ([7785412](https://github.com/vinjatovix/miBancal-api/commit/7785412bac044ea23574a40f7df55129906693af))
* **docker:** enhance development setup with concurrent service execution ([dd17571](https://github.com/vinjatovix/miBancal-api/commit/dd175713b6c4614a3ca3c22848260be5ee27d628))
* **events:** add local kafka web ui for developer observability ([49401ca](https://github.com/vinjatovix/miBancal-api/commit/49401cae64c803f097628fa5caa6401ebf600571))
* **events:** cascade crop removal asynchronously on bed deletion ([d975185](https://github.com/vinjatovix/miBancal-api/commit/d9751857e5cff6fa4547c477f61494bde72590d7))
* **events:** consume domain events idempotently via processed-events ttl ([1790856](https://github.com/vinjatovix/miBancal-api/commit/179085602b6ce87f44bd2406636c49a0537b6af4))
* **events:** create outbox collection and pending-lookup index ([1494b0c](https://github.com/vinjatovix/miBancal-api/commit/1494b0cb84aba14969565ab0bb7c01d5dc39c830))
* **events:** dispatch domain events through a consumer registry ([e87db74](https://github.com/vinjatovix/miBancal-api/commit/e87db74ff9ae5542d41ddf0378b1aa0988c70beb))
* **events:** publish and handle domain events for bed deletion and plant likes ([bf35918](https://github.com/vinjatovix/miBancal-api/commit/bf35918b24fa2fb9929a4c9935ad7ebf9afa0c2f))
* **events:** recover stalled outbox tailer with watchdog ([4d96ec7](https://github.com/vinjatovix/miBancal-api/commit/4d96ec7a754c68e5646f5edddb577a8c7b1ef1cd))
* **events:** route consumer failures through progressive retry topics and dlq ([258f28e](https://github.com/vinjatovix/miBancal-api/commit/258f28ee87614a3f8419a05bf1798660584bcbbd))
* **events:** route outbox events to kafka with configurable topic ensure ([1e3dcba](https://github.com/vinjatovix/miBancal-api/commit/1e3dcba3998b359461ba11ba94afa98da657acb2))
* **events:** stage domain events to outbox within transactions ([560bd9c](https://github.com/vinjatovix/miBancal-api/commit/560bd9c5d43bec4f873f8900e2da45695de22952))
* **events:** tail outbox collection with change stream worker ([58f731d](https://github.com/vinjatovix/miBancal-api/commit/58f731d632a416f6c43d568645e13a0236d4f785))
* **garden-inputs:** implement garden input bounded context with CRUD and recipes ([905fe2e](https://github.com/vinjatovix/miBancal-api/commit/905fe2e84053613d405efe5cb5487a2a024da8dc))
* **locations:** add pest spring emergence outlook per location ([ebe5eb9](https://github.com/vinjatovix/miBancal-api/commit/ebe5eb96a96cd70f2d08e742c750f6f5cd1ea700))
* **locations:** give each layout crop the day it entered its bed ([0fa28ca](https://github.com/vinjatovix/miBancal-api/commit/0fa28ca1d8a13ac95571654cc947cc7cc03af696))
* **locations:** include sowing hole and seed lot in layout crops ([478548e](https://github.com/vinjatovix/miBancal-api/commit/478548e749b5e449e358549f4048fb6ef9858694))
* **locations:** put the crops in the location layout ([bcb8ed4](https://github.com/vinjatovix/miBancal-api/commit/bcb8ed466c289322a99df756e1fb9c9f782c3921))
* **locations:** redefine location model to geographic coordinates ([f205423](https://github.com/vinjatovix/miBancal-api/commit/f205423cea4c3fd21cca15abd28954e00695f800))
* **locations:** show crop risks in the anomaly outlook ([98e72a6](https://github.com/vinjatovix/miBancal-api/commit/98e72a631323c076810edbaeb652331bb21b5a32))
* **locations:** summarise anomaly alerts across locations ([ff34a6f](https://github.com/vinjatovix/miBancal-api/commit/ff34a6f9e352aa6d4fb277f136d22511702223ee))
* **observability:** export every process's logs to Grafana over OpenTelemetry ([3ddc268](https://github.com/vinjatovix/miBancal-api/commit/3ddc268b45d6c7f2a5b2f82f2ae2aa34d17477a2))
* **observability:** export metrics to Prometheus with a dashboard and alerts ([f7e9f86](https://github.com/vinjatovix/miBancal-api/commit/f7e9f86401fff93b6fc26bf63fee1575912edc91))
* **observability:** export telemetry from production and retire file and MongoDB logs ([f961a85](https://github.com/vinjatovix/miBancal-api/commit/f961a85d1abfe921547eda09cd9e316513942815))
* **observability:** mask personal data in logs and traces ([3ebc8f5](https://github.com/vinjatovix/miBancal-api/commit/3ebc8f5d1007d898d3cb93011a73bf88f186f9fd))
* **observability:** trace requests through the outbox and Kafka to consumers ([9fa6735](https://github.com/vinjatovix/miBancal-api/commit/9fa67350dfaddeb9481ca07add7a4eb70d364e29))
* **plant-instances:** give the crop batches a plan-editor contract ([ac71f58](https://github.com/vinjatovix/miBancal-api/commit/ac71f58ddd849797532476592750a4b842729b82))
* **plant-instances:** remove crops with a reason and list their history ([4b2b26f](https://github.com/vinjatovix/miBancal-api/commit/4b2b26f531f9de9d4313af76b1c18bc55794f98b))
* **plant-instances:** support atomic batch placement, update, and removal ([461caff](https://github.com/vinjatovix/miBancal-api/commit/461caff015a90c0a98d8704447c9cdbe012f7183))
* **plant-relations:** implement aggregate root and mongo repository ([ae0f1a9](https://github.com/vinjatovix/miBancal-api/commit/ae0f1a9135d17dfb9c98b5ddcc4a538a7131cd0b))
* **plant-relations:** implement CRUD use cases and API endpoints ([94388d5](https://github.com/vinjatovix/miBancal-api/commit/94388d5c0b6744b2ad3c2b0209e59675d2c5fdcc))
* **plant-relations:** implement hierarchical and broadcast companion resolution ([65cfca9](https://github.com/vinjatovix/miBancal-api/commit/65cfca90e4295362f9a9b9d407e9e7ced28dcb04))
* **plant:** add likes functionality with ([24f090f](https://github.com/vinjatovix/miBancal-api/commit/24f090fea5c40903cf65a769cf58087ce928aa99))
* **plantInstances:** compute crop thermal progress and harvest projection ([3292760](https://github.com/vinjatovix/miBancal-api/commit/32927601dbb17fdacc2c2a94e1838eb0a96609a8))
* **plantInstances:** record the planting day of bought seedlings ([f11842f](https://github.com/vinjatovix/miBancal-api/commit/f11842fd49c3fd2235bd2f8a09559502f5025d5e))
* **plantInstances:** transplant crops between beds and locations ([0b0a358](https://github.com/vinjatovix/miBancal-api/commit/0b0a3585fbb942b3142d868b3526ecf525b8c05b))
* **plantInstances:** treat seedbeds as beds and record explicit sowing dates ([466b430](https://github.com/vinjatovix/miBancal-api/commit/466b430c6de5fed10e8c59a692019c51f81094cf))
* **plants:** add optional thermal phenology block to plant aggregate ([549d8b1](https://github.com/vinjatovix/miBancal-api/commit/549d8b13289b50944a796bf2f6c3d1e617983fa0))
* **plants:** implement genus-based filtering and slug lookup with data migrations ([1654dbe](https://github.com/vinjatovix/miBancal-api/commit/1654dbe442a4fb6678cf1d9d9a4c884a4784fb88))
* **plants:** make phenology.sowing block optional ([845365d](https://github.com/vinjatovix/miBancal-api/commit/845365d42f85684a200e29e3ca61c08c41f44970))
* **plants:** read plants and their relations in batches ([8e90a2d](https://github.com/vinjatovix/miBancal-api/commit/8e90a2d9a7916492dc343bba383293fdb859c3af))
* **rate-limit:** implement per-user rate limiter for authenticated routes ([3e6eab1](https://github.com/vinjatovix/miBancal-api/commit/3e6eab1cfa00d6b2634ddfe5caf4ffa4af4cbb94))
* **reminders:** dismiss a crop's pending reminders when it is removed ([1b4a2f9](https://github.com/vinjatovix/miBancal-api/commit/1b4a2f9a6adac2791f24ded0c1ec6cc420569335))
* **reminders:** dismiss pending reminders when a bed is deleted or emptied ([4728851](https://github.com/vinjatovix/miBancal-api/commit/4728851c1fe6c0e0d8ac89f5fefa4cb49d2797b2))
* **reminders:** give reminders their final shape ([93d58df](https://github.com/vinjatovix/miBancal-api/commit/93d58dff5b546daa27f0b756347428316788c87b))
* **reminders:** plan, resolve and list care reminders ([6a3be89](https://github.com/vinjatovix/miBancal-api/commit/6a3be89cc76ea9ac9ddcf58bc2d4a939ea3caef3))
* **reminders:** target crop sets in a bed instead of single instances ([b003026](https://github.com/vinjatovix/miBancal-api/commit/b003026f56834ae8451764104c2af1005c312b12))
* **seed-lots:** track seed lots and the germination of what is sown ([f55ef73](https://github.com/vinjatovix/miBancal-api/commit/f55ef736a0da701db779ca5d22cbf4e2c7e39f0d))
* **shared:** add domain event primitives and aggregate event recording ([220217e](https://github.com/vinjatovix/miBancal-api/commit/220217e4bce096bd1838915072993d5833effc53))
* **shared:** add EventBus port and in-memory adapter ([c3e415a](https://github.com/vinjatovix/miBancal-api/commit/c3e415abc915ca7eda306adf9acc5d30fd8f9856))
* **spatial:** allow negative bed coordinates and remove canvas dimensions ([9d89cf0](https://github.com/vinjatovix/miBancal-api/commit/9d89cf0132eef525313b9c91202c6f29e556a928))
* **spatial:** implement cross-bed companion and location layout engine ([1db6cf6](https://github.com/vinjatovix/miBancal-api/commit/1db6cf6f581c42ed95c1b67321852f3d33e333ea))
* **users:** delete an account and everything it owns on request ([0e60c1a](https://github.com/vinjatovix/miBancal-api/commit/0e60c1ac14b26c91b8b07839e2d9203a742cfc5f))
* **users:** export a user's personal data as a downloadable file ([972c0a7](https://github.com/vinjatovix/miBancal-api/commit/972c0a7bd91645de80d025cfdafa049b6ff008f3))
* **weather:** add a one-shot run mode for the weather worker ([9fe77f1](https://github.com/vinjatovix/miBancal-api/commit/9fe77f12da50df9a678569e4f37456359f851203))
* **weather:** add agronomic variables to forecast and history ([e7468e8](https://github.com/vinjatovix/miBancal-api/commit/e7468e8f83b442cc5ed035b971b3df09a3f7bb4e))
* **weather:** backfill five years of history and compute cell climatology ([339ed93](https://github.com/vinjatovix/miBancal-api/commit/339ed935b81eb91ab9a7ad79e38a802f930f35c5))
* **weather:** provide site forecast and durable history backfill ([291b174](https://github.com/vinjatovix/miBancal-api/commit/291b174dc90e31019a536fdddba8cb55713ad8ef))
* **weather:** remove generic gdd from weather variables ([144f5f0](https://github.com/vinjatovix/miBancal-api/commit/144f5f0f364f5cf957674811954f3aed7139e1c3))


### Bug Fixes

* **anomalies:** remove weeds category ([d12be57](https://github.com/vinjatovix/miBancal-api/commit/d12be577def8cf46d3d07ebe16b59e5ee8726bdc))
* **cache:** set family 0 for railway ([2890d66](https://github.com/vinjatovix/miBancal-api/commit/2890d66b5c4a8bdb7f7c4298056e6f4310bf193d))
* **deps:** share the mongodb driver with winston-mongodb ([5a003c2](https://github.com/vinjatovix/miBancal-api/commit/5a003c231c077ff3518a4966b79200c9deef0181))
* **deps:** upgrade the mongodb driver to 7.10 ([d9f81b9](https://github.com/vinjatovix/miBancal-api/commit/d9f81b989872ed641b1bbaaece59b8b43f2bb88d))
* **env:** add placeholders for Google and GitHub OAuth credentials ([42227d4](https://github.com/vinjatovix/miBancal-api/commit/42227d44df8db65a0e6917c4a13a9d3ce1cefbf4))
* **events:** store domain payload flat without duplicating envelope fields ([2c10c1a](https://github.com/vinjatovix/miBancal-api/commit/2c10c1a118c275127de866e7f27f93f9ede51580))
* **logging:** keep the app's database connection open from the log transport ([49c0d27](https://github.com/vinjatovix/miBancal-api/commit/49c0d276b6a022b001626e444b39d55d2486fb26))
* **outbox:** survive transient mongo outage during tailer reconnect ([5b7cc7f](https://github.com/vinjatovix/miBancal-api/commit/5b7cc7f636d7d869bc337515cfab2bd7deeec161))
* **plants:** recompute legacy plant slugs ([f569882](https://github.com/vinjatovix/miBancal-api/commit/f569882db7709e1ffc88bc8f94871ecaee7d1087))
* **release:** add manifest file and update release-please configuration ([2067b97](https://github.com/vinjatovix/miBancal-api/commit/2067b9781e919d333143cd2e987f2db863247d02))
* **release:** configure packages mapping and openapi extra-files path ([b08c68b](https://github.com/vinjatovix/miBancal-api/commit/b08c68b89c1a2b154849c2351199e89b9fb5f982))
* **security:** fix client ip rate limit ([a07c819](https://github.com/vinjatovix/miBancal-api/commit/a07c819c2bb2a9bbb18c90a38124df944fe01115))
* **worker:** decouple mongo and logger envs from api config ([cdf2930](https://github.com/vinjatovix/miBancal-api/commit/cdf29303397ad3c7944b83b38a6c1b350e4fb82f))

## [1.0.1](https://github.com/vinjatovix/agro-back/compare/v1.0.0...v1.0.1) (2026-10-16)


### Bug Fixes

* enable trust proxy for production deployments behind Railway ([fdffe82](https://github.com/vinjatovix/agro-back/commit/fdffe82f6060a29dc5469ef15e5ba511c9ab3ec2))

## 1.0.0 (2026-10-16)


### ⚠ BREAKING CHANGES

* **auth:** GET /auth/validate/:token is removed; clients must call POST /auth/activate with the token from the activation link.
* **domain:** knowledge.watering.amountMm is removed from the plant contract and returns 400 in POST and PATCH. Empty or whitespace-only identity.name.primary, identity.scientificName and identity.family in plant PATCH return 400 (before: stored empty or ignored).
* **api:** clients must send If-Match on those writes or get 428. No transition window: ship a forward-compatible front first (send If-Match only when an ETag is known), then deploy the backend. Stale versions return 412, foreign beds 404, a repeated DELETE 404.
* query semantics moved out of OpenAPI into Query DSL Contract

### Features

* add .env.test configuration and update dotenv integration for test environment ([33c75fa](https://github.com/vinjatovix/agro-back/commit/33c75fa7db851662bd0ee25f93edd0921fd7ccc2))
* add debug script for feature tests and remove errorhandler middleware ([846f997](https://github.com/vinjatovix/agro-back/commit/846f997c74a516ec0cf3dc4cc90344f7e2af7cb6))
* add Get All Plants functionality with controller and routes ([b69cf98](https://github.com/vinjatovix/agro-back/commit/b69cf98ab0af15ae651b8f3484ae4696db516c74))
* add health check service and logging capabilities ([7637548](https://github.com/vinjatovix/agro-back/commit/76375480deec81ef4b3546fe95783c19513b7dce))
* add mock data for events, fertilizers, pests, plant attributes, plant families, plant relations, and remedies ([0f4ea80](https://github.com/vinjatovix/agro-back/commit/0f4ea804b13a17a6b84830006f64a10cb78d5b19))
* add OpenAPI contract validation for responses ([7e798cd](https://github.com/vinjatovix/agro-back/commit/7e798cd01e319e915a670ee1854fce22c7d17198))
* align family PATCH route and controller with openapi.yaml ([9fe8041](https://github.com/vinjatovix/agro-back/commit/9fe80411bebcf41d0ce1c710472b64c24d3f12a0))
* **api:** add families endpoint to openApi spec and update API prefixes ([2fe3f09](https://github.com/vinjatovix/agro-back/commit/2fe3f0904dc2f4f9c5cf50fc7b08082cdc891c5c))
* **api:** add zod request validation middleware ([6243cb5](https://github.com/vinjatovix/agro-back/commit/6243cb5c6770a866e9d8db85e32ecea3ed1124b4))
* **api:** enhance families and plants endpoints with pagination and filtering ([281e83d](https://github.com/vinjatovix/agro-back/commit/281e83dd860c380229a3fa1a30a2cae8aac40bb3))
* **api:** implement family API invoker and request validation schema ([1094ab8](https://github.com/vinjatovix/agro-back/commit/1094ab8d07fe32a974cd391b1e3b0a6fc9001137))
* **api:** introduce Beds aggregate endpoints and PlantInstance contract expansion; align OpenAPI and refactor module boundaries ([e46f4f7](https://github.com/vinjatovix/agro-back/commit/e46f4f75976b5fd36b0f97f281215be5bb270e8d))
* **api:** require If-Match on writes and expose version ETag ([86bfe3b](https://github.com/vinjatovix/agro-back/commit/86bfe3bb67ad143567580073301cd55b3f2b3b5f))
* **auth:** activate local accounts through a one-time email token ([4b0725b](https://github.com/vinjatovix/agro-back/commit/4b0725bed5324a6f291ad6353adb6c363a37bf5c))
* **auth:** add password reset flow with email notifications ([3b6e2bb](https://github.com/vinjatovix/agro-back/commit/3b6e2bb0bffdc65324fc241c59d74acf79337d2a))
* **Auth:** implement authentication flows and expand test coverage ([426250e](https://github.com/vinjatovix/agro-back/commit/426250e0a2e936fa671903d43ada369e77994c42))
* **Auth:** implement Google authentication flow ([84797b1](https://github.com/vinjatovix/agro-back/commit/84797b166ad7f22b50846bd710beb1d2a0df4cd7))
* **auth:** migrate auth request validation to zod ([2f086c5](https://github.com/vinjatovix/agro-back/commit/2f086c540bbd4e44c0bd7d0465e5926e866a0290))
* **BasicSpatialService:** implement BasicSpatialService class with placement validation and collision detection; add corresponding tests ([07b0bce](https://github.com/vinjatovix/agro-back/commit/07b0bce1a41fc21f8c187ea4eaa04b12e8926f31))
* **Bed, BasicSpatialService, PlantRepository:** refactor methods to use async/await for better handling of asynchronous operations; update tests accordingly ([a41f3e4](https://github.com/vinjatovix/agro-back/commit/a41f3e4a1e6526d8d6a418d60746500f8ab5c85d))
* **Bed, BasicSpatialService:** refactor plant management to use getPlant method for radius calculation and update tests accordingly ([429f0e3](https://github.com/vinjatovix/agro-back/commit/429f0e36595e9ee5dda70aba100e13aef2aef488))
* **Bed, BasicSpatialService:** refactor plant management to use PlantRepository for retrieval and validation ([8ee6c43](https://github.com/vinjatovix/agro-back/commit/8ee6c4315fcbb4aac15ce9b124ba03c7b6c003b1))
* **Bed:** add integration tests for Bed class plant management and spatial validation ([1083f90](https://github.com/vinjatovix/agro-back/commit/1083f9001bdceb59770792477470906803201aaa))
* **Bed:** implement Bed class with plant management and spatial validation; add corresponding tests ([59276ce](https://github.com/vinjatovix/agro-back/commit/59276ce38bca70960a44a7fb4c0ad2547ee93672))
* **beds:** migrate bed and list query validation to zod ([de2c38d](https://github.com/vinjatovix/agro-back/commit/de2c38d2309966317f67c2f0f1c7bc023ec77872))
* **catalog:** serve plant and family reads through read repositories ([f1c6102](https://github.com/vinjatovix/agro-back/commit/f1c6102b0bcece8b1ad7c6b50e319dd377101306))
* **catalog:** support json:api sparse fieldsets and family include ([32270fd](https://github.com/vinjatovix/agro-back/commit/32270fd83245681d3f0dde05f4a7727261037fce))
* **chore:** add issue templates for bug reports and feature requests, and configure CI workflows ([5eb5e78](https://github.com/vinjatovix/agro-back/commit/5eb5e782069c914b6ee98206121d743ca38739f4))
* **Coordinates:** implement Coordinates class with distance and equality methods ([80c6fa1](https://github.com/vinjatovix/agro-back/commit/80c6fa1951bf4727d531cb47df5a7684f4e7dacc))
* **CreatePlant:** implement CreatePlant use case with validation and persistence; add CreatePlantDto interface and related tests ([cfb13f8](https://github.com/vinjatovix/agro-back/commit/cfb13f8cd7ef92807b0ee4af27db81e43c0c1c11))
* decouple domain and application layers from HttpError ([1c3e760](https://github.com/vinjatovix/agro-back/commit/1c3e76079473c58f90989c4d60561e8a52cb5430))
* **docker:** add MongoDB service with initialization script and health check ([6adf8f5](https://github.com/vinjatovix/agro-back/commit/6adf8f503fa0fbfb7903131afd309b5853d5fc7e))
* **domain:** keep audit metadata in memory and drop read-back after writes ([4ac8cd9](https://github.com/vinjatovix/agro-back/commit/4ac8cd9480ffd90a2861171aa15397806a9db9e0))
* **dto:** add buildPatch and deepMerge utilities for object manipulation using dot notation ([f2f2b1e](https://github.com/vinjatovix/agro-back/commit/f2f2b1e2da3f98ed3fb676ff4ef18b3471e3bbf8))
* **env:** add example environment configuration file ([018c00d](https://github.com/vinjatovix/agro-back/commit/018c00db02e527a9cc9e5ae5ed9bd862470b580c))
* **families:** add CreateFamilyDto and UpdateFamilyDto interfaces, implement familyApiMapper, and add corresponding tests ([f7b8690](https://github.com/vinjatovix/agro-back/commit/f7b86905b8132d60ad6edc4c8a60c6f05bd41430))
* **families:** implement CreateFamily use case, FamilyRepository interface, and corresponding tests ([c653bf7](https://github.com/vinjatovix/agro-back/commit/c653bf79e9bac8a6452dfbb8aad7b35c152b4433))
* **families:** implement Family entity and related types, mappers, and tests ([aafa2f9](https://github.com/vinjatovix/agro-back/commit/aafa2f95a3b05afc2cb19ed80335b1ca59364be5))
* **families:** implement ListFamilies use case with pagination and query options ([e2d54e7](https://github.com/vinjatovix/agro-back/commit/e2d54e7bfa671f5f202de2baf7b4ec595b07d60c))
* **families:** migrate family request validation to zod ([fda6950](https://github.com/vinjatovix/agro-back/commit/fda69508b3dcc87a05b85a491c6e8296c13f7451))
* **family:** add subfamilies field to FamilyExtraPrimitives and update validation schemas ([eb2a560](https://github.com/vinjatovix/agro-back/commit/eb2a5607164d7238e11b5e9e1c50ac36d9738c89))
* **family:** implement CreateFamily use case and associated controller and routes ([c0f6a08](https://github.com/vinjatovix/agro-back/commit/c0f6a08b3b44548c295a1e321de859453b8d191c))
* **family:** implement GetFamilyBySlugController and associated routes, schemas, and tests ([c56c999](https://github.com/vinjatovix/agro-back/commit/c56c999625ea60b8fadf8c8a1f6c801a665b3ed0))
* **family:** implement update functionality with new API endpoint and controller ([6a0b00f](https://github.com/vinjatovix/agro-back/commit/6a0b00f74012ad07ff10a5c5447d129a7769dc0a))
* **family:** update distribution field to support long text and enhance validation ([1ef6a40](https://github.com/vinjatovix/agro-back/commit/1ef6a402bc11715051049ac7b9ea608e190b4e7b))
* **GetPlant:** implement GetPlant use case with error handling and retrieval logic; add corresponding tests ([64e8ea8](https://github.com/vinjatovix/agro-back/commit/64e8ea85c838fc965819100d2f95f8f91caa88d7))
* implement addPlantToBed use case and refactor spatial services ([4a402a7](https://github.com/vinjatovix/agro-back/commit/4a402a7668f421be90f7d4d493f8fbf1d9555358))
* implement centralized error handling and validation response structure ([d9bc46c](https://github.com/vinjatovix/agro-back/commit/d9bc46c2783ce4321240d1352861f9adca397563))
* Implement Create Plant functionality with validation and error handling ([0bfbd0d](https://github.com/vinjatovix/agro-back/commit/0bfbd0d8fc001024228460fc45737dbb0258d3a4))
* implement Delete Plant functionality with controller, routes, and validation ([60ae4e0](https://github.com/vinjatovix/agro-back/commit/60ae4e00e1ac834e6f1e4872b530d0bea9aaf347))
* implement event mapping and domain types for agro events ([4fc17ce](https://github.com/vinjatovix/agro-back/commit/4fc17ce182c160baba1e11228fef01da88efb9ab))
* implement Get Plant functionality with validation and error handling ([593ff37](https://github.com/vinjatovix/agro-back/commit/593ff37d5c85c6d74feb24af49280483a5a7d752))
* implement OpenAPI documentation and Swagger setup for API endpoints ([a8db337](https://github.com/vinjatovix/agro-back/commit/a8db337f581220f3bca957e57d6418ed19ceec24))
* implement patching functionality for Plant entity and update repository methods ([45ac640](https://github.com/vinjatovix/agro-back/commit/45ac640e52d7c3fa14c1ea4a96d76bbd2610eb14))
* implement Update Plant functionality with controller, routes, and validation ([9751b5d](https://github.com/vinjatovix/agro-back/commit/9751b5d9743cf06627d3190f346a76deadae3605))
* **knowledge:** introduce Family taxonomy dataset and stabilize knowledge module v1.1.0 ([455729e](https://github.com/vinjatovix/agro-back/commit/455729e499174043ceb907d7554cfaed63f39757))
* **lifecycle:** set default timeout for Cucumber tests ([a8e8208](https://github.com/vinjatovix/agro-back/commit/a8e8208533715f5afb569f85fb50cbbfa92df158))
* **ListPlants:** implement ListPlants use case with retrieval logic and corresponding tests ([f3c3bdd](https://github.com/vinjatovix/agro-back/commit/f3c3bddbeeeaf2d3cdd7670f6f70cdb80714c241))
* **logger:** refactor logger setup and enhance MongoDB transport integration ([f2d4d13](https://github.com/vinjatovix/agro-back/commit/f2d4d1365b1404efafcaaac3fe984f52a8b7552b))
* **mailer:** add the Mailer port with Resend, console and in-memory channels ([a538ed3](https://github.com/vinjatovix/agro-back/commit/a538ed328cde96f7b3f2022fbf09f2ce19a61d39))
* migrate OpenAPI contract assertion to pure-openapi-assert ([ff76e1d](https://github.com/vinjatovix/agro-back/commit/ff76e1dd685f4762618d1bf7f4ce7f511edb7087))
* **migrations:** declare every index in formal schema migrations ([1ed3646](https://github.com/vinjatovix/agro-back/commit/1ed3646b06eddb08522aa00186f819c7a8c23400))
* **mongo:** enhance MongoQueryTranslator to support UUID mapping and complex filters ([cb6c908](https://github.com/vinjatovix/agro-back/commit/cb6c90836ba7a26a9c2920d6b0baf8e2b6128a2f))
* **mongo:** reorganize interfaces and update imports for MongoDB configuration and indexing ([5b69475](https://github.com/vinjatovix/agro-back/commit/5b69475e39cab80324473e4847f3828169edbd8a))
* **MonthSet:** implement MonthSet class with validation and utility methods ([509a806](https://github.com/vinjatovix/agro-back/commit/509a8067632030f4c3dd128fe20e188e89db77ea))
* **pagination:** add normalizePagination utility and integrate into MongoCrudRepository ([e844e67](https://github.com/vinjatovix/agro-back/commit/e844e67ea89e7232fac9d939322981f21ca18e09))
* **persistence:** add optimistic concurrency control to aggregates ([b7cb134](https://github.com/vinjatovix/agro-back/commit/b7cb13489d7d59a74cfbfa72bf262480842a14c5))
* **persistence:** implement MongoPlantRepository and MongoBedRepository with query options and filters ([f734993](https://github.com/vinjatovix/agro-back/commit/f734993600c3556f7640e20e7b35b2da517bf352))
* **persistence:** implement typed query DSL with MongoQueryTranslator and defensive filter handling ([fd35b6f](https://github.com/vinjatovix/agro-back/commit/fd35b6f25be43edf055d9306c6ad9898bf3519e1))
* **persistence:** sanitize regex query filters against redos ([2a1fdd5](https://github.com/vinjatovix/agro-back/commit/2a1fdd5928f0a038cbb10c26f5ae596101ed1f4d))
* **persistence:** update spec version to 1.1.0 and enhance repository retrieval semantics ([8584ea9](https://github.com/vinjatovix/agro-back/commit/8584ea90b2810742bdf9a18052834fd7df5ecf7f))
* **persistence:** wrap cross-aggregate writes in Mongo transactions ([2205443](https://github.com/vinjatovix/agro-back/commit/220544374f1e89e2e6771721705a3770d1ed49f4))
* **plant-instance:** extract crops into a standalone aggregate and collection ([10e5000](https://github.com/vinjatovix/agro-back/commit/10e5000c2eee41718f0672076015f352c4bb09a1))
* **plant:** add ecological traits and query filters ([b162c56](https://github.com/vinjatovix/agro-back/commit/b162c56da5f2c374147af77ef61200b515d913ba))
* **plant:** expose the primary plant image as a first-level field ([f80092f](https://github.com/vinjatovix/agro-back/commit/f80092f62abed8b79fd5fd8f75a2d0b11877ba66))
* **PlantFilter:** remove unused filter fields from PlantFilter and PlantQueryMapper ([22d9469](https://github.com/vinjatovix/agro-back/commit/22d946913b4ee3c867c72e2127a3564897dfb763))
* **Plant:** implement Plant class with properties and methods; add tests and factory methods for plant creation ([19f849a](https://github.com/vinjatovix/agro-back/commit/19f849a243a74e28dbde431a3a6eb4e119212b7d))
* **PlantInstance:** implement PlantInstance class with properties and methods; add CropGrowthStatus and PlantInstanceStatus types; introduce tests and scenario builders ([3c723d5](https://github.com/vinjatovix/agro-back/commit/3c723d5ad5ef4acd454dab681691219b53aeb387))
* **Plant:** introduce PlantLifecycle value object and CreatePlantProps type; refactor Plant class to utilize them ([487469e](https://github.com/vinjatovix/agro-back/commit/487469e6cddfc010c7afc699ce004782cc4e9138))
* **plant:** make knowledge resource type a closed enum ([10231f1](https://github.com/vinjatovix/agro-back/commit/10231f1991ea859e8da408daf0953ecc7ce74b71))
* **Plants:** add identity filter handling in PlantQueryMapper ([3ca582e](https://github.com/vinjatovix/agro-back/commit/3ca582e299c6d7e9f946760c932a55c0f6620e0c))
* **plants:** add PlantFilter interface and PlantQueryMapper for MongoDB queries ([13e79e9](https://github.com/vinjatovix/agro-back/commit/13e79e9642222a9d73e99cbddd78f773524a76b4))
* **plants:** implement DeletePlant use case with soft delete functionality ([c928ce5](https://github.com/vinjatovix/agro-back/commit/c928ce592e2101bd964f5a3681c406c939a81b0c))
* **plants:** introduce patch-based update flow with diff-driven persistence ([2170fb1](https://github.com/vinjatovix/agro-back/commit/2170fb16a81431d630d305f115417c554cf34c52))
* **plants:** migrate plant request validation to zod ([c6c3281](https://github.com/vinjatovix/agro-back/commit/c6c328180de8b5154c6f61e9c0e69a388d55b20a))
* **PollinationType:** add SPORE and NONE as pollination methods ([d9d3b5f](https://github.com/vinjatovix/agro-back/commit/d9d3b5ffecf5a94cdee20159b9065267954f0a39))
* **query:** add coerce method to QueryParserUtils for type conversion ([c2553bd](https://github.com/vinjatovix/agro-back/commit/c2553bd5ee443183acee645216c2b752078337f5))
* **query:** implement GenericQueryParser and associated utilities for query parsing ([a31389a](https://github.com/vinjatovix/agro-back/commit/a31389a246dd271151c9b87b5677b245ac79dc22))
* **Range:** add Range class with validation and utility methods ([4600893](https://github.com/vinjatovix/agro-back/commit/460089351f66dbeba5e8337309127f30f6fb220d))
* refactor plant data structure to include detailed sowing information and implement PlantSowing and PlantSowingPatch classes ([7f310d3](https://github.com/vinjatovix/agro-back/commit/7f310d39c7de9481f6cfcb3817c838d9ea13ca59))
* refactor plant family references from familyId to family across the codebase ([c4ef2c4](https://github.com/vinjatovix/agro-back/commit/c4ef2c4468c1f51da0d9eaa73f2c6a28bfa90653))
* **seeder:** add FamilySeeder for family creation and integrate with API ([4809923](https://github.com/vinjatovix/agro-back/commit/4809923cf8f91a853451368a684cfea65d3410e0))
* **server:** implement backend server with health check routes ([a59b6cc](https://github.com/vinjatovix/agro-back/commit/a59b6ccaf20cfd2fa04d21d7ba9ef9c8a23dd397))
* **shared:** standardize branded IDs on UUIDv7 and remove legacy Uuid ([632112d](https://github.com/vinjatovix/agro-back/commit/632112da45415b97569e6e32867f6a7b74925698))
* **spatial:** introduce SpatialPlantModel ([31c6682](https://github.com/vinjatovix/agro-back/commit/31c668280c633adfe9bd023c1c1acb60d70657ec))
* **test:** add health check feature and improve error handling ([27c8722](https://github.com/vinjatovix/agro-back/commit/27c87223919cac6d0e57d8904c93789fbc2cce2e))
* **tests:** add GetFamilyById and GetFamilyBySlug use case tests with error handling ([5c791fb](https://github.com/vinjatovix/agro-back/commit/5c791fb260748c20c7ff437488b4e7ef9393f9c9))
* **tests:** add unit tests for authentication and rate limiting middlewares ([422a82e](https://github.com/vinjatovix/agro-back/commit/422a82e016def36597237009eb4b6d0caeab7636))
* **tests:** add unit tests for QueryParserUtils methods ([fdf6ae4](https://github.com/vinjatovix/agro-back/commit/fdf6ae4b0d7a996e8e7067f83bfaa4f9d95daaea))
* **tests:** enable coverage collection in Jest configuration and update test scripts, remove c8 coverage ([c400cf4](https://github.com/vinjatovix/agro-back/commit/c400cf49e8bf9af75fb25d9bba2d38f9e7544309))
* update dependency injection for controllers ([60bc135](https://github.com/vinjatovix/agro-back/commit/60bc13537467c1ac5e507a8fdb3460109f88c390))
* update filter interfaces and refactor PlantQueryMapper for improved query handling ([cfe668a](https://github.com/vinjatovix/agro-back/commit/cfe668a89dc8905ad31d7da61167659ed0425011))
* update validation module with enhanced checkExact() behavior and new error handling rules ([c8150db](https://github.com/vinjatovix/agro-back/commit/c8150db2a825324df29c45b1e21d235e006552dd))
* **UpdatePlant:** implement UpdatePlant use case with PlantDtoMapper for patching and add corresponding tests ([6d0050b](https://github.com/vinjatovix/agro-back/commit/6d0050ba731f21694914a034ac7ca5519628c462))
* **utilities:** implement isRecord utility and refactor isPrimitive for type checking ([5c56bb2](https://github.com/vinjatovix/agro-back/commit/5c56bb20114e38a72e81cd49ebaeb39ad42264c7))
* **utils:** add utility functions for interpolation and JSON parsing ([87af540](https://github.com/vinjatovix/agro-back/commit/87af5401557124ccc0502ce1668ee3b65433b38a))
* **wiring:** auto-wire container components by naming convention ([2869aff](https://github.com/vinjatovix/agro-back/commit/2869aff92303653ebee639f622f78faadb82a267))


### Bug Fixes

* add collation support in MongoCrudRepository and MongoPlantRepository ([1d84d2d](https://github.com/vinjatovix/agro-back/commit/1d84d2d6e5804075d22f3764d67c1083b0f4fc4b))
* add query parser to server ([c279ac2](https://github.com/vinjatovix/agro-back/commit/c279ac2a730aa6217b0b85643343a01de9ca266c))
* **api:** log and mask 5xx HttpErrors in errorHandler ([7dc7917](https://github.com/vinjatovix/agro-back/commit/7dc79172b0c473346c57eb7ba13ac0aef182caa5))
* **auth:** equalize login timing to prevent account enumeration ([15aceec](https://github.com/vinjatovix/agro-back/commit/15aceecc2c8e3c9990ae02dd5875f484e01e5faf))
* **auth:** exclude id field in save/update ([3e2261e](https://github.com/vinjatovix/agro-back/commit/3e2261ebfdf0ae42bb2c14419bbc399734a7860e))
* **auth:** require a validated email in every mode ([9e3a8bd](https://github.com/vinjatovix/agro-back/commit/9e3a8bddc7139ddd34bdcc4366ed560e00efed9c))
* **beds:** update fromCreateInputToDomain to accept dynamic depth and initialize plantInstances ([c1a8171](https://github.com/vinjatovix/agro-back/commit/c1a81714b5d05ed7092ce83ef35a1a6a6fac0021))
* **build:** run route and wiring checks without runtime variables ([9859ccf](https://github.com/vinjatovix/agro-back/commit/9859ccf139b796bbfbf3ffeccefb7fa719ce3dba))
* **ci:** wait for a healthy Mongo before running tests ([c4749d2](https://github.com/vinjatovix/agro-back/commit/c4749d23011f2d302853c599ccb920da63523d12))
* **controller:** change error type to TypeError for array handling ([52c952e](https://github.com/vinjatovix/agro-back/commit/52c952e5c024a1ab4685b8f7b72066190e689efd))
* **Coordinates.test:** replace NaN with Number.NaN for clarity in test case ([7e928c2](https://github.com/vinjatovix/agro-back/commit/7e928c2733872fcbe9182101fbbe7de3db55f956))
* correct query field for aliases in PlantQueryMapper ([cbbe436](https://github.com/vinjatovix/agro-back/commit/cbbe4368e1b85d3521f82822ed26ef394e964be8))
* **dependencies:** update awilix, qs, and zod to latest versions ([6ec36a6](https://github.com/vinjatovix/agro-back/commit/6ec36a6a86664378b8cae8b3ce054cb38d3f3d1d))
* **Dockerfile_mongo:** streamline key generation and permissions setup in MongoDB Dockerfile ([c986471](https://github.com/vinjatovix/agro-back/commit/c9864710676318432a123c8626c49ce1edb3cd50))
* **docker:** fix local mongo docker ([87172ea](https://github.com/vinjatovix/agro-back/commit/87172ead45cc12a3859d9395b2b53236889fe0cd))
* enhance error handling for SyntaxError in request body ([251f62f](https://github.com/vinjatovix/agro-back/commit/251f62f487ed635c8263fe9f0c117b77d518b9e6))
* improve error handling in application entrypoint ([9fd77fd](https://github.com/vinjatovix/agro-back/commit/9fd77fddef240a209e38d12340486825bb2007b5))
* improve response validation logic to align with OpenAPI schema ([e787849](https://github.com/vinjatovix/agro-back/commit/e787849349a3a2b4711c041e767d265f2f2f5861))
* **interpolate:** use replaceAll for string interpolation ([52c952e](https://github.com/vinjatovix/agro-back/commit/52c952e5c024a1ab4685b8f7b72066190e689efd))
* **migrations:** close the client only once no operation is in flight ([66da6e6](https://github.com/vinjatovix/agro-back/commit/66da6e6aa82f15e37607b12b9d6807b5a9dca7e5))
* normalize path in getResponseSchema to ensure accurate OpenAPI matching ([de422c7](https://github.com/vinjatovix/agro-back/commit/de422c7797b0e433a1513bee431049a3da6da32b))
* **PlantMother:** replace random ID generation with uuid for consistent plant identification ([d5a6a99](https://github.com/vinjatovix/agro-back/commit/d5a6a99c1b29c9d11878ae7ae691b24f74b728dc))
* prevent MongoClientFactory from connecting to Mongo Atlas in test environment ([33c75fa](https://github.com/vinjatovix/agro-back/commit/33c75fa7db851662bd0ee25f93edd0921fd7ccc2))
* **Range.test:** replace NaN with Number.NaN for clarity in test case ([c18cc49](https://github.com/vinjatovix/agro-back/commit/c18cc49bf44aea51786e45fd187b39a60514e3ad))
* remove unnecessary type assertion in arrayElement method of Random class ([6e73e5a](https://github.com/vinjatovix/agro-back/commit/6e73e5a1bd21031c1a5075e8927f96fe9bb85f28))
* replace Error with TypeError for more specific error handling in Coordinates, MonthSet, and Range classes ([3399aec](https://github.com/vinjatovix/agro-back/commit/3399aec1ac640684443573b7a25b34b9a6528955))
* **smells:** improve code smells ([b2a80db](https://github.com/vinjatovix/agro-back/commit/b2a80db3a6c4538b38bcbbde00c6d1ecb0909315))
* update ESLint global ignores and improve test environment configurations ([a2f7e43](https://github.com/vinjatovix/agro-back/commit/a2f7e43d1e0d6023edb6aef67d369661e96d1678))
* update Jest configuration for coverage reporting and improve test scripts ([6c5c55e](https://github.com/vinjatovix/agro-back/commit/6c5c55ee9e09f95742067dec7950b37f97cd9ad1))
* update regex in interpolateRoute and interpolateJson for better key matching ([5670cf3](https://github.com/vinjatovix/agro-back/commit/5670cf345f94bb5a53ecb3fb4aeefc42ba7308aa))
* update UpdatePlant use case to utilize plantDomainMapper and add mappers index file ([210d857](https://github.com/vinjatovix/agro-back/commit/210d857a710ecb53f8e3c5c677a3bdd53b19f909))


### Code Refactoring

* **domain:** replace generic patch with aggregate mutation methods ([341173a](https://github.com/vinjatovix/agro-back/commit/341173ae04787d405fc4685ff54e4cf01c12cc8b))
* introduce Query DSL Contract and decouple query semantics from OpenAPI ([c17ea7f](https://github.com/vinjatovix/agro-back/commit/c17ea7f1d4734657ef797360e9b8f7eb96069d9c))
