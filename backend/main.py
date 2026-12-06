from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import logging

from ai_service import (
    analyze_crop_image,
    translate_report,
    farmer_chat,
    get_model_status,
)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# ============================================================
# FASTAPI APPLICATION
# ============================================================

app = FastAPI(
    title="Raithumithra AI",
    description="Global AI-powered Crop Health & Disease Diagnostic System",
    version="2.1.0",
)

# Cross-Origin Resource Sharing for Web & Mobile
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "https://raithu-mitra-ai-six.vercel.app",
        "capacitor://localhost",
        "http://localhost",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ============================================================
# HOME & SYSTEM STATUS
# ============================================================

@app.get("/")
async def home():
    return {
        "success": True,
        "message": "Raithumithra AI Global Diagnostic Backend is active.",
        "docs": "/docs",
        "health": "/health",
        "models": "/models",
    }


@app.get("/health")
async def health():
    return {
        "success": True,
        "status": "healthy",
    }


@app.get("/models")
async def models():
    return get_model_status()


# ============================================================
# CROP DISEASE ANALYSIS
# ============================================================

@app.post("/analyze-crop")
async def analyze_crop(
    file: UploadFile = File(...),
    crop_type: str = Form("paddy"),
    language: str = Form("en"),
):
    """
    Diagnose crop leaf pathology.
    Form parameters:
        file: Image file (JPG/PNG/WEBP)
        crop_type: paddy or wheat
        language: ISO-639-1 code (e.g. en, es, pt, fr, sw, hi)
    """
    try:
        result = await analyze_crop_image(
            file=file,
            crop_type=crop_type,
            language=language,
        )
        return JSONResponse(content=result)

    except HTTPException:
        raise
    except Exception:
        logger.exception("Unexpected crop analysis error")
        raise HTTPException(
            status_code=500,
            detail="Unexpected error occurred during crop diagnosis.",
        )


# ============================================================
# TRANSLATE DIAGNOSTIC REPORT
# ============================================================

@app.post("/translate")
async def translate(
    report: dict,
    language: str = "en",
):
    try:
        return await translate_report(
            report=report,
            language_code=language,
        )
    except HTTPException:
        raise
    except Exception:
        logger.exception("Unexpected translation error")
        raise HTTPException(
            status_code=500,
            detail="Unexpected error during report translation.",
        )


# ============================================================
# GLOBAL AGRONOMY CHATBOT
# ============================================================

@app.post("/chat")
async def chat(data: dict):
    message = data.get("message") or data.get("question") or ""
    language = data.get("language", "en")
    crop_context = data.get("crop_context")

    if not isinstance(message, str) or not message.strip():
        raise HTTPException(
            status_code=400,
            detail="Please provide an inquiry message.",
        )

    try:
        return await farmer_chat(
            message=message.strip(),
            language_code=language,
            crop_context=crop_context,
        )
    except HTTPException:
        raise
    except Exception:
        logger.exception("Unexpected chatbot error")
        raise HTTPException(
            status_code=500,
            detail="Unexpected error in agronomy chat assistant.",
        )
