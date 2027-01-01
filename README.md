# Mailchimp Sync

Keeps one Mailchimp tag per Initiative in step with the people who belong to
it, and ticks the **Do Not Contact** box on a person when Mailchimp has stopped
reaching them. Filters on the plugin's screen say who and which Initiatives
are synced, and a preview shows who that is before a run.

## Why tags

Mailchimp keeps people in an **audience**, and asks you to keep just one: its
free plan allows one, a person in two audiences is billed twice, and an
unsubscribe doesn't cross from one audience to another. Inside an audience,
people are grouped with **tags**, and a campaign can go to one tag. So the
plugin uses one audience, and a tag per Initiative.

## Setting it up

1. Turn the plugin on under **Setup › Plugins**.
2. In Mailchimp, make an API key (**Profile › Extras › API keys**), and find
   your Audience ID (**Audience › Settings › Audience name and defaults**).
3. On the plugin's row, open **Connections**, save the key, and type the
   Audience ID. The screen then shows the Mailchimp account and the audience's
   name, so you can check they're the right ones.
4. Open the plugin's screen, **Mailchimp Sync**, and add at least one People
   filter and one Initiative filter. See
   [Choosing who and what is synced](#choosing-who-and-what-is-synced).
5. Check the **Preview**, then run the sync now or wait for its daily run. See
   [When it runs](#when-it-runs).

## Choosing who and what is synced

The plugin's screen holds the filters, built the way a view's filters are.
There is a card for **People**, which narrows who is synced, and one for
**Initiatives**, which narrows which Initiatives get a tag. In each:

1. Click **Add a filter**. The row is numbered, like a view's filters.
2. Pick the **Field**. The list is the object's own fields, custom fields
   included, so a field added in the Object Manager shows up at once.
3. Pick the **Operator**. It offers what suits the field:

   | Field | Operators |
   | --- | --- |
   | Text, email, phone, web address | Equals, Not equal to, Contains, Starts with, Ends with, Is blank, Is not blank |
   | Picklist | Equals, Not equal to, Is blank, Is not blank |
   | Multi-select picklist | Includes, Is blank, Is not blank |
   | Checkbox | Is checked or not checked |
   | Number, currency, percent, roll-up | Equals, Not equal to, Less than, At most, Greater than, At least, Is blank, Is not blank |
   | Date | On, Before, After, On or before, On or after, Is today, this week, month or year, Is in the last or next … days, Is before or after today, Is blank, Is not blank |
   | Date and time | The same, without On, On or before and On or after |
   | Lookup | Is, Is not, Is blank, Is not blank |

4. Give the **Value**, in a box that suits the field: a list of its choices for
   a picklist or a checkbox, a list of records for a lookup, a date for a date,
   a number of days for "in the last … days".

Each change is saved as it's made. Tick **Remove** to take a filter away, and
the rest are numbered again. Under the filters, **Filter logic** says how they
combine, as in a view: `1 AND (2 OR 3)`, with `NOT` too. Left blank, every
filter must match. Each card counts how many records its filters pick now, or
says what needs fixing.

### The preview

Beside the filters, **Preview** lists who the next run would sync, from both
sides together: people the People filters pick who are on an Initiative the
Initiative filters pick, and didn't decline it. Each row shows the person's
Initiatives, and **Synced** says **Yes**, or why not: **No: no email** or
**No: Do Not Contact**. It lists the first 50 by name, under a count of them
all, so you can check the filters do what you meant before a run.

### An example

To sync volunteers with an email to every Initiative that isn't cancelled,
give People **Type Equals Volunteer** and **Email Is not blank**, and give
Initiatives **Status Not equal to Cancelled**. To sync everyone, give People a
filter everyone meets, such as **Email Is not blank**.

### Good to know

- Nothing is synced until each side has at least one filter, and every filter
  and the logic make sense. The card says which filter needs a look.
- Only Initiatives the Initiative filters pick get a tag. Tags of other
  Initiatives are left as they are.
- A person counts as a member of an Initiative only if they are on it and
  match the People filters. Anyone else with its tag who is in MissionFlow
  is untagged. The screen counts people who left the Initiative as **Off for
  leaving**, and people outside the People filters as **Off for the People
  filter**, so a filter that untags more people than you meant is easy to
  spot.
- Formula fields and encrypted fields can't be used in a filter. A lookup's
  list offers its first 200 records by name.
- **Ends with** takes longer than the other operators on a large database,
  because the plugin checks every record itself.
- The filters can only be changed on the plugin's screen.

## When it runs

The sync runs daily at 02:00 in your organization's time zone. To change that,
open **Setup › Scheduled jobs** and find the plugin's job. **Schedule** sets any
interval and start time, such as every day at 18:00 or every 6 hours.
**Pause** stops it, and **Run now** syncs at once.

Until the key is saved, and the filters are set and make sense, a run changes
nothing in Mailchimp or in MissionFlow. The screen says what's missing, and the
plugin's log has a line for each, such as `Mailchimp is not set up, so nothing
was synced` or `No People filter is set, so nothing was synced`.

## What a run does, one Initiative at a time

- The tag is named after the Initiative, and made the first time it's needed.
  Renaming an Initiative makes a second tag under the new name.
- Members are the people whose Participation puts them on the Initiative. A
  person who declined isn't a member. A member with no email is skipped, and
  the screen counts them.
- Mailchimp only tags people who are in the audience. A member who isn't in it
  yet is added as subscribed, with their first and last name, then tagged.
  Anyone already in the audience is left as they are, so someone who
  unsubscribed stays unsubscribed.
- Anyone marked **Do Not Contact** is untagged, as is anyone who is no longer a
  member of that Initiative. People who aren't in MissionFlow keep the tag, so
  a tag can hold people you added by hand.
- Anyone with the tag whom Mailchimp shows as unsubscribed, cleaned (their
  address bounced), or archived gets **Do Not Contact** ticked in MissionFlow.

After each run the screen shows what happened, one row per Initiative, and
lists anything Mailchimp refused under **Something needs a look**.

## What it doesn't do

- It never unticks **Do Not Contact**. To bring someone back, resubscribe them
  in Mailchimp, then untick the box in MissionFlow.
- It sends no emails, and changes nothing in Mailchimp beyond tags and the
  audience members it adds.
- It never takes anyone out of the audience. Untagging leaves them in it.
- People added in a run are checked for unsubscribes on the next one.
- It checks the first 1,000 people with each tag, and the first 1,000 tags in
  the audience. A bigger tag gets a note saying how many were missed.
