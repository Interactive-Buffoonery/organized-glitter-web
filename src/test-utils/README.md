# Test utilities

Follow the [testing guide](../../.agents/skills/writing-tests/SKILL.md) when choosing what to cover.

Use `renderWithProviders(component)` or `renderHookWithProviders(hook)` from
`@/test-utils` when a test needs React Query and a memory router. Each render
gets a fresh query client with retries disabled. Pass `{ queryClient }` from
`createTestQueryClient()` to seed or inspect the cache. Pass
`{ initialRoute: '/overview' }` to start on a specific page.

`createMockProject(overrides)` and `createMockUser(overrides)` return fixture data.
Import `within` from `@testing-library/react`.

## Long form tests

Vitest cannot cancel a timed-out test's pending `userEvent` steps, so a late step that searches
the whole document can drive the next test's form. In long form tests, import these from
`@/test-utils/scopedInteractions`:

- Query through `within(view.container)`, or through the captured dialog for portal drawers.
- `openControlledPopup(user, trigger)` - Open a Radix Select, Popover, or Dialog and query only
  the popup that trigger controls
- `findOwnedDialog(owner, name, role)` - Find a portal dialog that is not linked by
  `aria-controls`, only while its opener is still rendered
- `pasteIntoField(user, field, text)` - Enter long text when the test checks values, not
  keystrokes
- `typeIntoField(user, field, text)` - Type key by key when keystrokes matter, stopping if the
  field loses focus
