# RaithuMitra AI - Global Agricultural Diagnostics & Advisory Service.
# Keep GROQ_API_KEY in backend/.env. Never commit or share it.

import base64
import json
import os
import subprocess
import sys
import tempfile
import traceback
from pathlib import Path

from dotenv import load_dotenv
from groq import (
    Groq,
    APIConnectionError,
    APITimeoutError,
    AuthenticationError,
    PermissionDeniedError,
    RateLimitError,
    BadRequestError,
)

BACKEND_DIR = Path(__file__).resolve().parent
PROJECT_DIR = BACKEND_DIR.parent
load_dotenv(BACKEND_DIR / ".env", override=False)

GROQ_API_KEY = os.getenv("GROQ_API_KEY", "").strip()
TEXT_MODEL = os.getenv("GROQ_TEXT_MODEL", "openai/gpt-oss-120b").strip()
VISION_MODEL = os.getenv("GROQ_VISION_MODEL", "qwen/qwen3.8-27b").strip()

client = Groq(api_key=GROQ_API_KEY, timeout=45.0, max_retries=1) if GROQ_API_KEY else None

ML_DIR = PROJECT_DIR / "ml_model"
PREDICT_SCRIPT = ML_DIR / "predict_service.py"

# Global language support
LANGUAGES = {
    "en": "English",
    "es": "Español (Spanish)",
    "pt": "Português (Portuguese)",
    "fr": "Français (French)",
    "sw": "Kiswahili (Swahili)",
    "hi": "हिन्दी (Hindi)",
    "te": "తెలుగు (Telugu)",
    "ar": "العربية (Arabic)",
    "vi": "Tiếng Việt (Vietnamese)",
    "id": "Bahasa Indonesia",
    "de": "Deutsch (German)",
}


def get_python_executable():
    """Detect platform-specific virtualenv python or fallback to active runtime."""
    windows_py = ML_DIR / "venv" / "Scripts" / "python.exe"
    linux_py = ML_DIR / "venv" / "bin" / "python"
    if windows_py.exists():
        return windows_py
    if linux_py.exists():
        return linux_py
    return Path(sys.executable)


def get_model_status():
    models_dir = ML_DIR / "models"
    paddy_candidates = [
        models_dir / "paddy_disease.keras",
        models_dir / "paddy_model.keras",
        models_dir / "paddy_model.h5",
        ML_DIR / "paddy_disease.keras",
    ]
    wheat_candidates = [
        models_dir / "wheat_disease.keras",
        models_dir / "wheat_model.keras",
        models_dir / "wheat_model.h5",
        ML_DIR / "wheat_disease.keras",
    ]
    paddy_exists = any(p.exists() for p in paddy_candidates)
    wheat_exists = any(p.exists() for p in wheat_candidates)
    return {
        "success": True,
        "paddy_model_loaded": paddy_exists,
        "wheat_model_loaded": wheat_exists,
        "paddy_model_exists": paddy_exists,
        "wheat_model_exists": wheat_exists,
        "ai_configured": bool(GROQ_API_KEY),
        "vision_model": VISION_MODEL,
        "text_model": TEXT_MODEL,
        "prediction_script_exists": PREDICT_SCRIPT.exists(),
        "supported_languages": list(LANGUAGES.keys()),
    }


def safe_parse_json(value):
    if not value:
        raise ValueError("The AI returned an empty response.")
    value = value.strip().replace("```json", "").replace("```JSON", "").replace("```", "")
    start, end = value.find("{"), value.rfind("}")
    if start < 0 or end < start:
        raise ValueError("The AI response did not contain a JSON object.")
    return json.loads(value[start:end + 1])


def get_media_type(filename):
    filename = (filename or "").lower()
    if filename.endswith(".png"):
        return "image/png"
    if filename.endswith((".jpg", ".jpeg")):
        return "image/jpeg"
    if filename.endswith(".webp"):
        return "image/webp"
    return None


def _error_message(exc):
    if not GROQ_API_KEY or client is None:
        return "Groq API key is missing. Add GROQ_API_KEY to backend/.env and restart FastAPI."
    if isinstance(exc, (APIConnectionError, APITimeoutError)):
        return "Cannot connect to AI service. Check internet connection or proxy settings, then retry."
    if isinstance(exc, AuthenticationError):
        return "AI service authentication error. Check API credentials in backend/.env."
    if isinstance(exc, PermissionDeniedError):
        return "Access denied for this model. Verify model permissions in your AI provider account."
    if isinstance(exc, RateLimitError):
        return "AI rate limit reached. Please wait a moment and try again."
    if isinstance(exc, BadRequestError):
        return f"Request error: {exc}. Verify input parameters."
    return f"{type(exc).__name__}: {exc}"


def _groq_chat(**kwargs):
    if client is None:
        raise RuntimeError("Groq API key is missing. Add GROQ_API_KEY to backend/.env.")
    return client.chat.completions.create(**kwargs)


