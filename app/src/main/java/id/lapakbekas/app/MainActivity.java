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
import android.widget.LinearLayout;
import android.widget.Toast;
import android.util.Log;
import android.view.Gravity;

import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdListener;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.AdSize;
import com.google.android.gms.ads.AdView;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.RequestConfiguration;

public class MainActivity extends Activity {

    private WebView web;
    private AdView adView;
    private ValueCallback<Uri[]> unggahFileCallback;
    private static final int KODE_PILIH_FILE = 1001;

    private static final String ID_BANNER_UJI =
            "ca-app-pub-3940256099942544/9214589741";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        getWindow().setStatusBarColor(Color.rgb(23, 105, 210));
        getWindow().setNavigationBarColor(Color.rgb(18, 83, 164));
        getWindow().getDecorView().setSystemUiVisibility(0);

        LinearLayout tataLetak = new LinearLayout(this);
        tataLetak.setOrientation(LinearLayout.VERTICAL);
        tataLetak.setBackgroundColor(Color.WHITE);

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

                    startActivityForResult(chooser, KODE_PILIH_FILE);

                } catch (Exception e) {
                    unggahFileCallback = null;
                    filePathCallback.onReceiveValue(null);
                    return false;
                }

                return true;
            }
        });

        tataLetak.addView(
                web,
                new LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT,
                        0,
                        1
                )
        );

        adView = new AdView(this);
        adView.setAdUnitId(ID_BANNER_UJI);
        adView.setAdSize(AdSize.BANNER);

        adView.setAdListener(new AdListener() {
            @Override
            public void onAdLoaded() {
                Toast.makeText(
                        MainActivity.this,
                        "Iklan demo berhasil dimuat!",
                        Toast.LENGTH_LONG
                ).show();
                Log.d("LAPAK_ADS", "Iklan berhasil dimuat");
            }

            @Override
            public void onAdFailedToLoad(LoadAdError error) {
                String pesan = "Iklan gagal: kode "
                        + error.getCode() + " - " + error.getMessage();

                Toast.makeText(
                        MainActivity.this,
                        pesan,
                        Toast.LENGTH_LONG
                ).show();

                Log.e("LAPAK_ADS", pesan);
            }
        });

        LinearLayout wadahIklan = new LinearLayout(this);
        wadahIklan.setGravity(Gravity.CENTER);
        wadahIklan.setBackgroundColor(Color.WHITE);

        wadahIklan.addView(
                adView,
                new LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT
                )
        );

        tataLetak.addView(
                wadahIklan,
                new LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT
                )
        );

        setContentView(tataLetak);

        tataLetak.setOnApplyWindowInsetsListener((view, insets) -> {
            int bawah = insets.getSystemWindowInsetBottom();
            view.setPadding(0, 0, 0, bawah + (int) (24 * getResources().getDisplayMetrics().density));
            return insets;
        });

        tataLetak.requestApplyInsets();

        web.clearCache(true);
        web.loadUrl("https://firmansah362.github.io/LAPAK_BEKAS/");

        RequestConfiguration konfigurasi =
                new RequestConfiguration.Builder()
                        .setMaxAdContentRating(
                                RequestConfiguration.MAX_AD_CONTENT_RATING_G
                        )
                        .build();

        MobileAds.setRequestConfiguration(konfigurasi);

        MobileAds.initialize(this, status -> {
            AdRequest permintaan = new AdRequest.Builder().build();
            adView.loadAd(permintaan);
        });
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
        if (adView != null) adView.resume();
    }

    @Override
    protected void onPause() {
        if (web != null) web.onPause();
        if (adView != null) adView.pause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (web != null) web.destroy();
        if (adView != null) adView.destroy();
        super.onDestroy();
    }

    @Override
    protected void onActivityResult(
            int requestCode,
            int resultCode,
            Intent data) {

        super.onActivityResult(requestCode, resultCode, data);

        if (requestCode == KODE_PILIH_FILE) {
            if (unggahFileCallback == null) return;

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
