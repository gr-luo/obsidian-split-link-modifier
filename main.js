const { Plugin, PluginSettingTab, Setting, MarkdownView } = require('obsidian');
const { EditorView } = require('@codemirror/view');

// Default settings
const DEFAULT_SETTINGS = {
	modifierKey: 'alt', // 'alt', 'ctrl', 'meta', 'shift'
	splitDirection: 'vertical', // 'vertical', 'horizontal'
	splitPosition: 'right', // 'right', 'left', 'top', 'bottom'
	reuseExistingSplit: true, // Reuse an existing split (open a new tab in it)
	forceNewSplitKey: 'shift' // Extra modifier key that forces a new split
};

module.exports = class SplitLinkModifierPlugin extends Plugin {
	async onload() {
		// Load settings
		await this.loadSettings();

		// Add the settings tab
		this.addSettingTab(new SplitLinkModifierSettingTab(this.app, this));

		// Register a CodeMirror 6 extension to handle clicks in edit mode
		this.registerEditorExtension(
			EditorView.domEventHandlers({
				click: (event, view) => {
					return this.handleEditorClick(event, view);
				}
			})
		);

		// Register a global click listener (handles reading mode)
		this.registerDomEvent(document, 'click', (evt) => {
			this.handleLinkClick(evt);
		}, true); // true = use the capture phase

		console.log('Split Link Modifier plugin loaded');
	}

	onunload() {
		console.log('Split Link Modifier plugin unloaded');
	}

	async loadSettings() {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}

	// Check whether the configured modifier key is pressed
	isModifierKeyPressed(evt) {
		const { modifierKey } = this.settings;

		switch (modifierKey) {
			case 'alt':
				return evt.altKey;
			case 'ctrl':
				return evt.ctrlKey;
			case 'meta':
				return evt.metaKey;
			case 'shift':
				return evt.shiftKey;
			default:
				return false;
		}
	}

	// Check whether the "force new split" modifier key is pressed
	isForceNewSplitKeyPressed(evt) {
		const { forceNewSplitKey } = this.settings;

		switch (forceNewSplitKey) {
			case 'alt':
				return evt.altKey;
			case 'ctrl':
				return evt.ctrlKey;
			case 'meta':
				return evt.metaKey;
			case 'shift':
				return evt.shiftKey;
			default:
				return false;
		}
	}

	// Find a reusable split leaf (one that isn't in the current leaf's tab group)
	findReusableSplitLeaf() {
		const activeLeaf = this.app.workspace.activeLeaf;
		if (!activeLeaf) return null;

		// Get the current leaf's parent container (tab group)
		const activeParent = activeLeaf.parent;

		// Walk all markdown leaves to find one outside the current tab group
		const allLeaves = this.app.workspace.getLeavesOfType('markdown');

		for (const leaf of allLeaves) {
			// Skip leaves in the current leaf's tab group
			if (leaf.parent !== activeParent) {
				return leaf;
			}
		}

		return null;
	}

	// Get the split direction parameter
	getSplitDirection() {
		const { splitDirection, splitPosition } = this.settings;

		// Return the parameter expected by the Obsidian API
		// getLeaf('split', direction)
		if (splitDirection === 'vertical') {
			return 'vertical';
		} else {
			return 'horizontal';
		}
	}

	// Handle clicks in edit mode (CodeMirror 6)
	handleEditorClick(event, view) {
		// Check whether the configured modifier key is pressed
		if (!this.isModifierKeyPressed(event)) {
			return false; // Don't intercept the event
		}

		try {
			// Get the currently active Markdown view
			const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
			if (!activeView || !activeView.editor) {
				return false;
			}

			// Get the coordinates of the click
			const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
			if (pos === null) {
				return false;
			}

			// Convert the CodeMirror position to an Obsidian Editor position
			const editorPos = activeView.editor.offsetToPos(pos);

			// Use Obsidian's built-in method to get the clickable token
			const clickableToken = activeView.editor.getClickableTokenAt(editorPos);

			if (clickableToken && clickableToken.type === 'internal-link') {
				// Prevent the default behavior
				event.preventDefault();
				event.stopPropagation();

				// Extract the link path (strip any alias)
				let linkPath = clickableToken.text;
				if (linkPath.includes('|')) {
					linkPath = linkPath.split('|')[0];
				}

				// Check whether a new split is being forced
				const forceNewSplit = this.isForceNewSplitKeyPressed(event);

				// Open in a split
				this.openInSplit(linkPath, forceNewSplit);

				console.log('Split Link Modifier: Handled editor click for:', linkPath);
				return true; // Intercept the event
			}
		} catch (error) {
			console.error('Split Link Modifier: Error in editor click handler:', error);
		}

		return false;
	}

	// Handle link clicks (reading mode)
	handleLinkClick(evt) {
		// Check whether the configured modifier key is pressed
		if (!this.isModifierKeyPressed(evt)) {
			return;
		}

		// Find the nearest link element (reading mode only)
		const linkEl = evt.target.closest(
			'a.internal-link, ' +           // Internal link in reading mode
			'.markdown-preview-view a'       // Link in preview mode
		);

		if (!linkEl) {
			return;
		}

		// Get the link path
		let linkPath = linkEl.getAttribute('data-href') ||
		               linkEl.getAttribute('href');

		if (!linkPath) {
			return;
		}

		// Prevent the default behavior and stop propagation
		evt.preventDefault();
		evt.stopPropagation();
		evt.stopImmediatePropagation();

		// Strip any anchor or query parameters
		linkPath = linkPath.split('#')[0].split('?')[0];

		// Check whether a new split is being forced
		const forceNewSplit = this.isForceNewSplitKeyPressed(evt);

		// Open the file
		this.openInSplit(linkPath, forceNewSplit);

		console.log('Split Link Modifier: Handled reading mode click for:', linkPath);
	}

	// Open a file in a split
	async openInSplit(linkPath, forceNewSplit = false) {
		try {
			// Resolve the link path via metadataCache
			const file = this.app.metadataCache.getFirstLinkpathDest(
				linkPath,
				this.app.workspace.getActiveFile()?.path || ''
			);

			if (!file) {
				console.warn('Split Link Modifier: File not found:', linkPath);
				return;
			}

			let leaf;

			// Decide whether to reuse an existing split or create a new one
			if (!forceNewSplit && this.settings.reuseExistingSplit) {
				// Try to find a reusable split
				const existingLeaf = this.findReusableSplitLeaf();

				if (existingLeaf) {
					// Make the leaf in the existing split active first
					this.app.workspace.setActiveLeaf(existingLeaf, { focus: false });
					// Then create a new tab in that spot
					leaf = this.app.workspace.getLeaf('tab');
					console.log('Split Link Modifier: Reusing existing split, opening new tab');
				} else {
					// No existing split, create a new one
					const direction = this.getSplitDirection();
					leaf = this.app.workspace.getLeaf('split', direction);
					console.log('Split Link Modifier: No existing split, creating new one');
				}
			} else {
				// Force-create a new split
				const direction = this.getSplitDirection();
				leaf = this.app.workspace.getLeaf('split', direction);
				console.log('Split Link Modifier: Force creating new split');
			}

			await leaf.openFile(file);
			console.log('Split Link Modifier: Opened file:', file.path);
		} catch (error) {
			console.error('Split Link Modifier: Error opening file:', error);
		}
	}
};

