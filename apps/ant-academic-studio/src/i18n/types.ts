export interface TranslationCatalog {
  appTagline: string;
  phaseBadge: string;
  skipToMain: string;
  languageSwitchLabel: string;
  themeLabel: string;
  themes: {
    emeraldDesk: string;
    obsidianSlate: string;
    scholarlyPaper: string;
  };
  runtimeLabels: {
    tauriDesktop: string;
    browserPreview: string;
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
    errorPrefix: string;
  };
  workspace: {
    heading: string;
    description: string;
    newDocumentHeading: string;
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
    searchLabel: string;
    searchPlaceholder: string;
    clearSearch: string;
    documentsHeading: string;
    emptyList: string;
    emptySearch: string;
    deleteDocument: string;
    wordsUnit: string;
    statusSaved: string;
    statusDeleted: string;
    validationTitleRequired: string;
  };
  metrics: {
    words: string;
    characters: string;
    sentences: string;
    paragraphs: string;
  };
  footer: {
    privacyNotice: string;
    nextPhaseNote: string;
  };
}
