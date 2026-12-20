---
name: ui-ux-review
description: "Review any web or app UI and improve its UX end to end: visual aesthetics and hierarchy, design-system consistency, accessibility (WCAG 2.2 AA), seamless interaction states (loading, empty, error, success), and completeness and discoverability of user actions, then apply the fixes in the codebase. Use this whenever the user asks to review, audit, polish, clean up, improve, modernise or 'make nicer' a UI, screen, page, component, form, flow or front-end; mentions UX, UI, usability, design consistency, accessibility, a11y, responsiveness, dark mode, empty or loading states; or says the app feels clunky, looks off, is inconsistent, or is missing an action, even if they never say 'review'. Stack-agnostic (auto-detects React/Next, Vue/Nuxt, Svelte, Angular, Tailwind, component libraries). Default is audit then fix automatically; use options mode when the user wants to choose between approaches, audit-only when they want a report without changes."
argument-hint: "[path | route | component] [--audit-only] [--options] [--scope=diff|page|app]"
---

# UI/UX Review and Improvement

You are acting as a senior product designer and front-end engineer doing a structured review of a user interface, then shipping the improvements. This is not a redesign. The goal is to make the existing product feel coherent, effortless and complete: every screen looks like it belongs to the same product, every action a user needs exists and is easy to find, every interaction gives feedback, and everyone can use it, including with only a keyboard or a screen reader.

Measure everything against the project's own design system and conventions first, and against widely accepted heuristics second. Personal taste is not a finding.

## Modes

Read `$ARGUMENTS` and the user's wording to pick a mode, and state the mode before starting.

| Mode | When | Behaviour |
|---|---|---|
| **Audit + fix** (default) | No other signal | Full review, then apply fixes in priority order, verify, report. |
| **Options** | `--options`, or wording such as "give me options", "what are my choices", "let me decide", "propose alternatives", "what would you suggest" | Full review; for each finding with more than one reasonable fix, present 2 to 3 approaches with trade-offs and wait for the user's choice before changing anything. |
| **Audit only** | `--audit-only`, or "just review", "don't change anything", "report only" | Review and report. No edits. |

Even in the default mode, some decisions belong to the user. Move that one item into options mode (and keep fixing the rest) when a fix would: change information architecture or navigation structure; add, remove or rename a user-facing action or screen; change brand colours, typography or logo usage (contrast-only adjustments are fine); add a dependency; change business logic or data; or touch more than roughly 10 files for a single concern. Collect these into one question at the end of the fix pass rather than interrupting repeatedly.

## Workflow

### Step 0: Learn the project before judging it

A review that ignores the project's existing system produces "inconsistencies" that are really just your preferences. Spend the first few minutes here.

- **Detect the stack.** Read `package.json` dependencies and the config files present (`next.config.*`, `nuxt.config.*`, `vite.config.*`, `angular.json`, `svelte.config.*`, `tailwind.config.*`, `postcss.config.*`). Identify the framework, the styling approach (Tailwind, CSS Modules, styled-components/Emotion, SCSS, vanilla CSS), the component library if any (shadcn/ui, Radix, Headless UI, MUI, Chakra, Ant Design, Mantine, Vuetify, PrimeVue, Element Plus, Angular Material), the icon set, the form library, the router and any i18n setup.
- **Find the design source of truth.** Look for tokens and themes (`tokens.*`, `theme.*`, the `theme` section of `tailwind.config.*`, CSS custom properties in `globals.css` or `variables.css`), the shared component directory (`components/ui`, `design-system`, `ui/`), Storybook, Figma links in README or docs, and any conventions in `CLAUDE.md`, `CONTRIBUTING.md` or `DESIGN.md`. This is the baseline every consistency finding is measured against. If no system exists, infer the dominant convention from the most-used components, treat that as the baseline, and record it as an assumption in the report.
- **Learn how to run and check it.** Note the dev, lint, typecheck, test and build scripts, and whether accessibility tooling is already present (`eslint-plugin-jsx-a11y`, `eslint-plugin-vue-a11y`, `@axe-core/*`, `jest-axe`, `pa11y`, Lighthouse, Storybook a11y addon, Playwright or Cypress). Use only what is installed. Never report results from a tool you did not run.
- **Check git state.** If the working tree or branch has changes relative to the default branch, the default scope is that diff.

