import express from "express";
import dotenv from "dotenv";
import rateLimit from "express-rate-limit";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const MODEL = process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";

app.use(express.json({ limit: "1mb" }));
app.use(express.static("public"));

app.use("/api/", rateLimit({
  windowMs: 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "धेरै अनुरोध भयो। एक मिनेटपछि फेरि प्रयास गर्नुहोस्।" }
}));

app.get("/api/status", (_req, res) => {
  res.json({ ready: Boolean(process.env.GEMINI_API_KEY), model: MODEL });
});

app.post("/api/generate-image", async (req, res) => {
  try {
    const prompt = String(req.body?.prompt || "").trim();
    if (prompt.length < 5) {
      return res.status(400).json({ error: "कम्तीमा ५ अक्षरको Prompt लेख्नुहोस्।" });
    }
    if (prompt.length > 1200) {
      return res.status(400).json({ error: "Prompt १२०० अक्षरभन्दा छोटो राख्नुहोस्।" });
    }
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: "Server मा GEMINI_API_KEY राखिएको छैन। .env फाइलको निर्देशन हेर्नुहोस्।"
      });
    }

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: `Create one high-quality, original, realistic cinematic image based on this prompt. Do not add captions, logos, or watermarks unless requested: ${prompt}`
    });

    const parts = response.candidates?.[0]?.content?.parts || [];
    const imagePart = parts.find(part => part.inlineData?.data);
    if (!imagePart) {
      const message = parts.find(part => part.text)?.text;
      return res.status(502).json({
        error: message || "AI बाट फोटो आएन। अर्को Prompt प्रयास गर्नुहोस्।"
      });
    }

    res.json({
      image: `data:${imagePart.inlineData.mimeType || "image/png"};base64,${imagePart.inlineData.data}`
    });
  } catch (error) {
    console.error("Image generation failed:", error);
    res.status(500).json({
      error: "फोटो बनाउन सकिएन। API Key, quota र server log जाँच्नुहोस्।"
    });
  }
});

app.listen(PORT, () => {
  console.log(`Rahasya Sansar AI Studio running on port ${PORT}`);
});
