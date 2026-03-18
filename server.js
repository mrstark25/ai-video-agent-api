// // server.js — AI Video Production Agent Backend
// // Stack: Express + Groq + Tavus + Pexels + Shotstack + ElevenLabs
// // Run: node server.js

// require("dotenv").config();
// const express = require("express");
// const cors = require("cors");
// const multer = require("multer");
// const FormData = require("form-data");
// const fs = require("fs");
// const path = require("path");

// const app = express();
// app.use(cors());
// app.use(express.json());

// const upload = multer({ dest: "uploads/" });

// const {
//   TAVUS_API_KEY,
//   ELEVENLABS_API_KEY,
//   GROQ_API_KEY,
//   PEXELS_API_KEY,
//   SHOTSTACK_API_KEY,
//   PORT = 3001,
// } = process.env;

// // Use 'v1' for production (no watermark, 20 free min/mo)
// // Use 'stage' for sandbox (watermark but unlimited testing)
// const SHOTSTACK_ENV = "v1";

// // ─── HELPERS ─────────────────────────────────────────────

// const tavusFetch = async (endpoint, options = {}) => {
//   const res = await fetch(`https://tavusapi.com${endpoint}`, {
//     ...options,
//     headers: {
//       "x-api-key": TAVUS_API_KEY,
//       "Content-Type": "application/json",
//       ...options.headers,
//     },
//   });
//   return res.json();
// };

// const groqChat = async (messages, model = "llama-3.3-70b-versatile") => {
//   const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
//     method: "POST",
//     headers: {
//       Authorization: `Bearer ${GROQ_API_KEY}`,
//       "Content-Type": "application/json",
//     },
//     body: JSON.stringify({ model, messages, temperature: 0.8, max_tokens: 2000 }),
//   });
//   const data = await res.json();
//   return data.choices?.[0]?.message?.content || "";
// };

// const searchPexelsVideos = async (query, perPage = 3, orientation = "portrait") => {
//   const url = `https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}&per_page=${perPage}&orientation=${orientation}&size=medium`;
//   const res = await fetch(url, { headers: { Authorization: PEXELS_API_KEY } });
//   const data = await res.json();
//   return (data.videos || []).map((v) => {
//     const file = v.video_files
//       .filter((f) => f.quality === "hd" || f.quality === "sd")
//       .sort((a, b) => (b.height || 0) - (a.height || 0))[0];
//     return {
//       id: v.id,
//       url: file?.link || v.video_files[0]?.link,
//       duration: v.duration,
//       width: file?.width || v.width,
//       height: file?.height || v.height,
//       image: v.image,
//     };
//   });
// };

// const shotstackFetch = async (endpoint, options = {}) => {
//   const res = await fetch(`https://api.shotstack.io/${SHOTSTACK_ENV}${endpoint}`, {
//     ...options,
//     headers: {
//       "x-api-key": SHOTSTACK_API_KEY,
//       "Content-Type": "application/json",
//       ...options.headers,
//     },
//   });
//   return res.json();
// };

// // Serve uploaded files
// app.use("/uploads", express.static("uploads"));

// // ═══════════════════════════════════════════════════════════
// // PHASE 1 — SCRIPT GENERATION (Groq — FREE)
// // ═══════════════════════════════════════════════════════════
// app.post("/api/script/generate", async (req, res) => {
//   try {
//     const { topic, duration, targetAudience, cta, brandName, voiceTone } = req.body;

//     const durationGuide = {
//       "15s": "40-50 words, ultra-tight hook + CTA only",
//       "30s": "75-90 words, hook + problem + solution + CTA",
//       "45s": "110-130 words, full structure with demo section",
//       "60s": "150-170 words, detailed story arc with all sections",
//     };

//     const prompt = `You are an expert social media ad copywriter specializing in high-retention short-form video scripts.

// Generate a ${duration} advertisement script (${durationGuide[duration]}).

// TOPIC: ${topic}
// TARGET AUDIENCE: ${targetAudience}
// BRAND: ${brandName || "Not specified"}
// VOICE TONE: ${voiceTone}
// CTA: ${cta}

// Return ONLY valid JSON with this exact structure:
// {
//   "hook": "First 3 seconds — stop the scroll",
//   "problem": "Pain point / traditional difficulty",
//   "solution": "How the product/service solves it",
//   "demonstration": "Visual demonstration description",
//   "cta": "Strong call to action",
//   "fullScript": "Complete script as spoken word, no section labels",
//   "textOverlays": ["STEP 1 — ...", "STEP 2 — ...", "STEP 3 — ..."],
//   "wordCount": 0,
//   "estimatedSeconds": 0
// }

// Rules:
// - Hook must be provocative and scroll-stopping
// - Use short punchy sentences
// - The fullScript should read naturally as spoken dialogue
// - Do NOT include any markdown formatting`;

//     const raw = await groqChat([{ role: "user", content: prompt }]);
//     const cleaned = raw.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
//     const script = JSON.parse(cleaned);
//     script.wordCount = script.fullScript.split(/\s+/).length;

//     res.json({ success: true, data: script });
//   } catch (err) {
//     console.error("Script generation error:", err);
//     res.status(500).json({ success: false, error: err.message });
//   }
// });

// // ═══════════════════════════════════════════════════════════
// // PHASE 2 — AVATARS (Tavus Replicas)
// // ═══════════════════════════════════════════════════════════
// app.get("/api/avatars", async (req, res) => {
//   try {
//     const data = await tavusFetch("/v2/replicas?verbose=true&replica_type=system");
//     const replicas = (data.data || [])
//       .filter((r) => r.status === "completed")
//       .map((r) => ({
//         id: r.replica_id,
//         name: r.replica_name,
//         gender: "",
//         image_url: r.thumbnail_video_url || "",
//         preview_url: r.thumbnail_video_url || "",
//         description: "Tavus stock replica",
//         ready: true,
//       }));

//     const userData = await tavusFetch("/v2/replicas?verbose=true&replica_type=user");
//     const userReplicas = (userData.data || [])
//       .filter((r) => r.status === "completed")
//       .map((r) => ({
//         id: r.replica_id,
//         name: r.replica_name + " (Custom)",
//         gender: "",
//         image_url: r.thumbnail_video_url || "",
//         preview_url: r.thumbnail_video_url || "",
//         description: "Your personal replica",
//         ready: true,
//       }));

//     res.json({ success: true, data: [...userReplicas, ...replicas] });
//   } catch (err) {
//     console.error("Avatars error:", err);
//     res.status(500).json({ success: false, error: err.message });
//   }
// });

// // ═══════════════════════════════════════════════════════════
// // PHASE 3 — VOICES
// // ═══════════════════════════════════════════════════════════
// app.get("/api/voices/did", (req, res) => {
//   const voices = [
//     { voice_id: "__replica_default__", name: "Replica's Own Voice (Recommended)", provider: "tavus", gender: "auto", accent: "Matches replica" },
//     { voice_id: "en-US-GuyNeural", name: "Guy (US Male)", provider: "microsoft", gender: "male", accent: "American" },
//     { voice_id: "en-US-JennyNeural", name: "Jenny (US Female)", provider: "microsoft", gender: "female", accent: "American" },
//     { voice_id: "en-IN-PrabhatNeural", name: "Prabhat (Indian Male)", provider: "microsoft", gender: "male", accent: "Indian" },
//     { voice_id: "en-IN-NeerjaNeural", name: "Neerja (Indian Female)", provider: "microsoft", gender: "female", accent: "Indian" },
//     { voice_id: "en-GB-RyanNeural", name: "Ryan (UK Male)", provider: "microsoft", gender: "male", accent: "British" },
//   ];
//   res.json({ success: true, data: voices });
// });

// app.get("/api/voices/elevenlabs", async (req, res) => {
//   try {
//     if (!ELEVENLABS_API_KEY) return res.json({ success: true, data: [] });
//     const response = await fetch("https://api.elevenlabs.io/v1/voices", {
//       headers: { "xi-api-key": ELEVENLABS_API_KEY },
//     });
//     const data = await response.json();
//     const voices = (data.voices || []).map((v) => ({
//       voice_id: v.voice_id, name: v.name, category: v.category,
//       labels: v.labels, preview_url: v.preview_url,
//     }));
//     res.json({ success: true, data: voices });
//   } catch (err) {
//     res.status(500).json({ success: false, error: err.message });
//   }
// });

// app.post("/api/voice/clone", upload.single("audio"), async (req, res) => {
//   try {
//     const { name = "Cloned Voice" } = req.body;
//     const file = req.file;
//     if (!file) return res.status(400).json({ success: false, error: "No audio file" });

//     const form = new FormData();
//     form.append("name", name);
//     form.append("files", fs.createReadStream(file.path), {
//       filename: file.originalname, contentType: file.mimetype,
//     });
//     form.append("remove_background_noise", "true");

//     const response = await fetch("https://api.elevenlabs.io/v1/voices/add", {
//       method: "POST",
//       headers: { "xi-api-key": ELEVENLABS_API_KEY, ...form.getHeaders() },
//       body: form,
//     });
//     const data = await response.json();
//     fs.unlinkSync(file.path);

//     if (data.voice_id) res.json({ success: true, data: { voice_id: data.voice_id } });
//     else res.status(400).json({ success: false, error: data });
//   } catch (err) {
//     res.status(500).json({ success: false, error: err.message });
//   }
// });

// app.post("/api/tts/generate", async (req, res) => {
//   try {
//     const { text, voice_id } = req.body;
//     const ttsRes = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice_id}`, {
//       method: "POST",
//       headers: { "xi-api-key": ELEVENLABS_API_KEY, "Content-Type": "application/json", Accept: "audio/mpeg" },
//       body: JSON.stringify({ text, model_id: "eleven_multilingual_v2", voice_settings: { stability: 0.7, similarity_boost: 0.8 } }),
//     });
//     if (!ttsRes.ok) throw new Error(await ttsRes.text());
//     const buffer = Buffer.from(await ttsRes.arrayBuffer());
//     const filename = `tts_${Date.now()}.mp3`;
//     fs.writeFileSync(`uploads/${filename}`, buffer);
//     res.json({ success: true, data: { audio_url: `http://localhost:${PORT}/uploads/${filename}`, filename } });
//   } catch (err) {
//     res.status(500).json({ success: false, error: err.message });
//   }
// });

// // ═══════════════════════════════════════════════════════════
// // PHASE 4 — VIDEO GENERATION (Tavus — Simple)
// // ═══════════════════════════════════════════════════════════
// app.post("/api/video/generate", async (req, res) => {
//   try {
//     const { script, source_url } = req.body;
//     const payload = { replica_id: source_url, script, video_name: `AI-Ad-${Date.now()}` };
//     console.log("📤 Tavus payload:", JSON.stringify(payload, null, 2));
//     const data = await tavusFetch("/v2/videos", { method: "POST", body: JSON.stringify(payload) });
//     console.log("📥 Tavus response:", JSON.stringify(data, null, 2));
//     if (data.video_id) {
//       res.json({ success: true, data: { video_id: data.video_id, status: data.status, hosted_url: data.hosted_url } });
//     } else {
//       res.status(400).json({ success: false, error: data });
//     }
//   } catch (err) {
//     res.status(500).json({ success: false, error: err.message });
//   }
// });

// app.post("/api/video/generate-with-audio", async (req, res) => {
//   try {
//     const { source_url, audio_url } = req.body;
//     const payload = { replica_id: source_url, audio_url, video_name: `AI-Ad-Audio-${Date.now()}` };
//     const data = await tavusFetch("/v2/videos", { method: "POST", body: JSON.stringify(payload) });
//     if (data.video_id) {
//       res.json({ success: true, data: { video_id: data.video_id, status: data.status, hosted_url: data.hosted_url } });
//     } else {
//       res.status(400).json({ success: false, error: data });
//     }
//   } catch (err) {
//     res.status(500).json({ success: false, error: err.message });
//   }
// });

// // ═══════════════════════════════════════════════════════════
// // PHASE 5 — VIDEO STATUS POLLING
// // ═══════════════════════════════════════════════════════════
// app.get("/api/video/status/:videoId", async (req, res) => {
//   try {
//     const { videoId } = req.params;
//     const data = await tavusFetch(`/v2/videos/${videoId}`, { method: "GET" });
//     const statusMap = { queued: "pending", generating: "processing", ready: "completed", failed: "failed", error: "failed" };
//     res.json({
//       success: true,
//       data: {
//         status: statusMap[data.status] || data.status,
//         video_url: data.download_url || data.stream_url || data.hosted_url || null,
//         thumbnail_url: data.still_image_thumbnail_url || data.gif_thumbnail_url || null,
//         duration: data.duration || null,
//         hosted_url: data.hosted_url || null,
//         generation_progress: data.generation_progress || null,
//         status_details: data.status_details || null,
//         error: data.error_message || data.status_details || null,
//         raw_status: data.status,
//       },
//     });
//   } catch (err) {
//     res.status(500).json({ success: false, error: err.message });
//   }
// });

// // ═══════════════════════════════════════════════════════════
// // SIMPLE PIPELINE (Tavus only — talking head)
// // ═══════════════════════════════════════════════════════════
// app.post("/api/pipeline/run", async (req, res) => {
//   try {
//     const { topic, duration = "30s", targetAudience, cta, brandName, voiceTone = "energetic", source_url } = req.body;
//     const logs = [];
//     const log = (msg) => { logs.push({ msg, ts: Date.now() }); console.log(msg); };

//     log("📝 Generating ad script via Groq...");
//     const durationGuide = { "15s": "40-50 words", "30s": "75-90 words", "45s": "110-130 words", "60s": "150-170 words" };
//     const script = await groqChat([{ role: "user", content: `Write a ${duration} (${durationGuide[duration]}) social media ad script about: ${topic}. Target: ${targetAudience}. Brand: ${brandName || "N/A"}. Tone: ${voiceTone}. CTA: ${cta}. Return only the spoken script, no labels.` }]);
//     log(`✅ Script: ${script.split(/\s+/).length} words`);

