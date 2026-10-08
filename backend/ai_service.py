from groq import Groq
import base64
import json
import os
import traceback
from dotenv import load_dotenv


# =========================================
# LOAD ENVIRONMENT
# =========================================

load_dotenv()

GROQ_API_KEY = os.getenv("GROQ_API_KEY")

if not GROQ_API_KEY:
    raise ValueError("GROQ_API_KEY is missing from .env")


# =========================================
# GROQ CLIENT
# =========================================

client = Groq(
    api_key=GROQ_API_KEY
)


# =========================================
# MODEL
# =========================================

MODEL_NAME = "qwen/qwen3.8-27b"


# =========================================
# SUPPORTED LANGUAGES
# =========================================

LANGUAGES = {
    "en": "English",
    "te": "Telugu",
    "ta": "Tamil",
    "hi": "Hindi",
    "kn": "Kannada",
    "ml": "Malayalam",
    "mr": "Marathi",
    "bn": "Bengali",
    "gu": "Gujarati",
    "pa": "Punjabi",
    "or": "Odia"
}


# =========================================
# SAFE JSON PARSER
# =========================================

def safe_parse_json(text):

    if not text:
        raise ValueError("AI returned an empty response")

    text = text.strip()

    # Remove markdown
    text = text.replace("```json", "")
    text = text.replace("```JSON", "")
    text = text.replace("```", "")
    text = text.strip()

    start = text.find("{")
    end = text.rfind("}")

    if start == -1 or end == -1:
        raise ValueError("No JSON object found")

    json_text = text[start:end + 1]

    try:

        return json.loads(json_text)

    except json.JSONDecodeError:

        cleaned = ""

        for char in json_text:

            if ord(char) < 32 and char not in ("\n", "\r", "\t"):
                continue

            cleaned += char

        return json.loads(cleaned)


# =========================================
# IMAGE MEDIA TYPE
# =========================================

def get_media_type(filename):

    filename = (filename or "").lower()

    if filename.endswith(".png"):
        return "image/png"

    if filename.endswith(".jpg"):
        return "image/jpeg"

    if filename.endswith(".jpeg"):
        return "image/jpeg"

    if filename.endswith(".webp"):
        return "image/webp"

    return None


# =========================================
# CROP IMAGE ANALYSIS
# =========================================

async def analyze_crop_image(file):

    try:

        # -------------------------------------
        # READ IMAGE
        # -------------------------------------

        image_bytes = await file.read()

        if not image_bytes:

            return {
                "result": "❌ Empty Image",
                "scientific_name": "",
                "confidence": "0%",
                "symptoms": [],
                "treatment": "Please upload a valid image.",
                "prevention": "Upload a clear crop image.",
                "telugu": "దయచేసి సరైన పంట ఫోటోను అప్లోడ్ చేయండి."
            }

        # -------------------------------------
        # IMAGE TYPE
        # -------------------------------------

        media_type = get_media_type(file.filename)

        if not media_type:

            return {
                "result": "❌ Unsupported Image",
                "scientific_name": "",
                "confidence": "0%",
                "symptoms": [],
                "treatment": "Please upload JPG, PNG or WEBP.",
                "prevention": "Use a supported image format.",
                "telugu": "JPG, PNG లేదా WEBP ఫోటోను అప్లోడ్ చేయండి."
            }

        # -------------------------------------
        # BASE64
        # -------------------------------------

        image_base64 = base64.b64encode(
            image_bytes
        ).decode("utf-8")

        image_url = (
            f"data:{media_type};base64,{image_base64}"
        )

        # =====================================
        # IMAGE VALIDATION
        # =====================================

        validation_response = client.chat.completions.create(

            model=MODEL_NAME,

            messages=[
                {
                    "role": "user",
                    "content": [

                        {
                            "type": "image_url",
                            "image_url": {
                                "url": image_url
                            }
                        },

                        {
                            "type": "text",
                            "text": """
You are an agricultural image validator.

Determine whether the uploaded image contains a
plant, crop, leaf, fruit, stem, flower or agricultural field.

Reject:
- Human photos
- Passport photos
- Selfies
- Animals
- Cars
- Buildings
- Random objects
- Screenshots unrelated to agriculture

Return ONLY JSON:

{
  "is_crop": true
}

or

{
  "is_crop": false
}
"""
                        }

                    ]
                }
            ],

            response_format={
                "type": "json_object"
            },

            temperature=0.1,

            max_completion_tokens=100
        )

        validation_text = (
            validation_response
            .choices[0]
            .message
            .content
        )

        validation_data = safe_parse_json(
            validation_text
        )

        # =====================================
        # INVALID IMAGE
        # =====================================

        if validation_data.get("is_crop") is not True:

            return {
                "result": "❌ Invalid Image",
                "scientific_name": "",
                "confidence": "0%",
                "symptoms": [],
                "treatment": "Please upload a clear crop or plant leaf image.",
                "prevention": "Use a clear agricultural photograph.",
                "telugu": "దయచేసి స్పష్టమైన పంట లేదా మొక్క ఆకుల ఫోటోను అప్లోడ్ చేయండి."
            }

        # =====================================
        # DISEASE ANALYSIS
        # =====================================

        analysis_response = client.chat.completions.create(

            model=MODEL_NAME,

            messages=[
                {
                    "role": "user",
                    "content": [

                        {
                            "type": "image_url",
                            "image_url": {
                                "url": image_url
                            }
                        },

                        {
                            "type": "text",
                            "text": """
You are an expert agricultural AI assistant.

Analyze this crop image.

Identify the most likely disease, pest damage,
or healthy condition.

Return ONLY JSON.

Use exactly this structure:

{
  "result": "Common disease name",
  "scientific_name": "Scientific disease name if known",
  "confidence": "85%",
  "symptoms": [
    "Symptom 1",
    "Symptom 2",
    "Symptom 3"
  ],
  "treatment": "Safe practical treatment advice",
  "prevention": "Prevention advice",
  "telugu": "Simple Telugu advice for the farmer"
}

Important:

- Give the common disease name.
- Give the scientific name when known.
- Do not invent a scientific name.
- If uncertain, clearly say that the diagnosis is uncertain.
- Do not claim laboratory confirmation.
- Keep confidence realistic.
- Give practical agricultural advice.
"""
                        }

                    ]
                }
            ],

            response_format={
                "type": "json_object"
            },

            temperature=0.2,

            max_completion_tokens=1200
        )

        analysis_text = (
            analysis_response
            .choices[0]
            .message
            .content
        )

        analysis_data = safe_parse_json(
            analysis_text
        )

        # =====================================
        # RETURN RESULT
        # =====================================

        return {
            "result": analysis_data.get(
                "result",
                "Unknown condition"
            ),

            "scientific_name": analysis_data.get(
                "scientific_name",
                "Not available"
            ),

            "confidence": analysis_data.get(
                "confidence",
                "0%"
            ),

            "symptoms": analysis_data.get(
                "symptoms",
                []
            ),

            "treatment": analysis_data.get(
                "treatment",
                "No treatment information available."
            ),

            "prevention": analysis_data.get(
                "prevention",
                "No prevention information available."
            ),

            "telugu": analysis_data.get(
                "telugu",
                "దయచేసి వ్యవసాయ నిపుణుడిని సంప్రదించండి."
            )
        }

    except Exception as e:

        print("\n========== CROP AI ERROR ==========")

        traceback.print_exc()

        print("===================================\n")

        return {
            "result": "❌ Backend Error",
            "scientific_name": "",
            "confidence": "0%",
            "symptoms": [],
            "treatment": "Unable to analyze image.",
            "prevention": "Please try again.",
            "telugu": "ప్రస్తుతం చిత్రాన్ని విశ్లేషించలేకపోతున్నాము.",
            "error": str(e)
        }


