@beds @create-bed
Feature: Create Bed
    As a user
    I want to create a bed
    So that I can have a place to plant my plants

    Background:
        Given a POST user request to "/api/v1/locations" with body
            """
            {
                "id": "e1111111-1111-4111-8111-111111111101",
                "name": "Huerto Para Bancal",
                "latitude": 40.4168,
                "longitude": -3.7038
            }
            """
        Then the response status code should be 201

    Scenario: Create a bed successfully
        Given a POST user request to "/api/v1/beds" with body
            """
            {
                "id": "3d3fae8e-cd70-4190-a8c3-e144e6482403",
                "name": "My Bed",
                "width": 200,
                "height": 300,
                "depth": 50,
                "locationId": "e1111111-1111-4111-8111-111111111101"
            }
            """
        Then the response status code should be 201
        And the response should have ETag '"0"'
        And response matches OpenAPI contract

    Scenario: Unauthenticated user cannot create a bed
        Given a POST request to "/api/v1/beds" with body
            """
            {
                "id": "3d3fae8e-cd70-4190-a8c3-e144e6482403",
                "name": "My Bed",
                "width": 200,
                "height": 300,
                "depth": 50,
                "locationId": "e1111111-1111-4111-8111-111111111101"
            }
            """
        Then the response status code should be 401
        And response matches OpenAPI contract

    Scenario: Create a bed stores the name trimmed
        Given a POST user request to "/api/v1/beds" with body
            """
            {
                "id": "5a0f3c5e-4b8e-4e0e-9a7c-1f2d3e4a5b6c",
                "name": "  Raised bed  ",
                "width": 120,
                "height": 240,
                "depth": 30.5,
                "locationId": "e1111111-1111-4111-8111-111111111101"
            }
            """
        Then the response status code should be 201
        And the response should have ETag '"0"'
        And the response body should contain
            """
            {
                "name": "Raised bed",
                "width": 120,
                "height": 240,
                "depth": 30.5,
                "locationId": "e1111111-1111-4111-8111-111111111101",
                "version": 0
            }
            """
        And a GET user request to "/api/v1/beds/5a0f3c5e-4b8e-4e0e-9a7c-1f2d3e4a5b6c" should return a body containing
            """
            {
                "name": "Raised bed",
                "locationId": "e1111111-1111-4111-8111-111111111101"
            }
            """
        And response matches OpenAPI contract

    Scenario: Create a bed with an empty body reports every missing field
        Given a POST user request to "/api/v1/beds" with body
            """
            {}
            """
        Then the response status code should be 400
        And the response errors should include "id"
        And the response errors should include "name"
        And the response errors should include "width"
        And the response errors should include "height"
        And the response errors should include "depth"
        And the response errors should include "locationId"
        And the response body should contain
            """
            {
                "message": "Validation error"
            }
            """
        And response matches OpenAPI contract

    Scenario: Create a bed with missing fields
        Given a POST user request to "/api/v1/beds" with body
            """
            {
                "id": "3d3fae8e-cd70-4190-a8c3-e144e6482403",
                "width": 200,
                "height": 300
            }
            """
        Then the response status code should be 400
        And the response errors should include "name"
        And the response errors should include "depth"
        And the response errors should include "locationId"
        And response matches OpenAPI contract

    Scenario: Create a bed without locationId is rejected
        Given a POST user request to "/api/v1/beds" with body
            """
            {
                "id": "3d3fae8e-cd70-4190-a8c3-e144e6482403",
                "name": "My Bed",
                "width": 200,
                "height": 300,
                "depth": 50
            }
            """
        Then the response status code should be 400
        And the response errors should include "locationId"
        And response matches OpenAPI contract

    Scenario: Create a bed with unknown locationId returns 404
        Given a POST user request to "/api/v1/beds" with body
            """
            {
                "id": "3d3fae8e-cd70-4190-a8c3-e144e6482403",
                "name": "My Bed",
                "width": 200,
                "height": 300,
                "depth": 50,
                "locationId": "00000000-0000-4000-8000-000000000000"
            }
            """
        Then the response status code should be 404
        And response matches OpenAPI contract

    Scenario: Create a bed with invalid id
        Given a POST user request to "/api/v1/beds" with body
            """
            {
                "id": "invalid-uuid",
                "name": "My Bed",
                "width": 200,
                "height": 300,
                "depth": 50,
                "locationId": "e1111111-1111-4111-8111-111111111101"
            }
            """
        Then the response status code should be 400
        And the response errors should include "id"
        And the response body should not echo "invalid-uuid"
        And response matches OpenAPI contract

    Scenario Outline: Create a bed with an invalid <field> is rejected without echoing it
        Given a POST user request to "/api/v1/beds" with body
            """
            {
                "id": "c1cb6d6e-ef59-4a3f-86f6-4d8288556610",
                "name": "Bed",
                "width": 100,
                "height": 100,
                "depth": 30,
                "locationId": "e1111111-1111-4111-8111-111111111101",
                "<field>": <value>
            }
            """
        Then the response status code should be 400
        And the response errors should include "<field>"
        And the response body should not echo "<echo>"
        And response matches OpenAPI contract

        Examples:
            | field  | value                   | echo              |
            | name   | "   "                   | Bed               |
            | name   | "zz-sentinel-name-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx" | zz-sentinel-name  |
            | width  | 0                       | zz-sentinel-width |
            | height | -100                    | -100              |
            | depth  | "1.5"                   | 1.5               |
            | width  | "zz-sentinel-width"     | zz-sentinel-width |

    Scenario Outline: Create a bed with a field it does not accept (<field>)
        Given a POST user request to "/api/v1/beds" with body
            """
            {
                "id": "c1cb6d6e-ef59-4a3f-86f6-4d8288556610",
                "name": "Bed",
                "width": 100,
                "height": 100,
                "depth": 30,
                "locationId": "e1111111-1111-4111-8111-111111111101",
                "<field>": <value>
            }
            """
        Then the response status code should be 400
        And the response body should contain
            """
            {
                "errors": { "<field>": "Unknown field" }
            }
            """
        And response matches OpenAPI contract

        Examples:
            | field          | value                                  |
            | userId         | "3d3fae8e-cd70-4190-a8c3-e144e6482403" |
            | plantInstances | []                                     |

    Scenario: Create a bed with a query parameter is rejected
        Given a POST user request to "/api/v1/beds" with query "x=1" and body
            """
            {
                "id": "c1cb6d6e-ef59-4a3f-86f6-4d8288556610",
                "name": "Bed",
                "width": 100,
                "height": 100,
                "depth": 30,
                "locationId": "e1111111-1111-4111-8111-111111111101"
            }
            """
        Then the response status code should be 400
        And the response body should contain
            """
            {
                "errors": { "x": "Unknown field" }
            }
            """
        And response matches OpenAPI contract

    Scenario: Conflict when creating a bed with existing ID
        Given a POST user request to "/api/v1/beds" with body
            """
            {
                "id": "b67eb692-6920-4803-bfdb-7201db6625f0",
                "name": "My Bed",
                "width": 200,
                "height": 300,
                "depth": 50,
                "locationId": "e1111111-1111-4111-8111-111111111101"
            }
            """
        Then the response status code should be 201
        Given a POST user request to "/api/v1/beds" with body
            """
            {
                "id": "b67eb692-6920-4803-bfdb-7201db6625f0",
                "name": "My Bed 2",
                "width": 200,
                "height": 300,
                "depth": 50,
                "locationId": "e1111111-1111-4111-8111-111111111101"
            }
            """
        Then the response status code should be 409
        And response matches OpenAPI contract

    Scenario Outline: Create a bed with environment "<environment>" and type "<bedType>"
        When I create a bed in location "e1111111-1111-4111-8111-111111111101" with environment "<environment>" and type "<bedType>"
        Then the response status code should be 201
        And the response should carry environment "<environment>" and type "<bedType>"
        And response matches OpenAPI contract
        And a GET user request to "/api/v1/beds/<bedId>" should return the same body

        Examples:
            | environment | bedType    |
            |             |            |
            |             | in_ground  |
            |             | raised_bed |
            |             | container  |
            |             | seedbed    |
            | outdoor     |            |
            | outdoor     | in_ground  |
            | outdoor     | raised_bed |
            | outdoor     | container  |
            | outdoor     | seedbed    |
            | greenhouse  |            |
            | greenhouse  | in_ground  |
            | greenhouse  | raised_bed |
            | greenhouse  | container  |
            | greenhouse  | seedbed    |
            | indoor      |            |
            | indoor      | in_ground  |
            | indoor      | raised_bed |
            | indoor      | container  |
            | indoor      | seedbed    |

    Scenario Outline: Create a bed with an invalid <field> (<case>) is rejected
        When I send a POST user request to "/api/v1/beds" with body
            """
            {
                "id": "8c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e09",
                "name": "Rejected bed",
                "width": 100,
                "height": 100,
                "depth": 30,
                "locationId": "e1111111-1111-4111-8111-111111111101",
                "<field>": <value>
            }
            """
        Then the response status code should be 400
        And the response errors should include "<field>"
        And response matches OpenAPI contract
        And no bed should be stored with id "8c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e09"

        Examples:
            | field       | case        | value                  |
            | environment | unknown     | "polytunnel"           |
            | environment | mis-cased   | "Greenhouse"           |
            | environment | padded      | " outdoor"             |
            | environment | empty       | ""                     |
            | environment | number      | 42                     |
            | environment | list        | ["outdoor"]            |
            | environment | object      | {"value": "outdoor"}   |
            | environment | null        | null                   |
            | bedType     | unknown     | "greenhouse"           |
            | bedType     | mis-cased   | "Raised_Bed"           |
            | bedType     | hyphenated  | "raised-bed"           |
            | bedType     | empty       | ""                     |
            | bedType     | number      | 42                     |
            | bedType     | list        | ["container"]          |
            | bedType     | object      | {"value": "container"} |
            | bedType     | null        | null                   |

    Scenario: Creating a bed with the same name as an existing bed succeeds
        Given a bed named "Huerto" exists for the user
        When I send a POST user request to "/api/v1/beds" with body
            """
            {
                "id": "7a1b2c3d-4e5f-4a1b-8c2d-3e4f5a6b7c01",
                "name": "Huerto",
                "width": 100,
                "height": 100,
                "depth": 30,
                "locationId": "e1111111-1111-4111-8111-111111111101"
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract

    Scenario: Creating a bed with a lowercase variant of an existing bed name succeeds
        Given a bed named "Huerto" exists for the user
        When I send a POST user request to "/api/v1/beds" with body
            """
            {
                "id": "7a1b2c3d-4e5f-4a1b-8c2d-3e4f5a6b7c02",
                "name": "huerto",
                "width": 100,
                "height": 100,
                "depth": 30,
                "locationId": "e1111111-1111-4111-8111-111111111101"
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract

    Scenario: Creating a bed with an id that already exists fails with 409
        Given a bed with id "7a1b2c3d-4e5f-4a1b-8c2d-3e4f5a6b7c99" exists for the user
        When I send a POST user request to "/api/v1/beds" with body
            """
            {
                "id": "7a1b2c3d-4e5f-4a1b-8c2d-3e4f5a6b7c99",
                "name": "Another Bed",
                "width": 100,
                "height": 100,
                "depth": 30,
                "locationId": "e1111111-1111-4111-8111-111111111101"
            }
            """
        Then the response status code should be 409
        And response matches OpenAPI contract