def _error_report(message, language_code="en"):
    return {
        "success": False,
        "status": "error",
        "result": "Diagnostic Error",
        "disease": "",
        "scientific_name": "",
        "confidence": None,
        "confidence_formatted": None,
        "symptoms": [],
        "treatment": message,
        "organic_treatment": "",
        "chemical_treatment": "",
        "prevention": "Verify system connectivity and re-submit the crop image.",
        "localized_advice": message,
        "language": language_code,
        "error": message,
    }


def _invalid_image_report(language_code="en"):
    lang_name = LANGUAGES.get(language_code, "English")
    msg = "Please upload a clear, focused photograph of a crop leaf or plant stem."
    return {
        "success": False,
        "status": "invalid_image",
        "result": "Invalid Image",
        "disease": "",
        "scientific_name": "",
        "confidence": None,
        "confidence_formatted": None,
        "symptoms": [],
        "treatment": msg,
        "organic_treatment": "",
        "chemical_treatment": "",
        "prevention": "Ensure the image clearly displays foliage, without people, animals, or unrelated objects.",
        "localized_advice": msg,
        "language": language_code,
    }


def _validate_crop_image(image_url):
    """Classify image to ensure it depicts actual vegetation before running inference."""
    response = _groq_chat(
        model=VISION_MODEL,
        messages=[{
            "role": "user",
            "content": [
                {"type": "image_url", "image_url": {"url": image_url}},
                {"type": "text", "text": (
                    "Classify this image for agricultural crop-disease analysis. Reply with exactly one word: "
                    "CROP if it visibly shows a real plant, crop, leaf, stem, or agricultural field. "
                    "Reply NOT_CROP if it shows a person, selfie, animal, vehicle, "
                    "building, screenshot, chart, drawing, or non-plant object. Do not explain."
                )},
            ],
        }],
        temperature=0,
        max_completion_tokens=20,
    )
    answer = (response.choices[0].message.content or "").strip().upper()
    return answer == "CROP"


def predict_with_trained_model(image_bytes: bytes, crop_type: str = "paddy"):
    py_exec = get_python_executable()
    if not PREDICT_SCRIPT.exists():
        raise FileNotFoundError(f"Prediction script not found: {PREDICT_SCRIPT}.")

    temp_path = None
    try:
        with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as temp_file:
            temp_file.write(image_bytes)
            temp_path = temp_file.name

        process = subprocess.run(
            [str(py_exec), str(PREDICT_SCRIPT), temp_path, "--crop", crop_type, "--json"],
            capture_output=True, text=True, timeout=120, check=False,
        )
        if process.returncode != 0:
            details = (process.stderr or process.stdout or "No output")[-1800:]
            raise RuntimeError(f"CNN prediction failed: {details}")

        lines = [line.strip() for line in process.stdout.splitlines() if line.strip()]
        if not lines:
            raise RuntimeError("CNN prediction script returned no output.")

        result = json.loads(lines[-1])
        if not isinstance(result, dict) or "disease" not in result or "score" not in result:
            raise ValueError("Prediction script must return JSON containing 'disease' and 'score'.")
        return result
    finally:
        if temp_path and os.path.exists(temp_path):
            os.remove(temp_path)


def _format_confidence(score):
    score = float(score)
    percent = score * 100 if 0 <= score <= 1 else score
    return round(percent, 1), f"{percent:.1f}%"


