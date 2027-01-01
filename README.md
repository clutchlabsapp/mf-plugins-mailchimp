# Mailchimp Sync for MissionFlow

Keeps one Mailchimp tag per Initiative in step with the people who belong to
it, and ticks MissionFlow's **Do Not Contact** box when Mailchimp has stopped
reaching someone. The plugin adds two hidden objects, where the filters on its screen keep
who and what is synced, and no fields. It works with the
built-in **People**, **Initiatives**, and **Participation**, and the built-in
**Do Not Contact** box on a person.

It does what the Constant Contact Lists plugin does, with one difference.
Constant Contact keeps many lists in one account, so that plugin makes a list
per Initiative. In Mailchimp the top level is the **audience**, and Mailchimp
asks you to keep just one: its free plan allows one, a person in two audiences
is billed twice, and an unsubscribe doesn't cross from one audience to another.
Inside an audience, people are grouped with **tags** (static segments in the
API), and a campaign can go to one tag. So this plugin uses one audience, and a
tag per Initiative.

| Part | Where | What it does |
| --- | --- | --- |
| Connection | `mission-flow-plugin.json` | A Mailchimp API key for `api.mailchimp.com`, and the audience to use. Every call goes through the connection, so the key never sits in the plugin's code |
| Logic | `logic/sync.ts`, `logic/mailchimp.ts` | Once a day: for each Initiative, find or make its tag, tag members who are missing, untag anyone marked **Do Not Contact** or who left, and tick the box for anyone Mailchimp shows as unsubscribed, cleaned, or archived |
| Filters | `logic/filterEditor.ts`, `logic/filters.ts`, `objects/` | At the top of the screen: filters on People and on Initiatives, built like a view's, with filter logic and a live count, and a preview of who would be synced. Nothing is synced until there is at least one of each |
| Screen | `logic/overview.ts` | **Mailchimp Sync**: the sync filters, then what the last run did, one row per Initiative, with people untagged for **Do Not Contact** counted apart from people untagged for leaving |
| Tests | `tests/` | Use the plugin in a real MissionFlow, as staff would. See [its README](tests/README.md) |

## Setting it up

1. Publish this folder as its own git repository, tag it `v1.0.0`, and install
   it in **Setup › Plugins** by the repository's address. Turn the plugin on.
2. In Mailchimp, make an API key (**Profile › Extras › API keys**), and find
   the Audience ID (**Audience › Settings › Audience name and defaults**).
3. On the plugin's row, open **Connections**, save the key, and type the
   Audience ID. Saving asks Mailchimp whose account the key belongs to and the
   audience's name, and the screen shows both, so you can see you're pointed at
   the right place.
4. Add at least one People filter and one Initiative filter at the top of
   the plugin's screen. See [Choosing who and what is synced](#choosing-who-and-what-is-synced).
5. Run the job now under **Setup › Scheduled jobs**, or wait for the daily run.

An administrator controls when the job runs, under **Setup › Scheduled
jobs**. It starts out daily at 02:00 in the organization's time zone.
**Schedule** changes that to any interval and start time, such as every day at
18:00 or every 6 hours. **Pause** stops it, and **Run now** syncs at once. The
plugin's screen can't start it, because MissionFlow doesn't let screens use
connections.

Until the key is saved, and the filters are set and make sense, the job makes
no calls at all. It writes a line in the plugin's log for each missing piece,
such as `Mailchimp is not set up, so nothing was synced` or
`No People filter is set, so nothing was synced`. The screen warns instead of
showing zeroes.

## Choosing who and what is synced

The top of the plugin's screen holds the filters, built the way a view's
filters are. There is a card for **People**, which narrows who is synced, and
one for **Initiatives**, which narrows which Initiatives get a tag. In each:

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
filter must match. The card counts how many records the filters pick now, as a
view's preview does, or says what needs fixing.

