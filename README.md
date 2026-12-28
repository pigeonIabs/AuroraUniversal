# Aurora Universal

Aurora is a Firefox extension that adds translucent controls and custom backgrounds to eight AI websites.

[Install from Firefox Add-ons](https://addons.mozilla.org/firefox/addon/aurora-universal/) · [GitHub release 1.1.0](https://github.com/pigeonIabs/AuroraUniversal/releases/tag/v1.1.0) · [Release notes](release/RELEASE_NOTES.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="release/media/flat-chatgpt-northern-lights.webp">
  <img src="release/media/flat-chatgpt-dawn.webp" alt="ChatGPT with Aurora’s Flat glass input box over a softly lit background" width="100%">
</picture>

Aurora works on **ChatGPT, Claude, Gemini, Grok, Qwen, Google AI Studio, DeepSeek, and Hugging Face**. Qwen Coder shares your Qwen settings.

## Set up your workspace

Open Aurora from the Firefox toolbar. Settings apply across sites by default. Select a website in the dropdown to customize it separately.

- Choose **Flat** glass, shown above, or **Liquid**. Adjust the tint and blur independently.
- Pick a built-in scene or use your own image or video. Uploaded files stay in your browser.
- Use [Quick Settings](release/media/flat-quick-settings.webp) to hide distractions, blur chat history, or mask sensitive text. Controls vary by site.

<details>
<summary>Compare the three Deep Ocean scenes on Qwen</summary>

| Passage | Canopy | Drift |
| :---: | :---: | :---: |
| ![Light falling into an underwater canyon](release/media/flat-qwen-passage.webp) | ![Sunlight filtering through kelp](release/media/flat-qwen-canopy.webp) | ![A school of fish in open water](release/media/flat-qwen-drift.webp) |

</details>

## Try the GitHub build

For a permanent install, use the signed version on Firefox Add-ons. To try the unsigned [GitHub build](https://github.com/pigeonIabs/AuroraUniversal/releases/latest) until Firefox restarts, download the `.xpi` file and open `about:debugging#/runtime/this-firefox`. Choose **Load Temporary Add-on** and select the file.

[Build from source](DEVELOPMENT.md) · [Privacy](PRIVACY.md) · [AGPLv3](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)
