import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";
import { GoogleGenAI, Type } from "@google/genai";

dotenv.config();

// Initialize the Gemini API client lazily
let aiClient: GoogleGenAI | null = null;

function getAi() {
  if (!aiClient) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
      throw new Error("La clave GEMINI_API_KEY no está configurada en las variables de entorno o Secretos.");
    }
    aiClient = new GoogleGenAI({ apiKey: key });
  }
  return aiClient;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Set body limits to support large base64 files
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  // API Health Endpoint
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // API Analyze Endpoint
  app.post("/api/analyze", async (req, res) => {
    try {
      const { fileName, mimeType, fileText, fileData } = req.body;

      if (!fileName) {
        return res.status(400).json({ error: "Falta el nombre del archivo" });
      }

      const ai = getAi();
      let contents: any[] = [];
      // Construct system instruction and detailed prompt
      const systemInstruction = `
Eres un asesor metodológico de nivel doctoral, experto en diseño de investigación y especialista riguroso en las normas de la American Psychological Association (APA) 7ma Edición.

Tu tarea es analizar el documento académico proporcionado para:
1. Identificar, extraer y evaluar la coherencia metodológica (alineación) entre:
   - El Problema de investigación.
   - Las Preguntas de investigación.
   - Los Objetivos (general y específicos).
   - Las Hipótesis (si aplican; si no, indícalo claramente).
   - La Metodología propuesta (diseño, enfoque, población, muestra, técnicas, instrumentos).
2. Realizar una AUDITORÍA EXHAUSTIVA de las Normas APA 7ma Edición. Debes buscar activamente errores comunes y evaluar detalladamente:
   - FORMATO DE CITAS EN EL TEXTO:
     * Citas con múltiples autores (en APA 7, para 3 o más autores se usa "et al." desde la PRIMERA cita, ej: "Sánchez et al., 2021", no "Sánchez, Pérez y Gómez, 2021").
     * Uso correcto de ampersand (&) dentro de paréntesis (ej: "(Smith & Jones, 2020)" en textos en inglés, o "y" en español como "(Gómez y Pérez, 2020)").
     * Puntuación de las citas parentéticas (el punto final va DESPUÉS del paréntesis, ej: "(López, 2018).", no ".(López, 2018)").
     * Citas textuales directas: deben tener número de página con el formato exacto de APA 7, ej: "(Gómez, 2020, p. 15)" para una página, o "(Gómez, 2020, pp. 15-18)" para múltiples páginas (nunca usar "pág." o "págs.").
     * Citas narrativas vs parentéticas.
   - FORMATO DE LA LISTA DE REFERENCIAS:
     * Comprobar la estructura según el tipo de fuente (libros, capítulos, artículos de revistas científicas, páginas web).
     * Uso de cursiva para el título de la revista y el número de volumen, pero NO para el número de fascículo (ej: *Revista de Educación*, *15*(2), 45-60).
     * DOIs y URLs: Deben presentarse como enlaces HTTPS completos (ej: "https://doi.org/10.1016/j.chb.2020.106262") y NO llevar texto antes como "doi:10.1016..." ni terminar en punto.
     * Supresión de frases obsoletas como "Recuperado de" o "Retrieved from" a menos que se necesite estrictamente una fecha de recuperación para fuentes dinámicas.
     * Lista de hasta 20 autores antes de truncar con puntos suspensivos en la referencia.
     * Orden alfabético estricto.
   - ENCABEZADOS Y ESTRUCTURA GENERAL:
     * Jerarquía de encabezados (Nivel 1: Centrado, Negrita, Título Principal; Nivel 2: Alineado a la Izquierda, Negrita; Nivel 3: Alineado a la Izquierda, Negrita, Cursiva, etc.).
     * Estructura general: márgenes de 1 pulgada (2.54 cm), paginación superior derecha, fuentes tipográficas permitidas (Arial 11, Times New Roman 12, Calibri 11, Georgia 11), interlineado doble, sangría en primera línea de 0.5 pulgadas (1.27 cm).
     * Lenguaje científico libre de sesgos y en tercera persona.
3. Generar un diagnóstico exhaustivo en formato JSON que incluya en cada sección de APA observaciones específicas del texto y ejemplos directos del tipo "Incorrecto ➔ Correcto" para que el investigador vea exactamente cómo corregirlo.
4. Redactar un informe en formato HTML altamente profesional para ser importado en Google Docs.

Debes responder estrictamente con un objeto JSON válido con la siguiente estructura:
{
  "title": "Título del documento o asignado automáticamente",
  "author": "Nombre del autor o autores encontrados, o 'No identificado'",
  "methodologicalAlignment": {
    "problem": {
      "extracted": "Texto o resumen del problema de investigación extraído",
      "status": "correct|warning|error",
      "feedback": "Análisis metodológico del problema"
    },
    "questions": {
      "extracted": "Preguntas de investigación extraídas",
      "status": "correct|warning|error",
      "feedback": "Análisis metodológico de las preguntas y su coherencia con el problema"
    },
    "objectives": {
      "extracted": "Objetivos general y específicos extraídos",
      "status": "correct|warning|error",
      "feedback": "Análisis de la claridad de los objetivos y su coherencia con las preguntas"
    },
    "hypotheses": {
      "extracted": "Hipótesis extraídas (o 'No aplica/no declaradas')",
      "status": "correct|warning|error",
      "feedback": "Análisis de la correspondencia entre hipótesis, objetivos y variables"
    },
    "methodology": {
      "extracted": "Metodología, diseño, muestra e instrumentos extraídos",
      "status": "correct|warning|error",
      "feedback": "Análisis de si la metodología es la adecuada para responder a las preguntas de investigación"
    },
    "overallAlignmentScore": 85, // Número entero de 0 a 100
    "overallAlignmentFeedback": "Conclusión general sobre la consistencia metodológica global. Explica si el proyecto es viable y sólido."
  },
  "apaVerification": {
    "citations": {
      "score": 90, // Número entero de 0 a 100
      "findings": [
        "Error en la cita de múltiples autores en el primer párrafo: se listaron todos los autores en lugar de usar 'et al.'. Ejemplo - Incorrecto: (Sánchez, Pérez y Gómez, 2021) ➔ Correcto: (Sánchez et al., 2021)",
        "Uso inadecuado de abreviatura de páginas en la cita del segundo párrafo. Ejemplo - Incorrecto: (Gómez, 2020, pág. 12) ➔ Correcto: (Gómez, 2020, p. 12)"
      ], // Lista detallada de observaciones específicas con ejemplos concretos de Incorrecto ➔ Correcto basados en el manuscrito
      "recommendations": "Recomendaciones específicas detalladas de corrección de citas según APA 7, indicando ejemplos genéricos y específicos."
    },
    "references": {
      "score": 80, // Número de 0 a 100
      "findings": [
        "Inclusión de etiqueta obsoleta 'Recuperado de'. Ejemplo - Incorrecto: Recuperado de https://revista.org ➔ Correcto: https://revista.org",
        "Formato incorrecto de enlace DOI. Ejemplo - Incorrecto: doi:10.1177/1059601104267688 ➔ Correcto: https://doi.org/10.1177/1059601104267688"
      ], // Lista detallada de observaciones con ejemplos de Incorrecto ➔ Correcto basados en sus referencias
      "recommendations": "Recomendaciones para corregir las fuentes bibliográficas según el tipo de referencia (artículo, libro, etc.) aplicando sangría francesa."
    },
    "structureAndFormat": {
      "score": 95, // Número de 0 a 100
      "findings": [
        "Uso inconsistente de niveles de encabezados: el subtema de metodología debió ser Nivel 2. Ejemplo - Incorrecto: Metodología en cursiva y centrado (estilo Nivel 1) ➔ Correcto: Metodología alineado a la izquierda y en negrita (estilo Nivel 2)",
        "Ausencia de número de página en la esquina superior derecha de la primera página."
      ], // Lista detallada de observaciones con ejemplos de Incorrecto ➔ Correcto basados en el formato del texto
      "recommendations": "Recomendaciones precisas sobre tipografía, márgenes, interlineado doble, sangrías y niveles de títulos según APA 7."
    },
    "overallApaScore": 88, // Promedio ponderado
    "overallApaFeedback": "Comentario general sobre el nivel de adopción del formato APA 7ma edición en el manuscrito."
  },
  "generalDiagnostics": "Diagnóstico y síntesis ejecutiva general del documento analizado.",
  "htmlReport": "Código HTML del informe completo (ver instrucciones a continuación)"
}

Instrucciones para la propiedad 'htmlReport':
- Debe ser un documento HTML completo (comenzando con un contenedor <div> de diseño limpio, con clases básicas o estilos inline legibles, sin tags <html> o <body> pero con títulos H1, H2, H3, tablas y listas bien estructurados).
- Utiliza colores elegantes (por ejemplo, azul pizarra #1e293b para títulos principales, gris suave #64748b para subtítulos, verde #10b981 para aciertos, naranja #f59e0b para advertencias y rojo #ef4444 para errores metodológicos).
- El informe HTML debe incluir secciones para:
  1. Portada del Diagnóstico (Título, Fecha, Autor analizado, un diseño editorial pulcro).
  2. Resumen Ejecutivo de la Consistencia Académica.
  3. Matriz de Consistencia Metodológica (una tabla elegante que compare de manera interactiva y visual el Problema, las Preguntas, los Objetivos, las Hipótesis y la Metodología).
  4. Diagnóstico Detallado de Alineación (con el estatus de cada elemento y justificación metodológica).
  5. Auditoría Rigurosa de Normas APA 7:
     * Debe incluir una tabla comparativa visual con dos columnas tituladas 'Formato Detectado (Incorrecto)' y 'Formato APA 7 (Correcto)' para cada tipo de error encontrado (Citas, Referencias, Estructura).
     * Agrega ejemplos claros y sombreados en fondo suave (ej. #fee2e2 para incorrecto y #d1fae5 para correcto) con explicaciones precisas de la norma infringida.
  6. Plan de Acción y Recomendaciones Priorizadas para el Investigador, con pasos 1, 2, 3 específicos de corrección.
- Diseña el HTML de forma impecable para que se convierta en un Google Doc elegante y listo para imprimir o compartir.
- Asegúrate de que el JSON retornado sea totalmente válido y no esté trunco.
`;

      const promptText = `Por favor, realiza un análisis metodológico y de normas APA 7ma Edición exhaustivo del manuscrito titulado "${fileName}".
Identifica y extrae:
- El problema planteado.
- Las preguntas de investigación.
- Los objetivos general y específicos.
- Las hipótesis.
- La metodología (enfoque, diseño, muestra, instrumentos).

Realiza lo siguiente:
1. Evalúa críticamente la coherencia y alineación metodológica entre el problema, preguntas, objetivos, hipótesis y metodología descrita.
2. Audita con el máximo rigor posible el manuscrito en busca de incumplimientos de las Normas APA 7ma Edición (formatos de citas parentéticas y narrativas, lista de referencias bibliográficas, jerarquía de encabezados y estructura general del texto).
3. Para cada hallazgo en el formato de citas, referencias o estructura, proporciona un ejemplo concreto extraído o adaptado del documento que demuestre el error (Incorrecto) y su versión corregida (Correcto), explicando la norma APA 7 aplicable.
4. Diseña una matriz de consistencia y una tabla comparativa de estilo APA Incorrecto vs Correcto en el reporte HTML.

Retorna el resultado en el formato JSON estructurado solicitado.`;

      if (mimeType === "application/pdf" && fileData) {
        // Handle PDF as base64 inlineData
        contents = [
          {
            inlineData: {
              data: fileData,
              mimeType: "application/pdf",
            },
          },
          promptText,
        ];
      } else if (fileText) {
        // Handle extracted text input
        contents = [
          `Contenido del manuscrito:\n\n${fileText}`,
          promptText,
        ];
      } else {
        return res.status(400).json({ error: "No se proporcionó contenido de texto ni archivo binario" });
      }

      // Generate content using gemini-3.5-flash
      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: contents,
        config: {
          systemInstruction: systemInstruction,
          responseMimeType: "application/json",
          temperature: 0.2,
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              author: { type: Type.STRING },
              methodologicalAlignment: {
                type: Type.OBJECT,
                properties: {
                  problem: {
                    type: Type.OBJECT,
                    properties: {
                      extracted: { type: Type.STRING },
                      status: { type: Type.STRING },
                      feedback: { type: Type.STRING }
                    },
                    required: ["extracted", "status", "feedback"]
                  },
                  questions: {
                    type: Type.OBJECT,
                    properties: {
                      extracted: { type: Type.STRING },
                      status: { type: Type.STRING },
                      feedback: { type: Type.STRING }
                    },
                    required: ["extracted", "status", "feedback"]
                  },
                  objectives: {
                    type: Type.OBJECT,
                    properties: {
                      extracted: { type: Type.STRING },
                      status: { type: Type.STRING },
                      feedback: { type: Type.STRING }
                    },
                    required: ["extracted", "status", "feedback"]
                  },
                  hypotheses: {
                    type: Type.OBJECT,
                    properties: {
                      extracted: { type: Type.STRING },
                      status: { type: Type.STRING },
                      feedback: { type: Type.STRING }
                    },
                    required: ["extracted", "status", "feedback"]
                  },
                  methodology: {
                    type: Type.OBJECT,
                    properties: {
                      extracted: { type: Type.STRING },
                      status: { type: Type.STRING },
                      feedback: { type: Type.STRING }
                    },
                    required: ["extracted", "status", "feedback"]
                  },
                  overallAlignmentScore: { type: Type.INTEGER },
                  overallAlignmentFeedback: { type: Type.STRING }
                },
                required: [
                  "problem",
                  "questions",
                  "objectives",
                  "hypotheses",
                  "methodology",
                  "overallAlignmentScore",
                  "overallAlignmentFeedback"
                ]
              },
              apaVerification: {
                type: Type.OBJECT,
                properties: {
                  citations: {
                    type: Type.OBJECT,
                    properties: {
                      score: { type: Type.INTEGER },
                      findings: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING }
                      },
                      recommendations: { type: Type.STRING }
                    },
                    required: ["score", "findings", "recommendations"]
                  },
                  references: {
                    type: Type.OBJECT,
                    properties: {
                      score: { type: Type.INTEGER },
                      findings: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING }
                      },
                      recommendations: { type: Type.STRING }
                    },
                    required: ["score", "findings", "recommendations"]
                  },
                  structureAndFormat: {
                    type: Type.OBJECT,
                    properties: {
                      score: { type: Type.INTEGER },
                      findings: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING }
                      },
                      recommendations: { type: Type.STRING }
                    },
                    required: ["score", "findings", "recommendations"]
                  },
                  overallApaScore: { type: Type.INTEGER },
                  overallApaFeedback: { type: Type.STRING }
                },
                required: [
                  "citations",
                  "references",
                  "structureAndFormat",
                  "overallApaScore",
                  "overallApaFeedback"
                ]
              },
              generalDiagnostics: { type: Type.STRING },
              htmlReport: { type: Type.STRING }
            },
            required: [
              "title",
              "author",
              "methodologicalAlignment",
              "apaVerification",
              "generalDiagnostics",
              "htmlReport"
            ]
          }
        },
      });

      const responseText = response.text;
      if (!responseText) {
        throw new Error("No se recibió respuesta de Gemini");
      }

      // Parse and return the JSON directly
      const parsedData = JSON.parse(responseText);
      res.json(parsedData);
    } catch (error: any) {
      console.error("Error en /api/analyze:", error);
      res.status(500).json({ error: error.message || "Error interno del servidor al analizar el documento" });
    }
  });

  // Serve Vite assets in development, or compiled static files in production
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Servidor iniciado y escuchando en http://localhost:${PORT}`);
  });
}

startServer();
