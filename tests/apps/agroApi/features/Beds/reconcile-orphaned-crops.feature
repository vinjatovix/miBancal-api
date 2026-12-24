@beds @crop-reconciliation
Feature: Reconcile crops left active under deleted beds
    As the system
    I want a periodic sweep to retire crops still active under soft-deleted beds
    So that bed and crop data converge even if the asynchronous crop cascade never ran

    Scenario: The sweep retires crops left active under a soft-deleted bed
        Given a soft-deleted bed exists for the current user, deleted 60 minutes ago
        And the bed has a plant
        When the reconciliation sweep runs
        Then the bed should have no active crops
        And the bed crops should be retired by the bed deleter at the deletion instant

    Scenario: Running the sweep again right after retires nothing further
        Given a soft-deleted bed exists for the current user, deleted 60 minutes ago
        And the bed has a plant
        And the reconciliation sweep has run
        When the reconciliation sweep runs
        Then the crop should be at version 1
        And the bed crops should be retired by the bed deleter at the deletion instant

    Scenario: The sweep leaves a just-deleted bed to the crop cascade consumer
        Given a soft-deleted bed exists for the current user
        And the bed has a plant
        When the reconciliation sweep runs
        Then the crop should still be active
        And the crop should be at version 0

    Scenario: The sweep leaves the crops of an active bed untouched
        Given a bed exists
        And the bed has a plant
        When the reconciliation sweep runs
        Then the crop should still be active
        And the crop should be at version 0

    Scenario: A bed deletion handled after the sweep changes nothing in the crops it retired
        Given a family exists
        And a plant with min spacing 10 exists
        And a location named "Garden" exists
        And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
        And a growing crop "c1" sown on "2026-03-10" grows in bed "North" at 20, 20
        And today is "2026-12-02"
        And the bed "North" was deleted with its deletion staged
        And the reconciliation sweep has run
        When the crop cascade consumer processes staged events
        Then the crop should be at version 1
        And the bed crops should be retired by the bed deleter at the deletion instant
