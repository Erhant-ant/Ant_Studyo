export interface TranslationCatalog {
  appTagline: string;
  phaseBadge: string;
  skipToMain: string;
  closeLabel: string;
  languageSwitchLabel: string;
  themeLabel: string;
  themes: {
    emeraldDesk: string;
    emeraldDeskDesc: string;
    obsidianSlate: string;
    obsidianSlateDesc: string;
    scholarlyPaper: string;
    scholarlyPaperDesc: string;
  };
  fonts: {
    label: string;
    academic: string;
    thesis: string;
    ui: string;
  };
  topbar: {
    toggleLeftPanel: string;
    toggleRightPanel: string;
    commandPaletteButton: string;
    commandPaletteHint: string;
    focusModeEnter: string;
    focusModeExit: string;
    menuButton: string;
    menuThemeGroup: string;
    menuLanguageGroup: string;
    menuSettings: string;
  };
  sidebar: {
    navLabel: string;
    newDocument: string;
    recentDocuments: string;
    settings: string;
    searchLabel: string;
    searchPlaceholder: string;
    clearSearch: string;
    emptyTitle: string;
    emptyDescription: string;
    emptySearchTitle: string;
    emptySearchDescription: string;
    deleteDocument: string;
    wordsUnit: string;
  };
  commandPalette: {
    title: string;
    description: string;
    searchLabel: string;
    searchPlaceholder: string;
    emptyResult: string;
    commands: {
      newDocument: string;
      themeEmerald: string;
      themeObsidian: string;
      themePaper: string;
      fontAcademic: string;
      fontThesis: string;
      fontUi: string;
      localeTr: string;
      localeEn: string;
      toggleLeft: string;
      toggleRight: string;
      toggleFocus: string;
      openSettings: string;
      refreshDiagnostics: string;
    };
  };
  settings: {
    title: string;
    description: string;
    themeSection: string;
    languageSection: string;
    fontSection: string;
    layoutSection: string;
    resetLayout: string;
    resetDone: string;
    doneButton: string;
  };
  runtimeLabels: {
    tauriDesktop: string;
    browserPreview: string;
    tauriShort: string;
    browserShort: string;
  };
  inspector: {
    regionLabel: string;
    resizeHandleLabel: string;
    tabs: {
      stats: string;
      system: string;
      design: string;
    };
    statsHeading: string;
    docMetaHeading: string;
    stateLabel: string;
    activeModeNew: string;
    activeModeSaved: string;
    designHeading: string;
    designDisclaimer: string;
    signalSamples: {
      humanLabel: string;
      humanText: string;
      aiLabel: string;
      aiText: string;
      mixedLabel: string;
      mixedText: string;
      uncertainLabel: string;
      uncertainText: string;
    };
  };
  diagnostics: {
    heading: string;
    refresh: string;
    runtime: string;
    database: string;
    fts5: string;
    schema: string;
    privacy: string;
    ollamaEndpoint: string;
    ready: string;
    enabled: string;
    disabled: string;
    localOnlyValue: string;
    loading: string;
    errorTitle: string;
    retry: string;
  };
  workspace: {
    heading: string;
    viewingSavedBadge: string;
    draftBadge: string;
    titleLabel: string;
    titlePlaceholder: string;
    languageLabel: string;
    profileLabel: string;
    profiles: {
      article: string;
      thesis: string;
      proposal: string;
    };
    contentLabel: string;
    contentPlaceholder: string;
    saveButton: string;
    savingButton: string;
    statusSaved: string;
    statusDeleted: string;
    validationTitleRequired: string;
  };
  metrics: {
    words: string;
    characters: string;
    charactersNoSpaces: string;
    graphemes: string;
    sentences: string;
    paragraphs: string;
  };
  statusBar: {
    localBadge: string;
  };
}