# =========================================
# MULTILINGUAL TRANSLATION
# =========================================

async def translate_report(report, language_code):

    try:

        language = LANGUAGES.get(
            language_code,
            "English"
        )

        report_json = json.dumps(
            report,
            ensure_ascii=False
        )

        response = client.chat.completions.create(

            model=MODEL_NAME,

            messages=[
                {
                    "role": "system",
                    "content": f"""
You are a professional agricultural translator.

Translate the farmer report into {language}.

IMPORTANT:

- Keep the disease meaning accurate.
- Keep the scientific name unchanged.
- Do not translate the scientific name.
- Use natural language understood by farmers.
- Do not invent information.
- Return ONLY JSON.
"""
                },

                {
                    "role": "user",
                    "content": f"""
Translate this agricultural report:

{report_json}

Return:

{{
  "disease": "translated disease name",
  "scientific_name": "{report.get("scientific_name", "")}",
  "symptoms": [
    "translated symptom"
  ],
  "treatment": "translated treatment",
  "prevention": "translated prevention"
}}
"""
                }
            ],

            response_format={
                "type": "json_object"
            },

            temperature=0.2,

            max_completion_tokens=1200
        )

        text = (
            response
            .choices[0]
            .message
            .content
        )

        return safe_parse_json(text)

    except Exception as e:

        traceback.print_exc()

        return {
            "error": str(e)
        }


# =========================================
# MULTILINGUAL FARMER CHATBOT
# =========================================

async def farmer_chat(
    message,
    language_code="en",
    crop_context=None
):

    try:

        language = LANGUAGES.get(
            language_code,
            "English"
        )

        context = ""

        if crop_context:

            context = f"""
The farmer's latest crop analysis is:

{json.dumps(
    crop_context,
    ensure_ascii=False
)}

Use this information when relevant.
"""

        system_prompt = f"""
You are RaithuMithra AI,
a multilingual agricultural assistant for farmers.

The farmer wants the answer in:
{language}

You can help with:

- Crop diseases
- Symptoms
- Basic crop care
- Prevention
- Irrigation
- Soil care
- Fertilizer concepts
- Pest management
- General farming questions
- Understanding the crop analysis report

Rules:

1. Always answer in {language}.
2. Use simple farmer-friendly language.
3. Be concise but useful.
4. Do not pretend to be a laboratory diagnosis.
5. Do not invent exact pesticide doses.
6. For chemical treatment, advise following the product label
   and local agricultural expert guidance.
7. If the question is outside agriculture, politely say
   that you are mainly an agricultural assistant.

{context}
"""

        response = client.chat.completions.create(

            model=MODEL_NAME,

            messages=[
                {
                    "role": "system",
                    "content": system_prompt
                },

                {
                    "role": "user",
                    "content": message
                }
            ],

            temperature=0.4,

            max_completion_tokens=800
        )

        answer = (
            response
            .choices[0]
            .message
            .content
        )

        return {
            "answer": answer,
            "language": language
        }

    except Exception as e:

        traceback.print_exc()

        return {
            "answer": "Sorry, I could not process your question right now.",
            "language": LANGUAGES.get(
                language_code,
                "English"
            ),
            "error": str(e)
        }