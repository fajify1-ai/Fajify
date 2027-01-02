# Customer mobile UI review guard

Scope: Fajify Customer Mobile QA branch only. The approved design is the
Customer App prototype and its implemented journey screens, not a prohibition
on legitimate fixes. Backend/API, security, accessibility and account data
changes are allowed. Never commit a password or hide code from maintainers.

## Normal developer workflow

- Keep changes small. Open a pull request to the agreed QA branch, noting the
  user-facing screens affected.
- Run the existing Customer regression tests plus the visual contract and
  Figma journey tests. CI renders the 48 numbered QA fixture screenshots and
  the additional Figma review captures, storing them as
  `customer-design-review-evidence` for comparison. These are synthetic widget
  fixtures, not live records or a physical phone.
- Check screenshots against the prototype and prior approved evidence: spacing,
  Montserrat fonts, red palette, rounded cards, safe areas, navigation, images,
  dialogs, light/dark theme and accessible controls. Review real account data
  separately without publishing it in QA artifacts.
- Obtain UI reviewer approval (Faith or a reviewer designated by the repository
  owner) for visual changes. Functional fixes that preserve approved appearance
  do not need a design redesign. No change to the company repository's
  permissions is made by this patch.

## Stable screenshot baseline

The initial CI run publishes the complete candidate manifest and images.
Do not approve hashes for dynamic dates, greetings, clocks, loading states,
random data or platform-dependent renders. Compare repeat renders using the
same pinned Linux Flutter SDK and dependencies before choosing a stable fixture.
Once the reviewer has checked the candidate images, run from
`apps/customer_mobile` with the exact approved CI screenshot directory:

```sh
python tool/customer_ui_baseline.py record --screens build/qa-screenshots \
  --baseline test/visual/approved-ui-baseline.json \
  --stable-screen 01-customer-sign-in-widget-fixture.png
```

Repeat `--stable-screen` for each reviewed deterministic fixture. The file
stores only approved screenshot hashes; no customer data, path secrets or
password. Commit it via an approved PR. Run the compare command in CI or locally
in the same rendering environment. A missing or changed approved screenshot
fails comparison; unapproved/dynamic screens are still review evidence, not
silent golden assertions.

Before a baseline exists CI explicitly reports that pixel assertions are
pending. Design-token and functional widget tests still run. CI never updates
the approved baseline automatically.

When a design change is intentional, include before/after image evidence and
the corresponding baseline update in an approved PR. A Flutter or runner update
may change rasterization and should follow the same procedure. Do not accept a
new baseline merely to make tests green.

## Enforcement

The repository owner can make the Customer QA workflow a required status
check and require an approved review before merging into the QA branch, using
GitHub branch protection/rulesets. Confirm the actual check name after the first
successful CI run. This needs owner/admin permissions; CI/reporting alone
does not prevent a collaborator from editing files or bypassing a review.
This patch does not change company-wide settings or block legitimate maintainers.
