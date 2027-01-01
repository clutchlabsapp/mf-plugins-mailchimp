Feature: The daily job waits for a Mailchimp API key and the sync filters

  The job runs once a day, and an administrator can run it now. Without a saved
  key, or without a People filter and an Initiative filter it can read, it
  makes no calls, changes no records, and writes a line in the plugin's log for
  each missing piece, so the reason is easy to find.

  Scenario: Running the job before the keys are saved
    Given I am logged in as the administrator
    And the plugin is turned on
    When I run the plugin's scheduled job "sync" now
    Then the plugin's log says 'Mailchimp is not set up, so nothing was synced'

  Scenario: The job changes no member of an Initiative before the keys are saved
    Given I am logged in as the administrator
    And the plugin is turned on
    And an Initiative called "Spring Drive" that is "Active"
    And a person called "Ada Kim" with the email "ada.kim@example.com"
    And "Ada Kim" is "Invited" to "Spring Drive"
    When I run the plugin's scheduled job "sync" now
    Then the plugin's log says 'Mailchimp is not set up, so nothing was synced'
    And the Do Not Contact box for "Ada Kim" is off

  Scenario: The job copies nothing until the sync filters say who and what
    Given I am logged in as the administrator
    And the plugin is turned on
    When I run the plugin's scheduled job "sync" now
    Then the plugin's log says 'No People filter is set, so nothing was synced'
    And the plugin's log says 'No Initiative filter is set, so nothing was synced'

  Scenario: With filters that make sense, only the keys are missing
    Given I am logged in as the administrator
    And the plugin is turned on
    When I open the plugin's screen "overview"
    And I add a People filter: "Email" "Is not blank"
    And I add a Initiatives filter: "Status" "Not equal to" "Cancelled"
    And I run the plugin's scheduled job "sync" now
    Then the plugin's log says 'Mailchimp is not set up, so nothing was synced'
    And the plugin's log doesn't mention 'filter'