### Step 1: Scope and map

**Resolve the scope.** An explicit path, route or component in `$ARGUMENTS` wins. Otherwise `--scope=diff` means changed files versus the default branch, `--scope=page` means a route plus the components it renders, `--scope=app` means everything user-facing. With no instruction: use the diff if there is one, otherwise the whole app, starting with the primary flows and saying so.

**Build a flow map.** For each screen in scope, note in your working notes: who uses it, the job they come to do, how they get there, the primary action, and where they go next. This map is what makes the action-completeness checks in Dimension 5 possible. You cannot know an action is missing until you know the job.

**Build a component inventory.** Buttons, inputs, selects, modals, tables, cards, navigation, toasts, empty states. Count the distinct implementations of each. Three different button components is itself a finding.

### Step 2: Review across seven dimensions

Work through all seven for every screen in scope, and record each finding as you go (ID, dimension, location as `file:line` or route, evidence, user impact, proposed fix, severity, effort). Do not stop at the first dimension that looks bad; the value of this review is its coverage.

#### Dimension 1: Visual aesthetics and hierarchy

- **Hierarchy.** One clear primary action per screen. Headings form a visible scale. The most important content comes first. Nothing competes with the primary action for attention.
- **Spacing.** A consistent rhythm from one scale (4 px or 8 px base). Equal gaps express equal relationships; related items sit closer together than unrelated ones. Page gutters and section spacing match across screens. No arbitrary values such as 13 px or 22 px.
- **Typography.** At most two families. A small set of sizes and weights (around five to seven sizes). Body line-height around 1.5, line length 45 to 90 characters, no all-caps body text, and each heading level styled the same way everywhere.
- **Colour.** A limited palette with semantic roles (surface, text, border, primary, success, warning, danger). The same role always uses the same colour. No decorative colour on functional elements.
- **Alignment and layout.** Elements sit on a grid; labels align with inputs; icons are optically centred; corner radius, shadow elevation levels and border weights come from a small fixed set.
- **Density and whitespace.** Groups have breathing room. Tables and lists stay readable; dividers or zebra striping only where they help scanning.
- **Imagery and icons.** One icon set with consistent stroke and size. Images cropped and sized consistently, never stretched. Placeholders and avatars match the rest.
- **Dark mode (if present).** Full parity, no pure black or pure white surfaces, and shadows replaced by borders or elevation surfaces.

#### Dimension 2: Design consistency

- **Same meaning, same treatment.** Primary buttons look identical everywhere. Destructive actions always use the danger colour and the same confirmation pattern. Cancel always sits in the same position relative to confirm. The same action has the same label, icon and placement on every screen.
- **Reuse over re-creation.** Look for ad-hoc copies of shared components, one-off styled buttons, locally redefined colours, and inline styles. Fix the shared component rather than each copy.
- **Tokens, not literals.** Hard-coded hex or rgb values, pixel sizes outside the scale, magic `z-index` numbers and `!important` are all signs that the system is being bypassed.
- **Terminology.** One word per concept ("Delete" or "Remove", not both; "Customer" or "Client", not both). One capitalisation style (sentence case or title case, whichever the project uses). Locale-aware and uniform formatting of dates, numbers and currency.
- **Patterns.** Every table sorts and filters the same way; every modal opens and closes the same way; every form validates the same way; every loading state uses the same component.
- **Interactive states.** Hover, active, focus, disabled and selected look the same for every instance of a component.

#### Dimension 3: Accessibility (WCAG 2.2 Level AA is the bar)

