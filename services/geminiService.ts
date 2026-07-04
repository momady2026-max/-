
import { GoogleGenAI, Type } from "@google/genai";
import { ExtractionResult } from "../types";

export const extractQuestionCoordinates = async (
  images: string[],
  _templateImage: string | null // Renamed to _templateImage to ignore unused var warning
): Promise<ExtractionResult> => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

  const promptParts: (string | { inlineData: { mimeType: string; data: string; }; })[] = [
    { text: `أنت خبير في تحليل الوثائق التعليمية.
    المهمة: تحديد موقع كل سؤال في الصور المرفقة بدقة شديدة.
    المطلوب:
    1. لكل سؤال تجده، حدد صندوق الإحداثيات (Bounding Box) الذي يحيط بالسؤال بالكامل.
    2. استخدم التنسيق [ymin, xmin, ymax, xmax] للإحداثيات، حيث تتراوح القيم من 0 إلى 1000 بناءً على حجم الصورة.
    3. حدد رقم الصورة (imageIndex) الذي ينتمي إليه السؤال (0 للصورة الأولى، 1 للثانية، وهكذا).
    4. إذا تم توفير صورة "قالب" (Template)، استخرج سمات التصميم (الألوان).
    5. لا تستخرج نص الأسئلة، فقط حدد أماكنها برمجياً.
    أرجع النتيجة بتنسيق JSON حصراً.` }
  ];

  images.forEach((imgBase64) => {
    promptParts.push({
      inlineData: {
        mimeType: "image/jpeg",
        data: imgBase64.split(',')[1]
      }
    });
  });

  const response = await ai.models.generateContent({
    model: "gemini-3.5-flash",
    contents: { parts: promptParts },
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          questions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.INTEGER },
                box_2d: { 
                  type: Type.ARRAY, 
                  items: { type: Type.NUMBER },
                },
                imageIndex: { type: Type.INTEGER }
              },
              required: ["id", "box_2d", "imageIndex"]
            }
          }
        },
        required: ["questions"]
      }
    }
  });

  try {
    const result = JSON.parse(response.text || "{}");
    return result as ExtractionResult;
  } catch (error) {
    console.error("Failed to parse Gemini response", error);
    throw new Error("فشل في تحديد مواقع الأسئلة في الصور");
  }
};

// وظيفة جديدة لاكتشاف أماكن الأسئلة (المربعات السوداء) في القالب
export const categorizeQuestions = async (questions: {id: string, text: string}[]): Promise<{id: string, category: string}[]> => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

  const promptParts: (string | { inlineData: { mimeType: string; data: string; }; })[] = [
    { text: `أنت خبير في تصنيف الأسئلة التعليمية. مهمتك هي قراءة كل سؤال وتصنيفه إلى فئة موضوعية واحدة مناسبة. قم بإنشاء قائمة بالفئات الرئيسية بناءً على محتوى الأسئلة المقدمة. لا تقم بتضمين فئات عامة جداً مثل 'متنوعة' أو 'أخرى' إلا إذا كان ذلك ضرورياً للغاية. يجب أن تكون الفئات محددة ومفيدة. أرجع النتيجة بتنسيق JSON حصراً.\n\nالأسئلة:\n${questions.map(q => `- ${q.id}: ${q.text}`).join('\n')}` },
  ];

  const response = await ai.models.generateContent({
    model: "gemini-3.5-flash",
    contents: { parts: promptParts },
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          categorizedQuestions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                category: { type: Type.STRING }
              },
              required: ["id", "category"]
            }
          }
        },
        required: ["categorizedQuestions"]
      }
    }
  });

  try {
    const result = JSON.parse(response.text || "{}");
    return result.categorizedQuestions as {id: string, category: string}[];
  } catch (error) {
    console.error("Failed to parse Gemini categorization response", error);
    throw new Error("فشل في تصنيف الأسئلة");
  }
};

// وظيفة جديدة لاكتشاف أماكن الأسئلة (المربعات السوداء) في القالب
export const detectTemplateSlots = async (templateImageBase64: string): Promise<{ slots: { box_2d: number[] }[] }> => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

  // Corrected structure for multi-part content to follow @google/genai guidelines
  const response = await ai.models.generateContent({
    model: "gemini-3.5-flash",
    contents: {
      parts: [
        {
          text: "قم بتحديد إحداثيات كل المستطيلات السوداء أو مساحات الأسئلة الفارغة في هذه الصورة. أريد الإحداثيات بتنسيق [ymin, xmin, ymax, xmax] من 0 إلى 1000."
        },
        {
          inlineData: {
            mimeType: "image/jpeg",
            data: templateImageBase64.split(',')[1]
          }
        }
      ]
    },
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          slots: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                box_2d: { type: Type.ARRAY, items: { type: Type.NUMBER } }
              },
              required: ["box_2d"]
            }
          }
        },
        required: ["slots"]
      }
    }
  });

  try {
    return JSON.parse(response.text || "{}");
  } catch (error) {
    console.error("Failed to parse Template detection response", error);
    return { slots: [] };
  }
};
