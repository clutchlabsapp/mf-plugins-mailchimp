import { records, store } from "mission-flow"
import {
  type Account,
  accountSummary,
  activeAccount,
  addToAudience,
  changeTag,
  createTag,
  listTags,
  tagMembers,
} from "./mailchimp"

// Mailchimp statuses that mean the person has stopped taking emails:
// they unsubscribed, their address bounced, or they were archived.
const OPT_OUT = ["unsubscribed", "cleaned", "archived"]

// Mailchimp takes up to 500 people in one call.
const BATCH = 500

type Person = {
  id: string
  data: { email?: string; firstName?: string; lastName?: string; doNotContact?: boolean }
}
type Entry = {
  name: string
  created: boolean
  members: number
  added: number
  removed: number
  left: number
  flagged: number
  noEmail: number
  note: string
}
// `removed` counts people taken off for "Do Not Contact"; `left` counts people
// taken off because they are no longer members. They are reported apart, so a
// big number in one is easy to tell from a big number in the other.

// Reads every page of a record search, not just the first 200.
function all(object: string, query: object = {}) {
  const found = []
  for (let page = 1; page <= 50; page += 1) {
    const result = records.find(object, { ...query, pageSize: 200, page })
    found.push(...result.records)
    if (result.records.length === 0 || found.length >= result.total) break
  }
  return found
}

function emailOf(person: Person) {
  return (person.data.email || "").trim().toLowerCase()
}

export function run() {
  const { account, both } = activeAccount()
  if (!account) {
    console.log("Mailchimp is not set up, so nothing was synced")
    store.set("lastRun", { ready: false, ranAt: new Date().toISOString() })
    return
  }
  store.set("lastRun", reconcile(account, both))
}

function reconcile(account: Account, both: boolean) {
  const summary = accountSummary(account)
  const initiatives = all("initiative", {}).filter((i) => i.data.status !== "cancelled")
  const people = all("person", {}) as Person[]
  const byPersonId = new Map(people.map((p) => [p.id, p]))
  const byEmail = new Map<string, Person>()
  for (const person of people) {
    if (emailOf(person)) byEmail.set(emailOf(person), person)
  }

  // Who belongs to which Initiative. A person who declined isn't a member.
  const memberIds = new Map<string, string[]>()
  for (const row of all("participation", {})) {
    if (row.data.status === "declined") continue
    const initiativeId = row.references.initiative && row.references.initiative.id
    const personId = row.references.person && row.references.person.id
    if (!initiativeId || !personId || !byPersonId.has(personId)) continue
    const ids = memberIds.get(initiativeId) || []
    if (!ids.includes(personId)) ids.push(personId)
    memberIds.set(initiativeId, ids)
  }

  const tags = listTags(account)
  const lists = []
  const problems: string[] = []
  if (both) {
    problems.push(`Keys are saved in both Mailchimp connections, so only "${account.connection}" was used. Remove the other.`)
  }
  const totals = { members: 0, added: 0, removed: 0, left: 0, flagged: 0, noEmail: 0 }
  for (const initiative of initiatives) {
    const entry = syncInitiative(account, tags, initiative, memberIds.get(initiative.id) || [], byPersonId, byEmail)
    lists.push(entry)
    console.log(
      `${entry.name}: ${entry.members} members, ${entry.added} added, ${entry.removed} marked off, ${entry.left} left the Initiative, ${entry.flagged} marked Do Not Contact`,
    )
    totals.members += entry.members
    totals.added += entry.added
    totals.removed += entry.removed
    totals.left += entry.left
    totals.flagged += entry.flagged
    totals.noEmail += entry.noEmail
    if (entry.note) problems.push(`${entry.name}: ${entry.note}`)
  }

  return {
    ready: true,
    ranAt: new Date().toISOString(),
    account: summary,
    totals,
    lists,
    problems,
  }
}

