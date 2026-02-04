import { pipeline, env } from '@xenova/transformers';
import * as wanakana from 'wanakana';

// Optimization for browser-side AI
env.allowLocalModels = false;
env.useBrowserCache = true;

document.addEventListener('DOMContentLoaded', () => {
    // UI Elements
    const transcribeBtn = document.getElementById('transcribeBtn');
    const videoUrl = document.getElementById('videoUrl');
    const statusSection = document.getElementById('statusSection');
    const scriptOutput = document.getElementById('scriptOutput');
    const progressFill = document.getElementById('progressFill');
    const playerSection = document.getElementById('playerSection');
    const mainVideo = document.getElementById('mainVideo');
    const statusText = statusSection.querySelector('h3');
    const statusSubtext = statusSection.querySelector('p');
    const floatingController = document.getElementById('floatingController');
    const floatPlayPause = document.getElementById('floatPlayPause');
    const toggleNoise = document.getElementById('toggleNoise');
    const toggleSync = document.getElementById('toggleSync');

    let transcriber = null;
    let isAutoSync = true;
    let filterNoise = true;

    // --- SUPER-CLEANER ENGINE ---

    /**
     * Aggressively removes hallucinations, symbols, and non-speech events.
     */
    function superClean(text) {
        if (!text) return "";

        let cleaned = text.trim();

        // 1. Remove bracketed noise: [Music], (Laughter), [Gunshots], etc.
        cleaned = cleaned.replace(/[\(\[\{].*?[\)\]\}]/g, '');

        // 2. Remove purely symbolic hallucinations: ()0(), !!!, ... , ---
        cleaned = cleaned.replace(/[()\[\]{}0-9\-_+=!@#$%^&*`~|\\;:'",.<>/?]/g, ' ');

        // 3. Purge specific Japanese hallucinations like (音乐) or redundant characters
        cleaned = cleaned.replace(/[音乐背景音]/g, '');

        // 4. Collapse whitespace
        cleaned = cleaned.replace(/\s+/g, ' ').trim();

        // 5. Final validation: If the remaining text is too short or just a single character
        // it's likely a noise artifact.
        return (cleaned.length < 2) ? "" : cleaned;
    }

    /**
     * Converts Kanji/Kana to Romaji with smart spacing for readability.
     */
    function smartRomaji(text) {
        if (!/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/.test(text)) return "";

        // Use wanakana for base conversion
        let romaji = wanakana.toRomaji(text);

        // Remove any leftover Kanji symbols that didn't convert
        romaji = romaji.replace(/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/g, '');

        // Smart Spacing Logic:
        // We inject spaces around common Japanese particles and verb endings to avoid "long-word-confusion"
        const particles = ['wa', 'ga', 'ni', 'wo', 'ka', 'de', 'mo', 'no', 'e', 'to'];
        const endings = ['desu', 'masu', 'mashita', 'nai', 'tai', 'tekita', 'teiru'];

        // Add spaces before particles (if not already spaced)
        particles.forEach(p => {
            const regex = new RegExp(`([^\\s])(${p})(\\s|$)`, 'gi');
            romaji = romaji.replace(regex, '$1 $2$3');
        });

        // Add spaces after common endings
        endings.forEach(e => {
            const regex = new RegExp(`(${e})([^\\s])`, 'gi');
            romaji = romaji.replace(regex, '$1 $2');
        });

        return romaji.replace(/\s+/g, ' ').toLowerCase().trim();
    }

    /**
     * Merges adjacent dialogue chunks for a smoother script flow.
     */
    function mergeScript(chunks) {
        if (chunks.length === 0) return [];

        const merged = [];
        let current = null;

        for (const chunk of chunks) {
            const text = superClean(chunk.text);
            if (!text) continue;

            if (!current) {
                current = { ...chunk, text };
                continue;
            }

            const timeGap = chunk.timestamp[0] - current.timestamp[1];
            // If the gap is small (< 1s), merge them into one line
            if (timeGap < 1.0) {
                current.text += " " + text;
                current.timestamp[1] = chunk.timestamp[1];
            } else {
                merged.push(current);
                current = { ...chunk, text };
            }
        }
        if (current) merged.push(current);
        return merged;
    }

    // --- CORE LOGIC ---

    async function initAI() {
        if (transcriber) return transcriber;
        statusSection.classList.remove('hidden');
        statusText.innerText = "Initializing AI Brain...";
        statusSubtext.innerText = "Downloading the multilingual dictionary (approx 75MB)...";

        try {
            transcriber = await pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny', {
                progress_callback: (data) => {
                    if (data.status === 'progress') {
                        progressFill.style.width = `${data.progress}%`;
                    }
                }
            });
            statusSection.classList.add('hidden');
            return transcriber;
        } catch (err) {
            showToast("AI Setup Failed. Check your connection.");
            statusSection.classList.add('hidden');
        }
    }

    transcribeBtn.addEventListener('click', async () => {
        const url = videoUrl.value.trim();
        const file = document.getElementById('videoFile').files[0];

        if (!url && !file) return showToast("Please paste a link or upload a file.");

        const model = await initAI();
        if (!model) return;

        statusSection.classList.remove('hidden');
        statusText.innerText = "Processing Video...";
        scriptOutput.innerHTML = '<div class="empty-state"><i class="fas fa-spinner fa-spin"></i><p>Cleaning audio and generating script...</p></div>';
        transcribeBtn.disabled = true;

        try {
            let audioSource;
            const backendBase = import.meta.env.VITE_BACKEND_URL || '';

            if (url) {
                const infoResp = await fetch(`${backendBase}/api/video-info?url=${encodeURIComponent(url)}`);
                const info = await infoResp.json();
                if (info.streamUrl) mainVideo.src = info.streamUrl;

                const response = await fetch(`${backendBase}/api/stream-audio?url=${encodeURIComponent(url)}`);
                const blob = await response.blob();
                audioSource = await blob.arrayBuffer();
            } else {
                audioSource = await file.arrayBuffer();
                mainVideo.src = URL.createObjectURL(file);
            }

            playerSection.classList.remove('hidden');
            floatingController.classList.remove('hidden');
            statusText.innerText = "Detecting Speech...";

            const audioContext = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 16000 });
            const audioData = await audioContext.decodeAudioData(audioSource);
            const audioBuffer = audioData.getChannelData(0);

            const result = await model(audioBuffer, {
                chunk_length_s: 30,
                stride_length_s: 5,
                return_timestamps: true,
            });

            // Run through the Super-Cleaner and Merge Engine
            const cleanedScript = mergeScript(result.chunks);
            renderScript(cleanedScript);

            statusSection.classList.add('hidden');
            showToast("Script Generated Successfully!");

        } catch (err) {
            console.error(err);
            showToast("Error processing media.");
        } finally {
            transcribeBtn.disabled = false;
        }
    });

    function renderScript(chunks) {
        scriptOutput.innerHTML = '';
        if (chunks.length === 0) {
            scriptOutput.innerHTML = '<div class="empty-state"><p>No clear dialogue detected.</p></div>';
            return;
        }

        chunks.forEach((line) => {
            const lineEl = document.createElement('div');
            lineEl.className = 'script-line';
            lineEl.dataset.start = line.timestamp[0];
            lineEl.dataset.end = line.timestamp[1];

            const romajiText = smartRomaji(line.text);
            const timeStr = new Date(line.timestamp[0] * 1000).toISOString().substr(14, 5);

            lineEl.innerHTML = `
                <div class="line-meta">
                    <span class="timestamp-badge">${timeStr}</span>
                </div>
                <div class="line-content">
                    <div class="original-text" contenteditable="true">${line.text}</div>
                    ${romajiText ? `<div class="romaji">${romajiText}</div>` : ''}
                    <div class="translation" contenteditable="true">Click to translate...</div>
                </div>
                <div class="line-actions">
                    <button class="action-btn" onclick="window.seekTo(${line.timestamp[0]})"><i class="fas fa-play"></i></button>
                    <button class="action-btn delete-btn"><i class="fas fa-trash"></i></button>
                </div>
            `;

            lineEl.addEventListener('click', (e) => {
                // Prevent jumping if we are just editing text or hitting buttons
                if (e.target.closest('.action-btn') || e.target.contentEditable === "true") return;
                mainVideo.currentTime = line.timestamp[0];
                mainVideo.play();
            });

            scriptOutput.appendChild(lineEl);
        });
    }

    // --- SYNC & CONTROLS ---

    mainVideo.addEventListener('timeupdate', () => {
        const currentTime = mainVideo.currentTime;
        const lines = document.querySelectorAll('.script-line');
        let activeLine = null;

        lines.forEach(line => {
            const start = parseFloat(line.dataset.start);
            const end = parseFloat(line.dataset.end);
            if (currentTime >= start && currentTime <= end) {
                line.classList.add('active');
                activeLine = line;
            } else {
                line.classList.remove('active');
            }
        });

        if (activeLine && isAutoSync) {
            activeLine.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }

        floatPlayPause.innerHTML = mainVideo.paused ? '<i class="fas fa-play"></i>' : '<i class="fas fa-pause"></i>';
    });

    floatPlayPause.addEventListener('click', () => {
        if (mainVideo.paused) mainVideo.play();
        else mainVideo.pause();
    });

    window.seekTo = (time) => {
        mainVideo.currentTime = time;
        mainVideo.play();
    };

    toggleNoise.addEventListener('click', () => {
        filterNoise = !filterNoise;
        toggleNoise.classList.toggle('active', filterNoise);
        showToast(filterNoise ? "Filters: ON" : "Filters: OFF");
    });

    toggleSync.addEventListener('click', () => {
        isAutoSync = !isAutoSync;
        toggleSync.classList.toggle('active', isAutoSync);
        showToast(isAutoSync ? "Auto-Scroll: ON" : "Auto-Scroll: OFF");
    });

    function showToast(message) {
        const toast = document.createElement('div');
        toast.className = 'toast';
        toast.innerText = message;
        document.body.appendChild(toast);
        setTimeout(() => {
            toast.classList.add('fade-out');
            setTimeout(() => toast.remove(), 500);
        }, 2000);
    }
});
