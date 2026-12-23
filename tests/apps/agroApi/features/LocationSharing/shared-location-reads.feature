@locations
Feature: Reading a shared location
    As a gardener who works in the garden of another person
    I want to see that location among mine, with its owner and what I can do
    So that I can tell it apart from my own

    Background:
        Given the gardener "lucia" has an activated account
        And the gardener "marta" has an activated account
        And the gardener "lucia" has a location named "Huerta"
        And the gardener "lucia" has a location named "Privada"
        And the gardener "marta" has a location named "Balcon"
        And the gardener "marta" edits the location "Huerta"

    Scenario: The list of an editor holds own and shared locations in one order
        Given the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/locations?sort[name]=asc"
        Then the response status code should be 200
        And the listed "name" should be "Balcon, Huerta"
        And the response header "Vary" should include "Authorization"
        And response matches OpenAPI contract

    Scenario: An editor reads the location with its owner and permission
        Given the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/locations/<Huerta>"
        Then the response status code should be 200
        And the response should have ETag '"0"'
        And the response header "Vary" should include "Authorization"
        And the response body should contain
            """
            { "name": "Huerta", "permission": "editor", "ownerUsername": "lucia" }
            """
        And response matches OpenAPI contract

    Scenario: The owner reads the same location without an owner name
        Given the gardener "lucia" is signed in
        When I send a GET logged-in request to "/api/v1/locations/<Huerta>"
        Then the response status code should be 200
        And the response body should contain
            """
            { "name": "Huerta", "permission": "owner" }
            """
        And the response body should not have the fields "ownerUsername"
        And response matches OpenAPI contract

    Scenario: A repeated read without changes still names what the answer depends on
        Given the gardener "marta" is signed in
        When I use If-None-Match '"0"'
        And I send a GET logged-in request to "/api/v1/locations/<Huerta>"
        Then the response status code should be 304
        And the response header "Vary" should include "Authorization"

    Scenario: An editor does not find another location of the owner
        Given the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/locations/<Privada>"
        Then the response status code should be 404
        And response matches OpenAPI contract

    Scenario: A former editor no longer finds the location
        Given the gardener "andres" has an activated account
        And the gardener "andres" no longer edits the location "Huerta"
        And the gardener "andres" is signed in
        When I send a GET logged-in request to "/api/v1/locations/<Huerta>"
        Then the response status code should be 404
        And response matches OpenAPI contract

    Scenario: An editor cannot delete the location
        Given the gardener "marta" is signed in
        And the stored gardens of "lucia" and "marta" are recorded
        When I use If-Match '"7"'
        And I send a DELETE logged-in request to "/api/v1/locations/<Huerta>"
        Then the response status code should be 403
        And the stored gardens of "lucia" and "marta" should be unchanged
        And response matches OpenAPI contract
