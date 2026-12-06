import React, { useEffect, useMemo, useRef, useState } from "react";
import "./App.css";

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
const HISTORY_KEY = "raithumithra_agro_history_v1";

const CROPS = [
  { id: "paddy", name: "Paddy (Rice)", scientific: "Oryza sativa", code: "ORYZ-01", icon: "🌾", diseases: "Bacterial Blight, Blast, Brown Spot, Tungro" },
  { id: "wheat", name: "Wheat", scientific: "Triticum aestivum", code: "TRIT-02", icon: "🌿", diseases: "Brown Rust, Fusarium Head Blight, Septoria" },
];

const GLOBAL_LANGUAGES = [
  { code: "en", label: "English" }, { code: "es", label: "Español (Spanish)" },
  { code: "pt", label: "Português (Portuguese)" }, { code: "fr", label: "Français (French)" },
  { code: "sw", label: "Kiswahili (Swahili)" }, { code: "hi", label: "हिन्दी (Hindi)" },
  { code: "te", label: "తెలుగు (Telugu)" }, { code: "vi", label: "Tiếng Việt (Vietnamese)" },
  { code: "de", label: "Deutsch (German)" }, { code: "ar", label: "العربية (Arabic)" },
];

function parseConfidence(val) {
  if (val === null || val === undefined) return null;
  if (typeof val === "number") return val <= 1 ? val * 100 : val;
  if (typeof val === "string") {
    const cleaned = parseFloat(val.replace("%", "").trim());
    if (!Number.isNaN(cleaned)) return cleaned <= 1 ? cleaned * 100 : cleaned;
  }
  return null;
}