async def analyze_crop_image(file, crop_type="paddy", language="en"):
    try:
        crop_type = (crop_type or "paddy").strip().lower()
        language = (language or "en").strip().lower()
        if crop_type not in {"paddy", "wheat"}:
            return _error_report("Unsupported crop type. Please select Paddy (Rice) or Wheat.", language)

        target_language_name = LANGUAGES.get(language, "English")

        image_bytes = await file.read()
        if not image_bytes:
            return _error_report("The uploaded image file is empty. Please select another image.", language)
        media_type = get_media_type(getattr(file, "filename", ""))
        if not media_type:
            return _error_report("Unsupported format. Please upload JPG, PNG, or WEBP.", language)
        if len(image_bytes) > 10 * 1024 * 1024:
            return _error_report("Image exceeds 10 MB limit. Please upload a smaller photo.", language)
        if client is None:
            return _error_report("AI key is unconfigured. Set GROQ_API_KEY in backend/.env.", language)

        image_url = f"data:{media_type};base64,{base64.b64encode(image_bytes).decode('utf-8')}"

        try:
            if not _validate_crop_image(image_url):
                return _invalid_image_report(language)
        except Exception as exc:
            message = _error_message(exc)
            print(f"\n[AI IMAGE VALIDATION ERROR] {type(exc).__name__}: {exc}\n")
            return _error_report(message, language)

        cnn_prediction = predict_with_trained_model(image_bytes, crop_type=crop_type)
        predicted_disease = str(cnn_prediction["disease"])
        model_score = float(cnn_prediction["score"])
        conf_numeric, conf_formatted = _format_confidence(model_score)

        advice = {}
        advice_error = None
        try:
            advice_response = _groq_chat(
                model=TEXT_MODEL,
                messages=[
                    {
                        "role": "system",
                        "content": (
                            "You are an international expert agricultural pathologist advising global agronomists and farmers. "
                            "The disease label is from a calibrated neural network classifier; retain this label. "
                            f"Generate your entire advice response in {target_language_name} for the farmer. "
                            "Return valid JSON matching this schema:\n"
                            "{\n"
                            '  "scientific_name": "string (binomial nomenclature in Latin)",\n'
                            '  "severity": "Low | Moderate | High | Severe",\n'
                            '  "symptoms": ["string", "string"],\n'
                            '  "treatment": "string (concise primary action)",\n'
                            '  "organic_treatment": "string (eco-friendly / biological remedies)",\n'
                            '  "chemical_treatment": "string (active chemical ingredients and recommended spray)",\n'
                            '  "prevention": "string (cultural / field practices to prevent spread)",\n'
                            '  "localized_advice": "string (concise summary in ' + target_language_name + ')"\n'
                            "}\n"
                            "Adhere to global FAO and IPM standards. Never invent unsupported toxic doses."
                        ),
                    },
                    {
                        "role": "user",
                        "content": (
                            f"Crop: {crop_type.capitalize()}. Detected Condition: {predicted_disease}. "
                            f"Classification Confidence: {conf_formatted}. "
                            f"Provide professional agronomy guidance in {target_language_name}."
                        ),
                    },
                ],
                response_format={"type": "json_object"},
                temperature=0.2,
                max_completion_tokens=1000,
            )
            advice = safe_parse_json(advice_response.choices[0].message.content)
        except Exception as exc:
            advice_error = _error_message(exc)
            print(f"\n[AI ADVICE ERROR] {type(exc).__name__}: {exc}\n")

        result = {
            "success": True,
            "status": "success",
            "result": predicted_disease,
            "disease": predicted_disease,
            "crop_type": crop_type,
            "scientific_name": advice.get("scientific_name", "Species undetermined"),
            "severity": advice.get("severity", "Moderate"),
            "confidence": conf_numeric,
            "confidence_formatted": conf_formatted,
            "symptoms": advice.get("symptoms", ["Diagnostic guidance temporarily unavailable."] if advice_error else []),
            "treatment": advice.get("treatment", advice_error or "Consult an agricultural extension specialist."),
            "organic_treatment": advice.get("organic_treatment", "Apply bio-fungicides and compost extract."),
            "chemical_treatment": advice.get("chemical_treatment", "Apply registered fungicides per local IPM recommendations."),
            "prevention": advice.get("prevention", "Maintain crop rotation, balanced fertilization, and good soil aeration."),
            "localized_advice": advice.get("localized_advice", advice.get("treatment", "")),
            "language": language,
            "model": "mobilenetv2_cnn",
            "model_note": "Automated computer vision screening. Follow local IPM and agricultural authority guidance.",
        }
        if advice_error:
            result["advice_error"] = advice_error
        return result

    except Exception as exc:
        print("\n========== CROP AI ERROR ==========")
        traceback.print_exc()
        print("===================================\n")
        return _error_report(f"{type(exc).__name__}: {exc}")


async def translate_report(report, language_code="en"):
    language = LANGUAGES.get(language_code, "English")
    try:
        response = _groq_chat(
            model=TEXT_MODEL,
            messages=[
                {
                    "role": "system",
                    "content": (
                        f"Translate the agricultural diagnostic report into {language}. Preserve medical/scientific meaning, "
                        "keep scientific binomial names unchanged, and return JSON matching keys: "
                        "disease, scientific_name, symptoms, treatment, organic_treatment, chemical_treatment, prevention."
                    ),
                },
                {"role": "user", "content": json.dumps(report, ensure_ascii=False)},
            ],
            response_format={"type": "json_object"},
            temperature=0.2,
            max_completion_tokens=1000,
        )
        return safe_parse_json(response.choices[0].message.content)
    except Exception as exc:
        print(f"\n[AI TRANSLATION ERROR] {type(exc).__name__}: {exc}\n")
        return {"error": _error_message(exc)}


async def farmer_chat(message, language_code="en", crop_context=None):
    language = LANGUAGES.get(language_code, "English")
    context = ""
    if crop_context:
        context = "\nRecent Diagnostic Context:\n" + json.dumps(crop_context, ensure_ascii=False)
    try:
        response = _groq_chat(
            model=TEXT_MODEL,
            messages=[
                {
                    "role": "system",
                    "content": (
                        f"You are Raithumithra AI, an international agricultural AI assistant. "
                        f"Respond in {language}. Provide accurate, practical, and sustainable agronomy guidance "
                        "for global growers. Follow Integrated Pest Management (IPM) guidelines. "
                        "If a user asks about non-agricultural topics, politely redirect back to crop health." + context
                    ),
                },
                {"role": "user", "content": message},
            ],
            temperature=0.4,
            max_completion_tokens=800,
        )
        return {
            "answer": response.choices[0].message.content or "No response could be generated.",
            "language": language,
        }
    except Exception as exc:
        print(f"\n[AI CHAT ERROR] {type(exc).__name__}: {exc}\n")
        return {"answer": _error_message(exc), "language": language, "error": _error_message(exc)}
