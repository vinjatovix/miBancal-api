@contract @shared-refusals
Feature: Refusals shared by every operation
  As a developer of a client application
  I want every operation to refuse a body it cannot read as the contract declares
  So that my application can tell its user what went wrong

  Scenario: Every operation refuses a body that is not valid JSON
    When every operation of the contract receives a body that is not valid JSON
    Then every operation should answer 400 as the contract declares
    And every refusal should carry the security headers and not name the framework

  Scenario: Every operation refuses a body over the size limit
    When every operation of the contract receives a compressed body that grows over the size limit
    Then every operation should answer 413 as the contract declares
    And every refusal should carry the security headers and not name the framework

  Scenario: Every operation refuses a body with an unknown compression
    When every operation of the contract receives a body with an unknown compression
    Then every operation should answer 415 as the contract declares
    And every refusal should carry the security headers and not name the framework
