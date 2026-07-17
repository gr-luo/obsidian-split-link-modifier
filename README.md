# Split Link Modifier

Hold a modifier key and click a link to open the note in a split pane automatically, just like the Arc browser!

## Features

- ✅ **Reading mode**: hold the modifier key and click a link in reading/preview mode to open it in a split automatically
- ✅ **Editing mode**: works perfectly in live editing mode too (Live Preview)
- ✅ Configurable modifier key (Alt/Ctrl/Cmd/Shift)
- ✅ Configurable split direction (right/bottom)
- ✅ Lightweight, doesn't interfere with normal usage

## How to use

1. Enable this plugin in Obsidian's settings
2. Open the plugin settings and choose your preferred modifier key and split direction
3. Hold the chosen modifier key and click any internal link `[[note name]]`
4. The link opens automatically in a split pane!

## Settings

### Modifier key
- **Alt/Option** (default): works across all platforms
- **Ctrl**: common on Windows/Linux
- **Cmd/Win**: the Mac system key
- **Shift**: simple and easy to use

### Split direction
- **Right** (default): vertical split, opens on the right
- **Bottom**: horizontal split, opens below

## Technical details

- Uses a CodeMirror 6 extension to support editing mode
- Uses the event capture phase to ensure reading mode is handled first
- Supports multiple link formats and editor modes
- Doesn't interfere with normal link-click behavior

## Changelog

### v1.1.0 (2025-11-03)
- ✅ Fixed link clicks not working in editing mode
- ✅ Used a CodeMirror 6 extension to properly handle Live Preview mode
- ✅ Used Obsidian's built-in `getClickableTokenAt` API for better accuracy
- ✅ Improved error handling and logging

### v1.0.0
- Initial release
- Supports opening links in a split from reading mode