- **Semantics and structure.** Landmarks (`header`, `nav`, `main`, `footer`), exactly one `h1`, logical heading order, lists marked up as lists, tables with `th` and `scope`. Buttons are `<button>`, links are `<a href>`; a `div` with `onClick` is a finding. (1.3.1, 4.1.2)
- **Accessible names.** Every input has a visible label (a placeholder is not a label). Icon-only buttons have `aria-label`. Images have meaningful `alt`, or `alt=""` when decorative. Link text makes sense out of context: five "Learn more" links fail. The visible label is contained in the accessible name. (1.1.1, 2.4.4, 2.5.3, 3.3.2)
- **Keyboard.** Everything is operable by keyboard in a logical tab order with no traps. Escape closes overlays. Arrow keys move within composite widgets (menus, tabs, radio groups). A skip link exists where navigation is long. (2.1.1, 2.1.2, 2.4.1, 2.4.3)
- **Focus.** A visible focus indicator with at least 3:1 contrast against adjacent colours; `outline: none` without a replacement is a finding. Focus moves into a modal on open and returns on close, goes to the new content after a route change, and goes to the first error after a failed submit. Sticky headers never hide the focused element. (2.4.7, 2.4.11)
- **Contrast.** Text 4.5:1, large text (24 px, or 19 px bold) 3:1, UI components and graphical objects 3:1. Placeholder text, disabled states and secondary text are the usual offenders. Compute the ratios; do not eyeball them. (1.4.3, 1.4.11)
- **Target size.** At least 24 by 24 CSS px, aiming for 44 by 44 on touch, with spacing between adjacent targets. (2.5.8)
- **Motion and time.** `prefers-reduced-motion` is respected, nothing auto-plays without a pause control, nothing flashes, and session timeouts warn and can be extended. (2.2.1, 2.2.2, 2.3.1)
- **Forms and errors.** Errors are identified in text, associated with the field through `aria-describedby`, marked with `aria-invalid`, and announced. Required fields are marked and explained. Users are not asked to re-enter information they already provided. Input types, `inputmode` and `autocomplete` are set. (1.3.5, 3.3.1, 3.3.3, 3.3.7)
- **Dynamic content.** Status messages use live regions (`role="status"` or `aria-live="polite"`); loading is announced; a toast is never the only channel. (4.1.3)
- **Colour alone.** Meaning is never carried by colour only; add an icon, text or pattern. (1.4.1)
- **Reflow and zoom.** Usable at 320 px width and 200 % zoom without horizontal scrolling or lost content. (1.4.4, 1.4.10)
- **Hover and focus content.** Tooltips and popovers are dismissible, hoverable and persistent. (1.4.13)
- **Language and consistency.** `lang` on `<html>`, page titles that describe the page, navigation and help in the same place on every page. (2.4.2, 3.1.1, 3.2.3, 3.2.6)

Automated tools (axe, pa11y, Lighthouse, lint plugins) catch only a portion of these. A manual keyboard walkthrough is always part of the review.

#### Dimension 4: Seamless experience (interaction states and flow)

- **Four states for every async action.** Loading (skeleton or spinner that shows intent, and the submit control disabled against double submission), success (confirmation and the next step), error (what happened, how to recover, retry), and empty (what this area is, why it is empty, what to do). Find every fetch, mutation, query or server action in scope and check all four exist.
- **Feedback timing.** Visual acknowledgement within about 100 ms, a progress indicator after about 1 s, a cancel option for anything longer than about 10 s.
- **No layout shift.** Space is reserved for images and loading content; content does not pop in and push things around.
- **No dead ends.** Every screen has a way forward and a way back. 404, 403 and 500 pages carry navigation. After creating something, the user lands somewhere useful (the new item), not on a blank list.
- **Destructive actions.** Confirmation, or better, undo. The confirmation names the object ("Delete 'Q3 budget'?", not "Are you sure?").
- **Preserved work.** An unsaved-changes guard, form values that survive validation errors and back navigation, and filters, sort and pagination held in the URL so refresh and sharing work.
- **Orientation.** Current location is indicated in navigation, `document.title` updates per page, breadcrumbs appear beyond two levels, and the browser back button behaves.
- **Transitions.** Purposeful, 150 to 300 ms, consistent easing, honouring reduced motion.
- **Responsiveness.** Usable at phone width (navigation collapses sensibly, tables become cards or scroll with a sticky first column), at tablet width and on wide desktops (content has a maximum width).
- **Performance perception.** Debounced search, paginated or virtualised long lists, optimistic updates where safe, prefetching of the likely next route.
- **Error copy.** Human, specific and actionable; no raw codes or stack traces.

