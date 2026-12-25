# Mobile layout and WCAG 2.1 AA

Status: frozen  
Owner: UI / UX Designer and QA Tester  
Applies to: `/`, `/book`, `/book/confirmed/[id]`, `/appointments`, `/login`, `/register`, `/dentist`, `/dentist/time-blocks`

This spec is the acceptance contract for the mobile layout and accessibility pass. Implementation, Vitest, Playwright, and axe-core checks must match it. API contracts under `/api/v1/*`, `BRIGHTSHINE_STAFF_ACCESS`, and `BRIGHTSHINE_DEMO_PATIENT_ACCESS` stay unchanged.

## Viewports

Every layout assertion in this spec runs at:

| Name | Width | Height | Why |
| --- | --- | --- | --- |
| Reflow minimum | 320 | 568 | WCAG 1.4.10 Reflow minimum width |
| Small phone | 375 | 812 | Common phone |
| Phone | 390 | 844 | Common phone |
| Tablet | 768 | 1024 | Tablet portrait |
| Desktop | 1280 | 800 | Desktop |

## 1. Zero horizontal overflow (WCAG 1.4.10)

At every viewport above, on every listed route:

- `document.documentElement.scrollWidth <= window.innerWidth`
- Every visible heading, subtitle, stepper, navigation control, and card has `getBoundingClientRect().left >= 0` and `getBoundingClientRect().right <= viewport.width`

No page may introduce a horizontal scrollbar to reveal clipped copy.

## 2. Unified single-row mobile header

On `/book`, `/appointments`, `/dentist`, and `/dentist/time-blocks`, below the `lg` breakpoint:

- The header is one row, `h-16`, and its rendered height is `<= 72px`.
- Left: Brightshine logo plus `Brightshine Dental`.
- Right: compact avatar or initials, plus a borderless `44×44px` hamburger.
- The hamburger uses `aria-label="Open navigation menu"` and `aria-expanded`.
- Opening it shows a slide-over drawer with:
  - the role’s navigation links
  - the signed-in user’s name and role
  - `Asia/Manila (UTC+8)`
  - `Log out`
- The drawer closes on link tap, backdrop tap, the close control, and `Escape`.
- The old two-row patient header is removed: no floating `Manila` pill, no inline `name / Patient` stack, and no bordered logout button in the top bar.

`/` keeps its existing single-row public header. `/login` and `/register` keep the auth frame and must still pass overflow, contrast, and landmark checks.

Desktop staff pages keep the `240px` left sidebar.

## 3. `/book` mobile layout

- The full-bleed photo header wraps its title and subtitle inside the content gutters. The subtitle, including the word `Manila`, is fully visible with no right-edge clipping.
- On viewports narrower than `sm`, the booking progress UI is a compact progress treatment plus `Step N of 4 · {label}`. It does not render four labeled pills in one overflowing row.
- On `sm` and wider, the four steps `1 Service`, `2 Dentist`, `3 Date & time`, and `4 Confirm` may appear in one row, still without overflow.
- The active step exposes `aria-current="step"`.
- Service, dentist, slot, and confirmation cards are `w-full min-w-0` inside symmetric `px-4` mobile gutters, with no rightward offset or clipping.

### Step 2 dentist option cards

Each `/book` Step 2 **Choose your dentist** option is a strict horizontal **Image (Left) | Text Detail (Right)** card.

- **Card shell:** `flex flex-row items-stretch overflow-hidden rounded-2xl bg-white shadow-[0_2px_12px_rgba(15,23,42,0.04)] p-0 w-full min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2`
- **Selected state:** `bg-[#F3F8F7] ring-2 ring-[#0F5C54]` and `aria-checked="true"`. An unselected card exposes `aria-checked="false"`. Selection uses radio semantics from section 3.2, not `aria-pressed`.
- **Left column (full-bleed portrait):** `w-28 sm:w-36 shrink-0`, containing `<img className="h-full w-full object-cover object-top block" />`. The portrait is flush to the card’s left, top, and bottom edges, with zero inner padding and zero inner rounding.
- **Right column (all text details together):** `flex-1 min-w-0 p-4 sm:p-5 flex flex-col justify-center gap-1`, containing:
  - Name: `text-base sm:text-lg font-semibold text-slate-900`
  - Specialty: `text-sm font-medium text-[#0F5C54]`
  - Hours: `text-xs sm:text-sm text-slate-600 mt-1`. On the selected wash `#F3F8F7`, `text-slate-500` is `4.48:1`, so hours use `text-slate-600` to meet `4.5:1`.
- Geometry: the portrait’s right edge is at or left of the text column’s left edge (`image.right <= textColumn.left`). The portrait’s left, top, and bottom edges match the card shell.
- These cards stay inside the viewport with zero horizontal overflow down to `320×568`, and the Step 2 view reports zero WCAG 2.1 AA axe violations.

## 3.2 Selectable option affordance

`/book` Step 1 **Choose a service** and Step 2 **Choose your dentist** make each option visibly selectable.

### Circular radio indicator

Every service card, and the top-right of every dentist card’s right text column, shows an explicit `20×20px` circular radio indicator.

- **Unselected:** `h-5 w-5 rounded-full bg-[#F3F5F4] ring-[1.5px] ring-slate-300 shrink-0`
- **Selected:** a filled `bg-[#0F5C54]` circle with a white `12px` `Check` icon (`aria-hidden="true"`), plus a soft teal wash on the card (`bg-[#F3F8F7] ring-2 ring-[#0F5C54]`)

### Micro-cue and visual anchor