//     log("🎬 Sending to Tavus...");
//     const videoRes = await tavusFetch("/v2/videos", { method: "POST", body: JSON.stringify({ replica_id: source_url, script, video_name: `AI-Ad-${Date.now()}` }) });
//     if (!videoRes.video_id) throw new Error(`Tavus error: ${JSON.stringify(videoRes)}`);
//     const videoId = videoRes.video_id;
//     log(`⚡ Tavus video queued: ${videoId}`);

//     log("⏳ Polling (Tavus takes 2-5 min)...");
//     let status = "queued", videoData = null, polls = 0;
//     while (status !== "ready" && status !== "failed" && status !== "error" && polls < 120) {
//       await new Promise((r) => setTimeout(r, 5000));
//       videoData = await tavusFetch(`/v2/videos/${videoId}`, { method: "GET" });
//       status = videoData.status;
//       polls++;
//       if (polls % 4 === 0) log(`⏳ ${polls * 5}s — ${status} (${videoData.generation_progress || "waiting"})`);
//     }

//     if (status === "ready") {
//       log("✅ Video ready!");
//       res.json({ success: true, data: { script, video_id: videoId, video_url: videoData.download_url || videoData.stream_url || videoData.hosted_url, thumbnail_url: videoData.still_image_thumbnail_url || null, hosted_url: videoData.hosted_url, duration: videoData.duration || null, logs } });
//     } else {
//       throw new Error(videoData?.error_message || videoData?.status_details || "Timeout");
//     }
//   } catch (err) {
//     console.error("Pipeline error:", err);
//     res.status(500).json({ success: false, error: err.message });
//   }
// });

// // ═══════════════════════════════════════════════════════════
// // B-ROLL ENHANCED PIPELINE
// // Groq (scene plan) → Tavus (face) → Pexels (B-roll) → Shotstack (compose)
// // ═══════════════════════════════════════════════════════════

// app.post("/api/scene-plan/generate", async (req, res) => {
//   try {
//     const { script, duration = "30s", topic } = req.body;
//     const prompt = `You are a professional video editor. Break this ${duration} script into 5-7 scenes.
// Types: "talking_head" (presenter to camera), "broll" (stock footage + voiceover), "text_card" (bold text).
// SCRIPT: ${script}
// TOPIC: ${topic}
// Return ONLY JSON array: [{"scene_number":1,"type":"talking_head","duration_seconds":3,"script_segment":"...","broll_search":null,"text_overlay":null},...]
// Rules: First scene = talking_head. Last = talking_head. 2+ broll scenes. broll_search = 2-5 word search query. No markdown.`;
//     const raw = await groqChat([{ role: "user", content: prompt }]);
//     const scenes = JSON.parse(raw.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim());
//     res.json({ success: true, data: scenes });
//   } catch (err) {
//     res.status(500).json({ success: false, error: err.message });
//   }
// });

// app.post("/api/broll/search", async (req, res) => {
//   try {
//     const { queries } = req.body;
//     const results = {};
//     for (const q of queries) {
//       results[q.search] = await searchPexelsVideos(q.search, q.count || 2, "portrait");
//     }
//     res.json({ success: true, data: results });
//   } catch (err) {
//     res.status(500).json({ success: false, error: err.message });
//   }
// });

// app.post("/api/video/compose", async (req, res) => {
//   try {
//     const { scenes, talking_head_url, broll_videos, music_url } = req.body;
//     let t = 0;
//     const visualClips = [], textClips = [], brollUsed = {};
//     const totalDuration = scenes.reduce((sum, s) => sum + (s.duration_seconds || 4), 0);

//     for (const s of scenes) {
//       const dur = s.duration_seconds || 4;
//       if (s.type === "talking_head") {
//         visualClips.push({ asset: { type: "video", src: talking_head_url, trim: t, volume: 0 }, start: t, length: dur, transition: { in: "fade", out: "fade" } });
//       } else if (s.type === "broll" && s.broll_search) {
//         const results = broll_videos[s.broll_search] || [];
//         const idx = brollUsed[s.broll_search] || 0;
//         brollUsed[s.broll_search] = idx + 1;
//         const broll = results[idx];
//         if (broll) {
//           visualClips.push({ asset: { type: "video", src: broll.url, trim: 0, volume: 0 }, start: t, length: dur, fit: "cover", transition: { in: "fade", out: "fade" }, effect: "zoomIn" });
//         } else {
//           visualClips.push({ asset: { type: "video", src: talking_head_url, trim: t, volume: 0 }, start: t, length: dur });
//         }
//       } else if (s.type === "text_card") {
//         visualClips.push({ asset: { type: "video", src: talking_head_url, trim: t, volume: 0 }, start: t, length: dur, opacity: 0.2, filter: "greyscale" });
//       }
//       if (s.text_overlay) {
//         textClips.push({ asset: { type: "html", html: `<p>${s.text_overlay}</p>`, css: "p { font-family: 'Montserrat ExtraBold'; color: #ffffff; font-size: 42px; text-align: center; text-shadow: 2px 2px 10px rgba(0,0,0,0.9); }", width: 800, height: 300 }, start: t, length: dur, position: "center", transition: { in: "fade", out: "fade" } });
//       }
//       t += dur;
//     }

//     // Continuous audio from talking head (invisible bottom layer)
//     const audioClips = [{ asset: { type: "video", src: talking_head_url, trim: 0, volume: 1 }, start: 0, length: totalDuration, opacity: 0 }];

//     const edit = { timeline: { background: "#000000", tracks: [{ clips: textClips }, { clips: visualClips }, { clips: audioClips }] }, output: { format: "mp4", resolution: "hd", aspectRatio: "9:16", fps: 30 } };
//     if (music_url) edit.timeline.soundtrack = { src: music_url, effect: "fadeInFadeOut", volume: 0.15 };

//     const renderRes = await shotstackFetch("/render", { method: "POST", body: JSON.stringify(edit) });
//     if (renderRes.success) {
//       res.json({ success: true, data: { render_id: renderRes.response.id, status: renderRes.response.status } });
//     } else {
//       res.status(400).json({ success: false, error: renderRes });
//     }
//   } catch (err) {
//     res.status(500).json({ success: false, error: err.message });
//   }
// });

// app.get("/api/video/compose/status/:renderId", async (req, res) => {
//   try {
//     const data = await shotstackFetch(`/render/${req.params.renderId}`, { method: "GET" });
//     const statusMap = { queued: "pending", fetching: "processing", rendering: "processing", saving: "processing", done: "completed", failed: "failed" };
//     res.json({ success: true, data: { status: statusMap[data.response?.status] || data.response?.status, video_url: data.response?.url || null, raw_status: data.response?.status, error: data.response?.error || null } });
//   } catch (err) {
//     res.status(500).json({ success: false, error: err.message });
//   }
// });

// // ── Full B-Roll pipeline (one endpoint) ──────────────────
// app.post("/api/pipeline/broll", async (req, res) => {
//   try {
//     const { topic, duration = "30s", targetAudience, cta, brandName, voiceTone = "energetic", source_url } = req.body;
//     const logs = [];
//     const log = (msg) => { logs.push({ msg, ts: Date.now() }); console.log(msg); };

//     // 1. Script
//     log("📝 Step 1/6: Generating script...");
//     const durationGuide = { "15s": "40-50 words", "30s": "75-90 words", "45s": "110-130 words", "60s": "150-170 words" };
//     const script = await groqChat([{ role: "user", content: `Write a ${duration} (${durationGuide[duration]}) social media ad about: ${topic}. Target: ${targetAudience}. Brand: ${brandName || "N/A"}. Tone: ${voiceTone}. CTA: ${cta}. Return only spoken script.` }]);
//     log(`✅ Script: ${script.split(/\s+/).length} words`);

//     // 2. Scene plan
//     log("🎬 Step 2/6: AI scene planning...");
//     const sceneRaw = await groqChat([{ role: "user", content: `Break this ${duration} script into 5-7 scenes. Types: talking_head, broll, text_card. Script: "${script}" Topic: ${topic}. Return ONLY JSON array: [{"scene_number":1,"type":"talking_head","duration_seconds":3,"script_segment":"...","broll_search":null,"text_overlay":null},...]. First+last=talking_head. 2+ broll scenes. No markdown.` }]);
//     const scenePlan = JSON.parse(sceneRaw.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim());
//     log(`✅ ${scenePlan.length} scenes planned`);
//     scenePlan.forEach((s) => log(`   Scene ${s.scene_number}: ${s.type} (${s.duration_seconds}s)${s.broll_search ? ` — "${s.broll_search}"` : ""}`));

//     // 3. Tavus talking head
//     log("👤 Step 3/6: Generating talking head (Tavus)...");
//     const tavusRes = await tavusFetch("/v2/videos", { method: "POST", body: JSON.stringify({ replica_id: source_url, script, video_name: `BRoll-Ad-${Date.now()}` }) });
//     if (!tavusRes.video_id) throw new Error(`Tavus: ${JSON.stringify(tavusRes)}`);
//     log(`⚡ Tavus queued: ${tavusRes.video_id}`);

//     // 4. Pexels B-roll (parallel with Tavus)
//     log("🎥 Step 4/6: Fetching B-roll (Pexels)...");
//     const brollQueries = [...new Set(scenePlan.filter((s) => s.type === "broll" && s.broll_search).map((s) => s.broll_search))];
//     const brollVideos = {};
//     for (const query of brollQueries) {
//       try {
//         brollVideos[query] = await searchPexelsVideos(query, 3, "portrait");
//         log(`   ✅ "${query}" → ${brollVideos[query].length} videos`);
//       } catch (e) {
//         log(`   ⚠️ "${query}" failed`);
//       }
//     }

//     // 5. Wait for Tavus
//     log("⏳ Step 5/6: Waiting for Tavus render...");
//     let tStatus = "queued", tData = null, tPolls = 0;
//     while (tStatus !== "ready" && tStatus !== "failed" && tStatus !== "error" && tPolls < 120) {
//       await new Promise((r) => setTimeout(r, 5000));
//       tData = await tavusFetch(`/v2/videos/${tavusRes.video_id}`, { method: "GET" });
//       tStatus = tData.status;
//       tPolls++;
//       if (tPolls % 4 === 0) log(`   ⏳ ${tPolls * 5}s — ${tStatus} (${tData.generation_progress || "waiting"})`);
//     }
//     if (tStatus !== "ready") throw new Error(`Tavus failed: ${tData?.error_message || "timeout"}`);
//     const headUrl = tData.download_url || tData.stream_url || tData.hosted_url;
//     log(`✅ Talking head ready`);

//     // 6. Shotstack compose
//     log("🎞️ Step 6/6: Compositing (Shotstack)...");

//     // Calculate total duration from scene plan
//     const totalDuration = scenePlan.reduce((sum, s) => sum + (s.duration_seconds || 4), 0);
//     const brollUsedIdx = {};

//     // IMPORTANT: The talking head audio must play CONTINUOUSLY underneath
//     // all scenes (including B-roll) so the voiceover never stops.
//     //
//     // Track layering (top to bottom):
//     //   Track 0: Text overlays (on top of everything)
//     //   Track 1: Visual clips (face / broll / text_card) — these REPLACE the visual only
//     //   Track 2: Talking head video at full length — provides CONTINUOUS AUDIO

//     let t = 0;
//     const textClips = [];    // Track 0: text overlays
//     const visualClips = [];  // Track 1: visual-only clips (face cuts + broll)

//     for (const s of scenePlan) {
//       const dur = s.duration_seconds || 4;

//       if (s.type === "talking_head") {
//         // Show the talking head face — video from Tavus, trimmed to this time
//         // Audio comes from the bottom track, so set volume: 0 here to avoid doubling
//         visualClips.push({
//           asset: { type: "video", src: headUrl, trim: t, volume: 0 },
//           start: t,
//           length: dur,
//           transition: { in: "fade", out: "fade" },
//         });
//       } else if (s.type === "broll" && s.broll_search) {
//         // Show stock footage — audio stays on from the continuous bottom track
//         const results = brollVideos[s.broll_search] || [];
//         const idx = brollUsedIdx[s.broll_search] || 0;
//         brollUsedIdx[s.broll_search] = idx + 1;
//         const broll = results[idx];

//         if (broll?.url) {
//           visualClips.push({
//             asset: { type: "video", src: broll.url, trim: 0, volume: 0 },
//             start: t,
//             length: dur,
//             fit: "cover",
//             transition: { in: "fade", out: "fade" },
//             effect: "zoomIn",
//           });
//         } else {
//           // Fallback: show talking head if no broll found
//           visualClips.push({
//             asset: { type: "video", src: headUrl, trim: t, volume: 0 },
//             start: t,
//             length: dur,
//           });
//         }
//       } else if (s.type === "text_card") {
//         // Dimmed talking head behind text card
//         visualClips.push({
//           asset: { type: "video", src: headUrl, trim: t, volume: 0 },
//           start: t,
//           length: dur,
//           opacity: 0.2,
//           filter: "greyscale",
//         });
//       }

//       // Text overlay for text_card scenes
//       if (s.text_overlay) {
//         textClips.push({
//           asset: {
//             type: "html",
//             html: `<p>${s.text_overlay}</p>`,
//             css: "p { font-family: 'Montserrat ExtraBold'; color: #ffffff; font-size: 42px; text-align: center; text-shadow: 2px 2px 10px rgba(0,0,0,0.9); }",
//             width: 800,
//             height: 300,
//           },
//           start: t,
//           length: dur,
//           position: "center",
//           transition: { in: "fade", out: "fade" },
//         });
//       }

//       t += dur;
//     }

//     // Bottom track: continuous talking head providing AUDIO for entire video
//     const audioTrackClips = [{
//       asset: {
//         type: "video",
//         src: headUrl,
//         trim: 0,
//         volume: 1,        // Full audio from the talking head
//       },
//       start: 0,
//       length: totalDuration,
//       opacity: 0,           // Invisible — only provides audio
//     }];

