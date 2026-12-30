# UA Tool release workflow

For every update, run the build and relevant tests, commit the intended files, push to GitHub, and verify the remote commit before deploying to Cloudflare. Stop deployment if the push fails or the remote revision differs. If Cloudflare already deployed the same revision automatically, verify that deployment instead of deploying twice. Preserve production bindings and secrets.
