# Brevo Lists: a sample MissionFlow plugin

Keeps one Brevo list per Initiative in step with the people who belong to it,
and ticks MissionFlow's **Do Not Contact** box when Brevo has blocked someone
from email campaigns. The plugin adds one object, **Sync filters**, where an administrator says
who and what is copied, and no fields. It works with the built-in **People**, **Initiatives**, and **Participation**, and the
built-in **Do Not Contact** box on a person.

It does what the Constant Contact Lists plugin does, the same way. Brevo, like
Constant Contact, keeps many lists in one account, and a contact can be on
several, so each Initiative gets a list of its own.

| Part | Where | What it does |
| --- | --- | --- |
| Connection | `mission-flow-plugin.json` | One API key for `api.brevo.com`, sent in Brevo's `api-key` header, and an optional folder for new lists. Every call goes through the connection, so the key never sits in the plugin's code |
| Logic | `logic/sync.ts`, `logic/brevo.ts` | Once a day, or when an administrator runs it: for each Initiative, find or make its list, add members who are missing, take off anyone marked **Do Not Contact** or who left, and tick the box for anyone Brevo has blocked |
| Filters | `objects/syncFilter.json`, `logic/filters.ts` | **Sync filters**: conditions on People and on Initiatives, with the comparisons a view uses. Nothing is copied until there is at least one of each |
| Screen | `logic/overview.ts` | **Brevo lists**: what the last run did, one row per Initiative, with people taken off for **Do Not Contact** counted apart from people taken off for leaving |
| Tests | `tests/` | Use the plugin in a real MissionFlow, as staff would. See [its README](tests/README.md) |

## Setting it up

1. Publish this folder as its own git repository, tag it `v1.0.0`, and install
   it in **Setup › Plugins** by the repository's address. Turn the plugin on.
2. In Brevo, make an API key (**SMTP & API › API keys**).
3. On the plugin's row, open **Connections** and save the key. Brevo puts
   every list in a folder: type a folder's ID to use it, or leave the box blank
   to use the first folder in the account. Saving the key asks Brevo whose
   account it belongs to, and the screen shows that account's name.
4. Add at least one People filter and one Initiative filter under
   **Sync filters**. See [Choosing who and what is copied](#choosing-who-and-what-is-copied).
5. Run the job now under **Setup › Scheduled jobs**, or wait for the daily run.

An administrator controls when the job runs, under **Setup › Scheduled
jobs**. It starts out daily at 02:00 in the organization's time zone.
**Schedule** changes that to any interval and start time, such as every day at
18:00 or every 6 hours. **Pause** stops it, and **Run now** syncs at once. The
plugin's screen can't start it, because MissionFlow doesn't let screens use
connections.

Until the key is saved, and the filters are set and make sense, the job makes
no calls at all. It writes a line in the plugin's log for each missing piece,
such as `Brevo is not set up, so nothing was synced` or
`No People filter is set, so nothing was synced`. The screen warns instead of
showing zeroes.

## Choosing who and what is copied

Each **Sync filter** record is one condition:

| Box | What goes in it |
| --- | --- |
| Applies to | **People** narrows who is copied. **Initiatives** narrows which Initiatives get a list |
| Field | The field's label or API name, as on the record, such as `Email`, or `Type` for a person's type |
| Operator | The same comparisons a view's filters use: Equals, Contains, Is not blank, Is in the last … days, and the rest |
| Value | What to compare with. For a picklist, its label, such as `Volunteer`. For a checkbox, `true` or `false`. For Includes, values separated by commas. For the last or next … days, a number. Blank where the operator needs none |

Conditions on the same thing all have to match. For example, to copy
volunteers with an email, to every Initiative that isn't cancelled:

| Applies to | Field | Operator | Value |
| --- | --- | --- | --- |
| People | Type | Equals | Volunteer |
| People | Email | Is not blank | |
| Initiatives | Status | Not equal to | Cancelled |

To copy everyone, give People a condition everyone meets, such as
**Email Is not blank**.

- Only Initiatives the Initiative filters pick get a list. Lists of other
  Initiatives are left as they are.
- A person is a member of an Initiative only if they are on it and match the
  People filters. Anyone else on its list who is in MissionFlow is taken off:
  people who left are counted as **Off for leaving**, and people outside the
  People filters as **Off for the People filter**, so a filter that takes off
  more people than you meant is easy to spot.
- If any filter can't be used, such as one naming a field that isn't there or
  comparing a field that isn't a date with today, the job copies nothing and
  says which filter, rather than copying with the rest.

## What the job does, one Initiative at a time

- The list is named after the Initiative and made the first time it is needed.
  Nothing is stored in MissionFlow about Brevo, so a renamed Initiative means a
  second list under the new name.
- Members are the people whose Participation puts them on the Initiative. A
  person who declined isn't a member. A member with no email is skipped and
  counted, and the screen shows how many.
- Members who aren't on the list are added. An import makes the contact, with
  their first and last name, when Brevo has never heard of that email address.
  Contacts Brevo already has are put on the list as they are, so a blocked
  contact stays blocked.
- Anyone marked **Do Not Contact** is taken off the list, as is anyone on the
  list who is no longer a member of that Initiative. Contacts that match nobody
  in MissionFlow are left alone, so a list can hold people you added by hand.
  The screen counts the two reasons apart.
- Anyone on the list whom Brevo has blocked from email campaigns
  (`emailBlacklisted`: they unsubscribed, or someone blocked them) gets
  **Do Not Contact** ticked in MissionFlow.

Each run writes a line per Initiative to the plugin's log, with the counts, and
a line for anything that didn't finish. The screen repeats the trouble under
"Something needs a look".

## What it doesn't do

- It never unticks **Do Not Contact**. To bring someone back, unblock them in
  Brevo, then untick the box in MissionFlow.
- It sends no emails, and changes nothing in Brevo beyond list membership and
  the contacts it creates.
- Someone who unsubscribed from one list only, rather than from all
  campaigns, isn't marked **Do Not Contact**. Brevo still lets other lists
  reach them.
- A contact deleted in Brevo leaves its lists, so the plugin can't see it. On
  the next run it is added again.
- People added this run are checked on the next one. A brand-new contact may
  take a few minutes to appear, because Brevo imports in the background.
- It checks the first 500 contacts on a list, and the first 1,000 lists in the
  account. A bigger list gets a note saying how many were missed.

## Limits worth knowing

| Limit | Where it comes from | What the plugin does |
| --- | --- | --- |
| A scheduled run has 30 seconds | MissionFlow | One list read per Initiative, instead of one call per person |
| 200 records per page | MissionFlow | Reads every page of Initiatives, people, and Participation |
| 50 lists, 500 contacts per page | Brevo | Reads up to 20 pages of lists, and one page of contacts per list |
| Batch size | Brevo gives none for list changes | Adds and removes in batches of 150 |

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
