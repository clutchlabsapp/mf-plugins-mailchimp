// The sync filters on the plugin's screen, built the way a view's filters
// are: each row picks a field from the object's own fields, custom fields
// included, then an operator that suits the field, then a value in a box that
// suits it too: a list for a picklist or a lookup, a date for a date. Each
// change is saved as it's made. Below the rows, the filter logic, and how
// many records the filters pick now.
//
// This file is the same in every mailing-list plugin. Each plugin keeps its
// own copy and passes in its id.
import { records, schema } from "mission-flow"
import {
  DAYS,
  type Field,
  NO_VALUE,
  OPERATORS,
  type Row,
  SIDES,
  type Side,
  countMatching,
  filterableFields,
  findAll,
  kindOf,
  loadSide,
  matching,
} from "./filters"

type Piece = Record<string, unknown>
type Event = { name: string; value: unknown }

// How many records a lookup's list offers.
const LOOKUP_CHOICES = 200
// How many people the preview lists.
const PREVIEW_ROWS = 50

export function filterEditor(plugin: string) {
  const filterObject = `${plugin}__syncFilter`
  const logicObject = `${plugin}__syncLogic`

  function pieces(): Piece[] {
    return [
      { type: "heading", level: 2, text: "Who and what is synced" },
      {
        type: "text",
        tone: "muted",
        text: "Nothing is synced until each side has at least one filter. Pick a field, then how to compare it. Filters on a side must all match, unless its filter logic says otherwise, such as 1 AND (2 OR 3). Changes are saved as you make them, and the next run uses them.",
      },
      {
        type: "row",
        children: [
          { type: "card", title: "Filters", children: SIDES.map(({ side, label }) => sideCard(side, label)) },
          preview(),
        ],
      },
    ]
  }

  // Who the next run would sync, from both sides' filters together: people
  // the People filters pick who are on an Initiative the Initiative filters
  // pick, and didn't decline it. So an administrator can check the filters
  // do what they meant before a run.
  function preview(): Piece {
    const person = loadSide(plugin, "person")
    const initiative = loadSide(plugin, "initiative")
    if (person.problems.length || initiative.problems.length) {
      return { type: "card", title: "Preview", children: [{ type: "text", tone: "muted", text: "The people the next run would sync show here, once both sides' filters are set and make sense." }] }
    }
    const initiatives = new Map(matching("initiative", initiative).map((i) => [i.id, String(i.data.name ?? "")]))
    const people = new Map(matching("person", person).map((p) => [p.id, p]))
    const on = new Map<string, Set<string>>()
    for (const row of findAll("participation", {})) {
      if (row.data.status === "declined") continue
      const initiativeId = row.references.initiative && row.references.initiative.id
      const personId = row.references.person && row.references.person.id
      if (!initiativeId || !personId || !initiatives.has(initiativeId) || !people.has(personId)) continue
      const names = on.get(personId) || new Set<string>()
      names.add(initiatives.get(initiativeId)!)
      on.set(personId, names)
    }

    // Someone with no email, or marked Do Not Contact, is a member but isn't
    // synced: the run counts them apart, and the preview says why.
    const rows = [...on.entries()]
      .map(([id, names]) => {
        const data = people.get(id)!.data
        const email = String(data.email ?? "")
        return {
          id,
          name: [data.firstName, data.lastName].filter(Boolean).join(" ") || email || id,
          email,
          initiatives: [...names].sort().join(", "),
          synced: !email ? "No: no email" : data.doNotContact ? "No: Do Not Contact" : "Yes",
        }
      })
      .sort((a, b) => a.name.localeCompare(b.name))
    const synced = rows.filter((r) => r.synced === "Yes").length
    const summary =
      rows.length === 0
        ? "No one matches both sides now, so the next run would sync no one."
        : `${synced} of ${rows.length} ${rows.length === 1 ? "person" : "people"} would be synced.${rows.length > PREVIEW_ROWS ? ` The first ${PREVIEW_ROWS} by name are shown.` : ""}`
    return {
      type: "card",
      title: "Preview",
      children: [
        { type: "text", tone: "info", text: summary },
        {
          type: "table",
          object: "person",
          columns: [
            { key: "name", label: "Name", link: true },
            { key: "email", label: "Email" },
            { key: "initiatives", label: "Initiatives" },
            { key: "synced", label: "Synced" },
          ],
          rows: rows.slice(0, PREVIEW_ROWS),
          empty: "No one yet.",
        },
      ],
    }
  }

  function sideCard(side: Side, label: string): Piece {
    const filters = loadSide(plugin, side)
    const fields = filterableFields(side).sort((a, b) => a.label.localeCompare(b.label))
    const children: Piece[] = filters.rows.map((row, i) => filterRow(fields, row, i + 1))
    children.push({ type: "button", label: "Add a filter", onClick: side === "person" ? "addPersonFilter" : "addInitiativeFilter" })
    children.push({ type: "input", name: `logic:${side}`, label: "Filter logic", inputType: "text", value: filters.logic, onChange: "changeLogic" })
    if (filters.problems.length) {
      children.push({ type: "alert", tone: "warning", title: "Nothing is synced until this is fixed", text: filters.problems.join(". ") + "." })
    } else {
      const count = countMatching(side, filters)
      const noun = side === "person" ? (count === 1 ? "person matches" : "people match") : count === 1 ? "Initiative matches" : "Initiatives match"
      children.push({ type: "text", tone: "info", text: `${count} ${noun} these filters now.` })
    }
    return { type: "card", title: label, children }
  }

  function filterRow(fields: Field[], row: Row, number: number): Piece {
    const field = fields.find((f) => f.apiName === row.field)
    const controls: Piece[] = [
      { type: "text", text: `${number}` },
      {
        type: "select",
        name: `field:${row.id}`,
        label: "Field",
        value: field ? field.apiName : "",
        onChange: "changeFilter",
        options: [{ value: "", label: "Pick a field" }, ...fields.map((f) => ({ value: f.apiName, label: f.label }))],
      },
    ]
    if (field) {
      const kind = kindOf(field)!
      controls.push({
        type: "select",
        name: `op:${row.id}`,
        label: "Operator",
        value: row.operator,
        onChange: "changeFilter",
        options: OPERATORS[kind].map(({ op, label }) => ({ value: op, label })),
      })
      const box = valueBox(field, row)
      if (box) controls.push(box)
    }
    controls.push({ type: "input", name: `remove:${row.id}`, label: "Remove", inputType: "checkbox", value: false, onChange: "changeFilter" })
    return { type: "row", children: controls }
  }

  // The value box that suits the field and operator, or none.
  function valueBox(field: Field, row: Row): Piece | null {
    if (NO_VALUE.includes(row.operator)) return null
    const base = { name: `value:${row.id}`, label: "Value", onChange: "changeFilter" }
    if (DAYS.includes(row.operator)) return { ...base, type: "input", inputType: "number", label: "Days", value: row.value }
    switch (kindOf(field)) {
      case "checkbox":
        return { ...base, type: "select", value: row.value || "true", options: [{ value: "true", label: "Checked" }, { value: "false", label: "Not checked" }] }
      case "picklist":
      case "multipicklist": {
        const choices = (field.picklistValues || []).filter((p) => p.active !== false || p.value === row.value)
        return { ...base, type: "select", value: row.value, options: [{ value: "", label: "Pick a value" }, ...choices.map((p) => ({ value: p.value, label: p.label }))] }
      }
      case "reference":
        return { ...base, type: "select", value: row.value, options: [{ value: "", label: "Pick a record" }, ...lookupChoices(field.referenceTo || "")] }
      case "date":
      case "datetime":
        return { ...base, type: "input", inputType: "date", value: row.value }
      case "number":
        return { ...base, type: "input", inputType: "number", value: row.value }
      default:
        return { ...base, type: "input", inputType: "text", value: row.value }
    }
  }

  // The records a lookup can point at, by their names.
  function lookupChoices(object: string) {
    if (!object) return []
    const nameField = schema.get(object).nameField
    const found = records.find(object, { sortField: nameField, sortDirection: "asc", pageSize: LOOKUP_CHOICES, page: 1 }).records
    return found.map((r: { id: string; data: Record<string, unknown> }) => ({ value: r.id, label: String(r.data[nameField] ?? r.id) }))
  }

  function addFilter(side: Side) {
    const count = records.find(filterObject, { filters: [{ field: "appliesTo", op: "eq", value: side }], pageSize: 1, page: 1 }).total
    records.create(filterObject, { appliesTo: side, position: count + 1, operator: "eq" })
  }

  // A field, operator, value or Remove box changed on one filter's row.
  function changeFilter(event: Event) {
    const [part, id] = event.name.split(":")
    const row = records.get(filterObject, id)
    if (!row) return
    if (part === "remove") {
      if (event.value) removeFilter(id, row.data.appliesTo)
      return
    }
    if (part === "field") {
      // A new field starts over with its first operator and no value.
      const picked = filterableFields(row.data.appliesTo).find((f) => f.apiName === event.value)
      const operator = picked ? OPERATORS[kindOf(picked)!][0].op : "eq"
      records.update(filterObject, id, { field: String(event.value || ""), operator, value: picked && kindOf(picked) === "checkbox" ? "true" : "" })
    } else if (part === "op") {
      const operator = String(event.value)
      // A value that suited the old operator may not suit the new one.
      const keep = !NO_VALUE.includes(operator) && DAYS.includes(operator) === DAYS.includes(row.data.operator)
      records.update(filterObject, id, { operator, value: keep ? row.data.value || "" : "" })
    } else if (part === "value") {
      records.update(filterObject, id, { value: event.value == null ? "" : String(event.value) })
    }
  }

  // Takes a filter away, and numbers the rest on that side 1, 2, 3 again.
  function removeFilter(id: string, side: Side) {
    records.delete(filterObject, id)
    loadSide(plugin, side).rows.forEach((row, i) => records.update(filterObject, row.id, { position: i + 1 }))
  }

  function changeLogic(event: Event) {
    const side = event.name.split(":")[1] as Side
    const logic = String(event.value || "")
    const found = records.find(logicObject, { filters: [{ field: "appliesTo", op: "eq", value: side }], pageSize: 1, page: 1 }).records[0]
    if (found) records.update(logicObject, found.id, { logic })
    else records.create(logicObject, { appliesTo: side, logic })
  }

  // The handlers a screen exports, by the names its controls give. Each
  // saves the change and keeps the screen's state as it was.
  const handlers = {
    addPersonFilter: (state: unknown) => (addFilter("person"), state),
    addInitiativeFilter: (state: unknown) => (addFilter("initiative"), state),
    changeFilter: (state: unknown, event: Event) => (changeFilter(event), state),
    changeLogic: (state: unknown, event: Event) => (changeLogic(event), state),
  }
  return { pieces, handlers }
}