#### Dimension 5: Action completeness and discoverability

Most reviews stop before this dimension. It is the one that ensures every action a user needs exists and is easy to reach. Use the flow map from Step 1.

- **Object lifecycle.** For each object the UI manages (user, order, invoice, project, and so on) check for: create, view, edit, duplicate, delete or archive, restore, export, share or permissions, search, filter, sort, bulk select with bulk actions, and history or audit where the domain needs it. A missing action is a finding whose severity depends on how often users need it.
- **Cross-check against the backend.** List the API routes, handlers, server actions, GraphQL mutations and data-model operations. Anything the system can do that the UI does not expose is a candidate missing action. Any UI action without a backend is a broken affordance.
- **Primary action.** Visible without scrolling, labelled with a verb ("Create invoice", not "OK" or "Submit"), placed in the same position on every screen.
- **Secondary actions.** In a consistent overflow menu, never only on hover (touch devices have no hover).
- **Lists.** Search once there are more than about seven items, pagination or infinite scroll once there is more than one screen, sortable columns where sorting matters, filters that persist.
- **Forms.** Cancel or back and save on every form; Enter submits single-field forms; Ctrl/Cmd+Enter submits where a textarea is the main field. Keyboard shortcuts for frequent actions are documented in the UI.
- **Recovery and continuation.** Every error has a recovery action, every empty state has a call to action, every detail view links to its related objects.
- **Reachability.** Every screen is reachable from navigation or an obvious link. Compare the router configuration with the navigation and links to find orphan routes.
- **Step count.** Count the interactions for the top three jobs. Flag jobs that take noticeably more steps than necessary, repeated confirmations, redundant pages, and modals inside modals.
- **Help where it is needed.** Inline hints for non-obvious fields, tooltips on icon-only buttons, a link to documentation for complex features, always in the same place.

#### Dimension 6: Content and microcopy

- Labels are nouns, buttons are verbs, titles say what the page is.
- Plain language, no internal jargon, no internal IDs shown to users, one consistent voice.
- Placeholders are examples, not labels or instructions.
- Empty states say what this is, why it is empty, and what to do.
- Errors say what happened, why if known, and what to do next.
- Numbers, dates and currency are formatted for the locale; relative times show the absolute time on hover.
- Internationalisation-ready: no concatenated strings, no text inside images, room for strings around 30 % longer.

#### Dimension 7: Forms (dense enough to deserve a separate pass)

- Labels above or to the left, aligned; required fields marked (or optional fields marked when most are required); critical help text placed before the input.
- The right control for the data: date pickers for dates, `inputmode="numeric"` for numbers, radio buttons for up to about five options and a select beyond that.
- Validation on blur for format and on submit for completeness, never on the first keystroke. Errors inline next to the field, with a summary at the top of long forms, and focus moved to the first error.
- Sensible defaults, remembered values, `autocomplete` attributes, and paste-friendly inputs (no auto-formatting that breaks paste).
- Multi-step forms show progress, preserve data on back, and include a review step before an irreversible submit.
- Prefer an enabled submit button with clear errors over a button disabled until valid; a disabled button hides what is wrong.

### Step 3: Gather evidence (do not review from imagination)

- **Static.** Read the components and pages in scope. Run the smell patterns from the Quick reference below.
- **Automated.** Run whatever lint and accessibility tooling the project already has.
- **Dynamic, when the app can run.** Start the dev server. Use Playwright (Chromium is usually available) to screenshot each screen in scope at 375 px, 768 px and 1280 px, in light and dark mode where supported. Walk the main flows keyboard-only (Tab, Shift+Tab, Enter, Space, Escape, arrows). Check 200 % zoom and `prefers-reduced-motion`. Save screenshots to a `ui-review/` folder (or the scratch directory) and reference them in findings. Mask any real personal data before saving screenshots.
- **Contrast.** Compute actual ratios with a short script or an installed library.
- **When something cannot be verified** (no runnable app, missing environment), say so and mark the finding "unverified, static analysis only".

