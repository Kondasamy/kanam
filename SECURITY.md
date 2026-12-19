# Security

KANAM is a static site. The only secret it touches is the R2 API token, which `pnpm photos` reads from a local `.env` file. The build and the deployed site never see it.

To report a vulnerability, use GitHub's **Report a vulnerability** button on the Security tab of this repository, or email hello@kondasamy.com. Please don't open a public issue. You will get a reply within a week.

If you think you have leaked your own R2 token (for example by committing `.env` in a fork), delete it at once under **R2 → Manage API tokens** in the Cloudflare dashboard and create a new one. Deleting the commit is not enough.
