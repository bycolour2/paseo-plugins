# better-composer

Quote parts of agent replies with a comment, and write Markdown in the composer of
[Paseo](https://paseo.sh) with live formatting and list continuation. See [OVERVIEW.md](OVERVIEW.md)
and [CHANGELOG.md](CHANGELOG.md).

## Develop

```bash
npm run typecheck
paseo plugin install "$PWD"
paseo plugin reload better-composer
paseo plugin logs better-composer
```