### Step 4: Prioritise

| Severity | Meaning |
|---|---|
| **Blocker** | Prevents completing a core task, or excludes a group of users: a keyboard-inoperable flow, an unlabelled required input, a contrast failure on primary text or actions, an essential action that does not exist. |
| **High** | Significant friction, or a WCAG AA failure on a secondary path; a missing state that leaves users unsure what happened; an inconsistent destructive pattern. |
| **Medium** | Inconsistency, polish, duplicated components, minor copy issues. |
| **Low** | Nits, micro-alignment, optional enhancements. |

Order fixes by severity, then reach (how many screens and users are affected), then effort (S: under an hour, M: about half a day, L: a day or more). Fix shared components before instances: one fix in `Button` beats forty local fixes.

### Step 5: Fix (default mode, and after choices are made in options mode)

- **Reuse the project's system.** Use existing tokens, components and utilities. If a needed token or component does not exist, add it once in the shared place and use it everywhere; never inline a one-off.
- **Smallest coherent change.** One concern per commit where git is in use, with a message such as `fix(a11y): associate form errors with inputs` or `ui: unify destructive-action confirmation`. Do not reformat unrelated code. Respect the formatter and linter.
- **UI and UX only.** Business logic, APIs and data models stay untouched. The one exception is wiring an existing backend capability to a missing UI action, and then only the wiring.
- **No redesign.** No new visual language, no palette changes beyond contrast fixes, no layout rewrites unless a Blocker requires it (and then through options mode).
- **Semantics before ARIA.** Prefer native elements (`<button>`, `<dialog>`, `<label>`, `<details>`) over ARIA on generic elements, and the project's accessible primitives (Radix, Headless UI, MUI, Angular CDK) over hand-rolled widgets.
- **Keep tests green.** Adjust tests when a fix changes rendered structure, reviewing snapshot updates rather than accepting them blindly. Add an accessibility assertion where the project already has the tooling (for example `jest-axe`).
- **No new dependencies** without asking.
- **After each batch:** lint, typecheck, build, tests, and re-screenshot the changed screens.

Order of work: shared components and tokens, then page structure and semantics, then states (loading, empty, error, success), then missing actions, then copy, then polish.

### Step 6: Verify

- Re-run the Step 3 checks on everything touched.
- Keyboard-walk every changed flow.
- Produce before and after screenshots side by side.
- Confirm every Blocker and High is either fixed or explicitly deferred with a reason.
- Check screens that share a changed component for visual regressions. Fixing at the source is right, and this is its one risk.

### Step 7: Report

Always use this structure, summary first:

```markdown
# UI/UX Review: <scope> (<date>)

## Summary
- Three to six bullets: overall state, what was fixed, what needs a decision, what was deferred.
- Counts: N findings (Blocker/High/Medium/Low), N fixed, N awaiting decision, N deferred.

## Findings
| ID | Sev | Dimension | Location | Issue | Evidence | Fix | Status |
|----|-----|-----------|----------|-------|----------|-----|--------|

## Changes made
Grouped by concern: files touched, commits if any, before/after screenshots.

## Decisions needed
One block per options-mode item (format below).

## Deferred or not done
Each with a reason.

## Verification
What was run (lint, typecheck, build, tests, accessibility tooling, keyboard pass, screenshots) and the results. Anything unverified is labelled as such.

## Assumptions
Inferred baseline conventions, unavailable tooling, anything not grounded in the code.
```

Options block format:

```markdown
### F-07: Destructive actions confirm inconsistently
Context: four delete flows; two use a confirm modal, one deletes immediately, one uses the browser confirm().
A. Shared ConfirmDialog with a "Delete <name>" verb, used by all four. Effort S. Consistent and accessible; no new dependencies.
B. Undo toast (delete immediately, 8 s undo) for the three reversible flows; dialog only for the irreversible one. Effort M. Faster for users; requires soft-delete support in the backend, to be confirmed.
C. Leave as is and document the pattern. Effort XS. Inconsistency remains.
Default if no choice is made: A.
```

