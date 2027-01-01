// Sentences about the sync filters on the plugin's screen, built the way a
// view's filters are. They suit every mailing-list plugin, so this file is the
// same in each.
import { type Page, expect } from '@playwright/test'
import { Given, Then, When } from '../harness/fixtures.ts'

/** The card of one side of the filters: People or Initiatives. */
const card = (page: Page, side: string) =>
  page.locator('.plugin-screen .card').filter({ has: page.locator(':scope > .card-body > .card-title', { hasText: new RegExp(`^\\s*${side}\\s*$`) }) })

/** A filter's row on one side, by its number. */
const filterRow = (page: Page, side: string, number: number) =>
  card(page, side).locator('.screen-row', { has: page.locator('p', { hasText: new RegExp(`^${number}$`) }) })

/** Every change is saved as it's made, and the screen drawn again. */
async function settle(page: Page) {
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(300)
  await page.waitForLoadState('networkidle')
}

async function addRow(page: Page, side: string) {
  const rows = card(page, side).locator('.screen-row')
  const before = await rows.count()
  await card(page, side).getByRole('button', { name: 'Add a filter' }).click()
  await expect(rows).toHaveCount(before + 1)
  return before + 1
}

async function fillRow(page: Page, side: string, number: number, field: string, operator: string, value?: string) {
  const row = () => filterRow(page, side, number)
  await row().getByLabel('Field').selectOption({ label: field })
  await settle(page)
  await row().getByLabel('Operator').selectOption({ label: operator })
  await settle(page)
  if (value === undefined) return
  const box = row().getByLabel(/^(Value|Days)$/)
  if ((await box.evaluate((el) => el.tagName)) === 'SELECT') await box.selectOption({ label: value })
  else {
    await box.fill(value)
    await box.blur()
  }
  await settle(page)
}

When('I add a {word} filter: {string} {string} {string}', async ({ page }, side: string, field: string, operator: string, value: string) => {
  await fillRow(page, side, await addRow(page, side), field, operator, value)
})

When('I add a {word} filter: {string} {string}', async ({ page }, side: string, field: string, operator: string) => {
  await fillRow(page, side, await addRow(page, side), field, operator)
})

When('I add a {word} filter on {string}', async ({ page }, side: string, field: string) => {
  const number = await addRow(page, side)
  await filterRow(page, side, number).getByLabel('Field').selectOption({ label: field })
  await settle(page)
})

When('I set the {word} filter logic to {string}', async ({ page }, side: string, logic: string) => {
  const box = card(page, side).getByLabel('Filter logic')
  await box.fill(logic)
  await box.blur()
  await settle(page)
})

When('I change {word} filter {int}\'s field to {string}', async ({ page }, side: string, number: number, field: string) => {
  await filterRow(page, side, number).getByLabel('Field').selectOption({ label: field })
  await settle(page)
})

When('I remove {word} filter {int}', async ({ page }, side: string, number: number) => {
  await filterRow(page, side, number).getByLabel('Remove').check()
  await settle(page)
})

Then('the {word} Field list offers {string}', async ({ page }, side: string, field: string) => {
  const row = card(page, side).locator('.screen-row').last()
  await expect(row.getByLabel('Field').locator('option', { hasText: new RegExp(`^${field}$`) })).toHaveCount(1)
})

Then('filter {int} on {word} offers the operators {string}', async ({ page }, number: number, side: string, list: string) => {
  const options = filterRow(page, side, number).getByLabel('Operator').locator('option')
  await expect(options).toHaveText(list.split(', '))
})

Then('filter {int} on {word} takes its value from a list with {string}', async ({ page }, number: number, side: string, value: string) => {
  const box = filterRow(page, side, number).getByLabel('Value')
  expect(await box.evaluate((el) => el.tagName)).toBe('SELECT')
  await expect(box.locator('option', { hasText: new RegExp(`^${value}$`) })).toHaveCount(1)
})

Then('filter {int} on {word} has the operator {string} and no value', async ({ page }, number: number, side: string, operator: string) => {
  const row = filterRow(page, side, number)
  const chosen = row.getByLabel('Operator')
  await expect(chosen.locator('option:checked')).toHaveText(operator)
  await expect(row.getByLabel('Value')).toHaveValue('')
})

Then('filter {int} on {word} takes a date', async ({ page }, number: number, side: string) => {
  await expect(filterRow(page, side, number).getByLabel('Value')).toHaveAttribute('type', 'date')
})

Then('the {word} filters have {int} rows', async ({ page }, side: string, count: number) => {
  await expect(card(page, side).locator('.screen-row')).toHaveCount(count)
})

Then('the {word} filters say {string}', async ({ page }, side: string, text: string) => {
  await expect(card(page, side)).toContainText(text)
})

// ---------- the records the filters pick from ----------

/** A field an administrator added to People, as the Object Manager does. */
Given('a custom {word} field on People called {string}', async ({ page }, type: string, label: string) => {
  const apiName = label.replace(/\W+(.)/g, (_, c: string) => c.toUpperCase()).replace(/^./, (c) => c.toLowerCase())
  const definition = await (await page.request.get('/api/admin/objects/person')).json()
  definition.fields.push({ apiName, label, type })
  const saved = await page.request.put('/api/admin/objects/person', { data: definition })
  expect(saved.ok(), await saved.text()).toBe(true)
})

/** A person with a type, made on the person's own form. */
Given('a {string} called {string} with the email {string}', ({ page }, type: string, name: string, email: string) =>
  newPerson(page, type, name, email, false))

/** MissionFlow wants an email or a phone, so a person with no email has a phone. */
Given('a {string} called {string} with a phone but no email', ({ page }, type: string, name: string) => newPerson(page, type, name, '', false))

Given('a {string} called {string} with the email {string}, marked Do Not Contact', ({ page }, type: string, name: string, email: string) =>
  newPerson(page, type, name, email, true))

async function newPerson(page: Page, type: string, name: string, email: string, doNotContact: boolean) {
  const [first, ...rest] = name.split(' ')
  await page.goto('/o/person/new')
  await page.waitForLoadState('networkidle')
  const form = page.locator('form.record-form')
  const box = (label: string) => form.locator('.field').filter({ has: page.locator('xpath=./label').filter({ hasText: new RegExp(`^\\s*${label}(\\s*[*?])*\\s*$`) }) })
  await box('First Name').locator('input').fill(first)
  await box('Last Name').locator('input').fill(rest.join(' '))
  if (email) await box('Email').locator('input').fill(email)
  else await box('Phone').locator('input').fill('555-0100')
  await box('Type').locator('select').selectOption({ label: type })
  if (doNotContact) await box('Do Not Contact').locator('input[type=checkbox]').check()
  await page.locator('.page-header').getByRole('button', { name: 'Save' }).click()
  await expect(page).toHaveURL(/\/o\/person\/[0-9a-f-]{36}$/i)
}

// ---------- the preview ----------

Then('the Preview says {string}', async ({ page }, text: string) => {
  await expect(card(page, 'Preview')).toContainText(text)
})

Then('the Preview lists {string} on {string}, synced {string}', async ({ page }, name: string, initiatives: string, synced: string) => {
  const row = card(page, 'Preview').locator('tr', { hasText: name })
  await expect(row.locator('td')).toContainText([name, initiatives, synced])
})

Then('the Preview doesn\'t list {string}', async ({ page }, name: string) => {
  await expect(card(page, 'Preview').locator('tr', { hasText: name })).toHaveCount(0)
})
