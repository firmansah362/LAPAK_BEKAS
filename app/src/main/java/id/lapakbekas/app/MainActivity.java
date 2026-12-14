package id.lapakbekas.app;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebView;
import android.webkit.WebSettings;
import android.webkit.WebChromeClient;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import android.graphics.Color;
import android.content.Intent;
import android.net.Uri;
import android.webkit.ValueCallback;

public class MainActivity extends Activity {

    private WebView web;
    private ValueCallback<Uri[]> unggahFileCallback;
    private static final int KODE_PILIH_FILE = 1001;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        web = new WebView(this);
        web.setBackgroundColor(Color.WHITE);

        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setDatabaseEnabled(true);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(
                    WebView view,
                    WebResourceRequest request) {
                return false;
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(
                    WebView webView,
                    ValueCallback<Uri[]> filePathCallback,
                    FileChooserParams fileChooserParams) {

                if (unggahFileCallback != null) {
                    unggahFileCallback.onReceiveValue(null);
                }

                unggahFileCallback = filePathCallback;

                Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("image/*");

                try {
                    Intent chooser = Intent.createChooser(
                            intent,
                            "Pilih foto barang"
                    );

                    startActivityForResult(
                            chooser,
                            KODE_PILIH_FILE
                    );

                } catch (Exception e) {
                    unggahFileCallback = null;
                    filePathCallback.onReceiveValue(null);
                    return false;
                }

                return true;
            }
        });

        setContentView(web);

        web.clearCache(true);
        web.loadUrl("https://firmansah362.github.io/LAPAK_BEKAS/");
    }

    @Override
    protected void onActivityResult(
            int requestCode,
            int resultCode,
            Intent data) {

        super.onActivityResult(requestCode, resultCode, data);

        if (requestCode == KODE_PILIH_FILE) {

            if (unggahFileCallback == null) {
                return;
            }

            Uri[] hasil = null;

            if (resultCode == RESULT_OK && data != null) {
                hasil = WebChromeClient.FileChooserParams.parseResult(
                        resultCode,
                        data
                );
            }

            unggahFileCallback.onReceiveValue(hasil);
            unggahFileCallback = null;
        }
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) {
            web.goBack();
        } else {
            super.onBackPressed();
        }
    }
}
