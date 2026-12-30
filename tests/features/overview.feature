Feature: Mailchimp Tags reports what the daily job did

  The plugin's screen shows the last run of its daily job. Until an administrator
  saves a Mailchimp API key, the job makes no calls at all, and the screen
  says so instead of numbers.

  Scenario: The screen before the keys are saved
    Given I am logged in as the administrator
    And the plugin is turned on
    When I open the plugin's screen "overview"
    Then I see the heading "Mailchimp tags"
    And I see 'Nothing has been copied to Mailchimp yet'

  Scenario: The plugin names the service it needs keys for
    Given I am logged in as the administrator
    When I open the plugin's connections
    Then the plugin says its keys are not saved

  Scenario: Turning the plugin off takes its screen and its job away
    Given I am logged in as the administrator
    And the plugin is turned on
    When I open the plugin's screen "overview"
    Then I see the heading "Mailchimp tags"
    When I turn the plugin off
    Then the plugin's screen "overview" is not there
    And the Scheduled jobs page doesn't list the plugin

  Scenario: A volunteer is not offered the plugin's screen
    The screen sits where the plugin's numbers are kept, so MissionFlow shows
    it to the people who run the plugin: an administrator. A volunteer who
    signs in is sent away from the address.

    Given I am logged in as the administrator
    And the plugin is turned on
    And a volunteer called "Ada Kim"
    When I sign in as "Ada Kim"
    Then the plugin's screen "overview" is not there