//     const edit = {
//       timeline: {
//         background: "#000000",
//         tracks: [
//           { clips: textClips },      // Track 0: text overlays (top)
//           { clips: visualClips },     // Track 1: visual clips (middle)
//           { clips: audioTrackClips }, // Track 2: continuous audio (bottom, invisible)
//         ],
//       },
//       output: {
//         format: "mp4",
//         resolution: "hd",
//         aspectRatio: "9:16",
//         fps: 30,
//       },
//     };
//     const renderRes = await shotstackFetch("/render", { method: "POST", body: JSON.stringify(edit) });
//     if (!renderRes.success) throw new Error(`Shotstack: ${JSON.stringify(renderRes)}`);
//     const renderId = renderRes.response.id;
//     log(`⚡ Shotstack render: ${renderId}`);

//     // Poll Shotstack
//     let ssStatus = "queued", ssData = null, ssPoll = 0;
//     while (ssStatus !== "done" && ssStatus !== "failed" && ssPoll < 60) {
//       await new Promise((r) => setTimeout(r, 5000));
//       ssData = await shotstackFetch(`/render/${renderId}`, { method: "GET" });
//       ssStatus = ssData.response?.status;
//       ssPoll++;
//       if (ssPoll % 3 === 0) log(`   ⏳ Shotstack: ${ssStatus} (${ssPoll * 5}s)`);
//     }

//     if (ssStatus === "done") {
//       log("🎉 B-Roll video ready!");
//       res.json({ success: true, data: { video_url: ssData.response.url, video_id: renderId, tavus_video_id: tavusRes.video_id, scene_plan: scenePlan, broll_queries: Object.keys(brollVideos), logs } });
//     } else {
//       throw new Error(`Shotstack failed: ${ssData?.response?.error || "timeout"}`);
//     }
//   } catch (err) {
//     console.error("B-roll pipeline error:", err);
//     res.status(500).json({ success: false, error: err.message });
//   }
// });

// // ═══════════════════════════════════════════════════════════
// // HEALTH CHECK
// // ═══════════════════════════════════════════════════════════
// app.get("/api/health", async (req, res) => {
//   const checks = {};
//   try {
//     const tavus = await tavusFetch("/v2/replicas?limit=1", { method: "GET" });
//     checks.tavus = { ok: !!tavus.data, count: tavus.total_count };
//   } catch { checks.tavus = { ok: false }; }
//   try {
//     const test = await groqChat([{ role: "user", content: "Say OK" }]);
//     checks.groq = { ok: test.length > 0 };
//   } catch { checks.groq = { ok: false }; }

//   res.json({
//     status: "running",
//     keys: { tavus: !!TAVUS_API_KEY, did: !!TAVUS_API_KEY, elevenlabs: !!ELEVENLABS_API_KEY, groq: !!GROQ_API_KEY, pexels: !!PEXELS_API_KEY, shotstack: !!SHOTSTACK_API_KEY },
//     checks,
//     broll_pipeline: !!PEXELS_API_KEY && !!SHOTSTACK_API_KEY,
//   });
// });

// // ═══════════════════════════════════════════════════════════
// // START
// // ═══════════════════════════════════════════════════════════
// app.listen(PORT, () => {
//   console.log(`\n🎬 AI Video Agent API running on port ${PORT}`);
//   console.log(`   Tavus:       ${TAVUS_API_KEY ? "✅" : "❌"}`);
//   console.log(`   Groq:        ${GROQ_API_KEY ? "✅" : "❌"}`);
//   console.log(`   ElevenLabs:  ${ELEVENLABS_API_KEY ? "✅" : "❌"}`);
//   console.log(`   Pexels:      ${PEXELS_API_KEY ? "✅" : "❌"}`);
//   console.log(`   Shotstack:   ${SHOTSTACK_API_KEY ? "✅" : "❌"}`);
//   console.log(`   B-Roll:      ${PEXELS_API_KEY && SHOTSTACK_API_KEY ? "✅ enabled" : "❌ disabled (need PEXELS + SHOTSTACK keys)"}`);
//   console.log(`\n   Dashboard:   http://localhost:3000`);
//   console.log(`   API:         http://localhost:${PORT}/api/health\n`);
// });



//=============new code with comapny's logo==================

// server.js — AI Video Production Agent Backend
// Stack: Express + Groq + Tavus + Pexels + Shotstack + ElevenLabs
// Run: node server.js

// require("dotenv").config();
// const express = require("express");
// const cors = require("cors");
// const multer = require("multer");
// const FormData = require("form-data");
// const fs = require("fs");
// const path = require("path");

// const app = express();
// app.use(cors());
// app.use(express.json());

// const upload = multer({ dest: "uploads/" });

// const {
//   TAVUS_API_KEY,
//   ELEVENLABS_API_KEY,
//   GROQ_API_KEY,
//   PEXELS_API_KEY,
//   SHOTSTACK_API_KEY,
//   PORT = 3001,
// } = process.env;

// // Use 'v1' for production (no watermark, 20 free min/mo)
// // Use 'stage' for sandbox (watermark but unlimited testing)
// const SHOTSTACK_ENV = "v1";

// // ─── HELPERS ─────────────────────────────────────────────

// const tavusFetch = async (endpoint, options = {}) => {
//   const res = await fetch(`https://tavusapi.com${endpoint}`, {
//     ...options,
//     headers: {
//       "x-api-key": TAVUS_API_KEY,
//       "Content-Type": "application/json",
//       ...options.headers,
//     },
//   });
//   return res.json();
// };

// const groqChat = async (messages, model = "llama-3.3-70b-versatile") => {
//   const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
//     method: "POST",
//     headers: {
//       Authorization: `Bearer ${GROQ_API_KEY}`,
//       "Content-Type": "application/json",
//     },
//     body: JSON.stringify({ model, messages, temperature: 0.8, max_tokens: 2000 }),
//   });
//   const data = await res.json();
//   return data.choices?.[0]?.message?.content || "";
// };

// const searchPexelsVideos = async (query, perPage = 3, orientation = "portrait") => {
//   const url = `https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}&per_page=${perPage}&orientation=${orientation}&size=medium`;
//   const res = await fetch(url, { headers: { Authorization: PEXELS_API_KEY } });
//   const data = await res.json();
//   return (data.videos || []).map((v) => {
//     const file = v.video_files
//       .filter((f) => f.quality === "hd" || f.quality === "sd")
//       .sort((a, b) => (b.height || 0) - (a.height || 0))[0];
//     return {
//       id: v.id,
//       url: file?.link || v.video_files[0]?.link,
//       duration: v.duration,
//       width: file?.width || v.width,
//       height: file?.height || v.height,
//       image: v.image,
//     };
//   });
// };

// const shotstackFetch = async (endpoint, options = {}) => {
//   const res = await fetch(`https://api.shotstack.io/${SHOTSTACK_ENV}${endpoint}`, {
//     ...options,
//     headers: {
//       "x-api-key": SHOTSTACK_API_KEY,
//       "Content-Type": "application/json",
//       ...options.headers,
//     },
//   });
//   return res.json();
// };

// // Serve uploaded files
// app.use("/uploads", express.static("uploads"));

// // ═══════════════════════════════════════════════════════════
// // PHASE 1 — SCRIPT GENERATION (Groq — FREE)
// // ═══════════════════════════════════════════════════════════
// app.post("/api/script/generate", async (req, res) => {
//   try {
//     const { topic, duration, targetAudience, cta, brandName, voiceTone } = req.body;

//     const durationGuide = {
//       "15s": "40-50 words, ultra-tight hook + CTA only",
//       "30s": "75-90 words, hook + problem + solution + CTA",
//       "45s": "110-130 words, full structure with demo section",
//       "60s": "150-170 words, detailed story arc with all sections",
//     };

//     const prompt = `You are an expert social media ad copywriter specializing in high-retention short-form video scripts.

// Generate a ${duration} advertisement script (${durationGuide[duration]}).

// TOPIC: ${topic}
// TARGET AUDIENCE: ${targetAudience}
// BRAND: ${brandName || "Not specified"}
// VOICE TONE: ${voiceTone}
// CTA: ${cta}

// Return ONLY valid JSON with this exact structure:
// {
//   "hook": "First 3 seconds — stop the scroll",
//   "problem": "Pain point / traditional difficulty",
//   "solution": "How the product/service solves it",
//   "demonstration": "Visual demonstration description",
//   "cta": "Strong call to action",
//   "fullScript": "Complete script as spoken word, no section labels",
//   "textOverlays": ["STEP 1 — ...", "STEP 2 — ...", "STEP 3 — ..."],
//   "wordCount": 0,
//   "estimatedSeconds": 0
// }

// Rules:
// - Hook must be provocative and scroll-stopping
// - Use short punchy sentences
// - The fullScript should read naturally as spoken dialogue
// - Do NOT include any markdown formatting`;

//     const raw = await groqChat([{ role: "user", content: prompt }]);
//     const cleaned = raw.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
//     const script = JSON.parse(cleaned);
//     script.wordCount = script.fullScript.split(/\s+/).length;

//     res.json({ success: true, data: script });
//   } catch (err) {
//     console.error("Script generation error:", err);
//     res.status(500).json({ success: false, error: err.message });
//   }
// });

// // ═══════════════════════════════════════════════════════════
// // PHASE 2 — AVATARS (Tavus Replicas)
// // ═══════════════════════════════════════════════════════════
// app.get("/api/avatars", async (req, res) => {
//   try {
//     const data = await tavusFetch("/v2/replicas?verbose=true&replica_type=system");
//     const replicas = (data.data || [])
//       .filter((r) => r.status === "completed")
//       .map((r) => ({
//         id: r.replica_id,
//         name: r.replica_name,
//         gender: "",
//         image_url: r.thumbnail_video_url || "",
//         preview_url: r.thumbnail_video_url || "",
//         description: "Tavus stock replica",
//         ready: true,
//       }));

//     const userData = await tavusFetch("/v2/replicas?verbose=true&replica_type=user");
//     const userReplicas = (userData.data || [])
//       .filter((r) => r.status === "completed")
//       .map((r) => ({
//         id: r.replica_id,
//         name: r.replica_name + " (Custom)",
//         gender: "",
//         image_url: r.thumbnail_video_url || "",
//         preview_url: r.thumbnail_video_url || "",
//         description: "Your personal replica",
//         ready: true,
//       }));

//     res.json({ success: true, data: [...userReplicas, ...replicas] });
//   } catch (err) {
//     console.error("Avatars error:", err);
//     res.status(500).json({ success: false, error: err.message });
//   }
// });

// // ═══════════════════════════════════════════════════════════
// // PHASE 3 — VOICES
// // ═══════════════════════════════════════════════════════════
// app.get("/api/voices/did", (req, res) => {
//   const voices = [
//     { voice_id: "__replica_default__", name: "Replica's Own Voice (Recommended)", provider: "tavus", gender: "auto", accent: "Matches replica" },
//     { voice_id: "en-US-GuyNeural", name: "Guy (US Male)", provider: "microsoft", gender: "male", accent: "American" },
//     { voice_id: "en-US-JennyNeural", name: "Jenny (US Female)", provider: "microsoft", gender: "female", accent: "American" },
//     { voice_id: "en-IN-PrabhatNeural", name: "Prabhat (Indian Male)", provider: "microsoft", gender: "male", accent: "Indian" },
//     { voice_id: "en-IN-NeerjaNeural", name: "Neerja (Indian Female)", provider: "microsoft", gender: "female", accent: "Indian" },
//     { voice_id: "en-GB-RyanNeural", name: "Ryan (UK Male)", provider: "microsoft", gender: "male", accent: "British" },
//   ];
//   res.json({ success: true, data: voices });
// });

// app.get("/api/voices/elevenlabs", async (req, res) => {
//   try {
//     if (!ELEVENLABS_API_KEY) return res.json({ success: true, data: [] });
//     const response = await fetch("https://api.elevenlabs.io/v1/voices", {
//       headers: { "xi-api-key": ELEVENLABS_API_KEY },
//     });
//     const data = await response.json();
//     const voices = (data.voices || []).map((v) => ({
//       voice_id: v.voice_id, name: v.name, category: v.category,
//       labels: v.labels, preview_url: v.preview_url,
//     }));
//     res.json({ success: true, data: voices });
//   } catch (err) {
//     res.status(500).json({ success: false, error: err.message });
//   }
// });

// app.post("/api/voice/clone", upload.single("audio"), async (req, res) => {
//   try {
//     const { name = "Cloned Voice" } = req.body;
//     const file = req.file;
//     if (!file) return res.status(400).json({ success: false, error: "No audio file" });

//     const form = new FormData();
//     form.append("name", name);
//     form.append("files", fs.createReadStream(file.path), {
//       filename: file.originalname, contentType: file.mimetype,
//     });
//     form.append("remove_background_noise", "true");

//     const response = await fetch("https://api.elevenlabs.io/v1/voices/add", {
//       method: "POST",
//       headers: { "xi-api-key": ELEVENLABS_API_KEY, ...form.getHeaders() },
//       body: form,
//     });
//     const data = await response.json();
//     fs.unlinkSync(file.path);

//     if (data.voice_id) res.json({ success: true, data: { voice_id: data.voice_id } });
//     else res.status(400).json({ success: false, error: data });
//   } catch (err) {
//     res.status(500).json({ success: false, error: err.message });
//   }
// });

// app.post("/api/tts/generate", async (req, res) => {
//   try {
//     const { text, voice_id } = req.body;
//     const ttsRes = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice_id}`, {
//       method: "POST",
//       headers: { "xi-api-key": ELEVENLABS_API_KEY, "Content-Type": "application/json", Accept: "audio/mpeg" },
//       body: JSON.stringify({ text, model_id: "eleven_multilingual_v2", voice_settings: { stability: 0.7, similarity_boost: 0.8 } }),
//     });
//     if (!ttsRes.ok) throw new Error(await ttsRes.text());
//     const buffer = Buffer.from(await ttsRes.arrayBuffer());
//     const filename = `tts_${Date.now()}.mp3`;
//     fs.writeFileSync(`uploads/${filename}`, buffer);
//     res.json({ success: true, data: { audio_url: `http://localhost:${PORT}/uploads/${filename}`, filename } });
//   } catch (err) {
//     res.status(500).json({ success: false, error: err.message });
//   }
// });

