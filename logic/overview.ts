// The "Mailchimp Sync" screen. The daily job writes a report to the
// plugin's shared store; this page shows the last one it wrote.
import { store } from "mission-flow"
import { filterEditor } from "./filterEditor"

// The sync filters, built on this screen the way a view's filters are.
const editor = filterEditor("mcsync")

interface List {
  name: string
  created: boolean
  members: number
  added: number
  removed: number
  left: number
  filtered: number
  flagged: number
  noEmail: number
  note: string
}

interface Report {
  ready: boolean
  // Set when the job didn't sync: whether a key is saved, and what is wrong
  // with the filters.
  keys?: boolean
  ranAt: string
  account: { name?: string; audience?: string }
  totals: { members: number; added: number; removed: number; left: number; filtered: number; flagged: number; noEmail: number }
  lists: List[]
  problems: string[]
}

export const overview = {
  // The filters come first, then what the last run did.
  render(state: unknown, context: { user: { name: string } }) {
    return [...editor.pieces(), { type: "heading", level: 2, text: "The last run" }, ...lastRun(context)]
  },
  ...editor.handlers,
}

function lastRun(context: { user: { name: string } }) {
  const report = store.getShared("lastRun") as Report | null
  const who = context.user.name || "there"

  if (report && !report.ready && report.keys) {
    return [
      {
        type: "alert",
        tone: "warning",
        title: "Nothing was synced",
        text: `Hi ${who}, the last run synced nothing, because of the filters above: ${(report.problems || []).join(". ")}. Once they are fixed, run the job now under Setup › Scheduled jobs, or wait for the next run.`,
      },
    ]
  }

  if (!report || !report.ready) {
    return [
      {
        type: "alert",
        tone: "warning",
        title: "Nothing has been synced to Mailchimp yet",
        text: `Hi ${who}, the daily job needs a Mailchimp API key, and at least one People filter and one Initiative filter above, before it can do anything. Open the plugin's Connections under Setup › Plugins and save the key and the Audience ID, then run the job now under Setup › Scheduled jobs.`,
      },
    ]
  }

  const totals = report.totals
  const account = report.account || {}
  const problems = report.problems || []

  return [
    {
      type: "text",
      tone: "muted",
      text: `Hi ${who}, this is the run from ${report.ranAt}${account.name ? ` against the ${account.name} account` : ""}${account.audience ? `, audience "${account.audience}"` : ""}. Each Initiative the Initiative filters pick has a tag of its own, named after it. The job tags members who are missing, untags anyone MissionFlow marks "Do Not Contact", anyone who left the Initiative, and anyone outside the People filter, and ticks that box for anyone Mailchimp shows as unsubscribed, cleaned, or archived. People untagged for a reason you didn't expect are counted apart, so a surprising number is easy to spot. It never unticks the box: to bring someone back, resubscribe them in Mailchimp first.`,
    },
    {
      type: "stats",
      items: [
        { label: "Members reached", value: totals.members },
        { label: "Tagged", value: totals.added },
        { label: "Off for \"Do Not Contact\"", value: totals.removed },
        { label: "Off for leaving", value: totals.left },
        { label: "Off for the People filter", value: totals.filtered },
        { label: "Marked \"Do Not Contact\"", value: totals.flagged },
        { label: "No email address", value: totals.noEmail },
      ],
    },
    {
      type: "table",
      empty: "No Initiatives to sync.",
      columns: [
        { key: "name", label: "Initiative" },
        { key: "members", label: "Members" },
        { key: "added", label: "Added" },
        { key: "removed", label: "Off for \"Do Not Contact\"" },
        { key: "left", label: "Off for leaving" },
        { key: "filtered", label: "Off for the People filter" },
        { key: "flagged", label: "Marked off" },
        { key: "note", label: "Note" },
      ],
      rows: (report.lists || []).map((list) => ({
        name: list.name,
        members: list.members,
        added: list.added,
        removed: list.removed,
        left: list.left,
        filtered: list.filtered,
        flagged: list.flagged,
        note: list.created ? `Tag made this run${list.note ? `. ${list.note}` : ""}` : list.note,
      })),
    },
    ...(problems.length
      ? [{ type: "alert", tone: "warning", title: "Something needs a look", text: problems.join(" ") }]
      : []),
  ]
}
