@locations @cascade @outbox
Feature: Asynchronous cascade on location deletion
    As a registered gardener
    I want deleting a location to delete its greenhouses and beds in the background
    So that deleting the site cleanly retires its contents without blocking my request

    Scenario: Deleting a location deletes all its greenhouses and beds, placed and unplaced
        Given a location named "Finca Sur" exists
        And a greenhouse named "Invernadero" of 600 by 300 is placed at 0, 0 in location "Finca Sur"
        And an unplaced greenhouse named "Invernadero Desmontado" exists in location "Finca Sur"
        And a bed "Bancal 1" with no type is placed at 50, 50 in location "Finca Sur"
        And a bed "Bancal 2" with no type is placed at 200, 50 in location "Finca Sur"
        And an unplaced bed "Bancal Guardado" with no type exists in location "Finca Sur"
        And I use If-Match '"0"'
        When I send a DELETE user request to "/api/v1/locations/<Finca Sur>"
        Then the response status code should be 204
        And response matches OpenAPI contract
        And exactly 1 "location.deleted" outbox records should be staged
        And a "location.deleted" outbox record should be staged for the location "Finca Sur"
        When the domain event consumers process staged events until none remain
        Then the greenhouse "Invernadero" should be deleted at the deletion instant of location "Finca Sur"
        And the greenhouse "Invernadero Desmontado" should be deleted at the deletion instant of location "Finca Sur"
        And the bed "Bancal 1" should be deleted at the deletion instant of location "Finca Sur"
        And the bed "Bancal 2" should be deleted at the deletion instant of location "Finca Sur"
        And the bed "Bancal Guardado" should be deleted at the deletion instant of location "Finca Sur"
        And exactly 3 "bed.deleted" outbox records should be staged
        And the staged "bed.deleted" outbox records for bed "Bancal 1" should have causationId of the "location.deleted" record for location "Finca Sur"
        And the staged "bed.deleted" outbox records for bed "Bancal 2" should have causationId of the "location.deleted" record for location "Finca Sur"
        And the staged "bed.deleted" outbox records for bed "Bancal Guardado" should have causationId of the "location.deleted" record for location "Finca Sur"

    Scenario: Deleting a location with no contents stages location.deleted and the consumer succeeds as a no-op
        Given a location named "Finca Vacia" exists
        And I use If-Match '"0"'
        When I send a DELETE user request to "/api/v1/locations/<Finca Vacia>"
        Then the response status code should be 204
        And exactly 1 "location.deleted" outbox records should be staged
        When the domain event consumers process staged events until none remain
        Then exactly 1 "location.deleted" outbox records should be staged
        And exactly 0 "bed.deleted" outbox records should be staged

    Scenario: Greenhouses and beds deleted before the location keep their earlier deletion
        Given a location named "Finca Mixta" exists
        And a greenhouse named "Invernadero Retirado" of 600 by 300 is placed at 0, 0 in location "Finca Mixta"
        And a bed "Bancal Retirado" with no type is placed at 50, 50 in location "Finca Mixta"
        And a bed "Bancal Vivo" with no type is placed at 200, 50 in location "Finca Mixta"
        And the greenhouse "Invernadero Retirado" was deleted on "2026-01-10T08:00:00.000Z" by "earlier-deleter" at version 2
        And the bed "Bancal Retirado" was deleted on "2026-01-10T08:00:00.000Z" by "earlier-deleter" at version 2
        And I use If-Match '"0"'
        When I send a DELETE user request to "/api/v1/locations/<Finca Mixta>"
        Then the response status code should be 204
        When the domain event consumers process staged events until none remain
        Then the greenhouse "Invernadero Retirado" should still be deleted on "2026-01-10T08:00:00.000Z" by "earlier-deleter" at version 2
        And the bed "Bancal Retirado" should still be deleted on "2026-01-10T08:00:00.000Z" by "earlier-deleter" at version 2
        And the bed "Bancal Vivo" should be deleted at the deletion instant of location "Finca Mixta"
        And exactly 1 "bed.deleted" outbox records should be staged

    Scenario: Another location keeps its contents and the deleted location's beds can no longer be read
        Given a location named "Finca Cerrada" exists
        And a bed "Bancal Cerrado" with no type is placed at 50, 50 in location "Finca Cerrada"
        And a location named "Finca Abierta" exists
        And a greenhouse named "Invernadero Abierto" of 600 by 300 is placed at 0, 0 in location "Finca Abierta"
        And a bed "Bancal Abierto" with no type is placed at 50, 50 in location "Finca Abierta"
        And I use If-Match '"0"'
        When I send a DELETE user request to "/api/v1/locations/<Finca Cerrada>"
        Then the response status code should be 204
        When the domain event consumers process staged events until none remain
        Then the greenhouse "Invernadero Abierto" should still be active
        And the bed "Bancal Abierto" should still be active
        When I send a GET user request to "/api/v1/beds"
        Then the response status code should be 200
        And the listed items should include "Bancal Abierto"
        And the listed items should not include "Bancal Cerrado"
        When I send a GET user request to "/api/v1/beds/<Bancal Cerrado>"
        Then the response status code should be 404

    Scenario: Crops in the deleted location's beds are retired and reminders are dismissed
        Given a location named "Huerto Con Cultivos" exists
        And a bed "Bancal Huerto" with no type is placed at 50, 50 in location "Huerto Con Cultivos"
        And a crop named "Tomate" that is growing grows in bed "Bancal Huerto" at 10, 10 sown on "2026-03-01"
        And a crop named "Lechuga" that is growing grows in bed "Bancal Huerto" at 40, 10 sown on "2026-03-01"
        And a pending watering reminder with id "5e000000-0000-4000-8000-000000003001" exists for the bed "Bancal Huerto"
        And a pending pruning reminder with id "5e000000-0000-4000-8000-000000003002" exists for the crop "Tomate"
        And I use If-Match '"0"'
        When I send a DELETE user request to "/api/v1/locations/<Huerto Con Cultivos>"
        Then the response status code should be 204
        When the domain event consumers process staged events until none remain
        Then a "bed.deleted" outbox record should be staged for the bed "Bancal Huerto" with the deletion of location "Huerto Con Cultivos"
        And the crops of bed "Bancal Huerto" should be retired at the deletion instant of location "Huerto Con Cultivos"
        And the stored reminder "5e000000-0000-4000-8000-000000003001" should match:
            | field          | operator | value      |
            | status         | eq       | dismissed  |
            | resolutionCode | eq       | bedRemoved |
        And the stored reminder "5e000000-0000-4000-8000-000000003002" should match:
            | field          | operator | value      |
            | status         | eq       | dismissed  |
            | resolutionCode | eq       | bedRemoved |

    Scenario: A location deleted 11 minutes ago has its contents deleted by the reconciliation sweep
        Given a location named "Finca Olvidada" exists
        And a greenhouse named "Invernadero Olvidado" of 600 by 300 is placed at 0, 0 in location "Finca Olvidada"
        And a bed "Bancal Olvidado" with no type is placed at 50, 50 in location "Finca Olvidada"
        And the location "Finca Olvidada" was soft-deleted 11 minutes ago by "old-deleter"
        When the location reconciliation sweep runs
        Then the greenhouse "Invernadero Olvidado" should be deleted at the deletion instant of location "Finca Olvidada"
        And the bed "Bancal Olvidado" should be deleted at the deletion instant of location "Finca Olvidada"
        And exactly 1 "bed.deleted" outbox records should be staged
        And the staged "bed.deleted" outbox records for bed "Bancal Olvidado" should have no causationId

    Scenario: A location deletion handled after the sweep changes nothing in the contents it deleted
        Given a location named "Finca Tardia" exists
        And a greenhouse named "Invernadero Tardio" of 600 by 300 is placed at 0, 0 in location "Finca Tardia"
        And a bed "Bancal Tardio" with no type is placed at 50, 50 in location "Finca Tardia"
        And today is "2026-12-02"
        And the location "Finca Tardia" was deleted by "late-deleter" with its deletion staged
        And the location reconciliation sweep has run
        When the domain event consumers process staged events until none remain
        Then the greenhouse "Invernadero Tardio" should still be deleted on "2026-12-02T12:00:00.000Z" by "late-deleter" at version 1
        And the bed "Bancal Tardio" should still be deleted on "2026-12-02T12:00:00.000Z" by "late-deleter" at version 1
        And the greenhouse "Invernadero Tardio" should be deleted at the deletion instant of location "Finca Tardia"
        And the bed "Bancal Tardio" should be deleted at the deletion instant of location "Finca Tardia"
        And exactly 1 "bed.deleted" outbox records should be staged
        And the staged "bed.deleted" outbox records for bed "Bancal Tardio" should have no causationId

    Scenario: A location deleted 2 minutes ago is within the grace period and keeps its beds active
        Given a location named "Finca Reciente" exists
        And a bed "Bancal Reciente" with no type is placed at 50, 50 in location "Finca Reciente"
        And the location "Finca Reciente" was soft-deleted 2 minutes ago by "recent-deleter"
        When the location reconciliation sweep runs
        Then the bed "Bancal Reciente" should still be active
        And exactly 0 "bed.deleted" outbox records should be staged

    Scenario: A location deleted long ago whose contents are all deleted gets no writes
        Given a location named "Finca Limpia" exists
        And a greenhouse named "Invernadero Limpio" of 600 by 300 is placed at 0, 0 in location "Finca Limpia"
        And a bed "Bancal Limpio" with no type is placed at 50, 50 in location "Finca Limpia"
        And the greenhouse "Invernadero Limpio" was deleted on "2026-01-10T08:00:00.000Z" by "earlier-deleter" at version 2
        And the bed "Bancal Limpio" was deleted on "2026-01-10T08:00:00.000Z" by "earlier-deleter" at version 2
        And the location "Finca Limpia" was soft-deleted 20 minutes ago by "ancient-deleter"
        When the location reconciliation sweep runs
        Then the greenhouse "Invernadero Limpio" should still be deleted on "2026-01-10T08:00:00.000Z" by "earlier-deleter" at version 2
        And the bed "Bancal Limpio" should still be deleted on "2026-01-10T08:00:00.000Z" by "earlier-deleter" at version 2
        And exactly 0 "bed.deleted" outbox records should be staged
