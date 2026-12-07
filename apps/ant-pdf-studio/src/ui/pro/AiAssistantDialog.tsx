import React, { useEffect, useId, useRef, useState } from 'react';
import { ArrowRight, KeyRound, Lock, Sparkles, Unlock, X } from 'lucide-react';
import { useI18n } from '../../i18n';
import {
  DEFAULT_PROVIDER_PRESETS,
  decryptApiKeySecret,
  encryptApiKeySecret,
  invokeOptInAiProvider,
  type AiAnalysisOutput,
  type AiProviderConfig,
  type AiProviderKind,
  type AiTaskKind,
  type EncryptedSecretBlob,
} from '../../core/ai/aiConnector';
import { extractPageReadableText } from '../../core/pdf/pdfViewerEngine';
import { platformAdapter } from '../../platform/adapter';
import type { OpenDocumentTab } from '../types';

interface AiAssistantDialogProps {
  open: boolean;
  activeTab: OpenDocumentTab | null;
  onClose: () => void;
  onApproveInsert: (output: AiAnalysisOutput) => void;
  onNotify: (msg: string) => void;
}

export const AiAssistantDialog: React.FC<AiAssistantDialogProps> = ({
  open,
  activeTab,
  onClose,
  onApproveInsert,
  onNotify,
}) => {
  const { t, locale } = useI18n();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  const [config, setConfig] = useState<AiProviderConfig>(DEFAULT_PROVIDER_PRESETS.ollama);
  const [apiKeyMemory, setApiKeyMemory] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [hasEncryptedVault, setHasEncryptedVault] = useState(false);

  const [task, setTask] = useState<AiTaskKind>('summarize');
  const [excerpt, setExcerpt] = useState('');
  const [question, setQuestion] = useState('');
  const [consented, setConsented] = useState(false);
  const [busy, setBusy] = useState(false);
  const [output, setOutput] = useState<AiAnalysisOutput | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      setErrorMsg(null);
      setConsented(false);
      void platformAdapter
        .getSetting<EncryptedSecretBlob | null>(`ai_vault:${config.provider}`, null)
        .then((blob) => setHasEncryptedVault(Boolean(blob)));

      // Pre-fill current PDF page excerpt locally so user can inspect exact text before consenting
      if (activeTab?.pdf) {
        void extractPageReadableText(activeTab.pdf.proxy, activeTab.currentPage).then((txt) => {
          setExcerpt(txt.slice(0, 4000));
        });
      }
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, activeTab, config.provider]);

  const handleProviderChange = async (provider: AiProviderKind) => {
    setConfig(DEFAULT_PROVIDER_PRESETS[provider]);
    setApiKeyMemory('');
    setConsented(false);
    const blob = await platformAdapter.getSetting<EncryptedSecretBlob | null>(`ai_vault:${provider}`, null);
    setHasEncryptedVault(Boolean(blob));
  };

  const handleEncryptAndSaveKey = async () => {
    setErrorMsg(null);
    try {
      const encrypted = await encryptApiKeySecret(apiKeyMemory, passphrase);
      await platformAdapter.setSetting(`ai_vault:${config.provider}`, encrypted);
      setHasEncryptedVault(true);
      onNotify(t.common.success);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleUnlockKey = async () => {
    setErrorMsg(null);
    try {
      const blob = await platformAdapter.getSetting<EncryptedSecretBlob | null>(`ai_vault:${config.provider}`, null);
      if (!blob) throw new Error('No encrypted key saved for this provider.');
      const plain = await decryptApiKeySecret(blob, passphrase);
      setApiKeyMemory(plain);
      onNotify(t.common.success);
    } catch {
      setErrorMsg('Decryption failed: wrong passphrase.');
    }
  };

  const handleAnalyze = async () => {
    setBusy(true);
    setErrorMsg(null);
    setOutput(null);
    try {
      const parsedEndpoint = new URL(config.endpointUrl);
      const granted = await platformAdapter.requestOriginPermission(`${parsedEndpoint.origin}/*`);
      if (!granted) {
        setErrorMsg('Host permission denied for configured AI endpoint.');
        return;
      }
      const res = await invokeOptInAiProvider({
        config,
        apiKey: apiKeyMemory,
        task,
        excerpt,
        sourceDocName: activeTab?.name || 'Document',
        sourcePage: activeTab?.currentPage || 1,
        userQuestion: question,
        locale,
        userConsented: consented,
      });
      setOutput(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="studio-dialog wide-dialog"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={(e) => {
        e.currentTarget.returnValue = '';
        onClose();
      }}
    >
      <div className="dialog-head">
        <h1 id={titleId} style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
          <Sparkles size={18} aria-hidden="true" /> {t.proTools.aiTitle}
        </h1>
        <button type="button" className="btn-icon" aria-label={t.common.close} onClick={onClose}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="dialog-body">
        <div className="sidebar-card" style={{ borderColor: 'var(--warning)' }}>
          <p style={{ margin: 0, fontSize: '12px', lineHeight: 1.5 }}>{t.proTools.aiDisabledNotice}</p>
        </div>

        <div className="form-grid">
          <label className="field-label">
            {t.proTools.aiProvider}
            <select
              value={config.provider}
              onChange={(e) => void handleProviderChange(e.target.value as AiProviderKind)}
            >
              <option value="ollama">Ollama (Local · Offline)</option>
              <option value="lmstudio">LM Studio (Local · Offline)</option>
              <option value="openai">OpenAI API (Cloud · Paid)</option>
              <option value="gemini">Google Gemini API (Cloud)</option>
              <option value="anthropic">Anthropic Claude API (Cloud · Paid)</option>
            </select>
          </label>
          <label className="field-label">
            {t.proTools.aiModel}
            <input
              type="text"
              value={config.model}
              onChange={(e) => setConfig((prev) => ({ ...prev, model: e.target.value }))}
            />
          </label>
          <label className="field-label">
            {t.proTools.aiEndpoint}
            <input
              type="url"
              value={config.endpointUrl}
              onChange={(e) => setConfig((prev) => ({ ...prev, endpointUrl: e.target.value }))}
            />
          </label>
          <label className="field-label">
            {t.proTools.aiTask}
            <select value={task} onChange={(e) => setTask(e.target.value as AiTaskKind)}>
              <option value="summarize">Summarize</option>
              <option value="explain">Explain Concepts</option>
              <option value="methodology">Analyze Research Methodology</option>
              <option value="keywords">Extract Keywords & Classify</option>
              <option value="translate-tr">Translate to Turkish</option>
              <option value="translate-en">Translate to English</option>
              <option value="question">Ask Question</option>
            </select>
          </label>
        </div>

        {/* Encrypted Key Vault for External Providers */}
        {!config.isLocal && (
          <div className="sidebar-card">
            <strong style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}>
              <KeyRound size={14} aria-hidden="true" /> {t.proTools.aiApiKey}
            </strong>
            <div className="form-grid">
              <input
                type="password"
                autoComplete="off"
                placeholder="sk-... / AIza..."
                value={apiKeyMemory}
                onChange={(e) => setApiKeyMemory(e.target.value)}
                style={{ padding: '6px 8px' }}
              />
              <input
                type="password"
                autoComplete="off"
                placeholder={t.proTools.aiPassphrase}
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                style={{ padding: '6px 8px' }}
              />
            </div>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-pill"
                disabled={!apiKeyMemory.trim() || passphrase.length < 4}
                onClick={() => void handleEncryptAndSaveKey()}
              >
                <Lock size={12} aria-hidden="true" /> {t.proTools.aiEncryptSaveKey}
              </button>
              {hasEncryptedVault && (
                <button
                  type="button"
                  className="btn-pill"
                  disabled={passphrase.length < 4}
                  onClick={() => void handleUnlockKey()}
                >
                  <Unlock size={12} aria-hidden="true" /> {t.proTools.aiUnlockKey}
                </button>
              )}
            </div>
          </div>
        )}

        {task === 'question' && (
          <input
            type="text"
            placeholder={t.proTools.aiQuestionPlaceholder}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            style={{ padding: '6px 8px' }}
          />
        )}

        <label className="field-label">
          Passage ({activeTab?.name || 'Custom'} · p.{activeTab?.currentPage || 1})
          <textarea
            rows={5}
            value={excerpt}
            onChange={(e) => setExcerpt(e.target.value)}
            style={{ padding: '8px', lineHeight: 1.5 }}
          />
        </label>

        <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '12px' }}>
          <input
            type="checkbox"
            checked={consented}
            onChange={(e) => setConsented(e.target.checked)}
          />
          <span>{t.proTools.aiConsentCheckbox}</span>
        </label>

        <button
          type="button"
          className="btn-primary"
          disabled={busy || !consented || !excerpt.trim()}
          onClick={() => void handleAnalyze()}
        >
          <Sparkles size={14} aria-hidden="true" /> {t.proTools.aiRunAnalysis}
        </button>

        {errorMsg && (
          <div style={{ padding: '8px 10px', borderRadius: '6px', background: 'rgba(220,38,38,0.12)', color: 'var(--danger)' }}>
            {errorMsg}
          </div>
        )}

        {output && (
          <div className="sidebar-card" style={{ borderColor: 'var(--accent)', background: 'var(--accent-soft)' }}>
            <span className="badge badge-warn">{t.proTools.aiOutputBadge}</span>
            <pre style={{ whiteSpace: 'pre-wrap', margin: '6px 0', fontFamily: 'inherit', lineHeight: 1.6 }}>
              {output.content}
            </pre>
            <button
              type="button"
              className="btn-primary"
              style={{ alignSelf: 'flex-start' }}
              onClick={() => {
                onApproveInsert(output);
                onClose();
              }}
            >
              <ArrowRight size={14} aria-hidden="true" /> {t.proTools.aiApproveInsert}
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
};
