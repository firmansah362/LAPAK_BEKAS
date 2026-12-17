package id.lapakbekas.app;

import android.app.Activity;
import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;
import com.google.firebase.messaging.FirebaseMessaging;
import org.json.JSONObject;
import android.os.Bundle;
import android.webkit.WebView;
import android.webkit.WebSettings;
import android.webkit.WebChromeClient;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import android.webkit.JavascriptInterface;
import android.graphics.Color;
import android.content.Intent;
import android.net.Uri;
import android.webkit.ValueCallback;
import android.widget.LinearLayout;
import android.widget.Toast;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;

import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdListener;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.AdSize;
import com.google.android.gms.ads.AdView;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.RequestConfiguration;
import com.google.android.gms.ads.AdLoader;
import com.google.android.gms.ads.nativead.NativeAd;
import com.google.android.gms.ads.nativead.NativeAdView;

import android.widget.TextView;
import android.widget.ImageView;
import android.widget.Button;

public class MainActivity extends Activity {

    private WebView web;
    private AdView adView;
    private FrameLayout wadahWeb;
    private NativeAdView nativeAdView;
    private NativeAd nativeAd;
    private ValueCallback<Uri[]> unggahFileCallback;
    private String tokenFCM;

    private static final int KODE_PILIH_FILE = 1001;

    private static final String ID_BANNER_UJI =
            "ca-app-pub-3940256099942544/9214589741";

    private static final String ID_NATIVE_UJI =
            "ca-app-pub-3940256099942544/2247696110";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= 33) {
            if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(
                        new String[]{Manifest.permission.POST_NOTIFICATIONS},
                        2001
                );
            }
        }

        getWindow().setStatusBarColor(Color.rgb(23, 105, 210));
        getWindow().setNavigationBarColor(Color.rgb(18, 83, 164));
        getWindow().getDecorView().setSystemUiVisibility(0);

        LinearLayout tataLetak = new LinearLayout(this);
        tataLetak.setOrientation(LinearLayout.VERTICAL);
        tataLetak.setBackgroundColor(Color.WHITE);

        wadahWeb = new FrameLayout(this);

        web = new WebView(this);
        web.setBackgroundColor(Color.WHITE);

        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setDatabaseEnabled(true);

        web.addJavascriptInterface(new Object() {
            @JavascriptInterface
            public void updatePosition(
                    float x, float y, float width, float height) {

                runOnUiThread(() -> {
                    if (nativeAdView == null || wadahWeb == null) return;

                    if (width <= 0 || height <= 0) {
                        nativeAdView.setVisibility(View.GONE);
                        return;
                    }

                    float scale = getResources().getDisplayMetrics().density; // diperbaiki: sebelumnya dobel, density * getScale() bikin iklan meluber

                    int lebarSlot = Math.round(width * scale);
                    int tinggiSlot = Math.round(height * scale);

                    FrameLayout.LayoutParams params =
                            new FrameLayout.LayoutParams(
                                    lebarSlot,
                                    tinggiSlot
                            );

                    params.leftMargin = Math.round(x * scale);
                    params.topMargin = Math.round(y * scale);

                    nativeAdView.setLayoutParams(params);
                    nativeAdView.setVisibility(
                            nativeAd == null ? View.INVISIBLE : View.VISIBLE
                    );
                });
            }
        }, "LapakNativeAds");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(
                    WebView view,
                    WebResourceRequest request) {
                return false;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                ambilTokenFCM();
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

        wadahWeb.addView(
                web,
                new FrameLayout.LayoutParams(
                        FrameLayout.LayoutParams.MATCH_PARENT,
                        FrameLayout.LayoutParams.MATCH_PARENT
                )
        );

        tataLetak.addView(
                wadahWeb,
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
            view.setPadding(
                    0, 0, 0,
                    bawah + (int) (24 * getResources()
                            .getDisplayMetrics().density)
            );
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
            muatNativeAd();
        });
    }

    private void ambilTokenFCM() {
        FirebaseMessaging.getInstance().getToken()
                .addOnCompleteListener(task -> {
                    if (!task.isSuccessful()) {
                        Log.e("LAPAK_FCM", "Gagal mengambil token FCM", task.getException());
                        return;
                    }

                    tokenFCM = task.getResult();
                    Log.d("LAPAK_FCM", "Token FCM berhasil diperoleh");

                    if (web != null) {
                        String tokenAman = JSONObject.quote(tokenFCM);
                        web.evaluateJavascript(
                                "if (window.onLapakFcmToken) window.onLapakFcmToken(" + tokenAman + ");",
                                null
                        );
                    }
                });
    }

    private void muatNativeAd() {
        AdLoader pemuat = new AdLoader.Builder(this, ID_NATIVE_UJI)
                .forNativeAd(iklan -> {
                    if (isDestroyed()) {
                        iklan.destroy();
                        return;
                    }

                    if (nativeAd != null) {
                        nativeAd.destroy();
                    }

                    nativeAd = iklan;
                    tampilkanNativeAd(iklan);
                })
                .withAdListener(new AdListener() {
                    @Override
                    public void onAdFailedToLoad(LoadAdError error) {
                        Log.e(
                                "LAPAK_NATIVE",
                                "Native Ads gagal: " + error.getMessage()
                        );
                    }
                })
                .build();

        pemuat.loadAd(new AdRequest.Builder().build());
    }

    private void tampilkanNativeAd(NativeAd iklan) {
        nativeAdView = (NativeAdView) getLayoutInflater().inflate(
                R.layout.native_ad,
                wadahWeb,
                false
        );

        TextView judul = nativeAdView.findViewById(R.id.ad_headline);
        TextView isi = nativeAdView.findViewById(R.id.ad_body);
        ImageView ikon = nativeAdView.findViewById(R.id.ad_icon);
        Button tombol = nativeAdView.findViewById(R.id.ad_call_to_action);

        nativeAdView.setHeadlineView(judul);
        nativeAdView.setBodyView(isi);
        nativeAdView.setIconView(ikon);
        nativeAdView.setCallToActionView(tombol);

        judul.setText(iklan.getHeadline());

        if (iklan.getBody() != null) {
            isi.setText(iklan.getBody());
            isi.setVisibility(View.VISIBLE);
        } else {
            isi.setVisibility(View.GONE);
        }

        if (iklan.getIcon() != null) {
            ikon.setImageDrawable(iklan.getIcon().getDrawable());
            ikon.setVisibility(View.VISIBLE);
        } else {
            ikon.setVisibility(View.GONE);
        }

        if (iklan.getCallToAction() != null) {
            tombol.setText(iklan.getCallToAction());
            tombol.setVisibility(View.VISIBLE);
        } else {
            tombol.setVisibility(View.GONE);
        }

        nativeAdView.setNativeAd(iklan);
        nativeAdView.setVisibility(View.INVISIBLE);

        wadahWeb.addView(nativeAdView);

        web.postDelayed(() -> {
            web.evaluateJavascript(
                    "if (typeof perbaruiPosisiNativeAd === 'function') perbaruiPosisiNativeAd();",
                    null
            );
        }, 300);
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
        if (nativeAd != null) nativeAd.destroy();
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
