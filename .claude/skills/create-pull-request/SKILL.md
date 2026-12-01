---
name: create-pull-request
description: Use when creating a pull request for the current branch — gathers branch context, generates a PR description following the repo's pull_request_template.md, and creates the PR with a Plane work item ID prefix in the title.
user_invocable: true
---

# Create PR

Create a pull request using the repo's PR template, a Plane work item ID as the title prefix, and a fully filled-out description based on the actual diff.

## Workflow

1. **Determine the base branch**: Default to `preview` unless the user specifies otherwise.

2. **Gather context** (in parallel):
   - `git status -s` — check for uncommitted changes
   - `git diff <base>...HEAD --stat` — files changed
   - `git log <base>...HEAD --oneline` — all commits on the branch
   - `git diff <base>...HEAD --no-color` — full diff for understanding changes (if very large, focus on the most important files first)
   - `git rev-parse --abbrev-ref --symbolic-full-name @{u}` — check if branch tracks a remote
   - Read `.github/pull_request_template.md` from the repo root

3. **Determine work item ID**:
   - Extract from branch name if it contains an identifier (e.g., `chore/silo-1146-foo` → `SILO-1146`, `feat/web-1234-x` → `WEB-1234`)
   - If not found in branch name, ask the user

4. **Draft the PR** using the template from step 2:

   **Title**: `[WORK-ITEM-ID] <type>: <concise summary>` (under 70 chars)
   - Type reflects the change: `fix`, `feat`, `chore`, `refactor`, `docs`, `perf`, etc.

   **Body**: Fill in every section from the PR template based on the actual diff:
   - **Description** — Clear, concise summary of what the PR does and why. Focus on the "what" and "why", not line-by-line changes. Mention important implementation decisions.
   - **Type of Change** — Check the appropriate box(es): Bug fix, Feature, Improvement, Code refactoring, Performance improvements, Documentation update.
   - **Screenshots and Media** — When the diff changes something the user sees, fill it from the captures of step 5. Each capture gets a short bold caption naming what it proves, followed by its placeholder `<!-- Drop NN-name.png here -->`. Otherwise leave `<!-- Add screenshots here -->`.
   - **Test Scenarios** — Suggest concrete scenarios grounded in the actual changes (e.g., "Navigate to project settings and verify the new toggle works"), not generic ones.
   - **References** — Include the work item ID, any linked issues the user mentions, and any Sentry issue links/IDs (e.g., `SENTRY-ABC123` or Sentry URLs) referenced earlier in the conversation.

   Append a Claude Code session line at the bottom of the body.

5. **Capture screenshots** (only when the diff changes something the user sees, before creating the PR):
   - Write a temporary spec `apps/web-e2e/tests/zz-capture.spec.ts` that replays the user paths of the change, reusing the suite's fixtures and arrange helpers. At each moment that proves the change works, frame the proving elements in red and take a screenshot with the helper below.
   - Capture only real screens of the app. Never build a page (`page.setContent`, a table of API or database values…) to stage a proof: it looks like an app screen and misleads the reader. A proof that lives in saved data stays in the tests.
   - Choose few captures: one per requirement of the work item, usually 3 to 5, not every step of the path. Skip a moment that would look the same without the change, for example a value the browser already cleans on its own.
   - Number the captures in path order with a short name (`01-board-selection.png`, …).
   - Run it against the e2e stack: `E2E_KEEP_STACK=1 CAPTURE_DIR=<scratchpad>/captures pnpm --filter=web-e2e exec playwright test tests/zz-capture.spec.ts`.
   - Read every capture and check that the frames sit on the right elements; fix and rerun if not.
   - Move the spec out of the repo, to the scratchpad. Neither the spec nor the captures are committed.
   - The PR is not done until its images are in it. `gh` cannot attach images to a PR: once it is created, open the captures folder (`open <folder>`), ask the user to drag each image onto its placeholder, then check with `gh pr view` that the body shows them.

   The helper waits for dialogs and toasts to finish animating, otherwise the frames land in the wrong place:

   ```ts
   async function shoot(page: Page, name: string, ...locators: Locator[]): Promise<void> {
     await page.waitForTimeout(600);
     for (const locator of locators) {
       await locator.scrollIntoViewIfNeeded();
       await locator.evaluate((element) => {
         const rect = element.getBoundingClientRect();
         const frame = document.createElement("div");
         frame.className = "capture-frame";
         Object.assign(frame.style, {
           position: "fixed",
           left: `${rect.left - 6}px`,
           top: `${rect.top - 6}px`,
           width: `${rect.width + 12}px`,
           height: `${rect.height + 12}px`,
           border: "3px solid #e11d48",
           borderRadius: "10px",
           zIndex: "2147483647",
           pointerEvents: "none",
         });
         document.body.appendChild(frame);
       });
     }
     await page.screenshot({ path: `${process.env.CAPTURE_DIR}/${name}.png` });
     await page.evaluate(() => document.querySelectorAll(".capture-frame").forEach((frame) => frame.remove()));
   }
   ```

6. **Push and create** (in parallel where possible):
   - Push branch with `-u` if no upstream is set
   - Create PR via `gh pr create` using a HEREDOC for the body

7. **Return the PR URL** to the user.

## Example Title

```
[SILO-1146] fix: allow relative URLs for configuration_url and improve app tile visibility
```

## Guidelines

- Keep the description short: what changes for the user in a few bullets, the captures, the test scenarios. Leave out implementation details and any "points of attention" section unless the user asks for them.
- Use bullet points when listing multiple changes
- Focus on user-facing impact, not implementation details
- Don't fabricate test scenarios that aren't relevant to the actual changes

## Common Mistakes

- Summarizing only the latest commit instead of all commits on the branch
- Forgetting to check for an upstream before pushing
- Using a work item ID format that doesn't match the branch convention
- Wrapping the PR body in a code fence when passing it to `gh pr create`
- Putting a staged page (database or API values rendered as a table) among the screenshots
- Creating the PR with image placeholders and never getting the images into it
