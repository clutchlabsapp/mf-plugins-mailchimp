// Brevo Lists: the plugin's code starts here.
import { accountSummary } from "./brevo"
import { overview } from "./overview"
import { run } from "./sync"

// Checks keys an administrator is about to save, and says whose account they
// belong to. If this throws, the keys are not kept.
export const verify = {
  brevo() {
    const account = accountSummary()
    return { id: account.id, name: account.name }
  },
}

// The daily job and the one screen, by the ids in the manifest.
export const schedules = { sync: run }
export const screens = { overview }
