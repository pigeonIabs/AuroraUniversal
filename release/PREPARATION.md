# Release distribution

GitHub release files include an unsigned development XPI, the complete source archive, a press kit, and SHA-256 checksums.

## Firefox Add-ons

Universal uses the extension ID `aurora-universal@pigeonlabs`.

The development XPI is unsigned. Standard Firefox requires a Mozilla-signed package for permanent installation. Store submission and approval are separate from publishing the GitHub release. [Mozilla signing requirements](https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/).

## Included material

The inherited MIT source notice and bundled font licenses are retained. The default OpenAI wallpaper loads from its original provider and is not redistributed in the package. See [third-party notices](../THIRD_PARTY_NOTICES.md).

The [media notes](MEDIA.md) describe the signed-out Firefox captures and the Flat glass setting used for the press kit.

## Packaging

`python scripts/prepare_release.py` builds packages and checksums in `build/`. It does not publish. Local backups, installation receipts, and submission logs stay in ignored `work/`.
