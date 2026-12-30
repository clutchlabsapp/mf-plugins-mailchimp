import { connections, http } from "mission-flow"

const API = "https://api.brevo.com/v3"

// How many email addresses go in one call. Brevo's reference gives no limit
// for adding people to a list or taking them off, so this keeps calls small.
export const BATCH = 150

// Every call goes through the "brevo" connection, so MissionFlow adds the key
// in the api-key header and the address may only be api.brevo.com. Each call
// waits for its answer.
function call(path: string, method: "GET" | "POST" = "GET", body?: object) {
  const response = http.fetch(API + path, {
    connection: "brevo",
    method,
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!response.ok) {
    const detail = typeof response.body === "string" ? response.body.slice(0, 200) : ""
    throw new Error(`Brevo ${method} ${path} failed (${response.status}): ${detail}`)
  }
  return typeof response.body === "string" && response.body.trim() ? response.json() : {}
}

// Whose account the saved key belongs to. Used to check the key when an
// administrator saves it, and shown on the screen.
export function accountSummary() {
  const body = call("/account")
  return {
    id: String(body.organization_id || body.email || ""),
    name: body.companyName || body.email || "",
  }
}

// The folder new lists go in: the one the administrator typed, or else the
// first folder in the account. Brevo puts every list in a folder.
export function folderFor(): number | null {
  const typed = (connections.get("brevo").settings.folderId || "").trim()
  if (typed) return Number(typed) || null
  const body = call("/contacts/folders?limit=50&offset=0&sort=asc")
  const first = (body.folders || [])[0]
  return first ? first.id : null
}

// Every list in the account, by name. Brevo allows two lists with the same
// name, so the first match is used. Pages hold 50, and 20 pages are read.
export function listsByName() {
  const lists = new Map<string, number>()
  for (let offset = 0; offset < 1000; offset += 50) {
    const body = call(`/contacts/lists?limit=50&offset=${offset}&sort=asc`)
    const page = body.lists || []
    for (const list of page) {
      if (!lists.has(list.name)) lists.set(list.name, list.id)
    }
    if (page.length < 50) break
  }
  return lists
}

// A list that isn't there yet, made in the folder.
export function createList(name: string, folderId: number): number | null {
  const body = call("/contacts/lists", "POST", { name, folderId })
  return body.id || null
}

export type Contact = { email?: string; emailBlacklisted?: boolean }

// The contacts on one list. One page holds up to 500, which is more than a
// list usually has.
export function listMembers(listId: number) {
  const body = call(`/contacts/lists/${listId}/contacts?limit=500&offset=0`)
  return {
    contacts: (body.contacts || []) as Contact[],
    total: body.count || 0,
  }
}

// Creates any contacts Brevo doesn't have, and puts them on the list. This
// is a background process in Brevo, so new contacts show up a little later.
// Contacts Brevo already has are left as they are, so a blocked contact
// stays blocked.
export function importContacts(listId: number, people: { email: string; firstName: string; lastName: string }[]) {
  call("/contacts/import", "POST", {
    listIds: [listId],
    updateExistingContacts: false,
    disableNotification: true,
    jsonBody: people.map((p) => ({
      email: p.email,
      attributes: { FIRSTNAME: p.firstName, LASTNAME: p.lastName },
    })),
  })
}

// Puts contacts Brevo already has on the list. Brevo answers with the ones
// it couldn't find, which includes anyone the import above is still making.
export function addToList(listId: number, emails: string[]) {
  return outcome(call(`/contacts/lists/${listId}/contacts/add`, "POST", { emails }))
}

// Takes the given contacts off one list. Their contacts stay, so a person
// who comes back to an Initiative is put on the list again without retyping.
export function removeFromList(listId: number, emails: string[]) {
  return outcome(call(`/contacts/lists/${listId}/contacts/remove`, "POST", { emails }))
}

// Brevo's answer lists who it changed and who it couldn't. Its documentation
// shows both places these can be, so both are read.
function outcome(body: { contacts?: { success?: string[]; failure?: string[] }; success?: string[]; failure?: string[] }) {
  const where = body.contacts && (body.contacts.success || body.contacts.failure) ? body.contacts : body
  return { success: where.success || [], failure: where.failure || [] }
}
