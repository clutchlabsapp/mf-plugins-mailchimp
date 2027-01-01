// The "Brevo lists" screen. The daily job writes a report to the
// plugin's shared store; this page shows the last one it wrote.
import { store } from "mission-flow"
import { filterEditor } from "./filterEditor"

// The sync filters, built on this screen the way a view's filters are.
const editor = filterEditor("brevosync")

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
  // Set when the job didn't sync: whether the key is saved, and what is wrong
  // with the filters.
  keys?: boolean
  ranAt: string
  account: { name?: string }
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
        title: "Nothing was copied",
        text: `Hi ${who}, the last run copied nothing, because of the filters above: ${(report.problems || []).join(". ")}. Once they are fixed, run the job now under Setup › Scheduled jobs, or wait for the next run.`,
      },
    ]
  }

  if (!report || !report.ready) {
    return [
      {
        type: "alert",
        tone: "warning",
        title: "Nothing has been copied to Brevo yet",
        text: `Hi ${who}, the daily job needs a Brevo API key, and at least one People filter and one Initiative filter above, before it can do anything. Open the plugin's Connections under Setup › Plugins and save the key, add the filters, then run the job now under Setup › Scheduled jobs.`,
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
      text: `Hi ${who}, this is the run from ${report.ranAt}${account.name ? ` against the ${account.name} account` : ""}. Each Initiative the Initiative filters pick has a list of its own, named after it. The job adds members who are missing, takes off anyone MissionFlow marks "Do Not Contact", anyone who left the Initiative, and anyone outside the People filter, and ticks that box for anyone Brevo has blocked from email campaigns. People taken off for a reason you didn't expect are counted apart, so a surprising number is easy to spot. It never unticks the box: to bring someone back, unblock them in Brevo first. To sync now instead of waiting for the daily run, use Run now under Setup › Scheduled jobs.`,
    },
    {
      type: "stats",
      items: [
        { label: "Members reached", value: totals.members },
        { label: "Added to lists", value: totals.added },
        { label: "Off for \"Do Not Contact\"", value: totals.removed },
        { label: "Off for leaving", value: totals.left },
        { label: "Off for the People filter", value: totals.filtered },
        { label: "Marked \"Do Not Contact\"", value: totals.flagged },
        { label: "No email address", value: totals.noEmail },
      ],
    },
    {
      type: "table",
      empty: "No Initiatives to copy.",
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
        note: list.created ? `List made this run${list.note ? `. ${list.note}` : ""}` : list.note,
      })),
    },
    ...(problems.length
      ? [{ type: "alert", tone: "warning", title: "Something needs a look", text: problems.join(" ") }]
      : []),
  ]
}
