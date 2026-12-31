# Mailchimp Tags: a sample MissionFlow plugin

Keeps one Mailchimp tag per Initiative in step with the people who belong to
it, and ticks MissionFlow's **Do Not Contact** box when Mailchimp has stopped
reaching someone. The plugin adds one object, **Sync filters**, where an administrator says
who and what is copied, and no fields. It works with the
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
| Connections | `mission-flow-plugin.json` | A Mailchimp API key, its data center, and the audience to use. Every call goes through the connection, so the key never sits in the plugin's code |
| Logic | `logic/sync.ts`, `logic/mailchimp.ts` | Once a day: for each Initiative, find or make its tag, tag members who are missing, untag anyone marked **Do Not Contact** or who left, and tick the box for anyone Mailchimp shows as unsubscribed, cleaned, or archived |
| Filters | `objects/syncFilter.json`, `logic/filters.ts` | **Sync filters**: conditions on People and on Initiatives, with the comparisons a view uses. Nothing is copied until there is at least one of each |
| Screen | `logic/overview.ts` | **Mailchimp tags**: what the last run did, one row per Initiative, with people untagged for **Do Not Contact** counted apart from people untagged for leaving |
| Tests | `tests/` | Use the plugin in a real MissionFlow, as staff would. See [its README](tests/README.md) |

## Why there are two connections

Mailchimp's address depends on the account's data center, the part of the API
key after the dash: a key ending `-us6` is answered at `us6.api.mailchimp.com`.
A MissionFlow connection lists the exact hosts its keys may go to, at most 10,
with no wildcards. So the plugin has two:

- **Mailchimp (data centers us1 to us10)**, id `mc_a`
- **Mailchimp (data centers us11 to us20)**, id `mc_b`

Save the key in the one that covers your key's ending, and leave the other
empty. If both have keys, the job uses `mc_a` and the screen says so.

A key from a data center past us20 fits neither. Add a third connection like
the others, or, if MissionFlow comes to allow wildcard hosts such as
`*.api.mailchimp.com`, replace the two with one.

## Setting it up

1. Publish this folder as its own git repository, tag it `v1.0.0`, and install
   it in **Setup › Plugins** by the repository's address. Turn the plugin on.
2. In Mailchimp, make an API key (**Profile › Extras › API keys**), and find
   the Audience ID (**Audience › Settings › Audience name and defaults**).
3. On the plugin's row, open **Connections**. In the connection that covers
   your key's data center, save the key, pick the data center, and type the
   Audience ID. Saving asks Mailchimp whose account the key belongs to and the
   audience's name, and the screen shows both, so you can see you're pointed at
   the right place.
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
such as `Mailchimp is not set up, so nothing was synced` or
`No People filter is set, so nothing was synced`. The screen warns instead of
showing zeroes.

## Choosing who and what is copied

Each **Sync filter** record is one condition:

| Box | What goes in it |
| --- | --- |
| Applies to | **People** narrows who is copied. **Initiatives** narrows which Initiatives get a tag |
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

- Only Initiatives the Initiative filters pick get a tag. Tags of other
  Initiatives are left as they are.
- A person is a member of an Initiative only if they are on it and match the
  People filters. Anyone else with its tag who is in MissionFlow is untagged:
  people who left are counted as **Off for leaving**, and people outside the
  People filters as **Off for the People filter**, so a filter that takes off
  more people than you meant is easy to spot.
- If any filter can't be used, such as one naming a field that isn't there or
  comparing a field that isn't a date with today, the job copies nothing and
  says which filter, rather than copying with the rest.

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
| 10 hosts per connection | MissionFlow | Two connections, for us1 to us20 |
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
