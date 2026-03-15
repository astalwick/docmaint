---
name: service-interactions
description: Document how services communicate across repositories.
allowed_targets:
  - "dmdocs/interactions.md"
output_mode: patch_or_create
scope: cross_repo
file_patterns:
  - "src/routes/**"
  - "src/api/**"
  - "src/clients/**"
  - "services/**"
  - "*.proto"
  - "*.graphql"
  - "openapi/**"
includes:
  - update-aware
  - docs-awareness
after:
  - review
---

# Purpose

Produce a single `interactions.md` document that maps how the services in these repositories communicate with each other.

Run context:

Repositories in scope:

{repos_in_scope}

Changed files by repo for this run, if any:

{changed_files_by_repo}

Docs directory: `{docs_dir}`

# What to produce

Cover:

- **Service map** — which repos/services exist and what each one is responsible for.
- **Communication patterns** — how services talk to each other (HTTP, gRPC, events, shared databases, etc.) and the direction of each dependency.
- **API contracts** — key endpoints, message schemas, or event types that form the contract between services.
- **Important request flows** — walk through two or three critical cross-service flows end-to-end (e.g., user signup, order placement).
- **Failure boundaries** — where retries, timeouts, circuit breakers, or fallback behavior exist. Where they don't but probably should.

# How to write

- Read the route handlers, API client modules, proto/GraphQL definitions, and OpenAPI specs across all repos in scope.
- Be concrete — reference actual file paths, endpoint names, and type definitions.
- Use a Mermaid sequence or flow diagram for the most important request flows.
- Keep it under 300 lines. This is a map, not an encyclopedia.

# Editing constraints

- Only write `interactions.md` under the configured docs directory.
- On update, prioritize sections affected by the changed files. If you notice something in the existing doc that is clearly wrong, missing, or confusing, fix it.
- Don't rewrite sections that are already correct and clear. Every change should make the doc more helpful to a developer trying to understand how these services talk to each other.
