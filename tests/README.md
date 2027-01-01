# Testing Mailchimp Tags

These tests use the plugin in a real MissionFlow, through its screens, as staff
would. Each scenario gets a new MissionFlow of its own, so scenarios can't
affect each other.

No scenario calls Mailchimp. The tests never save its API key, so the job
makes no web requests at all, and nothing here depends on what is in someone's
account. What they check is what an administrator sees before the keys are
saved: the screen's warning, the job's log line, and the Connections panel
naming the service it needs keys for. They also check that the job leaves a
member's Do Not Contact box alone, that turning the plugin off takes its screen
and its scheduled job away, and that a volunteer is not offered the screen.

## Running the tests

You need [Docker](https://docs.docker.com/get-docker/), running, and Node.js 22
or newer. In this folder:

```sh
npm install
npx playwright install chromium   # the first time
npm test
```

The first run takes a few minutes, because it downloads MissionFlow and builds
a tool. Later runs take about half a minute.

To run some of the tests, give part of a scenario's name:

```sh
npm test -- -g "keys are saved"
```

When a scenario fails, `npx playwright show-report` shows a screenshot, each
step, and MissionFlow's own log.

## Choosing which MissionFlow to test with

The tests use `clutchlabsapp/mission-flow:latest`, the newest release. Docker
keeps the copy it downloaded first, so get the newest before you test:

```sh
docker pull clutchlabsapp/mission-flow:latest
```

To test with another, name its image:

```sh
MF_IMAGE=clutchlabsapp/mission-flow:v2026.12.24-rc10 npm test
```

It must be at least the `minMissionFlowVersion` in the plugin's manifest.

If you built the image yourself from a commit that isn't on GitHub, also set
`MF_COMMIT` to the nearest commit that is. The tool that installs the plugin is
built from it.

## What's in this folder

| File | What it does |
| --- | --- |
| `features/overview.feature` | The screen and Connections panel before the keys are saved, turning the plugin off, and a volunteer |
| `features/sync.feature` | The daily job with no keys or no usable filters: a log line for each, and nothing changes |
| `features/filters.feature` | Building the sync filters on the screen: fields from the object, operators and values that suit them, filter logic, the live count, the preview of who would be synced |
| `steps/mission-flow.ts` | What each sentence does. They suit any plugin |
| `steps/mailchimp.ts` | Sentences about this plugin's screen, records and volunteers |
| `steps/sync-filters.ts` | Sentences about the sync filters. The same in every mailing-list plugin |
| `harness/build-image.ts`, `Dockerfile` | Make a MissionFlow image with the plugin installed, turned off |
| `harness/fixtures.ts` | Starts a container from that image for each scenario, and removes it after |
| `harness/plugin.ts` | Reads the plugin's `id` and name from its manifest |
| `harness/authenticator.ts` | Makes the sign-in codes an administrator's phone would |

The tests use the same tools as MissionFlow's own:
[Playwright](https://playwright.dev) works the browser, and
[playwright-bdd](https://github.com/vitalets/playwright-bdd) reads the
sentences.

## Testing the parts that need Mailchimp

Saving keys asks for the administrator's password and a two-step code, and then
the plugin calls `verify.mailchimp()`, which asks Mailchimp whether the key
works. A test with a made-up key therefore fails at that call, not at the
button. To test a real sync you need a Mailchimp account of your own,
whose key you pass in by hand, and a list you don't mind the plugin changing.
That is a job for a person, not a test that runs in CI, so it isn't here.

What you can test without a key is the shape of the work: that the job gives up
quietly, that the screen warns instead of showing zeroes, and that the plugin
names the service it needs. Keep new scenarios inside those limits, or mark
them so they only run when you choose to point them at a real account.
