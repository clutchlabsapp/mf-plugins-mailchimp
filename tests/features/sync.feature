Feature: The daily job waits for a Mailchimp API key

  The job runs once a day, and an administrator can run it now. Without saved
  key it makes no calls, changes no records, and writes one line in the plugin's
  log so the reason is easy to find.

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
