# MODULE: CULTIVATION LOGS

version: 1.8.0
source-spec: v1.4.0
status: evolving

---

## 1. PURPOSE

The cultivation log is the journal of a garden: what a gardener did, to which bed or crops, and on which day.

It is the source for:

- the history of a bed and of a crop
- the reminders that follow from the work done ([Iteration 80](../../roadmap.md#iteration-80-reschedule-reminders-and-cancel-treatments-on-anomaly-recovery-via-kafka-events))
- later analysis and prediction

---

## 2. CORE CONCEPT

An entry states a fact. The log is append-only, except for the two kinds that follow the crop, the sowings and the plantings of bought seedlings:

- an entry of another kind is recorded once and never changes. No user operation edits it;
- a `sowing` entry follows the crop: when the sowing of a crop is confirmed (`sownHere`), gets another day or is taken back, the application changes which crops the sowing names (`cropsSnapshot`, `plantInstanceIds`), without changing its position (`date`, `recordedAt`, `id`). A crop leaves its sowing when the gardener takes back the confirmation, says that it was a bought seedling, corrects its sowing day or removes it as `mistake`. A sowing left without crops is deleted;
- a `seedlingPlanting` entry follows the crop in the same way ([Iteration 72j](../../roadmap.md#iteration-72j-record-the-planting-of-bought-seedlings)). A crop has its planting when it is saved with `boughtSeedling` and its `plantedAt` has started somewhere on Earth. It moves to another entry when its planting day or its nursery changes. It leaves its entry when the gardener clears `boughtSeedling`, puts the day off to one that has not started or removes the crop as `mistake`. An entry left without crops is deleted;
- the owner of the garden can delete it, for good, and an editor can delete the entries they recorded, except those of a handover (§9.1). A mistake is corrected by deleting the entry and recording it again. Whoever deletes it can choose that the reminders that it closed go back to pending (§9). Deleting a sowing takes back the confirmation mark (`sownHere`) from its active crops. Deleting a planting changes no crop: `boughtSeedling` also feeds the thermal progress and the history of the bed;
- undoing the completion of a reminder deletes the entries that it recorded, and correcting it replaces them with new ones ([reminders.md §3.3.2](reminders.md#332-undoing-and-correcting-a-completion)). It follows the same rule of who can delete each entry;
- nothing else changes or deletes it. Moving a crop, removing it for any reason but `mistake`, deleting a bed or a location and retiring a catalog item leave every entry as it was. Only the erasure of the account of the owner deletes the whole log. The erasure of the account of an editor replaces their name in the entries they recorded, and nothing else (§8).

Recording an entry is announced with the event `cultivation-log-entry.recorded`, stored in the same transaction as the entry. The entries of a handover (§5.3) and the automatic entries recorded by the application for `sowing`, `seedlingPlanting` and `thinning` are not announced, because no reminder reacts to them. Nor are those written by completing a reminder ([reminders.md §3.3.1](reminders.md#331-completing-a-reminder-with-its-work)), because that operation already closes the reminder and plans the next watering. The entries that the application writes for a `transplant` or a `prickingOut` are announced, and complete reminders of their type. Deleting an entry announces nothing. The event names the entry, its owner, its place, its type and its day. The owner is the owner of the garden, whoever recorded the entry. It carries no details, no notes and no username ([event-bus.md §3.2](event-bus.md)).

Recording changes no bed, no crop and no reminder by itself. The exception is an entry written by completing a reminder: both are stored in one transaction, with the next watering. Deleting changes no reminder either, unless the request asks to reopen those that the entry closed. Deleting a sowing does change its active crops: they lose `sownHere`, and their `version` grows. The reminders react to the event a moment later ([reminders.md §5](reminders.md)).

The entry of a transplant completes a `transplant` reminder of its crop when no other crop of that reminder is needed ([reminders.md §5.1](reminders.md#51-what-an-entry-covers)). The move itself completes the `transplant` and `prickingOut` reminders whose several crops moved together, in its own transaction, so the entry leaves them alone ([Iteration 94e](../../roadmap.md#iteration-94e-crop-reminders-between-shared-and-unshared-locations), [reminders.md §6](reminders.md#6-cascading-invalidation-rules)). An entry of several crops does what one entry of each crop would do. The entry of a pricking out completes the `prickingOut` reminders by the same rule, and no `transplant` reminder. A transplant or pricking out reminder of a whole bed is completed by its status. The application writes the entries of a move ([Iteration 72i](../../roadmap.md#iteration-72i-one-log-entry-for-the-plants-transplanted-together)) in the transaction of the move, one for each different combination of origin, destination and species (§5). It writes a move to a seedbed only as a `prickingOut`, but a person can still record it by hand as a `transplant`.

---

## 3. CURRENT STATE `[DELIVERED ([Iteration 70](../../roadmap.md#iteration-70-implement-append-only-cultivationlog-aggregate-with-scopes), [Iteration 71](../../roadmap.md#iteration-71-validate-plantid-presence-rules-per-cultivationlog-type), [Iteration 72](../../roadmap.md#iteration-72-expose-endpoints-to-record-list-and-delete-cultivationlog-entries))]`

Delivered: the `CultivationLogEntry` aggregate, the use cases `RecordCultivationLogEntry` and `DeleteCultivationLogEntry`, the storage, and the place of the log in the personal data export and the account erasure. The code lives in `src/Contexts/Agro/CultivationLogs`.

Iteration 71 added the species of a bed entry (`plantId`, §5.2): the rule for every type and scope, the check against the plant catalog, its storage and its place in the export.

Iteration 72 added the endpoints of §9, the use cases `ListCultivationLogEntries` and `GetCultivationLogEntryById`, and the indexes of the listing filters (§7).

[Iteration 72b](../../roadmap.md#iteration-72b-historical-bed-and-crop-identity-in-cultivation-log-entries) added the immutable snapshot fields `bedName`, `locationId` and `cropsSnapshot`, captured when recording the entry so historical log readings retain the bed's name and crops even after the bed or crops are deleted.

[Iteration 80](../../roadmap.md#iteration-80-reschedule-reminders-and-cancel-treatments-on-anomaly-recovery-via-kafka-events) made `RecordCultivationLogEntry` announce each entry, and added the search for later work of one type (`findLaterThan`), which the reaction of the reminders uses.

Iteration 94b shares the log of a shared location between its owner and its editors: the author of each entry, the origin of a transplant, the views of an editor (§9.1) and the filter by permission.

[Iteration 94c](../../roadmap.md#iteration-94c-hand-over-beds-and-plants-to-a-shared-garden) added the type `handover` (§5.3), which the system records in both gardens.

[Iteration 72d](../../roadmap.md#iteration-72d-log-entries-for-a-set-of-crops) added the scope `crops`: one entry for a set of crops of one bed (§4.1).

[Iteration 72f](../../roadmap.md#iteration-72f-more-kinds-of-work) added seven work types: four manual (`weeding`, `mulching`, `staking`, `soilPreparation`) and three automatic (`thinning`, `prickingOut`, `sowing`), and allowed sowings to join and follow the crop.

[Iteration 72j](../../roadmap.md#iteration-72j-record-the-planting-of-bought-seedlings) added the automatic type `seedlingPlanting`, which follows the crop as a sowing does and can name the nursery.

---

## 4. THE ENTRY

| Field                                    | Presence                                                | Rule                                                                                                            |
| ---------------------------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `id`                                     | always                                                  | UUID given by the caller; an id in use is a conflict                                                            |
| `userId`                                 | always                                                  | the owner of the garden, also when an editor records                                                            |
| `recordedBy`                             | from Iteration 94b                                      | username of whoever recorded it; absent in older entries                                                        |
| `scope`                                  | always                                                  | `bed`, `instance` or `crops`                                                                                    |
| `bedId`                                  | always                                                  | given with scopes `bed` and `crops`; taken from the crop with `instance`                                        |
| `bedName`                                | when bed existed                                        | snapshot of bed name at recording time                                                                          |
| `locationId`                             | optional                                                | snapshot of bed location at recording time if set                                                               |
| `originLocationId`, `originLocationName` | `transplant`, `prickingOut`, from Iteration 94b and 72f | snapshot of the location that the crop left; never in an answer of the API                                      |
| `cropsSnapshot`                          | always                                                  | list of `{ plantInstanceId, plantId }` at recording time; updated when a sowing or a planting follows its crops |
| `plantInstanceId`                        | only with `instance`                                    | required there, refused with the others                                                                         |
| `plantInstanceIds`                       | only with `crops`                                       | required there, refused with the others: 1 to 1000 crops, none repeated, in the order given                     |
| `plantId`                                | only with `bed`, by type                                | UUID of a catalog plant (§5.2); stored as a binary UUID                                                         |
| `type`                                   | always                                                  | one of the sixteen types of §5                                                                                  |
| `date`                                   | always                                                  | calendar day; refused when it has not started anywhere yet                                                      |
| `details`                                | when the entry has any                                  | by type (§5); an entry with no detail has no `details`                                                          |
| `notes`                                  | optional                                                | trimmed, 1 to 1000 characters                                                                                   |
| `recordedAt`                             | always                                                  | instant of recording, from the server clock                                                                     |

An entry has no audit metadata. The API never answers its `version`: a stored entry gets one when the account of its author is erased and the mark replaces the name (§8), and the version also grows when the application updates a sowing or a planting to follow its crops. An entry without the field is at version `0`. An absent value leaves no field: `null` is never stored.

### 4.1 Scopes

- `bed`: the work was done on the whole bed. The bed must be an active bed that the gardener can open: their own, or one of a location they edit.
- `instance`: the work was done on one crop. The crop can be in any status, so work can still be written down after the crop was removed. An editor needs access to the location where the crop stood that day and to the one where it stands now, or where it last stood. Otherwise the crop does not exist for them (`404`).
- `crops`: the work was done on several crops of one bed ([Iteration 72d](../../roadmap.md#iteration-72d-log-entries-for-a-set-of-crops)). The entry names the bed and its crops, 1 to 1000 and none repeated, in the order that the gardener gives. The limits are the ones of a reminder. Every crop must have been in that bed on `date`; its status does not matter, and the bed can be deleted since. For an editor, each crop follows the rule of `instance`.

A set of one crop is valid, and does to the reminders what an entry of that crop does. **Known limit.** A list gives every crop of a set. A page of 25 entries of 1000 crops each would weigh about 3.7 MB before compression (an estimate).

The entries recorded before this scope existed were not converted, and entries of one crop each are never joined into a set, except in a `sowing` and a `seedlingPlanting`. A crop whose sowing is confirmed joins the sowing of the same bed, day and author that already names a crop of its species. The crops of one action that find none share a new entry for each bed, day and author, also when they are of several species. An entry holds up to 1000 crops, and the rest go to another.

The plantings of bought seedlings differ in these points:

- One entry holds one species, one nursery and one author, for a bed and a day. Crops without a nursery have their own entry.
- The bed is the one where the seedling was first planted, a seedbed included. A later transplant writes its own entry and leaves the planting as it is.
- A crop that changes its day or its nursery keeps the author of the entry that it leaves. A crop that stops being a sowing and becomes a bought seedling, or the opposite, takes the author of the change.
- A day that has not started anywhere on Earth writes nothing, and nothing writes the entry when the day comes. The gardener confirms the planting by saving `boughtSeedling` again, also with the same values or as `{}`. That save writes the entry that is missing and raises no version of the crop. An update that does not name `boughtSeedling` never writes it.
- The crops that were bought before this type existed get their entry in the same way, with their real day.

A refused set stores nothing. The error names the crops at fault by their place in the set, from 0 (`plantInstanceIds.<index>`):

| Refused                                                     | Answer | Key                        |
| ----------------------------------------------------------- | ------ | -------------------------- |
| no `bedId`                                                  | `400`  | `bedId`                    |
| no set, an empty one or more than 1000 crops                | `400`  | `plantInstanceIds`         |
| a repeated crop, each one after the first                   | `400`  | `plantInstanceIds.<index>` |
| a `transplant`, also of one crop                            | `400`  | `scope`                    |
| a `plantId`                                                 | `400`  | `plantId`                  |
| crops that do not exist or that the caller cannot open      | `404`  | `plantInstanceIds.<index>` |
| crops that were not in that bed on that day, or no such bed | `400`  | `plantInstanceIds.<index>` |
| a `harvest` of several species                              | `400`  | `plantInstanceIds`         |

One answer names one kind of fault, the first of the table, with every crop that has it. A crop that does not exist and one of a closed garden give the same answer.

### 4.2 The bed of a crop entry

With scope `instance`, the caller names the crop, never its bed. `PlantInstance` answers for it:

- **Any type but `transplant`**: the bed the crop was in on `date` (`bedOn`). On the day of a move that is the destination, and the last one when several moves share a day. A day before the crop entered its first bed, or after its last day, is refused.
- **`transplant`**: the destination of the move. The crop must have a recorded move with that day and both beds (`hasMoved`).

With scope `crops`, the caller names the bed, and `bedOn` must give that same bed for every crop. A person cannot record a `transplant` with this scope. Only the application writes it, from a move.

The bed is stored with the entry and is not computed again.

**Known limit.** The last day of a removed crop is its `endedAt`. When a crop is removed as harvested, dead or thinned and the client sends no `endedAt`, the server stores the UTC day. For a gardener ahead of UTC that can be the day before their own, and an entry for their own day is then refused. The client should send the gardener's local day as `endedAt`.

---

## 5. TYPES AND DETAILS

| `type`             | Scopes                     | Required details                   | Optional details                         | Written by               |
| ------------------ | -------------------------- | ---------------------------------- | ---------------------------------------- | ------------------------ |
| `watering`         | `bed`, `instance`, `crops` | none                               | `amountLiters`                           | gardener                 |
| `fertilization`    | `bed`, `instance`, `crops` | `product`, `method`                | `amount`, `concentration`                | gardener                 |
| `pruning`          | `bed`, `instance`, `crops` | none                               | `kind`, `intensity`                      | gardener                 |
| `harvest`          | `bed`, `instance`, `crops` | none                               | `yieldGrams`                             | gardener                 |
| `treatment`        | `bed`, `instance`, `crops` | `target`, `product`                | `amount`, `concentration`, `anomalySlug` | gardener                 |
| `transplant`       | `instance`, `crops`        | `fromBedId`, `toBedId` (different) | none                                     | gardener and application |
| `recovery`         | `bed`, `instance`, `crops` | `anomalySlug`                      | none                                     | gardener                 |
| `handover`         | `bed`, `instance`          | `direction`                        | none; the entry has no `notes` either    | application only         |
| `weeding`          | `bed`, `instance`, `crops` | none                               | none                                     | gardener                 |
| `mulching`         | `bed`, `instance`, `crops` | none                               | `material`                               | gardener                 |
| `staking`          | `bed`, `instance`, `crops` | none                               | none                                     | gardener                 |
| `soilPreparation`  | `bed`, `instance`, `crops` | none                               | `method`                                 | gardener                 |
| `thinning`         | `crops`                    | none                               | none                                     | application only         |
| `prickingOut`      | `crops`                    | `fromBedId`, `toBedId` (different) | none                                     | application only         |
| `sowing`           | `crops`                    | none                               | none                                     | application only         |
| `seedlingPlanting` | `crops`                    | none                               | `nursery`                                | application only         |

The `nursery` of a `seedlingPlanting` is the one of its crops ([plant-instance.md](plant-instance.md) §5.1): free text, trimmed, 1 to 100 characters. An entry without it has no `details`.

The application writes the entries of a move by origin, destination and species ([Iteration 72i](../../roadmap.md#iteration-72i-one-log-entry-for-the-plants-transplanted-together)). Each plant of the request is in exactly one of them, in the order of the request:

| Move                             | Plants of the species | Entry                                       |
| -------------------------------- | --------------------- | ------------------------------------------- |
| to a bed that is not a `seedbed` | one                   | `transplant` with scope `instance`          |
| to a bed that is not a `seedbed` | several               | `transplant` with scope `crops`             |
| to a `seedbed`                   | one or several        | `prickingOut` with scope `crops`, as always |

A `transplant` recorded by hand accepts only `instance`. Two requests write separate entries, also on the same day and between the same beds. The entries of one plant from earlier versions stay as they are.

| Detail                       | Values                                                                                                                                           |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `amountLiters`, `yieldGrams` | number greater than 0                                                                                                                            |
| `amount`                     | `{ value, unit }`, with `unit` one of `g`, `kg`, `ml`, `l`                                                                                       |
| `concentration`              | `{ value, unit }`, with `unit` one of `ml/l`, `g/l`                                                                                              |
| `product`                    | `{ gardenInputSlug }` for a catalog item, or `{ name }` (1 to 120 characters) for others                                                         |
| `method`                     | for `fertilization`: `soil`, `foliar`, `fertigation`<br>for `soilPreparation`: `digging`, `ploughing`, `tilling`, `loosening`, `raking`, `other` |
| `material`                   | `straw`, `leaves`, `grassClippings`, `woodChips`, `compost`, `cardboard`, `film`, `other`                                                        |
| `kind`                       | `formation`, `maintenance`, `rejuvenation`                                                                                                       |
| `intensity`                  | `low`, `moderate`, `high`                                                                                                                        |
| `target`                     | `pest`, `fungus`, `disease`                                                                                                                      |
| `direction`                  | `departure`, `arrival`                                                                                                                           |

A detail that the type does not know is refused.

The quantities (`amountLiters`, `yieldGrams`, `amount`) are of the whole target. In a set they are never of each crop: 2 kg of six tomato plants say nothing about one of them. To know what a plant gives, the gardener records its harvest with scope `instance`.

- A harvest entry does not end the crop. Ending it is the removal of the crop, with its reason ([plant-instance.md](plant-instance.md)).
- A `recovery` says that an anomaly is over. The reminders then dismiss the treatments still pending for it in the bed or crops of the entry ([reminders.md §5.4](reminders.md#54-recoveries)).

### 5.1 Catalog items

`gardenInputSlug` and `anomalySlug` must name an active item when the entry is recorded. The entry keeps the slug after the item is retired. One exception: a treatment recorded by completing its reminder can name the anomaly of that reminder, also when it is retired.

A treatment that names an anomaly must aim at something that fits its category:

| Category of the anomaly | Targets accepted            |
| ----------------------- | --------------------------- |
| `pest`                  | `pest`                      |
| `disease`               | `fungus`, `disease`         |
| `disorder`              | `pest`, `fungus`, `disease` |

### 5.2 `plantId` in bed entries `[DELIVERED ([Iteration 71](../../roadmap.md#iteration-71-validate-plantid-presence-rules-per-cultivationlog-type))]`

An entry with scope `bed` names the species it was about, as its type allows. With scopes `instance` and `crops` the crops already give the species, so the entry MUST NOT name one.

| `type`             | Scope `bed`    | Scopes `instance` and `crops` |
| ------------------ | -------------- | ----------------------------- |
| `harvest`          | required       | refused                       |
| `pruning`          | optional       | refused                       |
| `watering`         | refused        | refused                       |
| `fertilization`    | refused        | refused                       |
| `treatment`        | refused        | refused                       |
| `recovery`         | refused        | refused                       |
| `weeding`          | refused        | refused                       |
| `mulching`         | refused        | refused                       |
| `staking`          | refused        | refused                       |
| `soilPreparation`  | refused        | refused                       |
| `transplant`       | (no bed scope) | refused                       |
| `thinning`         | (no bed scope) | refused                       |
| `prickingOut`      | (no bed scope) | refused                       |
| `sowing`           | (no bed scope) | refused                       |
| `seedlingPlanting` | (no bed scope) | refused                       |
| `handover`         | refused        | refused                       |

1. **`harvest` (required).** In a mixed bed (for example maize, beans and squash) a gardener harvests 2 kg of beans, not 2 kg of bed. With the species, yields add up across the bed without one entry per plant.
2. **`pruning` (optional).** A gardener prunes the tomatoes of a bed and leaves the basil alone. The species lets one entry say so.
3. **`watering` (refused).** Water soaks into the soil that the whole bed shares. Watering some plants is an entry with scope `instance` or `crops`.
4. **`fertilization` (refused).** It amends the soil that every species of the bed shares. A spray on some plants is an entry with scope `instance` or `crops`.
5. **`treatment` (refused).** A treatment at bed level covers all the plants of the bed, to keep the problem from spreading. A local treatment is an entry with scope `instance` or `crops`.
6. **`recovery` (refused).** The anomaly is over for the bed, whatever species it hit. Crops that recover are an entry with scope `instance` or `crops`.
7. **`weeding`, `mulching`, `staking`, `soilPreparation` (refused).** Without crops, the work is of the whole bed. Work for one species, such as staking the tomatoes, is an entry with scope `crops` that names its plants.
8. **Automatic kinds (`thinning`, `prickingOut`, `sowing`, `seedlingPlanting`) (refused).** They only accept scope `crops`. The crops of a `prickingOut`, those of a `seedlingPlanting` and those of a `transplant` of several plants are of one species. A `thinning` and a `sowing` can mix them.

A `harvest` with scope `crops` holds crops of one species, because one weight cannot be told apart between two. Any other type accepts a set of several species.

Checks, in this order after the target: the presence rule of the table, then the shape (a text, then a UUID). The use case then reads the catalog: `plantId` MUST name an active plant when the entry is recorded. Every refusal is an `InvalidArgumentException` with the field key `plantId`. The plant does not need a crop in the bed.

The entry keeps its `plantId` after the plant is retired. Reading a stored entry applies the presence rule again and does not read the catalog.

### 5.3 Handovers `[DELIVERED ([Iteration 94c](../../roadmap.md#iteration-94c-hand-over-beds-and-plants-to-a-shared-garden))]`

A handover to a shared garden ([location-sharing.md §3.1](location-sharing.md)) writes its entries in its own transaction, through the port `HandoverLog` of `PlantInstances`. Nobody can record one by hand: `POST /` refuses the type with `400`.

- **Two gardens**: the log of the giver gets the `departure`, and the log of the new owner gets the `arrival`. Both have the day of the handover and the giver in `recordedBy`.
- **One entry per thing**: scope `bed` for a container, and scope `instance` for each loose crop.
- **Own ids only**: each entry holds the bed, the location and the crops of its own garden. Neither says where the thing went or came from.
- **Crops of a container**: `cropsSnapshot` lists the crops that passed, with the ids of the garden of the entry. The harvested and dead ones that were closed with the container are not in it.
- **Both in one list**: while the giver edits the garden, their list without `filter[permission]` holds the departure and the arrival. `direction` tells them apart.

---

## 6. ORDER

The log is read by `date`, then by `recordedAt`, then by `id`. The id alone does not give the order: the caller provides it, and a gardener can write down today what they did last week.

The listing gives the newest entries first by default. The direction applies to the three fields together. `CultivationLogEntry.position` holds them, and a page starts right after a position, whether the entry that stood there still exists or not.

---

## 7. PERSISTENCE

Collection `cultivation_log_entries`, one document per entry. Eight indexes serve it. Each one ends in the order of §6, except the one by author:

| Index                                                  | Serves                                                         |
| ------------------------------------------------------ | -------------------------------------------------------------- |
| `cultivation_log_entries_userId_date`                  | the whole log, the filter by `scope`, the export, the erasure  |
| `cultivation_log_entries_userId_type_date`             | the filter by `type`, the search for later work of one type    |
| `cultivation_log_entries_userId_bedId_date`            | the filter by `bedId`                                          |
| `cultivation_log_entries_userId_plantInstanceId_date`  | the filter by `plantInstanceId`, entries of one crop           |
| `cultivation_log_entries_userId_plantInstanceIds_date` | the filter by `plantInstanceId`, entries for a set (partial)   |
| `cultivation_log_entries_userId_locationId_date`       | the entries of a shared location, for an editor                |
| `cultivation_log_entries_userId_originLocationId_date` | the crops that left a shared location, for an editor (partial) |
| `cultivation_log_entries_recordedBy_userId`            | the export and the erasure, by author                          |

A filter by days and the position of a cursor both bound `date`. The query keeps them as two conditions of each branch, and MongoDB reads only the days that meet both. Every index of the listing ends in the order of §6, so the range needs no index of its own: the page reads at most the entries of those days that the reader can open. With several values of a type, a bed or a crop, MongoDB may choose the index by day instead of the one of the filter.

`findCropStarts` reads the sowings and the plantings of bought seedlings of some beds on some days, so that crops can join them or leave them, and `writeCropStarts` writes the result. Departures for crops crossing locations in `prickingOut` use the origin location index alongside `transplant`.

The indexes by type, bed and crop come from the migration `20261219120000-create-cultivation-log-entries-filter-indexes`, the one by the crops of a set from `20261229120000-create-cultivation-log-crop-sets-index`, and the last three of the table from `20261227120000-create-shared-work-indexes`. The filter by crop is an `$or` of two branches, one for each field. Each one has its own index in the order of §6, so MongoDB merges them without a sort. The mapping and the indexes are described in [persistence.md](persistence.md) (§6.4 and the index table).

---

## 8. PERSONAL DATA

The log belongs to the owner of the garden, whoever recorded each entry:

- the personal data export has the section `cultivationLogEntries`, with every entry in the order of §6 and without `userId` nor its author ([auth.md](auth.md) §3.7);
- an entry that names a species gets `plant` in the export, with the id and both catalog names, like the plant of a crop. A plant the catalog no longer holds is given by its id only. The export has no `plantId` field. An entry for a set has `plantInstanceIds`, all of them and in their order, and no `plant`;
- the erasure of the account of the owner deletes every entry ([auth.md](auth.md) §7.1);
- the export of an editor has the section `sharedCultivationLogEntries`, with the entries they recorded in the gardens of others (including the automatic kinds `sowing`, `seedlingPlanting`, `thinning`, `prickingOut` they caused). It does not depend on their current access, and it holds no name of the garden or its beds. A `seedlingPlanting` holds its nursery, also when another person wrote the name: an exception, decided on 2027-01-01, to the rule that leaves out the words of others ([auth.md](auth.md) §3.7). The name is part of the entry, which is exported whole, and the log does not store who wrote each name;
- the erasure of the account of an editor writes `deleted-account-holder` in `recordedBy` and raises the version by one (for manual entries and the four automatic kinds). The entry stays in the garden.

---

## 9. ENDPOINTS `[DELIVERED ([Iteration 72](../../roadmap.md#iteration-72-expose-endpoints-to-record-list-and-delete-cultivationlog-entries))]`

Path `/api/v1/cultivation-log-entries`. Every operation needs a signed-in gardener. It acts on their entries and on those of the locations they edit (§9.1). Any other entry answers `404`, as an unknown id does.

| Operation                    | Answer                                                                                                                                                 |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `POST /`                     | `201` with the entry; `400` for a broken rule or automatic/handover kind, `404` for bed/crop, `409` for id in use                                      |
| `GET /`                      | `200` with a page of the log, filtered by `type`, `scope`, `bedId`, `plantInstanceId`, `date` and `permission`                                         |
| `GET /{id}`                  | `200` with the entry                                                                                                                                   |
| `GET /{id}/deletion-preview` | `200` with `reopenableReminders`, the reminders that its deletion can reopen; `403` and `404` as the deletion                                          |
| `DELETE /{id}`               | `204`; the entry is gone for good. `403` for an editor who may not delete it (§9.1). `?reopenReminders=true` also reopens the reminders that it closed |
| `PATCH`, `PUT /{id}`         | no route: `404`, and the entry does not change                                                                                                         |

- `POST /` refuses automatic kinds (`sowing`, `seedlingPlanting`, `thinning`, `prickingOut`) and `handover` with `400`.
- Deleting a `sowing` entry takes back the `sownHere` mark from its active crops. Deleting a `seedlingPlanting` leaves its crops and their versions as they are, and a later save of `boughtSeedling` writes the entry again. A deleted `thinning` or `prickingOut` cannot be recovered.
- `reopenReminders` ([Iteration 80c](../../roadmap.md#iteration-80c-undo-a-completed-reminder-and-its-log-entry-together)) accepts `true` or `false`, and any other value answers `400`. Absent is `false`, and then no reminder changes. With `true`, the deletion and the reopenings are one transaction, and a change at the same moment answers `409` with `conflictType: concurrentModification`, for any type. The preview says before which reminders they are ([reminders.md §5.5](reminders.md#55-deleted-entries)).
- A repeated deletion answers `404` and reopens nothing more.
- A response holds `recordedBy` when the entry has it. It never holds `userId`, the origin location, `version` nor `null`. An absent value has no field.
- The listing is paged by cursor, without totals ([query-dsl-contract.md](query-dsl-contract.md) §6.2).
- A filter by `bedId` matches the bed that the entry holds, so it finds the entries of the bed, of its crops and of its sets. For the owner, a transplant matches its destination, not the bed the crop left. For an editor, it matches the bed of the view (§9.1).
- A filter by `plantInstanceId` finds the entries of the crop and the sets that hold it, each one once also when several of its values are in the same set. It finds neither the entries of the whole bed nor the container of a handover, although `cropsSnapshot` names the crop there.
- `filter[date][gte]`, `filter[date][lte]` or both keep the entries of a range of days, both days included: `?filter[date][gte]=2026-12-01&filter[date][lte]=2026-12-07`. It is the day of the work, never `recordedAt`. A first day after the last answers `400` at `filter.date`, and a day that is not in the calendar at its own bound ([query-dsl-contract.md](query-dsl-contract.md) §4.4). A client that changes the days asks for the first page without a cursor.
- The items of the list hold `permission` (`owner` or `editor`), and `filter[permission]` keeps one kind. Without it the list mixes both.
- `GET /{id}` and `POST` answer the tag `"<recordedAt in ms>"`, and `"<recordedAt in ms>-<version>"` when `version > 0`.
- The request schema checks only the shape. The rules of §4 and §5 stay in the domain.

The contract is in [openapi.md](openapi.md) (§6.6).

#### Example: an entry for a set

```json
{
  "id": "0198f0c2-6a10-7c3e-9a55-0d6b1f0a7e01",
  "scope": "crops",
  "bedId": "0198f0c2-6a10-7c3e-9a55-0d6b1f0a7e02",
  "plantInstanceIds": [
    "0198f0c2-6a10-7c3e-9a55-0d6b1f0a7e03",
    "0198f0c2-6a10-7c3e-9a55-0d6b1f0a7e04"
  ],
  "type": "harvest",
  "date": "2026-12-29",
  "details": { "yieldGrams": 2400 }
}
```

The answer adds `bedName`, `locationId` and `locationName` when the bed has a location, `recordedAt`, `recordedBy` and `cropsSnapshot`, with one item per crop of the set.

### 9.1 Shared locations `[DELIVERED ([Iteration 94b](../../roadmap.md#iteration-94b-shared-work-log-reminders-and-alerts))]`

An editor sees an entry by the location that it stores, not by where the bed is now. So the entries stay in the garden when a bed leaves it, and the earlier ones of a bed that arrives do not show. An entry without a location is visible only to the owner.

A `transplant` and a `prickingOut` have two sides, and an editor may open only one:

| View        | When the editor can open | Holds                                                                                       |
| ----------- | ------------------------ | ------------------------------------------------------------------------------------------- |
| `complete`  | both locations           | everything, as for the owner                                                                |
| `arrival`   | only the destination     | the destination and the notes; `details` has only `toBedId`, without `originBedName`        |
| `departure` | only the origin          | the origin as `bedId`, `bedName` and `locationId`; `details` has only `fromBedId`; no notes |

- An entry that both locations match appears once.
- A view that hides a side carries no `ETag`, because the tag names the complete entry.
- A transplant or pricking out that does not store its origin is an `arrival` for an editor.
- An editor deletes the entries that they recorded and can see complete or as an arrival. Any other entry they see answers `403`, and so does every entry of a handover: it cannot be recorded again by hand, so only the owner of the log deletes it. An editor who sees only the origin side of a transplant or a pricking out gets `403` when attempting to delete it. Deleting an entry of several crops deletes it for all of them, and moves none. The owner deletes all.
- Recording again an `id` in use answers `409`, also when the entry is in a garden that the caller cannot open, and says nothing else about it.

---

## 10. RELATION TO OTHER MODULES

| Module                                 | Relation                                                                                                                                                                                                                                                                                                                                         |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [bed.md](bed.md)                       | an entry names the bed where the work was done                                                                                                                                                                                                                                                                                                   |
| [plant-instance.md](plant-instance.md) | a crop entry names its crop, and a set its crops; each crop says in which bed it was                                                                                                                                                                                                                                                             |
| [knowledge.md](knowledge.md)           | an entry can name a garden input and an anomaly by slug                                                                                                                                                                                                                                                                                          |
| [plant.md](plant.md)                   | a bed entry can name a catalog plant by id; the entry keeps the id after the plant is retired                                                                                                                                                                                                                                                    |
| [reminders.md](reminders.md)           | the reminders react to a recorded entry: they are completed, dismissed or planned (reminders.md §5). Completing a reminder writes its entries here, and undoing or correcting it deletes them (reminders.md §3.3.1 and §3.3.2). The log calls its own port `EntryDeletionFollower`, which the reminders implement, so it does not depend on them |
| Crop rotation and soil fatigue         | computed from the stays of the crops (`PlantInstance.endedStays()`), not from this log ([Iteration 77](../../roadmap.md#iteration-77-compute-36-month-family-occupancy-via-db-aggregation))                                                                                                                                                      |

---

## 11. RULES

- An entry MUST NOT be modified after it is recorded. The only exceptions are:
  1. the mark that replaces the name of an erased author (`deleted-account-holder`),
  2. a `sowing` or `seedlingPlanting` entry, whose `cropsSnapshot` and `plantInstanceIds` are updated by the application when a crop joins or leaves it (§2).
- An entry MUST hold the bed where the work was done, a crop (`plantInstanceId`) only with scope `instance`, and a set (`plantInstanceIds`) only with scope `crops`.
- An entry for a set MUST name crops that were all in its bed on its day.
- An entry MUST name a species only as §5.2 allows for its scope and type.
- Entries of type `handover`, `thinning`, `prickingOut`, `sowing` and `seedlingPlanting` MUST come from the application, never from a request to record an entry.
- Recording or deleting an entry MUST NOT change a bed, a crop or a reminder in the same operation. There are three exceptions: deleting a sowing takes back `sownHere` from its active crops; completing a reminder with its work, undoing it or correcting it writes or deletes the entries together with the reminder and its next watering; and deleting an entry with `reopenReminders=true` reopens the reminders that it closed and deletes their untouched next waterings.
- The domain of the log MUST NOT depend on the API, the storage or a framework.