// // ═══════════════════════════════════════════════════════════
// // ASSET UPLOADS (Logo + Screenshots)
// // Uploads to Shotstack's hosted storage so they're publicly accessible
// // ═══════════════════════════════════════════════════════════

// // In-memory store for uploaded asset URLs
// const uploadedAssets = {};

// const uploadToShotstack = async (filePath, fileName) => {
//   // Shotstack Serve API — upload asset to their CDN
//   const formData = new FormData();
//   formData.append("file", fs.createReadStream(filePath), { filename: fileName });

//   const res = await fetch(`https://api.shotstack.io/${SHOTSTACK_ENV}/serve/assets`, {
//     method: "POST",
//     headers: {
//       "x-api-key": SHOTSTACK_API_KEY,
//       ...formData.getHeaders(),
//     },
//     body: formData,
//   });
//   const data = await res.json();
//   return data;
// };

// // Upload logo
// app.post("/api/assets/logo", upload.single("logo"), async (req, res) => {
//   try {
//     const file = req.file;
//     if (!file) return res.status(400).json({ success: false, error: "No file uploaded" });

//     // Save locally and serve via Express (Shotstack can fetch from any public URL)
//     const ext = path.extname(file.originalname) || ".png";
//     const newName = `logo_${Date.now()}${ext}`;
//     const newPath = path.join("uploads", newName);
//     fs.renameSync(file.path, newPath);

//     const publicUrl = `http://localhost:${PORT}/uploads/${newName}`;
//     uploadedAssets.logo = publicUrl;

//     console.log(`📷 Logo uploaded: ${publicUrl}`);
//     res.json({ success: true, data: { url: publicUrl, filename: newName } });
//   } catch (err) {
//     res.status(500).json({ success: false, error: err.message });
//   }
// });

// // Upload screenshots (multiple)
// app.post("/api/assets/screenshots", upload.array("screenshots", 10), async (req, res) => {
//   try {
//     const files = req.files;
//     if (!files || files.length === 0) return res.status(400).json({ success: false, error: "No files uploaded" });

//     const urls = [];
//     for (const file of files) {
//       const ext = path.extname(file.originalname) || ".png";
//       const newName = `screenshot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}${ext}`;
//       const newPath = path.join("uploads", newName);
//       fs.renameSync(file.path, newPath);
//       const publicUrl = `http://localhost:${PORT}/uploads/${newName}`;
//       urls.push(publicUrl);
//     }

//     uploadedAssets.screenshots = urls;
//     console.log(`📷 ${urls.length} screenshots uploaded`);
//     res.json({ success: true, data: { urls, count: urls.length } });
//   } catch (err) {
//     res.status(500).json({ success: false, error: err.message });
//   }
// });

// // Get uploaded assets
// app.get("/api/assets", (req, res) => {
//   res.json({ success: true, data: uploadedAssets });
// });
// app.post("/api/video/generate", async (req, res) => {
//   try {
//     const { script, source_url } = req.body;
//     const payload = { replica_id: source_url, script, video_name: `AI-Ad-${Date.now()}` };
//     console.log("📤 Tavus payload:", JSON.stringify(payload, null, 2));
//     const data = await tavusFetch("/v2/videos", { method: "POST", body: JSON.stringify(payload) });
//     console.log("📥 Tavus response:", JSON.stringify(data, null, 2));
//     if (data.video_id) {
//       res.json({ success: true, data: { video_id: data.video_id, status: data.status, hosted_url: data.hosted_url } });
//     } else {
//       res.status(400).json({ success: false, error: data });
//     }
//   } catch (err) {
//     res.status(500).json({ success: false, error: err.message });
//   }
// });

// app.post("/api/video/generate-with-audio", async (req, res) => {
//   try {
//     const { source_url, audio_url } = req.body;
//     const payload = { replica_id: source_url, audio_url, video_name: `AI-Ad-Audio-${Date.now()}` };
//     const data = await tavusFetch("/v2/videos", { method: "POST", body: JSON.stringify(payload) });
//     if (data.video_id) {
//       res.json({ success: true, data: { video_id: data.video_id, status: data.status, hosted_url: data.hosted_url } });
//     } else {
//       res.status(400).json({ success: false, error: data });
//     }
//   } catch (err) {
//     res.status(500).json({ success: false, error: err.message });
//   }
// });

// // ═══════════════════════════════════════════════════════════
// // PHASE 5 — VIDEO STATUS POLLING
// // ═══════════════════════════════════════════════════════════
// app.get("/api/video/status/:videoId", async (req, res) => {
//   try {
//     const { videoId } = req.params;
//     const data = await tavusFetch(`/v2/videos/${videoId}`, { method: "GET" });
//     const statusMap = { queued: "pending", generating: "processing", ready: "completed", failed: "failed", error: "failed" };
//     res.json({
//       success: true,
//       data: {
//         status: statusMap[data.status] || data.status,
//         video_url: data.download_url || data.stream_url || data.hosted_url || null,
//         thumbnail_url: data.still_image_thumbnail_url || data.gif_thumbnail_url || null,
//         duration: data.duration || null,
//         hosted_url: data.hosted_url || null,
//         generation_progress: data.generation_progress || null,
//         status_details: data.status_details || null,
//         error: data.error_message || data.status_details || null,
//         raw_status: data.status,
//       },
//     });
//   } catch (err) {
//     res.status(500).json({ success: false, error: err.message });
//   }
// });

// // ═══════════════════════════════════════════════════════════
// // SIMPLE PIPELINE (Tavus only — talking head)
// // ═══════════════════════════════════════════════════════════
// app.post("/api/pipeline/run", async (req, res) => {
//   try {
//     const { topic, duration = "30s", targetAudience, cta, brandName, voiceTone = "energetic", source_url } = req.body;
//     const logs = [];
//     const log = (msg) => { logs.push({ msg, ts: Date.now() }); console.log(msg); };

//     log("📝 Generating ad script via Groq...");
//     const durationGuide = { "15s": "40-50 words", "30s": "75-90 words", "45s": "110-130 words", "60s": "150-170 words" };
//     const script = await groqChat([{ role: "user", content: `Write a ${duration} (${durationGuide[duration]}) social media ad script about: ${topic}. Target: ${targetAudience}. Brand: ${brandName || "N/A"}. Tone: ${voiceTone}. CTA: ${cta}. Return only the spoken script, no labels.` }]);
//     log(`✅ Script: ${script.split(/\s+/).length} words`);

//     log("🎬 Sending to Tavus...");
//     const videoRes = await tavusFetch("/v2/videos", { method: "POST", body: JSON.stringify({ replica_id: source_url, script, video_name: `AI-Ad-${Date.now()}` }) });
//     if (!videoRes.video_id) throw new Error(`Tavus error: ${JSON.stringify(videoRes)}`);
//     const videoId = videoRes.video_id;
//     log(`⚡ Tavus video queued: ${videoId}`);

//     log("⏳ Polling (Tavus takes 2-5 min)...");
//     let status = "queued", videoData = null, polls = 0;
//     while (status !== "ready" && status !== "failed" && status !== "error" && polls < 120) {
//       await new Promise((r) => setTimeout(r, 5000));
//       videoData = await tavusFetch(`/v2/videos/${videoId}`, { method: "GET" });
//       status = videoData.status;
//       polls++;
//       if (polls % 4 === 0) log(`⏳ ${polls * 5}s — ${status} (${videoData.generation_progress || "waiting"})`);
//     }

//     if (status === "ready") {
//       log("✅ Video ready!");
//       res.json({ success: true, data: { script, video_id: videoId, video_url: videoData.download_url || videoData.stream_url || videoData.hosted_url, thumbnail_url: videoData.still_image_thumbnail_url || null, hosted_url: videoData.hosted_url, duration: videoData.duration || null, logs } });
//     } else {
//       throw new Error(videoData?.error_message || videoData?.status_details || "Timeout");
//     }
//   } catch (err) {
//     console.error("Pipeline error:", err);
//     res.status(500).json({ success: false, error: err.message });
//   }
// });

// // ═══════════════════════════════════════════════════════════
// // B-ROLL ENHANCED PIPELINE
// // Groq (scene plan) → Tavus (face) → Pexels (B-roll) → Shotstack (compose)
// // ═══════════════════════════════════════════════════════════

// app.post("/api/scene-plan/generate", async (req, res) => {
//   try {
//     const { script, duration = "30s", topic } = req.body;
//     const prompt = `You are a professional video editor. Break this ${duration} script into 5-7 scenes.
// Types: "talking_head" (presenter to camera), "broll" (stock footage + voiceover), "text_card" (bold text).
// SCRIPT: ${script}
// TOPIC: ${topic}
// Return ONLY JSON array: [{"scene_number":1,"type":"talking_head","duration_seconds":3,"script_segment":"...","broll_search":null,"text_overlay":null},...]
// Rules: First scene = talking_head. Last = talking_head. 2+ broll scenes. broll_search = 2-5 word search query. No markdown.`;
//     const raw = await groqChat([{ role: "user", content: prompt }]);
//     const scenes = JSON.parse(raw.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim());
//     res.json({ success: true, data: scenes });
//   } catch (err) {
//     res.status(500).json({ success: false, error: err.message });
//   }
// });

// app.post("/api/broll/search", async (req, res) => {
//   try {
//     const { queries } = req.body;
//     const results = {};
//     for (const q of queries) {
//       results[q.search] = await searchPexelsVideos(q.search, q.count || 2, "portrait");
//     }
//     res.json({ success: true, data: results });
//   } catch (err) {
//     res.status(500).json({ success: false, error: err.message });
//   }
// });

// app.post("/api/video/compose", async (req, res) => {
//   try {
//     const { scenes, talking_head_url, broll_videos, music_url } = req.body;
//     let t = 0;
//     const visualClips = [], textClips = [], brollUsed = {};
//     const totalDuration = scenes.reduce((sum, s) => sum + (s.duration_seconds || 4), 0);

//     for (const s of scenes) {
//       const dur = s.duration_seconds || 4;
//       if (s.type === "talking_head") {
//         visualClips.push({ asset: { type: "video", src: talking_head_url, trim: t, volume: 0 }, start: t, length: dur, transition: { in: "fade", out: "fade" } });
//       } else if (s.type === "broll" && s.broll_search) {
//         const results = broll_videos[s.broll_search] || [];
//         const idx = brollUsed[s.broll_search] || 0;
//         brollUsed[s.broll_search] = idx + 1;
//         const broll = results[idx];
//         if (broll) {
//           visualClips.push({ asset: { type: "video", src: broll.url, trim: 0, volume: 0 }, start: t, length: dur, fit: "cover", transition: { in: "fade", out: "fade" }, effect: "zoomIn" });
//         } else {
//           visualClips.push({ asset: { type: "video", src: talking_head_url, trim: t, volume: 0 }, start: t, length: dur });
//         }
//       } else if (s.type === "text_card") {
//         visualClips.push({ asset: { type: "video", src: talking_head_url, trim: t, volume: 0 }, start: t, length: dur, opacity: 0.2, filter: "greyscale" });
//       }
//       if (s.text_overlay) {
//         textClips.push({ asset: { type: "html", html: `<p>${s.text_overlay}</p>`, css: "p { font-family: 'Montserrat ExtraBold'; color: #ffffff; font-size: 42px; text-align: center; text-shadow: 2px 2px 10px rgba(0,0,0,0.9); }", width: 800, height: 300 }, start: t, length: dur, position: "center", transition: { in: "fade", out: "fade" } });
//       }
//       t += dur;
//     }

//     // Continuous audio from talking head (invisible bottom layer)
//     const audioClips = [{ asset: { type: "video", src: talking_head_url, trim: 0, volume: 1 }, start: 0, length: totalDuration, opacity: 0 }];

//     const edit = { timeline: { background: "#000000", tracks: [{ clips: textClips }, { clips: visualClips }, { clips: audioClips }] }, output: { format: "mp4", resolution: "hd", aspectRatio: "9:16", fps: 30 } };
//     if (music_url) edit.timeline.soundtrack = { src: music_url, effect: "fadeInFadeOut", volume: 0.15 };

//     log(`📋 Shotstack timeline: ${visualClips.length} visual clips, ${textClips.length} text clips, total ~${t}s`);
    
//     // Log all source URLs being used (for debugging)
//     const allSrcUrls = [...new Set(visualClips.map(c => c.asset?.src || c.asset?.html?.substring(0, 50)).filter(Boolean))];
//     allSrcUrls.forEach(u => log(`   📎 Source: ${typeof u === 'string' && u.startsWith('http') ? u.substring(0, 80) : 'HTML asset (embedded)'}`));

//     const renderRes = await shotstackFetch("/render", { method: "POST", body: JSON.stringify(edit) });
//     if (renderRes.success) {
//       res.json({ success: true, data: { render_id: renderRes.response.id, status: renderRes.response.status } });
//     } else {
//       res.status(400).json({ success: false, error: renderRes });
//     }
//   } catch (err) {
//     res.status(500).json({ success: false, error: err.message });
//   }
// });

// app.get("/api/video/compose/status/:renderId", async (req, res) => {
//   try {
//     const data = await shotstackFetch(`/render/${req.params.renderId}`, { method: "GET" });
//     const statusMap = { queued: "pending", fetching: "processing", rendering: "processing", saving: "processing", done: "completed", failed: "failed" };
//     res.json({ success: true, data: { status: statusMap[data.response?.status] || data.response?.status, video_url: data.response?.url || null, raw_status: data.response?.status, error: data.response?.error || null } });
//   } catch (err) {
//     res.status(500).json({ success: false, error: err.message });
//   }
// });

// // ── Full B-Roll pipeline (one endpoint) ──────────────────
// app.post("/api/pipeline/broll", async (req, res) => {
//   try {
//     const { topic, duration = "30s", targetAudience, cta, brandName, voiceTone = "energetic", source_url } = req.body;
//     const logs = [];
//     const log = (msg) => { logs.push({ msg, ts: Date.now() }); console.log(msg); };

