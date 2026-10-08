import { useState, useRef, useEffect } from "react";
import axios from "axios";
import "./App.css";

const BACKEND_URL = "http://127.0.0.1:8000";

const languages = [
  { code: "en", name: "English", native: "English" },
  { code: "te", name: "Telugu", native: "తెలుగు" },
  { code: "ta", name: "Tamil", native: "தமிழ்" },
  { code: "hi", name: "Hindi", native: "हिन्दी" },
  { code: "kn", name: "Kannada", native: "ಕನ್ನಡ" },
  { code: "ml", name: "Malayalam", native: "മലയാളം" },
  { code: "mr", name: "Marathi", native: "मराठी" },
  { code: "bn", name: "Bengali", native: "বাংলা" },
  { code: "gu", name: "Gujarati", native: "ગુજરાતી" },
  { code: "pa", name: "Punjabi", native: "ਪੰਜਾਬੀ" },
  { code: "or", name: "Odia", native: "ଓଡ଼ିଆ" },
];

const tabs = [
  { id: "doctor", label: "Crop Doctor", icon: "🌱" },
  { id: "translate", label: "Translate", icon: "🌐" },
  { id: "chat", label: "Farmer Bot", icon: "💬" },
];

function Ring({ value }) {
  const pct = Math.max(0, Math.min(100, parseFloat(String(value).replace("%", "")) || 0));
  const r = 44, c = 2 * Math.PI * r;
  return (
    <div className="ring">
      <svg viewBox="0 0 110 110">
        <circle cx="55" cy="55" r={r} className="ring-bg" />
        <circle cx="55" cy="55" r={r} className="ring-fg"
          strokeDasharray={c} strokeDashoffset={c - (c * pct) / 100} />
      </svg>
      <div><strong>{Math.round(pct)}%</strong><span>confidence</span></div>
    </div>
  );
}

