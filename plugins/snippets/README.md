# snippets

Prepared snippets in a menu pill above every agent's composer in [Paseo](https://paseo.sh), or as
separate pills. Pick one to insert its text into the composer, or send it to the agent right away. Snippets support placeholders
(`{{prompt}}`, `{{cursor}}`, `{{branch}}`, `{{project}}`, `{{workspace}}`, `{{directory}}`, `{{date}}`)
and can be limited to one project. See [OVERVIEW.md](OVERVIEW.md).

Based on [Quick prompts](https://github.com/kingsleydon/paseo-plugins/tree/203baff2445e99cbaa26d9363194f7243aa79903/plugins/quick-prompts)
by Kingsley (MIT), copied at commit `203baff`. See [LICENSE](LICENSE).

## Develop

```bash
npm run typecheck
npm test
paseo plugin install "$PWD"
paseo plugin reload snippets
paseo plugin logs snippets
```
