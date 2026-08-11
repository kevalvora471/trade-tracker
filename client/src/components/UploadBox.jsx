import { useRef, useState } from 'react';

export default function UploadBox({ onUploaded, onCleared, hasData, meta }) {
  const [dragging, setDragging] = useState(false);
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef(null);

  const pick = (f) => {
    setError('');
    if (!f) return;
    if (!/\.(xlsx|xls)$/i.test(f.name)) {
      setError('Only .xlsx or .xls files are supported.');
      return;
    }
    setFile(f);
  };

  const submit = async () => {
    if (!file) return;
    setUploading(true);
    setError('');
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await fetch('/api/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      onUploaded(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setUploading(false);
    }
  };

  const clear = async () => {
    if (!window.confirm('Remove all saved trade data?')) return;
    await fetch('/api/trades', { method: 'DELETE' });
    setFile(null);
    onCleared();
  };

  return (
    <div className="upload-wrap">
      <div className="card upload-card">
        <h2>Upload your trades Excel file</h2>
        <p className="muted">
          Export from Quotex (.xlsx / .xls). Columns expected: Info, Open time, Amount, Income.
          Trades placed at the same time on the same pair are counted as one signal.
        </p>

        <div
          className={`dropzone ${dragging ? 'dragging' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            pick(e.dataTransfer.files[0]);
          }}
          onClick={() => inputRef.current?.click()}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,.xls"
            hidden
            onChange={(e) => pick(e.target.files[0])}
          />
          {file ? (
            <div>
              <div className="file-name">{file.name}</div>
              <div className="muted">({(file.size / 1024).toFixed(0)} KB) — click to choose another</div>
            </div>
          ) : (
            <div>
              <div className="drop-icon">⬆</div>
              <div>Drag & drop your Excel file here, or <span className="link">browse</span></div>
            </div>
          )}
        </div>

        {file && (
          <button className="btn primary" onClick={submit} disabled={uploading}>
            {uploading ? 'Analyzing…' : `Analyze ${file.name}`}
          </button>
        )}
        {error && <div className="error">{error}</div>}
      </div>

      {hasData && (
        <div className="card existing-card">
          <h3>Existing data</h3>
          <p className="muted">
            {meta?.fileName} — uploaded {meta?.uploadedAt ? new Date(meta.uploadedAt).toLocaleString() : ''}
            <br />
            {meta?.rawRows} raw rows, converted to {meta?.targetTZ} timezone.
          </p>
          <button className="btn danger" onClick={clear}>Clear all data</button>
        </div>
      )}
    </div>
  );
}