function App() {
  const [activeTab, setActiveTab] = useState("doctor");
  const [image, setImage] = useState(null);
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [language, setLanguage] = useState("en");
  const [translatedReport, setTranslatedReport] = useState(null);
  const [translateLoading, setTranslateLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [chatMessages, setChatMessages] = useState([
    { role: "bot", text: "Hello! I am RaithuMithra AI. Ask me about your crop, disease, treatment, irrigation or prevention." },
  ]);
  const chatEnd = useRef(null);

  useEffect(() => {
    chatEnd.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages, chatLoading]);

  const pickFile = (file) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) { alert("Please select an image."); return; }
    setImage(file);
    setPreview(URL.createObjectURL(file));
    setResult(null);
    setTranslatedReport(null);
  };

  const analyzeImage = async () => {
    if (!image) { alert("Please upload a crop image first."); return; }
    try {
      setLoading(true);
      setResult(null);
      const formData = new FormData();
      formData.append("file", image);
      const response = await axios.post(`${BACKEND_URL}/analyze-crop`, formData);
      setResult(response.data);
      setTranslatedReport(null);
    } catch (error) {
      console.error(error);
      setResult({
        result: "❌ Backend Error", scientific_name: "", confidence: "0%", symptoms: [],
        treatment: "Unable to connect to the AI service.",
        prevention: "Check that FastAPI is running.",
        telugu: "బ్యాక్‌ఎండ్ సర్వర్‌ను తనిఖీ చేయండి.",
      });
    } finally { setLoading(false); }
  };

  const translateReport = async () => {
    if (!result) { alert("Analyze a crop first."); return; }
    try {
      setTranslateLoading(true);
      const response = await axios.post(`${BACKEND_URL}/translate`, result, { params: { language } });
      setTranslatedReport(response.data);
    } catch (error) {
      console.error(error);
      alert("Translation failed. Please try again.");
    } finally { setTranslateLoading(false); }
  };

  const sendMessage = async (text) => {
    const userMessage = (text ?? message).trim();
    if (!userMessage) return;
    setMessage("");
    setChatMessages((p) => [...p, { role: "user", text: userMessage }]);
    try {
      setChatLoading(true);
      const response = await axios.post(`${BACKEND_URL}/chat`, {
        message: userMessage, language, crop_context: result || null,
      });
      setChatMessages((p) => [...p, { role: "bot", text: response.data.answer }]);
    } catch (error) {
      console.error(error);
      setChatMessages((p) => [...p, { role: "bot", text: "I could not reach the AI assistant. Please check that the backend is running." }]);
    } finally { setChatLoading(false); }
  };

  const isError = result && typeof result.result === "string" &&
    (result.result.includes("❌") || result.result.includes("Error") || result.result.includes("Invalid"));

  const selectedLanguage = languages.find((l) => l.code === language);

  return (
    <div className="shell">
      {/* SIDEBAR */}
      <aside className="rail">
        <div className="logo">
          <div className="logo-mark">🌾</div>
          <div>
            <h1>RaithuMithra</h1>
            <p>AI for farmers</p>
          </div>
        </div>

        <nav>
          {tabs.map((t) => (
            <button key={t.id} className={activeTab === t.id ? "nav-btn on" : "nav-btn"} onClick={() => setActiveTab(t.id)}>
              <span>{t.icon}</span>{t.label}
            </button>
          ))}
        </nav>

        <div className="lang-box">
          <label htmlFor="lang">Language</label>
          <select id="lang" value={language} onChange={(e) => setLanguage(e.target.value)}>
            {languages.map((l) => (
              <option key={l.code} value={l.code}>{l.native} · {l.name}</option>
            ))}
          </select>
        </div>

        <div className="rail-note">
          Diagnosis, translation and chat all follow the language you pick here.
        </div>
      </aside>

      {/* MAIN */}
      <div className="main">
        <section className="hero">
          <div className="hero-copy">
            <h2>Point a camera at a sick leaf. Get a diagnosis in your own language.</h2>
            <p>Upload a crop photo, read the treatment plan, translate it into 11 Indian languages and ask follow-up questions.</p>
          </div>
          <ol className="flow">
            <li className={result ? "done" : "now"}><b>1</b>Scan the leaf</li>
            <li className={result ? "now" : ""}><b>2</b>Read the diagnosis</li>
            <li className={translatedReport ? "done" : ""}><b>3</b>Translate</li>
            <li><b>4</b>Ask the bot</li>
          </ol>
        </section>

        {/* DOCTOR */}
        {activeTab === "doctor" && (
          <div className="grid">
            <section className="panel">
              <h3 className="panel-title">Upload crop image</h3>
              <label
                className={dragging ? "drop on" : "drop"}
                onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => { e.preventDefault(); setDragging(false); pickFile(e.dataTransfer.files[0]); }}
              >
                {preview ? (
                  <img src={preview} alt="Crop preview" className="crop-preview" />
                ) : (
                  <div className="drop-empty">
                    <div className="leaf">🌿</div>
                    <strong>Drop a leaf photo here or click to browse</strong>
                    <span>JPG, PNG or WEBP. Use good light and fill the frame with the leaf.</span>
                  </div>
                )}
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => pickFile(e.target.files[0])} />
              </label>
              <button className="btn primary" onClick={analyzeImage} disabled={loading || !image}>
                {loading ? <><i className="spin" /> Analyzing…</> : "Analyze crop"}
              </button>
            </section>

            <section className="panel">
              <h3 className="panel-title">Diagnosis</h3>

              {!result && !loading && (
                <div className="empty"><div>🩺</div><p>Your report will appear here after you analyze a photo.</p></div>
              )}
              {loading && (
                <div className="empty"><div className="pulse">🔬</div><p>Examining the leaf for disease patterns…</p></div>
              )}
              {result && isError && (
                <div className="error"><h4>{result.result}</h4><p>{result.treatment}</p><p>{result.prevention}</p></div>
              )}
              {result && !isError && (
                <div className="report">
                  <div className="report-head">
                    <div>
                      <span className="tag">Detected condition</span>
                      <h2>{result.result}</h2>
                      <em>{result.scientific_name}</em>
                    </div>
                    <Ring value={result.confidence} />
                  </div>

                  <div className="block">
                    <h4>Symptoms</h4>
                    <ul>{result.symptoms.map((s, i) => <li key={i}>{s}</li>)}</ul>
                  </div>
                  <div className="split">
                    <div className="block treat"><h4>Treatment</h4><p>{result.treatment}</p></div>
                    <div className="block prev"><h4>Prevention</h4><p>{result.prevention}</p></div>
                  </div>
                  <div className="advice">
                    <h4>Advice for the farmer</h4>
                    <p>{result.telugu}</p>
                  </div>
                  <div className="row">
                    <button className="btn ghost" onClick={() => setActiveTab("translate")}>Translate report</button>
                    <button className="btn ghost" onClick={() => setActiveTab("chat")}>Ask the bot</button>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}

        {/* TRANSLATE */}
        {activeTab === "translate" && (
          <section className="panel wide">
            <h3 className="panel-title">Translate your report</h3>
            {!result ? (
              <div className="empty">
                <div>🌐</div>
                <p>Analyze a crop first, then translate the report here.</p>
                <button className="btn ghost" onClick={() => setActiveTab("doctor")}>Go to Crop Doctor</button>
              </div>
            ) : (
              <>
                <div className="lang-grid">
                  {languages.map((l) => (
                    <button key={l.code} className={language === l.code ? "lang-chip on" : "lang-chip"} onClick={() => setLanguage(l.code)}>
                      <strong>{l.native}</strong><span>{l.name}</span>
                    </button>
                  ))}
                </div>
                <button className="btn primary" onClick={translateReport} disabled={translateLoading}>
                  {translateLoading ? <><i className="spin" /> Translating…</> : `Translate to ${selectedLanguage.name}`}
                </button>

                {translatedReport && !translatedReport.error && (
                  <div className="report translated">
                    <div className="report-head">
                      <div>
                        <span className="tag">{selectedLanguage.native}</span>
                        <h2>{translatedReport.disease}</h2>
                        <em>{translatedReport.scientific_name}</em>
                      </div>
                    </div>
                    <div className="block"><h4>Symptoms</h4>
                      <ul>{translatedReport.symptoms.map((s, i) => <li key={i}>{s}</li>)}</ul></div>
                    <div className="split">
                      <div className="block treat"><h4>Treatment</h4><p>{translatedReport.treatment}</p></div>
                      <div className="block prev"><h4>Prevention</h4><p>{translatedReport.prevention}</p></div>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {/* CHAT */}
        {activeTab === "chat" && (
          <section className="panel wide chat">
            <div className="chat-head">
              <div className="avatar">🤖</div>
              <div>
                <h3>Farmer Bot</h3>
                <p>Replying in {selectedLanguage.native}{result && !isError ? ` · knows your ${result.result} report` : ""}</p>
              </div>
            </div>

            <div className="msgs">
              {chatMessages.map((c, i) => (
                <div key={i} className={c.role === "user" ? "msg user" : "msg bot"}><div>{c.text}</div></div>
              ))}
              {chatLoading && <div className="msg bot"><div className="typing"><i /><i /><i /></div></div>}
              <div ref={chatEnd} />
            </div>

            <div className="chips">
              {["What disease does my crop have?", "How can I prevent this disease?", "What treatment should I consider?"].map((q) => (
                <button key={q} onClick={() => sendMessage(q)} disabled={chatLoading}>{q}</button>
              ))}
            </div>

            <div className="composer">
              <input
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && sendMessage()}
                placeholder={`Ask in ${selectedLanguage.name}…`}
              />
              <button className="btn primary" onClick={() => sendMessage()} disabled={chatLoading}>Send</button>
            </div>
          </section>
        )}

        <footer>RaithuMithra AI · Multilingual agriculture assistant</footer>
      </div>
    </div>
  );
}

export default App;