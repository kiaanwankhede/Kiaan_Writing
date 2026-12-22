package com.picturepen.app;

import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import androidx.core.content.FileProvider;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Keep the screen awake while he is writing.
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        hideSystemBars();
        // Lets the Grown-ups area print a practice sheet (to a printer or "Save as PDF").
        getBridge().getWebView().addJavascriptInterface(new PrintBridge(), "L2WNative");
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    // Full screen: the status and navigation bars stay hidden, so a stray tap
    // can't leave the app. A grown-up can still swipe in from the edge.
    private void hideSystemBars() {
        WindowInsetsControllerCompat controller =
            WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        controller.hide(WindowInsetsCompat.Type.systemBars());
    }

    private class PrintBridge {
        // Saves the activity log as a text file in the tablet's Downloads folder.
        // Returns where it was saved, or "" if that is not possible on this Android version.
        @JavascriptInterface
        public String saveLog(String name, String text) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return "";
            try {
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, name);
                values.put(MediaStore.Downloads.MIME_TYPE, "text/plain");
                Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri == null) return "";
                try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                    if (out == null) return "";
                    out.write(text.getBytes(StandardCharsets.UTF_8));
                }
                return "Downloads/" + name;
            } catch (Exception e) {
                return "";
            }
        }

        // Opens Android's share sheet with the log as a file, so a grown-up can send it
        // by email, WhatsApp, Drive and so on. Nothing is sent unless they choose to.
        @JavascriptInterface
        public void shareLog(String name, String text) {
            try {
                File dir = new File(getCacheDir(), "logs");
                if (!dir.exists() && !dir.mkdirs()) return;
                File file = new File(dir, name);
                try (FileOutputStream out = new FileOutputStream(file)) {
                    out.write(text.getBytes(StandardCharsets.UTF_8));
                }
                Uri uri = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".fileprovider", file);
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType("text/plain");
                send.putExtra(Intent.EXTRA_STREAM, uri);
                send.putExtra(Intent.EXTRA_SUBJECT, "Learn2Write log");
                send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                runOnUiThread(() -> startActivity(Intent.createChooser(send, "Send Learn2Write log")));
            } catch (Exception e) {
                // nothing to do: the Grown-ups area also offers "Save to Downloads"
            }
        }

        @JavascriptInterface
        public void print() {
            runOnUiThread(() -> {
                WebView webView = getBridge().getWebView();
                PrintManager printManager = (PrintManager) getSystemService(PRINT_SERVICE);
                if (printManager == null) return;
                PrintAttributes attributes = new PrintAttributes.Builder()
                    .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                    .build();
                printManager.print("Learn2Write practice sheet",
                    webView.createPrintDocumentAdapter("Learn2Write practice sheet"), attributes);
            });
        }
    }
}