//     // 1. Script
//     log("📝 Step 1/6: Generating script...");
//     const durationGuide = { "15s": "40-50 words", "30s": "75-90 words", "45s": "110-130 words", "60s": "150-170 words" };
//     const script = await groqChat([{ role: "user", content: `Write a ${duration} (${durationGuide[duration]}) social media ad about: ${topic}. Target: ${targetAudience}. Brand: ${brandName || "N/A"}. Tone: ${voiceTone}. CTA: ${cta}. Return only spoken script.` }]);
//     log(`✅ Script: ${script.split(/\s+/).length} words`);

//     // 2. Scene plan
//     log("🎬 Step 2/6: AI scene planning...");
//     const wordCount = script.split(/\s+/).length;
//     const estSeconds = Math.round(wordCount / 2.5); // ~2.5 words per second spoken
//     const sceneRaw = await groqChat([{ role: "user", content: `You are a video editor. Break this script into 5-7 scenes.

// IMPORTANT TIMING: The script is ${wordCount} words which takes approximately ${estSeconds} seconds to speak. 
// The TOTAL of all scene durations MUST equal exactly ${estSeconds} seconds. Do NOT exceed this.

// Scene types:
// - "talking_head": presenter speaks to camera (MOST scenes should be this)
// - "broll": stock footage plays WHILE the voice continues speaking (2-3 scenes max)  
// - "text_card": bold text appears WHILE the voice continues (1 scene max)

// Script: "${script}"
// Topic: ${topic}

// Return ONLY a JSON array:
// [{"scene_number":1,"type":"talking_head","duration_seconds":4,"script_segment":"exact words for this scene","broll_search":null,"text_overlay":null}]

// CRITICAL RULES:
// - Total duration must be EXACTLY ${estSeconds} seconds
// - First scene MUST be talking_head
// - Last scene MUST be talking_head  
// - broll_search = 2-5 word Pexels search query
// - text_overlay = short bold text (max 6 words)
// - The voice NEVER stops — broll and text_card scenes still have the voice playing
// - Each scene's script_segment must contain the EXACT words spoken during that scene
// - No markdown, ONLY the JSON array` }]);
//     const scenePlan = JSON.parse(sceneRaw.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim());
    
//     // Safety: force scene plan total to match estimated speaking duration
//     const planTotal = scenePlan.reduce((sum, s) => sum + (s.duration_seconds || 4), 0);
//     if (Math.abs(planTotal - estSeconds) > 3) {
//       log(`   ⚠️ Scene plan total (${planTotal}s) doesn't match audio (${estSeconds}s) — adjusting...`);
//       const ratio = estSeconds / planTotal;
//       scenePlan.forEach(s => {
//         s.duration_seconds = Math.max(2, Math.round((s.duration_seconds || 4) * ratio));
//       });
//       // Adjust last scene to absorb rounding errors
//       const newTotal = scenePlan.reduce((sum, s) => sum + s.duration_seconds, 0);
//       scenePlan[scenePlan.length - 1].duration_seconds += (estSeconds - newTotal);
//     }

//     log(`✅ ${scenePlan.length} scenes, total ${scenePlan.reduce((s, x) => s + x.duration_seconds, 0)}s (audio ~${estSeconds}s)`);
//     scenePlan.forEach((s) => log(`   Scene ${s.scene_number}: ${s.type} (${s.duration_seconds}s)${s.broll_search ? ` — "${s.broll_search}"` : ""}${s.text_overlay ? ` — "${s.text_overlay}"` : ""}`));

//     // 3. Tavus talking head
//     log("👤 Step 3/6: Generating talking head (Tavus)...");
//     const tavusRes = await tavusFetch("/v2/videos", { method: "POST", body: JSON.stringify({ replica_id: source_url, script, video_name: `BRoll-Ad-${Date.now()}` }) });
//     if (!tavusRes.video_id) throw new Error(`Tavus: ${JSON.stringify(tavusRes)}`);
//     log(`⚡ Tavus queued: ${tavusRes.video_id}`);

//     // 4. Pexels B-roll (parallel with Tavus)
//     log("🎥 Step 4/6: Fetching B-roll (Pexels)...");
//     const brollQueries = [...new Set(scenePlan.filter((s) => s.type === "broll" && s.broll_search).map((s) => s.broll_search))];
//     const brollVideos = {};
//     for (const query of brollQueries) {
//       try {
//         brollVideos[query] = await searchPexelsVideos(query, 3, "portrait");
//         log(`   ✅ "${query}" → ${brollVideos[query].length} videos`);
//       } catch (e) {
//         log(`   ⚠️ "${query}" failed`);
//       }
//     }

//     // 5. Wait for Tavus
//     log("⏳ Step 5/6: Waiting for Tavus render...");
//     let tStatus = "queued", tData = null, tPolls = 0;
//     while (tStatus !== "ready" && tStatus !== "failed" && tStatus !== "error" && tPolls < 120) {
//       await new Promise((r) => setTimeout(r, 5000));
//       tData = await tavusFetch(`/v2/videos/${tavusRes.video_id}`, { method: "GET" });
//       tStatus = tData.status;
//       tPolls++;
//       if (tPolls % 4 === 0) log(`   ⏳ ${tPolls * 5}s — ${tStatus} (${tData.generation_progress || "waiting"})`);
//     }
//     if (tStatus !== "ready") throw new Error(`Tavus failed: ${tData?.error_message || "timeout"}`);
//     const headUrl = tData.download_url || tData.stream_url || tData.hosted_url;
//     log(`✅ Talking head ready`);

//     // 6. Shotstack compose
//     log("🎞️ Step 6/6: Compositing (Shotstack)...");

//     // Get uploaded assets — use base64 data URIs (no public URL needed)
//     const logoData = uploadedAssets.logo || null;
//     const screenshotData = uploadedAssets.screenshots || [];
//     const brandName_display = brandName || "AI Video";

//     const LOGO_DURATION = 2.5;
//     const SCREENSHOT_DURATION = 3;

//     const sceneDuration = scenePlan.reduce((sum, s) => sum + (s.duration_seconds || 4), 0);

//     const brollUsedIdx = {};
//     let t = 0;
//     const textClips = [];
//     const visualClips = [];

//     // ── INTRO: Company logo as HTML with embedded base64 image ──
//     if (logoData?.dataUri) {
//       log(`   🏷️ Adding logo intro (${LOGO_DURATION}s)`);
//       visualClips.push({
//         asset: {
//           type: "html",
//           html: `<div style="display:flex;align-items:center;justify-content:center;width:100%;height:100%;background:#000"><img src="${logoData.dataUri}" style="max-width:70%;max-height:60%;object-fit:contain"/></div>`,
//           css: "",
//           width: 1080,
//           height: 1920,
//         },
//         start: t,
//         length: LOGO_DURATION,
//         transition: { out: "fade" },
//       });
//       textClips.push({
//         asset: {
//           type: "html",
//           html: `<p>${brandName_display}</p>`,
//           css: "p { font-family: 'Montserrat ExtraBold'; color: #ffffff; font-size: 36px; text-align: center; }",
//           width: 800,
//           height: 100,
//         },
//         start: t,
//         length: LOGO_DURATION,
//         position: "bottom",
//         offset: { x: 0, y: -0.15 },
//         transition: { in: "fade", out: "fade" },
//       });
//       t += LOGO_DURATION;
//     }

//     // ── MAIN SCENES ──
//     const brollSceneIndices = scenePlan.map((s, i) => (s.type === "broll" ? i : -1)).filter((i) => i !== -1);
//     const screenshotInsertAfter = new Set();
//     if (screenshotData.length > 0) {
//       const interval = Math.max(1, Math.floor(scenePlan.length / (screenshotData.length + 1)));
//       for (let i = 0; i < screenshotData.length; i++) {
//         screenshotInsertAfter.add(Math.min(interval * (i + 1), scenePlan.length - 1));
//       }
//     }

//     const audioOffset = logoData?.dataUri ? LOGO_DURATION : 0;
//     let screenshotIdx = 0;

//     for (let i = 0; i < scenePlan.length; i++) {
//       const s = scenePlan[i];
//       const dur = s.duration_seconds || 4;

//       if (s.type === "talking_head") {
//         visualClips.push({
//           asset: { type: "video", src: headUrl, trim: t - audioOffset, volume: 0 },
//           start: t, length: dur, transition: { in: "fade", out: "fade" },
//         });
//       } else if (s.type === "broll" && s.broll_search) {
//         const results = brollVideos[s.broll_search] || [];
//         const idx = brollUsedIdx[s.broll_search] || 0;
//         brollUsedIdx[s.broll_search] = idx + 1;
//         const broll = results[idx];
//         if (broll?.url) {
//           visualClips.push({
//             asset: { type: "video", src: broll.url, trim: 0, volume: 0 },
//             start: t, length: dur, fit: "cover",
//             transition: { in: "fade", out: "fade" }, effect: "zoomIn",
//           });
//         } else {
//           visualClips.push({
//             asset: { type: "video", src: headUrl, trim: t - audioOffset, volume: 0 },
//             start: t, length: dur,
//           });
//         }
//       } else if (s.type === "text_card") {
//         visualClips.push({
//           asset: { type: "video", src: headUrl, trim: t - audioOffset, volume: 0 },
//           start: t, length: dur, opacity: 0.2, filter: "greyscale",
//         });
//       }

//       if (s.text_overlay) {
//         textClips.push({
//           asset: {
//             type: "html",
//             html: `<p>${s.text_overlay}</p>`,
//             css: "p { font-family: 'Montserrat ExtraBold'; color: #ffffff; font-size: 42px; text-align: center; text-shadow: 2px 2px 10px rgba(0,0,0,0.9); }",
//             width: 800, height: 300,
//           },
//           start: t, length: dur, position: "center",
//           transition: { in: "fade", out: "fade" },
//         });
//       }

//       t += dur;

//       // Insert screenshot as HTML with embedded base64
//       if (screenshotInsertAfter.has(i) && screenshotIdx < screenshotData.length) {
//         const ss = screenshotData[screenshotIdx];
//         if (ss?.dataUri) {
//           log(`   📸 Inserting screenshot ${screenshotIdx + 1} at ${t}s`);
//           visualClips.push({
//             asset: {
//               type: "html",
//               html: `<div style="display:flex;align-items:center;justify-content:center;width:100%;height:100%;background:#111"><img src="${ss.dataUri}" style="max-width:90%;max-height:85%;object-fit:contain;border-radius:12px;box-shadow:0 8px 32px rgba(0,0,0,0.5)"/></div>`,
//               css: "",
//               width: 1080,
//               height: 1920,
//             },
//             start: t, length: SCREENSHOT_DURATION,
//             transition: { in: "fade", out: "fade" },
//           });
//           t += SCREENSHOT_DURATION;
//         }
//         screenshotIdx++;
//       }
//     }

//     // Remaining screenshots
//     while (screenshotIdx < screenshotData.length) {
//       const ss = screenshotData[screenshotIdx];
//       if (ss?.dataUri) {
//         log(`   📸 Inserting remaining screenshot ${screenshotIdx + 1} at ${t}s`);
//         visualClips.push({
//           asset: {
//             type: "html",
//             html: `<div style="display:flex;align-items:center;justify-content:center;width:100%;height:100%;background:#111"><img src="${ss.dataUri}" style="max-width:90%;max-height:85%;object-fit:contain;border-radius:12px;box-shadow:0 8px 32px rgba(0,0,0,0.5)"/></div>`,
//             css: "",
//             width: 1080,
//             height: 1920,
//           },
//           start: t, length: SCREENSHOT_DURATION,
//           transition: { in: "fade", out: "fade" },
//         });
//         t += SCREENSHOT_DURATION;
//       }
//       screenshotIdx++;
//     }

//     // ── OUTRO: Logo again ──
//     if (logoData?.dataUri) {
//       log(`   🏷️ Adding logo outro (${LOGO_DURATION}s)`);
//       visualClips.push({
//         asset: {
//           type: "html",
//           html: `<div style="display:flex;align-items:center;justify-content:center;width:100%;height:100%;background:#000"><img src="${logoData.dataUri}" style="max-width:70%;max-height:60%;object-fit:contain"/></div>`,
//           css: "",
//           width: 1080,
//           height: 1920,
//         },
//         start: t, length: LOGO_DURATION,
//         transition: { in: "fade" },
//       });
//       textClips.push({
//         asset: {
//           type: "html",
//           html: `<p>${cta || "Learn More"}</p>`,
//           css: "p { font-family: 'Montserrat ExtraBold'; color: #ffffff; font-size: 32px; text-align: center; }",
//           width: 800, height: 100,
//         },
//         start: t, length: LOGO_DURATION, position: "bottom",
//         offset: { x: 0, y: -0.12 }, transition: { in: "fade" },
//       });
//       t += LOGO_DURATION;
//     }

//     // Audio: continuous talking head voice (starts after logo intro, invisible)
//     const audioDuration = sceneDuration + (screenshotData.filter(s => s?.dataUri).length * SCREENSHOT_DURATION);
//     const audioTrackClips = [{
//       asset: { type: "video", src: headUrl, trim: 0, volume: 1 },
//       start: audioOffset, length: audioDuration, opacity: 0,
//     }];

//     const edit = {
//       timeline: {
//         background: "#000000",
//         tracks: [{ clips: textClips }, { clips: visualClips }, { clips: audioTrackClips }],
//       },
//       output: { format: "mp4", resolution: "hd", aspectRatio: "9:16", fps: 30 },
//     };
//     const renderRes = await shotstackFetch("/render", { method: "POST", body: JSON.stringify(edit) });
//     if (!renderRes.success) throw new Error(`Shotstack: ${JSON.stringify(renderRes)}`);
//     const renderId = renderRes.response.id;
//     log(`⚡ Shotstack render: ${renderId}`);

