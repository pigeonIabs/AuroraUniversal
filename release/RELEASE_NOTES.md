# Aurora Universal 1.1.0

Choose **Flat** for a translucent surface or **Liquid** to bend the background around the edges of controls. Switch in the toolbar or Quick Settings without changing the glass intensity.

- **Deep Ocean** now has three animated scenes. Pick Passage, Canopy, or Drift in the theme picker. Aurora remembers your choice when you switch away and back.
- **Qwen Coder** uses your Qwen settings for the editor, repository picker, and preview panes. This adds site access for `coder.qwen.ai`.
- **ChatGPT** message bubbles and cards keep their shadows as you scroll. Opening an image or dialog keeps the underlying shadows behind it. Fixed a Firefox issue that could shift shadows below the input box and buttons.
- **Gemini** keeps conversation text clear of the input box as it changes height. **Grok** recognizes more sidebar conversations for history blur.
- **ChatGPT and Claude** keep billing controls available when you hide upgrade promotions.
- **Northern Lights** can render through WebAssembly when WebGL is unavailable. Deep Ocean loads only the selected scene.

The GitHub build is unsigned. To try it until Firefox restarts, download `aurora-universal-1.1.0.xpi`, open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on**, and select the XPI.

[Compare with 1.0.1](https://github.com/pigeonIabs/AuroraUniversal/compare/v1.0.1...v1.1.0)

## Aurora Universal 1.0.1

- Added Northern Lights, Dawn, and Ember backgrounds. Replaced Blue with Deep Ocean.
- Enabled Aurora throughout all eight supported websites, including sign-in and welcome pages.
- Added material support for ChatGPT's signed-out Octane layout.
- Settings now stay shared until a website has its own customization, and matching values become shared again automatically.
- Combined glass appearance into one Clear to Dimmed slider and added the selected background to the settings preview.
- Added a full-frame launch demo featuring every website and built-in background.

## Aurora Universal 1.0.0

Universal expands [Aurora for ChatGPT](https://github.com/TG-TG-TG-TG-TG-TG/Aurora-for-ChatGPT) to seven more websites.

- Added support for Claude, Gemini, Grok, Qwen, Google AI Studio, DeepSeek, and Hugging Face.
- Added an animated Space theme with a rotating starfield, twinkling stars, and shooting stars.
- Significantly improved performance in long chats and reduced background activity in inactive tabs.
- Improved startup and background loading to reduce flicker.
- Added individual website toggles and website-specific model preferences.
- Extended message queues and privacy controls to supported chats on the new websites.
- Bundled fonts locally instead of fetching them from Google Fonts.
- Added independent controls for hiding AI disclaimers and ChatGPT sponsored placements.
- Removed the token counter and bundled tokenizer to reduce package size.
