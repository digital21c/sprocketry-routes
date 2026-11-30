# Feature design notes

One file per feature: `docs/features/<feature>.md`. The product manager approves each note before building starts (CLAUDE.md, "Feature workflow").

Each note covers:

1. **Purpose:** what the feature is for, in one or two sentences.
2. **Behaviour:** what readers and editors see and can do.
3. **Settings and shortcode attributes,** with defaults and allowed ranges (see "Data integrity").
4. **UI:** layout, wording and states (loading, empty, error).
5. **Edge cases and failure behaviour.**
6. **Acceptance criteria:** numbered and testable. Each one maps to at least one named test.
7. **Out of scope** for this feature.
