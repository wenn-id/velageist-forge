# Privacy Policy — Velageist

_Last updated: December 5, 2026_

Velageist ("the App") is an Atlassian Forge application and companion local desktop workspace built for Codegeist 2026.

## Data We Process and Store
- **Jira Context (on-demand):** When invoked by a user, Rovo agent, or authenticated Velageist Desktop client, the App reads Jira issue fields (key, summary, description, status, priority, labels, linked issues, and recent comments) using Atlassian Forge scopes (`read:jira-work`).
- **Forge Key-Value Storage (`@forge/kvs`):** The App stores only non-personal workflow metadata scoped to your Atlassian site installation: issue keys, coding agent labels, git branch names, session stages (`planning`, `coding`, `testing`, `pr-ready`, `blocked`), test verification summaries, optional PR URLs, and an encrypted workspace bridge token (`kvs.setSecret`).
- **No Personal Data Stored:** Velageist does **not** store Atlassian `accountId`s, email addresses, passwords, or personal user profiles in external databases or Forge storage.
- **No Third-Party Tracking:** Velageist does not sell, rent, or share your Jira data with third-party analytics or advertising providers.

## Data Deletion
Uninstalling the App from your Atlassian site or clicking **Clear Session** inside Jira immediately removes stored session records. You may rotate or revoke the workspace bridge token at any time from **Velageist Mission Control**.

## Contact
For privacy questions or support, please open an issue at:
https://github.com/wenn-id/velageist-forge/issues
