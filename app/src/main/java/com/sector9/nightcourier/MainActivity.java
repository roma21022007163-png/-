package com.sector9.nightcourier;

import android.app.Activity;
import android.content.Context;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

public class MainActivity extends Activity implements TextToSpeech.OnInitListener {
    private static final String VIRTUAL_HOST = "game.local";
    private WebView webView;
    private TextToSpeech tts;
    private boolean ttsReady = false;
    private final List<Voice> ruVoices = new ArrayList<>();
    private int selectedVoiceIndex = 0;
    private String preferredMaleVoice = null;
    private String preferredFemaleVoice = null;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().setFlags(
                WindowManager.LayoutParams.FLAG_FULLSCREEN,
                WindowManager.LayoutParams.FLAG_FULLSCREEN
        );
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        tts = new TextToSpeech(this, this);

        webView = new WebView(this);
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowFileAccessFromFileURLs(true);
        settings.setAllowUniversalAccessFromFileURLs(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);

        webView.addJavascriptInterface(new NativeBridge(this), "AndroidNative");
        webView.setWebViewClient(new LocalAssetWebViewClient());
        webView.setWebChromeClient(new WebChromeClient());
        webView.setBackgroundColor(0xFF05080E);

        setContentView(webView);
        hideSystemUI();

        // Serve from virtual https://game.local/ so Three.js GLTFLoader can fetch local .glb models without CORS blocks
        webView.loadUrl("https://" + VIRTUAL_HOST + "/index.html");
    }

    private class LocalAssetWebViewClient extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP && request != null) {
                Uri uri = request.getUrl();
                if (uri != null && VIRTUAL_HOST.equalsIgnoreCase(uri.getHost())) {
                    return serveLocalAsset(uri.getPath());
                }
            }
            return super.shouldInterceptRequest(view, request);
        }

        @Override
        @SuppressWarnings("deprecation")
        public WebResourceResponse shouldInterceptRequest(WebView view, String url) {
            if (url != null) {
                Uri uri = Uri.parse(url);
                if (uri != null && VIRTUAL_HOST.equalsIgnoreCase(uri.getHost())) {
                    return serveLocalAsset(uri.getPath());
                }
            }
            return super.shouldInterceptRequest(view, url);
        }

        private WebResourceResponse serveLocalAsset(String rawPath) {
            String path = rawPath == null ? "index.html" : rawPath;
            while (path.startsWith("/")) path = path.substring(1);
            if (path.isEmpty()) path = "index.html";

            try {
                InputStream is = getAssets().open(path);
                String mime = guessMime(path);
                String encoding = (mime.startsWith("text/") || mime.contains("javascript") || mime.contains("json")) ? "UTF-8" : null;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    Map<String, String> headers = new HashMap<>();
                    headers.put("Access-Control-Allow-Origin", "*");
                    return new WebResourceResponse(mime, encoding, 200, "OK", headers, is);
                }
                return new WebResourceResponse(mime, encoding, is);
            } catch (Exception e) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    Map<String, String> headers = new HashMap<>();
                    headers.put("Access-Control-Allow-Origin", "*");
                    return new WebResourceResponse(
                            "text/plain", "UTF-8", 404, "Not Found", headers,
                            new ByteArrayInputStream("Not Found".getBytes())
                    );
                }
                return null;
            }
        }

        private String guessMime(String path) {
            String p = path.toLowerCase(Locale.ROOT);
            if (p.endsWith(".html") || p.endsWith(".htm")) return "text/html";
            if (p.endsWith(".js")) return "application/javascript";
            if (p.endsWith(".css")) return "text/css";
            if (p.endsWith(".json") || p.endsWith(".gltf")) return "application/json";
            if (p.endsWith(".glb")) return "model/gltf-binary";
            if (p.endsWith(".bin")) return "application/octet-stream";
            if (p.endsWith(".png")) return "image/png";
            if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
            if (p.endsWith(".webp")) return "image/webp";
            if (p.endsWith(".svg")) return "image/svg+xml";
            if (p.endsWith(".mp3")) return "audio/mpeg";
            if (p.endsWith(".wav")) return "audio/wav";
            if (p.endsWith(".ogg")) return "audio/ogg";
            if (p.endsWith(".mp4") || p.endsWith(".m4v")) return "video/mp4";
            if (p.endsWith(".webm")) return "video/webm";
            return "application/octet-stream";
        }
    }

    @Override
    public void onInit(int status) {
        if (status == TextToSpeech.SUCCESS) {
            int res = tts.setLanguage(new Locale("ru", "RU"));
            if (res != TextToSpeech.LANG_MISSING_DATA && res != TextToSpeech.LANG_NOT_SUPPORTED) {
                ttsReady = true;
                loadRussianVoices();
            }
        }
    }

    private void loadRussianVoices() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.LOLLIPOP || tts == null) return;
        try {
            Set<Voice> all = tts.getVoices();
            if (all == null) return;
            ruVoices.clear();
            for (Voice v : all) {
                if (v != null && v.getLocale() != null && "ru".equalsIgnoreCase(v.getLocale().getLanguage())) {
                    ruVoices.add(v);
                }
            }
            Collections.sort(ruVoices, new Comparator<Voice>() {
                @Override
                public int compare(Voice a, Voice b) {
                    int netA = a.isNetworkConnectionRequired() ? 1 : 0;
                    int netB = b.isNetworkConnectionRequired() ? 1 : 0;
                    if (netA != netB) return netA - netB;
                    return a.getName().compareToIgnoreCase(b.getName());
                }
            });

            for (int i = 0; i < ruVoices.size(); i++) {
                String n = ruVoices.get(i).getName().toLowerCase(Locale.ROOT);
                if (preferredMaleVoice == null && (n.contains("rud") || n.contains("rue") || n.contains("male"))) {
                    preferredMaleVoice = ruVoices.get(i).getName();
                    selectedVoiceIndex = i;
                }
                if (preferredFemaleVoice == null && (n.contains("ruf") || n.contains("ruc") || n.contains("dfc") || n.contains("female"))) {
                    preferredFemaleVoice = ruVoices.get(i).getName();
                }
            }
            if (preferredMaleVoice == null && ruVoices.size() > 1) {
                selectedVoiceIndex = 1;
            }
            if (!ruVoices.isEmpty()) {
                tts.setVoice(ruVoices.get(selectedVoiceIndex));
            }
        } catch (Exception ignored) {}
    }

    private Voice findVoiceByName(String name) {
        if (name == null) return null;
        for (Voice v : ruVoices) {
            if (v.getName().equals(name)) return v;
        }
        return null;
    }

    public class NativeBridge {
        private final Context ctx;

        NativeBridge(Context ctx) {
            this.ctx = ctx;
        }

        @JavascriptInterface
        public boolean isTtsReady() {
            return ttsReady;
        }

        @JavascriptInterface
        public boolean isSpeaking() {
            try {
                return ttsReady && tts != null && tts.isSpeaking();
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public String getVoiceList() {
            JSONArray arr = new JSONArray();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                for (int i = 0; i < ruVoices.size(); i++) {
                    try {
                        Voice v = ruVoices.get(i);
                        String raw = v.getName().toLowerCase(Locale.ROOT);
                        String tag = "Голос #" + (i + 1);
                        if (raw.contains("rud")) tag = "Мужской глубокий (RUD)";
                        else if (raw.contains("rue")) tag = "Мужской спокойный (RUE)";
                        else if (raw.contains("ruc")) tag = "Женский мягкий (RUC)";
                        else if (raw.contains("ruf")) tag = "Женский диктор (RUF)";
                        else if (raw.contains("dfc")) tag = "Женский чистый (DFC)";
                        else if (raw.contains("male")) tag = "Мужской (" + (i + 1) + ")";
                        else if (raw.contains("female")) tag = "Женский (" + (i + 1) + ")";
                        if (v.isNetworkConnectionRequired()) tag += " • Онлайн";

                        JSONObject obj = new JSONObject();
                        obj.put("index", i);
                        obj.put("name", v.getName());
                        obj.put("label", tag);
                        obj.put("selected", i == selectedVoiceIndex);
                        arr.put(obj);
                    } catch (Exception ignored) {}
                }
            }
            return arr.toString();
        }

        @JavascriptInterface
        public void setVoiceIndex(int idx) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.LOLLIPOP || tts == null) return;
            runOnUiThread(() -> {
                try {
                    if (idx >= 0 && idx < ruVoices.size()) {
                        selectedVoiceIndex = idx;
                        tts.setVoice(ruVoices.get(idx));
                    }
                } catch (Exception ignored) {}
            });
        }

        @JavascriptInterface
        public void speak(String text, float pitch, float rate) {
            speakWithRole(text, pitch, rate, "auto");
        }

        @JavascriptInterface
        public void speakWithRole(String text, float pitch, float rate, String role) {
            if (!ttsReady || tts == null || text == null || text.isEmpty()) return;
            runOnUiThread(() -> {
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP && !ruVoices.isEmpty()) {
                        Voice chosen = ruVoices.get(Math.min(selectedVoiceIndex, ruVoices.size() - 1));
                        if ("female".equals(role) && preferredFemaleVoice != null) {
                            Voice fv = findVoiceByName(preferredFemaleVoice);
                            if (fv != null) chosen = fv;
                        } else if ("male".equals(role) && preferredMaleVoice != null) {
                            Voice mv = findVoiceByName(preferredMaleVoice);
                            if (mv != null) chosen = mv;
                        }
                        tts.setVoice(chosen);
                    }
                    tts.setPitch(pitch);
                    tts.setSpeechRate(rate);
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                        tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "detective_line");
                    } else {
                        tts.speak(text, TextToSpeech.QUEUE_FLUSH, null);
                    }
                } catch (Exception ignored) {}
            });
        }

        @JavascriptInterface
        public void stopSpeak() {
            if (tts == null) return;
            runOnUiThread(() -> {
                try {
                    tts.stop();
                } catch (Exception ignored) {}
            });
        }

        @JavascriptInterface
        public void vibrate(long ms) {
            try {
                Vibrator v = (Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE);
                if (v != null && v.hasVibrator()) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
                    } else {
                        v.vibrate(ms);
                    }
                }
            } catch (Exception ignored) {}
        }
    }

    private void hideSystemUI() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
        );
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemUI();
    }

    @Override
    public void onBackPressed() {
        // Ignore accidental back presses during gameplay
    }

    @Override
    protected void onDestroy() {
        if (tts != null) {
            tts.stop();
            tts.shutdown();
        }
        super.onDestroy();
    }
}

