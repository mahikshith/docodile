package com.docodile.app;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Local plugins are registered before the bridge starts in super.onCreate.
        registerPlugin(SharedFilesPlugin.class);
        registerPlugin(FeelPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // The back button steps back through the app's pages (#app-pdf, a tool…)
        // and leaves the app only when there is nothing to go back to.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = getBridge() == null ? null : getBridge().getWebView();
                if (webView != null && webView.canGoBack()) {
                    webView.goBack();
                    return;
                }
                setEnabled(false);
                getOnBackPressedDispatcher().onBackPressed();
                setEnabled(true);
            }
        });
    }
}
