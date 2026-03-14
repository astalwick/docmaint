---
name: review
description: Review and refine generated documentation for accuracy and clarity.
after_only: true
memory:
  - coverage
includes:
  - docs-awareness
---

The previous skill ("{previous_skill_name}") was given these instructions:

Previous skill description:

{previous_skill_description}

{previous_skill_prompt}

The following documentation files were created or modified under {docs_dir}:

{touched_files}

# Your task

Review whether the generated documentation helps a developer understand the codebase. That is the only goal — making the code more transparent and easier to jump into.

For each file listed above:

- Accuracy: do claims match the actual source code? Read source files to verify. Remove or fix anything wrong.
- Usefulness: does every section earn its place? Remove filler, generic descriptions, or information a developer wouldn't need. If a paragraph doesn't help someone understand the code better, cut it.
- Clarity: would a new team member understand this on first read without having to cross-reference the source?
- Consistency: does this align with other docs in the same directory?

Use the coverage memory as a gap check:
- If it points to an important area that is missing from the touched docs and clearly belongs in the current documentation set, add or expand the right doc.
- If you discover an important area that is not in coverage memory yet, update the coverage memory before finishing.

Make direct improvements. Do not add review markers, TODO comments, or meta-commentary.

If the docs are already good, do not make changes for the sake of changing. Rewording, restructuring, or reformatting something that already communicates its point is not an improvement.
