# paseo-plugins

A collection of [Paseo](https://paseo.sh) plugins. Each plugin lives in its own folder under
`plugins/` with its own `paseo-plugin.json`, version and changelog, so it can be installed and
published on its own.

| Plugin | Version | What it does |
| --- | --- | --- |
| [`better-composer`](plugins/better-composer) | 0.10.0 | Quote parts of agent replies with a comment, and write Markdown in the composer with live formatting and list continuation |
| [`snippets`](plugins/snippets) | 0.2.0 | Prepared snippets in a menu pill above the composer, inserted or sent right away |

## Develop

```bash
npm install          # installs dependencies for every plugin (npm workspaces)
npm run typecheck    # typechecks every plugin
paseo plugin install "$PWD/plugins/<id>"
paseo plugin reload <id>
```

## Releases

Releases are tagged per plugin as `<id>@<version>`, for example `snippets@0.2.0`.

## License

MIT. See each plugin's `LICENSE`.
