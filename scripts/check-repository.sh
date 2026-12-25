#!/usr/bin/env bash
# Read only the Git index. Never print the contents of a suspect file.
set -euo pipefail
root=$(git rev-parse --show-toplevel)
cd "$root"
git diff --cached --check
if ! git diff --quiet -- .gitignore; then
  echo 'Review unstaged .gitignore changes before checking the index.' >&2
  exit 1
fi
git ls-files --error-unmatch -- .gitignore README.md backend/mvnw backend/pom.xml \
  backend/.mvn/wrapper/maven-wrapper.properties mobile/package-lock.json \
  mobile/app.json mobile/build-demo.sh submission/Technical-Documentation.pdf \
  submission/Test-Evidence.pdf >/dev/null

# Ignoring a file does not untrack it. Check the actual index as well.
excluded=$(git ls-files --cached --ignored --exclude-from=.gitignore)
if [[ -n "$excluded" ]]; then
  echo 'Tracked paths match repository exclusions. Inspect git ls-files -ci --exclude-from=.gitignore.' >&2
  exit 1
fi
for path in docs/local.md AGENTS.md submission_draft/local.md backend/data/local.mv.db \
    'submission/Demonstration Video.mp4' submission/Test-Evidence.docx \
    submission/Technical-Documentation.docx submission/Housekeeping-x86_64.apk \
    backend/.idea/workspace.xml mobile/.env.local demo.apk signing.keystore; do
  if ! git check-ignore --no-index -q -- "$path"; then
    echo "Missing ignore rule for $path" >&2
    exit 1
  fi
done
echo 'Required setup files and repository exclusions checked.'