function syncInitiative(
  account: Account,
  tags: Map<string, number>,
  initiative: { id: string; data: { name: string } },
  ids: string[],
  byPersonId: Map<string, Person>,
  byEmail: Map<string, Person>,
): Entry {
  const entry: Entry = {
    name: initiative.data.name,
    created: false,
    members: 0,
    added: 0,
    removed: 0,
    left: 0,
    flagged: 0,
    noEmail: 0,
    note: "",
  }

  // One tag per Initiative, named after it. Made the first time it is needed.
  let tagId = tags.get(initiative.data.name) || null
  if (!tagId) {
    tagId = createTag(account, initiative.data.name)
    entry.created = true
    if (tagId) tags.set(initiative.data.name, tagId)
  }
  if (!tagId) {
    entry.note = "Mailchimp did not return a tag id"
    return entry
  }

  const on = tagMembers(account, tagId)
  const tagged = new Map<string, string>()
  for (const member of on.members) {
    if (member.email_address) tagged.set(member.email_address.toLowerCase(), member.status)
  }
  if (on.total > on.members.length) {
    note(entry, `Only the first ${on.members.length} of ${on.total} people with the tag were checked`)
  }

  // The members MissionFlow wants to reach, and the ones it has marked off.
  const wanted: { email: string; firstName: string; lastName: string }[] = []
  const blocked = new Set<string>()
  const memberEmails = new Set<string>()
  for (const personId of ids) {
    const person = byPersonId.get(personId)
    if (!person) continue
    const email = emailOf(person)
    if (!email) {
      entry.noEmail += 1
      continue
    }
    memberEmails.add(email)
    if (person.data.doNotContact) {
      blocked.add(email)
      continue
    }
    entry.members += 1
    if (!tagged.has(email)) {
      wanted.push({ email, firstName: person.data.firstName || "", lastName: person.data.lastName || "" })
    }
  }

  // Take off the tag anyone MissionFlow marks "Do Not Contact", and anyone
  // who left the Initiative. People who match no one in MissionFlow stay.
  const dropBlocked = Array.from(blocked).filter((email) => tagged.has(email))
  const dropLeft = Array.from(tagged.keys()).filter(
    (email) => !memberEmails.has(email) && byEmail.has(email),
  )

  // Mailchimp only tags people who are in the audience, so put the new
  // members in it first. Anyone already in it is left as they are.
  for (let start = 0; start < wanted.length; start += BATCH) {
    for (const problem of addToAudience(account, wanted.slice(start, start + BATCH))) note(entry, problem)
  }

  const add = wanted.map((one) => one.email)
  for (let start = 0; start < add.length; start += BATCH) {
    const result = changeTag(account, tagId, add.slice(start, start + BATCH), [])
    entry.added += result.added
    for (const problem of result.problems) note(entry, problem)
  }
  for (let start = 0; start < dropBlocked.length; start += BATCH) {
    const result = changeTag(account, tagId, [], dropBlocked.slice(start, start + BATCH))
    entry.removed += result.removed
    for (const problem of result.problems) note(entry, problem)
  }
  for (let start = 0; start < dropLeft.length; start += BATCH) {
    const result = changeTag(account, tagId, [], dropLeft.slice(start, start + BATCH))
    entry.left += result.removed
    for (const problem of result.problems) note(entry, problem)
  }

  // Someone with the tag who unsubscribed, bounced, or was archived gets
  // MissionFlow's "Do Not Contact" box ticked. The plugin never unticks it:
  // to bring someone back, resubscribe them in Mailchimp.
  for (const [email, status] of Array.from(tagged.entries())) {
    if (!OPT_OUT.includes(status)) continue
    const person = byEmail.get(email)
    if (!person || person.data.doNotContact) continue
    entry.flagged += 1
    records.update("person", person.id, { doNotContact: true })
  }

  return entry
}

// Anything that didn't go through is worth a line in the plugin's log, where
// an administrator can see it, and a note on the screen.
function note(entry: Entry, line: string) {
  entry.note = entry.note ? `${entry.note}. ${line}` : line
  console.log(`${entry.name}: ${line}`)
}
