#!/bin/sh
# peaceiris/actions-gh-pages publishes with `git checkout --orphan gh-pages`.
# A full checkout (fetch-depth: 0) already has that local branch, and Git then
# exits 128 with "a branch named 'gh-pages' already exists". Drop the local
# branch first. The remote gh-pages ref is untouched.
set -eu
if git show-ref --verify --quiet refs/heads/gh-pages; then
  git branch -D gh-pages
fi