function normalizeResult(data, cropType, fileName) {
  const payload = data?.data && typeof data.data === "object" ? data.data : data;
  const parsedConf = parseConfidence(payload.confidence ?? payload.score ?? payload.confidence_score);
  return {
    id: `${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    timestamp: new Date().toISOString(),
    fileName: fileName || "foliage_specimen.jpg",
    cropType,
    cropName: CROPS.find((c) => c.id === cropType)?.name || cropType,
    disease: payload.disease || payload.result || "Pathology Undetermined",
    scientificName: payload.scientific_name || "Species unclassified",
    confidence: parsedConf,
    severity: payload.severity || "Moderate",
    symptoms: Array.isArray(payload.symptoms) ? payload.symptoms : [],
    treatment: payload.treatment || "Consult certified agronomy guidance.",
    organicTreatment: payload.organic_treatment || "Consider bio-control options such as Trichoderma where locally recommended.",
    chemicalTreatment: payload.chemical_treatment || "Use registered products only and follow local label instructions.",
    prevention: payload.prevention || "Implement crop rotation, balanced fertilization and certified seed stock.",
    localizedAdvice: payload.localized_advice || payload.treatment || "",
    language: payload.language || "en",
    raw: payload,
  };
}

function Icon({ name, size = 18 }) {
  const paths = {
    overview: <><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></>,
    scan: <><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M8 12h8M12 8v8"/></>,
    history: <><path d="M3 12a9 9 0 1 0 2.6-6.4L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/></>,
    chat: <><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z"/></>,
    leaf: <><path d="M20 4c-8 0-14 3-14 10a6 6 0 0 0 6 6c7 0 10-8 8-16Z"/><path d="M4 21c2-5 6-8 12-11"/></>,
    upload: <><path d="M12 16V4m-5 5 5-5 5 5"/><path d="M4 16v4h16v-4"/></>,
    arrow: <><path d="M5 12h14M12 5l7 7-7 7"/></>,
    check: <path d="m5 12 4 4L19 6"/>,
    trash: <><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"/></>,
    close: <><path d="m18 6-12 12M6 6l12 12"/></>,
    send: <><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></>,
    activity: <><path d="M3 12h4l3-8 4 16 3-8h4"/></>,
    shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/></>,
    calendar: <><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] || paths.leaf}</svg>;
}

export default function App() {
  const [isBooting, setIsBooting] = useState(true);
  const [bootLog, setBootLog] = useState("INITIALIZING RAITHUMITHRA AI...");
  const [activeTab, setActiveTab] = useState("diagnostic");
  const [selectedCrop, setSelectedCrop] = useState("paddy");
  const [selectedLang, setSelectedLang] = useState("en");
  const [selectedFile, setSelectedFile] = useState(null);
  const [isMobileDevice, setIsMobileDevice] = useState(false);
  const [previewUrl, setPreviewUrl] = useState("");
  const [isScanning, setIsScanning] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [diagnosis, setDiagnosis] = useState(null);
  const [protocolTab, setProtocolTab] = useState("primary");
  const [scanHistory, setScanHistory] = useState(() => {
    try {
      const saved = localStorage.getItem(HISTORY_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  const [chatInput, setChatInput] = useState("");
  const [isChatStreaming, setIsChatStreaming] = useState(false);
  const [messages, setMessages] = useState([{
    role: "assistant",
    text: "Welcome to Raithumithra AI. I can help you understand crop symptoms, disease prevention and responsible treatment options. What would you like to know?",
  }]);
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const chatEndRef = useRef(null);

  useEffect(() => {
    // Phones and tablets usually expose a coarse pointer; the user-agent check
    // covers mobile browsers that report pointer information inconsistently.
    const mobile = window.matchMedia?.("(pointer: coarse)").matches ||
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    setIsMobileDevice(Boolean(mobile));
  }, []);

  useEffect(() => {
    if (!isBooting) return;
    const t1 = setTimeout(() => setBootLog("LOADING CROP VISION MODEL..."), 450);
    const t2 = setTimeout(() => setBootLog("CONNECTING AGRONOMY SERVICES..."), 950);
    const t3 = setTimeout(() => setBootLog("SYSTEM READY"), 1400);
    const t4 = setTimeout(() => setIsBooting(false), 1750);
    return () => [t1, t2, t3, t4].forEach(clearTimeout);
  }, [isBooting]);

  useEffect(() => {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(scanHistory.slice(0, 50))); }
    catch { /* local storage unavailable */ }
  }, [scanHistory]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, activeTab]);

  useEffect(() => () => {
    if (previewUrl?.startsWith("blob:")) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  function triggerReplayIntro() {
    setBootLog("INITIALIZING RAITHUMITHRA AI...");
    setIsBooting(true);
  }

  function handleFileDrop(file) {
    setErrorMessage("");
    setDiagnosis(null);
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setErrorMessage("Please select a JPG, PNG or WEBP image.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrorMessage("Image size exceeds 10 MB. Please choose a smaller file.");
      return;
    }
    if (previewUrl?.startsWith("blob:")) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  }

  function handleClearSpecimen(event) {
    event?.stopPropagation();
    setSelectedFile(null);
    if (previewUrl?.startsWith("blob:")) URL.revokeObjectURL(previewUrl);
    setPreviewUrl("");
    setDiagnosis(null);
    setErrorMessage("");
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
  }

  async function handleLoadBenchmark(crop) {
    setSelectedCrop(crop);
    setErrorMessage("");
    setDiagnosis(null);
    const sampleUrl = crop === "paddy"
      ? "https://images.unsplash.com/photo-1536657464919-892534f60d6e?w=700&auto=format&fit=crop&q=80"
      : "https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?w=700&auto=format&fit=crop&q=80";
    try {
      const response = await fetch(sampleUrl);
      if (!response.ok) throw new Error("Sample image unavailable");
      const blob = await response.blob();
      const file = new File([blob], `${crop}_benchmark_specimen.jpg`, { type: "image/jpeg" });
      handleFileDrop(file);
    } catch {
      setErrorMessage("Sample download failed. Please choose an image from your device.");
    }
  }

  async function triggerInference(event) {
    event?.preventDefault();
    if (!selectedFile) {
      setErrorMessage("Please upload a crop image before starting the analysis.");
      return;
    }
    setIsScanning(true);
    setErrorMessage("");
    setDiagnosis(null);
    try {
      const body = new FormData();
      body.append("file", selectedFile);
      body.append("crop_type", selectedCrop);
      body.append("language", selectedLang);
      const response = await fetch(`${API_BASE}/analyze-crop`, { method: "POST", body });
      const raw = await response.text();
      let payload;
      try { payload = JSON.parse(raw); } catch { payload = { message: raw }; }
      if (!response.ok) throw new Error(payload?.detail || payload?.message || `Inference error (${response.status})`);
      const normalized = normalizeResult(payload, selectedCrop, selectedFile.name);
      setDiagnosis(normalized);
      setScanHistory((previous) => [normalized, ...previous]);
    } catch (error) {
      setErrorMessage(`${error.message || "Inference failed."} Check that the backend is reachable at ${API_BASE}.`);
    } finally {
      setIsScanning(false);
    }
  }

  async function handleSendQuery(event) {
    event?.preventDefault();
    const query = chatInput.trim();
    if (!query || isChatStreaming) return;
    setChatInput("");
    setMessages((previous) => [...previous, { role: "user", text: query }]);
    setIsChatStreaming(true);
    try {
      const response = await fetch(`${API_BASE}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: query,
          language: selectedLang,
          crop_context: diagnosis ? {
            crop: diagnosis.cropName,
            disease: diagnosis.disease,
            severity: diagnosis.severity,
          } : null,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.detail || "Agronomy model unreachable.");
      setMessages((previous) => [...previous, {
        role: "assistant",
        text: data.answer || "Model response generated per IPM guidelines.",
      }]);
    } catch (error) {
      setMessages((previous) => [...previous, {
        role: "assistant",
        text: `Connection error: ${error.message}`,
      }]);
    } finally {
      setIsChatStreaming(false);
    }
  }

  function launchChatPrompt(prompt) {
    setChatInput(prompt);
    setActiveTab("chat");
  }

  const stats = useMemo(() => ({
    total: scanHistory.length,
    paddy: scanHistory.filter((item) => item.cropType === "paddy").length,
    wheat: scanHistory.filter((item) => item.cropType === "wheat").length,
    latest: scanHistory[0] || null,
  }), [scanHistory]);

  const treatmentText = protocolTab === "primary"
    ? diagnosis?.treatment
    : protocolTab === "chemical" ? diagnosis?.chemicalTreatment : diagnosis?.organicTreatment;

  return (
    <div className="enterprise-app">
      <div className={`boot-screen ${isBooting ? "visible" : "hidden"}`}>
        <div className="boot-mark"><Icon name="leaf" size={32} /></div>
        <div className="boot-brand">RAITHUMITHRA <span>AI</span></div>
        <div className="boot-track"><i /></div>
        <p>{bootLog}</p>
        <button onClick={() => setIsBooting(false)}>Skip introduction</button>
      </div>

      <aside className="enterprise-sidebar">
        <button className="enterprise-brand" onClick={() => setActiveTab("diagnostic")}>
          <span className="enterprise-logo"><Icon name="leaf" size={22} /></span>
          <span><strong>Raithumithra</strong><small>AGRICULTURE INTELLIGENCE</small></span>
        </button>

        <div className="sidebar-caption">MAIN MENU</div>
        <nav className="enterprise-nav">
          <button className={activeTab === "diagnostic" ? "enterprise-nav-link active" : "enterprise-nav-link"} onClick={() => setActiveTab("diagnostic")}><Icon name="overview"/> <span>Overview & Diagnosis</span></button>
          <button className={activeTab === "history" ? "enterprise-nav-link active" : "enterprise-nav-link"} onClick={() => setActiveTab("history")}><Icon name="history"/> <span>Analysis Records</span><b>{scanHistory.length}</b></button>
          <button className={activeTab === "chat" ? "enterprise-nav-link active" : "enterprise-nav-link"} onClick={() => setActiveTab("chat")}><Icon name="chat"/> <span>AI Agronomy Assistant</span></button>
        </nav>

        <div className="sidebar-caption tools-caption">SYSTEM</div>
        <div className="system-card">
          <div className="system-card-top"><span className="system-pulse"/><span>AI SERVICES</span><b>ONLINE</b></div>
          <p>Crop intelligence services are ready to assist your field assessments.</p>
          <div className="system-progress"><span/></div>
          <small>VISION + AGRONOMY ENGINE</small>
        </div>
        <div className="sidebar-bottom">
          <div className="sidebar-avatar">R</div>
          <div><strong>Raithumithra AI</strong><small>Field intelligence platform</small></div>
          <button title="Replay introduction" onClick={triggerReplayIntro}>↻</button>
        </div>
      </aside>

      <div className="enterprise-main">
        <header className="enterprise-topbar">
          <div className="topbar-left">
            <span className="topbar-context">AGRICULTURE / <b>{activeTab === "diagnostic" ? "DASHBOARD" : activeTab === "history" ? "RECORDS" : "AI ASSISTANT"}</b></span>
            <span className="topbar-date"><Icon name="calendar" size={14}/> {new Date().toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}</span>
          </div>
          <div className="topbar-right">
            <span className="topbar-status"><i/> All systems operational</span>
            <label className="language-control"><span>Language</span><select value={selectedLang} onChange={(e) => setSelectedLang(e.target.value)} aria-label="Language">
              {GLOBAL_LANGUAGES.map((language) => <option key={language.code} value={language.code}>{language.label}</option>)}
            </select></label>
            <div className="topbar-user">R</div>
          </div>
        </header>

        {activeTab === "diagnostic" && (
          <main className="enterprise-content">
            <section className="dashboard-heading">
              <div>
                <div className="eyebrow">AGRICULTURE INTELLIGENCE PLATFORM <span/></div>
                <h1>Crop health <em>dashboard</em></h1>
                <p>Monitor crop conditions, identify possible diseases and make informed field decisions.</p>
              </div>
              <div className="heading-date"><span>YOUR WORKSPACE</span><strong>Field overview</strong><small>AI-assisted crop diagnostics</small></div>
            </section>

            <section className="metric-grid">
              <article className="metric-card"><div className="metric-top"><span>Total analyses</span><i className="metric-icon green"><Icon name="activity"/></i></div><strong>{stats.total}</strong><small><span className="metric-dot"/> Saved on this device</small></article>
              <article className="metric-card"><div className="metric-top"><span>Paddy analyses</span><i className="metric-icon amber">🌾</i></div><strong>{stats.paddy}</strong><small>Rice crop records</small></article>
              <article className="metric-card"><div className="metric-top"><span>Wheat analyses</span><i className="metric-icon blue">🌿</i></div><strong>{stats.wheat}</strong><small>Wheat crop records</small></article>
              <article className="metric-card"><div className="metric-top"><span>AI service status</span><i className="metric-icon green"><Icon name="shield"/></i></div><strong className="metric-online">Ready</strong><small><span className="metric-dot"/> Backend connection checked on request</small></article>
            </section>

            <div className="section-title-row">
              <div><span className="section-kicker">WORKSPACE</span><h2>New crop assessment</h2><p>Select a crop, add a leaf image and run the AI analysis.</p></div>
              <span className="secure-label"><Icon name="shield" size={14}/> SECURE IMAGE INPUT</span>
            </div>

            <div className="crop-select-grid">
              {CROPS.map((crop) => (
                <button key={crop.id} className={`crop-select-card ${selectedCrop === crop.id ? "chosen" : ""}`} onClick={() => { setSelectedCrop(crop.id); setDiagnosis(null); }}>
                  <span className="crop-select-icon">{crop.icon}</span>
                  <span className="crop-select-info"><strong>{crop.name}</strong><small>{crop.scientific} · {crop.code}</small><small className="crop-diseases">{crop.diseases}</small></span>
                  <span className="crop-select-check">{selectedCrop === crop.id ? <Icon name="check" size={15}/> : ""}</span>
                </button>
              ))}
            </div>

            <div className="diagnostic-layout">
              <section className="enterprise-panel upload-card">
                <div className="panel-title-line"><div><span className="panel-step">01</span><div><h3>Upload crop image</h3><p>Choose a clear image of the affected leaf.</p></div></div><span className="file-types">JPG / PNG / WEBP</span></div>
                <div className={`enterprise-dropzone ${previewUrl ? "preview-active" : ""}`}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => { e.preventDefault(); handleFileDrop(e.dataTransfer.files?.[0]); }}
                  onClick={() => fileInputRef.current?.click()}
                  role="button" tabIndex={0}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") fileInputRef.current?.click(); }}>
                  <input ref={fileInputRef} type="file" accept="image/*" hidden onChange={(e) => handleFileDrop(e.target.files?.[0])}/>
                  <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => handleFileDrop(e.target.files?.[0])}/>
                  {previewUrl ? <div className="enterprise-preview" onClick={(e) => e.stopPropagation()}>
                    <img src={previewUrl} alt="Selected crop specimen"/>
                    <div><strong>{selectedFile?.name}</strong><small>{(selectedFile.size / 1048576).toFixed(2)} MB · Image ready for analysis</small><button className="remove-image" onClick={handleClearSpecimen}><Icon name="close" size={13}/> Remove image</button></div>
                  </div> : <div className="drop-content"><span className="upload-symbol"><Icon name="upload" size={25}/></span><strong>Drag and drop your image here</strong><span>or <b>browse from your computer</b></span><small>Maximum upload size · 10 MB</small></div>}
                </div>
                <div className="sample-actions" style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 10, marginTop: 14 }}>
                  {isMobileDevice ? (
                    <button type="button" className="enterprise-secondary" onClick={(e) => { e.stopPropagation(); cameraInputRef.current?.click(); }}>
                      <span aria-hidden="true">📷</span> Capture photo
                    </button>
                  ) : (
                    <span style={{ color: "#68766d", fontSize: 13 }}>
                      Cannot capture image on this device. Please try to upload the file.
                    </span>
                  )}
                  <button type="button" className="enterprise-secondary" onClick={() => fileInputRef.current?.click()}>
                    <Icon name="upload" size={14}/> Upload image
                  </button>
                </div>
                {errorMessage && <div className="enterprise-error">{errorMessage}</div>}
                <div className="sample-actions"><span>Need a sample image?</span><button onClick={() => handleLoadBenchmark("paddy")}>Paddy sample</button><button onClick={() => handleLoadBenchmark("wheat")}>Wheat sample</button></div>
                <button className="enterprise-primary" onClick={triggerInference} disabled={!selectedFile || isScanning}>{isScanning ? <><span className="enterprise-spinner"/> Analyzing crop image...</> : <>Run disease analysis <Icon name="arrow" size={16}/></>}</button>
                <div className="upload-footnote">AI-generated results are preliminary. Verify important treatment decisions with a qualified agricultural expert.</div>
              </section>

              <aside className="enterprise-panel instructions-card">
                <div className="instructions-heading"><span className="instructions-icon"><Icon name="activity" size={20}/></span><span className="section-kicker">IMAGE QUALITY GUIDE</span></div>
                <h3>Make every scan count.</h3>
                <p>For a more useful assessment, capture the affected plant part clearly.</p>
                <div className="quality-list">
                  <div><span>01</span><div><strong>Natural lighting</strong><small>Avoid dark or heavily shadowed photos.</small></div></div>
                  <div><span>02</span><div><strong>Clear focus</strong><small>Keep leaf spots and damaged areas sharp.</small></div></div>
                  <div><span>03</span><div><strong>Simple background</strong><small>Focus on one leaf or plant specimen.</small></div></div>
                </div>
                <div className="supported-strip"><span>SUPPORTED MODELS</span><b>🌾 Paddy</b><b>🌿 Wheat</b></div>
              </aside>
            </div>

            {diagnosis && <section className="diagnosis-report">
              <div className="report-heading"><div><span className="section-kicker">AI ANALYSIS REPORT</span><h2>Diagnosis overview</h2></div><span className="report-complete"><Icon name="check" size={14}/> ANALYSIS COMPLETE</span></div>
              <div className="diagnosis-banner">
                <div className="diagnosis-crop-icon">{selectedCrop === "paddy" ? "🌾" : "🌿"}</div>
                <div className="diagnosis-main"><small>{diagnosis.cropName.toUpperCase()} · POSSIBLE CONDITION</small><h3>{diagnosis.disease}</h3><span>{diagnosis.scientificName}</span></div>
                <div className="diagnosis-confidence"><strong>{diagnosis.confidence !== null ? `${diagnosis.confidence.toFixed(1)}%` : "N/A"}</strong><small>Model confidence</small></div>
              </div>
              {diagnosis.symptoms.length > 0 && <div className="report-card"><h4>Observed symptoms</h4><ul className="report-symptoms">{diagnosis.symptoms.map((symptom, index) => <li key={index}>{symptom}</li>)}</ul></div>}
              <div className="report-card">
                <div className="report-tabs-heading"><div><h4>Treatment recommendations</h4><p>Choose a guidance category to review.</p></div><div className="report-tabs">
                  <button className={protocolTab === "primary" ? "selected" : ""} onClick={() => setProtocolTab("primary")}>General</button>
                  <button className={protocolTab === "organic" ? "selected" : ""} onClick={() => setProtocolTab("organic")}>Organic</button>
                  <button className={protocolTab === "chemical" ? "selected" : ""} onClick={() => setProtocolTab("chemical")}>Chemical</button>
                </div></div>
                <p className="report-paragraph">{treatmentText}</p>
              </div>
              <div className="report-card"><h4>Prevention and crop management</h4><p className="report-paragraph">{diagnosis.prevention}</p></div>
              {diagnosis.localizedAdvice && selectedLang !== "en" && <div className="report-card localized-report"><h4>Regional advisory</h4><p className="report-paragraph">{diagnosis.localizedAdvice}</p></div>}
              <div className="report-actions"><button className="enterprise-primary" onClick={() => launchChatPrompt(`Explain the treatment and prevention steps for ${diagnosis.cropName} affected by ${diagnosis.disease}.`)}>Ask AI about this diagnosis <Icon name="arrow" size={15}/></button><button className="enterprise-secondary" onClick={handleClearSpecimen}>New assessment</button></div>
            </section>}

            <section className="bottom-insight-grid">
              <div className="insight-card"><span className="insight-symbol">✳</span><div><strong>AI-assisted assessment</strong><p>Use the diagnosis as an initial screening aid, not as a definitive laboratory result.</p></div></div>
              <div className="insight-card"><span className="insight-symbol">⌁</span><div><strong>Integrated crop guidance</strong><p>Explore symptoms, prevention and responsible treatment approaches in one workspace.</p></div></div>
            </section>
          </main>
        )}

        {activeTab === "history" && (
          <main className="enterprise-content">
            <section className="dashboard-heading compact-heading"><div><div className="eyebrow">FIELD DATA / RECORD MANAGEMENT <span/></div><h1>Analysis <em>records</em></h1><p>Review previous crop assessments saved on this device.</p></div></section>
            <section className="metric-grid history-metrics">
              <article className="metric-card"><div className="metric-top"><span>Total records</span><i className="metric-icon green"><Icon name="history"/></i></div><strong>{stats.total}</strong><small>Saved analysis records</small></article>
              <article className="metric-card"><div className="metric-top"><span>Paddy records</span><i className="metric-icon amber">🌾</i></div><strong>{stats.paddy}</strong><small>Rice crop assessments</small></article>
              <article className="metric-card"><div className="metric-top"><span>Wheat records</span><i className="metric-icon blue">🌿</i></div><strong>{stats.wheat}</strong><small>Wheat crop assessments</small></article>
              <article className="metric-card"><div className="metric-top"><span>Latest assessment</span><i className="metric-icon green"><Icon name="calendar"/></i></div><strong className="latest-metric">{stats.latest ? new Date(stats.latest.timestamp).toLocaleDateString() : "—"}</strong><small>{stats.latest ? stats.latest.disease : "No records yet"}</small></article>
            </section>
            <section className="enterprise-panel records-panel">
              <div className="records-heading"><div><h2>Recent assessments</h2><p>Historical crop disease screening activity.</p></div>
                {scanHistory.length > 0 && <button className="clear-records" onClick={() => { if (window.confirm("Purge all recorded scan history?")) setScanHistory([]); }}><Icon name="trash" size={14}/> Clear records</button>}
              </div>
              {scanHistory.length === 0 ? <div className="records-empty"><span>▤</span><h3>No analysis records</h3><p>Your completed crop assessments will be listed here.</p><button className="enterprise-primary" onClick={() => setActiveTab("diagnostic")}>Start first assessment <Icon name="arrow" size={15}/></button></div> :
                <div className="records-table-wrap"><table className="records-table"><thead><tr><th>DATE & TIME</th><th>CROP</th><th>DIAGNOSIS</th><th>CONFIDENCE</th><th>IMAGE FILE</th></tr></thead><tbody>
                  {scanHistory.map((item) => <tr key={item.id}><td>{new Date(item.timestamp).toLocaleString()}</td><td><span className="table-crop">{item.cropType === "paddy" ? "🌾" : "🌿"} {item.cropName}</span></td><td><strong>{item.disease}</strong><small>{item.scientificName}</small></td><td><span className="table-confidence">{item.confidence !== null ? `${item.confidence.toFixed(1)}%` : "N/A"}</span></td><td className="table-filename">{item.fileName}</td></tr>)}
                </tbody></table></div>}
            </section>
          </main>
        )}

        {activeTab === "chat" && (
          <main className="enterprise-content chat-content">
            <section className="dashboard-heading compact-heading"><div><div className="eyebrow">AGRONOMY KNOWLEDGE CENTRE <span/></div><h1>AI field <em>assistant</em></h1><p>Ask questions about crop diseases, symptoms, prevention and management.</p></div><div className="assistant-online"><i/> ASSISTANT AVAILABLE</div></section>
            <section className="enterprise-panel enterprise-chat">
              <div className="enterprise-chat-header"><div className="chat-brand-icon"><Icon name="leaf" size={21}/></div><div><strong>Raithumithra Agronomy Assistant</strong><small>Crop health · Disease management · IPM guidance</small></div><span className="chat-online-tag"><i/> ONLINE</span></div>
              <div className="enterprise-chat-stream">
                {messages.map((message, index) => <div key={index} className={`enterprise-message ${message.role}`}><div className="enterprise-message-avatar">{message.role === "assistant" ? "R" : "YOU"}</div><div className="enterprise-message-body"><small>{message.role === "assistant" ? "RAITHUMITHRA AI" : "YOU"}</small><p>{message.text}</p></div></div>)}
                {isChatStreaming && <div className="enterprise-message assistant"><div className="enterprise-message-avatar">R</div><div className="enterprise-message-body"><small>RAITHUMITHRA AI</small><p className="typing-text">Preparing agricultural guidance...</p></div></div>}
                <div ref={chatEndRef}/>
              </div>
              <div className="chat-prompts"><span>QUICK QUESTIONS</span><button onClick={() => setChatInput("What are the common symptoms of rice blast?")}>Rice blast symptoms</button><button onClick={() => setChatInput("How can I prevent wheat rust?")}>Prevent wheat rust</button><button onClick={() => setChatInput("What are organic disease management methods?")}>Organic management</button></div>
              <form className="enterprise-chat-form" onSubmit={handleSendQuery}><input value={chatInput} onChange={(e) => setChatInput(e.target.value)} placeholder="Ask about crop diseases, symptoms, treatment..." /><button type="submit" disabled={isChatStreaming || !chatInput.trim()}><Icon name="send" size={17}/> Send</button></form>
              <p className="chat-caution">AI-generated guidance may be imperfect. Confirm pesticide decisions with local agricultural experts and product labels.</p>
            </section>
          </main>
        )}

        <footer className="enterprise-footer"><span>© {new Date().getFullYear()} Raithumithra AI</span><span>SMARTER FARMING THROUGH CROP INTELLIGENCE</span><button onClick={triggerReplayIntro}>Replay welcome screen ↗</button></footer>
      </div>
    </div>
  );
}
