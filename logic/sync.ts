import { connections, records, store } from "mission-flow"
import { type Filters, loadFilters } from "./filters"
import {
  BATCH,
  type Contact,
  accountSummary,
  addToList,
  createList,
  folderFor,
  importContacts,
  listMembers,
  listsByName,
  removeFromList,
} from "./brevo"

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
  filtered: number
  flagged: number
  noEmail: number
  note: string
}
// `removed` counts people taken off for "Do Not Contact"; `left` counts people
// taken off because they are no longer members; `filtered` counts people taken
// off because they no longer match the People filter. They are reported apart,
// so a big number in one is easy to tell from a big number in another.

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

// The plugin's own object, where an administrator keeps the sync filters.
const FILTERS = "brevosync__syncFilter"

export function run() {
  // Nothing is synced until the key is saved and the filters say who and
  // what. Each missing piece gets a line in the log, and the screen lists them.
  const ready = connections.get("brevo").ready
  const filters = loadFilters(FILTERS)
  if (!ready) console.log("Brevo is not set up, so nothing was synced")
  for (const problem of filters.problems) console.log(`${problem}, so nothing was synced`)
  if (!ready || filters.problems.length) {
    store.set("lastRun", { ready: false, keys: ready, ranAt: new Date().toISOString(), problems: filters.problems })
    return
  }
  store.set("lastRun", reconcile(filters))
}

function reconcile(filters: Filters) {
  const account = accountSummary()
  const initiatives = all("initiative", { filters: filters.initiative })
  const people = all("person", {}) as Person[]
  // People who match the People filter. Everyone else is taken off every list
  // they are on, as if they had left the Initiative.
  const matching = new Set(all("person", { filters: filters.person }).map((p) => p.id))
  const outside = new Set<string>()
  for (const person of people) {
    if (!matching.has(person.id) && emailOf(person)) outside.add(emailOf(person))
  }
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
    if (!initiativeId || !personId || !matching.has(personId)) continue
    const ids = memberIds.get(initiativeId) || []
    if (!ids.includes(personId)) ids.push(personId)
    memberIds.set(initiativeId, ids)
  }

  const lists = listsByName()
  const folder = { id: null as number | null, looked: false }
  const entries = []
  const problems: string[] = []
  const totals = { members: 0, added: 0, removed: 0, left: 0, filtered: 0, flagged: 0, noEmail: 0 }
  for (const initiative of initiatives) {
    const entry = syncInitiative(lists, folder, initiative, memberIds.get(initiative.id) || [], byPersonId, byEmail, outside)
    entries.push(entry)
    console.log(
      `${entry.name}: ${entry.members} members, ${entry.added} added, ${entry.removed} marked off, ${entry.left} left the Initiative, ${entry.filtered} outside the People filter, ${entry.flagged} marked Do Not Contact`,
    )
    totals.members += entry.members
    totals.added += entry.added
    totals.removed += entry.removed
    totals.left += entry.left
    totals.filtered += entry.filtered
    totals.flagged += entry.flagged
    totals.noEmail += entry.noEmail
    if (entry.note) problems.push(`${entry.name}: ${entry.note}`)
  }

  return {
    ready: true,
    ranAt: new Date().toISOString(),
    account,
    totals,
    lists: entries,
    problems,
  }
}

function syncInitiative(
  lists: Map<string, number>,
  folder: { id: number | null; looked: boolean },
  initiative: { id: string; data: { name: string } },
  ids: string[],
  byPersonId: Map<string, Person>,
  byEmail: Map<string, Person>,
  outside: Set<string>,
): Entry {
  const entry: Entry = {
    name: initiative.data.name,
    created: false,
    members: 0,
    added: 0,
    removed: 0,
    left: 0,
    filtered: 0,
    flagged: 0,
    noEmail: 0,
    note: "",
  }

  // One list per Initiative, named after it. Made the first time it is
  // needed, in the folder the administrator chose, or the first folder.
  let listId = lists.get(initiative.data.name) || null
  if (!listId) {
    if (!folder.looked) {
      folder.id = folderFor()
      folder.looked = true
    }
    if (!folder.id) {
      note(entry, "Brevo has no folder to make the list in. Make a folder in Brevo, or type its ID in the connection")
      return entry
    }
    listId = createList(initiative.data.name, folder.id)
    entry.created = true
    if (listId) lists.set(initiative.data.name, listId)
  }
  if (!listId) {
    note(entry, "Brevo did not return a list id")
    return entry
  }

  const on = listMembers(listId)
  const contacts = new Map<string, Contact>()
  for (const contact of on.contacts) {
    if (contact.email) contacts.set(contact.email.toLowerCase(), contact)
  }
  if (on.total > on.contacts.length) {
    note(entry, `Only the first ${on.contacts.length} of ${on.total} contacts on the list were checked`)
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
    if (!contacts.has(email)) {
      wanted.push({ email, firstName: person.data.firstName || "", lastName: person.data.lastName || "" })
    }
  }

  // Add the members who aren't on the list yet. The import makes contacts
  // Brevo has never heard of and puts them on the list; the second call puts
  // contacts Brevo already has on it.
  for (let start = 0; start < wanted.length; start += BATCH) {
    const batch = wanted.slice(start, start + BATCH)
    importContacts(listId, batch)
    addToList(listId, batch.map((one) => one.email))
    entry.added += batch.length
  }

  // Take off the list anyone MissionFlow marks "Do Not Contact", anyone who
  // left the Initiative, and anyone outside the People filter. Contacts that
  // match no one in MissionFlow stay.
  const dropBlocked = Array.from(blocked).filter((email) => contacts.has(email))
  const others = Array.from(contacts.keys()).filter((email) => !memberEmails.has(email) && byEmail.has(email))
  const dropLeft = others.filter((email) => !outside.has(email))
  const dropFiltered = others.filter((email) => outside.has(email))
  for (let start = 0; start < dropBlocked.length; start += BATCH) {
    const result = removeFromList(listId, dropBlocked.slice(start, start + BATCH))
    entry.removed += result.success.length
    if (result.failure.length) note(entry, `Brevo couldn't take ${result.failure.length} people off the list`)
  }
  for (let start = 0; start < dropLeft.length; start += BATCH) {
    const result = removeFromList(listId, dropLeft.slice(start, start + BATCH))
    entry.left += result.success.length
    if (result.failure.length) note(entry, `Brevo couldn't take ${result.failure.length} people off the list`)
  }
  for (let start = 0; start < dropFiltered.length; start += BATCH) {
    const result = removeFromList(listId, dropFiltered.slice(start, start + BATCH))
    entry.filtered += result.success.length
    if (result.failure.length) note(entry, `Brevo couldn't take ${result.failure.length} people off the list`)
  }

  // A contact Brevo has blocked from email campaigns, because they
  // unsubscribed or an administrator blocked them, gets MissionFlow's
  // "Do Not Contact" box ticked. The plugin never unticks it: to bring
  // someone back, unblock them in Brevo.
  for (const [email, contact] of Array.from(contacts.entries())) {
    if (!contact.emailBlacklisted) continue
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
