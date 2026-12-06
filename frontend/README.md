RaithuMitra AI — Futuristic Dashboard UI

Files:
- App.jsx
- App.css

Install:
1. Copy App.jsx and App.css into your frontend/src folder.
2. Make sure main.jsx imports App.jsx (usual Vite template does this).
3. Start FastAPI backend, then run `npm run dev` from frontend.

Backend assumptions:
- Scan endpoint: POST http://127.0.0.1:8000/analyze-crop
- Multipart fields: `file` (image) and `crop_type` (`paddy` or `wheat`)
- App tries to read common response keys such as disease, prediction, confidence, report, treatment, advice, and severity. If your backend returns different keys, update normalizeAnalysis() in App.jsx.
- Optional environment variable in frontend/.env:
  VITE_API_BASE_URL=http://127.0.0.1:8000

Chat assumptions:
- App tries POST /farmer-chat, then /chat, then /ask-ai with JSON:
  { "message": "...", "question": "...", "crop_type": "paddy" }
- A successful chat response should include answer, response, reply, message, result, or content.
- If your backend uses a different route or request shape, change sendChat() in App.jsx.
- Scan history is stored in this browser's localStorage. It is not a server-side database.

This UI is limited to Paddy and Wheat only. It does not claim to detect diseases in other crops.
