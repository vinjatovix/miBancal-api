# MODULE: SEED BANK (Delivered — [Iteration 52](../../roadmap.md#iteration-52-seed-lots-sowing-holes-and-germination-ratio))

version: 1.4.0
source-spec: v1.4.0
status: evolving

---

## 1. PURPOSE

The Seed Bank module keeps the user's private seed packets (lots) and measures how well each one germinates from what the user actually sowed.

A packet is a record of what it is and where it came from. It carries no quantity: small seeds (oregano, thyme, carrot) cannot be counted, so the module never tracks stock.

---

## 2. CORE RESPONSIBILITY

- Keeping seed lot metadata: plant, variety, origin, supplier, dates and notes.
- Letting each crop point to the lot it was sown from (`PlantInstance.seedLotId`).
- Computing the germination ratio from the crops sown, per lot and per sowing batch.

---

## 3. DOMAIN ROLE

Seed Bank is:

- A private aggregate root (`SeedLot`).
- The source of the packet a crop came from; the crop (`PlantInstance`) owns the sowing facts (`holeId`, `germinatedAt`, end reason).

Seed Bank is NOT:

- A stock or inventory ledger (no `remainingQuantity`, no consumers that decrement or refund).
- A public botanical catalog (managed by the `Plants` module).
- Spatially situated (it has no coordinates).

---

## 4. DATA MODEL

### 4.1 SeedLot (Aggregate Root)

Each lot is scoped to one authenticated user and represents a physical seed packet or a harvest.

- `id`: UUID (value object)
- `userId`: UUID (foreign key pointing to `users`)
- `plantId`: UUID (foreign key pointing to `plants`)
- `variety`: string (optional)
- `origin`: enum (`purchased` | `own` | `exchange`)
- `supplier`: string (optional brand, company or person)
- `purchasedAt`: day `YYYY-MM-DD` (optional, the day the packet was bought)
- `harvestedAt`: day `YYYY-MM-DD` (optional, the day the seeds were harvested)
- `expiresAt`: day `YYYY-MM-DD` (optional expiry day printed on the packet)
- `season`: string (optional packet season, as printed)
- `notes`: string (optional)
- `status`: `active` | `deleted`, with `deletedAt` set exactly when deleted
- `metadata`: audit metadata
- `version`: integer (optimistic concurrency, `If-Match`)

There is no quantity field. Text fields are trimmed; empty optional values are refused rather than stored. Absent values are never stored as `null`.

Deletion is always soft, so a lot with crops keeps answering for them. Deleted lots are exported with the personal data (marked `deleted` with their `deletedAt`) and every lot is removed with the account, after the crops.

Collection `seed_lots`, indexes `seed_lots_user_created_idx` and `seed_lots_user_plant_idx` (persistence.md §5.7.8).

### 4.2 Fields on PlantInstance

Defined in [plant-instance.md](plant-instance.md):

- `seedLotId` (optional, the user's lot and of the same plant; not accepted with `boughtSeedling`)
- `holeId` (optional client-generated UUID shared by the seeds of one hole; immutable)
- `germinatedAt` (optional day, not before `sownAt`, not in the future)
- end reasons `not_germinated` and `thinned`

---

## 5. API

An editor of any location of the owner reads the owner's lots and links them to crops of the shared locations ([location-sharing.md](location-sharing.md)). `filter[locationId][eq]` lists the lots of the owner of that location; a location the user cannot open answers an empty page. The germination ratio counts sowings of every location of the owner, shared or not, so an editor gets `403` for it, as for `PATCH` and `DELETE`.

| Method   | Path                                       | Notes                                                                                     |
| -------- | ------------------------------------------ | ----------------------------------------------------------------------------------------- |
| `POST`   | `/api/v1/seed-lots`                        | `201` with `ETag`; the plant must exist (`400` otherwise)                                 |
| `GET`    | `/api/v1/seed-lots`                        | Paginated, newest first, `filter[plantId]`, `filter[locationId]`; live lots only          |
| `GET`    | `/api/v1/seed-lots/{id}`                   | `ETag` (`304` on a matching `If-None-Match`); `404` for a deleted or foreign lot          |
| `PATCH`  | `/api/v1/seed-lots/{id}`                   | `If-Match` required; `null` clears an optional field; `plantId` cannot be changed (`400`) |
| `DELETE` | `/api/v1/seed-lots/{id}`                   | `If-Match` required; soft delete, `204`                                                   |
| `GET`    | `/api/v1/seed-lots/{id}/germination-ratio` | `?include=holes` adds the per-hole breakdown; computed on read, no `ETag`                 |

## 6. GERMINATION RATIO

Computed by the server, never stored, per lot and per batch (batch = same lot, same sowing bed, same `sownAt`; the sowing bed is the bed of the first transplant's origin, else the current bed, so a transplant never splits a batch):

- `sown`, `germinated`, `notGerminated`, `pending`.
- A crop is **germinated** when it has `germinatedAt` or was removed as `thinned`; **not germinated** when removed as `not_germinated`; **pending** when it has no `germinatedAt`, is not removed and is still `seeded`.
- `percentage = germinated / (germinated + notGerminated)`; pending crops are never in the denominator.
- A crop **handed over** to another person ([Iteration 94c](../../roadmap.md#iteration-94c-hand-over-beds-and-plants-to-a-shared-garden)) counts in `sown`. If it had sprouted, it is germinated. If it had not, it is neither pending nor not germinated, because its owner will not know if it sprouts. So `sown` can be more than the sum of the other three.
- Bought seedlings and crops removed with `mistake` are left out.
- `percentage` is rounded to one decimal and omitted when no seed has an outcome yet.
- Batches are listed newest sowing first, then by bed id.
- Optional breakdown per `holeId` (seeds and germinated), sorted by hole; `withoutHole` counts the seeds sown with no hole and is present only when there are some.
- Crops without a lot (all existing ones) never enter a ratio.
- One projected query over `plant_instances` (index `plant_instances_user_seed_lot_idx`), behind the `SownSeedReader` port; the calculation is a pure domain function.

`not_germinated` and `thinned` do not count for crop rotation. The new crop of a handover has no seed lot, so it enters no ratio of its new owner.

---

## 7. RULES

- **Privacy:** a user's lots are private; other users get `404`.
- **Same plant:** a crop's `seedLotId` must belong to the user and share the crop's `plantId`, otherwise `400`.
- **No stock:** no operation reads or writes seed quantities, and layout saves do not check packets.

---

## 8. NOT PLANNED

Seed counts and stock, lab-style germination tests, and viability alerts by age. If wanted later, a coarse packet state (full, half, nearly empty, used up) or tests can be added to `SeedLot` without a new entity.
