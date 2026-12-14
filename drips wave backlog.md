# FaniLab Backend — Engineering Issue Backlog

**Repository:** `https://github.com/fanilabs/backend`  
**Baseline Commit:** `main` branch (`ae7efe5`)  
**Original Draft Count in Backlog:** 100 issue drafts  
**Published Issues (Session 1):** 50 issues successfully published to GitHub (Issues #334 – #383)  
**Published Issues (Session 2):** 87 issues successfully published to GitHub (Issues #384 – #470)  
**Published in Sessions 1 and 2:** 137 issues

**Status:** 9 unpublished drafts.

---

## Unpublished Dripswave issues

### 002. Preserve Unicode letters in Markdown heading fragments

#### Summary

Preserve Unicode letters in Markdown heading fragments.

#### Current Behavior

slugify strips characters outside the ASCII word class.

#### Problem / Motivation

A translated heading can lose its entire fragment during validation.

#### Proposed Changes

- Use GitHub-compatible Unicode slug handling and decode linked fragments before comparison.

#### Acceptance Criteria

- [ ] A percent-encoded link to a heading containing Japanese letters resolves.

#### Technical Context

Update `scripts/check-doc-links.mjs`.

#### Testing Requirements

Cover accented Latin text, Japanese text and punctuation around both.

### 003. Validate angle-bracket Markdown destinations containing spaces

#### Summary

Validate angle-bracket Markdown destinations containing spaces.

#### Current Behavior

extractLinks stops scanning a destination at whitespace.

#### Problem / Motivation

Links to repository files with spaces in their names can escape validation.

#### Proposed Changes

- Recognize angle-delimited destinations and report the source line on failure.

#### Acceptance Criteria

- [ ] A missing file referenced as <two words.md> fails the check.

#### Technical Context

Update `scripts/check-doc-links.mjs`.

#### Testing Requirements

Exercise existing and missing space-containing paths alongside an ordinary link.

### 006. Match fenced block closers to their opening delimiter

#### Summary

Match fenced block closers to their opening delimiter.

#### Current Behavior

The checker toggles fence state whenever a line starts with either supported fence marker.

#### Problem / Motivation

A shorter or different marker inside an example can expose literal links and hide real headings that follow.

#### Proposed Changes

- Track opening marker type and length for both heading and link extraction.

#### Acceptance Criteria

- [ ] A triple backtick inside a four-backtick example does not end the example.

#### Technical Context

Update `scripts/check-doc-links.mjs`.

#### Testing Requirements

Place a broken real link after the valid closing fence and verify its line is reported.

### 007. Check explicit HTML anchors in Markdown documents

#### Summary

Check explicit HTML anchors in Markdown documents.

#### Current Behavior

collectAnchors reads ATX headings only.

#### Problem / Motivation

Stable named anchors used independently of heading wording cannot pass the checker.

#### Proposed Changes

- Index explicit anchor IDs in rendered document content alongside generated slugs.

#### Acceptance Criteria

- [ ] A local link to an explicit anchor resolves and a misspelling fails.

#### Technical Context

Update `scripts/check-doc-links.mjs`.

#### Testing Requirements

Cover same-file and cross-file references and an anchor shown inside a code block.

### 011. Exclude comments and string examples from artifact import discovery

#### Summary

Exclude comments and string examples from artifact import discovery.

#### Current Behavior

The checker runs an import regular expression on complete source text.

#### Problem / Motivation

A comment containing an example import can falsely fail production builds.

#### Proposed Changes

- Use syntax-aware import discovery that distinguishes executable imports from their textual representation.

#### Acceptance Criteria

- [ ] Import-looking text in comments and string literals produces no missing-module diagnostics.

#### Technical Context

Update `scripts/check-build-artifacts.mjs`.

#### Testing Requirements

Use fixtures containing a real import, a line comment, a block comment and a quoted example.

### 012. Reject artifact imports that escape the deployable dist tree

#### Summary

Reject artifact imports that escape the deployable dist tree.

#### Current Behavior

Relative paths are resolved against the importer and checked for existence anywhere on disk.

#### Problem / Motivation

A build can depend on a repository file omitted from the deployed artifact.

#### Proposed Changes

- Constrain relative module targets to the production output tree after normalization.

#### Acceptance Criteria

- [ ] An import resolving outside dist fails even when its target exists on the build machine.

#### Technical Context

Update `scripts/check-build-artifacts.mjs`.

#### Testing Requirements

Compare sibling-module traversal within dist with traversal into an adjacent directory.

### 015. Remove the child-process buffer ceiling from test inventory

#### Summary

Remove the child-process buffer ceiling from test inventory.

#### Current Behavior

The discovery script buffers the entire tracked-file list with execSync.

#### Problem / Motivation

Repository growth can abort the audit before it checks ownership.

#### Proposed Changes

- Stream the tracked-file inventory and propagate Git failures distinctly from ownership failures.

#### Acceptance Criteria

- [ ] An inventory larger than the default synchronous buffer completes with accurate results.

#### Technical Context

Update `scripts/audit-test-discovery.mjs`.

#### Testing Requirements

Generate a large synthetic listing and simulate a nonzero Git exit.

### 018. Reject non-finite load-test measurements before serialization

#### Summary

Reject non-finite load-test measurements before serialization.

#### Current Behavior

The output interface permits number values and JSON.stringify converts non-finite numbers to null.

#### Problem / Motivation

A corrupted measurement can silently violate the declared numeric result format.

#### Proposed Changes

- Validate numeric measurements before writing and identify the endpoint and field in failures.

#### Acceptance Criteria

- [ ] NaN or infinity in a measurement produces an error and no replacement report.

#### Technical Context

Update `scripts/load-test-json.ts`.

#### Testing Requirements

Cover all numeric measurement fields plus a valid zero value.

### 020. Attach checksums for release build archives

#### Summary

Attach checksums for release build archives.

#### Current Behavior

The release workflow drafts generated notes after checking the package version and uploads no build archive.

#### Problem / Motivation

Operators cannot verify a release archive against a digest published with its tag.

#### Proposed Changes

- Build a versioned production archive from the tagged checkout and attach it with a SHA-256 checksum to the draft.

#### Acceptance Criteria

- [ ] The checksum validates the downloaded archive and a failed build prevents asset publication.

#### Technical Context

Update `.github/workflows/release.yml`.

#### Testing Requirements

Exercise archive creation and checksum verification on a tag fixture and check archive entrypoints.
