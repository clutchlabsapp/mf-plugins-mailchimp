// The administrator's sync filters. Each is a record of the plugin's own
// "Sync filter" object: one condition on People or on Initiatives, built on
// the plugin's screen from the object's own fields, custom fields included,
// with the comparisons a view's filters use. A "Sync filter logic" record per
// side says how they combine, such as 1 AND (2 OR 3), as a view's filter
// logic does. Without one, every filter on the side must match.
//
// This file is the same in every mailing-list plugin. Each plugin keeps its
// own copy and passes in its id, which starts the names of its objects.
import { records, schema } from "mission-flow"

export type Side = "person" | "initiative"
export const SIDES: { side: Side; label: string; one: string }[] = [
  { side: "person", label: "People", one: "People" },
  { side: "initiative", label: "Initiatives", one: "Initiative" },
]

export type Field = {
  apiName: string
  label: string
  type: string
  encrypted?: boolean
  referenceTo?: string
  picklistValues?: { value: string; label: string; active?: boolean }[]
}

// How a field is compared, which decides its operators and its value box.
export type Kind = "text" | "picklist" | "multipicklist" | "checkbox" | "number" | "date" | "datetime" | "reference"

export function kindOf(field: Field): Kind | null {
  if (field.encrypted) return null
  switch (field.type) {
    case "text":
    case "textarea":
    case "email":
    case "phone":
    case "url":
    case "autoNumber":
      return "text"
    case "picklist":
    case "multipicklist":
    case "checkbox":
    case "date":
    case "datetime":
    case "reference":
      return field.type
    case "number":
    case "currency":
    case "percent":
    case "rollup":
      return "number"
    default:
      // A formula isn't offered: MissionFlow doesn't tell a plugin whether it
      // works out a number, a date or text. Repeating sections and files
      // can't be filtered.
      return null
  }
}

// The operators each kind of field offers, in order, with what they're
// called for it. The codes are MissionFlow's, except endsWith, which the
// plugin checks itself.
const BLANK = [
  { op: "isNull", label: "Is blank" },
  { op: "notNull", label: "Is not blank" },
]
const RELATIVE = [
  { op: "today", label: "Is today" },
  { op: "thisWeek", label: "Is this week" },
  { op: "thisMonth", label: "Is this month" },
  { op: "thisYear", label: "Is this year" },
  { op: "lastDays", label: "Is in the last … days" },
  { op: "nextDays", label: "Is in the next … days" },
  { op: "beforeToday", label: "Is before today" },
  { op: "afterToday", label: "Is after today" },
]
export const OPERATORS: Record<Kind, { op: string; label: string }[]> = {
  text: [
    { op: "eq", label: "Equals" },
    { op: "ne", label: "Not equal to" },
    { op: "contains", label: "Contains" },
    { op: "startsWith", label: "Starts with" },
    { op: "endsWith", label: "Ends with" },
    ...BLANK,
  ],
  picklist: [{ op: "eq", label: "Equals" }, { op: "ne", label: "Not equal to" }, ...BLANK],
  multipicklist: [{ op: "includes", label: "Includes" }, ...BLANK],
  checkbox: [{ op: "eq", label: "Is" }],
  number: [
    { op: "eq", label: "Equals" },
    { op: "ne", label: "Not equal to" },
    { op: "lt", label: "Less than" },
    { op: "lte", label: "At most" },
    { op: "gt", label: "Greater than" },
    { op: "gte", label: "At least" },
    ...BLANK,
  ],
  date: [
    { op: "eq", label: "On" },
    { op: "lt", label: "Before" },
    { op: "gt", label: "After" },
    { op: "lte", label: "On or before" },
    { op: "gte", label: "On or after" },
    ...RELATIVE,
    ...BLANK,
  ],
  datetime: [{ op: "lt", label: "Before" }, { op: "gt", label: "After" }, ...RELATIVE, ...BLANK],
  reference: [{ op: "eq", label: "Is" }, { op: "ne", label: "Is not" }, ...BLANK],
}

// Operators that take no value, and those whose value is a number of days.
export const NO_VALUE = ["isNull", "notNull", "today", "thisWeek", "thisMonth", "thisYear", "beforeToday", "afterToday"]
export const DAYS = ["lastDays", "nextDays"]

// The fields of an object a filter can use, custom fields included.
export function filterableFields(object: string): Field[] {
  return (schema.get(object).fields as Field[]).filter((field) => kindOf(field) !== null)
}

