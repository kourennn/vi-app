const express = require('express');
const cors = require('cors');
const ffmpeg = require('fluent-ffmpeg');
const ffmpegInstaller = require('@ffmpeg-installer/ffmpeg');
const path = require('path');
const fs = require('fs');
const YTDlpWrap = require('yt-dlp-wrap').default;

const app = express();
const PORT = process.env.PORT || 3001;

ffmpeg.setFfmpegPath(ffmpegInstaller.path);

// Configure CORS for production
app.use(cors({
    origin: '*', // For 100+ users, allow all or specify your Vercel URL
    methods: ['GET', 'POST']
}));

app.use(express.json());

// Cloud-Safe yt-dlp Setup
const binDir = path.join(__dirname, 'bin');
if (!fs.existsSync(binDir)) fs.mkdirSync(binDir);

const ytDlpPath = path.join(binDir, process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp');
const ytDlpWrap = new YTDlpWrap();

async function ensureYtDlp() {
    if (!fs.existsSync(ytDlpPath)) {
        console.log('Downloading yt-dlp binary for the first time...');
        await YTDlpWrap.downloadFromGithub(ytDlpPath);
        if (process.platform !== 'win32') fs.chmodSync(ytDlpPath, '755');
    }
    ytDlpWrap.setBinaryPath(ytDlpPath);
}

ensureYtDlp().catch(err => console.error('yt-dlp download failed:', err));

app.get('/api/video-info', async (req, res) => {
    const videoUrl = req.query.url;
    if (!videoUrl) return res.status(400).send('URL is required');
    try {
        const metadata = await ytDlpWrap.getVideoInfo(videoUrl);
        const format = metadata.formats.find(f => f.ext === 'mp4' && f.vcodec !== 'none' && f.acodec !== 'none')
            || metadata.formats.find(f => f.ext === 'mp4');
        res.json({
            title: metadata.title,
            duration: metadata.duration,
            thumbnail: metadata.thumbnail,
            streamUrl: format ? format.url : null
        });
    } catch (err) {
        console.error('Info Error:', err.message);
        res.status(500).send('Failed to get video info');
    }
});

app.get('/api/stream-audio', async (req, res) => {
    const videoUrl = req.query.url;
    if (!videoUrl) return res.status(400).send('URL is required');

    try {
        const stream = ytDlpWrap.execStream([
            videoUrl,
            '--extract-audio',
            '--audio-format', 'wav',
            '--output', '-',
            '--quiet'
        ]);

        res.setHeader('Content-Type', 'audio/wav');
        ffmpeg(stream)
            .toFormat('wav')
            .audioChannels(1)
            .audioFrequency(16000)
            .on('error', (err) => console.error('FFmpeg error:', err.message))
            .pipe(res);

    } catch (err) {
        console.error('Stream Error:', err.message);
        res.status(500).send('Stream failed');
    }
});

app.get('/', (req, res) => res.send('DubScript AI Backend is Running!'));

app.listen(PORT, () => {
    console.log(`Cloud-Ready Backend server running at port ${PORT}`);
});
