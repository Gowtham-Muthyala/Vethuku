#!/bin/bash
# Checks the Workday employers from this Mac and sends the locked result to GitHub.
# Runs only inside the separate copy that mac/install.sh makes.
set -euo pipefail

main() {
  cd "$(dirname "$0")/.."
  if [ ! -f .mac-check-copy ]; then
    echo "Run mac/install.sh instead. This script resets the folder it runs in, so it only works in its own copy."
    exit 1
  fi
  echo "--- $(date)"
  git fetch -q origin main
  git reset -q --hard origin/main
  .venv/bin/python -m pip install -q --disable-pip-version-check -r requirements.txt

  SITE_EMAIL="$(security find-generic-password -s job-finder-email -w)"
  SITE_CODE="$(security find-generic-password -s job-finder-code -w)"
  export SITE_EMAIL SITE_CODE
  .venv/bin/python -m collector --for-site

  git add state/extra.bin
  git commit -q -m "Update Workday jobs"
  if ! git push -q origin HEAD:main; then # GitHub saved something in the meantime
    git pull -q --rebase origin main
    git push -q origin HEAD:main
  fi
  echo "Sent. The site updates in a few minutes."
}
main "$@"
exit
