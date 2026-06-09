import { useState, useCallback } from 'react';
import { setNvidiaApiKey, getNvidiaApiKey, hasNvidiaApiKey } from '../utils/nvidiaOCR';
import './ApiKeySettings.css';

interface ApiKeySettingsProps {
  onKeySet: () => void;
}

export function ApiKeySettings({ onKeySet }: ApiKeySettingsProps) {
  const [key, setKey] = useState(getNvidiaApiKey() ?? '');
  const [isConfigured, setIsConfigured] = useState(hasNvidiaApiKey());
  const [showKey, setShowKey] = useState(false);

  const handleSave = useCallback(() => {
    if (key.trim()) {
      setNvidiaApiKey(key.trim());
      setIsConfigured(true);
      onKeySet();
    }
  }, [key, onKeySet]);

  const handleClear = useCallback(() => {
    setNvidiaApiKey('');
    setKey('');
    setIsConfigured(false);
  }, []);

  return (
    <div className="api-settings card">
      <div className="api-settings__header">
        <span className="api-settings__icon">🔑</span>
        <h3>NVIDIA Vision API</h3>
        {isConfigured && <span className="api-settings__badge">Connected</span>}
      </div>

      <p className="api-settings__desc">
        Uses NVIDIA's vision AI for accurate number plate reading.
        Your key is stored in memory only — never persisted.
      </p>

      <div className="api-settings__input-row">
        <input
          type={showKey ? 'text' : 'password'}
          className="api-settings__input"
          placeholder="nvapi-..."
          value={key}
          onChange={(e) => setKey(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') handleSave(); }}
          aria-label="NVIDIA API Key"
        />
        <button
          type="button"
          className="btn api-settings__toggle-btn"
          onClick={() => setShowKey(!showKey)}
          aria-label={showKey ? 'Hide API key' : 'Show API key'}
        >
          {showKey ? '🙈' : '👁️'}
        </button>
      </div>

      <div className="api-settings__actions">
        <button
          type="button"
          className="btn btn-primary"
          onClick={handleSave}
          disabled={!key.trim()}
        >
          {isConfigured ? 'Update Key' : 'Save Key'}
        </button>
        {isConfigured && (
          <button type="button" className="btn api-settings__clear-btn" onClick={handleClear}>
            Clear
          </button>
        )}
      </div>
    </div>
  );
}
