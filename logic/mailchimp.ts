import { connections, http } from "mission-flow"

// Mailchimp's address depends on the account's data center, such as
// us6.api.mailchimp.com. A connection may list only 10 hosts, so the plugin
// has two: mc_a for us1 to us10, and mc_b for us11 to us20. The administrator
// saves the key in the one that matches the end of their key.
export const CONNECTIONS = ["mc_a", "mc_b"]

export type Account = { connection: string; base: string; audienceId: string }

// The connection that has keys saved, or null. If both have keys, the first
// is used and `both` says so, so the screen can warn.
export function activeAccount(): { account: Account | null; both: boolean } {
  const ready = CONNECTIONS.filter((id) => connections.get(id).ready)
  if (ready.length === 0) return { account: null, both: false }
  return { account: accountFor(ready[0], connections.get(ready[0]).settings), both: ready.length > 1 }
}

function accountFor(connection: string, settings: { server?: string; audienceId?: string }): Account {
  return {
    connection,
    base: `https://${settings.server}.api.mailchimp.com/3.0`,
    audienceId: settings.audienceId || "",
  }
}

// Every call goes through the account's connection, so MissionFlow adds the
// key and the address may only be one of that connection's hosts. Each call
// waits for its answer.
function call(account: Account, path: string, method: "GET" | "POST" = "GET", body?: object) {
  const response = http.fetch(account.base + path, {
    connection: account.connection,
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!response.ok) {
    const detail = typeof response.body === "string" ? response.body.slice(0, 200) : ""
    throw new Error(`Mailchimp ${method} ${path} failed (${response.status}): ${detail}`)
  }
  return response.json()
}

// Checks keys an administrator is about to save: the key works, and the
// audience is in that account. Says whose account and which audience.
export function checkKeys(connection: string) {
  const account = accountFor(connection, connections.get(connection).settings)
  if (!account.audienceId) throw new Error("Type the Audience ID")
  const me = call(account, "/?fields=account_id,account_name")
  const audience = call(account, `/lists/${encodeURIComponent(account.audienceId)}?fields=id,name`)
  return { id: me.account_id, name: me.account_name, audience: audience.name }
}

// The account's name and the audience's name, for the screen.
export function accountSummary(account: Account) {
  const me = call(account, "/?fields=account_name")
  const audience = call(account, `/lists/${encodeURIComponent(account.audienceId)}?fields=name`)
  return { name: me.account_name, audience: audience.name }
}

// Every tag in the audience, by name. A tag is what Mailchimp's API calls a
// static segment. One page holds up to 1,000.
export function listTags(account: Account) {
  const body = call(account, `/lists/${account.audienceId}/segments?type=static&count=1000&fields=segments.id,segments.name`)
  const tags = new Map<string, number>()
  for (const tag of body.segments || []) {
    if (!tags.has(tag.name)) tags.set(tag.name, tag.id)
  }
  return tags
}

// A tag that isn't there yet, with nobody on it.
export function createTag(account: Account, name: string): number | null {
  const body = call(account, `/lists/${account.audienceId}/segments`, "POST", { name, static_segment: [] })
  return body.id || null
}

// The people with one tag, each with their status in the audience, including
// those who unsubscribed or bounced. One page holds up to 1,000.
export function tagMembers(account: Account, tagId: number) {
  const body = call(
    account,
    `/lists/${account.audienceId}/segments/${tagId}/members?count=1000&include_unsubscribed=true&include_cleaned=true&include_transactional=true&fields=members.email_address,members.status,total_items`,
  )
  return {
    members: (body.members || []) as { email_address: string; status: string }[],
    total: body.total_items || 0,
  }
}

// Puts people in the audience who aren't in it yet. Anyone already there is
// left as they are, so someone who unsubscribed stays unsubscribed. Returns
// the problems Mailchimp reported, apart from "already a member".
export function addToAudience(account: Account, people: { email: string; firstName: string; lastName: string }[]) {
  const body = call(account, `/lists/${account.audienceId}?skip_merge_validation=true`, "POST", {
    update_existing: false,
    members: people.map((p) => ({
      email_address: p.email,
      status: "subscribed",
      merge_fields: { FNAME: p.firstName, LNAME: p.lastName },
    })),
  })
  return ((body.errors || []) as { email_address?: string; error?: string; error_code?: string }[])
    .filter((e) => e.error_code !== "ERROR_CONTACT_EXISTS")
    .map((e) => `${e.email_address || "someone"}: ${e.error || e.error_code || "not added"}`)
}

// Adds and removes people on one tag, up to 500 of each per call. Mailchimp
// does it straight away. Returns how many it changed and any problems.
export function changeTag(account: Account, tagId: number, add: string[], remove: string[]) {
  const body = call(account, `/lists/${account.audienceId}/segments/${tagId}`, "POST", {
    members_to_add: add,
    members_to_remove: remove,
  })
  return {
    added: body.total_added || 0,
    removed: body.total_removed || 0,
    problems: ((body.errors || []) as { email_addresses?: string[]; error?: string }[]).map(
      (e) => `${(e.email_addresses || []).join(", ") || "someone"}: ${e.error || "not changed"}`,
    ),
  }
}