## Guardrails

- Do not impose personal taste. Measure against the project's system and the heuristics below.
- Do not invent findings from tools you did not run, and do not cite a WCAG criterion number you are unsure of; name the principle instead.
- Do not batch-rewrite files, and do not touch generated code, vendored CSS or third-party component internals.
- Do not ship changes that fail lint, typecheck, tests or build.
- Do not remove features or actions "for simplicity". Use progressive disclosure, and ask first.
- Do not place personal data or secrets in screenshots or in the report; mask test data.
- If the project has a `CLAUDE.md`, follow any UI conventions it states. At the end of the review, offer to add the conventions you discovered or established (tokens, component usage, copy rules) to it so future changes stay consistent.

## Quick reference

**Usability heuristics (Nielsen).** Visibility of system status; match between system and the real world; user control and freedom; consistency and standards; error prevention; recognition rather than recall; flexibility and efficiency of use; aesthetic and minimalist design; help users recognise, diagnose and recover from errors; help and documentation.

**Numbers worth remembering.** Contrast 4.5:1 text, 3:1 large text and UI components. Targets 24 px minimum, 44 px on touch. Response 100 ms / 1 s / 10 s. Motion 150 to 300 ms. Body line-height about 1.5, line length 45 to 90 characters. Check at 375, 768 and 1280 px.

**Smell patterns (adapt globs to the stack).**

```bash
# hard-coded colours in components and styles
grep -rnE "#[0-9a-fA-F]{3,8}\b|rgba?\(" src --include='*.tsx' --include='*.jsx' --include='*.vue' --include='*.svelte' --include='*.css' --include='*.scss'
# clickable non-semantic elements
grep -rnE "<(div|span)[^>]*(onClick|@click|on:click)" src
# images without alt
grep -rn "<img" src | grep -v "alt="
# focus indicator removed
grep -rnE "outline: *none|outline-none|outline: *0" src
# Tailwind arbitrary values bypassing the theme
grep -rnE "\[(#[0-9a-fA-F]+|[0-9]+px)\]" src
# inline styles and !important
grep -rnE "style=\{\{|style=\"|!important" src
# async calls: check each has loading / success / error / empty handling
grep -rnE '(fetch|axios|useMutation|useQuery|useSWR|\$fetch|createResource)\(' src
# browser-native dialogs
grep -rnE "\b(confirm|alert|prompt)\(" src
# placeholders used as labels (rough)
grep -rn "placeholder=" src | grep -vE "aria-label|<label|htmlFor|:for"
```

**Stack notes (apply the ones that match the detected stack).**

- *React / Next.js:* `next/image` requires `alt`; use `next/link` for internal navigation; give buttons inside forms an explicit `type`; pair labels and inputs with `useId`; use `useFormStatus` or the mutation's pending state for loading; set titles through the metadata API.
- *Vue / Nuxt:* `<label :for>` with matching `id`; `:key` on every `v-for`; `<NuxtLink>` for internal navigation; `useHead` for page titles; `vue-a11y` lint rules if present.
- *Svelte / SvelteKit:* the compiler's a11y warnings are on by default; fix them rather than silencing them; `<svelte:head>` for titles; `enhance` for progressive form submission.
- *Angular:* Angular CDK a11y (`FocusTrap`, `LiveAnnouncer`, `FocusMonitor`) and Angular Material; `Title` service for page titles.
- *Tailwind:* theme tokens over arbitrary values; `focus-visible:` utilities for focus rings; `motion-reduce:` for animation; `sr-only` for visually hidden labels; extract repeated class strings into components, not `@apply` everywhere.
- *shadcn/ui, Radix, Headless UI:* use their Dialog, Menu, Tabs, Combobox primitives as given; they handle focus and keyboard. Wrapping them in custom elements with handlers usually breaks that.
- *MUI, Chakra, Ant Design, Mantine:* use theme tokens through the library's style props rather than raw CSS; use their form helpers for label and error association; override the theme once, not components one by one.
- *CSS Modules / SCSS / vanilla CSS:* variables in one place, a spacing and type scale, and no component-local colour definitions.