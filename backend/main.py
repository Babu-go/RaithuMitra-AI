from fastapi import FastAPI, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware

from ai_service import (
    analyze_crop_image,
    translate_report,
    farmer_chat
)


# =========================================
# FASTAPI APP
# =========================================

app = FastAPI(
    title="RaithuMitra AI",
    description="AI-powered multilingual farmer assistant",
    version="2.0"
)


# =========================================
# CORS
# =========================================

app.add_middleware(
    CORSMiddleware,

    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],

    allow_credentials=True,

    allow_methods=["*"],

    allow_headers=["*"]
)


# =========================================
# HOME
# =========================================

@app.get("/")
async def home():

    return {
        "message": "RaithuMithra AI Backend is running",
        "status": "online"
    }


# =========================================
# CROP ANALYSIS
# =========================================

@app.post("/analyze-crop")
async def analyze_crop(
    file: UploadFile = File(...)
):

    return await analyze_crop_image(file)


# =========================================
# TRANSLATE REPORT
# =========================================

@app.post("/translate")
async def translate(
    report: dict,
    language: str = "en"
):

    return await translate_report(
        report,
        language
    )


# =========================================
# FARMER CHATBOT
# =========================================

@app.post("/chat")
async def chat(data: dict):

    message = data.get(
        "message",
        ""
    )

    language = data.get(
        "language",
        "en"
    )

    crop_context = data.get(
        "crop_context",
        None
    )

    if not message.strip():

        return {
            "answer": "Please enter your question."
        }

    return await farmer_chat(
        message=message,
        language_code=language,
        crop_context=crop_context
    )