Beside the filters, **Preview** lists who the next run would sync, from both
sides together: people the People filters pick who are on an Initiative the
Initiative filters pick, and didn't decline it. Each row shows the person's
Initiatives, and **Synced** says **Yes**, or why not: **No: no email** or
**No: Do Not Contact**. It lists the first 50 by name, under a count of them
all, so you can check the filters do what you meant before a run.

For example, to sync volunteers with an email, to every Initiative that isn't
cancelled: People gets **Type Equals Volunteer** and **Email Is not blank**,
and Initiatives gets **Status Not equal to Cancelled**. To sync everyone, give
People a filter everyone meets, such as **Email Is not blank**.

- Nothing is synced until each side has at least one filter, and every filter
  and the logic make sense. The card says which filter needs a look.
- Only Initiatives the Initiative filters pick get a tag. Tags of other
  Initiatives are left as they are.
- A person is a member of an Initiative only if they are on it and match the
  People filters. Anyone else with its tag who is in MissionFlow is taken off:
  people who left are counted as **Off for leaving**, and people outside the
  People filters as **Off for the People filter**, so a filter that takes off
  more people than you meant is easy to spot.
- Formula fields aren't offered, because MissionFlow doesn't tell a plugin
  whether a formula works out a number, a date or text. Encrypted fields can't
  be filtered. A lookup's list offers its first 200 records by name.
- **Ends with** isn't one of MissionFlow's view filters, so the plugin checks
  it itself. A side that uses it reads every record of that object.
- The filters are kept in two objects of the plugin's own, **Sync filter** and
  **Sync filter logic**. They are hidden from the menu, so the screen is where
  they're changed.

## What the job does, one Initiative at a time

- The tag is named after the Initiative and made the first time it is needed.
  Nothing is stored in MissionFlow about Mailchimp, so a renamed Initiative
  means a second tag under the new name.
- Members are the people whose Participation puts them on the Initiative. A
  person who declined isn't a member. A member with no email is skipped and
  counted, and the screen shows how many.
- Mailchimp only tags people who are in the audience. A member who isn't in it
  yet is added as subscribed, with their first and last name, then tagged.
  Anyone already in the audience is left as they are, so someone who
  unsubscribed stays unsubscribed.
- Anyone marked **Do Not Contact** is untagged, as is anyone with the tag who
  is no longer a member of that Initiative. People who match nobody in
  MissionFlow keep the tag, so a tag can hold people you added by hand. The
  screen counts the two reasons apart.
- Anyone with the tag whose Mailchimp status is unsubscribed, cleaned (their
  address bounced), or archived gets **Do Not Contact** ticked in MissionFlow.

Each run writes a line per Initiative to the plugin's log, with the counts, and
a line for anything Mailchimp refused. The screen repeats the trouble under
"Something needs a look".

## What it doesn't do

- It never unticks **Do Not Contact**. To bring someone back, resubscribe them
  in Mailchimp, then untick the box in MissionFlow.
- It sends no emails, and changes nothing in Mailchimp beyond tags and the
  audience members it adds.
- It never takes anyone out of the audience. Untagging leaves them in it.
- People added this run are checked on the next one.
- It checks the first 1,000 people with a tag, and a tag with more gets a note
  saying how many were missed. It reads the first 1,000 tags in the audience.

## Limits worth knowing

| Limit | Where it comes from | What the plugin does |
| --- | --- | --- |
| A scheduled run has 30 seconds | MissionFlow | One call for all tags, and one read per Initiative, instead of one call per person |
| 200 records per page | MissionFlow | Reads every page of Initiatives, people, and Participation |
| 500 people per call | Mailchimp | Adds and tags in batches of 500 |
| 1,000 results per page | Mailchimp | Reads one page of 1,000 per tag |

## Publishing this folder

Plugins are separate git repositories, installed by address and version tag.
From this folder:

```sh
git tag v1.0.0
git push origin v1.0.0
```

MissionFlow compiles the plugin's code when it checks out a release, so a tag
that doesn't build can't be installed. See the
[plugins documentation](https://github.com/clutchlabsapp/mission-flow/blob/main/docs/admin/plugins.md)
for every manifest key, the logic kit, and the limits.
