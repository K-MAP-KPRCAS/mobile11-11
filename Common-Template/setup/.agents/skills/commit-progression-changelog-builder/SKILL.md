---
name: commit-progression-changelog-builder
description: Audits the project template and Git status (including key files, dev tools, agent config, branch, remote, staged/unstaged/untracked changes) and runs the two-commit progression CHANGELOG workflow. Use when the user invokes /commit, asks to audit the template and prepare a baseline commit, or wants to commit staged changes with a Progression Summary and Keylogger Report from setup/keylogger/Windows/logs/ and push to origin.
disable-slash-command: false
---

# Commit Progression Changelog Builder

Portable project-template skill for the `/commit` audit and two-commit Git progression workflow:
1. **Audit & baseline check**: Verify template files, development tools, agent configuration, and Git state before any commit, then ask `"Commit these files?"` and wait for confirmation.
2. **Primary commit (`<new_commit>`)**: Commits the user's staged changes with their chosen commit message.
3. **Automatic changelog commit (`<new_changelog_commit>`)**: Prepends a 3–4 line Progression Summary and a 3–4 line Keylogger Report to `CHANGELOG.md` and commits it separately.
4. **Push to remote**: Pushes both commits to the configured Git remote (`origin`).

Commit chain across runs:
`<old_commit_a> --> <old_changelog_commit_a> --> <new_commit> --> <new_changelog_commit>`

---

## Safety Rules (Mandatory)
- **Never** automatically stage or commit files.
- **Never** execute destructive Git commands (no `git push --force`, `git reset --hard`, `git clean -fd`, etc.).
- **Never** expose API keys, credentials, tokens, or secrets (never commit `android/local.properties` or secret files).
- Report missing files, tool failures, and errors accurately.
- **Always** wait for explicit user confirmation before performing any commit.

---

## Step-by-Step Workflow

### Step 0: Audit the Template and Prepare a Baseline Commit
Run this audit before committing (resolve paths relative to the project root, or under `Common-Template/` if the template is nested inside a wrapper repository):

1. **Verify the exact template files** (`PASS` / `MISSING`):
   - `CHANGELOG.md`
   - `PROMPT.md`
   - `README.md`
   - `opencode.json`
   - `Source-Code/README.md`
   - `apk/README.md`
   - `assets/README.md`
   - `assets/screenshots/.gitkeep`
   - `setup/README.md`
   - `setup/AGENTS.md`
   - `setup/COMMIT_COMMAND.md`
   - `setup/.agents/skills/commit-progression-changelog-builder/SKILL.md`
   - `setup/.agents/skills/commit-progression-changelog-builder/scripts/update_changelog.py`
   - `setup/keylogger/Windows/logs/.gitkeep`
2. **Audit Git status** (read-only commands):
   - Current branch: `git branch --show-current`
   - Remote origin: `git remote -v`
   - Staged files: `git diff --cached --name-only`
   - Unstaged modifications: `git diff --name-only`
   - Untracked files: `git ls-files --others --exclude-standard`
   - Overall uncommitted changes: `git status --short`
3. **Check development tools status** (non-destructive version/availability checks such as `git --version`, `python --version`, `opencode`).
4. **Display the complete audit report** with sections for:
   - Repository structure
   - Development tools status
   - Agent configuration status
   - Git status
   - `PASS` / `MISSING` summary
   - Issues requiring attention
5. **Ask for confirmation**:
   End the audit report with:
   *"Commit these files?"*
   Wait for explicit user confirmation before proceeding.

When invoked as `/commit` in Antigravity, report that `/commit` is not a direct skill alias. Antigravity
supports `/<skill-name>` for this skill; invoke `/commit-progression-changelog-builder`, or activate the
skill automatically by requesting the commit audit workflow. Do not create a duplicate `commit` skill
or unsupported slash-command registration.

### Step 1: Pre-Flight Gate Check (Staged Files)
Run:
```bash
git diff --cached --name-only
```
If nothing is staged, **stop immediately** and ask the user to stage files with `git add` first. Do not stage files automatically unless instructed.

### Step 2: Resolve Previous Hashes & Analyze Changes
1. Resolve `<old_commit_a>` and `<old_changelog_commit_a>` from `HEAD` (and `HEAD~1` if `HEAD` is a `docs(changelog):` commit).
2. Inspect `git diff --cached --stat` and `git diff --cached`.
3. Inspect the newest `.log` file in `setup/keylogger/Windows/logs/` (reconstructing backspaces and line breaks) and compare it against the staged changes.

### Step 3: Prompt for Commit Message (Required)
List the staged files briefly and ask:
*"What commit message would you like to use for this commit?"*
Wait for the user's reply before committing.

### Step 4: Create Primary Commit (`<new_commit>`)
1. Ensure `CHANGELOG.md` is unstaged (`git restore --staged -- CHANGELOG.md`) so it stays in its own commit.
2. Commit staged files: `git commit -m "<user_commit_message>"`
3. Capture `NEW_HASH` (`git rev-parse --short=7 HEAD`) and current IST timestamp (`YYYY-MM-DD HH:MM:SS IST`).

### Step 5: Prepend Progression Section to `CHANGELOG.md`
Prepend immediately below the `---` divider under `# Changelog`:

```markdown
## [<new_commit>] - <YYYY-MM-DD HH:MM:SS IST>

- **Progression**: `<old_commit_a>` --> `<new_commit>`
- **Old Commit Hash**: `<old_commit_a>`
- **New Commit Hash**: `<new_commit>`
- **Timestamp (IST)**: `<YYYY-MM-DD HH:MM:SS IST>`
- **Commit Message**: `<user_commit_message>`

### Progression Summary
<3 to 4 simple, plain-English lines summarizing what changed.>

### Keylogger Report
<3 to 4 simple, plain-English lines comparing the latest .log file in setup/keylogger/Windows/logs/ with the commit.>

---
```

*(If a prior changelog commit `<old_changelog_commit_a>` exists, format Progression as `` `<old_commit_a>` --> `<old_changelog_commit_a>` --> `<new_commit>` ``.)*

You can also run the bundled helper script:
```bash
python setup/.agents/skills/commit-progression-changelog-builder/scripts/update_changelog.py \
  --changelog CHANGELOG.md \
  --from-git \
  --summary "<3-4 line summary>" \
  --keylog-comparison "<3-4 line keylogger report>" \
  --auto-commit \
  --auto-push
```

### Step 6: Create Separate Changelog Commit (`<new_changelog_commit>`)
```bash
git add CHANGELOG.md
git commit -m "docs(changelog): record progression for <new_commit>"
```

### Step 7: Push to Remote
```bash
git push -u origin HEAD
```
Report the new commit hash, changelog commit hash, push status, and added `CHANGELOG.md` section to the user.
