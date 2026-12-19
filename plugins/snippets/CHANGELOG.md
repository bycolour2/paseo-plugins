# Changelog

## 0.2.0

- Built against `@getpaseo/plugin` 0.22.0 and `zod` 4.6.7, the exact `zod` version the SDK needs
  since 0.21.2.
- Paseo 0.22.0 adds workspaces without a project, so a workspace's project id and root path can be
  `null`. The project list for **Shows for** now skips those workspaces instead of failing to
  type-check, and falls back to the root path when a project has no display name.
- Package metadata for publishing: `repository`, and `LICENSE` and `README.md` in `files`; the
  package is no longer private.
- Screenshots in `media`.

## 0.1.0

- First version: snippets in a menu pill or as separate pills above the composer, placeholders,
  project scopes, import and export, and a picker for new workspaces and drafts.