- Under `Choose a service`, the page shows `Select one treatment to continue.` (`text-xs sm:text-sm text-slate-600`). `text-slate-500` on the `#F3F5F4` page background is `4.34:1`, so the cue uses `text-slate-600` to meet `4.5:1`.
- Beside each service title, a `36×36px` soft teal icon badge (`bg-[#EAF4F2] text-[#0F5C54] rounded-xl shrink-0`) anchors the row. Duration is a compact pill (`bg-[#F3F5F4] text-slate-700 text-xs font-medium px-2 py-0.5 rounded-full`).
- Under `Choose your dentist`, the page shows `Select one dentist to continue.` (`text-xs sm:text-sm text-slate-600`).
- Dentist cards keep the horizontal **Image (Left) | Text Detail (Right)** layout. The `20×20px` circular radio indicator sits at the top-right of the right text column.

### Tactile interaction and radio semantics

- Option cards use `cursor-pointer hover:shadow-[0_6px_20px_rgba(15,23,42,0.07)] active:scale-[0.99] transition` and `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2`.
- The Step 1 and Step 2 card lists use `role="radiogroup"` with `aria-labelledby` pointing at the step heading.
- Each option card uses `role="radio"` and `aria-checked={isSelected}`. Cards do not use `aria-pressed`.
- Tapping a service card or a dentist card changes that card’s `aria-checked` from `"false"` to `"true"`.
- These steps keep zero horizontal overflow from `320×568` through `1280×800` and report zero WCAG 2.1 AA axe violations.

## 3.1 Booking confirmation screen

`/book/confirmed/[id]` is a compact confirmation view. The post-booking screen uses this type scale, spacing, and status treatment.

### Compact mobile type scale

- **Title:** `text-xl sm:text-2xl font-semibold tracking-[-0.02em]`. It fits on one line beside a compact `32×32px` check icon badge.
- **Time:** `text-xl font-semibold tabular-nums` (for example `9:00 AM`).
- **Date and range on one line:** `text-xs sm:text-sm text-slate-500 tabular-nums` (for example `Mon, Dec 28, 2026 · 9:00–9:45 AM`).
- **Service:** `text-base font-semibold text-slate-900`.
- **Dentist row:** `32×32px` circular avatar plus `text-sm text-slate-700`.
- The two policy and tracking paragraphs collapse into one concise `text-sm text-slate-500` line: `Pending clinic confirmation. You can reschedule or cancel up to 12h before your visit in My Appointments.`

### Inline borderless Pending status pill

- The stretched full-width bordered `Pending` bar is replaced by a compact inline borderless pill: `inline-flex w-fit items-center gap-1.5 bg-[#FEF3C7] text-[#92400E] text-xs font-semibold px-2.5 py-1 rounded-full`.
- The pill has zero border and a subtle `6px` `#D97706` dot.
- It sits inline beside the appointment header or time row.
- The shared status badge never stretches full-width for `Pending` or any other status. At `390×844` and `320×568`, the rendered badge width is less than half the confirmation card width (`badge.width < card.width * 0.5`).

### Compact card rhythm and bottom-nav clearance

- Outer card: `px-4 py-5 sm:p-6 space-y-4`, with a soft `#F7F9F8` inner summary block (`rounded-xl p-4 space-y-3`). The tighter horizontal padding keeps the title and the date-and-range line on one line at `320×568`.
- The Pending pill sits beside the time. The date and range use the full summary width beneath that row.
- The primary CTA is a full-width `h-11` `View My Appointments` control (`w-full`).
- Mobile patient pages add `pb-24` (or equivalent safe bottom clearance) on `<main>` so `View My Appointments` is fully visible above the fixed bottom tab bar. Once the CTA is scrolled into view, `cta.bottom <= bottomNav.top`.
- At `390×844` and `320×568`, the confirmation view has zero horizontal overflow (`scrollWidth <= innerWidth`) and zero WCAG 2.1 AA axe violations.

## 4. Photographic banners and contrast

- Landing and patient photographic banners use a full-width dark scrim of at least `bg-[#0B2E2A]/75`.
- Overlaid white headlines and subtitles meet WCAG 2.1 AA contrast of at least `4.5:1` against the scrimmed photo.
- Body text, muted labels, badges, and button labels meet `4.5:1`. Large text and UI control boundaries meet `3:1`.
- Placeholder and secondary slate text is darkened wherever it currently fails that ratio.

## 5. WCAG 2.1 AA structure and interaction

Every listed route:

- Has semantic landmarks: `<header>` where a page header exists, `<nav aria-label>` for navigation, `<main>`, and `<footer>` where the page has a footer.
- Has exactly one `<h1>` and a heading order that does not skip levels.
- Gives every icon-only button an accessible name via `aria-label`, and marks decorative icons `aria-hidden="true"`.
- Associates form controls with visible `<label>` elements.
- Shows a visible keyboard focus style of `focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2` on interactive controls.
- Uses touch targets of at least `44×44px` on mobile for primary controls, including the hamburger, drawer links, and booking actions.

axe-core is run with tags `wcag2a`, `wcag2aa`, `wcag21a`, and `wcag21aa`. Each listed route must report zero violations.

## 6. Test and CI gate

Order of work: this spec, then failing tests, then the fix, then CI.

- Vitest covers header/drawer behavior, the booking stepper, the staff date bar, the Step 1 service option cards, the Step 2 dentist option cards, and the booking confirmation card, plus existing unit tests.
- Playwright (`@playwright/test`) plus `@axe-core/playwright` covers the routes and viewports in this spec, including radiogroup and `aria-checked` selection on `/book` Steps 1 and 2, the horizontal dentist card geometry, and the confirmation view at `390×844` and `320×568`.
- E2E auth uses a disposable registered patient or runtime test secrets from the environment. Production secret values are never committed.
- GitHub Actions runs lint, typecheck, Vitest, Playwright including axe-core WCAG 2.1 AA, and the production build. A failure in any of those blocks the pull request.
