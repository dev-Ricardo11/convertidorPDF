import React, { useState } from 'react';
import { rag } from './utils/rag';
import { Upload, FileText, Download, CheckCircle, AlertCircle, Phone, Clock, TrendingUp } from 'lucide-react';

type ProcessingState = 'idle' | 'processing' | 'success' | 'error';

interface Results {
  totalLlamadas: number;
  totalAtendidas20: number;
  sla: number;
}

/* ─── Mini componente de tarjeta de métrica ─── */
function MetricCard({
  icon,
  label,
  value,
  accent,
  textColor,
  bg,
  badge,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  accent: string;
  textColor: string;
  bg: string;
  badge?: boolean;
}) {
  return (
    <div
      style={{
        background: bg,
        borderRadius: '14px',
        padding: '18px 20px 14px',
        display: 'flex',
        flexDirection: 'column',
        gap: '6px',
        boxShadow: `0 2px 12px ${accent}33`,
        border: `1.5px solid ${accent}44`,
        flex: 1,
        minWidth: 0,
      }}
    >
      {/* ícono + label */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
        <span style={{ color: accent, display: 'flex' }}>{icon}</span>
        <span style={{ fontSize: '11px', fontWeight: 600, color: '#64748b', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
          {label}
        </span>
      </div>

      {/* valor */}
      {badge ? (
        <div
          style={{
            display: 'inline-flex',
            alignSelf: 'flex-start',
            background: accent,
            color: 'white',
            borderRadius: '10px',
            padding: '4px 14px',
            fontSize: '26px',
            fontWeight: 800,
            letterSpacing: '-0.5px',
            marginTop: '2px',
            boxShadow: `0 4px 12px ${accent}55`,
          }}
        >
          {value}
        </div>
      ) : (
        <span
          style={{
            fontSize: '30px',
            fontWeight: 800,
            color: textColor,
            letterSpacing: '-1px',
            lineHeight: 1.1,
            marginTop: '2px',
          }}
        >
          {value}
        </span>
      )}
    </div>
  );
}



function App() {
  const [file, setFile] = useState<File | null>(null);
  const [state, setState] = useState<ProcessingState>('idle');
  const [results, setResults] = useState<Results | null>(null);
  const [modifiedPdf, setModifiedPdf] = useState<Uint8Array | null>(null);
  const [error, setError] = useState<string>('');
  const [isDragging, setIsDragging] = useState(false);

  const handleFileSelect = (selectedFile: File) => {
    if (selectedFile.type === 'application/pdf') {
      setFile(selectedFile);
      setState('idle');
      setError('');
      setModifiedPdf(null);
      setResults(null);
    } else {
      setError('Por favor selecciona un archivo PDF válido');
    }
  };

  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); setIsDragging(true); };
  const handleDragLeave = (e: React.DragEvent) => { e.preventDefault(); setIsDragging(false); };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault(); setIsDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) handleFileSelect(f);
  };

  const handleProcess = async () => {
    if (!file) return;
    setState('processing');
    setError('');
    try {
      const result = await rag(file);
      setResults({ totalLlamadas: result.totalLlamadas, totalAtendidas20: result.totalAtendidas20, sla: result.sla });
      setModifiedPdf(result.modifiedPdfBytes);
      setState('success');
    } catch (err) {
      setState('error');
      setError(err instanceof Error ? err.message : 'Error al procesar el PDF');
    }
  };

  const handleDownload = () => {
    if (!modifiedPdf || !file) return;
    const blob = new Blob([modifiedPdf as any], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name.replace('.pdf', '_CON_SLA.pdf');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleReset = () => { setFile(null); setState('idle'); setResults(null); setModifiedPdf(null); setError(''); };

  const getSlaColor = (sla: number) => {
    if (sla >= 80) return '#16a34a';
    if (sla >= 60) return '#d97706';
    return '#dc2626';
  };

  return (
    <div className="min-h-screen" style={{ background: 'linear-gradient(135deg,#f0f4ff 0%,#e8edf8 50%,#f5f0ff 100%)' }}>
      <div className="container mx-auto px-4 py-12">
        <div style={{ maxWidth: '660px', margin: '0 auto' }}>

          {/* ── Header ── */}
          <div style={{ marginBottom: '32px' }}>
            <h1 style={{ fontSize: '2.2rem', fontWeight: 800, color: '#0f172a', marginBottom: '6px', letterSpacing: '-0.5px' }}>
              REPORTE DE <span style={{ color: '#2563eb' }}>LLAMADAS</span>
            </h1>

          </div>

          {/* ── Tarjeta principal ── */}
          <div style={{
            background: 'white',
            borderRadius: '20px',
            boxShadow: '0 8px 40px rgba(37,99,235,0.09)',
            padding: '32px',
            border: '1px solid #e2e8f0',
          }}>
            {!file ? (
              /* ── Drop zone ── */
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                style={{
                  border: `2px dashed ${isDragging ? '#2563eb' : '#cbd5e1'}`,
                  borderRadius: '16px',
                  padding: '56px 32px',
                  textAlign: 'center',
                  background: isDragging ? '#eff6ff' : '#f8fafc',
                  transition: 'all 0.2s ease',
                  cursor: 'pointer',
                }}
              >
                <Upload size={52} color={isDragging ? '#2563eb' : '#94a3b8'} style={{ margin: '0 auto 16px' }} />
                <h3 style={{ fontSize: '20px', fontWeight: 700, color: '#334155', marginBottom: '8px' }}>
                  Arrastra tu PDF aquí
                </h3>
                <p style={{ color: '#94a3b8', marginBottom: '20px' }}>o haz clic para seleccionar</p>
                <input type="file" accept="application/pdf"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFileSelect(f); }}
                  className="hidden" id="file-input"
                />
                <label htmlFor="file-input" style={{
                  display: 'inline-block',
                  background: 'linear-gradient(135deg,#2563eb,#1d4ed8)',
                  color: 'white',
                  padding: '12px 28px',
                  borderRadius: '10px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  boxShadow: '0 4px 14px rgba(37,99,235,0.35)',
                  fontSize: '15px',
                  transition: 'opacity 0.2s',
                }}>
                  Seleccionar archivo
                </label>
              </div>
            ) : (
              <div>
                {/* Chip del archivo */}
                <div style={{
                  display: 'flex', alignItems: 'center', gap: '12px',
                  padding: '14px 16px',
                  background: '#f1f5f9',
                  borderRadius: '12px',
                  marginBottom: '24px',
                  border: '1px solid #e2e8f0',
                }}>
                  <div style={{
                    background: 'linear-gradient(135deg,#2563eb,#1d4ed8)',
                    borderRadius: '10px', padding: '8px', display: 'flex',
                  }}>
                    <FileText size={20} color="white" />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontWeight: 600, color: '#1e293b', fontSize: '14px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {file.name}
                    </p>
                    <p style={{ color: '#94a3b8', fontSize: '12px' }}>{(file.size / 1024).toFixed(2)} KB</p>
                  </div>
                  <button onClick={handleReset} style={{
                    background: 'none', border: 'none', cursor: 'pointer',
                    color: '#94a3b8', fontSize: '18px', padding: '4px 8px', borderRadius: '6px',
                  }}>✕</button>
                </div>

                {/* Botón analizar */}
                {state === 'idle' && (
                  <button onClick={handleProcess} style={{
                    width: '100%',
                    background: 'linear-gradient(135deg,#2563eb,#1d4ed8)',
                    color: 'white',
                    border: 'none',
                    padding: '14px',
                    borderRadius: '12px',
                    fontWeight: 700,
                    fontSize: '16px',
                    cursor: 'pointer',
                    boxShadow: '0 4px 18px rgba(37,99,235,0.35)',
                    letterSpacing: '0.02em',
                  }}>
                    Analizar PDF
                  </button>
                )}

                {/* Spinner */}
                {state === 'processing' && (
                  <div style={{ textAlign: 'center', padding: '40px 0' }}>
                    <div style={{
                      width: '52px', height: '52px', border: '4px solid #e2e8f0',
                      borderTopColor: '#2563eb', borderRadius: '50%',
                      animation: 'spin 0.8s linear infinite', margin: '0 auto 16px',
                    }} />
                    <p style={{ color: '#64748b', fontWeight: 500 }}>Procesando PDF...</p>
                  </div>
                )}

                {/* Resultados */}
                {state === 'success' && results && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>

                    {/* Banner de éxito */}
                    <div style={{
                      display: 'flex', alignItems: 'center', gap: '10px',
                      padding: '12px 16px',
                      background: '#f0fdf4',
                      borderRadius: '12px',
                      border: '1.5px solid #bbf7d0',
                    }}>
                      <CheckCircle size={20} color="#16a34a" />
                      <span style={{ fontWeight: 600, color: '#15803d', fontSize: '15px' }}>Análisis completado exitosamente</span>
                    </div>

                    {/* 3 tarjetas de métricas */}
                    <div style={{ display: 'flex', gap: '12px' }}>
                      <MetricCard
                        icon={<Phone size={15} />}
                        label="TTL Llamadas"
                        value={results.totalLlamadas.toLocaleString()}
                        accent="#2563eb"
                        textColor="#1e293b"
                        bg="#f0f6ff"
                      />
                      <MetricCard
                        icon={<Clock size={15} />}
                        label="Llamadas ≤20s"
                        value={results.totalAtendidas20.toLocaleString()}
                        accent="#7c3aed"
                        textColor="#1e293b"
                        bg="#f5f0ff"
                      />
                      <MetricCard
                        icon={<TrendingUp size={15} />}
                        label="SLA"
                        value={`${results.sla.toFixed(2)}%`}
                        accent={getSlaColor(results.sla)}
                        textColor={getSlaColor(results.sla)}
                        bg={results.sla >= 80 ? '#f0fdf4' : results.sla >= 60 ? '#fffbeb' : '#fef2f2'}
                        badge
                      />
                    </div>

                    {/* Barra de progreso del SLA */}
                    <div style={{ padding: '12px 16px', background: '#f8fafc', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                        <span style={{ fontSize: '12px', fontWeight: 600, color: '#64748b' }}>Nivel de SLA</span>
                        <span style={{ fontSize: '12px', fontWeight: 700, color: getSlaColor(results.sla) }}>
                          {results.sla >= 80 ? '✓ Óptimo' : results.sla >= 60 ? '⚠ Aceptable' : '✗ Crítico'}
                        </span>
                      </div>
                      <div style={{ background: '#e2e8f0', borderRadius: '99px', height: '8px', overflow: 'hidden' }}>
                        <div style={{
                          width: `${Math.min(results.sla, 100)}%`,
                          height: '100%',
                          background: `linear-gradient(90deg, ${getSlaColor(results.sla)}, ${getSlaColor(results.sla)}aa)`,
                          borderRadius: '99px',
                          transition: 'width 0.8s ease',
                        }} />
                      </div>
                    </div>

                    {/* Botones de acción */}
                    <div style={{ display: 'flex', gap: '10px' }}>
                      <button onClick={handleDownload} style={{
                        flex: 1,
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                        background: 'linear-gradient(135deg,#2563eb,#1d4ed8)',
                        color: 'white', border: 'none',
                        padding: '13px', borderRadius: '12px',
                        fontWeight: 700, fontSize: '14px', cursor: 'pointer',
                        boxShadow: '0 4px 14px rgba(37,99,235,0.3)',
                      }}>
                        <Download size={17} />
                        Descargar PDF con resultados
                      </button>
                      <button onClick={handleReset} style={{
                        padding: '13px 20px',
                        border: '1.5px solid #e2e8f0',
                        borderRadius: '12px',
                        fontWeight: 600, fontSize: '14px',
                        cursor: 'pointer',
                        background: 'white',
                        color: '#475569',
                      }}>
                        Nuevo
                      </button>
                    </div>
                  </div>
                )}

                {/* Error */}
                {state === 'error' && (
                  <div style={{ background: '#fef2f2', border: '1.5px solid #fecaca', borderRadius: '12px', padding: '20px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                      <AlertCircle size={20} color="#dc2626" />
                      <span style={{ fontWeight: 700, color: '#991b1b' }}>Error al procesar</span>
                    </div>
                    <p style={{ color: '#dc2626', marginBottom: '16px', fontSize: '14px' }}>{error}</p>
                    <button onClick={() => setState('idle')} style={{
                      background: '#dc2626', color: 'white', border: 'none',
                      padding: '10px 20px', borderRadius: '8px', fontWeight: 600, cursor: 'pointer',
                    }}>
                      Reintentar
                    </button>
                  </div>
                )}
              </div>
            )}

            {error && !file && (
              <div style={{ marginTop: '16px', padding: '14px 16px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px' }}>
                <p style={{ color: '#dc2626', fontSize: '13px' }}>{error}</p>
              </div>
            )}
          </div>

          {/* Footer */}
          <div style={{ marginTop: '24px', textAlign: 'center', color: '#94a3b8', fontSize: '13px' }}>
            <p>Reporte de llamadas - EVT</p>
          </div>
        </div>
      </div>

      {/* Keyframe para el spinner */}
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

export default App;