export type Filter = { field: string; op: string; value?: unknown }
export type Row = { id: string; field: string; operator: string; value: string }
// `local` marks a filter the plugin checks itself: "ends with".
export type Condition = { filter: Filter; local?: { field: string; suffix: string } }
export type SideFilters = {
  rows: Row[]
  conditions: Condition[]
  logicId: string
  logic: string
  problems: string[]
}

// One stored filter as a condition MissionFlow can use, or why it can't be.
export function toCondition(fields: Field[], row: Row): Condition | string {
  const field = fields.find((f) => f.apiName === row.field)
  if (!field) return "pick a field"
  const kind = kindOf(field)!
  const op = row.operator
  if (!OPERATORS[kind].some((one) => one.op === op)) return `pick an operator for "${field.label}"`
  if (NO_VALUE.includes(op)) return { filter: { field: field.apiName, op } }

  const typed = (row.value || "").trim()
  if (!typed) return `"${field.label}" needs a value to compare with`
  if (DAYS.includes(op)) {
    const days = Number(typed)
    return Number.isInteger(days) && days > 0 ? { filter: { field: field.apiName, op, value: days } } : `"${typed}" is not a number of days`
  }
  switch (kind) {
    case "checkbox":
      return { filter: { field: field.apiName, op, value: typed === "true" } }
    case "number": {
      const number = Number(typed)
      return Number.isFinite(number) ? { filter: { field: field.apiName, op, value: number } } : `"${typed}" is not a number`
    }
    case "picklist":
    case "multipicklist": {
      if (!(field.picklistValues || []).some((p) => p.value === typed)) return `"${typed}" is not a choice in "${field.label}"`
      return { filter: { field: field.apiName, op, value: op === "includes" ? [typed] : typed } }
    }
    case "date":
    case "datetime": {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(typed)) return `"${typed}" is not a date`
      if (kind === "date") return { filter: { field: field.apiName, op, value: typed } }
      // A date and time is before a day when it's before that day starts, and
      // after it when it's from the next day on, in the organization's time.
      if (op === "lt") return { filter: { field: field.apiName, op: "lt", value: `${typed}T00:00:00` } }
      return { filter: { field: field.apiName, op: "gte", value: `${nextDay(typed)}T00:00:00` } }
    }
    default:
      if (op === "endsWith") {
        // MissionFlow finds what contains the text; the plugin keeps what ends with it.
        return { filter: { field: field.apiName, op: "contains", value: typed }, local: { field: field.apiName, suffix: typed.toLowerCase() } }
      }
      return { filter: { field: field.apiName, op, value: typed } }
  }
}

function nextDay(date: string) {
  const day = new Date(`${date}T00:00:00Z`)
  day.setUTCDate(day.getUTCDate() + 1)
  return day.toISOString().slice(0, 10)
}

// One side's filters, in order, and its logic.
export function loadSide(plugin: string, side: Side): SideFilters {
  const rows = records
    .find(`${plugin}__syncFilter`, {
      filters: [{ field: "appliesTo", op: "eq", value: side }],
      sortField: "position",
      sortDirection: "asc",
      pageSize: 200,
      page: 1,
    })
    .records.map((r: { id: string; data: Record<string, string> }) => ({
      id: r.id,
      field: r.data.field || "",
      operator: r.data.operator || "",
      value: r.data.value == null ? "" : String(r.data.value),
    }))
  const logic = records.find(`${plugin}__syncLogic`, {
    filters: [{ field: "appliesTo", op: "eq", value: side }],
    pageSize: 1,
    page: 1,
  }).records[0]
  const result: SideFilters = {
    rows,
    conditions: [],
    logicId: logic ? logic.id : "",
    logic: logic ? (logic.data.logic || "").trim() : "",
    problems: [],
  }

  const label = SIDES.find((one) => one.side === side)!.one
  const fields = filterableFields(side)
  rows.forEach((row: Row, i: number) => {
    const made = toCondition(fields, row)
    if (typeof made === "string") result.problems.push(`${label} filter ${i + 1}: ${made}`)
    else result.conditions.push(made)
  })
  if (rows.length === 0) result.problems.push(`No ${label} filter is set`)
  if (result.problems.length) return result

  const logicProblem = checkLogic(result.logic, rows.length)
  if (logicProblem) {
    result.problems.push(`${label} filter logic: ${logicProblem}`)
    return result
  }
  // MissionFlow checks each comparison against its field, the way a view's
  // editor does. One search of one record asks it, before anything changes.
  try {
    records.find(side, { ...query(result), pageSize: 1, page: 1 })
  } catch (error) {
    result.problems.push(`MissionFlow refused the ${label} filters: ${error instanceof Error ? error.message : error}`)
  }
  return result
}

