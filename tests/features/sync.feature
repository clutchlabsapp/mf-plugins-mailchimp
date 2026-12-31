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

  Scenario: A filter on a field that isn't there stops the sync
    Given I am logged in as the administrator
    And the plugin is turned on
    When I create a new SyncFilter:
      | Applies to | People          |
      | Field      | Favourite Color |
      | Operator   | Equals          |
      | Value      | Blue            |
    And I run the plugin's scheduled job "sync" now
    Then the plugin's log says 'there is no field called "Favourite Color", so nothing was synced'

  Scenario: Filters by a field's label and a picklist's label are understood
    Given I am logged in as the administrator
    And the plugin is turned on
    When I create a new SyncFilter for every one of these:
      | Applies to  | Field       | Operator     | Value     |
      | People      | Type        | Equals       | Volunteer |
      | People      | Email       | Is not blank |           |
      | Initiatives | Status      | Not equal to | Cancelled |
    And I run the plugin's scheduled job "sync" now
    Then the plugin's log says 'Mailchimp is not set up, so nothing was synced'
    And the plugin's log doesn't mention 'filter'

  Scenario: A comparison that doesn't suit its field stops the sync
    Given I am logged in as the administrator
    And the plugin is turned on
    When I create a new SyncFilter for every one of these:
      | Applies to  | Field    | Operator     | Value     |
      | People      | Email    | Is today     |           |
      | Initiatives | Status   | Not equal to | Cancelled |
    And I run the plugin's scheduled job "sync" now
    Then the plugin's log says 'MissionFlow refused the People filters'
