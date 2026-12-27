package com.docodile.invoices;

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
        registerPlugin(MailPlugin.class);
        registerPlugin(GooglePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // The back button closes an open sheet, then steps back a screen, and leaves from Home.
        // The page decides (docodilePhone.back in web/phone.js): "done", "back" or "leave".
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView view = getBridge() == null ? null : getBridge().getWebView();
                if (view == null) {
                    moveTaskToBack(true);
                    return;
                }
                view.evaluateJavascript("window.docodilePhone ? docodilePhone.back() : 'back'", (answer) -> {
                    if ("\"done\"".equals(answer)) return;
                    if ("\"back\"".equals(answer) && view.canGoBack()) view.goBack();
                    else moveTaskToBack(true);
                });
            }
        });
    }
}
