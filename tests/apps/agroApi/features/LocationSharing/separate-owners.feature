@locations
Feature: Beds and crops do not change hands
    As a gardener with an own garden who also works in the garden of another person
    I want the application to refuse to mix them
    So that each of us keeps what is ours

    Background:
        Given a family exists
        And a plant with min spacing 10 exists
        And the gardener "lucia" has an activated account
        And the gardener "marta" has an activated account
        And the gardener "lucia" has a location named "Huerta"
        And the location "Huerta" has a bed named "Norte" at 100, 100
        And the bed "Norte" has a crop named "Tomate" of the plant at 20, 20
        And the gardener "lucia" has a location named "Terraza"
        And the location "Terraza" has a bed named "Cajon" at 400, 400
        And the gardener "lucia" has a location named "Privada"
        And the location "Privada" has a bed named "Secreto" at 100, 100
        And the gardener "marta" has a location named "Balcon"
        And the location "Balcon" has a bed named "Maceta" at 400, 100
        And the bed "Maceta" has a crop named "Lechuga" of the plant at 20, 20
        And the gardener "marta" edits the location "Huerta"
        And the gardener "marta" edits the location "Terraza"
        And the gardener "marta" is signed in

    Scenario Outline: The bed <bed> cannot move to <location>, of another owner, with version <version>
        Given the stored gardens of "lucia" and "marta" are recorded
        When I use If-Match '"<version>"'
        And I send a PATCH logged-in request to "/api/v1/beds/<<bed>>" with body
            """
            { "locationId": "<<location>>" }
            """
        Then the response status code should be 409
        And the response errors should be exactly:
            """
            { "conflictType": "differentOwner" }
            """
        And the stored gardens of "lucia" and "marta" should be unchanged
        And response matches OpenAPI contract

        Examples:
            | bed    | location | version |
            | Maceta | Huerta   | 0       |
            | Norte  | Balcon   | 0       |
            | Maceta | Huerta   | 7       |
            | Norte  | Balcon   | 7       |

    Scenario Outline: The crop <crop> cannot be transplanted to <bed>, of another owner, with version <version>
        Given the stored gardens of "lucia" and "marta" are recorded
        When I send a POST logged-in request to "/api/v1/plant-instances/transplant" with body
            """
            { "transplantedAt": "2026-12-01", "items": [{ "id": "<<crop>>", "version": <version>, "bedId": "<<bed>>", "position": { "x": 60, "y": 60 } }] }
            """
        Then the response status code should be 409
        And the response errors should be exactly:
            """
            { "conflictType": "differentOwner" }
            """
        And the stored gardens of "lucia" and "marta" should be unchanged
        And response matches OpenAPI contract

        Examples:
            | crop    | bed    | version |
            | Lechuga | Norte  | 0       |
            | Tomate  | Maceta | 0       |
            | Lechuga | Norte  | 7       |
            | Tomate  | Maceta | 7       |

    Scenario Outline: One transplant cannot hold crops of two owners, with version <version>
        Given the stored gardens of "lucia" and "marta" are recorded
        When I send a POST logged-in request to "/api/v1/plant-instances/transplant" with body
            """
            { "transplantedAt": "2026-12-01", "items": [
                { "id": "<Tomate>", "version": <version>, "bedId": "<Cajon>", "position": { "x": 30, "y": 30 } },
                { "id": "<Lechuga>", "version": 0, "bedId": "<Cajon>", "position": { "x": 60, "y": 60 } }
            ] }
            """
        Then the response status code should be 409
        And the response errors should be exactly:
            """
            { "conflictType": "differentOwner" }
            """
        And the stored gardens of "lucia" and "marta" should be unchanged
        And response matches OpenAPI contract

        Examples:
            | version |
            | 0       |
            | 7       |

    Scenario Outline: One <method> batch cannot hold crops of two owners, with version <version>
        Given the stored gardens of "lucia" and "marta" are recorded
        When I send a <method> logged-in request to "/api/v1/plant-instances/batch" with body
            """
            { "items": [
                { "id": "<Tomate>", "version": <version>, <change> },
                { "id": "<Lechuga>", "version": 0, <change> }
            ] }
            """
        Then the response status code should be 409
        And the response errors should be exactly:
            """
            { "conflictType": "differentOwner" }
            """
        And the stored gardens of "lucia" and "marta" should be unchanged
        And response matches OpenAPI contract

        Examples:
            | method | version | change                           |
            | PATCH  | 0       | "position": { "x": 60, "y": 60 } |
            | PATCH  | 7       | "position": { "x": 60, "y": 60 } |
            | DELETE | 0       | "reason": "mistake"              |
            | DELETE | 7       | "reason": "mistake"              |

    Scenario: A bed moves between two shared locations of one owner
        When I use If-Match '"0"'
        And I send a PATCH logged-in request to "/api/v1/beds/<Norte>" with body
            """
            { "locationId": "<Terraza>" }
            """
        Then the response status code should be 200
        And the response body should contain
            """
            { "locationId": "<Terraza>" }
            """
        And the stored bed "Norte" should belong to "lucia" and name "marta" as its last editor
        And response matches OpenAPI contract

    Scenario: A crop is transplanted between two shared locations of one owner
        When I send a POST logged-in request to "/api/v1/plant-instances/transplant" with body
            """
            { "transplantedAt": "2026-12-01", "items": [{ "id": "<Tomate>", "version": 0, "bedId": "<Cajon>", "position": { "x": 60, "y": 60 } }] }
            """
        Then the response status code should be 200
        And the stored crop "Tomate" should belong to "lucia" and name "marta" as its last editor
        And response matches OpenAPI contract

    Scenario Outline: A bed is not moved to a place that <what>, with version <version>
        Given the stored gardens of "lucia" and "marta" are recorded
        When I use If-Match '"<version>"'
        And I send a PATCH logged-in request to "/api/v1/beds/<Norte>" with body
            """
            { "locationId": "<place>" }
            """
        Then the response status code should be 404
        And the stored gardens of "lucia" and "marta" should be unchanged
        And response matches OpenAPI contract

        Examples:
            | what           | place                                | version |
            | is not shared  | <Privada>                            | 0       |
            | is not shared  | <Privada>                            | 7       |
            | does not exist | aaaaaaaa-0000-4000-8000-000000000009 | 7       |

    Scenario Outline: A crop is not transplanted to a bed that <what>, with version <version>
        Given the stored gardens of "lucia" and "marta" are recorded
        When I send a POST logged-in request to "/api/v1/plant-instances/transplant" with body
            """
            { "transplantedAt": "2026-12-01", "items": [{ "id": "<Tomate>", "version": <version>, "bedId": "<bed>", "position": { "x": 60, "y": 60 } }] }
            """
        Then the response status code should be 404
        And the stored gardens of "lucia" and "marta" should be unchanged
        And response matches OpenAPI contract

        Examples:
            | what           | bed                                  | version |
            | is not shared  | <Secreto>                            | 0       |
            | is not shared  | <Secreto>                            | 7       |
            | does not exist | aaaaaaaa-0000-4000-8000-000000000009 | 7       |
