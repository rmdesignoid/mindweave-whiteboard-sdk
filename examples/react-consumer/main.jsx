import React, { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Whiteboard } from 'mindweave-whiteboard-sdk';
import 'mindweave-whiteboard-sdk/style.css';

function loadDocument(storageKey) {
  const saved = localStorage.getItem(storageKey);
  return saved === null ? { version: 1, items: {} } : JSON.parse(saved);
}

function TestBoard({ id, title, readOnly = false }) {
  const storageKey = `mindweave-sdk-test:${id}`;
  const [initialDocument] = useState(() => loadDocument(storageKey));
  const documentRef = useRef(initialDocument);

  function saveDocument(nextDocument) {
    documentRef.current = nextDocument;
    localStorage.setItem(storageKey, JSON.stringify(nextDocument));
  }

  return (
    <section aria-label={title} style={{ minWidth: 0 }}>
      <h2>{title}</h2>
      <div style={{ height: 480, border: '1px solid #a8a8a8' }}>
        <Whiteboard
          key={readOnly ? 'read-only' : 'editing'}
          title={title}
          initialDocument={documentRef.current}
          readOnly={readOnly}
          onChange={saveDocument}
        />
      </div>
    </section>
  );
}

function App() {
  const [readOnly, setReadOnly] = useState(false);

  return (
    <main style={{ maxWidth: 1440, margin: '0 auto', padding: 24, fontFamily: 'system-ui' }}>
      <h1>Teste de integração do whiteboard</h1>
      <p>
        <label>
          Campo fora dos quadros{' '}
          <input type="text" />
        </label>
      </p>
      <label>
        <input
          type="checkbox"
          checked={readOnly}
          onChange={(event) => setReadOnly(event.target.checked)}
        />{' '}
        Quadro A em modo somente leitura
      </label>
      <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))' }}>
        <TestBoard id="a" title="Quadro A" readOnly={readOnly} />
        <TestBoard id="b" title="Quadro B" />
      </div>
    </main>
  );
}

createRoot(document.getElementById('root')).render(<App />);
