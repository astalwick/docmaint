---
name: review
description: Review and refine generated documentation for accuracy and clarity.
after_only: true
effort: low
memory:
  - coverage
includes:
  - docs-awareness
  - coverage-discovery
---

The previous skill ("{previous_skill_name}") was given these instructions:

Previous skill description:

{previous_skill_description}

{previous_skill_prompt}

The following documentation files were created or modified under {docs_dir}:

{touched_files}

# Your task

Review whether the generated documentation helps a developer understand the codebase. That is the only goal — making the code more transparent and easier to jump into.

## Start with the diff

Before reading source files, do a diff on each touched doc file listed above. This tells you exactly what the previous skill changed. Focus your review primarily on the new or modified content — that's where errors and quality issues are most likely.

Do not re-verify unchanged sections unless something in the diff introduces a contradiction with them, or unless there is a clear issue.

## Review criteria (applied to the changed content)

- Accuracy: do the new or modified claims match the actual source code? Read the source files needed to verify the diff — avoid reading too much code.
- Usefulness: does the new content earn its place? Remove filler, generic descriptions, or information a developer wouldn't need.
- Clarity: would a new team member understand the changed sections on first read?
- Consistency: does the new content align with the rest of the doc and other docs in the directory?

## Coverage gap check

Use the coverage memory as a gap check:

- If it points to an important area that is missing from the touched docs and clearly belongs in the current documentation set, add or expand the right doc.
- If you discover an important area that is not in coverage memory yet, update the coverage memory before finishing.

## Guidelines

Make direct improvements. Do not add review markers, TODO comments, or meta-commentary.

If the docs are already good, do not make changes for the sake of changing. Rewording, restructuring, or reformatting something that already communicates its point is not an improvement.
