# 🚀 DubScript AI: Global Deployment Guide

To share this app with 100+ users, you need to put it on the "Live Web." Since your app has two parts (**Frontend** for the UI and **Backend** for YouTube downloading), we will host them separately for free.

---

## 🎨 Part 1: Hosting the Frontend (The UI)
**Platform:** [Vercel](https://vercel.com/) or [Netlify](https://www.netlify.com/) (Free)

1.  **Create a GitHub Repository**: Upload all your files to a new private or public repository on GitHub.
2.  **Connect to Vercel**: 
    *   Log in to Vercel with your GitHub account.
    *   Click **"Add New"** > **"Project"** and select your `dub-script` repo.
    *   **Settings**: Vercel will automatically detect it's a "Vite" project.
3.  **Add Environment Variable**:
    *   Under "Environment Variables," add a key named `VITE_BACKEND_URL`.
    *   Set the value to your **Render URL** (from Part 2 below).
4.  **Deploy**: Click "Deploy." Your app is now live at `something.vercel.app`!

---

## ⚙️ Part 2: Hosting the Backend (Link Downloader)
**Platform:** [Render](https://render.com/) (Free Tier)

This is the most important part because it needs `ffmpeg` and `yt-dlp` to work.

1.  **Create a Web Service on Render**:
    *   Select your GitHub repo.
    *   **Environment**: `Node`
    *   **Build Command**: `npm install`
    *   **Start Command**: `node server.js`
2.  **Health Check**: Render's free tier "scales to zero" when not in use. This means the first time a user pastes a link after a long break, it might take 30 seconds to "wake up."

---

## 🛠️ Code Preparation (Already done for you!)

I have updated your files to be "Cloud-Ready":
*   **Dynamic URLs**: The app now knows to talk to your laptop during development and to Render during production.
*   **CORS Fix**: The backend now allows requests from your Vercel URL.
*   **Automatic Binary**: The backend will now automatically ensure `yt-dlp` is ready in the cloud.

---

## 📱 Tips for your 100+ Users
*   **Advise Chrome/Safari**: The AI works best on modern browsers.
*   **Initial Load**: Tell them the first "Transcribe" button press will take a moment to download the AI model (~75MB).
*   **PWA**: You can tell them to "Add to Home Screen" on their phones to make it feel like a real app!

**You are now ready to dominate the dubbing world! 🎙️**