// Settings tab
class SplitLinkModifierSettingTab extends PluginSettingTab {
	constructor(app, plugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display() {
		const { containerEl } = this;
		containerEl.empty();

		containerEl.createEl('h2', { text: 'Split Link Modifier Settings' });

		// Modifier key selector
		new Setting(containerEl)
			.setName('Modifier key')
			.setDesc('Which key to hold when clicking links to open in split')
			.addDropdown(dropdown => dropdown
				.addOption('alt', 'Alt/Option')
				.addOption('ctrl', 'Ctrl')
				.addOption('meta', 'Cmd (Mac) / Win (Windows)')
				.addOption('shift', 'Shift')
				.setValue(this.plugin.settings.modifierKey)
				.onChange(async (value) => {
					this.plugin.settings.modifierKey = value;
					await this.plugin.saveSettings();
				}));

		// Split direction
		new Setting(containerEl)
			.setName('Split direction')
			.setDesc('Direction to open the split pane')
			.addDropdown(dropdown => dropdown
				.addOption('vertical', 'Right (vertical split)')
				.addOption('horizontal', 'Bottom (horizontal split)')
				.setValue(this.plugin.settings.splitDirection)
				.onChange(async (value) => {
					this.plugin.settings.splitDirection = value;
					await this.plugin.saveSettings();
				}));

		// Reuse existing split
		new Setting(containerEl)
			.setName('Reuse existing split')
			.setDesc('When enabled, opens links as new tabs in the existing split pane instead of creating a new split')
			.addToggle(toggle => toggle
				.setValue(this.plugin.settings.reuseExistingSplit)
				.onChange(async (value) => {
					this.plugin.settings.reuseExistingSplit = value;
					await this.plugin.saveSettings();
				}));

		// Force new split modifier key
		new Setting(containerEl)
			.setName('Force new split key')
			.setDesc('Hold this key together with the main modifier to force creating a new split pane')
			.addDropdown(dropdown => dropdown
				.addOption('shift', 'Shift')
				.addOption('alt', 'Alt/Option')
				.addOption('ctrl', 'Ctrl')
				.addOption('meta', 'Cmd (Mac) / Win (Windows)')
				.setValue(this.plugin.settings.forceNewSplitKey)
				.onChange(async (value) => {
					this.plugin.settings.forceNewSplitKey = value;
					await this.plugin.saveSettings();
				}));

		// Add usage description text
		containerEl.createEl('p', {
			text: 'Usage: Hold the modifier key and click links to open in split. If "Reuse existing split" is on, links open as new tabs in the existing split. Hold the force new split key additionally to create a new split pane.',
			cls: 'setting-item-description'
		});
	}
}
