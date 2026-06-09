import { useCallback, useState } from 'react';
import { UploadModule } from './components/UploadModule';
import { ReportGenerator } from './components/ReportGenerator';
import { ReportActions } from './components/ReportActions';
import FrameResultsTable from './components/FrameResultsTable';
import { ApiKeySettings } from './components/ApiKeySettings';
import { usePipeline } from './hooks/usePipeline';
import { hasNvidiaApiKey } from './utils/nvidiaOCR';
import type { UploadError } from './types/index';
import './App.css';

function App() {
  const { stage, progress, stageMessage, results, error, startProcessing, reset } = usePipeline();
  const [uploadError, setUploadError] = useState<UploadError | null>(null);
  const [, setKeyVersion] = useState(0); // force re-render when key changes

  const handleFileAccepted = useCallback(
    (file: File, _type: 'image' | 'video') => {
      setUploadError(null);
      reset();
      startProcessing(file);
    },
    [startProcessing, reset]
  );

  const handleUploadError = useCallback((err: UploadError) => {
    setUploadError(err);
  }, []);

  const handleCopyPlate = useCallback(() => {
    if (results?.plateNumber.formattedPlate) {
      navigator.clipboard.writeText(results.plateNumber.formattedPlate).catch(() => {});
    }
  }, [results]);

  const handleFlagForReview = useCallback(() => {}, []);

  const isProcessing = stage !== 'idle' && stage !== 'complete' && stage !== 'error';

  return (
    <div className="app">
      {/* Header */}
      <header className="app__header">
        <div className="app__logo">
          <svg width="40" height="40" viewBox="0 0 64 64" fill="none" aria-hidden="true">
            <circle cx="26" cy="26" r="18" stroke="#2563eb" strokeWidth="4" fill="#f0f6ff"/>
            <circle cx="20" cy="20" r="5" fill="#bfdbfe" opacity="0.6"/>
            <line x1="39" y1="39" x2="56" y2="56" stroke="#1e293b" strokeWidth="5" strokeLinecap="round"/>
            <rect x="16" y="26" width="20" height="9" rx="3" fill="#2563eb"/>
            <rect x="20" y="22" width="12" height="7" rx="2" fill="#2563eb"/>
            <circle cx="20" cy="35" r="2.5" fill="#1e293b"/>
            <circle cx="32" cy="35" r="2.5" fill="#1e293b"/>
          </svg>
          <div>
            <h1 className="app__title">LensTrace ID</h1>
            <p className="app__subtitle">Vehicle &amp; Number Plate Detector</p>
          </div>
        </div>
        {stage === 'complete' && (
          <button
            type="button"
            className="btn btn-primary app__new-scan-btn"
            onClick={() => { reset(); setUploadError(null); }}
          >
            + New Scan
          </button>
        )}
      </header>

      <main className="app__workspace">
        {/* Idle State — Upload + Features */}
        {(stage === 'idle' || stage === 'error') && (
          <>
            <section className="app__hero">
              <h2 className="app__hero-title">Forensic Vehicle Identification</h2>
              <p className="app__hero-desc">
                Upload a photo or video of a vehicle. LensTrace will detect the vehicle,
                locate the number plate, and read it — all processed locally in your browser.
              </p>
            </section>

            <UploadModule onFileAccepted={handleFileAccepted} onError={handleUploadError} />

            {/* API Key Settings */}
            <ApiKeySettings onKeySet={() => setKeyVersion(v => v + 1)} />

            {!hasNvidiaApiKey() && (
              <div className="app__api-notice">
                <span>💡</span>
                <span>Add an NVIDIA API key above for accurate plate reading. Without it, local OCR (Tesseract) will be used as fallback.</span>
              </div>
            )}

            {/* Features Grid */}
            <section className="app__features">
              <div className="app__feature card">
                <span className="app__feature-icon">🔒</span>
                <h3>100% Private</h3>
                <p>All processing runs locally. No data leaves your device.</p>
              </div>
              <div className="app__feature card">
                <span className="app__feature-icon">🚗</span>
                <h3>Vehicle Detection</h3>
                <p>AI-powered detection of cars, motorcycles, trucks, and buses.</p>
              </div>
              <div className="app__feature card">
                <span className="app__feature-icon">🔍</span>
                <h3>Plate Recognition</h3>
                <p>OCR with Indian plate format reconstruction and error correction.</p>
              </div>
              <div className="app__feature card">
                <span className="app__feature-icon">🎬</span>
                <h3>Video Analysis</h3>
                <p>Multi-frame extraction with automatic best-frame selection.</p>
              </div>
            </section>
          </>
        )}

        {/* Upload Error */}
        {uploadError && (
          <div className="app__error" role="alert">
            <span className="app__error-icon">⚠️</span>
            {uploadError.message}
          </div>
        )}

        {/* Pipeline Error */}
        {error && stage === 'error' && (
          <div className="app__error" role="alert">
            <span className="app__error-icon">❌</span>
            {error}
          </div>
        )}

        {/* Processing Stage Indicator */}
        {isProcessing && stageMessage && (
          <section className="app__processing card">
            <div className="app__processing-header">
              <div className="spinner" aria-hidden="true" />
              <span className="app__stage-message">{stageMessage}</span>
            </div>
            <div className="app__progress-bar">
              <div
                className="app__progress-fill"
                style={{ width: `${progress}%` }}
              />
            </div>
            <span className="app__progress-label font-data">{progress}%</span>
          </section>
        )}

        {/* Results */}
        {stage === 'complete' && results && (
          <section className="app__results">
            <h2 className="app__results-title">Detection Results</h2>

            <ReportGenerator
              results={results}
              onCopyPlate={handleCopyPlate}
              onFlagForReview={handleFlagForReview}
            />

            <ReportActions
              plateNumber={results.plateNumber.formattedPlate}
              confidence={results.confidenceScore}
            />

            {results.frameResults && results.frameResults.length > 0 && (
              <div className="app__frame-results">
                <h3>Frame Analysis</h3>
                <FrameResultsTable frameResults={results.frameResults} />
              </div>
            )}
          </section>
        )}
      </main>

      {/* Footer */}
      <footer className="app__footer">
        <p>LensTrace ID — Forensic Vehicle Identification Tool</p>
        <p className="app__footer-note">All processing is client-side. No data is transmitted or stored.</p>
      </footer>
    </div>
  );
}

export default App;