//     // Poll Shotstack (up to 5 min)
//     let ssStatus = "queued", ssData = null, ssPoll = 0;
//     while (ssStatus !== "done" && ssStatus !== "failed" && ssPoll < 120) {
//       await new Promise((r) => setTimeout(r, 5000));
//       ssData = await shotstackFetch(`/render/${renderId}`, { method: "GET" });
//       ssStatus = ssData.response?.status;
//       ssPoll++;
//       if (ssPoll % 3 === 0) {
//         log(`   ⏳ Shotstack: ${ssStatus} (${ssPoll * 5}s)`);
//         if (ssData.response?.error) log(`   ❌ Shotstack error: ${ssData.response.error}`);
//       }
//     }

//     if (ssStatus === "done") {
//       log("🎉 B-Roll video ready!");
//       res.json({ success: true, data: { video_url: ssData.response.url, video_id: renderId, tavus_video_id: tavusRes.video_id, scene_plan: scenePlan, broll_queries: Object.keys(brollVideos), logs } });
//     } else {
//       const errMsg = ssData?.response?.error || ssData?.response?.status || "timeout after 10 min";
//       log(`❌ Shotstack failed: ${errMsg}`);
//       log(`   Full Shotstack response: ${JSON.stringify(ssData?.response || ssData, null, 2)}`);
//       throw new Error(`Shotstack failed: ${errMsg}`);
//     }
//   } catch (err) {
//     console.error("B-roll pipeline error:", err);
//     res.status(500).json({ success: false, error: err.message });
//   }
// });

// // ═══════════════════════════════════════════════════════════
// // HEALTH CHECK
// // ═══════════════════════════════════════════════════════════
// app.get("/api/health", async (req, res) => {
//   const checks = {};
//   try {
//     const tavus = await tavusFetch("/v2/replicas?limit=1", { method: "GET" });
//     checks.tavus = { ok: !!tavus.data, count: tavus.total_count };
//   } catch { checks.tavus = { ok: false }; }
//   try {
//     const test = await groqChat([{ role: "user", content: "Say OK" }]);
//     checks.groq = { ok: test.length > 0 };
//   } catch { checks.groq = { ok: false }; }

//   res.json({
//     status: "running",
//     keys: { tavus: !!TAVUS_API_KEY, did: !!TAVUS_API_KEY, elevenlabs: !!ELEVENLABS_API_KEY, groq: !!GROQ_API_KEY, pexels: !!PEXELS_API_KEY, shotstack: !!SHOTSTACK_API_KEY },
//     checks,
//     broll_pipeline: !!PEXELS_API_KEY && !!SHOTSTACK_API_KEY,
//   });
// });

// // ═══════════════════════════════════════════════════════════
// // START
// // ═══════════════════════════════════════════════════════════
// app.listen(PORT, () => {
//   console.log(`\n🎬 AI Video Agent API running on port ${PORT}`);
//   console.log(`   Tavus:       ${TAVUS_API_KEY ? "✅" : "❌"}`);
//   console.log(`   Groq:        ${GROQ_API_KEY ? "✅" : "❌"}`);
//   console.log(`   ElevenLabs:  ${ELEVENLABS_API_KEY ? "✅" : "❌"}`);
//   console.log(`   Pexels:      ${PEXELS_API_KEY ? "✅" : "❌"}`);
//   console.log(`   Shotstack:   ${SHOTSTACK_API_KEY ? "✅" : "❌"}`);
//   console.log(`   B-Roll:      ${PEXELS_API_KEY && SHOTSTACK_API_KEY ? "✅ enabled" : "❌ disabled (need PEXELS + SHOTSTACK keys)"}`);
//   console.log(`   Assets:      ${SHOTSTACK_API_KEY ? "✅ Shotstack Ingest" : "⚠️ localhost only"}`);
//   console.log(`\n   Dashboard:   http://localhost:3000`);
//   console.log(`   API:         http://localhost:${PORT}/api/health\n`);
// });


//================changes for railway deployment=============================//


// server.js — AI Video Production Agent Backend
// Stack: Express + Groq + Tavus + Pexels + Shotstack + ElevenLabs
// Run: node server.js

// server.js — AI Video Production Agent Backend
// Stack: Express + Groq + Tavus + Pexels + Shotstack + ElevenLabs
// Run: node server.js

require("dotenv").config();
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const FormData = require("form-data");
const fs = require("fs");
const path = require("path");

const app = express();
app.use(cors({
  origin: true,  // Allow ALL origins (for MVP — tighten later)
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "x-api-key"],
}));
app.use(express.json({ limit: "50mb" }));

const upload = multer({ dest: "uploads/" });

const {
  TAVUS_API_KEY,
  ELEVENLABS_API_KEY,
  GROQ_API_KEY,
  PEXELS_API_KEY,
  SHOTSTACK_API_KEY,
  PORT = 3001,
} = process.env;

// Use 'v1' for production (no watermark, 20 free min/mo)
// Use 'stage' for sandbox (watermark but unlimited testing)
const SHOTSTACK_ENV = "v1";

// ─── HELPERS ─────────────────────────────────────────────

const tavusFetch = async (endpoint, options = {}) => {
  const res = await fetch(`https://tavusapi.com${endpoint}`, {
    ...options,
    headers: {
      "x-api-key": TAVUS_API_KEY,
      "Content-Type": "application/json",
      ...options.headers,
    },
  });
  return res.json();
};

const groqChat = async (messages, model = "llama-3.3-70b-versatile") => {
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${GROQ_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ model, messages, temperature: 0.8, max_tokens: 2000 }),
  });
  const data = await res.json();
  return data.choices?.[0]?.message?.content || "";
};

const searchPexelsVideos = async (query, perPage = 3, orientation = "portrait") => {
  const url = `https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}&per_page=${perPage}&orientation=${orientation}&size=medium`;
  const res = await fetch(url, { headers: { Authorization: PEXELS_API_KEY } });
  const data = await res.json();
  return (data.videos || []).map((v) => {
    const file = v.video_files
      .filter((f) => f.quality === "hd" || f.quality === "sd")
      .sort((a, b) => (b.height || 0) - (a.height || 0))[0];
    return {
      id: v.id,
      url: file?.link || v.video_files[0]?.link,
      duration: v.duration,
      width: file?.width || v.width,
      height: file?.height || v.height,
      image: v.image,
    };
  });
};

const shotstackFetch = async (endpoint, options = {}) => {
  const res = await fetch(`https://api.shotstack.io/${SHOTSTACK_ENV}${endpoint}`, {
    ...options,
    headers: {
      "x-api-key": SHOTSTACK_API_KEY,
      "Content-Type": "application/json",
      ...options.headers,
    },
  });
  return res.json();
};

// Ensure uploads directory exists
if (!fs.existsSync("uploads")) fs.mkdirSync("uploads");

// Serve uploaded files
app.use("/uploads", express.static("uploads"));