function query(side: SideFilters) {
  return { filters: side.conditions.map((c) => c.filter), ...(side.logic ? { filterLogic: side.logic } : {}) }
}

// Both sides, and everything that stops a sync. With no filter on a side the
// job would copy everyone, or every Initiative, so it copies nothing instead.
export function loadFilters(plugin: string) {
  const person = loadSide(plugin, "person")
  const initiative = loadSide(plugin, "initiative")
  return { person, initiative, problems: [...person.problems, ...initiative.problems] }
}

type Found = { id: string; data: Record<string, any>; references: Record<string, { id: string }> }

// Reads every page of a record search, not just the first 200.
export function findAll(object: string, query: object = {}): Found[] {
  const found: Found[] = []
  for (let page = 1; page <= 50; page += 1) {
    const result = records.find(object, { ...query, pageSize: 200, page })
    found.push(...result.records)
    if (result.records.length === 0 || found.length >= result.total) break
  }
  return found
}

// The records of one object that the side's filters pick. MissionFlow does
// the work, unless a filter says "ends with": then each condition is found on
// its own, the plugin checks the ending, and it combines them by the logic.
export function matching(object: Side, side: SideFilters): Found[] {
  if (!side.conditions.some((c) => c.local)) return findAll(object, query(side))

  const everyone = findAll(object, {})
  const passes = side.conditions.map((condition) => {
    const ids = new Set(findAll(object, { filters: [condition.filter] }).map((r) => r.id))
    if (!condition.local) return ids
    const { field, suffix } = condition.local
    return new Set(
      everyone.filter((r) => ids.has(r.id) && String(r.data[field] ?? "").toLowerCase().endsWith(suffix)).map((r) => r.id),
    )
  })
  return everyone.filter((r) => holds(side.logic, passes.map((ids) => ids.has(r.id))))
}

// How many records the side picks, for the screen's preview.
export function countMatching(object: Side, side: SideFilters): number {
  if (!side.conditions.some((c) => c.local)) return records.find(object, { ...query(side), pageSize: 1, page: 1 }).total
  return matching(object, side).length
}

// ---------- filter logic, read the way MissionFlow reads it ----------
// Numbers, brackets, and AND, OR and NOT in any case; && and || work too.

function tokens(logic: string): string[] | null {
  const out: string[] = []
  const pattern = /\s+|\(|\)|&&|\|\||[A-Za-z0-9]+|./g
  for (const match of logic.match(pattern) || []) {
    if (/^\s+$/.test(match)) continue
    if (match === "&&") out.push("AND")
    else if (match === "||") out.push("OR")
    else if (match === "(" || match === ")") out.push(match)
    else if (/^[A-Za-z0-9]+$/.test(match)) out.push(match.toUpperCase())
    else return null
  }
  return out
}

function evaluate(logic: string, results: boolean[]): boolean | string {
  const list = tokens(logic)
  if (!list) return "it can only use numbers, brackets, AND, OR and NOT"
  let at = 0
  const peek = () => list[at] || ""
  const take = (token: string) => (peek() === token ? (at += 1, true) : false)
  const or = (): boolean | string => {
    let left = and()
    while (typeof left === "boolean" && take("OR")) {
      const right = and()
      if (typeof right === "string") return right
      left = left || right
    }
    return left
  }
  const and = (): boolean | string => {
    let left = unary()
    while (typeof left === "boolean" && take("AND")) {
      const right = unary()
      if (typeof right === "string") return right
      left = left && right
    }
    return left
  }
  const unary = (): boolean | string => {
    if (take("NOT")) {
      const inner = unary()
      return typeof inner === "string" ? inner : !inner
    }
    if (take("(")) {
      const inner = or()
      if (typeof inner === "string") return inner
      return take(")") ? inner : "a bracket isn't closed"
    }
    const n = Number(peek())
    if (!Number.isInteger(n) || peek() === "") return "it doesn't read as numbers joined by AND, OR and NOT"
    at += 1
    if (n < 1 || n > results.length) return `there is no filter ${n}`
    return results[n - 1]
  }
  const result = or()
  if (typeof result === "boolean" && peek() !== "") return "it doesn't read as numbers joined by AND, OR and NOT"
  return result
}

// Why the logic can't be used with this many filters, or nothing.
export function checkLogic(logic: string, count: number): string {
  if (!logic) return ""
  const result = evaluate(logic, new Array(count).fill(false))
  return typeof result === "string" ? result : ""
}

function holds(logic: string, results: boolean[]): boolean {
  if (!logic) return results.every(Boolean)
  return evaluate(logic, results) === true
}
