@beds @update-bed
Feature: Update a bed
    As a user
    I want to update a bed
    So that I can modify the details of my bed

    Scenario: Update a bed successfully
        Given a bed exists
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "name": "Updated Bed Name",
                "width": 250,
                "height": 350,
                "depth": 60
            }
            """
        Then the response status code should be 200
        And the response body should contain
            """
            {
                "name": "Updated Bed Name",
                "width": 250,
                "height": 350,
                "depth": 60
            }
            """
        And response matches OpenAPI contract

    Scenario: Unauthenticated user cannot update a bed
        Given a bed exists
        And I use If-Match '"0"'
        When I send a PATCH request to "/api/v1/beds/<bedId>" with body
            """
            {
                "name": "Updated Bed Name"
            }
            """
        Then the response status code should be 401
        And response matches OpenAPI contract

    Scenario: Cannot update a non owned bed
        Given a bed exists for another user
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "name": "Updated Bed Name"
            }
            """
        Then the response status code should be 404
        Then the response body should be
            """
            {
                "message": "Bed not found: <bedId>"
            }
            """
        And response matches OpenAPI contract

    Scenario: Update a bed with invalid id
        Given I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/invalid-uuid" with body
            """
            {
                "name": "Updated Bed Name"
            }
            """
        Then the response status code should be 400
        And the response errors should include "id"
        And the response body should not echo "invalid-uuid"
        And response matches OpenAPI contract

    Scenario: Updating a bed with locationId null is rejected
        Given a bed exists
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "locationId": null
            }
            """
        Then the response status code should be 400
        And the response errors should include "locationId"
        And response matches OpenAPI contract

    Scenario: An empty update is a no-op that keeps the version
        Given a bed exists
        And I record the current bed
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {}
            """
        Then the response status code should be 200
        And the response should have ETag '"0"'
        And the response body should contain
            """
            {
                "name": "Test bed",
                "version": 0
            }
            """
        And the bed should be unchanged
        And response matches OpenAPI contract

    Scenario: An empty update with an outdated version is rejected
        Given a bed exists
        And the bed is stored at version 1
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {}
            """
        Then the response status code should be 412
        And the bed should be unchanged
        And response matches OpenAPI contract

    Scenario: Update only the depth
        Given a bed exists
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "depth": 40
            }
            """
        Then the response status code should be 200
        And the response should have ETag '"1"'
        And a GET user request to "/api/v1/beds/<bedId>" should return a body containing
            """
            {
                "name": "Test bed",
                "width": 100,
                "height": 100,
                "depth": 40,
                "version": 1
            }
            """
        And response matches OpenAPI contract

    Scenario: Update stores the name trimmed
        Given a bed exists
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "name": "  Raised bed  "
            }
            """
        Then the response status code should be 200
        And a GET user request to "/api/v1/beds/<bedId>" should return a body containing
            """
            {
                "name": "Raised bed",
                "version": 1
            }
            """
        And response matches OpenAPI contract

    Scenario: Update a bed with invalid data
        Given a bed exists
        And I record the current bed
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "name": "",
                "width": -100,
                "height": 0,
                "depth": "1.5"
            }
            """
        Then the response status code should be 400
        And the response errors should include "name"
        And the response errors should include "width"
        And the response errors should include "height"
        And the response errors should include "depth"
        And the response body should not echo "-100"
        And the bed should be unchanged
        And response matches OpenAPI contract

    Scenario Outline: Update a bed with a null <field> is rejected
        Given a bed exists
        And I record the current bed
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "<field>": null
            }
            """
        Then the response status code should be 400
        And the response errors should include "<field>"
        And the bed should be unchanged
        And response matches OpenAPI contract

        Examples:
            | field  |
            | name   |
            | width  |
            | height |
            | depth  |

    Scenario Outline: Update a bed with a field it does not accept (<field>)
        Given a bed exists
        And I record the current bed
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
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
        And the bed should be unchanged
        And response matches OpenAPI contract

        Examples:
            | field          | value                                  |
            | plantInstances | []                                     |
            | userId         | "3d3fae8e-cd70-4190-a8c3-e144e6482403" |
            | id             | "3d3fae8e-cd70-4190-a8c3-e144e6482403" |

    Scenario: Update a bed with a query parameter is rejected
        Given a bed exists
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with query "x=1" and body
            """
            {
                "name": "Updated Bed Name"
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

    Scenario: Update a non existing bed
        Given I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/12384ea3-e55d-4f69-8b0c-b54cccb9f443" with body
            """
            {
                "name": "Updated Bed Name"
            }
            """
        Then the response status code should be 404
        Then the response body should be
            """
            {
                "message": "Bed not found: 12384ea3-e55d-4f69-8b0c-b54cccb9f443"
            }
            """
        And response matches OpenAPI contract

    Scenario: Cannot update a soft-deleted bed
        Given a soft-deleted bed exists for the current user
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "name": "Updated Bed Name"
            }
            """
        Then the response status code should be 404
        Then the response body should be
            """
            {
                "message": "Bed not found: <bedId>"
            }
            """
        And the bed should be unchanged
        And response matches OpenAPI contract



    Scenario: A successful update returns the new version as ETag
        Given a bed exists
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "name": "Versioned Bed"
            }
            """
        Then the response status code should be 200
        And the response body should contain
            """
            {
                "name": "Versioned Bed",
                "version": 1
            }
            """
        And the response should have ETag '"1"'
        And the response ETag should match the body version
        And response matches OpenAPI contract

    Scenario: Update a bed that is already at a later version
        Given a bed exists
        And the bed is stored at version 3
        And I use If-Match '"3"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "name": "Round-tripped Bed"
            }
            """
        Then the response status code should be 200
        And the response should have ETag '"4"'
        And response matches OpenAPI contract

    Scenario: Update with an outdated version is rejected
        Given a bed exists
        And the bed is stored at version 1
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "name": "Lost Update"
            }
            """
        Then the response status code should be 412
        And the response should not have an ETag
        And the bed should be unchanged
        And a GET user request to "/api/v1/beds/<bedId>" should return a body containing
            """
            {
                "name": "Test bed",
                "version": 1
            }
            """
        And response matches OpenAPI contract

    Scenario: A no-op update with an outdated version is rejected
        Given a bed exists
        And the bed is stored at version 1
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "name": "Test bed"
            }
            """
        Then the response status code should be 412
        And the bed should be unchanged
        And response matches OpenAPI contract

    Scenario: A no-op update with the current version keeps the version
        Given a bed exists
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "name": "Test bed"
            }
            """
        Then the response status code should be 200
        And the response should have ETag '"0"'
        And response matches OpenAPI contract

    Scenario: A non existing bed returns 404 whatever the version
        Given I use If-Match '"999"'
        When I send a PATCH user request to "/api/v1/beds/12384ea3-e55d-4f69-8b0c-b54cccb9f443" with body
            """
            {
                "name": "Updated Bed Name"
            }
            """
        Then the response status code should be 404
        And response matches OpenAPI contract

    Scenario: A non owned bed returns 404 whatever the version
        Given a bed exists for another user
        And I use If-Match '"999"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "name": "Updated Bed Name"
            }
            """
        Then the response status code should be 404
        And response matches OpenAPI contract

    Scenario: A soft-deleted bed returns 404 whatever the version
        Given a soft-deleted bed exists for the current user
        And I use If-Match '"999"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "name": "Updated Bed Name"
            }
            """
        Then the response status code should be 404
        And the bed should be unchanged
        And response matches OpenAPI contract

    Scenario: The version cannot be set through the body
        Given a bed exists
        And I record the current bed
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "version": 99
            }
            """
        Then the response status code should be 400
        And the bed should be unchanged
        And response matches OpenAPI contract

    Scenario: Concurrent updates with the same version have a single winner
        Given a bed exists
        And I use If-Match '"0"'
        When I send 5 concurrent PATCH user requests to "/api/v1/beds/<bedId>" with body
            """
            {
                "name": "Concurrent Bed"
            }
            """
        Then exactly 1 response should have status 200 and the rest 412
        And response matches OpenAPI contract

    Scenario: Update without If-Match is rejected
        Given a bed exists
        And I record the current bed
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "name": "Updated Bed Name"
            }
            """
        Then the response status code should be 428
        And the bed should be unchanged
        And response matches OpenAPI contract

    Scenario: Update with a wildcard If-Match is rejected
        Given a bed exists
        And I use If-Match '*'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "name": "Updated Bed Name"
            }
            """
        Then the response status code should be 428
        And response matches OpenAPI contract

    Scenario Outline: Update with an If-Match that names no current version fails the precondition (<header>)
        Given a bed exists
        And the bed is stored at version 3
        And I use If-Match '<header>'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "name": "Updated Bed Name"
            }
            """
        Then the response status code should be 412
        And the bed should be unchanged
        And response matches OpenAPI contract

        Examples:
            | header       |
            | W/"3"        |
            | "abc"        |
            | "a,b"        |
            | "2", W/"3"   |

    Scenario Outline: Update with a list of entity tags that includes the current version (<header>)
        Given a bed exists
        And the bed is stored at version 3
        And I use If-Match '<header>'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "name": "Updated Bed Name"
            }
            """
        Then the response status code should be 200
        And the response should have ETag '"4"'
        And response matches OpenAPI contract

        Examples:
            | header      |
            | "2", "3"    |
            | "2","3"     |
            | , "3",      |

    Scenario: A weak If-Match on a missing bed answers not found
        Given I use If-Match 'W/"3"'
        When I send a PATCH user request to "/api/v1/beds/12384ea3-e55d-4f69-8b0c-b54cccb9f443" with body
            """
            {
                "name": "Updated Bed Name"
            }
            """
        Then the response status code should be 404
        And response matches OpenAPI contract

    Scenario Outline: Update with a malformed If-Match is rejected (<header>)
        Given a bed exists
        And I record the current bed
        And I use If-Match '<header>'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "name": "Updated Bed Name"
            }
            """
        Then the response status code should be 400
        And the response errors should include "if-match"
        And the bed should be unchanged
        And response matches OpenAPI contract

        Examples:
            | header    |
            | 3         |
            | "3        |
            | "3" "4"   |
            | *, "3"    |

    Scenario: A missing If-Match is reported before looking up the bed
        When I send a PATCH user request to "/api/v1/beds/12384ea3-e55d-4f69-8b0c-b54cccb9f443" with body
            """
            {
                "name": "Updated Bed Name"
            }
            """
        Then the response status code should be 428
        And response matches OpenAPI contract

    Scenario: A missing If-Match is reported before validating the body
        Given a bed exists
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {}
            """
        Then the response status code should be 428
        And response matches OpenAPI contract

    Scenario: A malformed If-Match is reported before validating the body
        Given a bed exists
        And I use If-Match '3'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "width": -100
            }
            """
        Then the response status code should be 400
        And the response body should contain
            """
            {
                "message": "Validation error"
            }
            """
        And the response errors should include "if-match"
        And the response errors should not include "width"
        And response matches OpenAPI contract

    Scenario: A successful update answers from memory with the acting user's audit data
        Given a bed exists
        And the bed is stored at version 2
        And the bed was last updated by another user
        And I use If-Match '"2"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "name": "Audited Bed Name"
            }
            """
        Then the response status code should be 200
        And the response should have ETag '"3"'
        And the response body matches "3" for field "version"
        And the response audit data should show the user as last editor
        And a GET user request to "/api/v1/beds/<bedId>" should return the same body
        And response matches OpenAPI contract

    Scenario: Update a bed placement with negative coordinates
        Given a bed exists
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "position": {
                    "x": -261.58,
                    "y": -90.5
                },
                "rotation": 90
            }
            """
        Then the response status code should be 200
        And the response should have ETag '"1"'
        And the response body should contain
            """
            {
                "position": {
                    "x": -261.58,
                    "y": -90.5
                },
                "rotation": 90
            }
            """
        And a GET user request to "/api/v1/beds/<bedId>" should return the same body
        And response matches OpenAPI contract

    Scenario: Moving a bed over another bed of the same location is rejected
        Given a location named "Canvas" exists
        And a bed "Mine" with no type is placed at 0, 0 in location "Canvas"
        And a bed "Neighbour" with no type is placed at 300, 0 in location "Canvas"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<Mine>" with body
            """
            {
                "position": {
                    "x": 250,
                    "y": 0
                }
            }
            """
        Then the response status code should be 409
        And the response body matches "bedOverlap" for field "errors.conflictType"
        And the response body matches "<Neighbour>" for field "errors.bedId"
        And response matches OpenAPI contract
        And the bed "Mine" should be stored at 0, 0
        And the beds "Mine" should be stored at version 0

    Scenario: Rotating a bed into another bed of the same location is rejected
        Given a location named "Canvas" exists
        And a bed "Mine" with no type is placed at 0, 0 in location "Canvas"
        And a bed "Neighbour" with no type is placed at -150, 50 in location "Canvas"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<Mine>" with body
            """
            {
                "rotation": 90
            }
            """
        Then the response status code should be 409
        And the response body matches "bedOverlap" for field "errors.conflictType"
        And the response body matches "<Neighbour>" for field "errors.bedId"
        And response matches OpenAPI contract
        And the beds "Mine" should be stored at version 0

    Scenario: A bed that would collide with a bed in another location is accepted
        Given a location named "First canvas" exists
        And a location named "Second canvas" exists
        And a bed "Mine" with no type is placed at 500, 0 in location "First canvas"
        And a bed "Other" with no type is placed at 0, 0 in location "Second canvas"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<Mine>" with body
            """
            {
                "position": {
                    "x": 0,
                    "y": 0
                }
            }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the bed "Mine" should be stored at 0, 0

    Scenario: Set the environment of a bed that had none
        Given a bed exists
        And the bed was last updated by another user
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "environment": "greenhouse"
            }
            """
        Then the response status code should be 200
        And the response body should contain
            """
            {
                "environment": "greenhouse"
            }
            """
        And the response should have ETag '"1"'
        And the bed stored version should be 1
        And the stored bed should hold "greenhouse" as "environment"
        And the response audit data should show the user as last editor
        And response matches OpenAPI contract

    Scenario: Clear the environment with null
        Given a bed exists with environment "greenhouse"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "environment": null
            }
            """
        Then the response status code should be 200
        And the response body should not have the fields "environment"
        And the stored bed should not have the fields "environment"
        And the bed stored version should be 1
        And response matches OpenAPI contract

    Scenario: Changing only the type keeps the environment
        Given a bed exists with environment "indoor" and type "seedbed"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "bedType": "container"
            }
            """
        Then the response status code should be 200
        And the response should carry environment "indoor" and type "container"
        And the stored bed should hold "indoor" as "environment"
        And the stored bed should hold "container" as "bedType"
        And the bed stored version should be 1
        And response matches OpenAPI contract

    Scenario: Sending the environment the bed already holds changes nothing
        Given a bed exists with environment "outdoor"
        And I record the current bed
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "environment": "outdoor"
            }
            """
        Then the response status code should be 200
        And the response should have ETag '"0"'
        And the bed should be unchanged
        And response matches OpenAPI contract

    Scenario: Clearing a type the bed does not hold changes nothing
        Given a bed exists
        And I record the current bed
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "bedType": null
            }
            """
        Then the response status code should be 200
        And the response should have ETag '"0"'
        And the bed should be unchanged
        And response matches OpenAPI contract

    Scenario: Rename and set the environment in one request raises the version once
        Given a bed exists
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "name": "Winter peppers",
                "environment": "indoor"
            }
            """
        Then the response status code should be 200
        And the response body should contain
            """
            {
                "name": "Winter peppers",
                "environment": "indoor",
                "version": 1
            }
            """
        And the bed stored version should be 1
        And response matches OpenAPI contract

    Scenario: Changing the environment without If-Match is rejected
        Given a bed exists with environment "outdoor"
        And I record the current bed
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "environment": "indoor"
            }
            """
        Then the response status code should be 428
        And the bed should be unchanged
        And response matches OpenAPI contract

    Scenario: Changing the environment with an outdated version is rejected
        Given a bed exists with environment "outdoor"
        And the bed is stored at version 1
        And I record the current bed
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "environment": "indoor"
            }
            """
        Then the response status code should be 412
        And the bed should be unchanged
        And response matches OpenAPI contract

    Scenario: Stating outdoor on a bed with no environment is a real change
        Given a bed exists
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "environment": "outdoor"
            }
            """
        Then the response status code should be 200
        And the stored bed should hold "outdoor" as "environment"
        And the bed stored version should be 1
        And response matches OpenAPI contract

    Scenario: Clearing an explicit outdoor is a real change
        Given a bed exists with environment "outdoor"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "environment": null
            }
            """
        Then the response status code should be 200
        And the stored bed should not have the fields "environment"
        And the bed stored version should be 1
        And response matches OpenAPI contract

    Scenario: Changing the type of a bed with a crop leaves the crop as it is
        Given a bed exists
        And the bed has a plant
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "bedType": "seedbed"
            }
            """
        Then the response status code should be 200
        And the stored bed should hold "seedbed" as "bedType"
        And the crop should be at version 0
        And response matches OpenAPI contract

    Scenario Outline: Updating a bed with an invalid <field> (<case>) is rejected
        Given a bed exists with environment "greenhouse" and type "container"
        And I record the current bed
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            {
                "<field>": <value>
            }
            """
        Then the response status code should be 400
        And the response errors should include "<field>"
        And the bed should be unchanged
        And response matches OpenAPI contract

        Examples:
            | field       | case       | value                  |
            | environment | unknown    | "polytunnel"           |
            | environment | mis-cased  | "Greenhouse"           |
            | environment | padded     | " outdoor"             |
            | environment | empty      | ""                     |
            | environment | number     | 42                     |
            | environment | list       | ["outdoor"]            |
            | environment | object     | {"value": "outdoor"}   |
            | bedType     | unknown    | "greenhouse"           |
            | bedType     | mis-cased  | "Raised_Bed"           |
            | bedType     | hyphenated | "raised-bed"           |
            | bedType     | empty      | ""                     |
            | bedType     | number     | 42                     |
            | bedType     | list       | ["container"]          |
            | bedType     | object     | {"value": "container"} |

    Scenario: Renaming a bed to a name another bed already uses succeeds
        Given a bed named "Bancal A" exists for the user
        And a bed named "Bancal B" exists for the user
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<Bancal B>" with body
            """
            {
                "name": "Bancal A"
            }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should contain
            """
            {
                "name": "Bancal A"
            }
            """

    Scenario Outline: A bed placed against a greenhouse follows its walls
        Given a location named "Garden" exists
        And a greenhouse named "Tunnel" of 600 by 300 is placed at 0, 0 in location "Garden"
        And a bed "North" with no type is placed at 1000, 1000 in location "Garden"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<North>" with body
            """
            <body>
            """
        Then the response status code should be <status>
        And response matches OpenAPI contract

        Examples:
            | body                                                              | status |
            | { "position": { "x": 50, "y": 50 } }                              | 200    |
            | { "position": { "x": 480, "y": 50 } }                             | 200    |
            | { "position": { "x": 600, "y": 50 } }                             | 200    |
            | { "position": { "x": 550, "y": 50 } }                             | 409    |
            | { "position": { "x": 50, "y": 50 }, "environment": "outdoor" }    | 409    |

    Scenario: A bed inside a greenhouse cannot take another environment
        Given a location named "Garden" exists
        And a greenhouse named "Tunnel" of 600 by 300 is placed at 0, 0 in location "Garden"
        And a bed "North" with no type is placed at 50, 50 in location "Garden"
        And the bed "North" is stored with the environment "greenhouse"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<North>" with body
            """
            { "environment": "outdoor" }
            """
        Then the response status code should be 409
        And response matches OpenAPI contract
        And the response body should contain
            """
            { "errors": { "conflictType": "greenhouseEnvironment", "greenhouseId": "<Tunnel>" } }
            """
        And the stored bed "North" should have the environment "greenhouse"

    Scenario: A bed with no environment placed inside a greenhouse becomes a greenhouse bed
        Given a location named "Garden" exists
        And a greenhouse named "Tunnel" of 600 by 300 is placed at 0, 0 in location "Garden"
        And a bed "North" with no type is placed at 1000, 1000 in location "Garden"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<North>" with body
            """
            { "position": { "x": 50, "y": 50 } }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should contain
            """
            { "environment": "greenhouse" }
            """
        And the stored bed "North" should have the environment "greenhouse"

    Scenario Outline: A bed set to <environment> becomes a greenhouse bed when placed inside one
        Given a location named "Garden" exists
        And a greenhouse named "Tunnel" of 600 by 300 is placed at 0, 0 in location "Garden"
        And a bed "North" with no type is placed at 1000, 1000 in location "Garden"
        And the bed "North" is stored with the environment "<environment>"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<North>" with body
            """
            { "position": { "x": 50, "y": 50 } }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the stored bed "North" should have the environment "greenhouse"

        Examples:
            | environment |
            | outdoor     |
            | indoor      |

    Scenario: A greenhouse bed moved outside keeps its environment
        Given a location named "Garden" exists
        And a greenhouse named "Tunnel" of 600 by 300 is placed at 0, 0 in location "Garden"
        And a bed "North" with no type is placed at 50, 50 in location "Garden"
        And the bed "North" is stored with the environment "greenhouse"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<North>" with body
            """
            { "position": { "x": 1000, "y": 1000 } }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the stored bed "North" should have the environment "greenhouse"

    Scenario Outline: A round bed against a greenhouse turned 30 degrees follows its walls
        Given a location named "Garden" exists
        And a greenhouse named "Tunnel" of 600 by 300 is placed at 0, 0 in location "Garden"
        And the greenhouse "Tunnel" is turned 30 degrees
        And a round bed "Pea" of 100 cm is placed at 1000, 1000 in location "Garden"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<Pea>" with body
            """
            { "position": { "x": <x>, "y": <y> } }
            """
        Then the response status code should be <status>
        And response matches OpenAPI contract

        Examples:
            | x   | y   | status |
            | 135 | 230 | 200    |
            | 200 | 117 | 409    |

    Scenario Outline: A bed inside a greenhouse cannot grow across its wall
        Given a location named "Garden" exists
        And a greenhouse named "Tunnel" of 600 by 300 is placed at 0, 0 in location "Garden"
        And a bed "North" with no type is placed at 50, 50 in location "Garden"
        And the bed "North" is stored with the environment "greenhouse"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<North>" with body
            """
            <body>
            """
        Then the response status code should be 409
        And response matches OpenAPI contract
        And the response body should contain
            """
            { "errors": { "conflictType": "structureBoundary", "bedId": "<North>", "greenhouseId": "<Tunnel>" } }
            """
        And the bed "North" should be stored at 50, 50

        Examples:
            | body                                         |
            | { "width": 600, "height": 200 }              |
            | { "shape": { "kind": "circle" }, "width": 700, "height": 700 } |

    Scenario: A bed moved to another location is checked on that canvas
        Given a location named "Garden" exists
        And a location named "Orchard" exists
        And a greenhouse named "Tunnel" of 600 by 300 is placed at 0, 0 in location "Garden"
        And a bed "North" of type "container" is placed at 550, 50 in location "Orchard"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<North>" with body
            """
            { "locationId": "<Garden>" }
            """
        Then the response status code should be 409
        And response matches OpenAPI contract
        And the response body should contain
            """
            { "errors": { "conflictType": "structureBoundary", "bedId": "<North>", "greenhouseId": "<Tunnel>" } }
            """

    Scenario Outline: An immovable bed cannot be relocated to another location
        Given a location named "Garden" exists
        And a location named "Orchard" exists
        And a bed "Fixed" of type "<bedType>" is placed at 0, 0 in location "Garden"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<Fixed>" with body
            """
            { "locationId": "<Orchard>" }
            """
        Then the response status code should be 409
        And response matches OpenAPI contract
        And the response body should contain
            """
            { "errors": { "conflictType": "immovableBedType", "bedId": "<Fixed>", "bedType": "<bedType>" } }
            """

        Examples:
            | bedType    |
            | in_ground  |
            | raised_bed |

    Scenario: A bed with no type cannot be relocated to another location
        Given a location named "Garden" exists
        And a location named "Orchard" exists
        And a bed "Unclassified" with no type is placed at 0, 0 in location "Garden"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<Unclassified>" with body
            """
            { "locationId": "<Orchard>" }
            """
        Then the response status code should be 409
        And response matches OpenAPI contract
        And the response body should contain
            """
            { "errors": { "conflictType": "immovableBedType", "bedId": "<Unclassified>" } }
            """

    Scenario: Relocating a bed does not insert entries into the cultivation log
        Given a location named "Garden" exists
        And a location named "Orchard" exists
        And a bed "Mobile" of type "container" is placed at 0, 0 in location "Garden"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<Mobile>" with body
            """
            { "locationId": "<Orchard>" }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        When I send a GET user request to "/api/v1/cultivation-log-entries"
        Then the response status code should be 200
        And the response body should contain
            """
            { "data": [] }
            """