// ═══════════════════════════════════════════════════════════
// PHASE 1 — SCRIPT GENERATION (Groq — FREE)
// ═══════════════════════════════════════════════════════════
app.post("/api/script/generate", async (req, res) => {
  try {
    const { topic, duration, targetAudience, cta, brandName, voiceTone } = req.body;

    const durationGuide = {
      "15s": "40-50 words, ultra-tight hook + CTA only",
      "30s": "75-90 words, hook + problem + solution + CTA",
      "45s": "110-130 words, full structure with demo section",
      "60s": "150-170 words, detailed story arc with all sections",
    };

    const prompt = `You are an expert social media ad copywriter specializing in high-retention short-form video scripts.

Generate a ${duration} advertisement script (${durationGuide[duration]}).

TOPIC: ${topic}
TARGET AUDIENCE: ${targetAudience}
BRAND: ${brandName || "Not specified"}
VOICE TONE: ${voiceTone}
CTA: ${cta}

Return ONLY valid JSON with this exact structure:
{
  "hook": "First 3 seconds — stop the scroll",
  "problem": "Pain point / traditional difficulty",
  "solution": "How the product/service solves it",
  "demonstration": "Visual demonstration description",
  "cta": "Strong call to action",
  "fullScript": "Complete script as spoken word, no section labels",
  "textOverlays": ["STEP 1 — ...", "STEP 2 — ...", "STEP 3 — ..."],
  "wordCount": 0,
  "estimatedSeconds": 0
}

Rules:
- Hook must be provocative and scroll-stopping
- Use short punchy sentences
- The fullScript should read naturally as spoken dialogue
- Do NOT include any markdown formatting`;

    const raw = await groqChat([{ role: "user", content: prompt }]);
    const cleaned = raw.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
    const script = JSON.parse(cleaned);
    script.wordCount = script.fullScript.split(/\s+/).length;

    res.json({ success: true, data: script });
  } catch (err) {
    console.error("Script generation error:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════
// PHASE 2 — AVATARS (Tavus Replicas)
// ═══════════════════════════════════════════════════════════
app.get("/api/avatars", async (req, res) => {
  try {
    const data = await tavusFetch("/v2/replicas?verbose=true&replica_type=system");
    const replicas = (data.data || [])
      .filter((r) => r.status === "completed")
      .map((r) => ({
        id: r.replica_id,
        name: r.replica_name,
        gender: "",
        image_url: r.thumbnail_video_url || "",
        preview_url: r.thumbnail_video_url || "",
        description: "Tavus stock replica",
        ready: true,
      }));

    const userData = await tavusFetch("/v2/replicas?verbose=true&replica_type=user");
    const userReplicas = (userData.data || [])
      .filter((r) => r.status === "completed")
      .map((r) => ({
        id: r.replica_id,
        name: r.replica_name + " (Custom)",
        gender: "",
        image_url: r.thumbnail_video_url || "",
        preview_url: r.thumbnail_video_url || "",
        description: "Your personal replica",
        ready: true,
      }));

    res.json({ success: true, data: [...userReplicas, ...replicas] });
  } catch (err) {
    console.error("Avatars error:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════
// PHASE 3 — VOICES
// ═══════════════════════════════════════════════════════════
app.get("/api/voices/did", (req, res) => {
  const voices = [
    { voice_id: "__replica_default__", name: "Replica's Own Voice (Recommended)", provider: "tavus", gender: "auto", accent: "Matches replica" },
    { voice_id: "en-US-GuyNeural", name: "Guy (US Male)", provider: "microsoft", gender: "male", accent: "American" },
    { voice_id: "en-US-JennyNeural", name: "Jenny (US Female)", provider: "microsoft", gender: "female", accent: "American" },
    { voice_id: "en-IN-PrabhatNeural", name: "Prabhat (Indian Male)", provider: "microsoft", gender: "male", accent: "Indian" },
    { voice_id: "en-IN-NeerjaNeural", name: "Neerja (Indian Female)", provider: "microsoft", gender: "female", accent: "Indian" },
    { voice_id: "en-GB-RyanNeural", name: "Ryan (UK Male)", provider: "microsoft", gender: "male", accent: "British" },
  ];
  res.json({ success: true, data: voices });
});

app.get("/api/voices/elevenlabs", async (req, res) => {
  try {
    if (!ELEVENLABS_API_KEY) return res.json({ success: true, data: [] });
    const response = await fetch("https://api.elevenlabs.io/v1/voices", {
      headers: { "xi-api-key": ELEVENLABS_API_KEY },
    });
    const data = await response.json();
    const voices = (data.voices || []).map((v) => ({
      voice_id: v.voice_id, name: v.name, category: v.category,
      labels: v.labels, preview_url: v.preview_url,
    }));
    res.json({ success: true, data: voices });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post("/api/voice/clone", upload.single("audio"), async (req, res) => {
  try {
    const { name = "Cloned Voice" } = req.body;
    const file = req.file;
    if (!file) return res.status(400).json({ success: false, error: "No audio file" });

    const form = new FormData();
    form.append("name", name);
    form.append("files", fs.createReadStream(file.path), {
      filename: file.originalname, contentType: file.mimetype,
    });
    form.append("remove_background_noise", "true");

    const response = await fetch("https://api.elevenlabs.io/v1/voices/add", {
      method: "POST",
      headers: { "xi-api-key": ELEVENLABS_API_KEY, ...form.getHeaders() },
      body: form,
    });
    const data = await response.json();
    fs.unlinkSync(file.path);

    if (data.voice_id) res.json({ success: true, data: { voice_id: data.voice_id } });
    else res.status(400).json({ success: false, error: data });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post("/api/tts/generate", async (req, res) => {
  try {
    const { text, voice_id } = req.body;
    const ttsRes = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice_id}`, {
      method: "POST",
      headers: { "xi-api-key": ELEVENLABS_API_KEY, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({ text, model_id: "eleven_multilingual_v2", voice_settings: { stability: 0.7, similarity_boost: 0.8 } }),
    });
    if (!ttsRes.ok) throw new Error(await ttsRes.text());
    const buffer = Buffer.from(await ttsRes.arrayBuffer());
    const filename = `tts_${Date.now()}.mp3`;
    fs.writeFileSync(`uploads/${filename}`, buffer);
    res.json({ success: true, data: { audio_url: `http://localhost:${PORT}/uploads/${filename}`, filename } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════
// ASSET UPLOADS (Logo + Screenshots)
// Uploads to Shotstack's hosted storage so they're publicly accessible
// ═══════════════════════════════════════════════════════════

// In-memory store for uploaded asset URLs
const uploadedAssets = {};

const uploadToShotstack = async (filePath, fileName) => {
  // Shotstack Serve API — upload asset to their CDN
  const formData = new FormData();
  formData.append("file", fs.createReadStream(filePath), { filename: fileName });

  const res = await fetch(`https://api.shotstack.io/${SHOTSTACK_ENV}/serve/assets`, {
    method: "POST",
    headers: {
      "x-api-key": SHOTSTACK_API_KEY,
      ...formData.getHeaders(),
    },
    body: formData,
  });
  const data = await res.json();
  return data;
};

// Upload logo
app.post("/api/assets/logo", upload.single("logo"), async (req, res) => {
  try {
    const file = req.file;
    if (!file) return res.status(400).json({ success: false, error: "No file uploaded" });

    // Save locally and serve via Express (Shotstack can fetch from any public URL)
    const ext = path.extname(file.originalname) || ".png";
    const newName = `logo_${Date.now()}${ext}`;
    const newPath = path.join("uploads", newName);
    fs.renameSync(file.path, newPath);

    const publicUrl = `http://localhost:${PORT}/uploads/${newName}`;
    uploadedAssets.logo = publicUrl;

    console.log(`📷 Logo uploaded: ${publicUrl}`);
    res.json({ success: true, data: { url: publicUrl, filename: newName } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Upload screenshots (multiple)
app.post("/api/assets/screenshots", upload.array("screenshots", 10), async (req, res) => {
  try {
    const files = req.files;
    if (!files || files.length === 0) return res.status(400).json({ success: false, error: "No files uploaded" });

    const urls = [];
    for (const file of files) {
      const ext = path.extname(file.originalname) || ".png";
      const newName = `screenshot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}${ext}`;
      const newPath = path.join("uploads", newName);
      fs.renameSync(file.path, newPath);
      const publicUrl = `http://localhost:${PORT}/uploads/${newName}`;
      urls.push(publicUrl);
    }

    uploadedAssets.screenshots = urls;
    console.log(`📷 ${urls.length} screenshots uploaded`);
    res.json({ success: true, data: { urls, count: urls.length } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Get uploaded assets
app.get("/api/assets", (req, res) => {
  res.json({ success: true, data: uploadedAssets });
});
app.post("/api/video/generate", async (req, res) => {
  try {
    const { script, source_url } = req.body;
    const payload = { replica_id: source_url, script, video_name: `AI-Ad-${Date.now()}` };
    console.log("📤 Tavus payload:", JSON.stringify(payload, null, 2));
    const data = await tavusFetch("/v2/videos", { method: "POST", body: JSON.stringify(payload) });
    console.log("📥 Tavus response:", JSON.stringify(data, null, 2));
    if (data.video_id) {
      res.json({ success: true, data: { video_id: data.video_id, status: data.status, hosted_url: data.hosted_url } });
    } else {
      res.status(400).json({ success: false, error: data });
    }
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post("/api/video/generate-with-audio", async (req, res) => {
  try {
    const { source_url, audio_url } = req.body;
    const payload = { replica_id: source_url, audio_url, video_name: `AI-Ad-Audio-${Date.now()}` };
    const data = await tavusFetch("/v2/videos", { method: "POST", body: JSON.stringify(payload) });
    if (data.video_id) {
      res.json({ success: true, data: { video_id: data.video_id, status: data.status, hosted_url: data.hosted_url } });
    } else {
      res.status(400).json({ success: false, error: data });
    }
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════
// PHASE 5 — VIDEO STATUS POLLING
// ═══════════════════════════════════════════════════════════
app.get("/api/video/status/:videoId", async (req, res) => {
  try {
    const { videoId } = req.params;
    const data = await tavusFetch(`/v2/videos/${videoId}`, { method: "GET" });
    const statusMap = { queued: "pending", generating: "processing", ready: "completed", failed: "failed", error: "failed" };
    res.json({
      success: true,
      data: {
        status: statusMap[data.status] || data.status,
        video_url: data.download_url || data.stream_url || data.hosted_url || null,
        thumbnail_url: data.still_image_thumbnail_url || data.gif_thumbnail_url || null,
        duration: data.duration || null,
        hosted_url: data.hosted_url || null,
        generation_progress: data.generation_progress || null,
        status_details: data.status_details || null,
        error: data.error_message || data.status_details || null,
        raw_status: data.status,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════
// SIMPLE PIPELINE (Tavus only — talking head)
// ═══════════════════════════════════════════════════════════
app.post("/api/pipeline/run", async (req, res) => {
  try {
    const { topic, duration = "30s", targetAudience, cta, brandName, voiceTone = "energetic", source_url } = req.body;
    const logs = [];
    const log = (msg) => { logs.push({ msg, ts: Date.now() }); console.log(msg); };

    log("📝 Generating ad script via Groq...");
    const durationGuide = { "15s": "40-50 words", "30s": "75-90 words", "45s": "110-130 words", "60s": "150-170 words" };
    const script = await groqChat([{ role: "user", content: `Write a ${duration} (${durationGuide[duration]}) social media ad script about: ${topic}. Target: ${targetAudience}. Brand: ${brandName || "N/A"}. Tone: ${voiceTone}. CTA: ${cta}. Return only the spoken script, no labels.` }]);
    log(`✅ Script: ${script.split(/\s+/).length} words`);

    log("🎬 Sending to Tavus...");
    const videoRes = await tavusFetch("/v2/videos", { method: "POST", body: JSON.stringify({ replica_id: source_url, script, video_name: `AI-Ad-${Date.now()}` }) });
    if (!videoRes.video_id) throw new Error(`Tavus error: ${JSON.stringify(videoRes)}`);
    const videoId = videoRes.video_id;
    log(`⚡ Tavus video queued: ${videoId}`);

    log("⏳ Polling (Tavus takes 2-5 min)...");
    let status = "queued", videoData = null, polls = 0;
    while (status !== "ready" && status !== "failed" && status !== "error" && polls < 120) {
      await new Promise((r) => setTimeout(r, 5000));
      videoData = await tavusFetch(`/v2/videos/${videoId}`, { method: "GET" });
      status = videoData.status;
      polls++;
      if (polls % 4 === 0) log(`⏳ ${polls * 5}s — ${status} (${videoData.generation_progress || "waiting"})`);
    }

    if (status === "ready") {
      log("✅ Video ready!");
      res.json({ success: true, data: { script, video_id: videoId, video_url: videoData.download_url || videoData.stream_url || videoData.hosted_url, thumbnail_url: videoData.still_image_thumbnail_url || null, hosted_url: videoData.hosted_url, duration: videoData.duration || null, logs } });
    } else {
      throw new Error(videoData?.error_message || videoData?.status_details || "Timeout");
    }
  } catch (err) {
    console.error("Pipeline error:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════
// B-ROLL ENHANCED PIPELINE
// Groq (scene plan) → Tavus (face) → Pexels (B-roll) → Shotstack (compose)
// ═══════════════════════════════════════════════════════════

app.post("/api/scene-plan/generate", async (req, res) => {
  try {
    const { script, duration = "30s", topic } = req.body;
    const prompt = `You are a professional video editor. Break this ${duration} script into 5-7 scenes.
Types: "talking_head" (presenter to camera), "broll" (stock footage + voiceover), "text_card" (bold text).
SCRIPT: ${script}
TOPIC: ${topic}
Return ONLY JSON array: [{"scene_number":1,"type":"talking_head","duration_seconds":3,"script_segment":"...","broll_search":null,"text_overlay":null},...]
Rules: First scene = talking_head. Last = talking_head. 2+ broll scenes. broll_search = 2-5 word search query. No markdown.`;
    const raw = await groqChat([{ role: "user", content: prompt }]);
    const scenes = JSON.parse(raw.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim());
    res.json({ success: true, data: scenes });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post("/api/broll/search", async (req, res) => {
  try {
    const { queries } = req.body;
    const results = {};
    for (const q of queries) {
      results[q.search] = await searchPexelsVideos(q.search, q.count || 2, "portrait");
    }
    res.json({ success: true, data: results });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post("/api/video/compose", async (req, res) => {
  try {
    const { scenes, talking_head_url, broll_videos, music_url } = req.body;
    let t = 0;
    const visualClips = [], textClips = [], brollUsed = {};
    const totalDuration = scenes.reduce((sum, s) => sum + (s.duration_seconds || 4), 0);

    for (const s of scenes) {
      const dur = s.duration_seconds || 4;
      if (s.type === "talking_head") {
        visualClips.push({ asset: { type: "video", src: talking_head_url, trim: t, volume: 0 }, start: t, length: dur, transition: { in: "fade", out: "fade" } });
      } else if (s.type === "broll" && s.broll_search) {
        const results = broll_videos[s.broll_search] || [];
        const idx = brollUsed[s.broll_search] || 0;
        brollUsed[s.broll_search] = idx + 1;
        const broll = results[idx];
        if (broll) {
          visualClips.push({ asset: { type: "video", src: broll.url, trim: 0, volume: 0 }, start: t, length: dur, fit: "cover", transition: { in: "fade", out: "fade" }, effect: "zoomIn" });
        } else {
          visualClips.push({ asset: { type: "video", src: talking_head_url, trim: t, volume: 0 }, start: t, length: dur });
        }
      } else if (s.type === "text_card") {
        visualClips.push({ asset: { type: "video", src: talking_head_url, trim: t, volume: 0 }, start: t, length: dur, opacity: 0.2, filter: "greyscale" });
      }
      if (s.text_overlay) {
        textClips.push({ asset: { type: "html", html: `<p>${s.text_overlay}</p>`, css: "p { font-family: 'Montserrat ExtraBold'; color: #ffffff; font-size: 42px; text-align: center; text-shadow: 2px 2px 10px rgba(0,0,0,0.9); }", width: 800, height: 300 }, start: t, length: dur, position: "center", transition: { in: "fade", out: "fade" } });
      }
      t += dur;
    }

    // Continuous audio from talking head (invisible bottom layer)
    const audioClips = [{ asset: { type: "video", src: talking_head_url, trim: 0, volume: 1 }, start: 0, length: totalDuration, opacity: 0 }];

    const edit = { timeline: { background: "#000000", tracks: [{ clips: textClips }, { clips: visualClips }, { clips: audioClips }] }, output: { format: "mp4", resolution: "hd", aspectRatio: "9:16", fps: 30 } };
    if (music_url) edit.timeline.soundtrack = { src: music_url, effect: "fadeInFadeOut", volume: 0.15 };

    log(`📋 Shotstack timeline: ${visualClips.length} visual clips, ${textClips.length} text clips, total ~${t}s`);
    
    // Log all source URLs being used (for debugging)
    const allSrcUrls = [...new Set(visualClips.map(c => c.asset?.src || c.asset?.html?.substring(0, 50)).filter(Boolean))];
    allSrcUrls.forEach(u => log(`   📎 Source: ${typeof u === 'string' && u.startsWith('http') ? u.substring(0, 80) : 'HTML asset (embedded)'}`));

    const renderRes = await shotstackFetch("/render", { method: "POST", body: JSON.stringify(edit) });
    if (renderRes.success) {
      res.json({ success: true, data: { render_id: renderRes.response.id, status: renderRes.response.status } });
    } else {
      res.status(400).json({ success: false, error: renderRes });
    }
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get("/api/video/compose/status/:renderId", async (req, res) => {
  try {
    const data = await shotstackFetch(`/render/${req.params.renderId}`, { method: "GET" });
    const statusMap = { queued: "pending", fetching: "processing", rendering: "processing", saving: "processing", done: "completed", failed: "failed" };
    res.json({ success: true, data: { status: statusMap[data.response?.status] || data.response?.status, video_url: data.response?.url || null, raw_status: data.response?.status, error: data.response?.error || null } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── Full B-Roll pipeline (one endpoint) ──────────────────
app.post("/api/pipeline/broll", async (req, res) => {
  try {
    const { topic, duration = "30s", targetAudience, cta, brandName, voiceTone = "energetic", source_url } = req.body;
    const logs = [];
    const log = (msg) => { logs.push({ msg, ts: Date.now() }); console.log(msg); };

    // 1. Script
    log("📝 Step 1/6: Generating script...");
    const durationGuide = { "15s": "40-50 words", "30s": "75-90 words", "45s": "110-130 words", "60s": "150-170 words" };
    const script = await groqChat([{ role: "user", content: `Write a ${duration} (${durationGuide[duration]}) social media ad about: ${topic}. Target: ${targetAudience}. Brand: ${brandName || "N/A"}. Tone: ${voiceTone}. CTA: ${cta}. Return only spoken script.` }]);
    log(`✅ Script: ${script.split(/\s+/).length} words`);

    // 2. Scene plan
    log("🎬 Step 2/6: AI scene planning...");
    const wordCount = script.split(/\s+/).length;
    const estSeconds = Math.round(wordCount / 2.5); // ~2.5 words per second spoken
    const sceneRaw = await groqChat([{ role: "user", content: `You are a video editor. Break this script into 5-7 scenes.

IMPORTANT TIMING: The script is ${wordCount} words which takes approximately ${estSeconds} seconds to speak. 
The TOTAL of all scene durations MUST equal exactly ${estSeconds} seconds. Do NOT exceed this.

Scene types:
- "talking_head": presenter speaks to camera (MOST scenes should be this)
- "broll": stock footage plays WHILE the voice continues speaking (2-3 scenes max)  
- "text_card": bold text appears WHILE the voice continues (1 scene max)

Script: "${script}"
Topic: ${topic}

Return ONLY a JSON array:
[{"scene_number":1,"type":"talking_head","duration_seconds":4,"script_segment":"exact words for this scene","broll_search":null,"text_overlay":null}]

CRITICAL RULES:
- Total duration must be EXACTLY ${estSeconds} seconds
- First scene MUST be talking_head
- Last scene MUST be talking_head  
- broll_search = 2-5 word Pexels search query
- text_overlay = short bold text (max 6 words)
- The voice NEVER stops — broll and text_card scenes still have the voice playing
- Each scene's script_segment must contain the EXACT words spoken during that scene
- No markdown, ONLY the JSON array` }]);
    const scenePlan = JSON.parse(sceneRaw.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim());
    
    // Safety: force scene plan total to match estimated speaking duration
    const planTotal = scenePlan.reduce((sum, s) => sum + (s.duration_seconds || 4), 0);
    if (Math.abs(planTotal - estSeconds) > 3) {
      log(`   ⚠️ Scene plan total (${planTotal}s) doesn't match audio (${estSeconds}s) — adjusting...`);
      const ratio = estSeconds / planTotal;
      scenePlan.forEach(s => {
        s.duration_seconds = Math.max(2, Math.round((s.duration_seconds || 4) * ratio));
      });
      // Adjust last scene to absorb rounding errors
      const newTotal = scenePlan.reduce((sum, s) => sum + s.duration_seconds, 0);
      scenePlan[scenePlan.length - 1].duration_seconds += (estSeconds - newTotal);
    }

    log(`✅ ${scenePlan.length} scenes, total ${scenePlan.reduce((s, x) => s + x.duration_seconds, 0)}s (audio ~${estSeconds}s)`);
    scenePlan.forEach((s) => log(`   Scene ${s.scene_number}: ${s.type} (${s.duration_seconds}s)${s.broll_search ? ` — "${s.broll_search}"` : ""}${s.text_overlay ? ` — "${s.text_overlay}"` : ""}`));

    // 3. Tavus talking head
    log("👤 Step 3/6: Generating talking head (Tavus)...");
    const tavusRes = await tavusFetch("/v2/videos", { method: "POST", body: JSON.stringify({ replica_id: source_url, script, video_name: `BRoll-Ad-${Date.now()}` }) });
    if (!tavusRes.video_id) throw new Error(`Tavus: ${JSON.stringify(tavusRes)}`);
    log(`⚡ Tavus queued: ${tavusRes.video_id}`);

    // 4. Pexels B-roll (parallel with Tavus)
    log("🎥 Step 4/6: Fetching B-roll (Pexels)...");
    const brollQueries = [...new Set(scenePlan.filter((s) => s.type === "broll" && s.broll_search).map((s) => s.broll_search))];
    const brollVideos = {};
    for (const query of brollQueries) {
      try {
        brollVideos[query] = await searchPexelsVideos(query, 3, "portrait");
        log(`   ✅ "${query}" → ${brollVideos[query].length} videos`);
      } catch (e) {
        log(`   ⚠️ "${query}" failed`);
      }
    }

    // 5. Wait for Tavus
    log("⏳ Step 5/6: Waiting for Tavus render...");
    let tStatus = "queued", tData = null, tPolls = 0;
    while (tStatus !== "ready" && tStatus !== "failed" && tStatus !== "error" && tPolls < 120) {
      await new Promise((r) => setTimeout(r, 5000));
      tData = await tavusFetch(`/v2/videos/${tavusRes.video_id}`, { method: "GET" });
      tStatus = tData.status;
      tPolls++;
      if (tPolls % 4 === 0) log(`   ⏳ ${tPolls * 5}s — ${tStatus} (${tData.generation_progress || "waiting"})`);
    }
    if (tStatus !== "ready") throw new Error(`Tavus failed: ${tData?.error_message || "timeout"}`);
    const headUrl = tData.download_url || tData.stream_url || tData.hosted_url;
    log(`✅ Talking head ready`);

    // 6. Shotstack compose
    log("🎞️ Step 6/6: Compositing (Shotstack)...");

    // Get uploaded assets — use base64 data URIs (no public URL needed)
    const logoData = uploadedAssets.logo || null;
    const screenshotData = uploadedAssets.screenshots || [];
    const brandName_display = brandName || "AI Video";

    const LOGO_DURATION = 2.5;
    const SCREENSHOT_DURATION = 3;

    const sceneDuration = scenePlan.reduce((sum, s) => sum + (s.duration_seconds || 4), 0);

    const brollUsedIdx = {};
    let t = 0;
    const textClips = [];
    const visualClips = [];

    // ── INTRO: Company logo as HTML with embedded base64 image ──
    if (logoData?.dataUri) {
      log(`   🏷️ Adding logo intro (${LOGO_DURATION}s)`);
      visualClips.push({
        asset: {
          type: "html",
          html: `<div style="display:flex;align-items:center;justify-content:center;width:100%;height:100%;background:#000"><img src="${logoData.dataUri}" style="max-width:70%;max-height:60%;object-fit:contain"/></div>`,
          css: "",
          width: 1080,
          height: 1920,
        },
        start: t,
        length: LOGO_DURATION,
        transition: { out: "fade" },
      });
      textClips.push({
        asset: {
          type: "html",
          html: `<p>${brandName_display}</p>`,
          css: "p { font-family: 'Montserrat ExtraBold'; color: #ffffff; font-size: 36px; text-align: center; }",
          width: 800,
          height: 100,
        },
        start: t,
        length: LOGO_DURATION,
        position: "bottom",
        offset: { x: 0, y: -0.15 },
        transition: { in: "fade", out: "fade" },
      });
      t += LOGO_DURATION;
    }

    // ── MAIN SCENES ──
    const brollSceneIndices = scenePlan.map((s, i) => (s.type === "broll" ? i : -1)).filter((i) => i !== -1);
    const screenshotInsertAfter = new Set();
    if (screenshotData.length > 0) {
      const interval = Math.max(1, Math.floor(scenePlan.length / (screenshotData.length + 1)));
      for (let i = 0; i < screenshotData.length; i++) {
        screenshotInsertAfter.add(Math.min(interval * (i + 1), scenePlan.length - 1));
      }
    }

    const audioOffset = logoData?.dataUri ? LOGO_DURATION : 0;
    let screenshotIdx = 0;

    for (let i = 0; i < scenePlan.length; i++) {
      const s = scenePlan[i];
      const dur = s.duration_seconds || 4;

      if (s.type === "talking_head") {
        visualClips.push({
          asset: { type: "video", src: headUrl, trim: t - audioOffset, volume: 0 },
          start: t, length: dur, transition: { in: "fade", out: "fade" },
        });
      } else if (s.type === "broll" && s.broll_search) {
        const results = brollVideos[s.broll_search] || [];
        const idx = brollUsedIdx[s.broll_search] || 0;
        brollUsedIdx[s.broll_search] = idx + 1;
        const broll = results[idx];
        if (broll?.url) {
          visualClips.push({
            asset: { type: "video", src: broll.url, trim: 0, volume: 0 },
            start: t, length: dur, fit: "cover",
            transition: { in: "fade", out: "fade" }, effect: "zoomIn",
          });
        } else {
          visualClips.push({
            asset: { type: "video", src: headUrl, trim: t - audioOffset, volume: 0 },
            start: t, length: dur,
          });
        }
      } else if (s.type === "text_card") {
        visualClips.push({
          asset: { type: "video", src: headUrl, trim: t - audioOffset, volume: 0 },
          start: t, length: dur, opacity: 0.2, filter: "greyscale",
        });
      }

      if (s.text_overlay) {
        textClips.push({
          asset: {
            type: "html",
            html: `<p>${s.text_overlay}</p>`,
            css: "p { font-family: 'Montserrat ExtraBold'; color: #ffffff; font-size: 42px; text-align: center; text-shadow: 2px 2px 10px rgba(0,0,0,0.9); }",
            width: 800, height: 300,
          },
          start: t, length: dur, position: "center",
          transition: { in: "fade", out: "fade" },
        });
      }

      t += dur;

      // Insert screenshot as HTML with embedded base64
      if (screenshotInsertAfter.has(i) && screenshotIdx < screenshotData.length) {
        const ss = screenshotData[screenshotIdx];
        if (ss?.dataUri) {
          log(`   📸 Inserting screenshot ${screenshotIdx + 1} at ${t}s`);
          visualClips.push({
            asset: {
              type: "html",
              html: `<div style="display:flex;align-items:center;justify-content:center;width:100%;height:100%;background:#111"><img src="${ss.dataUri}" style="max-width:90%;max-height:85%;object-fit:contain;border-radius:12px;box-shadow:0 8px 32px rgba(0,0,0,0.5)"/></div>`,
              css: "",
              width: 1080,
              height: 1920,
            },
            start: t, length: SCREENSHOT_DURATION,
            transition: { in: "fade", out: "fade" },
          });
          t += SCREENSHOT_DURATION;
        }
        screenshotIdx++;
      }
    }

    // Remaining screenshots
    while (screenshotIdx < screenshotData.length) {
      const ss = screenshotData[screenshotIdx];
      if (ss?.dataUri) {
        log(`   📸 Inserting remaining screenshot ${screenshotIdx + 1} at ${t}s`);
        visualClips.push({
          asset: {
            type: "html",
            html: `<div style="display:flex;align-items:center;justify-content:center;width:100%;height:100%;background:#111"><img src="${ss.dataUri}" style="max-width:90%;max-height:85%;object-fit:contain;border-radius:12px;box-shadow:0 8px 32px rgba(0,0,0,0.5)"/></div>`,
            css: "",
            width: 1080,
            height: 1920,
          },
          start: t, length: SCREENSHOT_DURATION,
          transition: { in: "fade", out: "fade" },
        });
        t += SCREENSHOT_DURATION;
      }
      screenshotIdx++;
    }

    // ── OUTRO: Logo again ──
    if (logoData?.dataUri) {
      log(`   🏷️ Adding logo outro (${LOGO_DURATION}s)`);
      visualClips.push({
        asset: {
          type: "html",
          html: `<div style="display:flex;align-items:center;justify-content:center;width:100%;height:100%;background:#000"><img src="${logoData.dataUri}" style="max-width:70%;max-height:60%;object-fit:contain"/></div>`,
          css: "",
          width: 1080,
          height: 1920,
        },
        start: t, length: LOGO_DURATION,
        transition: { in: "fade" },
      });
      textClips.push({
        asset: {
          type: "html",
          html: `<p>${cta || "Learn More"}</p>`,
          css: "p { font-family: 'Montserrat ExtraBold'; color: #ffffff; font-size: 32px; text-align: center; }",
          width: 800, height: 100,
        },
        start: t, length: LOGO_DURATION, position: "bottom",
        offset: { x: 0, y: -0.12 }, transition: { in: "fade" },
      });
      t += LOGO_DURATION;
    }

    // Audio: continuous talking head voice (starts after logo intro, invisible)
    const audioDuration = sceneDuration + (screenshotData.filter(s => s?.dataUri).length * SCREENSHOT_DURATION);
    const audioTrackClips = [{
      asset: { type: "video", src: headUrl, trim: 0, volume: 1 },
      start: audioOffset, length: audioDuration, opacity: 0,
    }];

    const edit = {
      timeline: {
        background: "#000000",
        tracks: [{ clips: textClips }, { clips: visualClips }, { clips: audioTrackClips }],
      },
      output: { format: "mp4", resolution: "hd", aspectRatio: "9:16", fps: 30 },
    };
    const renderRes = await shotstackFetch("/render", { method: "POST", body: JSON.stringify(edit) });
    if (!renderRes.success) throw new Error(`Shotstack: ${JSON.stringify(renderRes)}`);
    const renderId = renderRes.response.id;
    log(`⚡ Shotstack render: ${renderId}`);

    // Poll Shotstack (up to 5 min)
    let ssStatus = "queued", ssData = null, ssPoll = 0;
    while (ssStatus !== "done" && ssStatus !== "failed" && ssPoll < 120) {
      await new Promise((r) => setTimeout(r, 5000));
      ssData = await shotstackFetch(`/render/${renderId}`, { method: "GET" });
      ssStatus = ssData.response?.status;
      ssPoll++;
      if (ssPoll % 3 === 0) {
        log(`   ⏳ Shotstack: ${ssStatus} (${ssPoll * 5}s)`);
        if (ssData.response?.error) log(`   ❌ Shotstack error: ${ssData.response.error}`);
      }
    }

    if (ssStatus === "done") {
      log("🎉 B-Roll video ready!");
      res.json({ success: true, data: { video_url: ssData.response.url, video_id: renderId, tavus_video_id: tavusRes.video_id, scene_plan: scenePlan, broll_queries: Object.keys(brollVideos), logs } });
    } else {
      const errMsg = ssData?.response?.error || ssData?.response?.status || "timeout after 10 min";
      log(`❌ Shotstack failed: ${errMsg}`);
      log(`   Full Shotstack response: ${JSON.stringify(ssData?.response || ssData, null, 2)}`);
      throw new Error(`Shotstack failed: ${errMsg}`);
    }
  } catch (err) {
    console.error("B-roll pipeline error:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════
// HEALTH CHECK
// ═══════════════════════════════════════════════════════════
app.get("/api/health", async (req, res) => {
  const checks = {};
  try {
    const tavus = await tavusFetch("/v2/replicas?limit=1", { method: "GET" });
    checks.tavus = { ok: !!tavus.data, count: tavus.total_count };
  } catch { checks.tavus = { ok: false }; }
  try {
    const test = await groqChat([{ role: "user", content: "Say OK" }]);
    checks.groq = { ok: test.length > 0 };
  } catch { checks.groq = { ok: false }; }

  res.json({
    status: "running",
    keys: { tavus: !!TAVUS_API_KEY, did: !!TAVUS_API_KEY, elevenlabs: !!ELEVENLABS_API_KEY, groq: !!GROQ_API_KEY, pexels: !!PEXELS_API_KEY, shotstack: !!SHOTSTACK_API_KEY },
    checks,
    broll_pipeline: !!PEXELS_API_KEY && !!SHOTSTACK_API_KEY,
  });
});

// ═══════════════════════════════════════════════════════════
// START
// ═══════════════════════════════════════════════════════════
app.listen(PORT, () => {
  console.log(`\n🎬 AI Video Agent API running on port ${PORT}`);
  console.log(`   Tavus:       ${TAVUS_API_KEY ? "✅" : "❌"}`);
  console.log(`   Groq:        ${GROQ_API_KEY ? "✅" : "❌"}`);
  console.log(`   ElevenLabs:  ${ELEVENLABS_API_KEY ? "✅" : "❌"}`);
  console.log(`   Pexels:      ${PEXELS_API_KEY ? "✅" : "❌"}`);
  console.log(`   Shotstack:   ${SHOTSTACK_API_KEY ? "✅" : "❌"}`);
  console.log(`   B-Roll:      ${PEXELS_API_KEY && SHOTSTACK_API_KEY ? "✅ enabled" : "❌ disabled (need PEXELS + SHOTSTACK keys)"}`);
  console.log(`   Assets:      ${SHOTSTACK_API_KEY ? "✅ Shotstack Ingest" : "⚠️ localhost only"}`);
  console.log(`\n   Dashboard:   http://localhost:3000`);
  console.log(`   API:         http://localhost:${PORT}/api/health\n`);
});