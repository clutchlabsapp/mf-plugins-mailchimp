// The administrator's sync filters, kept as records of the plugin's own
// "Sync filter" object. Each record is one condition, on People or on
// Initiatives, with the same comparisons a view's filters use. Conditions on
// the same thing all have to match.
//
// This file is the same in every mailing-list plugin. Only the object's name,
// which starts with the plugin's id, is passed in.
import { records, schema } from "mission-flow"

export type Filter = { field: string; op: string; value?: unknown }
export type Filters = {
  person: Filter[]
  initiative: Filter[]
  // Why the job can't sync: a side with no filters, or a filter it can't
  // read. When this has anything in it, nothing is synced.
  problems: string[]
}

// Comparisons that take no value, and those whose value is a number of days.
const NO_VALUE = ["isNull", "notNull", "today", "thisWeek", "thisMonth", "thisYear", "beforeToday", "afterToday"]
const DAYS = ["lastDays", "nextDays"]
const NUMBERS = ["number", "currency", "percent"]

type Field = {
  apiName: string
  label: string
  type: string
  picklistValues?: { value: string; label: string }[]
}

export function loadFilters(object: string): Filters {
  const result: Filters = { person: [], initiative: [], problems: [] }
  const rows = records.find(object, { pageSize: 200, page: 1 }).records
  const fields = {
    person: schema.get("person").fields as Field[],
    initiative: schema.get("initiative").fields as Field[],
  }

  for (const row of rows) {
    const target = row.data.appliesTo as "person" | "initiative"
    if (target !== "person" && target !== "initiative") continue
    const made = toFilter(fields[target], row.data)
    if (typeof made === "string") result.problems.push(`Sync filter ${row.data.name}: ${made}`)
    else result[target].push(made)
  }

  // With no filter on one side, the job would copy everyone, or every
  // Initiative. It copies nothing instead, until an administrator says what.
  if (result.person.length === 0) result.problems.push("No People filter is set")
  if (result.initiative.length === 0) result.problems.push("No Initiative filter is set")

  // MissionFlow checks each comparison against its field, the way a view's
  // editor does. One search of one record asks it, before anything changes.
  for (const [target, label] of [["person", "People"], ["initiative", "Initiative"]] as const) {
    if (result[target].length === 0) continue
    try {
      records.find(target, { filters: result[target], pageSize: 1, page: 1 })
    } catch (error) {
      result.problems.push(`MissionFlow refused the ${label} filters: ${error instanceof Error ? error.message : error}`)
    }
  }
  return result
}

// One record as MissionFlow's filter, or why it can't be one.
function toFilter(fields: Field[], data: { field?: string; operator?: string; value?: string }): Filter | string {
  const named = (data.field || "").trim().toLowerCase()
  const field = fields.find((f) => f.apiName.toLowerCase() === named || f.label.toLowerCase() === named)
  if (!field) return `there is no field called "${data.field}"`
  const op = data.operator || ""
  if (NO_VALUE.includes(op)) return { field: field.apiName, op }

  const typed = (data.value || "").trim()
  if (!typed) return `"${field.label}" needs a value to compare with`
  if (DAYS.includes(op)) {
    const days = Number(typed)
    return Number.isInteger(days) && days > 0 ? { field: field.apiName, op, value: days } : `"${typed}" is not a number of days`
  }
  if (op === "includes") {
    const values = typed.split(",").map((one) => choice(field, one.trim()))
    const wrong = values.find((one) => one.problem)
    return wrong ? wrong.problem! : { field: field.apiName, op, value: values.map((one) => one.value) }
  }
  if (field.type === "checkbox") {
    if (!["true", "false"].includes(typed.toLowerCase())) return `"${field.label}" is a checkbox, so its value is true or false`
    return { field: field.apiName, op, value: typed.toLowerCase() === "true" }
  }
  if (NUMBERS.includes(field.type)) {
    const number = Number(typed)
    return Number.isFinite(number) ? { field: field.apiName, op, value: number } : `"${typed}" is not a number`
  }
  if (field.type === "picklist" || field.type === "multipicklist") {
    const picked = choice(field, typed)
    return picked.problem || { field: field.apiName, op, value: picked.value }
  }
  return { field: field.apiName, op, value: typed }
}

// A picklist choice by its label or its stored value, or why it isn't one.
function choice(field: Field, typed: string): { value: string; problem?: string } {
  if (!field.picklistValues) return { value: typed }
  const lower = typed.toLowerCase()
  const found = field.picklistValues.find((p) => p.label.toLowerCase() === lower || p.value.toLowerCase() === lower)
  return found ? { value: found.value } : { value: typed, problem: `"${typed}" is not a choice in "${field.label}"` }
}
