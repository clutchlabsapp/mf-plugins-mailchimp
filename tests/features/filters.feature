Feature: The sync filters are built like a view's filters

  The plugin's screen holds the filters that say who and what is synced. Each
  filter picks a field from the object's own fields, custom fields included,
  then an operator that suits the field, then a value in a box that suits it.
  Changes are saved as they're made, and the screen counts what the filters
  pick now, as a view's preview does.

  Scenario: The Field list comes from the object, custom fields included
    Given I am logged in as the administrator
    And the plugin is turned on
    And a custom checkbox field on People called "Newsletter Opt In"
    When I open the plugin's screen "overview"
    And I add a People filter on "Email"
    Then the People Field list offers "Newsletter Opt In"
    And the People Field list offers "Type"

  Scenario: Each field offers the operators that suit it
    Given I am logged in as the administrator
    And the plugin is turned on
    When I open the plugin's screen "overview"
    And I add a People filter on "Email"
    And I add a People filter on "Type"
    And I add a People filter on "Birthday"
    And I add a People filter on "Do Not Contact"
    Then filter 1 on People offers the operators "Equals, Not equal to, Contains, Starts with, Ends with, Is blank, Is not blank"
    And filter 2 on People offers the operators "Equals, Not equal to, Is blank, Is not blank"
    And filter 3 on People offers the operators "On, Before, After, On or before, On or after, Is today, Is this week, Is this month, Is this year, Is in the last … days, Is in the next … days, Is before today, Is after today, Is blank, Is not blank"
    And filter 4 on People offers the operators "Is"
    And filter 2 on People takes its value from a list with "Volunteer"
    And filter 3 on People takes a date
    And filter 4 on People takes its value from a list with "Not checked"

  Scenario: A lookup's value is picked from its records
    Given I am logged in as the administrator
    And the plugin is turned on
    And an Initiative called "Spring Drive" that is "Active"
    When I open the plugin's screen "overview"
    And I add a Initiatives filter on "Parent Initiative"
    Then filter 1 on Initiatives offers the operators "Is, Is not, Is blank, Is not blank"
    And filter 1 on Initiatives takes its value from a list with "Spring Drive"

  Scenario: Filters, ends with, and filter logic decide who matches
    Given I am logged in as the administrator
    And the plugin is turned on
    And a "Volunteer" called "Ada Kim" with the email "ada.kim@example.com"
    And a "Supporter" called "Ben Ode" with the email "ben.ode@example.org"
    When I open the plugin's screen "overview"
    And I add a People filter: "Type" "Equals" "Volunteer"
    Then the People filters say "1 person matches these filters now."
    When I add a People filter: "Email" "Ends with" "example.org"
    Then the People filters say "0 people match these filters now."
    When I set the People filter logic to "1 OR 2"
    Then the People filters say "2 people match these filters now."
    When I set the People filter logic to "1 AND NOT 2"
    Then the People filters say "1 person matches these filters now."

  Scenario: Filter logic that names a filter that isn't there
    Given I am logged in as the administrator
    And the plugin is turned on
    When I open the plugin's screen "overview"
    And I add a People filter: "Email" "Is not blank"
    And I set the People filter logic to "1 AND 3"
    Then the People filters say "People filter logic: there is no filter 3"

  Scenario: A filter with no value yet stops the sync and says why
    Given I am logged in as the administrator
    And the plugin is turned on
    When I open the plugin's screen "overview"
    And I add a People filter on "Type"
    Then the People filters say "Nothing is synced until this is fixed"
    And the People filters say '"Type" needs a value to compare with'
    And the Initiatives filters say "No Initiative filter is set"

  Scenario: Removing a filter numbers the rest again
    Given I am logged in as the administrator
    And the plugin is turned on
    When I open the plugin's screen "overview"
    And I add a People filter: "Email" "Is not blank"
    And I add a People filter: "Type" "Equals" "Volunteer"
    And I remove People filter 1
    Then the People filters have 1 rows
    And filter 1 on People takes its value from a list with "Volunteer"

  Scenario: The preview lists who the next run would sync, from both sides
    Given I am logged in as the administrator
    And the plugin is turned on
    And a "Volunteer" called "Ada Kim" with the email "ada.kim@example.com"
    And a "Volunteer" called "Cy Park" with the email "cy.park@example.net"
    And an Initiative called "Spring Drive" that is "Active"
    And an Initiative called "Old Gala" that is "Cancelled"
    And "Ada Kim" is "Registered" to "Spring Drive"
    And "Cy Park" is "Registered" to "Old Gala"
    When I open the plugin's screen "overview"
    And I add a People filter: "Type" "Equals" "Volunteer"
    And I add a Initiatives filter: "Status" "Not equal to" "Cancelled"
    Then the Preview says "1 of 1 person would be synced."
    And the Preview lists "Ada Kim" on "Spring Drive", synced "Yes"
    And the Preview doesn't list "Cy Park"

  Scenario: Picking another field starts its operator and value over
    Given I am logged in as the administrator
    And the plugin is turned on
    When I open the plugin's screen "overview"
    And I add a People filter: "Type" "Equals" "Volunteer"
    And I change People filter 1's field to "Email"
    Then filter 1 on People has the operator "Equals" and no value
    And filter 1 on People offers the operators "Equals, Not equal to, Contains, Starts with, Ends with, Is blank, Is not blank"

  Scenario: The preview waits until both sides' filters make sense
    Given I am logged in as the administrator
    And the plugin is turned on
    When I open the plugin's screen "overview"
    Then the Preview says "once both sides' filters are set and make sense"
    When I add a People filter: "Email" "Is not blank"
    Then the Preview says "once both sides' filters are set and make sense"
    When I add a Initiatives filter: "Status" "Not equal to" "Cancelled"
    Then the Preview says "No one matches both sides now, so the next run would sync no one."

  Scenario: The preview says why a member isn't synced
    Given I am logged in as the administrator
    And the plugin is turned on
    And a "Volunteer" called "Ada Kim" with the email "ada.kim@example.com"
    And a "Volunteer" called "Bo Lund" with a phone but no email
    And a "Volunteer" called "Cal Diaz" with the email "cal.diaz@example.com", marked Do Not Contact
    And a "Volunteer" called "Dee Moss" with the email "dee.moss@example.com"
    And an Initiative called "Spring Drive" that is "Active"
    And "Ada Kim" is "Registered" to "Spring Drive"
    And "Bo Lund" is "Registered" to "Spring Drive"
    And "Cal Diaz" is "Attended" to "Spring Drive"
    And "Dee Moss" is "Declined" to "Spring Drive"
    When I open the plugin's screen "overview"
    And I add a People filter: "Type" "Equals" "Volunteer"
    And I add a Initiatives filter: "Status" "Not equal to" "Cancelled"
    Then the Preview says "1 of 3 people would be synced."
    And the Preview lists "Ada Kim" on "Spring Drive", synced "Yes"
    And the Preview lists "Bo Lund" on "Spring Drive", synced "No: no email"
    And the Preview lists "Cal Diaz" on "Spring Drive", synced "No: Do Not Contact"
    And the Preview doesn't list "Dee Moss"
